// Notification content is never posted by the bell. One versioned row per
// account and opaque delivery id makes retries and stale devices harmless.
import { HttpError } from "./_pigeon.js";
import { tddb, deviceHash, todayDevices } from "./_today.js";
import { prefsOf, isQuiet, pushToSub } from "./_notify.js";

const DAY = 86400000;
const valid = key => typeof key === "string" && /^[a-f0-9]{32}$/.test(key);
function invalid() { throw new HttpError(400, "Refresh the notification centre and try again."); }

export async function notificationState(env, user, data, now = Date.now()) {
  const { keys, changes, device = null } = data;
  if (!Array.isArray(keys) || !keys.length || keys.length > 150 || !keys.every(valid) ||
      !Array.isArray(changes) || changes.length > keys.length ||
      (device !== null && (typeof device !== "string" || !/^[\w-]{16}$/.test(device)))) invalid();
  const unique = new Set(keys);
  let scheduled = null;
  const updates = changes.map(change => {
    if (!unique.delete(change?.key) || !Number.isSafeInteger(change.rev) || change.rev < 0 ||
        !["seen", "unread", "later", "clear"].includes(change.mode)) invalid();
    const wake = change.mode === "later" ? change.until : null;
    if (change.mode === "later" && (!Number.isSafeInteger(wake) || wake > now + 7 * DAY + 60000)) invalid();
    return { key: change.key, rev: change.rev, mode: wake !== null && wake <= now ? "unread" : change.mode, wake };
  });
  const D = await tddb(env);
  if (device && updates.some(x => x.mode === "later")) {
    for (const sub of await todayDevices(env, user.id)) {
      if (sub.session === user.sessionHash && await deviceHash(sub.endpoint) === device) scheduled = device;
    }
  }
  const ops = [];
  if (updates.length) {
    ops.push(D.prepare(`INSERT INTO td_notice(user_id,event,state,revision,wake,device,changed)
      SELECT ?1, j ->> 'key', j ->> 'mode', (j ->> 'rev')+1, j ->> 'wake',
        CASE WHEN j ->> 'mode' = 'later' THEN ?3 END, ?4 FROM
        (SELECT value AS j FROM json_each(?2))
      WHERE j ->> 'rev' = 0 OR EXISTS (SELECT 1 FROM td_notice n WHERE n.user_id=?1 AND n.event=(j ->> 'key'))
      ON CONFLICT(user_id,event) DO UPDATE SET state=excluded.state,revision=revision+1,
        wake=excluded.wake,device=excluded.device,changed=excluded.changed
      WHERE state!='resolved' AND revision=excluded.revision-1`)
      .bind(user.id, JSON.stringify(updates), scheduled, now));
    ops.push(D.prepare(`DELETE FROM td_notice WHERE user_id=?1 AND event IN
      (SELECT event FROM td_notice WHERE user_id=?1 ORDER BY changed DESC, event LIMIT -1 OFFSET 500)`).bind(user.id));
  }
  ops.push(D.prepare(`SELECT event AS key, state AS mode, revision AS rev, wake AS until, changed
    FROM td_notice WHERE user_id=? AND event IN (SELECT value FROM json_each(?)) AND changed>?`)
    .bind(user.id, JSON.stringify(keys), now - 14 * DAY));
  const result = await D.batch(ops);
  return { owner: user.id, epoch: data.epoch, states: result.at(-1).results, scheduled: !!scheduled };
}

// Only the device that requested a reminder may receive a new push. A due
// item still reappears in every matching inbox if the browser has no push.
export async function wakeNotices(env, now = Date.now(), send = pushToSub) {
  const D = await tddb(env);
  await D.prepare("DELETE FROM td_notice WHERE changed <= ?").bind(now - 14 * DAY).run();
  const { results } = await D.prepare(`SELECT n.*,u.notify_prefs FROM td_notice n
    JOIN pg_users u ON u.id=n.user_id WHERE n.device IS NOT NULL AND n.wake<=?
    AND u.delete_at IS NULL ORDER BY n.wake LIMIT 30`).bind(now).all();
  const delivered = new Set(), pushes = [];
  for (const n of results) {
    if (n.wake + 1800000 > now && isQuiet(prefsOf(n), now)) continue;
    const claim = await D.prepare(`UPDATE td_notice SET device=NULL WHERE user_id=? AND event=?
      AND revision=? AND device=? AND state='later'`).bind(n.user_id,n.event,n.revision,n.device).run();
    if (!claim.meta?.changes || n.wake + 1800000 <= now || delivered.has(n.device)) continue;
    const subscriptions = await D.prepare(`SELECT p.* FROM td_push p
      JOIN pg_sessions s ON s.hash=p.session AND s.user_id=p.user_id
      JOIN td_prefs t ON t.user_id=p.user_id AND t.push_on=1 WHERE p.user_id=?`).bind(n.user_id).all();
    for (const sub of subscriptions.results) {
      if (!sub.session || await deviceHash(sub.endpoint) !== n.device) continue;
      delivered.add(n.device);
      pushes.push(send(env, sub, { app:"today", title:"InFlite", body:"A snoozed notification is ready.",
        url:"/", tag:"ifl-wake", ttl:900, wake:n.event }));
      break;
    }
  }
  await Promise.all(pushes);
}
