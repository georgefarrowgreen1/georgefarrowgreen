// @ts-check
// Accounts going: "Delete my account", the admin's delete, and one nobody has used for a year (functions/_retention.js).
import { db, DAY } from "./_pigeon.js";
import { removeFromGroups } from "./_groups.js";
import { dropReacts } from "./_reacts.js";
import { keepSentTo } from "./_retention.js";
import { dropAccount } from "./_wxpush.js";
import { dropFitness } from "./_fitness.js";
import { dropMarkets } from "./_markets.js";
import { dropToday } from "./_today.js";
import {securitydb} from './_security-store.js';
import {lifedb} from './_life410.js';
import { organisedb } from './_organise400.js';
import { systemdb } from "./_system350.js";
import { continuitydb } from "./_continuity.js";
import { dropFiles } from "./_files.js";
import { closeWorkspaces } from "./_workspaces.js";

import { avatarKey, posterKey } from "./_profile.js";
export { avatarKey };

/** @typedef {import("./_account.js").Env} Env */
/** @typedef {import("./_account.js").D1Database} D1Database */
/**
 * (functions/_reacts.js dropReacts: its own file isn't checked, and it's inferred to need both a user and a group)
 * @typedef {(env: Env, which: { user?: string, group?: string }) => Promise<void>} DropReactsFn
 */

/**
 * Everything kept with the account id, and the account itself, gone.
 * @param {Env} env
 * @param {string} id
 * @returns {Promise<void>}
 */
export async function removeAccount(env, id) {
  await closeWorkspaces(env, id);
  await continuitydb(env);
  await systemdb(env);
  await organisedb(env);
  await lifedb(env);
  await securitydb(env);
  // (what the site's other apps kept with the account first: should that fail, the account's still here to try again)
  await dropAccount(env, id);
  await dropFitness(env, id);
  await dropMarkets(env, id);
  await dropToday(env, id);
  await dropFiles(env, id);
  await /** @type {DropReactsFn} */ (dropReacts)(env, { user: id });
  await removeFromGroups(env, id);
  const D = /** @type {D1Database} */ (await db(env));
  if (env.BIO_R2) await env.BIO_R2.delete([avatarKey(id), posterKey(id)]);
  const { results } = await D.prepare("SELECT id FROM pg_msgs WHERE photo = 1 AND (sender = ?1 OR recipient = ?1)").bind(id).all();
  if (env.BIO_R2 && results.length) await env.BIO_R2.delete(results.map((r) => `pigeon/${r.id}`));
  await D.batch([
    keepSentTo(D, id, Date.now()),
    D.prepare("DELETE FROM pg_msgs WHERE sender = ?1 OR recipient = ?1").bind(id),
    D.prepare("DELETE FROM pg_flyover WHERE sender = ?1 OR user_id = ?1").bind(id),
    D.prepare("DELETE FROM pg_birds WHERE owner = ?").bind(id),
    D.prepare("UPDATE pg_msgs SET via_ct = '', via_note = NULL, via_place = NULL, legs = NULL WHERE via = ?1").bind(id),     // a stopover with them: their copy, and where they were, go
    D.prepare("DELETE FROM pg_passport WHERE user_id = ?1").bind(id),
    // their pigeons' lines go; a pigeon of someone else's that went to them stays in that sender's log, unnamed
    D.prepare("DELETE FROM pg_flights WHERE sender = ?1").bind(id),
    D.prepare("UPDATE pg_flights SET recipient = NULL WHERE recipient = ?1").bind(id),
    D.prepare("DELETE FROM pg_postmarks WHERE user_id = ?1").bind(id),
    D.prepare("DELETE FROM pg_stamped WHERE user_id = ?1").bind(id),
    D.prepare("DELETE FROM pg_feathers WHERE user_id = ?1").bind(id),
    D.prepare("DELETE FROM pg_kit WHERE user_id = ?1").bind(id),
    D.prepare("DELETE FROM pg_streaks WHERE a = ?1 OR b = ?1").bind(id),
    D.prepare("UPDATE pg_invites SET used_by = NULL WHERE used_by = ?1").bind(id),
    D.prepare("UPDATE pg_gevents SET actor_name = 'A deleted account' WHERE actor = ?1").bind(id),
    D.prepare("UPDATE pg_gevents SET target_name = 'A deleted account' WHERE target = ?1").bind(id),
    D.prepare("DELETE FROM pg_links WHERE a = ?1 OR b = ?1").bind(id),
    D.prepare("DELETE FROM pg_passkeys WHERE user_id = ?").bind(id),
    D.prepare("DELETE FROM pg_sessions WHERE user_id = ?").bind(id),
    D.prepare("DELETE FROM pg_active WHERE user_id = ?").bind(id),
    D.prepare("DELETE FROM pg_push WHERE user_id = ?").bind(id),
    D.prepare("DELETE FROM pg_resets WHERE user_id = ?").bind(id),
    D.prepare("DELETE FROM pg_onelinks WHERE user_id = ?").bind(id),
    D.prepare("DELETE FROM pg_events WHERE user_id = ?").bind(id),
    D.prepare("DELETE FROM pg_handoff WHERE user_id = ?").bind(id),
    D.prepare("DELETE FROM pg_handback WHERE user_id = ?").bind(id),
    D.prepare("DELETE FROM pg_held WHERE user_id = ?1 OR about = ?1 OR by_id = ?1").bind(id),
    D.prepare("DELETE FROM pg_vanish WHERE a = ?1 OR b = ?1").bind(id),
    // how their chats went, and their lines, both ways; and the change feed, theirs and about them (by chat: rare, so a scan)
    D.prepare("DELETE FROM pg_ways WHERE a = ?1 OR b = ?1").bind(id),
    D.prepare("DELETE FROM pg_wayev WHERE a = ?1 OR b = ?1").bind(id),
    D.prepare("DELETE FROM pg_pulse WHERE user_id = ?1 OR chat = ?1").bind(id),
    // their handle is held for 30 days, for no one, so no one can pose as them to their friends (and the ones they had
    // lately stay held as long as they were going to be, for no one too)
    D.prepare("INSERT OR REPLACE INTO pg_handles_held (handle, user_id, until) SELECT handle, NULL, ? FROM pg_users WHERE id = ?").bind(Date.now() + 30 * DAY, id),
    D.prepare("UPDATE pg_handles_held SET user_id = NULL WHERE user_id = ?").bind(id),
    D.prepare("DELETE FROM ifl_files_accounts WHERE user_id = ?").bind(id),
    ...["ifl_actions","ifl_action_repeats","ifl_action_operations","ifl_focus_dismissals","ifl_draft_backups","ifl_open_tabs","ifl_records","ifl_record_operations","ifl_life_prefs","ifl_calendars","ifl_security_permissions","ifl_security_tickets"].map(table=>D.prepare(`DELETE FROM ${table} WHERE user_id=?`).bind(id)),
    D.prepare("DELETE FROM ifl_continuity WHERE user_id = ?").bind(id),
    D.prepare("DELETE FROM ifl_workspaces WHERE user_id = ?").bind(id),
    D.prepare("DELETE FROM pg_users WHERE id = ?").bind(id),
  ]);
}
