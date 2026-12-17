// Chat (/pigeon) — the server half.
//
// What this side knows: accounts (email, handle, a hash of a password-derived
// proof), public keys, who is friends with whom, and when each pigeon lands.
// What it never sees: passwords, private keys, message text or photos. Phones
// encrypt everything before upload; this code stores and relays ciphertext.
//
// Storage: D1 (env.DB) for everything structured, R2 (env.BIO_R2) for the
// encrypted photo blobs under pigeon/. Tables are created on first use.

import { schemaSetup } from "./_schema.js";
import { HttpError } from "./_http.js";
import {capturedAccountMatches} from "./_security-policy.js";
import { SITE } from "./_email.js";
import { publicApp } from "./_canonical.js";
import { siteOf, homeSite, appsSite, appOrigin, hubOrigins, cfOf } from "./_sites.js";
export { HttpError };

export const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;
export const SPEED_KMH = 80;             // a homing pigeon's cruising speed
export const MIN_FLIGHT = 5 * MIN;
export const MAX_FLIGHT = 3 * DAY;
export const MAX_SCHEDULE = 30 * DAY;    // how far ahead a pigeon can be told to land
export const LAYOVER = HOUR;             // a stopover: how long it rests with the friend on the way
export const PHOTO_TTL = DAY;            // photos are deleted 24 h after they land
export const SWIFT_MAX = 9;              // swift pigeons: 2× speed, 9 a day
export const TURBO_MAX = 3;              // turbo pigeons: 3× speed, 3 a day
export const ROCKET_MAX = 1;             // rocket pigeons: 9× speed, 1 a day
// Pigeon Death (each person's choice): what they send flies 1.25× faster, but
// 1 in 100 never arrives. Its fate is drawn on take-off and kept secret until
// the moment it's lost, somewhere along the way.
export const RISKY_SPEED = 1.25, RISKY_LOSS = 0.01;
export const isLost = (m, t) => m.lost_at != null && t >= m.lost_at;
// how fast a message's pigeon flies: its kind, plus Pigeon Death if it was on
export const msgSpeed = (m) => PIGEONS[m.pigeon || (m.swift ? "swift" : "standard")].speed * (m.risky ? RISKY_SPEED : 1);
// Wind changes how fast a pigeon cruises (80 km/h, plus or minus what blows its
// way); the 5-minute and 3-day limits still apply after it. So it's measured
// as distance: a 25% tailwind makes the route fly like one 20% shorter.
// Kinds of pigeon. Standard is free but waits its turn; swift, turbo and rocket
// can fly any time and come from a loft that refills through the day.
export const PIGEONS = {
  standard: { speed: 1, waits: true },
  swift: { speed: 2, max: SWIFT_MAX, every: DAY / SWIFT_MAX, col: "swift", atCol: "swift_at" },
  turbo: { speed: 3, max: TURBO_MAX, every: DAY / TURBO_MAX, col: "turbo", atCol: "turbo_at" },
  rocket: { speed: 9, max: ROCKET_MAX, every: DAY / ROCKET_MAX, col: "rocket", atCol: "rocket_at" },
  // a secret: start a message with /dumb. 3× slower, waits its turn like standard
  dumb: { speed: 1 / 3, waits: true },
};
// Mystery pigeons: one a day, from no loft and on no one's turn, but which kind
// turns up (and so when it lands) is drawn as it takes off: maybe a rocket, maybe a dumb one.
export const MYSTERY = { max: 1, every: DAY, col: "mystery", atCol: "mystery_at" };
// Space pigeons (functions/_moon.js): the only ones off the Earth (and the orbital one round it), from lofts of their own
export const LUNAR_LOFTS = { lunar: { max: 3, every: DAY / 3, col: "lunar", atCol: "lunar_at" }, lunarx: { max: 1, every: DAY, col: "lunarx", atCol: "lunarx_at" },
  laser: { max: 5, every: DAY / 5, col: "laser", atCol: "laser_at" }, orbital: { max: 2, every: DAY / 2, col: "orbital", atCol: "orbital_at" } };
export const MYSTERY_ODDS = [["dumb", 10], ["standard", 32], ["swift", 30], ["turbo", 19], ["rocket", 9]];   // out of 100
export function drawMystery() {
  const r = (crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32) * 100;
  let a = 0;
  for (const [k, w] of MYSTERY_ODDS) { a += w; if (r < a) return k; }
  return "standard";
}
export const DEFAULT_KM = 500;           // if the recipient hasn't set a roost
export const HANDLE_EVERY = DAY;         // handles can change once a day
export const MAX_AVATAR = 400 * 1024;    // the phone sends a 512px JPEG, well under this
export const MAX_POSTER = 2 * 1024 * 1024;   // the poster: the same photo at most 1600px on its longer side
export const SESSION_TTL = 180 * DAY;
export const SESSION_MAX = 365 * DAY;     // (however much it's used: functions/_pigeon.js sessionUser)

const enc = new TextEncoder();


export function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...headers },
  });
}

// An open chat is asked for every 15 s: each answer carries a tag (a hash of what it says, but not when), and a phone
// that sends back the tag of the copy it has is told only that nothing has changed, not sent it all again.
export async function chatJson(request, t, out) {
  const tag = hex(await sha256(JSON.stringify(out))).slice(0, 16);
  return json(new URL(request.url).searchParams.get("tag") === tag ? { now: t, tag, same: true } : { now: t, tag, ...out });
}

// D1 binds at most 100 parameters a statement: lists for IN (...) go in slices.
export const chunks = (a, n = 90) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

/* ---------------- encoding ---------------- */
export function b64url(buf) {
  const u = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function fromB64url(str) {
  str = String(str || "").replace(/-/g, "+").replace(/_/g, "/");
  while (str.length % 4) str += "=";
  let bin;
  try { bin = atob(str); } catch (_) { throw new HttpError(400, "That request had a malformed field."); }
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}
export async function sha256(data) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", typeof data === "string" ? enc.encode(data) : data));
}
export const hex = (u) => [...u].map((b) => b.toString(16).padStart(2, "0")).join("");
export function safeEqual(a, b) {
  a = String(a); b = String(b);
  let out = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1));
  return out === 0;
}
export const randomToken = (n = 32) => b64url(crypto.getRandomValues(new Uint8Array(n)));

/* ---------------- database ---------------- */
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS pg_users (
     id TEXT PRIMARY KEY, handle TEXT NOT NULL UNIQUE, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
     pub TEXT NOT NULL, salt TEXT NOT NULL, proof_hash TEXT NOT NULL, vault TEXT NOT NULL,
     lat REAL, lon REAL, place TEXT, swift INTEGER NOT NULL, swift_at INTEGER NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS pg_sessions (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at INTEGER NOT NULL, seen_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS pg_sessions_user ON pg_sessions(user_id)`,
  `CREATE TABLE IF NOT EXISTS pg_passkeys (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL, public_key TEXT NOT NULL, alg INTEGER NOT NULL,
     label TEXT, vault TEXT, created_at INTEGER NOT NULL, used_at INTEGER)`,
  `CREATE INDEX IF NOT EXISTS pg_passkeys_user ON pg_passkeys(user_id)`,
  `CREATE TABLE IF NOT EXISTS pg_challenges (challenge TEXT PRIMARY KEY, mode TEXT NOT NULL, user_id TEXT, expires_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS pg_links (a TEXT NOT NULL, b TEXT NOT NULL, status TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (a, b))`,
  `CREATE INDEX IF NOT EXISTS pg_links_b ON pg_links(b)`,
  `CREATE TABLE IF NOT EXISTS pg_msgs (
     id TEXT PRIMARY KEY, sender TEXT NOT NULL, recipient TEXT NOT NULL, ct TEXT NOT NULL,
     photo INTEGER NOT NULL DEFAULT 0, photo_size INTEGER, swift INTEGER NOT NULL DEFAULT 0, km REAL NOT NULL,
     sent_at INTEGER NOT NULL, deliver_at INTEGER NOT NULL, expires_at INTEGER, read_at INTEGER,
     from_lat REAL, from_lon REAL, from_place TEXT, to_lat REAL, to_lon REAL, to_place TEXT)`,
  `CREATE INDEX IF NOT EXISTS pg_msgs_pair ON pg_msgs(sender, recipient, sent_at)`,
  `CREATE INDEX IF NOT EXISTS pg_msgs_to ON pg_msgs(recipient, read_at)`,
  `CREATE INDEX IF NOT EXISTS pg_msgs_photo ON pg_msgs(photo, expires_at)`,
  `CREATE TABLE IF NOT EXISTS pg_limits (key TEXT PRIMARY KEY, count INTEGER NOT NULL, reset_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS pg_meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS pg_wxcache (cell TEXT PRIMARY KEY, at INTEGER NOT NULL, w TEXT NOT NULL)`,
  // who joined, left or renamed a group, shown in its chat, so no one is added without everyone seeing
  `CREATE TABLE IF NOT EXISTS pg_gevents (group_id TEXT NOT NULL, at INTEGER NOT NULL, kind TEXT NOT NULL, actor TEXT NOT NULL, actor_name TEXT NOT NULL, target TEXT, target_name TEXT)`,
  `CREATE INDEX IF NOT EXISTS pg_gevents_group ON pg_gevents(group_id, at)`,
  // handles given up (changed, or the account deleted) stay held for 30 days, so no one can step into them
  `CREATE TABLE IF NOT EXISTS pg_handles_held (handle TEXT PRIMARY KEY, user_id TEXT, until INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS pg_resets (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_by TEXT NOT NULL,
     created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, used_at INTEGER)`,
  `CREATE INDEX IF NOT EXISTS pg_resets_user ON pg_resets(user_id)`,
  `CREATE TABLE IF NOT EXISTS pg_push (endpoint TEXT PRIMARY KEY, user_id TEXT NOT NULL, session TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS pg_push_user ON pg_push(user_id)`,
  `CREATE TABLE IF NOT EXISTS pg_admin_log (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, action TEXT NOT NULL, target TEXT, detail TEXT)`,
  // Groups (functions/_groups.js). A message is stored once (body sealed under
  // its own key, which the sender keeps a sealed copy of) and flies as one
  // delivery per member: their copy of the key, distance, landing and fate.
  `CREATE TABLE IF NOT EXISTS pg_groups (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_by TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS pg_group_members (group_id TEXT NOT NULL, user_id TEXT NOT NULL, added_by TEXT NOT NULL, joined_at INTEGER NOT NULL,
     muted INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (group_id, user_id))`,
  `CREATE INDEX IF NOT EXISTS pg_group_members_user ON pg_group_members(user_id)`,
  `CREATE TABLE IF NOT EXISTS pg_gmsgs (id TEXT PRIMARY KEY, group_id TEXT NOT NULL, sender TEXT NOT NULL, body TEXT NOT NULL, sender_key TEXT NOT NULL,
     photo INTEGER NOT NULL DEFAULT 0, photo_size INTEGER, pigeon TEXT NOT NULL, risky INTEGER NOT NULL DEFAULT 0, sent_at INTEGER NOT NULL, expires_at INTEGER,
     from_lat REAL, from_lon REAL, from_place TEXT)`,
  `CREATE INDEX IF NOT EXISTS pg_gmsgs_group ON pg_gmsgs(group_id, sent_at)`,
  `CREATE INDEX IF NOT EXISTS pg_gmsgs_photo ON pg_gmsgs(photo, expires_at)`,
  // (what someone's sent: counted for their account and their log without reading every group message; with the id, so
  // a question that also names the messages still goes straight to them)
  `CREATE INDEX IF NOT EXISTS pg_gmsgs_sender ON pg_gmsgs(sender, id)`,
  `CREATE TABLE IF NOT EXISTS pg_gdeliv (msg_id TEXT NOT NULL, user_id TEXT NOT NULL, wrap TEXT NOT NULL, km REAL NOT NULL, deliver_at INTEGER NOT NULL,
     lost_at INTEGER, read_at INTEGER, notified_at INTEGER, to_lat REAL, to_lon REAL, to_place TEXT, legs TEXT, PRIMARY KEY (msg_id, user_id))`,
  `CREATE INDEX IF NOT EXISTS pg_gdeliv_user ON pg_gdeliv(user_id, deliver_at)`,
  // reactions (functions/_reacts.js): sealed, one per person per message
  `CREATE TABLE IF NOT EXISTS pg_reacts (id TEXT PRIMARY KEY, msg_id TEXT NOT NULL, group_id TEXT, sender TEXT NOT NULL, recipient TEXT,
     ct TEXT NOT NULL, keys TEXT, sent_at INTEGER NOT NULL, deliver_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS pg_reacts_msg ON pg_reacts(msg_id)`,
];
// Columns added after launch. SQLite has no "ADD COLUMN IF NOT EXISTS", so a
// duplicate-column error just means the column is already there.
// Ids the phones choose (messages, group messages, reactions) share one
// space: a reaction can't take a message's id, nor a group message a direct one.
SCHEMA.push("CREATE TABLE IF NOT EXISTS pg_ids (id TEXT PRIMARY KEY, kind TEXT NOT NULL, at INTEGER NOT NULL)");
// What each pigeon did, kept after its message has gone (functions/_retention.js)
SCHEMA.push(
  `CREATE TABLE IF NOT EXISTS pg_flights (id TEXT PRIMARY KEY, msg_id TEXT NOT NULL, sender TEXT NOT NULL, recipient TEXT, grp INTEGER NOT NULL DEFAULT 0,
    group_id TEXT, pigeon TEXT, km REAL, sent_at INTEGER NOT NULL, deliver_at INTEGER, lost_at INTEGER, recalled INTEGER, wind REAL, from_place TEXT,
    to_place TEXT, risky INTEGER, from_lon REAL, to_lon REAL, wx_ms INTEGER, dodged INTEGER, shelter_ms INTEGER, ship INTEGER, moon TEXT)`,
  "CREATE INDEX IF NOT EXISTS pg_flights_sender ON pg_flights(sender, sent_at)",
  "CREATE INDEX IF NOT EXISTS pg_flights_to ON pg_flights(recipient)",
  "CREATE INDEX IF NOT EXISTS pg_flights_msg ON pg_flights(msg_id)",
);
// The passport (functions/_passport.js): every place each person's pigeons have flown over, and each flight stamped once
SCHEMA.push(`CREATE TABLE IF NOT EXISTS pg_passport (user_id TEXT NOT NULL, place TEXT NOT NULL, first_at INTEGER NOT NULL, first_id TEXT, first_ord INTEGER, n INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (user_id, place))`);
SCHEMA.push("CREATE INDEX IF NOT EXISTS pg_passport_first ON pg_passport(first_id)");
SCHEMA.push("CREATE TABLE IF NOT EXISTS pg_stamped (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, at INTEGER NOT NULL, places TEXT)", "CREATE INDEX IF NOT EXISTS pg_stamped_user ON pg_stamped(user_id)");
// invites: sign-up is by one-time link (only its hash is kept), made by the site owner
SCHEMA.push("CREATE TABLE IF NOT EXISTS pg_invites (hash TEXT PRIMARY KEY, id TEXT NOT NULL UNIQUE, note TEXT, created_at INTEGER NOT NULL, used_at INTEGER, used_by TEXT, revoked_at INTEGER)");
// feathers (functions/_feathers.js): a ledger of what each person earned and spent, and what they bought
SCHEMA.push("CREATE TABLE IF NOT EXISTS pg_feathers (user_id TEXT NOT NULL, ref TEXT NOT NULL, n INTEGER NOT NULL, at INTEGER NOT NULL, why TEXT, PRIMARY KEY (user_id, ref))",
  "CREATE TABLE IF NOT EXISTS pg_kit (user_id TEXT NOT NULL, item TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (user_id, item))");
// landmark postmarks (functions/_landmarks.js): each person's collection (pg_stamped.marks: each flight's)
SCHEMA.push("CREATE TABLE IF NOT EXISTS pg_postmarks (user_id TEXT NOT NULL, mark TEXT NOT NULL, first_at INTEGER NOT NULL, first_id TEXT, n INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (user_id, mark))");
// Near misses: two pigeons that came within a few miles in mid-air (a < b, by id), where and when
// named pigeons (functions/_birds.js): yours, their careers, and your Hall of Fame
SCHEMA.push(`CREATE TABLE IF NOT EXISTS pg_birds (id TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL, created_at INTEGER NOT NULL, km REAL NOT NULL DEFAULT 0,
  flights INTEGER NOT NULL DEFAULT 0, longest REAL NOT NULL DEFAULT 0, busy_until INTEGER, last_at INTEGER, retired_at INTEGER, lost_at INTEGER, lost_place TEXT)`,
  "CREATE INDEX IF NOT EXISTS pg_birds_owner ON pg_birds(owner)");
// flyovers (functions/_flyover.js): a pigeon over a friend of its sender, when, where they were, whether they were told and waved
SCHEMA.push(`CREATE TABLE IF NOT EXISTS pg_flyover (msg_id TEXT NOT NULL, user_id TEXT NOT NULL, sender TEXT NOT NULL, at INTEGER NOT NULL, km REAL, lat REAL, lon REAL,
  place TEXT, told INTEGER, waved INTEGER, PRIMARY KEY (msg_id, user_id))`, "CREATE INDEX IF NOT EXISTS pg_flyover_at ON pg_flyover(at)", "CREATE INDEX IF NOT EXISTS pg_flyover_pair ON pg_flyover(user_id, sender)");
SCHEMA.push(`CREATE TABLE IF NOT EXISTS pg_near (a TEXT NOT NULL, b TEXT NOT NULL, at INTEGER NOT NULL, lat REAL, lon REAL, km REAL, place TEXT,
  kind TEXT, lead TEXT, told INTEGER, coarse INTEGER, PRIMARY KEY (a, b))`, "CREATE INDEX IF NOT EXISTS pg_near_b ON pg_near(b)", "CREATE INDEX IF NOT EXISTS pg_near_at ON pg_near(at)");
// flight streaks (functions/_streaks.js): per pair (a < b), the run of UTC days with a take-off, its best, and the day it was last warned about
SCHEMA.push("CREATE TABLE IF NOT EXISTS pg_streaks (a TEXT NOT NULL, b TEXT NOT NULL, start INTEGER NOT NULL, last INTEGER NOT NULL, best INTEGER NOT NULL DEFAULT 1, warned INTEGER, PRIMARY KEY (a, b))",
  "CREATE INDEX IF NOT EXISTS pg_streaks_b ON pg_streaks(b)", "CREATE INDEX IF NOT EXISTS pg_streaks_last ON pg_streaks(last)");
// Instant messages (and pigeons as a switch): each chat's usual way, mine to them (a: me, b: them; no row: my new_way);
// a line for each change of it, shown in the chat (kept 30 days); and the change feed the open app polls (functions/
// _pulse.js): user_id is told chat changed at `at` (one to one: the other person's id; a group: its id), kept 7 days.
// (only the new tables and their own indexes here: an index naming a column added below goes after its ALTER, as this
// whole list runs first, in one batch)
SCHEMA.push("CREATE TABLE IF NOT EXISTS pg_ways (a TEXT NOT NULL, b TEXT NOT NULL, way TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (a, b)) WITHOUT ROWID",
  "CREATE INDEX IF NOT EXISTS pg_ways_b ON pg_ways(b)",
  "CREATE TABLE IF NOT EXISTS pg_wayev (a TEXT NOT NULL, b TEXT NOT NULL, way TEXT NOT NULL, at INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS pg_wayev_pair ON pg_wayev(a, b, at)",
  "CREATE INDEX IF NOT EXISTS pg_wayev_at ON pg_wayev(at)",
  "CREATE TABLE IF NOT EXISTS pg_pulse (user_id TEXT NOT NULL, chat TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (user_id, chat)) WITHOUT ROWID",
  "CREATE INDEX IF NOT EXISTS pg_pulse_at ON pg_pulse(at)");
export const claimId = (D, id, kind, t) => D.prepare("INSERT INTO pg_ids (id, kind, at) VALUES (?, ?, ?)").bind(id, kind, t);
export const idTaken = async (D, id) => !!(await D.prepare("SELECT 1 FROM pg_ids WHERE id = ?").bind(id).first());
const MIGRATIONS = [
  "ALTER TABLE pg_users ADD COLUMN handle_at INTEGER",   // last handle change (one a day)
  "ALTER TABLE pg_users ADD COLUMN avatar_at INTEGER",   // profile picture version, null if none
  "ALTER TABLE pg_msgs ADD COLUMN notified_at INTEGER",  // when the recipient was told it landed
  "ALTER TABLE pg_users ADD COLUMN notify_email INTEGER NOT NULL DEFAULT 0",   // email when pigeons land
  "ALTER TABLE pg_users ADD COLUMN email_at INTEGER",    // last notification email
  "ALTER TABLE pg_users ADD COLUMN unsub TEXT",          // token for the unsubscribe link
  "ALTER TABLE pg_users ADD COLUMN notify_prefs TEXT",  // notification settings (JSON), defaults if null
  "ALTER TABLE pg_users ADD COLUMN appearance TEXT",
  "ALTER TABLE pg_users ADD COLUMN theme_palette TEXT",
  "ALTER TABLE pg_users ADD COLUMN glass_enabled INTEGER",
  "ALTER TABLE pg_users ADD COLUMN glass_strength INTEGER",
  "ALTER TABLE pg_users ADD COLUMN turbo INTEGER",       // turbo pigeons in the loft; null = full
  "ALTER TABLE pg_users ADD COLUMN turbo_at INTEGER",
  "ALTER TABLE pg_msgs ADD COLUMN pigeon TEXT",          // standard, swift or turbo (older rows: from swift)
  "ALTER TABLE pg_msgs ADD COLUMN legs TEXT",            // course changes: JSON [[lat, lon, at], ...] where it turned
  "ALTER TABLE pg_users ADD COLUMN loc_at INTEGER",      // when the location last changed
  "ALTER TABLE pg_users ADD COLUMN auto_loc INTEGER NOT NULL DEFAULT 0",   // update location on opening the app
  "ALTER TABLE pg_users ADD COLUMN seen_at INTEGER",     // last time the app checked in (Last Online)
  "ALTER TABLE pg_users ADD COLUMN rocket INTEGER",      // rocket pigeons in the loft; null = full
  "ALTER TABLE pg_users ADD COLUMN rocket_at INTEGER",
  "ALTER TABLE pg_users ADD COLUMN risky INTEGER NOT NULL DEFAULT 0",   // Pigeon Death on
  "ALTER TABLE pg_msgs ADD COLUMN risky INTEGER NOT NULL DEFAULT 0",    // sent with Pigeon Death on
  "ALTER TABLE pg_msgs ADD COLUMN lost_at INTEGER",                     // when it's lost (secret until then); null = arrives
  "ALTER TABLE pg_msgs ADD COLUMN recalled INTEGER NOT NULL DEFAULT 0", // its sender called it back (lost_at = when)
  "ALTER TABLE pg_gdeliv ADD COLUMN recalled INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE pg_msgs ADD COLUMN wind REAL",            // tailwind along the route at take-off, km/h (negative: headwind)
  "ALTER TABLE pg_msgs ADD COLUMN wind_f REAL",          // what that did to its speed (1 = none)
  "ALTER TABLE pg_gdeliv ADD COLUMN wind REAL",
  "ALTER TABLE pg_gdeliv ADD COLUMN wind_f REAL",
  "ALTER TABLE pg_users ADD COLUMN hide_online INTEGER NOT NULL DEFAULT 0",   // don't show when I'm online (nor see others')
  "ALTER TABLE pg_users ADD COLUMN no_receipts INTEGER NOT NULL DEFAULT 0",   // don't send read receipts (nor see others')
  "ALTER TABLE pg_reacts ADD COLUMN notified_at INTEGER",
  "ALTER TABLE pg_msgs ADD COLUMN sched INTEGER",
  "ALTER TABLE pg_users ADD COLUMN skin TEXT",           // rare pigeon look, unlocked by an achievement (null: the usual)
  "ALTER TABLE pg_msgs ADD COLUMN skin TEXT",            // the look it flew with
  "ALTER TABLE pg_gmsgs ADD COLUMN skin TEXT",
  "ALTER TABLE pg_users ADD COLUMN weekly_at INTEGER",   // last "your week in flight"
  // stopovers: the friend it rests with on the way (an hour), their copy, and the line they add
  "ALTER TABLE pg_msgs ADD COLUMN via TEXT",
  "ALTER TABLE pg_msgs ADD COLUMN via_ct TEXT",          // sealed for the stopover friend
  "ALTER TABLE pg_msgs ADD COLUMN via_at INTEGER",       // lands with them
  "ALTER TABLE pg_msgs ADD COLUMN via_off INTEGER",      // flies on
  "ALTER TABLE pg_msgs ADD COLUMN via_place TEXT",
  "ALTER TABLE pg_msgs ADD COLUMN via_note TEXT",        // their line, sealed for the recipient
  "ALTER TABLE pg_msgs ADD COLUMN via_told INTEGER",     // they were told it arrived
  "ALTER TABLE pg_msgs ADD COLUMN wx TEXT",              // the worst weather on the way: {"k":"storms","lat":..,"lon":..}
  "ALTER TABLE pg_msgs ADD COLUMN wx_ms INTEGER",        // how much later (or, negative, earlier) the weather made it
  "ALTER TABLE pg_gdeliv ADD COLUMN wx TEXT",
  "ALTER TABLE pg_gdeliv ADD COLUMN wx_ms INTEGER",
  "ALTER TABLE pg_msgs ADD COLUMN wx_at INTEGER",        // when it flies into that weather (a notification then)
  "ALTER TABLE pg_msgs ADD COLUMN wx_told INTEGER",
  "ALTER TABLE pg_gdeliv ADD COLUMN wx_at INTEGER",
  "ALTER TABLE pg_gdeliv ADD COLUMN wx_told INTEGER",        // scheduled: 1 = waiting to take off (sent_at), 2 = took off and its recipient was told
  "ALTER TABLE pg_sessions ADD COLUMN auth_at INTEGER",      // when this sign-in last showed it's you (password or passkey)
  "ALTER TABLE pg_resets ADD COLUMN kx TEXT",                // the link's own key a reset that keeps the old key proves it against
  "ALTER TABLE pg_resets ADD COLUMN email TEXT",              // recipient of an emailed reset
  "ALTER TABLE pg_resets ADD COLUMN email_change_id TEXT",    // revision of the recipient address when the link was issued
  "ALTER TABLE pg_resets ADD COLUMN claim_id TEXT",           // the transaction that used this reset
  // declined and blocked links: a = who said no, b = who asked; asked_at = b still sees their request as waiting
  "ALTER TABLE pg_links ADD COLUMN asked_at INTEGER",
  "ALTER TABLE pg_users ADD COLUMN email_ok INTEGER",        // when the email address was confirmed (a link sent to it)
  "ALTER TABLE pg_users ADD COLUMN email_code TEXT",         // hash of the confirm link's token
  "ALTER TABLE pg_users ADD COLUMN email_sent INTEGER",
  // a month after landing, a route's ends are kept only to half a degree (about 50 km) and its turns go
  "ALTER TABLE pg_msgs ADD COLUMN coarse INTEGER",
  "ALTER TABLE pg_gmsgs ADD COLUMN coarse INTEGER",
  "ALTER TABLE pg_gdeliv ADD COLUMN coarse INTEGER",
  "ALTER TABLE pg_sessions ADD COLUMN label TEXT",           // what it's signed in on ("iPhone · Safari"), for the list of signed-in phones
  "ALTER TABLE pg_sessions ADD COLUMN place TEXT",
  // the London days each account used the app (a row a day, kept 60 days), for the admin's Insights
  "CREATE TABLE IF NOT EXISTS pg_active (day INTEGER NOT NULL, user_id TEXT NOT NULL, PRIMARY KEY (day, user_id)) WITHOUT ROWID",
  // what a pigeon's way said (round storms, hours sheltering, a ship), kept when the way itself is blurred a month on
  ...["pg_msgs", "pg_gdeliv"].flatMap((t) => ["w_dodged INTEGER", "w_shelter INTEGER", "w_ship INTEGER"].map((c) => `ALTER TABLE ${t} ADD COLUMN ${c}`)),           // roughly where it signed in ("London, United Kingdom", as Cloudflare has it), for the same list
  // cheers (functions/_cheers.js): who cheered it on, how many times each (JSON), and the time it saved
  "ALTER TABLE pg_msgs ADD COLUMN cheer_by TEXT",
  "ALTER TABLE pg_msgs ADD COLUMN cheer_ms INTEGER",
  "ALTER TABLE pg_gdeliv ADD COLUMN cheer_by TEXT",
  "ALTER TABLE pg_gdeliv ADD COLUMN cheer_ms INTEGER",
  // named pigeons (functions/_birds.js): which of yours carried it, its name and rank then, the rank it reached, and when it was settled
  ...["pg_msgs", "pg_gmsgs"].flatMap((t) => ["bird TEXT", "bird_name TEXT", "bird_rank TEXT", "bird_up TEXT", "bird_done INTEGER"].map((c) => `ALTER TABLE ${t} ADD COLUMN ${c}`)),
  "ALTER TABLE pg_gmsgs ADD COLUMN bird_to TEXT",
  // mystery pigeons: the loft (null = full) and which messages flew as one
  "ALTER TABLE pg_stamped ADD COLUMN marks TEXT",
  "ALTER TABLE pg_users ADD COLUMN hide_news INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE pg_users ADD COLUMN hide_tracker INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE pg_users ADD COLUMN loc_approx INTEGER NOT NULL DEFAULT 0",   // keep my spot to about 10 km, not a mile
  // disappearing messages (functions/_vanish.js): the chat's setting when it was sent, and when it went
  "ALTER TABLE pg_msgs ADD COLUMN vanish INTEGER", "ALTER TABLE pg_msgs ADD COLUMN gone_at INTEGER",
  "ALTER TABLE pg_gmsgs ADD COLUMN vanish INTEGER", "ALTER TABLE pg_gmsgs ADD COLUMN gone_at INTEGER",
  "ALTER TABLE pg_groups ADD COLUMN vanish INTEGER", "ALTER TABLE pg_groups ADD COLUMN vanish_by TEXT",
  "CREATE TABLE IF NOT EXISTS pg_vanish (a TEXT NOT NULL, b TEXT NOT NULL, ms INTEGER NOT NULL, by TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (a, b))",
  "CREATE INDEX IF NOT EXISTS pg_vanish_b ON pg_vanish(b)",      // (looked up from either side: a = ? OR b = ?)
  "CREATE INDEX IF NOT EXISTS pg_msgs_vanish ON pg_msgs(read_at) WHERE vanish IS NOT NULL AND gone_at IS NULL",
  "CREATE INDEX IF NOT EXISTS pg_gmsgs_vanish ON pg_gmsgs(sent_at) WHERE vanish IS NOT NULL AND gone_at IS NULL",   // keep my pigeons off the public live tracker (functions/_tracker.js)
  "ALTER TABLE pg_users ADD COLUMN pins TEXT",
  // view-once photos: once = 1 (or null, sent before) means each recipient may download it once; viewed_at = when they did
  "ALTER TABLE pg_msgs ADD COLUMN once INTEGER", "ALTER TABLE pg_msgs ADD COLUMN viewed_at INTEGER",
  "ALTER TABLE pg_gmsgs ADD COLUMN once INTEGER", "ALTER TABLE pg_gdeliv ADD COLUMN viewed_at INTEGER",                // the keys this person has trusted, sealed so only their own key opens them   // don't share my news with friends (nor see theirs)
  "ALTER TABLE pg_birds ADD COLUMN wear TEXT",            // the accessory it has on (feathers)
  "ALTER TABLE pg_msgs ADD COLUMN bird_wear TEXT", "ALTER TABLE pg_gmsgs ADD COLUMN bird_wear TEXT",   // and had on when it carried this       // the landmarks it flew past (JSON ids, in order)
  "ALTER TABLE pg_users ADD COLUMN mystery INTEGER", "ALTER TABLE pg_users ADD COLUMN mystery_at INTEGER",
  "ALTER TABLE pg_msgs ADD COLUMN mystery INTEGER", "ALTER TABLE pg_gmsgs ADD COLUMN mystery INTEGER",            // (in a group: the member its route went to, the longest)
  "ALTER TABLE pg_msgs ADD COLUMN style TEXT", "ALTER TABLE pg_gmsgs ADD COLUMN style TEXT",                     // the route's style: scenic or safe (null: fastest)
  "ALTER TABLE pg_msgs ADD COLUMN live_at INTEGER", "ALTER TABLE pg_gdeliv ADD COLUMN live_at INTEGER",             // when the weather ahead was last looked at (in flight)
  "ALTER TABLE pg_msgs ADD COLUMN spread REAL",
  "ALTER TABLE pg_msgs ADD COLUMN noship INTEGER",                                                                // its sender asked it to fly an ocean itself, not take a ship
  "ALTER TABLE pg_msgs ADD COLUMN ship_told INTEGER", "ALTER TABLE pg_gdeliv ADD COLUMN ship_told INTEGER",       // told it boarded a ship (1), and came ashore (2)                                                                    // how sure its landing time is (the ensemble forecast: _weather.js)
  "CREATE INDEX IF NOT EXISTS pg_msgs_bird ON pg_msgs(bird)", "CREATE INDEX IF NOT EXISTS pg_gmsgs_bird ON pg_gmsgs(bird)",
  // the once-a-minute tick finds what's due by these, not by reading every message
  "CREATE INDEX IF NOT EXISTS pg_msgs_due ON pg_msgs(deliver_at) WHERE notified_at IS NULL",
  "CREATE INDEX IF NOT EXISTS pg_msgs_lostdue ON pg_msgs(lost_at) WHERE lost_at IS NOT NULL AND notified_at IS NULL",
  "CREATE INDEX IF NOT EXISTS pg_msgs_sched ON pg_msgs(sent_at) WHERE sched = 1",
  "CREATE INDEX IF NOT EXISTS pg_msgs_viaat ON pg_msgs(via_at) WHERE via IS NOT NULL AND via_told IS NULL",
  "CREATE INDEX IF NOT EXISTS pg_msgs_wx ON pg_msgs(wx_at) WHERE wx_at IS NOT NULL AND wx_told IS NULL",
  "CREATE INDEX IF NOT EXISTS pg_msgs_via ON pg_msgs(via, sender, sent_at) WHERE via IS NOT NULL",
  "CREATE INDEX IF NOT EXISTS pg_gdeliv_due ON pg_gdeliv(deliver_at) WHERE notified_at IS NULL",
  "CREATE INDEX IF NOT EXISTS pg_gdeliv_lostdue ON pg_gdeliv(lost_at) WHERE lost_at IS NOT NULL AND notified_at IS NULL",
  "CREATE INDEX IF NOT EXISTS pg_gdeliv_wx ON pg_gdeliv(wx_at) WHERE wx_at IS NOT NULL AND wx_told IS NULL",
  "CREATE INDEX IF NOT EXISTS pg_reacts_due ON pg_reacts(deliver_at) WHERE notified_at IS NULL",
  // …and the flights still to stamp in the passport (functions/_passport.js: stamped = 1 once it's in pg_stamped), the
  // named pigeons whose flights aren't settled (functions/_birds.js), and what's unread for the email (functions/_notify.js)
  "ALTER TABLE pg_msgs ADD COLUMN stamped INTEGER", "ALTER TABLE pg_gdeliv ADD COLUMN stamped INTEGER",
  "CREATE INDEX IF NOT EXISTS pg_msgs_unstamped ON pg_msgs(deliver_at) WHERE stamped IS NULL AND lost_at IS NULL",
  "CREATE INDEX IF NOT EXISTS pg_gdeliv_unstamped ON pg_gdeliv(deliver_at) WHERE stamped IS NULL AND lost_at IS NULL",
  // (flights stamped before there was the mark: marked here)
  "UPDATE pg_msgs SET stamped = 1 WHERE stamped IS NULL AND lost_at IS NULL AND id IN (SELECT id FROM pg_stamped)",
  "UPDATE pg_gdeliv SET stamped = 1 WHERE stamped IS NULL AND lost_at IS NULL AND EXISTS (SELECT 1 FROM pg_stamped s WHERE s.id = pg_gdeliv.msg_id || ':' || pg_gdeliv.user_id)",
  "CREATE INDEX IF NOT EXISTS pg_msgs_birdopen ON pg_msgs(bird) WHERE bird IS NOT NULL AND bird_done IS NULL",
  "CREATE INDEX IF NOT EXISTS pg_gmsgs_birdopen ON pg_gmsgs(bird) WHERE bird IS NOT NULL AND bird_done IS NULL",
  "CREATE INDEX IF NOT EXISTS pg_msgs_unread ON pg_msgs(deliver_at) WHERE read_at IS NULL",
  "CREATE INDEX IF NOT EXISTS pg_gdeliv_unread ON pg_gdeliv(deliver_at) WHERE read_at IS NULL",
  // the Skies (functions/_skies.js): only pigeons not yet landed, from you and to you (notified_at is set on landing, loss
  // or recall), so not the month of your others; the unread count and marking read keep pg_msgs_to
  "CREATE INDEX IF NOT EXISTS pg_msgs_air_from ON pg_msgs(sender, deliver_at) WHERE notified_at IS NULL",
  "CREATE INDEX IF NOT EXISTS pg_msgs_air_to ON pg_msgs(recipient, deliver_at) WHERE notified_at IS NULL",
  // since when read receipts have been off (null: on), so turning them off doesn't wipe a chat's disappearing messages
  // that landed long before, unread (functions/_vanish.js: from landing, or from then); those already off: from now
  "ALTER TABLE pg_users ADD COLUMN no_receipts_at INTEGER",
  "UPDATE pg_users SET no_receipts_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000 WHERE no_receipts = 1 AND no_receipts_at IS NULL",
  // the Moon (functions/_moon.js): where on it you are (JSON; null: on Earth), your lunar lofts, and a flight's two ends
  "ALTER TABLE pg_users ADD COLUMN moon TEXT",
  "ALTER TABLE pg_users ADD COLUMN lunar INTEGER", "ALTER TABLE pg_users ADD COLUMN lunar_at INTEGER",
  "ALTER TABLE pg_users ADD COLUMN lunarx INTEGER", "ALTER TABLE pg_users ADD COLUMN lunarx_at INTEGER",
  "ALTER TABLE pg_msgs ADD COLUMN moon TEXT", "ALTER TABLE pg_gdeliv ADD COLUMN moon TEXT",
  // Mars and orbit: laser and orbital lofts, and which of a space flight's moments its sender has been told
  "ALTER TABLE pg_users ADD COLUMN laser INTEGER", "ALTER TABLE pg_users ADD COLUMN laser_at INTEGER",
  "ALTER TABLE pg_users ADD COLUMN orbital INTEGER", "ALTER TABLE pg_users ADD COLUMN orbital_at INTEGER",
  "ALTER TABLE pg_msgs ADD COLUMN moon_told INTEGER",
  "CREATE INDEX IF NOT EXISTS pg_msgs_space ON pg_msgs(deliver_at) WHERE moon IS NOT NULL",
  "CREATE INDEX IF NOT EXISTS pg_gdeliv_space ON pg_gdeliv(deliver_at) WHERE moon IS NOT NULL",
  // an account unused for almost a year: when it was told it would be deleted (functions/_retention.js)
  "ALTER TABLE pg_users ADD COLUMN warned_at INTEGER",
  // the session's token for the browser's cookie for the whole site (functions/_account.js): its own, so the cookie
  // isn't a key to Chat's API
  "ALTER TABLE pg_sessions ADD COLUMN site_hash TEXT",
  // a sign-in handed from Chat to the account's page (functions/api/pigeon account-link, functions/api/account
  // handoff): a code good once, for a minute
  // what went wrong on the server, for the admin (Admin's alerts): when, where and what, kept 14 days (functions/_notify.js tick)
  "CREATE TABLE IF NOT EXISTS pg_errors (at INTEGER NOT NULL, src TEXT NOT NULL, msg TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS pg_errors_at ON pg_errors(at)",
  "CREATE TABLE IF NOT EXISTS pg_handoff (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, session TEXT NOT NULL, expires INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS pg_sessions_site ON pg_sessions(site_hash)",
  // the account's own page (functions/api/account): what's happened to the account lately (functions/_activity.js), kept
  // 30 days; where each passkey's saved (its provider, from the passkey); a new email waiting to be confirmed (a hash of
  // its link's token); whether the password's been checked against data breaches; and a deletion asked for, with the
  // hash of the email link that keeps the account
  "CREATE TABLE IF NOT EXISTS pg_events (user_id TEXT NOT NULL, at INTEGER NOT NULL, kind TEXT NOT NULL, app TEXT, device TEXT, place TEXT, detail TEXT)",
  "CREATE INDEX IF NOT EXISTS pg_events_user ON pg_events(user_id, at)",
  "ALTER TABLE pg_passkeys ADD COLUMN provider TEXT",
  // (how many times the passkey says it's been used, where it counts: a copy of it would fall behind)
  "ALTER TABLE pg_passkeys ADD COLUMN sign_count INTEGER",
  // (the site each passkey belongs to: inflite.ai's for one made at an app's address from now on; none, for every one
  // made before, the home site's: functions/_pigeon.js passkeySites)
  "ALTER TABLE pg_passkeys ADD COLUMN rp TEXT",
  // (how signing in is going, in counts only: per London day, each kind's number: functions/_signincount.js)
  "CREATE TABLE IF NOT EXISTS pg_signin_counts (day INTEGER NOT NULL, kind TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, kind))",
  // (how fast the apps are on people's own devices, in numbers only: per London day, app, kind of device and measure,
  // a count in each band: functions/_vitals.js)
  "CREATE TABLE IF NOT EXISTS pg_vitals (day INTEGER NOT NULL, app TEXT NOT NULL, dev TEXT NOT NULL, metric TEXT NOT NULL, b INTEGER NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, app, dev, metric, b))",
  "ALTER TABLE pg_users ADD COLUMN email_new TEXT", "ALTER TABLE pg_users ADD COLUMN email_new_code TEXT", "ALTER TABLE pg_users ADD COLUMN email_new_at INTEGER",
  "ALTER TABLE pg_users ADD COLUMN email_change_id TEXT", // the current email's transition revision
  "ALTER TABLE pg_users ADD COLUMN pw_leaked INTEGER", "ALTER TABLE pg_users ADD COLUMN pw_checked_at INTEGER",
  "ALTER TABLE pg_users ADD COLUMN delete_at INTEGER", "ALTER TABLE pg_users ADD COLUMN delete_code TEXT",
  "ALTER TABLE pg_users ADD COLUMN pw_at INTEGER",          // when the password was last set (made, changed or reset)
  "CREATE INDEX IF NOT EXISTS pg_users_delete ON pg_users(delete_at) WHERE delete_at IS NOT NULL",
  // which apps each sign-in's been used in ("weather,account"), so Signed-in devices can name it by its app (a Home
  // Screen app on an iPhone has cookies of its own, so it's a sign-in of its own); and, for the account's page opened
  // from an app (functions/api/account handoff), the app's sign-in it came from: listed as part of that one, and
  // ending with it
  "ALTER TABLE pg_sessions ADD COLUMN apps TEXT",
  "ALTER TABLE pg_sessions ADD COLUMN parent TEXT",
  // (and the app it's a Home Screen app of, as that app says: the account's page on the Home Screen is "Account", the
  // same page in Safari is Safari)
  "ALTER TABLE pg_sessions ADD COLUMN home TEXT",
  "CREATE INDEX IF NOT EXISTS pg_sessions_parent ON pg_sessions(parent) WHERE parent IS NOT NULL",
  // (one handed over from an app to a browser signed in to nothing: the account's page's alone, until it's shown it's
  // you there: functions/api/account handoff, reauth)
  "ALTER TABLE pg_sessions ADD COLUMN handed INTEGER",
  // the home page's own owner sign-ins, from when it had a password of its own (it's the admin account's now: functions/_auth.js)
  "DROP TABLE IF EXISTS pg_owner_sessions",
  // the profile card's poster: a larger copy of your photo (functions/_profile.js putPoster), and the point of it that
  // stays in view ("x y", in percent)
  "ALTER TABLE pg_users ADD COLUMN poster_at INTEGER", "ALTER TABLE pg_users ADD COLUMN poster_focus TEXT",
  // a sign-in made on the account's page for an app that sent you there, handed back to it (functions/_handback.js): a
  // code good once, for two minutes, only with the word the app's tab kept for it (ask: its hash); for Chat, what
  // unlocks the key there, sealed to that tab (box), and the passkey whose own copy of the key it opens (pk)
  "CREATE TABLE IF NOT EXISTS pg_handback (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, session TEXT NOT NULL, app TEXT NOT NULL, ask TEXT NOT NULL, box TEXT, pk TEXT, expires INTEGER NOT NULL)",
  // signing in on a computer with your phone (functions/_qrsign.js): the code its QR code carries (hash), the word only
  // the computer's tab keeps (poll: its hash), the number to match and the three the phone picks from, the computer as
  // it's said (label, place, and its country's code, cc); once a phone's looked, whose it is and which phone; and where
  // it's got to
  "CREATE TABLE IF NOT EXISTS pg_qrsign (hash TEXT PRIMARY KEY, poll TEXT NOT NULL, num INTEGER NOT NULL, picks TEXT NOT NULL, label TEXT, place TEXT, cc TEXT, user_id TEXT, phone TEXT, state TEXT NOT NULL, expires INTEGER NOT NULL)",
  // what quiet hours held back that no pigeon carries, to be told once they end (functions/_notify.js heldTick), if it
  // still stands then: a friend request (about: who asked), one accepted (who accepted), being added to a group (the
  // group; by: who added you). Not kept past three days
  "CREATE TABLE IF NOT EXISTS pg_held (user_id TEXT NOT NULL, kind TEXT NOT NULL, about TEXT NOT NULL, by_id TEXT, at INTEGER NOT NULL, PRIMARY KEY (user_id, kind, about))",
  "CREATE INDEX IF NOT EXISTS pg_held_at ON pg_held(at)",
  // messages by when they left: what's a month old found without reading every message there is, words and all (functions/
  // _retention.js keepMonth, every 10 minutes; functions/_notify.js blurOld, hourly)
  "CREATE INDEX IF NOT EXISTS pg_msgs_sent ON pg_msgs(sent_at)",
  // Pigeons as a switch (existing accounts: on), how new chats start, Show When I'm Typing (on), the one-time note
  // (NULL: not seen yet), and the chat the app last said is open, and when (a message's push waits while it is)
  "ALTER TABLE pg_users ADD COLUMN pigeons INTEGER NOT NULL DEFAULT 1",
  "ALTER TABLE pg_users ADD COLUMN new_way TEXT NOT NULL DEFAULT 'pigeon'",
  "ALTER TABLE pg_users ADD COLUMN hide_typing INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE pg_users ADD COLUMN noted_at INTEGER",
  "ALTER TABLE pg_users ADD COLUMN open_chat TEXT",
  "ALTER TABLE pg_users ADD COLUMN open_at INTEGER",
  // each group member's own way there (NULL: their new_way)
  "ALTER TABLE pg_group_members ADD COLUMN way TEXT",
  // instant: 1 = a message, NULL = a letter (every row from before); got_at: when the recipient's Chat had it (delivered).
  // Each partial index right after the column it names (turns read letters only; marking delivered finds nothing new free)
  "ALTER TABLE pg_msgs ADD COLUMN instant INTEGER",
  "CREATE INDEX IF NOT EXISTS pg_msgs_letters ON pg_msgs(sender, recipient, sent_at) WHERE instant IS NULL",
  "ALTER TABLE pg_msgs ADD COLUMN got_at INTEGER",
  "CREATE INDEX IF NOT EXISTS pg_msgs_notgot ON pg_msgs(recipient) WHERE got_at IS NULL",
  "ALTER TABLE pg_gmsgs ADD COLUMN instant INTEGER",
  "CREATE INDEX IF NOT EXISTS pg_gmsgs_letters ON pg_gmsgs(group_id, sender, sent_at) WHERE instant IS NULL",
  "ALTER TABLE pg_gdeliv ADD COLUMN got_at INTEGER",
  "CREATE INDEX IF NOT EXISTS pg_gdeliv_notgot ON pg_gdeliv(user_id) WHERE got_at IS NULL",
  // (a device InFlite's one route fanned out (functions/_devices.js): "hub"; Chat's own rows and the hub's kept apart)
  "ALTER TABLE pg_push ADD COLUMN via TEXT",
  // the account's emails' one-time links (functions/_account.js oneLink): "This wasn't me" (secure) and undoing a new
  // email (undo, data: the address to put back); each good once, for 7 days
  "CREATE TABLE IF NOT EXISTS pg_onelinks (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, data TEXT, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, used_at INTEGER)",
  "CREATE INDEX IF NOT EXISTS pg_onelinks_user ON pg_onelinks(user_id)",
  // an unused account's reminders (functions/_retention.js): how many it's had, and the day it goes (idle_due)
  "ALTER TABLE pg_users ADD COLUMN warn_n INTEGER", "ALTER TABLE pg_users ADD COLUMN idle_due INTEGER",
];
// The schema's own fingerprint: when the database already has this one, a new
// copy of the server starts without re-running ~150 statements (any change to
// SCHEMA or MIGRATIONS changes it, so nothing needs bumping by hand).
const SCHEMA_FP = (() => { let h = 2166136261; for (const c of [...SCHEMA, ...MIGRATIONS].join("\n")) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return "s" + h.toString(36); })();
const ensureSchema = schemaSetup(setUp);
export async function db(env) {
  if (!env.DB) throw new HttpError(503, "Chat isn’t set up on this server yet (no database).");
  await ensureSchema(env);
  return env.PIGEON_COUNT_DB ? counted(env.DB) : env.DB;
}
// Tests only (PIGEON_COUNT_DB): how many trips to the database this copy of the server has made, each
// query or batch one, so a test can see what a request costs (sync says so in X-DB-Trips)
export const TRIPS = { n: 0 };
const real = new WeakMap();
function counted(D) {
  const st = (s) => { const p = new Proxy(s, { get(o, k) { const v = o[k]; if (typeof v !== "function") return v;
    if (k === "bind") return (...a) => st(v.apply(o, a));
    if (k === "first" || k === "all" || k === "run" || k === "raw") return (...a) => { TRIPS.n++; return v.apply(o, a); };
    return v.bind(o); } }); real.set(p, s); return p; };
  return new Proxy(D, { get(o, k) { const v = o[k]; if (typeof v !== "function") return v;
    if (k === "prepare") return (q) => st(v.call(o, q));
    if (k === "batch") return (list) => { TRIPS.n++; return v.call(o, list.map((x) => real.get(x) || x)); };
    return v.bind(o); } });
}
// (the schema's fingerprint, kept in KV too, read from the copy nearest this server: so a new copy of the server, which
// on a quiet site is most requests, needn't make a trip to the database just to learn the tables are as they should be.
// Only ever written once the database has this schema; any other value, or none, and the database is asked, as before)
const FP_KV = "site:schema_fp";
const kvFp = async (env) => { try { return env.BIO_KV ? await env.BIO_KV.get(FP_KV, { cacheTtl: 3600 }) : null; } catch (_) { return null; } };
const keepFp = async (env) => { try { if (env.BIO_KV) await env.BIO_KV.put(FP_KV, SCHEMA_FP); } catch (_) {} };
async function setUp(env) {
  if ((await kvFp(env)) === SCHEMA_FP) return;
  if ((await env.DB.prepare("SELECT v FROM pg_meta WHERE k = 'schema_fp'").first().catch(() => null))?.v === SCHEMA_FP) return keepFp(env);
  {
    await env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s)));
    for (const m of MIGRATIONS) {
      try { await env.DB.prepare(m).run(); }
      catch (e) { if (!/duplicate column/i.test(String(e && (e.cause?.message || e.message)))) throw e; }
    }
    // every message, group message and reaction id, once: an id is only ever one thing
    if (!(await env.DB.prepare("SELECT 1 FROM pg_meta WHERE k = 'ids_v1'").first())) {
      await env.DB.batch([
        env.DB.prepare("INSERT OR IGNORE INTO pg_ids (id, kind, at) SELECT id, 'm', sent_at FROM pg_msgs"),
        env.DB.prepare("INSERT OR IGNORE INTO pg_ids (id, kind, at) SELECT id, 'g', sent_at FROM pg_gmsgs"),
        env.DB.prepare("INSERT OR IGNORE INTO pg_ids (id, kind, at) SELECT id, 'r', sent_at FROM pg_reacts"),
        env.DB.prepare("INSERT OR IGNORE INTO pg_meta (k, v) VALUES ('ids_v1', '1')"),
      ]);
    }
    // accounts from before addresses were confirmed count as confirmed
    if (!(await env.DB.prepare("SELECT 1 FROM pg_meta WHERE k = 'emailok_v1'").first())) {
      await env.DB.batch([
        env.DB.prepare("UPDATE pg_users SET email_ok = created_at WHERE email_ok IS NULL"),
        env.DB.prepare("INSERT OR IGNORE INTO pg_meta (k, v) VALUES ('emailok_v1', '1')"),
      ]);
    }
    // when each password was last set, for accounts from before that was kept: as far as recent activity goes back
    if (!(await env.DB.prepare("SELECT 1 FROM pg_meta WHERE k = 'pwat_v1'").first())) {
      await env.DB.batch([
        env.DB.prepare("UPDATE pg_users SET pw_at = (SELECT MAX(at) FROM pg_events e WHERE e.user_id = pg_users.id AND e.kind IN ('signup', 'password', 'reset')) WHERE pw_at IS NULL"),
        env.DB.prepare("INSERT OR IGNORE INTO pg_meta (k, v) VALUES ('pwat_v1', '1')"),
      ]);
    }
    // instant messages arrive: every chat and group from before goes by pigeon, as it did (no line in any chat), and
    // whatever has landed counts as delivered. Each step can run twice harmlessly (two copies starting at once)
    if (!(await env.DB.prepare("SELECT 1 FROM pg_meta WHERE k = 'instant_v1'").first())) {
      const now = Date.now();
      await env.DB.batch([
        env.DB.prepare("INSERT OR IGNORE INTO pg_ways (a, b, way, at) SELECT a, b, 'pigeon', 0 FROM pg_links WHERE status = 'ok'"),
        env.DB.prepare("INSERT OR IGNORE INTO pg_ways (a, b, way, at) SELECT b, a, 'pigeon', 0 FROM pg_links WHERE status = 'ok'"),
        env.DB.prepare("UPDATE pg_group_members SET way = 'pigeon' WHERE way IS NULL"),
        env.DB.prepare("UPDATE pg_msgs SET got_at = deliver_at WHERE got_at IS NULL AND deliver_at <= ?").bind(now),
        env.DB.prepare("UPDATE pg_gdeliv SET got_at = deliver_at WHERE got_at IS NULL AND deliver_at <= ?").bind(now),
        env.DB.prepare("INSERT OR IGNORE INTO pg_meta (k, v) VALUES ('instant_v1', '1')"),
      ]);
    }
    await env.DB.prepare("INSERT OR REPLACE INTO pg_meta (k, v) VALUES ('schema_fp', ?)").bind(SCHEMA_FP).run();
    await keepFp(env);
  }
}

/* ---------------- request helpers ---------------- */
// JSON bodies are small (the biggest, a group message with a key for each of
// up to 50 people, is well under this); anything bigger is refused unread.
export const MAX_JSON = 512 * 1024;
// A request's body, at most max bytes: refused unread if it says it's bigger, and as soon as it's past max if it doesn't
// say (sent in pieces, with no Content-Length), so it's never held whole first
export async function readCapped(request, max, msg = "That request is too large.") {
  const said = request.headers.get("Content-Length");
  if (said !== null && !(Number(said) <= max)) throw new HttpError(413, msg);
  if (!request.body) return new Uint8Array(0);
  const r = request.body.getReader(), parts = []; let n = 0;
  for (;;) {
    const { done, value } = await r.read();
    if (done) break;
    if ((n += value.byteLength) > max) { r.cancel().catch(() => {}); throw new HttpError(413, msg); }
    parts.push(value);
  }
  const out = new Uint8Array(n); let o = 0;
  for (const p of parts) { out.set(p, o); o += p.byteLength; }
  return out;
}
export async function body(request, max = MAX_JSON) {
  const text = new TextDecoder().decode(await readCapped(request, max));
  try { return JSON.parse(text); } catch (_) { throw new HttpError(400, "That request wasn’t valid JSON."); }
}
export const clientIp = (request) => {
  const ip = request.headers.get("CF-Connecting-IP") || "local";
  if (!ip.includes(":")) return ip;
  // IPv6: one connection usually has a whole /64 (written out in full first, so "a::b" can't dodge it)
  const [head, tail = ""] = ip.toLowerCase().split("::"), h = head ? head.split(":") : [], tl = ip.includes("::") && tail ? tail.split(":") : [];
  const full = ip.includes("::") ? [...h, ...Array(Math.max(0, 8 - h.length - tl.length)).fill("0"), ...tl] : h;
  return full.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, "")).join(":") + "::/64";
};

// "23h 5m", "1 hour", "12 minutes": how long until something's allowed again
export function waitText(ms) {
  const all = Math.max(1, Math.ceil(ms / 60e3)), h = Math.floor(all / 60), m = all % 60;      // (whole minutes first, so never "23h 60m")
  return h && !m ? `${h} hour${h === 1 ? "" : "s"}` : h ? `${h}h ${m}m` : `${m} minute${m === 1 ? "" : "s"}`;
}
// Fixed-window counter in D1 (strongly consistent, unlike KV).
// A network, as one asker: the address, or for IPv6 its whole /48 (as a provider hands them out). For limits where many
// addresses from one place mustn't count as many askers.
export const clientNet = (request) => { const ip = clientIp(request); return ip.endsWith("::/64") ? ip.split(":").slice(0, 3).join(":") + "::/48" : ip; };
// (n: how much this one uses up, where asks differ in cost)
export async function limit(env, key, max, windowMs, n = 1) {
  const D = await db(env), t = Date.now();
  // one statement, so parallel requests can't all slip under the limit
  const row = await D.prepare(`INSERT INTO pg_limits (key, count, reset_at) VALUES (?1, ?4, ?2)
    ON CONFLICT(key) DO UPDATE SET count = CASE WHEN reset_at < ?3 THEN ?4 ELSE count + ?4 END,
      reset_at = CASE WHEN reset_at < ?3 THEN ?2 ELSE reset_at END
    RETURNING count, reset_at`).bind(key, t + windowMs, t, n).first();
  if (row.count > max) throw new HttpError(429, `Too many tries. Try again in ${waitText(row.reset_at - t)}.`);
}
// Too many of an everyday ask (loading Today's cards, a preference, a quote, a passkey prompt). The ceiling as written is
// the most it ever lets through, never more. The Workers rate limiter (env.RL10 … env.RL320, wrangler.worker.jsonc) counts
// where Cloudflare serves the request, with no write to the main database (which no nearby copy of it can take), but
// only so many a minute for each key, and a minute can't hold an hour's count. So: the limiter at four times this
// ceiling's rate or more first turns away something hammering (a burst is fine) before anything's counted; then, where
// there's one at half the ceiling's rate or under (the busiest ceilings), it lets the everyday asks through with nothing
// written; past it, or with none that slow (most ceilings), limit() counts them, up to the ceiling less what that
// limiter could have let through in the window. The limiter's counts are each location's, not the world's: so only for
// ceilings like these, never a security count (wrong passwords, resets, sign-ups, confirmations), anything by the day,
// or an allowance of someone else's we pay for or are held to (Garmin's, Strava's, a paid forecast), which keep limit()
// and its one count. Where there's no limiter (the tests, an older copy), limit() alone; one that doesn't answer is passed by.
export const PACES = [10, 20, 40, 80, 160, 320];
export async function pace(env, key, max, windowMs) {
  const perMin = (max * 60e3) / windowMs, rl = (n) => (n && typeof env?.[`RL${n}`]?.limit === "function" ? env[`RL${n}`] : null);
  const says = async (r) => { try { return (await r.limit({ key })).success !== false; } catch (_) { return null; } };
  const top = PACES.find((n) => n >= perMin * 4) || PACES.at(-1), burst = rl(top);
  if (burst && (await says(burst)) === false) throw new HttpError(429, "Too many tries. Try again in a minute.");
  const slow = PACES.findLast((n) => n <= perMin / 2 && n < top), quick = rl(slow);
  if (quick && (await says(quick)) === true) return;
  return limit(env, key, quick ? max - slow * Math.ceil(windowMs / 60e3) : max, windowMs);
}

// A per-install random secret (used to fake salts for unknown emails).
let secret = null;
export async function serverSecret(env) {
  return (secret ||= readSecret(env).catch((e) => { secret = null; throw e; }));
}
async function readSecret(env) {
  const D = await db(env);
  const row = await D.prepare("SELECT v FROM pg_meta WHERE k = 'secret'").first();
  if (row) return row.v;
  const v = randomToken(32);
  await D.prepare("INSERT OR IGNORE INTO pg_meta (k, v) VALUES ('secret', ?)").bind(v).run();
  return (await D.prepare("SELECT v FROM pg_meta WHERE k = 'secret'").first()).v;
}

/* ---------------- sessions ---------------- */
// "iPhone · Safari": enough to tell your phones apart, from the browser's own description
export function deviceOf(request) {
  const ua = request?.headers.get("User-Agent") || "";
  const dev = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Macintosh/.test(ua) ? "Mac"
    : /Windows/.test(ua) ? "Windows" : /CrOS/.test(ua) ? "Chromebook" : /Linux/.test(ua) ? "Linux" : "Browser";
  const app = /Edg\//.test(ua) ? "Edge" : /Firefox\/|FxiOS/.test(ua) ? "Firefox" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "";
  return app ? `${dev} · ${app}` : dev;
}
// A country's name from Cloudflare's two-letter code ("" if it doesn't know)
export function regionOf(cc) { try { return cc && cc !== "XX" && cc !== "T1" ? new Intl.DisplayNames(["en-GB"], { type: "region" }).of(cc) || "" : ""; } catch (_) { return ""; } }
// Roughly where a sign-in came from: the city and country Cloudflare puts its address in (often the nearest big
// town, never closer), kept with that sign-in only so you'd know one that wasn't you, and gone when it's signed out
// (the browser's, where InFlite's hub asked on its behalf: functions/_sites.js cfOf)
export function placeOf(request) {
  const cf = cfOf(request), country = regionOf(cf.country), city = String(cf.city || "").slice(0, 60);
  return [city, country].filter(Boolean).join(", ") || null;
}
// Which app a request's for, by its API: "inflight", "weather", "fitness", "markets", "mail" or "account" (the account's
// own page)
export function appKey(request) {
  const p = request ? new URL(request.url).pathname : "";
  return p.startsWith("/api/pigeon/") ? "inflight" : p.startsWith("/api/weather/") ? "weather" : p.startsWith("/api/fitness/") ? "fitness" : p.startsWith("/api/markets/") ? "markets"
    : p.startsWith("/api/account/mail/") ? "mail" : p.startsWith("/api/account/today/") ? "today" : p.startsWith("/api/account/") ? "account" : null;
}
// The app a request's from when it's open as a Home Screen app (it says so: X-Home-Screen), or null; and InFlite, one
// app, for any of the apps used in InFlite's window (the hub asked, with its key: X-Hub-Ok, functions/_middleware.js),
// so the sign-in is named by that, not by whichever app's API it used last. Today's own Home Screen app is InFlite too
// (from Today 1.09 its install is InFlite's, spec §3.2), so a sign-in used by Today and the apps beside it in that one
// window keeps the one name, and its row isn't written again at each move between them
export const homeOf = (request) => {
  const hs = request?.headers.get("X-Home-Screen") === "1", app = hs ? appKey(request) : null;
  return request?.headers.get("X-Hub-Ok") === "1" || app === "today" ? "inflite" : app;
};
// The sign-ins other than this one's own, in SQL (with othersOf's four): not itself, nor the app's sign-in it was
// handed from (the account's page opened from an app), nor the account pages handed from it
export const OTHERS = "hash NOT IN (?, ?) AND COALESCE(parent, '') NOT IN (?, ?)";
export const othersOf = (u) => { const a = u.sessionHash, b = u.parent || u.sessionHash; return [a, b, a, b]; };
export const LIVE_PARENT = `s.parent IS NULL OR EXISTS (
  SELECT 1 FROM pg_sessions p WHERE p.hash = s.parent AND p.user_id = s.user_id
    AND p.seen_at >= ?2 AND p.created_at >= ?3
)`;
const TRANSFER_SOURCE = `FROM pg_sessions s JOIN pg_users u ON u.id = s.user_id
  WHERE s.hash = ?1 AND s.seen_at >= ?2 AND s.created_at >= ?3 AND s.user_id = ?4
    AND u.delete_at IS NULL AND COALESCE(s.handed, 0) = 0 AND (${LIVE_PARENT})`;

// Keep the approving session valid at the point it authorizes new credentials.
export function transferSession(D, hash, user, at) {
  return D.prepare(`SELECT s.site_hash, s.auth_at ${TRANSFER_SOURCE}`)
    .bind(hash, at - SESSION_TTL, at - SESSION_MAX, user).first();
}

// (authAt: when it was last shown it's you, where that wasn't just now: a sign-in handed on from another, no fresher)
export async function prepareSession(D, userId, request, { authAt, fromHash, guard } = {}) {
  const token = randomToken(32);
  const hash = hex(await sha256(token)), t = Date.now();
  const device = deviceOf(request), place = placeOf(request), app = appKey(request), home = homeOf(request);
  const insert = "INSERT INTO pg_sessions (hash, user_id, created_at, seen_at, auth_at, label, place, apps, home)";
  const session = fromHash
    ? D.prepare(`${insert} SELECT ?5, s.user_id, ?6, ?6, MIN(COALESCE(s.auth_at, 0), ?7), ?8, ?9, ?10, ?11 ${TRANSFER_SOURCE}`)
      .bind(fromHash, t - SESSION_TTL, t - SESSION_MAX, userId, hash, t, authAt ?? 0, device, place, app, home)
    : D.prepare(`${insert} SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?${guard ? ` WHERE ${guard.sql}` : ""}`)
      .bind(hash, userId, t, t, authAt ?? t, device, place, app, home, ...(guard?.params || []));
  const activity = D.prepare("INSERT OR IGNORE INTO pg_active (day, user_id) SELECT ?, user_id FROM pg_sessions WHERE hash = ?")
    .bind(londonDay(t), hash);
  return { token, hash, authAt: authAt ?? t, statements: [session, activity] };
}
export async function issueSession(env, userId, request, authAt, fromHash = null) {
  const source = await db(env), D = fromHash && source.withSession ? source.withSession("first-primary") : source;
  const { token, statements } = await prepareSession(D, userId, request, { authAt, fromHash });
  const [result] = await D.batch(statements);
  if (fromHash && !result.meta?.changes) throw new HttpError(400, "That sign-in has ended. Sign in again.", "transfer-ended");
  return token;
}
// The few things a stolen sign-in mustn't be enough for (adding a passkey,
// deleting the account, fetching the password-locked key) need you to have
// shown it's you (password or passkey) in the last 10 minutes.
export const FRESH = 10 * MIN;
export function requireFresh(u) {
  if (!(Date.now() - (u.authAt || 0) < FRESH)) throw new HttpError(403, "Confirm it’s you first.", "reauth");
}
// Bearer tokens (not cookies), so there is no cross-site request forgery to defend against.
// London's offset from UTC at a moment, in ms (summer time and all), and the London day a moment falls on
export function londonOffset(t) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
    .formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - Math.floor(t / MIN) * MIN;
}
export const londonDay = (t) => Math.floor((t + londonOffset(t)) / DAY);
// (inflight: false for a request that isn't you using Chat, so no day of it is noted for its Insights: Today's copy of
// Chat, its engine, syncing in the background, sync?quiet=1)
export async function requireUser(request, env, { inflight = true } = {}) {
  const m = /^Bearer ([A-Za-z0-9_-]{20,})$/.exec(request.headers.get("Authorization") || "");
  if (!m) throw new HttpError(401, "Please sign in.", "session");
  const u = await sessionUser(env, m[1], inflight, false, request);
  // (an account being deleted is signed in only on its own page, to keep it: functions/api/account)
  if (u.delete_at) throw new HttpError(401, "This account is being deleted. To keep it, sign in at account.inflite.ai.", "session");
  return u;
}
// The account a session's token is for (and that it's still going): its bearer token, or (site) the token of the
// browser's cookie for the site (functions/_account.js), which is a different one. (inflight: Chat itself is being
// used, a day of it noted for its Insights; request: the app it's used in noted, as it's first used there)
// Something gone wrong, noted for the admin (pg_errors): never throws, and no more than 20 a minute from one copy of the
// server, so a loop of failures can't fill the database. (Also to the console, as before.)
let errWindow = 0, errCount = 0;
// (→ the issue's code, "IF-S-XXXXX", which the API's answer carries, so the window each app shows names it, and the bug
// report it's filed under: functions/_bugs.js)
export async function logError(env, src, e) {
  console.error(src, "request failed");
  let code = null, message = "Request failed.";
  try { const bugs = await import("./_bugs.js"); message = bugs.scrub(e && (e.message || e), 300); code = await bugs.fileServerBug(env, src, e); } catch (_) {}
  const t = Date.now();
  if (t - errWindow > MIN) { errWindow = t; errCount = 0; }
  if (++errCount > 20 || !env?.DB) return code;
  try { await (await db(env)).prepare("INSERT INTO pg_errors (at, src, msg) VALUES (?, ?, ?)").bind(t, String(src).slice(0, 40), message).run(); } catch (_) {}
  return code;
}
export async function sessionUser(env, token, inflight = true, site = false, request = null) {
  const source = await db(env), D = source.withSession ? source.withSession("first-primary") : source, h = hex(await sha256(token)), t = Date.now();
  // the session and its account in one look (every request starts here); an account page opened from an app lasts as
  // long as the app's sign-in it came from
  const look = (X) => X.prepare(`SELECT u.*, s.hash AS s_hash, s.site_hash AS s_site, s.seen_at AS s_seen, s.created_at AS s_made, s.auth_at AS s_auth, s.apps AS s_apps, s.parent AS s_parent, s.home AS s_home, s.handed AS s_handed,
      (${LIVE_PARENT}) AS s_held
    FROM pg_sessions s JOIN pg_users u ON u.id = s.user_id WHERE s.${site ? "site_hash" : "hash"} = ?1`)
    .bind(h, t - SESSION_TTL, t - SESSION_MAX).first();
  // Security Module resolves session authority on the primary, including reads.
  // A lagging replica must never resurrect a revoked session or its old account.
  const u = await look(D);
  // (a sign-in lasts while it's used, up to a year from when it was made: then it's asked for again, wherever it's in use)
  const over = u && t - (u.s_made || t) > SESSION_MAX;
  if (u && (!u.s_held || over)) await D.prepare("DELETE FROM pg_sessions WHERE hash = ?").bind(u.s_hash).run();
  if (!u || t - u.s_seen > SESSION_TTL || !u.s_held || over) throw new HttpError(401, "Your session ended. Please sign in again.", "session");
  if (!capturedAccountMatches(request,u)) {const error=new HttpError(401,"Your account changed. Refresh before continuing.","session");error.capturedAccount=true;throw error;}
  // (an app's first use of it noted: one that's an account page opened from an app, used by an app too, is the
  // browser's own sign-in now, listed by itself)
  const app = appKey(request), apps = String(u.s_apps || "").split(",").filter(Boolean), learn = app && !apps.includes(app);
  // (one handed over from an app to a browser signed in to nothing is the account's page's alone until it's shown it's
  // you there: anywhere else the browser's signed out, so a code a page elsewhere sent it there with can't sign it in
  // to that page's own account across the site)
  if (u.s_handed && app !== "account") throw new HttpError(401, "Please sign in.", "session");
  const parent = learn && app !== "account" ? null : u.s_parent || null, home = homeOf(request) || u.s_home || null;
  // (and the London day noted as one they used it on, for the admin's Insights: functions/_insights.js)
  if (learn || home !== (u.s_home || null) || t - u.s_seen > HOUR || londonDay(t) !== londonDay(u.s_seen)) await D.batch([
    D.prepare("UPDATE pg_sessions SET seen_at = ?, apps = ?, parent = ?, home = ? WHERE hash = ?").bind(t, learn ? [...apps, app].join(",") : u.s_apps || null, parent, home, u.s_hash),
    ...(inflight ? [D.prepare("INSERT OR IGNORE INTO pg_active (day, user_id) VALUES (?, ?)").bind(londonDay(t), u.id)] : [])]);
  u.sessionHash = u.s_hash; u.siteHash = u.s_site || null; u.authAt = u.s_auth || 0; u.parent = parent; u.sessionApps = learn ? [...apps, app] : apps; u.sessionHome = home; u.handed = !!u.s_handed;
  delete u.s_hash; delete u.s_site; delete u.s_seen; delete u.s_made; delete u.s_auth; delete u.s_apps; delete u.s_parent; delete u.s_home; delete u.s_held; delete u.s_handed;
  return u;
}

/* ---------------- flights ---------------- */
// The point a fraction f of the way along the great circle from a to b.
export function gcPoint(aLat, aLon, bLat, bLon, f) {
  const r = Math.PI / 180;
  const v = (la, lo) => [Math.cos(la * r) * Math.cos(lo * r), Math.cos(la * r) * Math.sin(lo * r), Math.sin(la * r)];
  const A = v(aLat, aLon), B = v(bLat, bLon);
  const w = Math.acos(Math.min(1, Math.max(-1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2])));
  if (w < 1e-9) return [aLat, aLon];
  const s1 = Math.sin((1 - f) * w) / Math.sin(w), s2 = Math.sin(f * w) / Math.sin(w);
  const x = s1 * A[0] + s2 * B[0], y = s1 * A[1] + s2 * B[1], z = s1 * A[2] + s2 * B[2];
  return [Math.atan2(z, Math.hypot(x, y)) / r, Math.atan2(y, x) / r];
}
export const REROUTE_KM = 5;             // smaller moves don't turn pigeons around
export function haversineKm(aLat, aLon, bLat, bLon) {
  const R = 6371, r = Math.PI / 180;
  const dLat = (bLat - aLat) * r, dLon = (bLon - aLon) * r;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
export function flightMs(km, speed = 1) {
  const t = Math.min(MAX_FLIGHT, Math.max(MIN_FLIGHT, (km / SPEED_KMH) * HOUR));
  return t / (speed === true ? 2 : speed || 1);
}
// The pigeon shuttles between two people: you may send for free only when it's on your windowsill.
export function turn(me, last, t) {
  if (!last) return { free: true, state: "fresh" };
  // a lost pigeon never arrived, so the turn goes back to whoever sent it
  if (isLost(last, t)) return last.sender === me ? { free: true, state: last.recalled ? "recalled" : "lost" } : { free: false, state: "theirs" };
  if (last.sender === me) return { free: false, state: t < last.deliver_at ? "outbound" : "theirs" };
  if (t < last.deliver_at) return { free: false, state: "inbound" };
  return { free: true, state: "sill" };
}
// How many swift, turbo or rocket pigeons are in the loft. One hatches every
// `every` until it's full; a loft that's never been used starts full. The
// admin can give extras past full: they stay until used, and hatching picks
// up again once the loft drops below full.
export function loft(u, kind, t) {
  const p = kind === "mystery" ? MYSTERY : PIGEONS[kind] || LUNAR_LOFTS[kind], at = u[p.atCol] ?? t, have = u[p.col] ?? p.max;
  const hatched = Math.max(0, Math.floor((t - at) / p.every));
  const count = have >= p.max ? have : Math.min(p.max, have + hatched);
  return { count, hatched, at, nextAt: count >= p.max ? null : at + (hatched + 1) * p.every };
}
export const swiftState = (u, t) => loft(u, "swift", t);
// Recalling a pigeon sends a swift one after it (atomic, so two at once can't share one).
export async function spendSwift(D, u, t) {
  const p = PIGEONS.swift, l = loft(u, "swift", t);
  if (l.count <= 0) {
    const ms = l.nextAt - t, h = Math.floor(ms / HOUR), m = Math.max(1, Math.ceil((ms % HOUR) / MIN));
    throw new HttpError(409, `No swift pigeons left to send after it. The next one hatches in ${h ? `${h}h ${m}m` : `${m} minutes`}.`);
  }
  const [n, at] = l.count >= p.max ? [l.count - 1, t] : [l.count - 1, l.at + l.hatched * p.every];
  const r = await D.prepare("UPDATE pg_users SET swift = ?, swift_at = ? WHERE id = ? AND swift IS ? AND swift_at IS ?").bind(n, at, u.id, u.swift, u.swift_at).run();
  if (!r.meta.changes) throw new HttpError(409, "Another pigeon just left. Try again.");
}
// A pigeon that never took off (or a swift one that never went after one) goes back in its loft: kind, the loft it
// came from ("mystery" for a mystery pigeon's own)
export async function refundLoft(D, uid, kind, t) {
  const p = kind === "mystery" ? MYSTERY : PIGEONS[kind] || LUNAR_LOFTS[kind];
  for (let i = 0; p?.max && i < 3; i++) {
    const me = await D.prepare("SELECT * FROM pg_users WHERE id = ?").bind(uid).first(), l = loft(me, kind, t);
    if (l.count >= p.max) break;                    // a full loft: it's just home (no more than a day's worth, ever)
    // one more in the loft; a full loft stops hatching, so its clock restarts from now
    const at = l.count + 1 >= p.max ? t : l.at + l.hatched * p.every;
    const ok = await D.prepare(`UPDATE pg_users SET ${p.col} = ?, ${p.atCol} = ? WHERE id = ? AND ${p.col} IS ? AND ${p.atCol} IS ?`).bind(l.count + 1, at, uid, me[p.col], me[p.atCol]).run();
    if (ok.meta.changes) break;
  }
}

// The weather's part in a flight: how much later (or earlier) it lands, and the
// worst of it on the way. Small changes aren't worth a word.
export function wxView(m) {
  if (m.wx_ms == null || Math.abs(m.wx_ms) < 5 * 60e3) return {};
  let wx = null; try { wx = m.wx ? JSON.parse(m.wx) : null; } catch (_) {}
  return { delay: m.wx_ms, wx };
}
// The weather's take on a flight: the worse leg's spot, the time it cost or
// saved, and when (after take-off) the pigeon reaches it. legs: [start, length]
// of each leg's flying, in ms after take-off.
// (the spot it names fits what the weather costs all told: a tailwind only when it's early, else what slowed it)
export function wxOf(ws, calm, flight, legs = [[0, flight]]) {
  const early = flight < calm;
  const i = ws.map((x, j) => j).filter((j) => ws[j]?.wx && (ws[j].wx.k === "tailwind") === early).sort((a, b) => Math.abs(Math.log(ws[b].f)) - Math.abs(Math.log(ws[a].f)))[0];
  if (i == null) return { wx: null, ms: Math.round(flight - calm), reach: null };
  const { at, ...wx } = ws[i].wx, [start, len] = legs[i] || legs[0];
  return { wx: JSON.stringify(wx), ms: Math.round(flight - calm), reach: Math.round(start + (at ?? 0.5) * len) };
}

// Cheers on a pigeon: how many in all, how many were mine, and the time they saved.
export function cheerView(row, me) {
  let by = {}; try { by = JSON.parse(row.cheer_by || "{}") || {}; } catch (_) {}
  const n = Object.values(by).reduce((a, x) => a + x, 0);
  return n ? { cheers: n, cheered: by[me] || 0, cheerMs: row.cheer_ms || 0 } : {};
}
// On a message: its named pigeon and rank (as it took off); to its sender also
// which of theirs it is, and the rank it reached if it went up on landing.
// View-once photos: the one download, then gone. Once no one else may still view it, its time is up a few minutes
// later (ONCE_AGAIN: its expires_at brought forward), when it's served as gone and the sweep deletes it (sweepPhotos).
// Until then, a download that didn't arrive (a weak signal, the app sent away part way) can be asked for again by who
// it was for: rather than deleted as it was sent, and that one try the only one.
export const isOnce = (m) => m.photo && m.once !== 0;
export const ONCE_AGAIN = 5 * MIN;            // (time for one that timed out, two minutes on a weak signal, and another try)
export async function serveOnce(env, key) {
  const obj = env.BIO_R2 && (await env.BIO_R2.get(key));
  if (!obj) throw new HttpError(410, "This photo has flown away.");
  return new Response(obj.body, { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
export const birdOn = (m, me) => (m.bird_name ? { bird: { name: m.bird_name, rank: m.bird_rank, wear: m.bird_wear || null, ...(me === m.sender ? { id: m.bird, up: m.bird_up || null } : {}) } } : {});
// What one phone may see of a message. An inbound scroll's ciphertext stays
// on the server until it lands.
// (an instant message is never flying, even one sent at a time and still waiting for it: to an older Chat it's a standard
// letter that has landed, with nothing to draw)
export function msgView(me, m, t) {
  const lost = isLost(m, t), flying = !m.instant && !lost && t < m.deliver_at;
  return {
    id: m.id, from: m.sender, to: m.recipient, km: m.km,
    instant: !!m.instant, delivered: !!(m.got_at || m.read_at), gotAt: m.got_at || null,
    pigeon: m.pigeon || (m.swift ? "swift" : "standard"), swift: (m.pigeon || (m.swift ? "swift" : "standard")) === "swift",
    sentAt: m.sent_at, deliverAt: m.deliver_at, expiresAt: flying ? null : m.expires_at, readAt: m.read_at, vanish: m.vanish || null,
    waiting: !lost && t < m.sent_at,             // scheduled, still in the loft (only its sender ever sees this)
    scheduled: !!m.sched,
    skin: m.skin || null, mystery: !!m.mystery,
    ...(m.photo ? { once: m.once !== 0, viewedAt: m.viewed_at || null } : {}),
    ...(m.spread != null && flying ? { spread: m.spread } : {}),
    ...(m.noship ? { noShip: true } : {}),                 // flying an ocean itself, not by ship
    // a stopover: who, where and when (the line they added only reaches the recipient, once it lands)
    ...(m.via ? { via: m.via, viaPlace: m.via_place, viaAt: m.via_at, viaOff: m.via_off,
      note: m.recipient === me && !flying && !lost ? m.via_note || null : null } : {}),
    photo: m.photo === 1 && m.expires_at != null && m.expires_at <= t ? 2 : m.photo,     // past its time: gone, even before the sweep deletes it
    photoSize: m.photo_size, flying, risky: !!m.risky,
    lost, lostAt: lost ? m.lost_at : null,       // only once it has happened
    recalled: lost && !!m.recalled,              // called back by its sender: lost on purpose
    wind: m.wind ?? null,                        // tailwind at take-off (km/h; negative: headwind)
    ...wxView(m),
    route: m.from_lat == null || m.to_lat == null ? null : [m.from_lat, m.from_lon, m.to_lat, m.to_lon],
    ...(m.moon ? { moon: JSON.parse(m.moon) } : {}),       // to, from or on the Moon: its two ends (functions/_moon.js)
    style: m.style || null,                      // the way it was sent: "scenic" or "safe" (null: the fastest)
    liveAt: flying ? m.live_at ?? null : null,   // when the weather ahead was last looked at (_live.js)
    // points where it changed course: [lat, lon, at] (or sped up, cheered on: [lat, lon, at, "c"]); where it met and
    // parted from another it flew with ("f") go as just points where it sped up, so the map keeps its pace without saying
    // so (the other can be a pigeon this person can't see; who sees both is told with the moment: _moments.js nearViews)
    legs: (m.legs ? JSON.parse(m.legs) : []).map((l) => (l[3] === "f" ? [l[0], l[1], l[2], "c"] : l)),
    ...cheerView(m, me), ...birdOn(m, me),
    fromPlace: m.from_place, toPlace: m.to_place,
    ct: (flying || lost) && m.recipient === me ? null : m.ct,
  };
}

// Delete photo blobs whose 24 hours are up. Cheap; runs from the minute tick (until then, one past its time is shown and
// served as gone already: msgView, getPhoto).
export async function sweepPhotos(env) {
  const D = await db(env);
  const { results } = await D.prepare("SELECT id FROM pg_msgs WHERE photo = 1 AND expires_at < ? LIMIT 50").bind(Date.now()).all();
  if (results?.length) {
    const ids = results.map((r) => r.id);
    if (env.BIO_R2) await env.BIO_R2.delete(ids.map((id) => `pigeon/${id}`));
    await D.batch(ids.map((id) => D.prepare("UPDATE pg_msgs SET photo = 2 WHERE id = ?").bind(id)));
  }
  // group photos: 24 hours after the last member's pigeon lands
  const { results: g } = await D.prepare("SELECT id FROM pg_gmsgs WHERE photo = 1 AND expires_at < ? LIMIT 50").bind(Date.now()).all();
  if (!g?.length) return;
  if (env.BIO_R2) await env.BIO_R2.delete(g.map((r) => groupPhotoKey(r.id)));
  await D.batch(g.map((r) => D.prepare("UPDATE pg_gmsgs SET photo = 2 WHERE id = ?").bind(r.id)));
}
// group photos live apart from one-to-one ones, so one id can never land on another's photo
export const groupPhotoKey = (id) => `pigeon-g/${id}`;

/* ---------------- WebAuthn (passkeys) ----------------
   Mirrors functions/api/passkeys.js: ES256 and RS256, "none" attestation,
   verified with Web Crypto only. */
function derToRawEcdsa(der) {
  const u = new Uint8Array(der);
  let i = 0;
  if (u[i++] !== 0x30) throw new Error("bad der");
  let seqLen = u[i++];
  if (seqLen & 0x80) { const n = seqLen & 0x7f; seqLen = 0; for (let k = 0; k < n; k++) seqLen = (seqLen << 8) | u[i++]; }
  const readInt = () => { if (u[i++] !== 0x02) throw new Error("bad der"); const len = u[i++]; const v = u.slice(i, i + len); i += len; return v; };
  const pad = (b) => {
    let s = 0; while (s < b.length - 1 && b[s] === 0) s++;
    b = b.slice(s); const out = new Uint8Array(32); out.set(b.slice(-32), 32 - Math.min(32, b.length)); return out;
  };
  const out = new Uint8Array(64); out.set(pad(readInt()), 0); out.set(pad(readInt()), 32);
  return out;
}
// Passkeys belong to georgefarrowgreen.com, at every app's address (inflite.ai's, which georgefarrowgreen.com says may
// use them: /.well-known/webauthn, functions/_middleware.js) and the home page's: one passkey works at all of them. A
// passkey's answer is only taken at the address it was given at. (functions/_sites.js)
export function rpIdFor(request, env) {
  const h = new URL(request.url).hostname;
  // (PASSKEY_SITE: tests, over plain http, which can't be told about related sites, so their passkeys are the apps' site's)
  return siteOf(h, env) ? env?.PASSKEY_SITE || homeSite(env) : h;
}
// The two sites a passkey can belong to, as asked at this address: the home site's (every passkey made before inflite.ai
// had its own, and the home page's), and inflite.ai's own, for every passkey made at an app's address from now on, so it
// needs nothing of georgefarrowgreen.com (no related site to ask, which some browsers can't, nor a signal to ask it with).
// At the home page's address, only the home site's. (PASSKEY_APPS_SITE: tests', as PASSKEY_SITE)
export function passkeySites(request, env) {
  const home = rpIdFor(request, env), h = new URL(request.url).hostname;
  const apps = siteOf(h, env) === "apps" ? env?.PASSKEY_APPS_SITE || env?.PASSKEY_SITE || appsSite(env) : home;
  return { home, apps };
}
// (a new passkey's site, here: inflite.ai's at an app's address)
export const newRpFor = (request, env) => passkeySites(request, env).apps;
// (the site a saved passkey belongs to: its own, or, saved before passkeys said, the home site's)
export const rpOf = (cred, request, env) => cred?.rp || (request ? rpIdFor(request, env) : env?.PASSKEY_SITE || homeSite(env));
// Which site to ask a passkey of, as a sign-in asks (a browser can ask one site at a time): the one a passkey it names
// belongs to (id: the one used here last); the one this browser last used one of (rp: "apps" or "home", or rpId); the account's,
// where someone's signed in (user), if its passkeys are all inflite.ai's; else the home site's, as nearly every passkey is,
// unless the browser can't use a related site's (ror: false), where only inflite.ai's can work at all. (Never from an
// email it's sent: what came back would tell anyone which accounts there are, and whose passkeys are whose)
export async function askRp(env, request, b = {}, user = null) {
  const s = passkeySites(request, env), D = await db(env);
  const id = typeof b.id === "string" && /^[A-Za-z0-9_-]{16,1400}$/.test(b.id) ? b.id : null;
  // (one of the home site's, where the browser can't use a related site's: inflite.ai's instead, as it can't be used)
  if (id) { const c = await D.prepare("SELECT rp FROM pg_passkeys WHERE id = ?").bind(id).first(); if (c) return rpOf(c, request, env) === s.apps || b.ror === false ? s.apps : s.home; }
  if (b.rp === "apps" || b.rp === "home") return s[b.rp];
  if (typeof b.rpId === "string" && (b.rpId === s.apps || b.rpId === s.home)) return b.rpId;
  const uid = user?.id || null;
  if (uid) {
    const { results } = await D.prepare("SELECT rp FROM pg_passkeys WHERE user_id = ?").bind(uid).all();
    const rps = new Set(results.map((r) => rpOf(r, request, env)));
    if (rps.size && (b.ror === false ? rps.has(s.apps) : !rps.has(s.home))) return s.apps;
    if (rps.size) return s.home;
  }
  return b.ror === false ? s.apps : s.home;
}
// (and InFlite's hub's origins, exactly: Chat's pages there are this site's too, functions/_sites.js hubOrigins)
export function originOk(origin, request, env) {
  try {
    if (typeof origin !== "string") return false;
    const o = new URL(origin), here = new URL(request.url);
    if (o.origin !== origin) return false;
    if (hubOrigins(env, request).includes(origin)) return true;
    const local = /(^|\.)localhost$/.test(o.hostname) || o.hostname === "127.0.0.1";
    return origin === here.origin && (o.protocol === "https:" || o.protocol === "http:" && (local || env?.ACCOUNT_SITE));
  } catch (_) { return false; }
}
export async function newChallenge(env, mode, userId) {
  const c = randomToken(32), D = await db(env);
  await D.prepare("DELETE FROM pg_challenges WHERE expires_at < ?").bind(Date.now()).run();
  await D.prepare("INSERT INTO pg_challenges (challenge, mode, user_id, expires_at) VALUES (?, ?, ?, ?)").bind(c, mode, userId || null, Date.now() + 5 * MIN).run();
  return c;
}
async function takeChallenge(env, c, mode, userId) {
  const D = await db(env);
  const row = await D.prepare("DELETE FROM pg_challenges WHERE challenge = ? AND mode = ? AND user_id IS ? AND expires_at >= ? RETURNING challenge")
    .bind(c, mode, userId || null, Date.now()).first();
  if (!row) throw new HttpError(400, "That passkey request expired. Try again.");
}
export async function checkClientData(env, request, b, type, mode, userId) {
  let cd;
  try { cd = JSON.parse(new TextDecoder().decode(fromB64url(b.clientDataJSON))); } catch (_) {}
  if (!cd || typeof b.challenge !== "string" || !b.challenge ||
      cd.type !== type || cd.challenge !== b.challenge ||
      (cd.crossOrigin !== undefined && cd.crossOrigin !== false) || !originOk(cd.origin, request, env)) {
    throw new HttpError(400, "The passkey response didn’t match this site.");
  }
  await takeChallenge(env, b.challenge, mode, userId);
}
// A passkey being added: what the authenticator itself says of it (its data, as the browser hands it over), not only what
// the page sends: made for this site (the hash of its id), with a person there and verified, and the id and public key
// the page sends are the ones in it. Returns how many times it says it's been used (0 where it doesn't count). (Who made
// the authenticator isn't asked: attestation "none", as for every passkey of a phone's own.) One the browser made by
// itself as the password was signed in with (quiet: conditional create) has no one there or verified, by design: the
// password, just now (requireFresh), is what showed it's you; every sign-in with it is verified.
export async function checkRegistration(request, env, b, { quiet = false } = {}) {
  const bad = () => new HttpError(400, "The passkey response didn’t match this site.");
  let ad = null; try { ad = fromB64url(String(b.authenticatorData || "")); } catch (_) {}
  if (!ad || ad.length < 55) throw new HttpError(400, "This browser didn’t say enough about the passkey. Update it and try again.");
  // (made for the site a new one's made for here: newRpFor, as its options said)
  const rpHash = await sha256(newRpFor(request, env));
  for (let i = 0; i < 32; i++) if (ad[i] !== rpHash[i]) throw bad();
  if ((!quiet && (!(ad[32] & 0x01) || !(ad[32] & 0x04))) || !(ad[32] & 0x40)) throw bad();     // present, verified, and the key in it
  const n = (ad[53] << 8) | ad[54];
  if (b64url(ad.slice(55, 55 + n)) !== String(b.id || "")) throw bad();
  let cose; try { cose = cbor(ad, 55 + n).v; } catch (_) { throw bad(); }
  if (!(cose instanceof Map) || cose.get(3) !== b.alg) throw bad();
  let jwk;
  try { jwk = await crypto.subtle.exportKey("jwk", await crypto.subtle.importKey("spki", fromB64url(String(b.publicKey || "")),
    b.alg === -7 ? { name: "ECDSA", namedCurve: "P-256" } : { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, true, ["verify"])); }
  catch (_) { throw bad(); }
  const same = (bytes, v) => bytes instanceof Uint8Array && b64url(bytes) === v;
  if (b.alg === -7 ? !(cose.get(1) === 2 && cose.get(-1) === 1 && same(cose.get(-2), jwk.x) && same(cose.get(-3), jwk.y))
    : !(cose.get(1) === 3 && same(cose.get(-1), jwk.n) && same(cose.get(-2), jwk.e))) throw bad();
  return ((ad[33] << 24) | (ad[34] << 16) | (ad[35] << 8) | ad[36]) >>> 0;
}
// (the least of CBOR, for a passkey's public key: numbers, byte and text strings, arrays and maps; { v, at: where it ends })
function cbor(u8, at, depth = 0, budget = { left: 256 }) {
  // A COSE public key is a small map. Bound work by both the input and a small nesting/node budget;
  // a forged collection length must never turn a short registration response into billions of iterations.
  if (at >= u8.length || depth > 8 || --budget.left < 0) throw new Error("cbor");
  const head = u8[at++], major = head >> 5, info = head & 31;
  let len = info;
  const extra = info === 24 ? 1 : info === 25 ? 2 : info === 26 ? 4 : 0;
  if (at + extra > u8.length) throw new Error("cbor");
  if (info === 24) len = u8[at++];
  else if (info === 25) { len = (u8[at] << 8) | u8[at + 1]; at += 2; }
  else if (info === 26) { len = ((u8[at] << 24) | (u8[at + 1] << 16) | (u8[at + 2] << 8) | u8[at + 3]) >>> 0; at += 4; }
  else if (info > 26) throw new Error("cbor");
  if (major === 0) return { v: len, at };
  if (major === 1) return { v: -1 - len, at };
  if (major === 2 || major === 3) { if (at + len > u8.length) throw new Error("cbor"); const x = u8.slice(at, at + len); return { v: major === 2 ? x : new TextDecoder().decode(x), at: at + len }; }
  if (major === 4) {
    if (len > u8.length - at || len > budget.left) throw new Error("cbor");
    const a = []; for (let i = 0; i < len; i++) { const r = cbor(u8, at, depth + 1, budget); a.push(r.v); at = r.at; } return { v: a, at };
  }
  if (major === 5) {
    if (len > Math.floor((u8.length - at) / 2) || len * 2 > budget.left) throw new Error("cbor");
    const m = new Map(); for (let i = 0; i < len; i++) { const k = cbor(u8, at, depth + 1, budget), v = cbor(u8, k.at, depth + 1, budget); m.set(k.v, v.v); at = v.at; } return { v: m, at };
  }
  throw new Error("cbor");
}
// Verify the signed authenticator response only. The caller must consume its
// challenge and atomically commit the returned count to its own identity store.
export async function verifyAssertionProof(cred, request, b, env) {
  const authData = fromB64url(b.authenticatorData);
  if (authData.length < 37) return false;
  // (for the site this passkey belongs to, and only one of the two this address may ask: passkeySites)
  const rp = rpOf(cred, request, env), s = passkeySites(request, env);
  if (rp !== s.home && rp !== s.apps) return false;
  const rpHash = await sha256(rp);
  for (let i = 0; i < 32; i++) if (authData[i] !== rpHash[i]) return false;
  if (!(authData[32] & 0x01)) return false;                     // user present
  if (!(authData[32] & 0x04)) return false;                     // and verified (Face ID, Touch ID or the phone's passcode)
  const clientHash = await sha256(fromB64url(b.clientDataJSON));
  const signed = new Uint8Array(authData.length + 32);
  signed.set(authData, 0); signed.set(clientHash, authData.length);
  const spki = fromB64url(cred.public_key), sig = fromB64url(b.signature);
  let ok = false;
  if (cred.alg === -7) {
    const k = await crypto.subtle.importKey("spki", spki, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, k, derToRawEcdsa(sig), signed);
  } else if (cred.alg === -257) {
    const k = await crypto.subtle.importKey("spki", spki, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    ok = await crypto.subtle.verify({ name: "RSASSA-PKCS1-v1_5" }, k, sig, signed);
  }
  if (!ok) return false;
  // (a passkey that counts its uses must count up: one that's fallen behind is a copy. Most of a phone's own say 0)
  const count = ((authData[33] << 24) | (authData[34] << 16) | (authData[35] << 8) | authData[36]) >>> 0, had = cred.sign_count || 0;
  if ((count || had) && count <= had) return false;
  return { count };
}
export async function verifyAssertion(cred, request, b, env) {
  const proof = await verifyAssertionProof(cred, request, b, env);
  if (!proof) return false;
  const { count } = proof;
  // Accept only against the credential still stored after verification. A
  // synced passkey can keep using zero while its recorded counter is zero.
  const updated = await (await db(env)).prepare(`UPDATE pg_passkeys SET sign_count = ?1, used_at = ?2
    WHERE id = ?3 AND user_id = ?4 AND public_key = ?5
      AND (?1 > COALESCE(sign_count, 0) OR (?1 = 0 AND COALESCE(sign_count, 0) = 0))`)
    .bind(count, Date.now(), cred.id, cred.user_id, cred.public_key).run();
  return updated.meta.changes === 1;
}

/* ---------------- validation ---------------- */
export const HANDLE_RE = /^[a-z0-9_]{3,20}$/;
// an ordinary address: no spaces, quotes, commas or angle brackets (nothing that
// could read as a second recipient), and a real-looking domain
export const EMAIL_RE = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@(?=.{4,253}$)(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z][A-Za-z0-9-]{0,61}[A-Za-z0-9]$/;
// Is this handle free for this person? (Not anyone's, and not held for someone else.)
export async function handleTaken(D, handle, me = null) {
  if (await D.prepare("SELECT 1 FROM pg_users WHERE handle = ?").bind(handle).first()) return true;
  const held = await D.prepare("SELECT user_id FROM pg_handles_held WHERE handle = ? AND until > ?").bind(handle, Date.now()).first();
  return !!held && (held.user_id == null || held.user_id !== me);     // a deleted account's is held for no one
}
export const holdHandle = (D, handle, userId) =>
  D.prepare("INSERT OR REPLACE INTO pg_handles_held (handle, user_id, until) VALUES (?, ?, ?)").bind(handle, userId, Date.now() + 30 * DAY);
export const snapApprox = (lat, lon) => snapTo(lat, lon, APPROX_KM);
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// (a real point on the curve, not just the right shape: everyone who writes to them seals to it,
// and a made-up one would only fail on their friends' phones, one send at a time)
export async function cleanPub(p) {
  const ok = p && p.kty === "EC" && p.crv === "P-256" && /^[A-Za-z0-9_-]{43}$/.test(p.x || "") && /^[A-Za-z0-9_-]{43}$/.test(p.y || "");
  const jwk = ok && { kty: "EC", crv: "P-256", x: p.x, y: p.y };
  if (!ok || !(await crypto.subtle.importKey("jwk", jwk, { name: "ECDH", namedCurve: "P-256" }, true, []).then(() => true, () => false)))
    throw new HttpError(400, "That public key isn’t valid.");
  return JSON.stringify(jwk);
}
// Locations are snapped to a 1-mile grid (about 1.6 km each way, anywhere on
// Earth): plenty for flight times, too coarse to find someone's street.
// (Approximate Location, in Privacy & Security, makes it a 10 km grid instead.)
const MILE_KM = 1.609344, APPROX_KM = 10;
export const snapToMile = (lat, lon) => snapTo(lat, lon, MILE_KM);
export function snapTo(lat, lon, km) {
  const deg = km / 111.32;                   // degrees of latitude in that many km
  const la = Math.max(-90, Math.min(90, Math.round(lat / deg) * deg));
  const step = deg / Math.max(Math.cos(la * Math.PI / 180), 0.01);
  let lo = Math.round(lon / step) * step; if (lo > 180) lo -= 360; if (lo < -180) lo += 360;
  return { lat: Math.round(la * 1e5) / 1e5, lon: Math.round(lo * 1e5) / 1e5 };
}
export function cleanPlace(b, approx = false) {
  const lat = Number(b.lat), lon = Number(b.lon);
  if (b.lat == null || b.lon == null || b.lat === "" || b.lon === "" || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) throw new HttpError(400, "That location isn’t valid.");
  // the place name goes into friends' notifications: plain words only
  const place = String(b.place || "").normalize("NFC").replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "").replace(/\s+/g, " ").trim().slice(0, 60);
  return { ...snapTo(lat, lon, approx ? APPROX_KM : MILE_KM), place: place && !/[@\\<>]|:\/\/|www\./i.test(place) ? place : null };
}

// Where links into the app point: Chat's address (chat.inflite.ai), or the app under a local test server. `hash` is what to open: "#reset=…", "#open=…".
// (The site's email, every app's, is functions/_email.js.)
export const APP = "https://inflite.ai/chats";
export const appLink = (origin, hash = "") => (origin === SITE ? APP + "/" : origin + "/pigeon/") + hash;

/* ---------------- password resets ----------------
   A reset link carries a random token; only its SHA-256 is stored. Links are
   single-use, and making a new one cancels any older unused link. */
export const RESET_TTL_EMAIL = HOUR;
export const RESET_TTL_ADMIN = DAY;
export const RESET_RECIPIENT = `(r.created_by = 'admin-link' OR (r.email = u.email AND r.email_change_id IS u.email_change_id
  AND (r.created_by = 'admin-email' OR (r.created_by = 'user' AND u.email_ok > 0))))`;
export async function prepareReset(D, u, by, ttl, guard) {
  const token = randomToken(32), hash = hex(await sha256(token)), t = Date.now(), byLink = by === "admin-link";
  const statement = D.prepare(`INSERT INTO pg_resets (hash, user_id, created_by, created_at, expires_at, email, email_change_id)
    SELECT ?, ?, ?, ?, ?, ?, ? WHERE ${guard.sql} RETURNING hash`)
    .bind(hash, u.id, by, t, t + ttl, byLink ? null : u.email, byLink ? null : u.email_change_id ?? null, ...guard.params);
  return { token, statement, expiresAt: t + ttl };
}
export async function createReset(env, u, by, ttl) {
  return (await createResetLink(env, u, by, ttl))?.token ?? null;
}
// Emails show the expiry saved with the token, even when the delivery job runs late.
export async function createResetLink(env, u, by, ttl) {
  const D = await db(env), byLink = by === "admin-link";
  const matchAddress = byLink ? "" : " AND email = ? AND email_change_id IS ?";
  const verified = by === "user" ? " AND email_ok > 0" : "";
  const guard = {
    sql: `EXISTS (SELECT 1 FROM pg_users WHERE id = ?${matchAddress}${verified})`,
    params: byLink ? [u.id] : [u.id, u.email, u.email_change_id ?? null],
  };
  const { token, statement, expiresAt } = await prepareReset(D, u, by, ttl, guard);
  const [, saved] = await D.batch([
    D.prepare(`DELETE FROM pg_resets WHERE user_id = ? AND used_at IS NULL AND ${guard.sql}`).bind(u.id, ...guard.params),
    statement,
  ]);
  return (saved?.results || saved)?.length ? { token, expiresAt } : null;
}
export async function findReset(env, token) {
  if (!/^[A-Za-z0-9_-]{40,50}$/.test(String(token || ""))) throw new HttpError(400, "This reset link isn’t valid. Ask for a new one.");
  const source = await db(env), D = source.withSession ? source.withSession("first-primary") : source;
  const hash = hex(await sha256(token));
  const r = await D.prepare("SELECT * FROM pg_resets WHERE hash = ?").bind(hash).first();
  if (!r) throw new HttpError(400, "This reset link isn’t valid. Ask for a new one.");
  if (r.used_at) throw new HttpError(410, "This reset link has already been used. Ask for a new one.");
  if (r.expires_at < Date.now()) throw new HttpError(410, "This reset link has expired. Ask for a new one.");
  const u = await D.prepare(`SELECT u.* FROM pg_users u JOIN pg_resets r ON r.user_id = u.id
    WHERE r.hash = ? AND r.used_at IS NULL AND r.expires_at >= ? AND ${RESET_RECIPIENT}`).bind(hash, Date.now()).first();
  if (!u) throw new HttpError(410, "This reset link is no longer valid. Ask for a new one.");
  return { reset: r, user: u };
}
// A reset that keeps the account's key must show it holds that key: the phone
// signs the link with the secret its key shares with a server key of the link's
// own. It's made the first time the link's looked at and kept for its life, so
// opening it again (another tab, another device) doesn't undo the first one.
const ECDH_P256 = { name: "ECDH", namedCurve: "P-256" };
export async function resetKx(env, reset) {
  let jwk = reset.kx ? JSON.parse(reset.kx) : null;
  if (!jwk) {
    const D = await db(env), kp = await crypto.subtle.generateKey(ECDH_P256, true, ["deriveBits"]);
    await D.prepare("UPDATE pg_resets SET kx = ? WHERE hash = ? AND kx IS NULL")
      .bind(JSON.stringify(await crypto.subtle.exportKey("jwk", kp.privateKey)), reset.hash).run();
    // (two looks at once: both are given whichever key was kept first)
    const row = await D.prepare("SELECT kx FROM pg_resets WHERE hash = ?").bind(reset.hash).first();
    if (!row?.kx) throw new HttpError(410, "This reset link has already been used. Ask for a new one.");
    jwk = JSON.parse(row.kx);
  }
  return { kty: "EC", crv: "P-256", x: jwk.x, y: jwk.y };
}
export async function keyProofOk(reset, pubJson, proof) {
  if (!reset.kx || !/^[A-Za-z0-9_-]{43}$/.test(String(proof || ""))) return false;
  try {
    const priv = await crypto.subtle.importKey("jwk", JSON.parse(reset.kx), ECDH_P256, false, ["deriveBits"]);
    const pub = await crypto.subtle.importKey("jwk", { ...JSON.parse(pubJson), ext: true }, ECDH_P256, false, []);
    const bits = await crypto.subtle.deriveBits({ name: "ECDH", public: pub }, priv, 256);
    const k = await crypto.subtle.importKey("raw", bits, { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    return await crypto.subtle.verify("HMAC", k, fromB64url(proof), new TextEncoder().encode("inflight/key-proof/v1|reset|" + reset.hash));
  } catch (_) { return false; }
}
// Links to the account's own page (accounts are made, and passwords reset, only there: functions/_join.js): its address,
// or under a test server, the account's address there (account.<the apps' stood-in site>, or account.localhost)
export function accountPage(request, env) {
  const u = new URL(typeof request === "string" ? request : request.url), port = u.port ? ":" + u.port : "";
  if (env?.ACCOUNT_SITE && siteOf(u.hostname, env)) return appOrigin("account", env, request);
  if (u.hostname === "localhost" || u.hostname.endsWith(".localhost")) return `${u.protocol}//account.localhost${port}`;
  return publicApp("account", env, request);
}
// (and to the sign-in page, where accounts are made and passwords reset: functions/_acctapp.js AUTH_HOST; locally, the
// account's page, which does both there)
export function authPage(request, env) {
  const page = accountPage(request, env);
  return page === publicApp("account", env, request) ? publicApp("auth", env, request) : /\/\/account\.localhost(:|$)/.test(page) ? page : page.replace("//account.", "//auth.");
}
export const resetUrl = (request, env, token) => `${authPage(request, env)}/#reset=${token}`;
export function maskEmail(e) {
  const [a, b] = String(e).split("@");
  return `${a.slice(0, 2)}${"•".repeat(Math.max(1, Math.min(6, a.length - 2)))}@${b}`;
}
export async function adminLog(env, action, target, detail) {
  await (await db(env)).prepare("INSERT INTO pg_admin_log (at, action, target, detail) VALUES (?, ?, ?, ?)")
    .bind(Date.now(), action, target || null, detail || null).run();
}
