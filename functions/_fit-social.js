// Fitness + is opt-in. Only the account and its owner see source activity IDs.
// The public projection never includes a file, coordinates, heart rate, power or start time.
import {visibleStyle} from "../fitness/astra-identity.js";
import {validPosition,leaseRelay,supportsVolcano} from "./_astra-stream.js";
import {companion} from "./_astra-companion.js";
import {rideAlertPush} from "./_fitpush.js";
import {championship,championshipTable,formats,reviews,plans,venueOf,eligibleCourse,eventLength,raceCalls} from "../fitness/astra-race-rules.js";
import { HttpError, hex, sha256 } from "./_pigeon.js";
import { tablesOnce, cleanRoute } from "./_fitness.js";
import { organisedb } from "./_organise400.js";
import { routePlan } from "./_fitroutes.js";
import { hoursAt } from "./_fitwx.js";

const fail = (status, text) => {
  throw new HttpError(status, text);
};
const missing = () => fail(404, "That item is no longer available.");
const uid = () => hex(crypto.getRandomValues(new Uint8Array(16)));
const key = (value) =>
  typeof value === "string" && /^[0-9a-f]{32}$/.test(value) ? value : fail(400, "Choose an item.");
const text = (v, n, label, optional = false) => {
  if (
    typeof v !== "string" ||
    v.length > n ||
    (!optional && !v.trim()) ||
    /[\0-\x08\x0b-\x1f\u202a-\u202e\u2066-\u2069]/.test(v)
  )
    fail(400, "Check " + label + ".");
  return v.trim();
};
const sport = (s) => (["ride", "run"].includes(s) ? s : fail(400, "Choose a ride or a run."));
const bool = (b) => (typeof b === "boolean" ? Number(b) : fail(400, "Choose an option."));
const dateMonth = (now) => new Date(now).toISOString().slice(0, 7);
const changed = (outcome) => {
  if (!outcome.meta.changes) missing();
};
const DAY = 86400000;

// D1 enforces these cascades on removal of a profile, source activity or account.
// Keep photos separate so scrolling a feed never materialises image data in a query.
async function create(D) {
  const user = "TEXT NOT NULL REFERENCES fs_people(user_id) ON DELETE CASCADE";
  const club = "TEXT NOT NULL REFERENCES fs_clubs(id) ON DELETE CASCADE";
  const post = "TEXT REFERENCES fs_posts(id) ON DELETE CASCADE";
  const outing = "TEXT REFERENCES fs_outings(id) ON DELETE CASCADE";
  await D.batch(
    [
      "TABLE fs_people (user_id TEXT PRIMARY KEY REFERENCES pg_users(id) ON DELETE CASCADE, id TEXT UNIQUE NOT NULL, created INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0, notices INTEGER NOT NULL DEFAULT 1)",
      `TABLE fs_follows (src ${user}, dst ${user}, approved INTEGER NOT NULL DEFAULT 0, made INTEGER NOT NULL, PRIMARY KEY(src,dst), CHECK(src<>dst))`,
      "INDEX fs_incoming ON fs_follows(dst,approved,made)",
      `TABLE fs_world (rider ${user} PRIMARY KEY, session TEXT NOT NULL, updated INTEGER NOT NULL, edge INTEGER NOT NULL, metres REAL NOT NULL, direction INTEGER NOT NULL, speed REAL NOT NULL, fork INTEGER NOT NULL)`,
      "TABLE fs_astra_display (owner TEXT PRIMARY KEY REFERENCES pg_users(id) ON DELETE CASCADE,id TEXT NOT NULL,updated INTEGER NOT NULL,payload TEXT NOT NULL,seq INTEGER DEFAULT 0,command TEXT,sent INTEGER)",
      "TABLE fs_astra_wave (rider TEXT PRIMARY KEY REFERENCES fs_world(rider) ON DELETE CASCADE,gesture TEXT NOT NULL,sent INTEGER NOT NULL)",
      "INDEX fs_world_seen ON fs_world(updated)",
      // One optional extension per active ride. Removing or replacing a
      // presence also revokes the broadcast and discards its metrics.
      "TABLE fs_world_view (rider TEXT PRIMARY KEY REFERENCES fs_world(rider) ON DELETE CASCADE, course TEXT NOT NULL, kit TEXT, lane REAL, metres INTEGER, seconds INTEGER, scene TEXT)",
      `TABLE fs_mutes (src ${user}, dst ${user}, PRIMARY KEY(src,dst))`,
      `TABLE fs_clubs (id TEXT PRIMARY KEY, owner ${user}, name TEXT NOT NULL COLLATE NOCASE UNIQUE, place TEXT NOT NULL, sport TEXT NOT NULL, about TEXT NOT NULL, goal INTEGER NOT NULL, made INTEGER NOT NULL)`,
      `TABLE fs_members (club ${club}, member ${user}, month TEXT, joined INTEGER NOT NULL, PRIMARY KEY(club,member))`,
      "INDEX fs_member ON fs_members(member,club)",
      `TABLE fs_astra_bases (club ${club} PRIMARY KEY, cafe INTEGER NOT NULL)`,
      `TABLE fs_astra_events (id TEXT PRIMARY KEY, host ${user}, club TEXT REFERENCES fs_clubs(id) ON DELETE CASCADE, scope TEXT NOT NULL, title TEXT NOT NULL, course TEXT NOT NULL, kind TEXT NOT NULL, start INTEGER NOT NULL)`,
      "INDEX fs_astra_soon ON fs_astra_events(start)",
      `TABLE fs_astra_entries (event TEXT NOT NULL REFERENCES fs_astra_events(id) ON DELETE CASCADE, rider ${user}, team INTEGER NOT NULL, joined INTEGER NOT NULL, metres INTEGER DEFAULT 0, finish INTEGER, PRIMARY KEY(event,rider))`,
      "TABLE fs_astra_rounds (event TEXT PRIMARY KEY REFERENCES fs_astra_events(id) ON DELETE CASCADE, series TEXT NOT NULL, round INTEGER NOT NULL, UNIQUE(series,round))",
      "TABLE fs_astra_captains (series TEXT, team INTEGER, rider TEXT, PRIMARY KEY(series,team), UNIQUE(series,team,rider), FOREIGN KEY(series,rider) REFERENCES fs_astra_entries(event,rider) ON DELETE CASCADE)",
      "TABLE fs_astra_orders (event TEXT REFERENCES fs_astra_events(id) ON DELETE CASCADE, series TEXT, team INTEGER, rider TEXT, action TEXT NOT NULL, PRIMARY KEY(event,team), FOREIGN KEY(series,team,rider) REFERENCES fs_astra_captains(series,team,rider) ON DELETE CASCADE)",
      "TABLE fs_astra_timing (event TEXT, rider TEXT, stamp INTEGER NOT NULL, sensor INTEGER, PRIMARY KEY(event,rider), FOREIGN KEY(event,rider) REFERENCES fs_astra_entries(event,rider) ON DELETE CASCADE)",
      "TABLE fs_astra_decisions (event TEXT, rider TEXT, reason TEXT NOT NULL, stamp INTEGER NOT NULL, PRIMARY KEY(event,rider), FOREIGN KEY(event,rider) REFERENCES fs_astra_entries(event,rider) ON DELETE CASCADE)",
      "TABLE fs_astra_here (rider TEXT PRIMARY KEY REFERENCES fs_world(rider) ON DELETE CASCADE, event TEXT NOT NULL)",
      `TABLE fs_astra_times (rider ${user}, course TEXT NOT NULL, seconds REAL NOT NULL, trace TEXT NOT NULL, scope TEXT NOT NULL, made INTEGER NOT NULL, PRIMARY KEY(rider,course))`,
      "TABLE fs_astra_mic (rider TEXT PRIMARY KEY REFERENCES fs_world(rider) ON DELETE CASCADE, until_ms INTEGER NOT NULL)",
      "TABLE fs_astra_signals (src TEXT NOT NULL REFERENCES fs_astra_mic(rider) ON DELETE CASCADE, dst TEXT NOT NULL REFERENCES fs_astra_mic(rider) ON DELETE CASCADE, made INTEGER NOT NULL, packet TEXT NOT NULL, PRIMARY KEY(src,dst))",
      `TABLE fs_posts (id TEXT PRIMARY KEY, owner ${user}, activity TEXT NOT NULL, title TEXT NOT NULL, caption TEXT NOT NULL, scope TEXT NOT NULL, club TEXT REFERENCES fs_clubs(id) ON DELETE SET NULL, plot INTEGER NOT NULL, made INTEGER NOT NULL, version INTEGER NOT NULL, UNIQUE(owner,activity), FOREIGN KEY(owner,activity) REFERENCES fx_acts(user_id,id) ON DELETE CASCADE)`,
      "INDEX fs_recent ON fs_posts(made DESC,id)",
      "INDEX fs_club_posts ON fs_posts(club,made DESC)",
      `TABLE fs_photos (post ${post} PRIMARY KEY, data BLOB NOT NULL)`,
      `TABLE fs_outings (id TEXT PRIMARY KEY, owner ${user}, club ${club}, title TEXT NOT NULL, place TEXT NOT NULL, description TEXT NOT NULL, sport TEXT NOT NULL, start INTEGER NOT NULL, end INTEGER NOT NULL, distance INTEGER NOT NULL, pace TEXT NOT NULL, ascent INTEGER, shape TEXT, made INTEGER NOT NULL)`,
      "INDEX fs_soon ON fs_outings(start)",
      `TABLE fs_tracks (outing ${outing} PRIMARY KEY, coords TEXT NOT NULL)`,
      `TABLE fs_rsvp (outing ${outing} NOT NULL, member ${user}, cal TEXT, made INTEGER NOT NULL, PRIMARY KEY(outing,member))`,
      "INDEX fs_going ON fs_rsvp(member,outing)",
      `TABLE fs_marks (member ${user}, kind TEXT NOT NULL, post ${post}, outing ${outing}, made INTEGER NOT NULL, CHECK((post IS NULL)<>(outing IS NULL)), UNIQUE(member,kind,post), UNIQUE(member,kind,outing))`,
      "INDEX fs_post_marks ON fs_marks(post,kind)",
      `TABLE fs_messages (id TEXT PRIMARY KEY, author ${user}, post ${post}, outing ${outing}, body TEXT NOT NULL, made INTEGER NOT NULL, CHECK((post IS NULL)<>(outing IS NULL)))`,
      "INDEX fs_by_post ON fs_messages(post,made)",
      "INDEX fs_by_outing ON fs_messages(outing,made)",
      `TABLE fs_reports (member ${user}, post ${post} NOT NULL, made INTEGER NOT NULL, reason TEXT NOT NULL, PRIMARY KEY(member,post))`,
    ].map((sql) => D.prepare("CREATE " + sql.replace(" ", " IF NOT EXISTS "))),
  );
}
async function database(env) {
  const D = await tablesOnce(env, "social-v1", create);
  return D.withSession ? D.withSession("first-primary") : D;
}

// The actor is always parameter 1. Apply the same visibility check to detail,
// photos, saved references, replies and reactions as to the feed itself.
const PEOPLE = `WITH people AS (
  SELECT p.id,p.user_id,u.name,u.handle FROM fs_people p JOIN pg_users u ON u.id=p.user_id
  WHERE u.delete_at IS NULL AND NOT EXISTS (SELECT 1 FROM pg_links l WHERE l.status='blocked' AND
   ((l.a=?1 AND l.b=p.user_id) OR (l.b=?1 AND l.a=p.user_id)))
), clubs AS (SELECT c.* FROM fs_clubs c JOIN people v ON v.user_id=c.owner)`;
const ACCESS =
  PEOPLE +
  `, posts AS (
  SELECT p.*,v.id AS person,v.name,v.handle FROM fs_posts p JOIN people v ON v.user_id=p.owner
  WHERE NOT EXISTS(SELECT 1 FROM fs_reports f WHERE f.member=?1 AND f.post=p.id) AND
  (p.owner=?1 OR (p.scope='friends' AND EXISTS(SELECT 1 FROM fs_follows f WHERE f.src=?1 AND f.dst=p.owner AND f.approved=1))
   OR (p.scope='club' AND EXISTS(SELECT 1 FROM fs_members a JOIN fs_members b ON a.club=b.club JOIN clubs c ON c.id=a.club
      WHERE a.club=p.club AND a.member=?1 AND b.member=p.owner)))
), outings AS (
  SELECT e.*,v.id AS person,v.name,v.handle,c.name AS clubName FROM fs_outings e
  JOIN clubs c ON c.id=e.club JOIN people v ON v.user_id=e.owner
) `;
const person = (row) => ({ id: row.person, name: row.name, handle: row.handle });
function stats(r, personal = false) {
  const s = JSON.parse(r.sum || "{}");
  const num = (v) => (Number.isFinite(v) && v >= 0 ? Math.round(v) : null);
  // Only built-in Astra courses can opt in to a shared outline. Personal
  // imports stay on the owner's timeline, even if the post supplies plot.
  // (ridden in Astra: its own kind of ride, Astra, on every post, whether its route is shown or not)
  const astraRide = !!r.indoor && r.sport === "ride" && ["InFlite · Astra", "Astra for Mac"].includes(r.device);
  const astra = astraRide && (personal || s.astraMap === true);
  const trace = (!r.indoor || astra) && cleanRoute(s.route);
  // Only normalised outlines leave here. Outdoor activities exclude both
  // ends and any intermediate samples near either endpoint.
  const points = [];
  if (astra && trace) {
    for (let i = 0; i < trace.length; i += 2) points.push([trace[i], trace[i + 1]]);
  } else if (trace && trace.length >= 16) {
    const far = (i) =>
      Math.hypot(trace[i] - trace[0], trace[i + 1] - trace[1]) >= 12 &&
      Math.hypot(trace[i] - trace.at(-2), trace[i + 1] - trace.at(-1)) >= 12;
    const cut = 2 * Math.ceil(trace.length / 16);
    for (let i = cut; i < trace.length - cut; i += 2) if (far(i)) points.push([trace[i], trace[i + 1]]);
  }
  return {
    sport: r.sport,
    distance: num(s.dist),
    seconds: num(s.moving) ?? num(s.secs),
    ascent: num(s.ascent),
    ...(astra && trace ? { astraMap: true } : {}),
    ...(astraRide ? { astra: true } : {}),
    shape: points.length >= (astra ? 2 : 3) ? points : null,
  };
}
function present(r) {
  const data = stats(r);
  if (!r.plot) {
    data.shape = null;
    delete data.astraMap;
  }
  return {
    id: r.id,
    author: person(r),
    title: r.title,
    caption: r.caption,
    scope: r.scope === "club" && !r.club ? "private" : r.scope,
    club: r.club,
    made: r.made,
    version: r.version,
    photo: !!r.photo,
    likes: r.likes,
    comments: r.comments,
    liked: !!r.liked,
    saved: !!r.saved,
    ...data,
    ...(r.mine ? { activity: r.activity } : {}),
  };
}
const POST_COLUMNS = `p.*,p.owner=?1 AS mine,a.sum,a.sport,a.indoor,a.device,
  EXISTS(SELECT 1 FROM fs_photos x WHERE x.post=p.id) AS photo,
  (SELECT COUNT(*) FROM fs_marks m JOIN people v ON v.user_id=m.member WHERE m.post=p.id AND m.kind='heart') AS likes,
  (SELECT COUNT(*) FROM fs_messages m JOIN people v ON v.user_id=m.author WHERE m.post=p.id) AS comments,
  EXISTS(SELECT 1 FROM fs_marks m WHERE m.member=?1 AND m.post=p.id AND m.kind='heart') AS liked,
  EXISTS(SELECT 1 FROM fs_marks m WHERE m.member=?1 AND m.post=p.id AND m.kind='save') AS saved`;
const SELECT_POSTS = `SELECT ${POST_COLUMNS}
  FROM posts p JOIN fx_acts a ON a.id=p.activity AND a.user_id=p.owner `;
// The first page and older pages use the same visibility, filters and tie-breaker.
// Private entries belong on the owner's profile, never in the activity feed.
const PAGE_SIZE = 40;
function postPage(D, me, { person, club, source = "all", sport: activity = "all", before, beforeId }, limit = PAGE_SIZE) {
  const values = [me];
  const bind = (value) => "?" + values.push(value);
  const conditions = ["NOT EXISTS(SELECT 1 FROM fs_mutes m WHERE m.src=?1 AND m.dst=p.owner)"];
  if (person) conditions.push("p.person=" + bind(key(person)));
  if (club) conditions.push("p.club=" + bind(key(club)));
  if (!person) conditions.push("(p.scope='friends' OR (p.scope='club' AND p.club IS NOT NULL))");
  if (activity !== "all") conditions.push("a.sport=" + bind(sport(activity)));
  if (source === "following")
    conditions.push("EXISTS(SELECT 1 FROM fs_follows f WHERE f.src=?1 AND f.dst=p.owner AND f.approved=1)");
  else if (source === "clubs") conditions.push("p.scope='club'");
  else if (source === "mine") conditions.push("p.owner=?1");
  else if (source !== "all") fail(400, "Choose a feed.");
  if (before != null) {
    if (!Number.isSafeInteger(before)) fail(400, "Refresh your feed.");
    conditions.push(beforeId
      ? "(p.made,p.id)<(" + bind(before) + "," + bind(key(beforeId)) + ")"
      : "p.made<" + bind(before));
  }
  return D.prepare(
    ACCESS + SELECT_POSTS + "WHERE " + conditions.join(" AND ") +
      " ORDER BY p.made DESC,p.id DESC LIMIT " + (limit + 1),
  ).bind(...values);
}
const pageData = ({ results }, limit = PAGE_SIZE) => ({
  posts: results.slice(0, limit).map(present),
  more: results.length > limit,
});
// Revalidate what has already been loaded, bounded independently of client input.
const readLimit = loaded => Number.isInteger(loaded) ? Math.min(4 * PAGE_SIZE, Math.max(PAGE_SIZE, loaded)) : PAGE_SIZE;
async function watched(result, revision) {
  // Compare the authorised projection, never a global counter. Revocation,
  // deleted activities, edited posts and removed reactions must invalidate it.
  const digest = hex(await sha256(JSON.stringify(result)));
  return revision === digest ? { unchanged:true } : { ...result, revision:digest };
}
// A personal recording and its shared version occupy one place. The cursor
// refers to a visible row, so a friend's exact start never leaves the database.
function timeline(D, me, now, { source = "all", sport: activity = "all", after }, member, limit = PAGE_SIZE) {
  if (!["all", "following", "clubs", "mine"].includes(source)) fail(400, "Choose a feed.");
  const values = [me, now];
  const condition = activity === "all" ? "" : " AND a.sport=?" + values.push(sport(activity));
  const parts = [];
  if (source === "all" || source === "mine") {
    parts.push(`SELECT a.user_id, a.id, a.start, 'own-'||a.id AS slot,
        CASE WHEN p.scope='friends' OR (p.scope='club' AND p.club IS NOT NULL) THEN p.id END AS shared
      FROM fx_acts a LEFT JOIN posts p ON p.owner=a.user_id AND p.activity=a.id
      WHERE a.user_id=?1 AND a.start<=?2` + condition);
  }
  if (member && source !== "mine") {
    // A club membership alone does not put a stranger in Friends.
    const relationship = source === "clubs" ? "p.scope='club'" :
      "EXISTS(SELECT 1 FROM fs_follows f WHERE f.src=?1 AND f.dst=p.owner AND f.approved=1)";
    parts.push(`SELECT a.user_id,a.id,a.start,p.id AS slot,p.id AS shared
      FROM posts p JOIN fx_acts a ON a.user_id=p.owner AND a.id=p.activity
      WHERE a.start<=?2 AND ${relationship}
        AND NOT EXISTS(SELECT 1 FROM fs_mutes m WHERE m.src=?1 AND m.dst=p.owner)` + condition);
  }
  if (!parts.length) fail(403, "Join Fitness + first.");
  const older = after == null ? "" :
    "WHERE (start,slot)<(SELECT start,slot FROM candidates WHERE slot=?" +
      values.push(text(after, 80, "the last activity")) + ")";
  return D.prepare(ACCESS + `, candidates AS (${parts.join(" UNION ALL ")}),
    page AS (SELECT * FROM candidates ${older} ORDER BY start DESC,slot DESC LIMIT ${limit + 1})
    SELECT ${POST_COLUMNS},h.slot,h.start AS recorded,a.id AS recording,a.name AS original
    FROM page h JOIN fx_acts a ON a.id=h.id AND a.user_id=h.user_id
    LEFT JOIN posts p ON p.id=h.shared ORDER BY h.start DESC,h.slot DESC`).bind(...values);
}
function timelineData({ results }, limit = PAGE_SIZE) {
  const posts = results.slice(0, limit).map((r) => {
    if (!r.id) return {
      id: r.slot, slot: r.slot, personal: true, activity: r.recording, title: r.original,
      recorded: r.recorded, scope: "private", ...stats(r, true),
    };
    const date = new Date(r.recorded).toISOString().slice(0, 10);
    return { ...present(r), slot: r.slot, date, ...(r.mine ? { recorded: r.recorded } : {}) };
  });
  return { posts, more: results.length > limit };
}
const SELECT_PEOPLE = `SELECT p.id,p.name,p.handle,f.approved AS following,g.approved AS follower,
  EXISTS(SELECT 1 FROM fs_mutes m WHERE m.src=?1 AND m.dst=p.user_id) AS muted
  FROM people p LEFT JOIN fs_follows f ON f.src=?1 AND f.dst=p.user_id LEFT JOIN fs_follows g ON g.src=p.user_id AND g.dst=?1
  WHERE p.user_id<>?1 `;
const SELECT_CLUBS = `SELECT c.id,c.name,c.place,c.sport,c.about,c.goal,c.owner=?1 AS mine,m.month,m.member IS NOT NULL AS joined,
  (SELECT COUNT(*) FROM fs_members a JOIN people v ON v.user_id=a.member WHERE a.club=c.id) AS members
  FROM clubs c LEFT JOIN fs_members m ON m.club=c.id AND m.member=?1 `;
const SELECT_EVENTS = `SELECT e.id,e.title,e.place,e.start,e.end,e.sport,e.club,e.clubName,e.pace,e.distance,e.ascent,e.shape,e.description,
  e.owner=?1 AS mine,r.member IS NOT NULL AS joined,c.id IS NOT NULL AS inCalendar,
  EXISTS(SELECT 1 FROM fs_marks m WHERE m.member=?1 AND m.outing=e.id AND m.kind='save') AS saved,
  (SELECT COUNT(*) FROM fs_rsvp m JOIN people v ON v.user_id=m.member WHERE m.outing=e.id) AS count
  FROM outings e LEFT JOIN fs_rsvp r ON r.outing=e.id AND r.member=?1
  LEFT JOIN ifl_records c ON c.id=r.cal AND c.user_id=?1 AND c.kind='calendar' AND c.deleted=0 `;
const eventData = (r) => ({ ...r, shape: r.shape ? JSON.parse(r.shape) : null });
async function snapshot(D, me, self, now, { source, sport, home, watch, revision, loaded }) {
  const watching = home === true && watch === true;
  const limit = watching ? readLimit(loaded) : PAGE_SIZE;
  const [people, clubs, events, posts, activities, notices] = await D.batch([
    D.prepare(
      PEOPLE + SELECT_PEOPLE + "ORDER BY g.approved=0 DESC,g.approved DESC,f.approved DESC,p.name LIMIT 150",
    ).bind(me),
    D.prepare(PEOPLE + SELECT_CLUBS + "ORDER BY joined DESC,c.made DESC LIMIT 100").bind(me),
    D.prepare(ACCESS + SELECT_EVENTS + "WHERE e.end>?2 ORDER BY joined DESC,e.start LIMIT 80").bind(me, now),
    home === true ? timeline(D, me, now, { source, sport }, true, limit) : postPage(D, me, { source, sport }),
    D.prepare(
      `SELECT a.id,a.name,a.sport,a.indoor,a.device,a.start,a.sum,p.id AS post FROM fx_acts a
      LEFT JOIN fs_posts p ON p.activity=a.id AND p.owner=a.user_id
      WHERE a.user_id=? AND a.sport IN ('ride','run') AND a.start<=? ORDER BY a.start DESC LIMIT 80`,
    ).bind(me, now),
    D.prepare(
      ACCESS +
        `SELECT m.id,m.made,m.post,m.outing,v.name,v.handle,coalesce(p.title,e.title) AS title
      FROM fs_messages m JOIN people v ON v.user_id=m.author LEFT JOIN posts p ON p.id=m.post LEFT JOIN outings e ON e.id=m.outing
      WHERE m.author<>?1 AND (p.owner=?1 OR EXISTS(SELECT 1 FROM fs_rsvp r WHERE r.outing=e.id AND r.member=?1))
      ORDER BY m.made DESC LIMIT 20`,
    ).bind(me),
  ]);
  const result = {
    me: self,
    month: dateMonth(now),
    people: people.results,
    clubs: clubs.results,
    events: events.results.map(eventData),
    ...(home === true ? timelineData(posts, limit) : pageData(posts)),
    activities: activities.results.map((a) => ({
      id: a.id,
      title: a.name,
      start: a.start,
      post: a.post,
      ...stats(a),
    })),
    notices: notices.results,
  };
  return watching ? watched(result,revision) : result;
}

// Canvas produces a baseline JPEG on Safari and Chromium. Keep only the
// frame, quantisation, coding tables and scan, discarding EXIF/GPS, colour
// profiles, comments, thumbnails and anything trailing the end marker.
function imageBytes(s) {
  if (typeof s !== "string" || s.length > 240000) fail(400, "Choose a smaller photo.");
  const invalid = () => fail(400, "Choose another photo.");
  let raw;
  try {
    raw = atob(s);
  } catch {
    invalid();
  }
  const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0)),
    v = new DataView(bytes.buffer);
  if (bytes.length < 30 || v.getUint16(0) !== 0xffd8) invalid();
  let write = 2,
    frame = false;
  for (let i = 2; i + 4 < bytes.length; ) {
    if (bytes[i] !== 255) invalid();
    const marker = bytes[i + 1],
      length = v.getUint16(i + 2),
      next = i + 2 + length;
    if (length < 2 || next > bytes.length) invalid();
    if (marker === 0xc0) {
      if (frame || length < 8 || v.getUint16(i + 5) !== 540 || v.getUint16(i + 7) !== 900) invalid();
      frame = true;
    }
    if (marker === 0xda) {
      if (!frame) invalid();
      for (let j = next; j < bytes.length - 1; j++) {
        if (bytes[j] !== 255) continue;
        const kind = bytes[++j];
        if (kind === 0xd9) {
          bytes.copyWithin(write, i, j + 1);
          return bytes.buffer.slice(0, write + j + 1 - i);
        }
        if (kind !== 0 && (kind < 0xd0 || kind > 0xd7)) invalid();
      }
      invalid();
    }
    if ([0xc0, 0xc4, 0xdb, 0xdd].includes(marker)) {
      bytes.copyWithin(write, i, next);
      write += next - i;
    } else if (!((marker >= 0xe0 && marker <= 0xef) || marker === 0xfe)) invalid();
    i = next;
  }
  invalid();
}
export async function socialImage(env, me, id) {
  const D = await database(env);
  const r = await D.prepare(ACCESS + "SELECT i.data FROM fs_photos i JOIN posts p ON p.id=i.post WHERE p.id=?2")
    .bind(me, key(id))
    .first();
  if (!r) missing();
  return new Response(Array.isArray(r.data) ? new Uint8Array(r.data) : r.data, {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}
async function publish(D, me, b, now) {
  const title = text(b.title, 70, "the title"),
    caption = text(b.caption, 360, "the caption", true),
    plot = bool(b.plot);
  if (!["private", "friends", "club"].includes(b.scope)) fail(400, "Choose an audience.");
  const club = b.scope === "club" ? key(b.club) : null;
  const a = await D.prepare(
    "SELECT id,sum,sport,indoor,device FROM fx_acts WHERE user_id=? AND id=? AND sport IN ('ride','run') AND start<=?",
  )
    .bind(me, text(b.activity, 40, "your activity"), now)
    .first();
  if (!a) missing();
  if (plot && !stats(a).shape) fail(400, "This activity has no route to trim.");
  const editing = !!b.id,
    id = editing ? key(b.id) : uid(),
    version = editing ? b.version : 0;
  if (!Number.isSafeInteger(version) || version < 0) fail(400, "Check the post version.");
  const canShare = "(?7 IS NULL OR EXISTS(SELECT 1 FROM fs_members WHERE member=?1 AND club=?7))";
  const write = editing
    ? D.prepare(`UPDATE fs_posts SET title=?4,caption=?5,scope=?6,club=?7,plot=?8,version=version+1
      WHERE owner=?1 AND id=?2 AND activity=?3 AND version=?9 AND ${canShare}`)
    : D.prepare(`INSERT INTO fs_posts(owner,id,activity,title,caption,scope,club,plot,made,version)
      SELECT ?1,?2,?3,?4,?5,?6,?7,?8,?9,1 WHERE ${canShare} ON CONFLICT(owner,activity) DO NOTHING`);
  const batch = [write.bind(me, id, a.id, title, caption, b.scope, club, plot, editing ? version : now)];
  if (b.photo === null) batch.push(D.prepare("DELETE FROM fs_photos WHERE post=? AND changes()>0").bind(id));
  else if (b.photo !== undefined)
    batch.push(
      D.prepare("INSERT OR REPLACE INTO fs_photos(post,data) SELECT ?,? WHERE changes()>0").bind(
        id,
        imageBytes(b.photo),
      ),
    );
  const [result] = await D.batch(batch);
  if (!result.meta.changes) fail(409, "The post or your membership changed. Refresh before sharing again.");
  return { id };
}
function publicTrack(route) {
  const coords = route.coords;
  if (coords.length > 12000) fail(400, "Choose a shorter route for this event.");
  const xs = coords.map((c) => c[0]),
    ys = coords.map((c) => c[1]),
    west = Math.min(...xs),
    north = Math.max(...ys);
  const w = Math.max(...xs) - west,
    h = north - Math.min(...ys),
    scale = 100 / (Math.max(w, h) || 1);
  const shape = Array.from({ length: Math.min(100, coords.length) }, (_, i) => {
    const [x, y] = coords[Math.round((i * (coords.length - 1)) / Math.min(99, coords.length - 1))];
    return [Math.round((x - west) * scale), Math.round((north - y) * scale)];
  });
  return { shape, coords: coords.map(([x, y]) => [+x.toFixed(5), +y.toFixed(5)]) };
}
async function newOuting(env, D, me, b, now) {
  const id = uid(),
    club = key(b.club),
    s = sport(b.sport),
    title = text(b.title, 70, "the title"),
    place = text(b.place, 120, "the meeting place"),
    pace = text(b.pace, 42, "the pace"),
    description = text(b.description, 400, "the details", true);
  if (
    !Number.isSafeInteger(b.start) ||
    !Number.isSafeInteger(b.end) ||
    b.start < now ||
    b.start > now + 366 * DAY ||
    b.end <= b.start ||
    b.end - b.start > DAY
  )
    fail(400, "Choose a future start and an end within 24 hours.");
  let distance = b.distance,
    ascent = null,
    shape = null,
    coords = null;
  if (b.route) {
    const plan = await routePlan(env, me);
    if (!plan || plan.route.id !== b.route || b.shareTrack !== true || plan.version !== b.routeVersion)
      fail(409, "Review the planned route before sharing it.");
    ({ shape, coords } = publicTrack(plan.route));
    distance = plan.route.metres;
    ascent = plan.route.ascent ?? null;
  }
  if (!Number.isSafeInteger(distance) || distance < 100 || distance > 1000000) fail(400, "Check the distance.");
  const statements = [
    D.prepare(
      `INSERT INTO fs_outings(id,owner,club,title,place,description,sport,start,end,distance,pace,ascent,shape,made)
      SELECT ?2,?1,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14 WHERE EXISTS(SELECT 1 FROM fs_clubs WHERE id=?3 AND owner=?1)`,
    ).bind(
      me,
      id,
      club,
      title,
      place,
      description,
      s,
      b.start,
      b.end,
      distance,
      pace,
      ascent,
      shape ? JSON.stringify(shape) : null,
      now,
    ),
    D.prepare("INSERT INTO fs_rsvp(outing,member,made) SELECT ?,?,? WHERE changes()>0").bind(id, me, now),
  ];
  if (coords)
    statements.push(
      D.prepare("INSERT INTO fs_tracks(outing,coords) SELECT ?,? WHERE changes()>0").bind(
        id,
        JSON.stringify(coords),
      ),
    );
  changed((await D.batch(statements))[0]);
  return { id };
}
// The option is independent of the training plan. A Calendar entry created
// here can only be taken back while unedited. Never erase a personal edit.
const dropCalendar = (D, me, id, now) =>
  D.prepare(
    `UPDATE ifl_records SET deleted=1,version=version+1,title='',payload='{"links":[]}',modified=?3
  WHERE user_id=?1 AND kind='calendar' AND version=1 AND id=(SELECT cal FROM fs_rsvp WHERE member=?1 AND outing=?2)`,
  ).bind(me, id, now);
async function rsvp(D, me, id, b, now) {
  const e = await D.prepare(ACCESS + "SELECT * FROM outings WHERE id=?2 AND end>?3")
    .bind(me, id, now)
    .first();
  if (!e) missing();
  if (b.op === "leave") {
    if (e.owner === me) fail(400, "Cancel your event to leave it.");
    await D.batch([
      dropCalendar(D, me, id, now),
      D.prepare("DELETE FROM fs_rsvp WHERE member=? AND outing=?").bind(me, id),
    ]);
    return {};
  }
  const calendar = bool(b.calendar),
    cal = uid(),
    tz = text(b.timezone, 80, "the time zone");
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
  } catch {
    fail(400, "Check the time zone.");
  }
  const join = b.op === "join",
    list = [];
  if (join)
    list.push(
      D.prepare(
        ACCESS +
          `INSERT OR IGNORE INTO fs_rsvp(outing,member,made)
    SELECT id,?1,?3 FROM outings WHERE id=?2 AND end>?3`,
      ).bind(me, id, now),
    );
  if (calendar) {
    const payload = JSON.stringify({
      description: [e.place, e.description, "Fitness · " + e.clubName].filter(Boolean).join("\n"),
      allDay: false,
      start: e.start,
      end: e.end,
      timezone: tz,
      links: [],
    });
    list.push(
      D.prepare(
        `INSERT INTO ifl_records(user_id,kind,id,title,payload,version,created,modified)
      SELECT ?1,'calendar',?3,?4,?5,1,?6,?6 FROM fs_rsvp r WHERE r.member=?1 AND r.outing=?2
      AND NOT EXISTS(SELECT 1 FROM ifl_records WHERE user_id=?1 AND id=r.cal AND kind='calendar' AND deleted=0)
      AND (SELECT COUNT(*) FROM ifl_records WHERE user_id=?1 AND kind='calendar' AND deleted=0)<2000`,
      ).bind(me, id, cal, e.title, payload, now),
      D.prepare("UPDATE fs_rsvp SET cal=? WHERE member=? AND outing=? AND changes()>0").bind(cal, me, id),
    );
  } else if (!join)
    list.push(
      dropCalendar(D, me, id, now),
      D.prepare("UPDATE fs_rsvp SET cal=NULL WHERE member=? AND outing=?").bind(me, id),
    );
  list.push(
    D.prepare(
      `SELECT c.id IS NOT NULL AS inCalendar FROM fs_rsvp r LEFT JOIN ifl_records c
    ON c.user_id=r.member AND c.id=r.cal AND c.kind='calendar' AND c.deleted=0 WHERE r.member=? AND r.outing=?`,
    ).bind(me, id),
  );
  const row = (await D.batch(list)).at(-1).results[0];
  if (!row) missing();
  return { calendarFull: !!calendar && !row.inCalendar };
}
async function thread(D, me, field, id) {
  const chat = field === "outing";
  const gate = chat
    ? "SELECT e.id FROM outings e JOIN fs_rsvp r ON r.outing=e.id AND r.member=?1 WHERE e.id=?2"
    : "SELECT id FROM posts WHERE id=?2";
  if (
    !(await D.prepare(ACCESS + gate)
      .bind(me, id)
      .first())
  )
    missing();
  const { results } = await D.prepare(
    ACCESS +
      `SELECT m.id,m.body,m.made,p.id AS person,p.handle,p.name FROM fs_messages m
    JOIN people p ON p.user_id=m.author WHERE m.${field}=?2 AND EXISTS(${gate})
    ORDER BY m.made DESC,m.id DESC LIMIT 100`,
  )
    .bind(me, id)
    .all();
  return {
    messages: results.reverse().map((r) => ({ id: r.id, body: r.body, made: r.made, author: person(r) })),
  };
}
async function challenge(D, me, id, now) {
  const month = dateMonth(now),
    start = Date.parse(month + "-01T00:00:00Z");
  const result = await D.prepare(
    PEOPLE +
      ` SELECT v.name,v.handle,v.id,coalesce(round(sum(max(0,json_extract(a.sum,'$.dist')))),0) AS metres
    FROM fs_members m JOIN people v ON v.user_id=m.member JOIN clubs c ON c.id=m.club
    LEFT JOIN fx_acts a ON a.user_id=m.member AND a.sport=c.sport AND a.start>=?4 AND a.start<=?5
    WHERE m.club=?2 AND m.month=?3 AND EXISTS(SELECT 1 FROM fs_members WHERE member=?1 AND club=m.club)
    GROUP BY m.member ORDER BY metres DESC,v.name LIMIT 100`,
  )
    .bind(me, id, month, start, now)
    .all();
  return { month, standings: result.results };
}

async function cancelOuting(D, me, id, now) {
  const result = await D.batch([
    D.prepare(
      `UPDATE ifl_records SET deleted=1,version=version+1,title='',payload='{"links":[]}',modified=?3
      WHERE kind='calendar' AND version=1 AND (user_id,id) IN (SELECT r.member,r.cal FROM fs_rsvp r JOIN fs_outings e ON e.id=r.outing WHERE e.owner=?1 AND e.id=?2)`,
    ).bind(me, id, now),
    D.prepare("DELETE FROM fs_outings WHERE id=? AND owner=?").bind(id, me),
  ]);
  changed(result[1]);
}
async function write(D, me, b, now) {
  const { op } = b,
    id = key(b.id),
    actor = (sql, ...values) => D.prepare(sql).bind(me, id, ...values);
  if (["follow", "withdraw", "approve", "decline", "mute", "unmute"].includes(op)) {
    const target = await actor(PEOPLE + " SELECT user_id FROM people WHERE id=?2 AND user_id<>?1").first();
    if (!target) missing();
    const pair = (sql, ...args) => D.prepare(sql).bind(me, target.user_id, ...args);
    if (op === "follow") await pair("INSERT OR IGNORE INTO fs_follows(src,dst,made) VALUES(?,?,?)", now).run();
    if (op === "withdraw") await pair("DELETE FROM fs_follows WHERE src=?1 AND dst=?2").run();
    if (op === "approve") changed(await pair("UPDATE fs_follows SET approved=1 WHERE dst=?1 AND src=?2").run());
    if (op === "decline") await pair("DELETE FROM fs_follows WHERE dst=?1 AND src=?2").run();
    if (op === "mute") await pair("INSERT OR IGNORE INTO fs_mutes(src,dst) VALUES(?,?)").run();
    if (op === "unmute") await pair("DELETE FROM fs_mutes WHERE src=? AND dst=?").run();
    return {};
  }
  if (op === "joinClub") {
    await actor(
      PEOPLE + " INSERT OR IGNORE INTO fs_members(club,member,joined) SELECT id,?1,?3 FROM clubs WHERE id=?2",
      now,
    ).run();
  } else if (op === "leaveClub") {
    if (await actor("SELECT id FROM fs_clubs WHERE owner=?1 AND id=?2").first())
      fail(409, "You manage this club.");
    await D.batch([
      actor("UPDATE fs_posts SET club=NULL,scope='private',version=version+1 WHERE owner=?1 AND club=?2"),
      actor("DELETE FROM fs_members WHERE member=?1 AND club=?2"),
    ]);
  } else if (op === "closeClub") {
    changed(
      await actor(
        "DELETE FROM fs_clubs WHERE owner=?1 AND id=?2 AND NOT EXISTS(SELECT 1 FROM fs_outings WHERE club=?2 AND end>?3)",
        now,
      ).run(),
    );
  } else if (op === "compete") {
    changed(
      await actor(
        "UPDATE fs_members SET month=?3 WHERE member=?1 AND club=?2",
        bool(b.on) ? dateMonth(now) : null,
      ).run(),
    );
  } else if (op === "report") {
    changed(
      await actor(
        ACCESS +
          "INSERT OR IGNORE INTO fs_reports(member,post,made,reason) SELECT ?1,id,?3,?4 FROM posts WHERE id=?2 AND owner<>?1",
        now,
        text(b.reason, 180, "a reason"),
      ).run(),
    );
  } else if (op === "onlyMe") {
    changed(
      await actor(
        "UPDATE fs_posts SET scope='private',club=NULL,version=version+1 WHERE owner=?1 AND id=?2",
      ).run(),
    );
  } else if (op === "removePost") {
    changed(await actor("DELETE FROM fs_posts WHERE owner=?1 AND id=?2").run());
  } else if (op === "removeMessage") {
    changed(await actor("DELETE FROM fs_messages WHERE author=?1 AND id=?2").run());
  } else if (op === "send" || op === "heart" || op === "save") {
    const event = b.event === true,
      field = event ? "outing" : "post",
      table = event ? "outings" : "posts";
    if (op === "send") {
      const guard = event ? " AND EXISTS(SELECT 1 FROM fs_rsvp WHERE outing=?2 AND member=?1) AND end>?5" : "";
      const result = await actor(
        ACCESS +
          `INSERT OR IGNORE INTO fs_messages(id,author,${field},body,made)
        SELECT ?3,?1,id,?4,?5 FROM ${table} WHERE id=?2${guard}`,
        key(b.message),
        text(b.body, 360, "your message"),
        now,
      ).run();
      if (
        !result.meta.changes &&
        !(await D.prepare(`SELECT id FROM fs_messages WHERE author=? AND ${field}=? AND id=?`)
          .bind(me, id, b.message)
          .first())
      )
        missing();
    } else if (!bool(b.on)) {
      await actor(`DELETE FROM fs_marks WHERE member=?1 AND ${field}=?2 AND kind=?3`, op).run();
    } else {
      if (event && op === "heart") fail(400, "Choose an activity.");
      const guard = op !== "save" ? "" : event ? " AND shape IS NOT NULL" :
        " AND plot=1 AND EXISTS(SELECT 1 FROM fx_acts a WHERE a.id=posts.activity AND a.user_id=posts.owner AND a.indoor=0)";
      changed(
        await actor(
          ACCESS +
            `INSERT INTO fs_marks(member,kind,${field},made) SELECT ?1,?3,id,?4 FROM ${table}
        WHERE id=?2${guard} ON CONFLICT DO UPDATE SET made=excluded.made`,
          op,
          now,
        ).run(),
      );
    }
  } else fail(400, "Unknown Fitness action.");
  return {};
}

export async function social(env, user, b) {
  const me = user.id,
    now = Date.now();
  if (b.owner !== me) fail(409, "Your signed-in account has changed. Reopen Fitness.");
  const D = await database(env);
  const self = await D.prepare(
    `SELECT p.id,p.seen,p.notices,u.handle,u.name FROM fs_people p JOIN pg_users u ON u.id=p.user_id
    WHERE p.user_id=? AND u.delete_at IS NULL`,
  )
    .bind(me)
    .first();
  // Owner-only projection. Counts exclude pending requests and blocked accounts.
  // The gallery returns references; the existing image handler checks access again.
  if (b.op === "athlete") {
    if (!self) return {member:false};
    const after = b.after == null ? "" : key(b.after);
    const queries = [
      D.prepare(PEOPLE + ` SELECT
        (SELECT COUNT(*) FROM fs_follows f JOIN people p ON p.user_id=f.src WHERE f.dst=?1 AND f.approved=1) AS followers,
        (SELECT COUNT(*) FROM fs_follows f JOIN people p ON p.user_id=f.dst WHERE f.src=?1 AND f.approved=1) AS following`).bind(me)
    ];
    if (b.gallery === true) queries.push(
      D.prepare(ACCESS + ` SELECT p.id,p.version,p.title,p.activity FROM posts p JOIN fs_photos i ON i.post=p.id
        WHERE p.owner=?1 AND (?2='' OR (p.made,p.id)<(SELECT made,id FROM posts WHERE owner=?1 AND id=?2))
        ORDER BY p.made DESC,p.id DESC LIMIT 31`).bind(me,after)
    );
    const [counts, pictures] = await D.batch(queries);
    const photos = pictures?.results || [];
    return {member:true,profile:self.id,...counts.results[0],photos:photos.slice(0,30),more:photos.length>30};
  }
  if (b.op === "enable") {
    await D.prepare(
      "INSERT OR IGNORE INTO fs_people(user_id,id,created,seen) SELECT id,?,?,? FROM pg_users WHERE id=? AND delete_at IS NULL",
    )
      .bind(uid(), now, now, me)
      .run();
    return {};
  }
  if (b.home === true && (b.op === "feed" || (!self && b.op === "read"))) {
    const query = !self && b.op === "read" ? {} : b;
    const page = await timeline(D, me, now, query, !!self).all();
    return { ...timelineData(page), ...(b.op === "read" ? { me: null } : {}) };
  }
  if (!self) {
    if (b.op === "read") return { me: null };
    fail(403, "Join Fitness + first.");
  }
  const select = (q, ...args) => D.prepare(ACCESS + q).bind(me, ...args);
  if (
    b.op === "read" ||
    b.op === "saved" ||
    b.op === "calendar" ||
    b.op === "join" ||
    b.op === "leave" ||
    b.op === "cancel"
  )
    await organisedb(env);
  switch (b.op) {
    case "read":
      return snapshot(D, me, self, now, b);
    case "disable": {
      if (await D.prepare("SELECT id FROM fs_outings WHERE owner=? AND end>?").bind(me, now).first())
        fail(409, "Cancel your upcoming events first.");
      await D.prepare("DELETE FROM fs_people WHERE user_id=?").bind(me).run();
      return {};
    }
    case "seen":
      await D.prepare("UPDATE fs_people SET seen=? WHERE user_id=?").bind(now, me).run();
      return {};
    case "notices":
      await D.prepare("UPDATE fs_people SET notices=? WHERE user_id=?").bind(bool(b.on), me).run();
      return {};
    case "search": {
      if (b.profile != null) {
        const person = await select(SELECT_PEOPLE+" AND p.id=?2",key(b.profile)).first();
        return {people:person?[person]:[],clubs:[]};
      }
      const term = text(b.q, 64, "your search", true).toLowerCase();
      const [people, clubs] = await D.batch([
        select(
          SELECT_PEOPLE + " AND instr(lower(p.handle||' '||p.name),?2)>0 ORDER BY p.name LIMIT 50",
          term.replace(/^@/, ""),
        ),
        select(SELECT_CLUBS + " WHERE instr(lower(c.name||' '||c.place),?2)>0 ORDER BY c.name LIMIT 50", term),
      ]);
      return { people: people.results, clubs: clubs.results };
    }
    case "source": {
      const id = text(b.activity, 40, "your activity");
      const a = await D.prepare(
        "SELECT id,name,sum,start,sport,indoor,device FROM fx_acts WHERE user_id=? AND id=? AND sport IN ('ride','run') AND start<=?",
      )
        .bind(me, id, now)
        .first();
      if (!a) missing();
      const row = await select(SELECT_POSTS + "WHERE p.owner=?1 AND p.activity=?2", id).first();
      return {
        activity: { id, title: a.name, start: a.start, post: row?.id, ...stats(a) },
        post: row ? present(row) : null,
      };
    }
    case "feed":
      if (b.watch === true && b.person && b.person !== self.id && b.before == null) {
        // A friend's profile can include activities outside the selected feed.
        // Refresh their relationship and posts together, even with a filter on.
        const limit = readLimit(b.loaded);
        const [person, rows] = await D.batch([
          select(SELECT_PEOPLE+" AND p.id=?2",key(b.person)),
          postPage(D,me,b,limit),
        ]);
        return watched({people:person.results,...pageData(rows,limit)},b.revision);
      }
      return pageData(await postPage(D, me, b).all());
    case "saved": {
      const [posts, events] = await D.batch([
        select(
          SELECT_POSTS +
            "JOIN fs_marks s ON s.member=?1 AND s.kind='save' AND s.post=p.id WHERE p.plot=1 AND a.indoor=0 ORDER BY s.made DESC LIMIT 100",
        ),
        select(
          SELECT_EVENTS +
            "JOIN fs_marks s ON s.member=?1 AND s.kind='save' AND s.outing=e.id ORDER BY s.made DESC LIMIT 100",
        ),
      ]);
      return { posts: posts.results.map(present), events: events.results.map(eventData) };
    }
    case "thread":
      return thread(D, me, b.event === true ? "outing" : "post", key(b.id));
    case "board":
      return challenge(D, me, key(b.id), now);
    case "plan": {
      const p = await routePlan(env, me);
      return {
        plan: p
          ? {
              name: p.route.name,
              id: p.route.id,
              version: p.version,
              distance: p.route.metres,
              shape: publicTrack(p.route).shape,
            }
          : null,
      };
    }
    case "forecast":
    case "track": {
      const r = await select(
        "SELECT t.coords,e.start FROM fs_tracks t JOIN outings e ON e.id=t.outing WHERE e.id=?2",
        key(b.id),
      ).first();
      if (!r) missing();
      const coords = JSON.parse(r.coords);
      if (b.op === "track") return { coords };
      if (r.start > now + 7 * DAY) return { forecast: null };
      const [lon, lat] = coords[0],
        { hours } = await hoursAt(env, lat, lon);
      return { forecast: hours.find((h) => h.t <= r.start && h.t + 3600000 > r.start) || null };
    }
    case "post":
      return publish(D, me, b, now);
    case "createClub": {
      const id = uid(),
        name = text(b.name, 54, "the club name"),
        place = text(b.place, 70, "the town"),
        about = text(b.about, 280, "the introduction", true);
      if (!Number.isInteger(b.goal) || b.goal < 1 || b.goal > 5000)
        fail(400, "Choose a monthly distance from 1 to 5,000 km.");
      const [club] = await D.batch([
        D.prepare(
          "INSERT OR IGNORE INTO fs_clubs(id,owner,name,place,about,sport,goal,made) VALUES(?,?,?,?,?,?,?,?)",
        ).bind(id, me, name, place, about, sport(b.sport), b.goal, now),
        D.prepare("INSERT INTO fs_members(club,member,joined) SELECT ?,?,? WHERE changes()>0").bind(
          id,
          me,
          now,
        ),
      ]);
      if (!club.meta.changes) fail(409, "A club with that name already exists.");
      return { id };
    }
    case "createEvent":
      return newOuting(env, D, me, b, now);
    case "calendar":
    case "join":
    case "leave":
      return rsvp(D, me, key(b.id), b, now);
    case "cancel":
      await cancelOuting(D, me, key(b.id), now);
      return {};
    default:
      return write(D, me, b, now);
  }
}

// The account export includes the member's own text and choices. References
// use Fitness + IDs only, without copying other members' content or GPS tracks.
export async function exportSocialData(env, me) {
  const D = env.DB;
  if (!(await D.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='fs_people'").first()))
    return null;
  const profile = await D.prepare("SELECT id,created,seen,notices FROM fs_people WHERE user_id=?")
    .bind(me)
    .first();
  if (!profile) return null;
  const entries = {
    posts: "SELECT id,activity,title,caption,scope,club,plot,made FROM fs_posts WHERE owner=?",
    commentsAndChat: "SELECT id,post,outing,body,made FROM fs_messages WHERE author=?",
    reactionsAndSaves: "SELECT kind,post,outing,made FROM fs_marks WHERE member=?",
    clubs: "SELECT id,name,place,about,sport,goal,made FROM fs_clubs WHERE owner=?",
    memberships: "SELECT club,month,joined FROM fs_members WHERE member=?",
    events:
      "SELECT id,club,title,place,description,sport,start,end,distance,pace FROM fs_outings WHERE owner=?",
    going: "SELECT outing,made FROM fs_rsvp WHERE member=?",
    following:
      "SELECT p.id,f.approved,f.made FROM fs_follows f JOIN fs_people p ON p.user_id=f.dst WHERE f.src=?",
    followers:
      "SELECT p.id,f.approved,f.made FROM fs_follows f JOIN fs_people p ON p.user_id=f.src WHERE f.dst=?",
    muted: "SELECT p.id FROM fs_mutes m JOIN fs_people p ON p.user_id=m.dst WHERE m.src=?",
    reports: "SELECT post,reason,made FROM fs_reports WHERE member=?",
    astraEvents: "SELECT id,club,scope,title,course,kind,start FROM fs_astra_events WHERE host=?",
    astraEntries: "SELECT event,team,joined,metres,finish FROM fs_astra_entries WHERE rider=?",
    astraTimes: "SELECT course,seconds,trace,scope,made FROM fs_astra_times WHERE rider=?",
  };
  if(await D.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='fs_astra_timing'").first()){
    entries.astraBases="SELECT b.club,b.cafe FROM fs_astra_bases b JOIN fs_clubs c ON c.id=b.club WHERE c.owner=?";
    entries.astraCaptain="SELECT series,team FROM fs_astra_captains WHERE rider=?";
    entries.astraPlan="SELECT event,team,action FROM fs_astra_orders WHERE rider=?";
    entries.astraClock="SELECT event,stamp,sensor FROM fs_astra_timing WHERE rider=?";
    entries.astraRulings="SELECT event,reason,stamp FROM fs_astra_decisions WHERE rider=?";
  }
  const results = await D.batch(Object.values(entries).map((q) => D.prepare(q).bind(me)));
  return { profile, ...Object.fromEntries(Object.keys(entries).map((key, i) => [key, results[i].results])) };
}

const cafeRoads=[7,3,29,25,30,31];
const summitRoads=[9,10,11,12,14,15,17,18,19,20,22,23,26,27,28,30,31,32];
const summitPrefix="a57a600000000000000000000000000";
function validRegroup(point,course,dir){
  if(course)return point===24&&dir===1&&course===summitPrefix+course.at(-1)&&Object.hasOwn(astraCourses,"summit"+course.at(-1));
  return Number.isInteger(point)&&(point<0?cafeRoads.includes(-point):summitRoads.includes(point));
}

// A live ride has one short-lived position per rider. No activity record,
// device data or real coordinates are accepted. Recheck both friendships,
// blocks, mutes and opt-in on every snapshot, including the setup list.
export async function rideWorld(env, me, b) {
  const D=await database(env), now=Date.now(), cutoff=now-12000;
  if (b?.op==="leave") {
    const removed=await D.prepare("DELETE FROM fs_world WHERE rider=? AND session=?").bind(me,key(b.session)).run();
    if(removed.meta.changes&&b.relay&&(!b.course||/^[0-9a-f]{32}$/.test(b.course))&&(!b.room||/^[0-9a-f]{32}$/.test(b.room)))
      await leaseRelay(env,b.course||"",b.room,{leave:b.session,now});
    return {};
  }
  const join=b?.op==="join", pulse=b?.op==="move";
  const watch=b?.op==="watch",volcano=supportsVolcano(b);
  if (!join && !pulse && !watch && b?.op!=="list") fail(400,"Choose a ride action.");
  const course=b.course==null?"":key(b.course);
  const member=await D.prepare(PEOPLE+" SELECT id FROM people WHERE user_id=?1").bind(me).first();
  if (!member) fail(403,"Join Fitness + in Groups to ride with friends.");
  const race=b.room?await raceInfo(D,me,b.room,now):null;
  if(race){
    const expected=venueOf(race.kind)?.code||(race.course.startsWith("summit")?summitPrefix+race.course.at(-1):"");
    if(expected!==course||!race.team&&!watch)fail(403,"Join this event on the selected course.");
    if((join||pulse)&&now<race.start)fail(409,"This event has not started yet.");
  }
  const queries=[D.prepare("DELETE FROM fs_world WHERE updated<?").bind(cutoff)];
  let session;
  if (join || pulse) {
    const {edge,s,dir,speed,pick}=b;
    if (!validPosition(b,course,volcano)) fail(400,"Check the virtual position.");
    // Only an explicit join can create a session. A late pulse cannot undo leave.
    session=join?uid():key(b.session);
    queries.push(join ?
      D.prepare("INSERT OR REPLACE INTO fs_world(rider,session,updated,edge,metres,direction,speed,fork) VALUES(?1,?2,?3,?4,?5,?6,?7,?8)")
        .bind(me,session,now,edge,s,dir,speed,pick):
      D.prepare(`UPDATE fs_world SET updated=?3,edge=?4,metres=?5,direction=?6,speed=?7,fork=?8 WHERE rider=?1 AND session=?2
        AND COALESCE((SELECT event FROM fs_astra_here WHERE rider=?1),'')=?9`).bind(me,session,now,edge,s,dir,speed,pick,race?.id||""));
    const sizes=[10,6,8,7,10,6,3,3];
    if(b.kit!=null && (!Array.isArray(b.kit)||b.kit.length!==sizes.length ||
        sizes.some((limit,i)=>!Number.isInteger(b.kit[i])||b.kit[i]<0||b.kit[i]>=limit)))
      fail(400,"Choose a valid rider kit.");
    const {metres,seconds}=b.broadcast??{};
    if(b.broadcast!=null && (!Number.isInteger(metres)||metres<0||metres>3200000||
        !Number.isInteger(seconds)||seconds<0||seconds>86401))fail(400,"Invalid live display.");
    const {light,weather}=b.scene??{};
    if(b.scene!=null&&(!b.broadcast||!["day","gold","dusk","night","dawn","cycle"].includes(light)||!["live","rain","snow","clear"].includes(weather)))
      fail(400,"Invalid broadcast scene.");
    if(b.lane!=null&&(!Number.isFinite(b.lane)||Math.abs(b.lane)>3.45))fail(400,"Invalid riding line.");
    // Only the visible posture travels with a rider. Never share the
    // power, cadence or effort history behind it with friends or spectators.
    if(b.standing!=null&&typeof b.standing!=="boolean")fail(400,"Invalid riding posture.");
    const style=b.style==null?undefined:visibleStyle(b.style);
    // Optional, session-only reference to a fixed public landmark. Never
    // accept a rider's own label, position, personal track or event pin.
    const meet=b.meet??undefined;
    if(meet!=null&&(race||meet===32&&!volcano||!validRegroup(meet,course,dir)))
      fail(400,"Choose an Astra summit or café.");
    // Only a bounded relative age travels with the ephemeral pose. Server
    // timestamps, session expiry and timed event distances stay authoritative.
    const sampleMs=b.sampleMs??undefined;
    if(sampleMs!=null&&(!Number.isInteger(sampleMs)||sampleMs<0||sampleMs>750))
      fail(400,"Check the virtual position age.");
    const appearance=b.scene||b.standing!=null||style||meet!=null||sampleMs!=null?
      JSON.stringify({light,weather,style,standing:b.standing??undefined,meet,sampleMs}):null;
    // The conditional SELECT keeps a late move from re-enabling an ended
    // broadcast, even if the same account has already started another ride.
    queries.push(D.prepare("INSERT OR REPLACE INTO fs_world_view (rider,course,kit,lane,metres,seconds,scene) SELECT rider,?,?,?,?,?,? FROM fs_world WHERE rider=? AND session=? AND updated=? AND changes()=1")
      .bind(course,b.kit?JSON.stringify(b.kit):null,b.lane??null,metres??null,seconds??null,appearance,me,session,now));
    if(["wave","wait","nice","regroup","left","right","hazard","slow"].includes(b.gesture)||
      race&&typeof b.gesture==="string"&&Object.hasOwn(raceCalls,b.gesture)){
      queries.push(D.prepare("INSERT OR REPLACE INTO fs_astra_wave SELECT rider,?,? FROM fs_world WHERE rider=? AND session=? AND updated=?")
        .bind(b.gesture,now,me,session,now));
    }
    if(race){
      if(join)queries.push(D.prepare("INSERT OR REPLACE INTO fs_astra_here VALUES(?,?)").bind(me,race.id));
      recordProgress(D,queries,race,me,session,b,now);
    }
  }
  const sources=race?`FROM fs_astra_here h JOIN fs_astra_entries e ON h.event=e.event AND h.rider=e.rider
    JOIN fs_world w ON w.rider=h.rider JOIN people p ON p.user_id=w.rider`:
    `FROM fs_follows f JOIN fs_follows g ON g.src=f.dst AND g.dst=f.src
    JOIN fs_world w ON w.rider=f.dst JOIN people p ON p.user_id=w.rider`;
  queries.push(D.prepare(PEOPLE+`
    SELECT p.id,p.name,p.handle,w.updated,w.edge,w.metres AS s,w.direction AS dir,w.speed,w.fork AS pick,
      v.kit,v.lane,v.metres,v.seconds,v.scene,gst.gesture,gst.sent
    ${sources}
    LEFT JOIN fs_world_view v ON v.rider=w.rider
    LEFT JOIN fs_astra_wave gst ON gst.rider=w.rider AND gst.sent>?2+5500
    WHERE ${race?"h.event=?5 AND w.rider<>?1":"f.src=?1 AND f.approved=1 AND g.approved=1 AND NOT EXISTS(SELECT 1 FROM fs_astra_here WHERE rider=w.rider)"} AND w.updated>=?2
    ${volcano?"":b.paths===4?"AND w.edge<32 AND (w.fork<3 OR (w.edge+w.direction)%8<>0)":"AND w.edge<=24 AND w.fork<3"}
    AND COALESCE(v.course,'')=?3 AND (?4=0 OR v.metres IS NOT NULL)
    AND NOT EXISTS(SELECT 1 FROM fs_mutes m WHERE
      (m.src=?1 AND m.dst=w.rider) OR (m.src=w.rider AND m.dst=?1))
    ORDER BY w.updated DESC LIMIT 32`).bind(me,cutoff,course,Number(watch),...(race?[race.id]:[])));
  const result=await D.batch(queries);
  if (pulse && !result[1].meta.changes) fail(409,"Live ride expired. Reconnect from the pause screen.");
  const riders=result.at(-1).results.map(({kit,lane,metres,seconds,scene,gesture,sent,...row})=>{
    const {light,weather,standing,style,meet,sampleMs}=scene?JSON.parse(scene):{};
    return {...row,...(!race&&(join||pulse)&&meet!=null&&(volcano||meet!==32)?{meet}:{}),
      ...((join||pulse||watch)&&sampleMs!=null?{sampleMs}:{}),
      ...(style?{style}:{}),...(gesture?{gesture,sent}:{}),...(kit?{outfit:JSON.parse(kit)}:{}),...(lane!=null?{lane}:{}),
      ...(standing!=null?{standing}:{}),...(light?{scene:{light,weather}}:{}),...(metres!=null?{broadcast:{metres,seconds}}:{})};
  });
  // Only the filtered, current list is a grant. Clients cannot add a peer,
  // renew a session or change a race result over the socket.
  const resultPacket={session,now,riders};
  if(session && (b.relay===1||b.relay===2) && (riders.length||b.relay===2)){
    const token=await leaseRelay(env,course,race?.id,{
      id:member.id,session,now,course,peers:riders.map(r=>r.id),ticket:b.relay===1,...(volcano?{volcano:true}:{})
    });
    if(token)resultPacket.relay=token;
  }
  return resultPacket;
}

// Public, virtual courses only. Personal tracks and coordinates never enter
// the event calendar, the challenge board or a shared ghost.
export const astraCourses={
  region1:22645,region2:59731,region3:66233,region4:23731,region5:38660,region6:76704,region7:22772,
  volcano:33349,coastlands:42408,classics:104164,grandTour:179676,
  pass0:21914,pass1:55166,pass2:47305,pass3:58829,pass4:44981,pass5:22145,pass6:76335,pass7:63490,
  bays:22259,divide:188420,riviera:22727,skyline:21800,moor:36743,mesa:22864,glacier:40795,lake:21800,
  orchard:23791,cervo:31838,lungo:32994,pines:25549,serra:36542,bianca:34490,falcon:28105,traverse:82509,
  summit0:28400,summit1:21600,summit2:24800,summit3:14200,summit4:11600,summit5:16800,summit6:9500,summit7:26200,summit8:12400,
  rivieraBay:22259,north:51054,solara:46046,dolomites:76180,crystal:82640
};
const mutual=other=>`EXISTS(SELECT 1 FROM fs_follows a JOIN fs_follows b ON b.dst=a.src AND b.src=a.dst
  WHERE a.src=?1 AND a.dst=${other} AND a.approved=1 AND b.approved=1)`;
const audible=other=>`NOT EXISTS(SELECT 1 FROM fs_mutes m WHERE
  (m.src=?1 AND m.dst=${other}) OR (m.dst=?1 AND m.src=${other}))`;
const visibleRaces=PEOPLE+`, races AS (
 SELECT e.*,p.name AS creator,rr.series,rr.round FROM fs_astra_events e JOIN people p ON p.user_id=e.host
 LEFT JOIN fs_astra_rounds rr ON rr.event=e.id
 WHERE ${audible("e.host")} AND (host=?1 OR scope='public' OR
 (scope='friends' AND ${mutual("e.host")}) OR
 (scope='club' AND EXISTS(SELECT 1 FROM fs_members m WHERE member=?1 AND m.club=e.club)))) `;
async function raceInfo(D,me,id,now,history=false){
  const race=await D.prepare(visibleRaces+`SELECT r.*,e.team,e.metres,e.joined,e.finish,t.stamp
    FROM races r LEFT JOIN fs_astra_entries e ON e.event=r.id AND e.rider=?1
    LEFT JOIN fs_astra_timing t ON t.event=e.event AND t.rider=e.rider
    WHERE r.id=?2 AND r.start>?3`).bind(me,key(id),now-(history?90*DAY:12*3600000)).first();
  if(!race)fail(404,"This event is closed or unavailable.");
  return race;
}
// Cumulative road metres at the eight Lake circuit junctions, rounded to
// centimetres. Tested against the rider's generated roads so the worker
// does not need to generate the whole 3D world to check a position.
const lakeGates=[0,2832.10,5498.54,8164.98,10997.08,13614.59,16398.44,19182.29,21799.80];
function checkStage(race,venue,b,progress,goal){
  if(venue){
    const error=Math.abs(b.s-progress%venue.lap);
    if(b.dir!==1||b.s>venue.lap+.01||(progress<goal+200&&Math.min(error,venue.lap-error)>2))
      fail(400,"Check the circuit position.");
  }else if(race.course.startsWith("summit")){
    // A summit has an automatic turnaround, possibly during the last pulse.
    if(b.s>goal+.01||progress<goal+200&&Math.abs((b.dir===1?b.s:2*goal-b.s)-progress)>2)
      fail(400,"Check the climbing position.");
  }else if(race.series&&race.course==="lake"){
    const lap=lakeGates.at(-1);
    const error=Math.abs(lakeGates[b.edge]+b.s-progress%lap);
    if(b.dir!==1||b.edge>7||b.s>lakeGates[b.edge+1]-lakeGates[b.edge]+.02||
      progress<goal+200&&Math.min(error,lap-error)>2)
      fail(400,"Check the road race position.");
  }
}
// Scored stages and timed disciplines use the server clock. Clients report
// course metres and, only in a series, a power-source flag. The flag is
// self-reported, not proof of physical hardware. Never retain wattage.
function recordProgress(D,queries,race,me,session,b,now){
  const length=astraCourses[race.course],progress=b.progress??0;
  const venue=venueOf(race.kind),goal=eventLength(race.kind,length);
  const timed=race.series||venue||["tt","hill","endurance"].includes(race.kind);
  if(!Number.isInteger(progress)||progress<0||progress>(timed?goal+200:length+2)||
    (b.sensor!=null&&typeof b.sensor!=="boolean"))fail(400,"Invalid event distance.");
  if(race.finish!=null||progress<race.metres)return;
  const metres=Math.min(goal,progress),elapsed=now-race.start;
  if(timed){
    checkStage(race,venue,b,progress,goal);
    const last=race.stamp??Math.max(race.joined,race.start),interval=now-last;
    if(interval<0)return;
    if(progress>(now-Math.max(race.start,race.joined))*.035+10||progress>race.metres+interval*.035+65||(!race.stamp&&progress>65))
      fail(400,"Wait for the event clock to sync.");
    // Estimate a crossing only over consecutive pulses. A reconnect after a
    // gap uses arrival time rather than backdating the finish.
    const crossing=progress>goal&&race.stamp&&interval<=8000
      ? elapsed-Math.round(interval*(progress-goal)/(progress-race.metres)):elapsed;
    queries.push(D.prepare(`UPDATE fs_astra_entries SET metres=?3,finish=?4
      WHERE event=?1 AND rider=?2 AND finish IS NULL AND metres<=?3
      AND EXISTS(SELECT 1 FROM fs_world w JOIN fs_astra_here h ON h.rider=w.rider AND h.event=?1 WHERE w.rider=?2 AND w.session=?5 AND w.updated=?6)
      AND NOT EXISTS(SELECT 1 FROM fs_astra_timing t WHERE t.event=?1 AND t.rider=?2 AND t.stamp>?6)`)
      .bind(race.id,me,metres,metres===goal?crossing:null,session,now));
    queries.push(D.prepare(`INSERT INTO fs_astra_timing(event,rider,stamp,sensor)
      SELECT ?1,?2,?3,?4 WHERE changes()=1
      ON CONFLICT(event,rider) DO UPDATE SET stamp=excluded.stamp,sensor=MIN(sensor,excluded.sensor)`)
      .bind(race.id,me,now,race.series?Number(b.sensor===true):null));
    return;
  }
  // Team races score on the second rider. A relay is two sequential
  // half-course efforts per team. Only the current rider can score.
  const relay=race.kind==="relay";
  const ready=relay?` AND (SELECT COUNT(*) FROM fs_astra_entries z WHERE z.event=?1 AND z.team=?6 AND z.joined<e.joined)<2
   AND NOT EXISTS(SELECT 1 FROM fs_astra_entries z WHERE z.event=?1 AND z.team=?6 AND z.joined<e.joined AND z.finish IS NULL)`:"";
  const args=[race.id,me,metres,elapsed,session];
  if(relay)args.push(race.team);
  queries.push(D.prepare(`UPDATE fs_astra_entries AS e SET metres=MAX(metres,?3),finish=CASE WHEN ?3>=${goal} THEN ?4 ELSE NULL END
    WHERE event=?1 AND rider=?2 AND finish IS NULL AND EXISTS(SELECT 1 FROM fs_world w JOIN fs_astra_here h ON h.rider=w.rider AND h.event=?1 WHERE w.rider=?2 AND w.session=?5)
    AND ?3<=?4*.04+65${ready}`).bind(...args));
}

const boardFields=`p.id,p.name,e.team,e.metres,e.finish,e.joined,e.rider=?1 AS mine,t.sensor,d.reason AS ruling`;
const boardJoins=`FROM fs_astra_entries e JOIN people p ON p.user_id=e.rider
  LEFT JOIN fs_astra_timing t ON t.event=e.event AND t.rider=e.rider
  LEFT JOIN fs_astra_decisions d ON d.event=e.event AND d.rider=e.rider`;
async function raceBoard(D,me,race){
  // A filtered leaderboard cannot determine a rider's leg. Match the
  // scoring order without returning hidden profiles, distances or times.
  const slot=race.kind==="relay"?`,CASE WHEN e.rider=?1 THEN (
    SELECT CASE WHEN COUNT(*)=0 THEN 'first' WHEN COUNT(*)>1 THEN 'full'
      WHEN COUNT(z.finish)=0 THEN 'waiting' ELSE 'second' END
    FROM fs_astra_entries z WHERE z.event=e.event AND z.team=e.team AND z.joined<e.joined
  ) END AS relaySlot`:"";
  const {results}=await D.prepare(PEOPLE+` SELECT ${boardFields}${slot},capt.rider IS NOT NULL AS captain,o.action AS strategy,CASE WHEN qt.sensor=1 AND qd.event IS NULL THEN q.finish END AS qualifying
    ${boardJoins}
    LEFT JOIN fs_astra_captains capt ON capt.series=?3 AND capt.team=e.team AND capt.rider=e.rider
    LEFT JOIN fs_astra_orders o ON o.event=e.event AND o.rider=capt.rider AND o.team=?4
    LEFT JOIN fs_astra_rounds rounds ON rounds.series=?3 AND rounds.round=0
    LEFT JOIN fs_astra_entries q ON q.event=rounds.event AND q.rider=e.rider
    LEFT JOIN fs_astra_timing qt ON qt.event=q.event AND qt.rider=q.rider
    LEFT JOIN fs_astra_decisions qd ON qd.event=q.event AND qd.rider=q.rider
    WHERE e.event=?2 AND ${audible("e.rider")} ORDER BY e.joined,p.id LIMIT 100`).bind(me,race.id,race.series,race.team).all();
  if(race.series){
    const seeded=results.slice().sort((a,b)=>(a.qualifying??Infinity)-(b.qualifying??Infinity)||a.joined-b.joined);
    seeded.forEach((r,i)=>{r.grid=i+1;});
  }
  return results;
}

async function seriesBoard(D,me,race){
  if(!race.series)missing();
  const [rounds,rows]=await D.batch([
    D.prepare(visibleRaces+`SELECT id,title,kind,course,series,round,start,host=?1 AS mine FROM races WHERE series=?2 ORDER BY round`).bind(me,race.series),
    D.prepare(visibleRaces+`SELECT ${boardFields},r.round ${boardJoins}
      JOIN races r ON r.id=e.event WHERE r.series=?2 AND ${audible("e.rider")} AND e.finish IS NOT NULL
      ORDER BY r.round,e.joined,p.id LIMIT 400`).bind(me,race.series)
  ]);
  return {rounds:rounds.results,...championshipTable(rows.results)};
}

const voicePeers=PEOPLE+`, peers AS (
 SELECT p.user_id,p.id FROM people p JOIN fs_world w ON w.rider=p.user_id
 JOIN fs_astra_mic v ON v.rider=w.rider JOIN fs_world_view a ON a.rider=w.rider
 JOIN fs_world_view b ON b.rider=?1 AND b.course=a.course
 WHERE v.until_ms>?2 AND w.updated>?2-12000 AND ${mutual("p.user_id")} AND ${audible("p.user_id")}
 AND NOT EXISTS(SELECT 1 FROM fs_astra_here h WHERE h.rider=w.rider)) `;

async function voiceExchange(D,me,b,now,member){
  const stmt=(sql,...params)=>D.prepare(sql).bind(...params);
  const session=key(b.session);
  const own=await stmt("SELECT 1 FROM fs_world WHERE rider=? AND session=? AND updated>? AND NOT EXISTS(SELECT 1 FROM fs_astra_here WHERE rider=?)",me,session,now-12000,me).first();
  if(!own)fail(403,"Ride with mutual friends first.");
  if(b.op==="signal"){
    const peer=await stmt(voicePeers+" SELECT user_id FROM peers WHERE id=?3",me,now,key(b.to)).first();
    if(!peer||!["offer","answer"].includes(b.type)||typeof b.sdp!=="string"||b.sdp.length>18000||!b.sdp.startsWith("v=0"))fail(400,"Call unavailable.");
    await stmt("INSERT OR REPLACE INTO fs_astra_signals SELECT rider,?,?,? FROM fs_astra_mic WHERE rider=? AND until_ms>?",
      peer.user_id,now,JSON.stringify({type:b.type,sdp:b.sdp}),me,now).run();
    return {};
  }
  if(!b.on){
    await stmt("DELETE FROM fs_astra_mic WHERE rider=?",me).run();
    return {};
  }
  const results=await D.batch([
    stmt("DELETE FROM fs_astra_mic WHERE until_ms<=?",now),
    stmt("DELETE FROM fs_astra_signals WHERE made<?",now-15000),
    stmt("INSERT INTO fs_astra_mic VALUES(?,?) ON CONFLICT(rider) DO UPDATE SET until_ms=excluded.until_ms",me,now+9600),
    stmt(voicePeers+" SELECT id FROM peers LIMIT 12",me,now),
    stmt(voicePeers+" SELECT p.id,s.packet FROM fs_astra_signals s JOIN peers p ON p.user_id=s.src WHERE dst=?1",me,now),
    stmt("DELETE FROM fs_astra_signals WHERE dst=?",me)
  ]);
  return {id:member.id,peers:results[3].results.map(p=>p.id),signals:results[4].results.map(r=>({id:r.id,...JSON.parse(r.packet)}))};
}

export async function astra(env,me,b){
  const D=await database(env),now=Date.now();
  const stmt=(sql,...params)=>D.prepare(sql).bind(...params);
  if(b?.op==="companion")return companion(D,me,b,now,{push:alert=>rideAlertPush(env,me,alert)});
  const member=await stmt(PEOPLE+" SELECT id FROM people WHERE user_id=?1",me).first();
  if(!member)fail(403,"Join Fitness + in Groups to use live events.");
  if(b?.op==="voice"||b?.op==="signal")return voiceExchange(D,me,b,now,member);
  const course=()=>typeof b.course==="string"&&Object.hasOwn(astraCourses,b.course)?b.course:fail(400,"Choose an Astra course.");
  switch(b?.op){
    // A club can designate an existing virtual landmark. Membership never
    // grants access to positions, broadcasts or private geographical data.
    case "base":{
      const club=key(b.club);
      if(b.cafe!==null&&!cafeRoads.includes(b.cafe))fail(400,"Choose an Astra café.");
      if(b.cafe===null){
        await stmt("DELETE FROM fs_astra_bases WHERE club=? AND EXISTS (SELECT 1 FROM fs_clubs WHERE id=? AND owner=?)",club,club,me).run();
      }else{
        changed(await stmt("INSERT OR REPLACE INTO fs_astra_bases(club,cafe) SELECT id,? FROM fs_clubs WHERE id=? AND owner=?",b.cafe,club,me).run());
      }
      return {};
    }
    case "bases":{
      const {results}=await stmt(PEOPLE+` SELECT c.id,c.name,c.owner=?1 AS mine,b.cafe FROM clubs c
        JOIN fs_members m ON m.club=c.id AND m.member=?1 LEFT JOIN fs_astra_bases b ON b.club=c.id
        WHERE b.cafe IS NOT NULL OR c.owner=?1 ORDER BY c.name LIMIT 50`,me).all();
      return {clubs:results};
    }
    case "share":{
      const c=course(),trace=b.trace;
      if(!["friends","public"].includes(b.scope)||!Array.isArray(trace)||trace.length<2||trace.length>2600)fail(400,"Choose an audience and a complete ride.");
      let time=0,d=0;
      for(const [i,v] of trace.entries()){
        if(!Array.isArray(v)||v.length!==2||!v.every(Number.isInteger)||v[0]>864000||
          (!i?(v[0]!==0||v[1]!==0):(v[0]<=time||v[1]<d||v[1]-d>(v[0]-time)*4+6)))fail(400,"Invalid ride split.");
        [time,d]=v;
      }
      if(Math.abs(d-astraCourses[c])>2)fail(400,"Complete the course to share a time.");
      await stmt("INSERT OR REPLACE INTO fs_astra_times VALUES(?,?,?,?,?,?)",me,c,time/10,JSON.stringify(trace),b.scope,now).run();
      return {};
    }
    case "remove":
      await stmt("DELETE FROM fs_astra_times WHERE rider=? AND course=?",me,course()).run();
      return {};
    case "board":case "ghost":{
      const visible=PEOPLE+` SELECT p.id,p.name,s.seconds,s.made,s.scope,s.rider=?1 AS mine${b.op==="ghost"?",s.trace":""}
        FROM fs_astra_times s JOIN people p ON s.rider=p.user_id WHERE s.course=?2 AND ${audible("s.rider")}
        AND (s.rider=?1 OR s.scope='public' OR ${mutual("s.rider")})`;
      if(b.op==="ghost"){
        const r=await stmt(visible+" AND p.id=?3",me,course(),key(b.id)).first();
        if(!r)missing();
        return {label:r.name,trace:JSON.parse(r.trace),seconds:r.seconds};
      }
      return {times:(await stmt(visible+" AND made>=?3 ORDER BY seconds,made LIMIT 50",me,course(),
        b.week?Math.floor((now+3*DAY)/(7*DAY))*7*DAY-3*DAY:0).all()).results};
    }
    case "create":{
      if(typeof b.kind!=="string"||!Object.hasOwn(formats,b.kind)||!["club","friends","public"].includes(b.scope)||
        !Number.isInteger(b.start)||b.start<now-120000||b.start>now+DAY*60)fail(400,"Check your event details.");
      const club=b.scope==="club"?key(b.club):null;
      if(club&&!await stmt("SELECT 1 FROM fs_members WHERE member=? AND club=?",me,club).first())fail(403,"Join this club first.");
      const id=uid(),title=text(b.title,60,"event name"),chosen=course();
      if(!eligibleCourse(b.kind,chosen))fail(400,"Choose a course for this discipline.");
      const rounds=b.kind==="series"?championship:[{kind:b.kind,course:chosen}];
      const writes=[
        // Remove an entire championship at once, including eligibility and
        // steward decisions. Keep the short retention window for other rides.
        stmt(`DELETE FROM fs_astra_events WHERE start<? AND id NOT IN (SELECT event FROM fs_astra_rounds)`,now-DAY*3),
        stmt(`DELETE FROM fs_astra_events WHERE id IN (
          SELECT a.event FROM fs_astra_rounds a JOIN fs_astra_events first ON first.id=a.series WHERE first.start<?)`,now-DAY*90)
      ];
      for(const [i,r] of rounds.entries()){
        const event=i?uid():id;
        writes.push(stmt("INSERT INTO fs_astra_events VALUES(?,?,?,?,?,?,?,?)",event,me,club,b.scope,title,r.course,r.kind,b.start+i*DAY),
          stmt("INSERT INTO fs_astra_entries(event,rider,team,joined) VALUES(?,?,?,?)",event,me,1,now));
        if(b.kind==="series")writes.push(stmt("INSERT INTO fs_astra_rounds VALUES(?,?,?)",event,id,i));
      }
      await D.batch(writes);
      return {id};
    }
    case "events":{
      const [races,clubs,series]=await D.batch([
        stmt(visibleRaces+` SELECT r.id,r.title,r.kind,r.scope,r.start,r.creator,r.course,r.host=?1 AS mine,r.club,e.team,r.series,r.round
          FROM races r LEFT JOIN fs_astra_entries e ON e.event=r.id AND e.rider=?1 WHERE r.start>?2
          AND (?3 OR r.course<>'volcano') ORDER BY r.start LIMIT 80`,me,now-12*3600000,Number(b.volcano===true)),
        stmt(PEOPLE+" SELECT c.id,c.name FROM clubs c JOIN fs_members m ON m.club=c.id WHERE member=?1",me),
        stmt(visibleRaces+` SELECT r.id,r.title,r.start,r.host=?1 AS mine,e.team
          FROM races r LEFT JOIN fs_astra_entries e ON e.event=r.id AND e.rider=?1
          WHERE r.round=0 AND r.start>?2 ORDER BY e.team IS NULL,r.start DESC LIMIT 32`,me,now-90*DAY)
      ]);
      return {now,events:races.results,clubs:clubs.results,series:series.results};
    }
    case "exit":{
      // Allow withdrawal even after a club or friendship change. Respond
      // identically for unknown, inaccessible and already-left events.
      const id=key(b.id);
      const ids="SELECT ?2 UNION SELECT event FROM fs_astra_rounds WHERE series=(SELECT series FROM fs_astra_rounds WHERE event=?2)";
      await D.batch([stmt(`DELETE FROM fs_astra_entries WHERE rider=?1 AND event IN (${ids})`,me,id),
        stmt(`DELETE FROM fs_world WHERE rider=?1 AND EXISTS(SELECT 1 FROM fs_astra_here WHERE rider=?1 AND event IN (${ids}))`,me,id)]);
      return {};
    }
    case "championship":case "ruling":case "captain":case "plan":case "enter":case "cancel":case "results":{
      const race=await raceInfo(D,me,b.id,now,b.op!=="enter");
      if(b.op==="championship")return seriesBoard(D,me,race);
      if(b.op==="results"){
        const rows=await raceBoard(D,me,race);
        const action=rows.find(r=>r.strategy)?.strategy;
        return {now,rows,plan:plans[action]||""};
      }
      if(b.op==="captain"){
        if(race.host!==me||!race.series)fail(403,"Only the championship organiser can appoint a captain.");
        if(![1,2].includes(b.team))fail(400,"Choose a team.");
        if(b.rider===null){
          await stmt("DELETE FROM fs_astra_captains WHERE series=? AND team=?",race.series,b.team).run();
          return {};
        }
        // Captaincy and per-round orders are revoked automatically when
        // the captain leaves, is replaced or the championship is removed.
        const entry=await stmt(PEOPLE+` SELECT e.rider FROM fs_astra_entries e JOIN people p ON p.user_id=e.rider
          WHERE e.event=?2 AND e.team=?3 AND p.id=?4 AND ${audible("e.rider")}`,me,race.series,b.team,key(b.rider)).first();
        if(!entry)missing();
        await stmt(`INSERT OR REPLACE INTO fs_astra_captains SELECT ?1,?2,?3
          WHERE NOT EXISTS(SELECT 1 FROM fs_astra_captains WHERE series=?1 AND team=?2 AND rider=?3)`,
          race.series,b.team,entry.rider).run();
        return {};
      }
      if(b.op==="plan"){
        if(!race.series||!race.team||race.start<=now-12*3600000)fail(403,"Choose an active championship round.");
        if(typeof b.action!=="string"||b.action&&!Object.hasOwn(plans,b.action))fail(400,"Choose a team plan.");
        const w=await stmt(`INSERT OR REPLACE INTO fs_astra_orders SELECT ?1,series,team,rider,?2
          FROM fs_astra_captains WHERE series=?3 AND team=?4 AND rider=?5`,
          race.id,b.action,race.series,race.team,me).run();
        if(!w.meta.changes)fail(403,"Only your team captain can set the plan.");
        return {};
      }
      if(b.op==="ruling"){
        if(race.host!==me||race.kind==="group")fail(403,"Only the race organiser can review a finish.");
        if(typeof b.reason!=="string"||b.reason&&!Object.hasOwn(reviews,b.reason))fail(400,"Choose a review reason.");
        const entry=await stmt(PEOPLE+` SELECT e.rider FROM fs_astra_entries e JOIN people p ON p.user_id=e.rider
          WHERE e.event=?2 AND p.id=?3 AND e.finish IS NOT NULL AND ${audible("e.rider")}`,me,race.id,key(b.rider)).first();
        if(!entry)missing();
        if(!b.reason)await stmt("DELETE FROM fs_astra_decisions WHERE event=? AND rider=?",race.id,entry.rider).run();
        else await stmt("INSERT OR REPLACE INTO fs_astra_decisions VALUES(?,?,?,?)",race.id,entry.rider,b.reason,now).run();
        return {};
      }
      // One enrolment covers every round. The subquery is fixed here, never
      // supplied by the client. Club and friendship visibility was rechecked
      // by raceInfo against the same host/scope for every round.
      const ids=race.series?"SELECT event FROM fs_astra_rounds WHERE series=?2":"SELECT ?2";
      const set=race.series||race.id;
      if(b.op==="enter"){
        if(![1,2].includes(b.team))fail(400,"Choose a team.");
        if(race.team)return {};
        if(race.kind==="relay"){
          // Reserve the leg and order it in the same write. The handoff
          // check uses joined strictly, even if two requests share a clock tick.
          const entry=await stmt(`INSERT OR IGNORE INTO fs_astra_entries(event,rider,team,joined)
            SELECT ?2,?1,?3,MAX(?4,COALESCE(MAX(joined)+1,?4))
            FROM fs_astra_entries WHERE event=?2 AND team=?3
            HAVING COUNT(*)<2 AND EXISTS(SELECT 1 FROM fs_astra_events WHERE id=?2)`,me,set,b.team,now).run();
          if(!entry.meta.changes&&!(await stmt("SELECT 1 FROM fs_astra_entries WHERE event=? AND rider=?",set,me).first()))
            fail(409,"Both relay legs on this team are filled.");
          return {};
        }
        const result=await stmt(`INSERT OR IGNORE INTO fs_astra_entries(event,rider,team,joined)
          SELECT id,?1,?3,?4 FROM fs_astra_events WHERE id IN (${ids})
          AND (SELECT COUNT(*) FROM fs_astra_entries WHERE event=?2)<100`,me,set,b.team,now).run();
        if(!result.meta.changes)fail(409,"The event is full.");
      }else if(b.op==="cancel"){
        if(race.host!==me)missing();
        const result=await D.batch([
          stmt(`DELETE FROM fs_world WHERE rider IN (SELECT rider FROM fs_astra_here WHERE event IN (${ids}))
            AND EXISTS (SELECT 1 FROM fs_astra_events WHERE host=?1 AND id=?2)`,me,set),
          stmt(`DELETE FROM fs_astra_events WHERE host=?1 AND id IN (${ids})`,me,set)
        ]);
        changed(result[1]);
      }
      return {};
    }
    default:fail(400,"Choose an Astra action.");
  }
}
