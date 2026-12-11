// The live roster grants access to opaque fit IDs. Fit contents and fit history
// stay in the encrypted Windows sync transfers.
import { body, hex, sha256 } from "./_pigeon.js";

const ROOT = "fit-studio/sync-v1/";
const ID = /^[A-Za-z0-9_-]{1,96}$/;
const ROLES = new Set(["editor", "suggest", "viewer"]);
const CREATE = { etagDoesNotMatch: "*" };
const PRESENCE_TTL = 25_000;
const PRESENCE_INTERVAL = 5000;
const encoder = new TextEncoder();
const headers = {
  "Cache-Control": "no-store",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow"
};

const json = (status, value, extra) => Response.json(value, { status, headers: { ...headers, ...extra } });
const error = (status, message, extra) => json(status, { error: message }, extra);
const missing = () => error(404, "This shared fit is unavailable.");
const denied = () => error(403, "You don’t have access to this shared fit.");
const changed = () => error(409, "Access changed. Open Share fit again and review the current access list.");
const notReady = () => error(409, "Save this fit to the updated main PC before sharing it.");

export const fitSyncScope = async clinic => ROOT + hex(await sha256(encoder.encode(clinic))) + "/";
export const fitSyncMainKey = scope => scope + "main";
export const fitSyncDeviceKey = (scope, id) => scope + "devices/" + id;
export const fitSyncHeadKey = (scope, deviceId, fitId) => scope + "heads/" + deviceId + "/" + fitId;
export const fitLiveId = id => typeof id === "string" && ID.test(id);

export function fitHeadInfo(meta, epoch) {
  return {
    version: meta.version,
    backup: meta.backup === "1",
    ...(meta.deleted === "1" ? { deleted: true } : {}),
    ...(epoch && meta.live === "1" && meta.epoch === epoch ? { live: true } : {})
  };
}

const roomsPrefix = scope => scope + "live/rooms/";
const roomKey = (scope, id) => roomsPrefix(scope) + id;
const presencePrefix = (scope, id) => scope + "live/presence/" + id + "/";

function roomOf(record, id) {
  const { acl, revision } = record.customMetadata;
  const { owner, members } = JSON.parse(acl);
  return { id, owner, revision, members };
}

export async function readLiveRoom(bucket, scope, id) {
  const record = await bucket.head(roomKey(scope, id));
  return record ? roomOf(record, id) : null;
}

export async function readLiveRooms(bucket, scope) {
  const rooms = new Map(), prefix = roomsPrefix(scope);
  let cursor;
  do {
    const page = await bucket.list({ prefix, cursor, limit: 1000, include: ["customMetadata"] });
    for (const record of page.objects) {
      const id = record.key.slice(prefix.length);
      rooms.set(id, roomOf(record, id));
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return rooms;
}

export function fitLiveRole(room, name) {
  if (!room || !name) return null;
  return room.owner === name ? "owner" : room.members.find(member => member.name === name)?.role ?? null;
}

export const liveRoomFor = (room, name) => room ? { ...room, role: fitLiveRole(room, name) } : null;

export async function currentFitHead(bucket, scope, fitId) {
  const main = (await bucket.head(fitSyncMainKey(scope)))?.customMetadata;
  if (!main?.id) return null;
  const [device, head] = await Promise.all([
    bucket.head(fitSyncDeviceKey(scope, main.id)),
    bucket.head(fitSyncHeadKey(scope, main.id, fitId))
  ]);
  return device?.customMetadata?.publicKey && head ? fitHeadInfo(head.customMetadata, main.epoch) : null;
}

function membersOf(value, staff, owner) {
  if (!Array.isArray(value)) return null;
  const seen = new Set([owner]), members = [];
  for (const entry of value) {
    if (!staff.includes(entry?.name) || !ROLES.has(entry.role) || seen.has(entry.name)) return null;
    seen.add(entry.name);
    members.push({ name: entry.name, role: entry.role });
  }
  return members.sort((first, second) => first.name.localeCompare(second.name));
}

async function saveRoom(request, bucket, scope, id, name, staff) {
  const key = roomKey(scope, id);
  const record = await bucket.head(key);
  const current = record ? roomOf(record, id) : null;
  if (current && current.owner !== name) return denied();
  const value = await body(request, 8192);
  if (!value || (value.revision !== null && !fitLiveId(value.revision))) return error(400, "This access revision is invalid.");
  if (value.revision !== (current?.revision ?? null)) return changed();
  const members = membersOf(value.members, staff, name);
  if (!members) return error(400, "Choose a different member and a valid role for each entry.");
  if (!current) {
    const head = await currentFitHead(bucket, scope, id);
    if (!head?.live || head.deleted) return notReady();
  }
  const acl = JSON.stringify({ owner: name, members });
  // R2's object metadata has a 2 KiB limit. The version and property names
  // need a little room in addition to the roster itself.
  if (encoder.encode(acl).byteLength > 1900) return error(413, "This fit’s access list is too large.");
  if (record?.customMetadata?.acl === acl) return json(200, { room: liveRoomFor(current, name) });
  const revision = crypto.randomUUID();
  const written = await bucket.put(key, JSON.stringify({ revision, acl }), {
    onlyIf: record ? { etagMatches: record.etag } : CREATE,
    customMetadata: { revision, acl }
  });
  return written ? json(200, { room: liveRoomFor({ id, owner: name, revision, members }, name) }) : changed();
}

async function listPresence(bucket, scope, room) {
  const people = [], now = Date.now(), prefix = presencePrefix(scope, room.id);
  let cursor;
  do {
    const page = await bucket.list({ prefix, cursor, limit: 100, include: ["customMetadata"] });
    for (const { customMetadata: meta } of page.objects) {
      if (fitLiveRole(room, meta.name) && now - Number(meta.at) < PRESENCE_TTL) {
        people.push({ name: meta.name, step: Number(meta.step), at: Number(meta.at) });
      }
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return people.sort((first, second) => first.name.localeCompare(second.name));
}

async function savePresence(request, bucket, scope, id, name) {
  const room = await readLiveRoom(bucket, scope, id);
  if (!fitLiveRole(room, name)) return denied();
  const value = await body(request, 2048);
  if (!fitLiveId(value?.deviceId) || !Number.isInteger(value.step) || value.step < 0 || value.step > 6) {
    return error(400, "This fitting step is invalid.");
  }
  const suffix = hex(await sha256(encoder.encode(name))), key = presencePrefix(scope, id) + suffix;
  const previous = await bucket.head(key), at = Date.now(), step = String(value.step);
  const meta = previous?.customMetadata;
  if (meta?.device === value.deviceId && meta.step === step && at - Number(meta.at) < PRESENCE_INTERVAL) {
    return json(200, { ok: true });
  }
  await bucket.put(key, String(at) + ":" + crypto.randomUUID(), {
    onlyIf: previous ? { etagMatches: previous.etag } : CREATE,
    customMetadata: { name, step, at: String(at), device: value.deviceId }
  });
  return json(200, { ok: true });
}

async function getRoom(bucket, scope, id, name, staff) {
  const room = await readLiveRoom(bucket, scope, id);
  if (room && !fitLiveRole(room, name)) return denied();
  const head = await currentFitHead(bucket, scope, id);
  if (!room && (!head?.live || head.deleted)) return missing();
  return json(200, {
    room: liveRoomFor(room, name), staff, head,
    presence: room ? await listPresence(bucket, scope, room) : []
  });
}

export async function fitStudioLive(request, env, subpath, { signedIn, windowsSessionOf, staffNames }) {
  const [action, id, ...rest] = subpath.split("/"), method = request.method;
  const allowed = id === undefined && (action === "rooms" || action === "staff") ? ["GET"] :
    !rest.length && fitLiveId(id) && action === "room" ? ["GET", "PUT"] :
    !rest.length && fitLiveId(id) && action === "presence" ? ["PUT"] : null;
  if (!allowed) return missing();
  if (!allowed.includes(method)) return error(405, "This live-fit action isn’t supported here.", { Allow: allowed.join(", ") });

  try {
    const desktop = request.headers.has("Authorization"), origin = request.headers.get("Origin");
    if (method !== "GET" && !(desktop && origin === null) && origin !== new URL(request.url).origin) {
      return error(403, "Open Fit Studio to change sharing or presence.");
    }
    const name = desktop ? (await windowsSessionOf(request, env))?.name : await signedIn(request, env);
    if (!name) return error(401, "Sign in to Fit Studio to see shared fits.");
    const clinic = env.FITTING_USERS, bucket = env.FILES_R2;
    if (!clinic || !bucket) return error(503, "Fit sharing is unavailable. Try again shortly.");
    const staff = staffNames(clinic);
    if (!staff.includes(name)) return error(401, "Sign in to Fit Studio to see shared fits.");
    if (action === "staff") return json(200, { staff });
    const scope = await fitSyncScope(clinic);
    if (action === "rooms") {
      const rooms = await readLiveRooms(bucket, scope);
      const items = [...rooms.values()].flatMap(room => fitLiveRole(room, name) ? [liveRoomFor(room, name)] : []);
      return json(200, { items });
    }
    if (action === "presence") return await savePresence(request, bucket, scope, id, name);
    if (method === "PUT") return await saveRoom(request, bucket, scope, id, name, staff);
    return await getRoom(bucket, scope, id, name, staff);
  } catch (cause) {
    if (cause?.status === 413) return error(413, "This live-fit request is too large.");
    if (cause?.status === 400) return error(400, "This live-fit request is invalid.");
    return error(503, "Fit sharing is unavailable. Try again shortly.");
  }
}
