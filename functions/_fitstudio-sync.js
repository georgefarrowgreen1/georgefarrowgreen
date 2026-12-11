// The Fit Studio relays encrypted browser copies to paired Windows devices.
// Device secrets and private keys stay in the Windows app. R2 holds only public
// pairing keys, opaque queue coordinates and ciphertext until the app receives it.
import { body, readCapped } from "./_pigeon.js";
import {
  fitHeadInfo, fitLiveRole, fitSyncDeviceKey as deviceKey, fitSyncHeadKey, fitSyncMainKey as mainKey,
  fitSyncScope, liveRoomFor, readLiveRoom, readLiveRooms
} from "./_fitstudio-live.js";

const TOKEN = /^[0-9a-f]{64}$/;
const REF = /^[A-Za-z0-9_-]{1,96}$/;
const REVISION = /^(0|[1-9]\d{0,15})$/;
const INDEX = /^(0|[1-9]\d{0,2})$/;
const MAX_PARTS = 256;
const MAX_BYTES = 4 * 1024 * 1024 + 28;
const LIST = 100;
const ATTEMPT = /^[0-9a-f]{32}$/;
const HEARTBEAT_INTERVAL = 30_000;
const CREATE = { etagDoesNotMatch: "*" };
const OUTCOMES = new Set(["stored", "retry-full", "conflict", "removed", "blocked"]);

const headers = {
  "Cache-Control": "no-store",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow"
};
const json = (status, value, extra) => Response.json(value, { status, headers: { ...headers, ...extra } });
const error = (status, message, extra) => json(status, { error: message }, extra);
const unavailable = () => error(503, "Windows sync is unavailable. Try again shortly.");
const unpaired = () => error(404, "This Windows device is waiting to be paired.");
const denied = () => error(403, "You don’t have access to this shared fit or transfer.");
const changedRoom = () => error(409, "Fit access changed. Check the current sharing permissions and try again.");
const restricted = (allow) => error(405, "This action isn’t supported here.", { Allow: allow });
const done = () => json(200, { ok: true });
const utf8 = new TextEncoder();
const sum = async (bytes) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), byte => byte.toString(16).padStart(2, "0")).join("");

const asBase64Url = (binary) => btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
function fromBase64Url(encoded) {
  if (typeof encoded !== "string" || !/^[A-Za-z0-9_-]{1,512}$/.test(encoded)) return null;
  try {
    const decoded = atob(encoded.replace(/-/g, "+").replace(/_/g, "/"));
    return asBase64Url(decoded) === encoded ? Uint8Array.from(decoded, char => char.charCodeAt(0)) : null;
  } catch {
    return null;
  }
}

async function publicKeyOK(encoded) {
  const bytes = fromBase64Url(encoded);
  if (!bytes) return false;
  try {
    const key = await crypto.subtle.importKey("spki", bytes, { name: "RSA-OAEP", hash: "SHA-256" }, false, ["encrypt"]);
    return key.algorithm.modulusLength === 2048;
  } catch {
    return false;
  }
}

function readTransfer(parts) {
  const [id, fitId, revision, transferId, part] = parts;
  if (parts.length !== 5 || !TOKEN.test(id) || !REF.test(fitId) || !REVISION.test(revision) ||
      !Number.isSafeInteger(Number(revision)) || !REF.test(transferId)) return null;
  if (part !== "manifest" && part !== "status" && !validIndex(part)) return null;
  return { id, fitId, revision, transferId, part };
}

const validIndex = index => INDEX.test(index) && Number(index) < MAX_PARTS;
const inboxPrefix = (scope, id) => scope + "inbox/" + id + "/";
const chunksPrefix = (scope, id) => scope + "chunks/" + id + "/";
const receiptsPrefix = (scope, id) => scope + "receipts/" + id + "/";
const resultsPrefix = (scope, id) => scope + "results/" + id + "/";
const headsPrefix = (scope, id) => scope + "heads/" + id + "/";
const presenceKey = (scope, id) => scope + "presence/" + id;
const suffix = ({ fitId, revision, transferId }) => `${fitId}/${revision}/${transferId}`;
const activeKey = (record) => record?.customMetadata?.publicKey;
const ownsMain = (main, id) => main?.customMetadata?.id === id;

async function setMain(bucket, scope, id, promote) {
  const key = mainKey(scope);
  const current = await bucket.head(key);
  if (promote === ownsMain(current, id)) return done();
  // Change the body on every reassignment so an older operation cannot clear a
  // newer designation, even after the same PC is selected again.
  const epoch = crypto.randomUUID();
  const next = await bucket.put(key, epoch, {
    onlyIf: current ? { etagMatches: current.etag } : CREATE,
    customMetadata: promote ? { id, epoch, at: String(Date.now()) } : {}
  });
  if (!next) return error(409, "The main PC changed. Check the current connection and try again.");
  if (promote && !activeKey(await bucket.head(deviceKey(scope, id)))) {
    await bucket.put(key, crypto.randomUUID(), { onlyIf: { etagMatches: next.etag }, customMetadata: {} });
    return unpaired();
  }
  return done();
}

async function heartbeat(bucket, scope, id, main) {
  const key = presenceKey(scope, id), now = Date.now();
  const previous = await bucket.head(key);
  if (previous?.customMetadata?.epoch === main.customMetadata.epoch &&
      now - Number(previous.customMetadata.at) < HEARTBEAT_INTERVAL) return;
  await bucket.put(key, String(now), {
    onlyIf: previous ? { etagMatches: previous.etag } : CREATE,
    customMetadata: { epoch: main.customMetadata.epoch, at: String(now) }
  });
}

async function listDevices(bucket, scope) {
  const selection = await bucket.head(mainKey(scope));
  const main = selection?.customMetadata;
  if (main?.id) {
    const publicKey = activeKey(await bucket.head(deviceKey(scope, main.id)));
    if (publicKey) {
      const presence = (await bucket.head(presenceKey(scope, main.id)))?.customMetadata;
      const lastSeen = Number(presence?.epoch === main.epoch ? presence.at : main.at);
      return json(200, { devices: [{ id: main.id, publicKey }], main: { id: main.id, lastSeen } });
    }
  }
  // After the studio has chosen one destination, keep browser saves waiting
  // for a replacement rather than reverting to the legacy broadcast.
  if (selection) return json(200, { devices: [], main: null, mainRequired: true });
  const prefix = scope + "devices/", devices = [];
  let cursor;
  do {
    const page = await bucket.list({ prefix, cursor, limit: LIST, include: ["customMetadata"] });
    for (const object of page.objects) {
      const publicKey = activeKey(object);
      if (publicKey) devices.push({ id: object.key.slice(prefix.length), publicKey });
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return json(200, { devices });
}

async function pair(request, bucket, scope) {
  const value = await body(request, 2048);
  if (typeof value?.id !== "string" || !TOKEN.test(value.id) || !await publicKeyOK(value.publicKey)) {
    return error(400, "Open the pairing link generated by the Windows app.");
  }
  const key = deviceKey(scope, value.id);
  const written = await bucket.put(key, "", {
    onlyIf: CREATE,
    customMetadata: { publicKey: value.publicKey }
  });
  if (!written && activeKey(await bucket.head(key)) !== value.publicKey) {
    return error(409, "This pairing link is already used or has expired. Create a new one in the Windows app.");
  }
  return done();
}

const pageCursor = url => url.searchParams.get("cursor") || undefined;
const invalidCursor = cursor => cursor && (cursor.length > 8192 || /[\x00-\x1f]/.test(cursor));

async function inbox(bucket, scope, id, url, main) {
  const cursor = pageCursor(url);
  if (invalidCursor(cursor)) return error(400, "This sync page is unavailable.");
  const prefix = inboxPrefix(scope, id);
  const page = await bucket.list({ prefix, cursor, limit: LIST, include: ["customMetadata"] });
  const selected = ownsMain(main, id), capable = selected && url.searchParams.get("live") === "1";
  const rooms = page.objects.length ? await readLiveRooms(bucket, scope) : new Map();
  const items = page.objects.flatMap(({ key, customMetadata }) => {
    const [fitId, revision, transferId] = key.slice(prefix.length).split("/");
    const room = rooms.get(fitId);
    if (room && !capable) return [];
    const author = customMetadata.author || null;
    const access = room ? { author, role: fitLiveRole(room, author), room: liveRoomFor(room, author), epoch: main.customMetadata.epoch } : null;
    return [{ fitId, revision, transferId, count: Number(customMetadata.count), wrappedKey: customMetadata.wrappedKey,
      ...(access ? { access } : {}) }];
  });
  if (selected && !cursor) await heartbeat(bucket, scope, id, main).catch(() => {});
  return json(200, { items, ...(selected ? { main: true } : {}), ...(page.truncated ? { cursor: page.cursor } : {}) });
}

async function chunksReady(bucket, prefix, count, author) {
  const waiting = new Set(Array.from({ length: count }, (_, index) => prefix + index));
  let cursor;
  do {
    const page = await bucket.list({ prefix, cursor, limit: MAX_PARTS, ...(author ? { include: ["customMetadata"] } : {}) });
    for (const object of page.objects) {
      if (!author || object.customMetadata?.author === author) waiting.delete(object.key);
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor && waiting.size);
  return !waiting.size;
}

async function commit(request, bucket, manifestKey, chunkBase, author, room) {
  const value = await body(request, 2048);
  if (!Number.isInteger(value?.count) || value.count < 1 || value.count > MAX_PARTS ||
      (Object.hasOwn(value, "pull") && typeof value.pull !== "boolean") ||
      fromBase64Url(value.wrappedKey)?.byteLength !== 256) return error(400, "The encrypted fit manifest is invalid.");
  const pull = value.pull === true;
  if (fitLiveRole(room, author) === "viewer" && !pull) return denied();
  const same = m => Number(m?.count) === value.count && m?.wrappedKey === value.wrappedKey &&
    (m?.pull === "1") === pull && (!room || m?.author === author);
  const previous = await bucket.head(manifestKey);
  if (previous) return same(previous.customMetadata) ? null : error(409, "This encrypted fit has different contents.");
  if (!await chunksReady(bucket, chunkBase, value.count, room ? author : null)) return error(409, "Some parts of this encrypted fit are still missing.");
  const written = await bucket.put(manifestKey, "", {
    onlyIf: CREATE,
    customMetadata: { count: String(value.count), wrappedKey: value.wrappedKey, author, ...(pull ? { pull: "1" } : {}) }
  });
  if (!written && !same((await bucket.head(manifestKey))?.customMetadata)) return error(409, "This encrypted fit has different contents.");
  return null;
}

async function stage(request, bucket, chunkKey, author = null, shared = false) {
  const bytes = await readCapped(request, MAX_BYTES, "This encrypted fit part is too large.");
  if (bytes.byteLength < 28) return error(400, "This encrypted fit part is too short.");
  const sha256 = await sum(bytes);
  const customMetadata = { sha256, ...(author ? { author } : {}) };
  if (await bucket.put(chunkKey, bytes, { onlyIf: CREATE, customMetadata })) return null;
  const previous = await bucket.head(chunkKey), metadata = previous?.customMetadata;
  if (metadata?.sha256 !== sha256 || (shared && metadata.author && metadata.author !== author)) {
    return error(409, "This encrypted fit part has different contents.");
  }
  // An older partial upload can claim its identical bytes after deployment.
  if (shared && !metadata.author && !await bucket.put(chunkKey, bytes, {
    onlyIf: { etagMatches: previous.etag }, customMetadata
  })) return error(409, "This encrypted fit part changed. Try again.");
  return null;
}

async function upload(request, bucket, scope, transfer, author, room) {
  const name = suffix(transfer), chunkBase = chunksPrefix(scope, transfer.id) + name + "/";
  const manifestKey = inboxPrefix(scope, transfer.id) + name;
  const receiptKey = receiptsPrefix(scope, transfer.id) + name;
  const isManifest = transfer.part === "manifest", chunkKey = chunkBase + transfer.part;
  const pairing = deviceKey(scope, transfer.id);
  if (!activeKey(await bucket.head(pairing))) return unpaired();
  const receipt = await bucket.head(receiptKey);
  if (receipt) return room && receipt.customMetadata.author !== author ? denied() : done();
  const main = await bucket.head(mainKey(scope));
  if (main && !ownsMain(main, transfer.id) &&
      !(await bucket.list({ prefix: chunkBase, limit: 1 })).objects.length) {
    return error(409, "The main PC changed. Reconnect to the studio and retry this transfer.");
  }
  if (room) {
    if (!ownsMain(main, transfer.id)) return changedRoom();
    const manifest = await bucket.head(manifestKey);
    if (manifest && manifest.customMetadata.author !== author) return denied();
  }
  const problem = isManifest ? await commit(request, bucket, manifestKey, chunkBase, author, room) :
    await stage(request, bucket, chunkKey, author, Boolean(room));
  if (problem) return problem;
  if (!activeKey(await bucket.head(pairing))) {
    await bucket.delete(isManifest ? manifestKey : chunkKey);
    return unpaired();
  }
  // A late retry may arrive just as the PC commits its receipt. Never recreate
  // an acknowledged upload or leave its newly staged chunks behind.
  if (await bucket.head(receiptKey)) await cleanUpload(bucket, scope, transfer);
  return done();
}

async function cleanUpload(bucket, scope, transfer) {
  const name = suffix(transfer), base = chunksPrefix(scope, transfer.id) + name + "/";
  await bucket.delete(inboxPrefix(scope, transfer.id) + name);
  await bucket.delete(Array.from({ length: MAX_PARTS }, (_, index) => base + index));
}

async function discardUpload(bucket, scope, transfer, author, room) {
  if (!room) {
    await cleanUpload(bucket, scope, transfer);
    return done();
  }
  const name = suffix(transfer);
  const [receipt, manifest] = await Promise.all([
    bucket.head(receiptsPrefix(scope, transfer.id) + name),
    bucket.head(inboxPrefix(scope, transfer.id) + name)
  ]);
  const submitted = receipt || manifest;
  if (submitted) {
    if (submitted.customMetadata.author !== author) return denied();
    await cleanUpload(bucket, scope, transfer);
    return done();
  }
  const prefix = chunksPrefix(scope, transfer.id) + name + "/";
  let cursor;
  do {
    const page = await bucket.list({ prefix, cursor, limit: MAX_PARTS, include: ["customMetadata"] });
    const keys = page.objects.filter(part => part.customMetadata?.author === author).map(part => part.key);
    if (keys.length) await bucket.delete(keys);
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return done();
}

const resultInfo = meta => ({
  outcome: meta.outcome,
  count: Number(meta.count),
  version: meta.version || null
});
async function status(bucket, scope, transfer, author, room, main) {
  const { id, fitId } = transfer, name = suffix(transfer);
  const [receipt, queued, head] = await Promise.all([
    bucket.head(receiptsPrefix(scope, id) + name),
    bucket.head(inboxPrefix(scope, id) + name),
    bucket.head(fitSyncHeadKey(scope, id, fitId))
  ]);
  const submitted = receipt || queued;
  if (room && submitted && submitted.customMetadata.author !== author) return denied();
  const parts = [];
  if (!receipt) {
    const prefix = chunksPrefix(scope, id) + name + "/";
    let cursor;
    do {
      const page = await bucket.list({ prefix, cursor, limit: MAX_PARTS, ...(room ? { include: ["customMetadata"] } : {}) });
      for (const { key, customMetadata } of page.objects) {
        const index = key.slice(prefix.length);
        if (validIndex(index) && (!room || customMetadata?.author === author)) parts.push(Number(index));
      }
      cursor = page.truncated ? page.cursor : undefined;
    } while (cursor);
    parts.sort((a, b) => a - b);
  }
  return json(200, {
    parts,
    queued: Boolean(queued && !receipt),
    result: receipt ? resultInfo(receipt.customMetadata) : null,
    head: head ? fitHeadInfo(head.customMetadata, ownsMain(main, id) ? main.customMetadata.epoch : null) : null
  });
}

async function readResult(bucket, scope, transfer, method, author, room) {
  const name = suffix(transfer), receiptKey = receiptsPrefix(scope, transfer.id) + name;
  const replyPrefix = resultsPrefix(scope, transfer.id) + name + "/";
  const receipt = await bucket.head(receiptKey);
  if (room && receipt && receipt.customMetadata.author !== author) return denied();
  if (method === "DELETE") {
    if (!receipt) return done();
    const meta = receipt.customMetadata;
    if (meta.applied !== "1") {
      const written = await bucket.put(receiptKey, crypto.randomUUID(), {
        onlyIf: { etagMatches: receipt.etag },
        customMetadata: { ...meta, count: "0", applied: "1" }
      });
      if (!written && (await bucket.head(receiptKey))?.customMetadata?.applied !== "1") {
        return error(409, "The receipt changed. Check the transfer again.");
      }
    }
    // A small receipt remains for resume and lost acknowledgement recovery.
    // The reply bytes are safe to remove once the browser has saved them.
    await Promise.all([clear(bucket, replyPrefix), cleanUpload(bucket, scope, transfer)]);
    return done();
  }
  const meta = receipt?.customMetadata;
  if (!meta || !(Number(transfer.part) < Number(meta.count))) {
    return error(404, "This encrypted reply part is unavailable.");
  }
  return encryptedPart(bucket, replyPrefix + meta.attempt + "/" + transfer.part);
}

async function writeResult(request, bucket, scope, transfer, room, main) {
  const attempt = request.headers.get("X-Fit-Result-Attempt") || "";
  if (!ATTEMPT.test(attempt)) return error(400, "This reply attempt is invalid.");
  if (room && (request.headers.get("X-Fit-Live-Revision") !== room.revision ||
      request.headers.get("X-Fit-Live-Epoch") !== main.customMetadata.epoch)) return changedRoom();
  const name = suffix(transfer), receiptKey = receiptsPrefix(scope, transfer.id) + name;
  const replyPrefix = resultsPrefix(scope, transfer.id) + name + "/";
  const base = replyPrefix + attempt + "/";
  const before = await bucket.head(receiptKey);
  if (before) {
    if (transfer.part !== "manifest") return done();
    await cleanUpload(bucket, scope, transfer);
    const keep = before.customMetadata.applied === "1" ? undefined : replyPrefix + before.customMetadata.attempt + "/";
    await clear(bucket, replyPrefix, keep);
    return json(200, { ok: true, result: resultInfo(before.customMetadata) });
  }
  const manifest = await bucket.head(inboxPrefix(scope, transfer.id) + name);
  if (!manifest) {
    // A competing acknowledgement can remove the inbox between reads.
    if (await bucket.head(receiptKey)) return done();
    return error(404, "This queued fit is unavailable.");
  }
  const author = manifest.customMetadata.author;
  const revoked = room && !fitLiveRole(room, author);
  if (transfer.part !== "manifest") {
    if (revoked) return denied();
    const key = base + transfer.part;
    const problem = await stage(request, bucket, key);
    if (problem) return problem;
    const saved = (await bucket.head(receiptKey))?.customMetadata;
    if (saved && (saved.attempt !== attempt || saved.applied === "1")) await bucket.delete(key);
    return done();
  }
  const value = await body(request, 2048);
  if (!OUTCOMES.has(value?.outcome) || !Number.isInteger(value.count) || value.count < 0 || value.count > MAX_PARTS ||
      (value.version != null && (typeof value.version !== "string" || !REF.test(value.version))) ||
      (value.outcome === "blocked" && (value.count !== 0 || value.version !== null))) {
    return error(400, "The encrypted reply manifest is invalid.");
  }
  if (revoked && value.outcome !== "blocked") return denied();
  if (value.count && !await chunksReady(bucket, base, value.count)) {
    return error(409, "Some parts of this encrypted reply are still missing.");
  }
  const written = await bucket.put(receiptKey, attempt, {
    onlyIf: CREATE,
    customMetadata: { attempt, outcome: value.outcome, count: String(value.count), version: value.version ?? "",
      ...(author ? { author } : {}) }
  });
  const saved = written || await bucket.head(receiptKey);
  if (!saved) return unavailable();
  // Pin one attempt before removing the incoming data. Repeated finalization
  // keeps that result, including after the browser has acknowledged it.
  const survivor = saved.customMetadata.applied === "1" ? undefined : replyPrefix + saved.customMetadata.attempt + "/";
  await Promise.all([cleanUpload(bucket, scope, transfer), clear(bucket, replyPrefix, survivor)]);
  return json(200, { ok: true, result: resultInfo(saved.customMetadata) });
}

async function writeHead(request, bucket, scope, id, fitId, epoch) {
  const value = await body(request, 2048);
  if (typeof value?.version !== "string" || !REF.test(value.version) || typeof value.backup !== "boolean" ||
      (Object.hasOwn(value, "deleted") && typeof value.deleted !== "boolean") ||
      (Object.hasOwn(value, "live") && typeof value.live !== "boolean")) {
    return error(400, "This fit revision is invalid.");
  }
  const key = fitSyncHeadKey(scope, id, fitId);
  const previous = await bucket.head(key);
  const deleted = value.deleted === true;
  const sameVersion = previous?.customMetadata?.version === value.version && (previous.customMetadata.deleted === "1") === deleted;
  // Backup verification is monotonic for an unchanged revision.
  const backup = value.backup || (sameVersion && previous.customMetadata.backup === "1") ? "1" : "0";
  const live = value.live === true ? { live: "1", epoch } : {};
  if (sameVersion && previous.customMetadata.backup === backup && previous.customMetadata.live === live.live &&
      previous.customMetadata.epoch === live.epoch) return done();
  const written = await bucket.put(key, JSON.stringify([value.version, backup, deleted, live.epoch]), {
    onlyIf: previous ? { etagMatches: previous.etag } : CREATE,
    customMetadata: { version: value.version, backup, ...(deleted ? { deleted: "1" } : {}), ...live }
  });
  return written ? done() : error(409, "The fit revision changed. Check the current fit and try again.");
}

async function listHeads(bucket, scope, id, url, author, epoch) {
  const cursor = pageCursor(url);
  if (invalidCursor(cursor)) return error(400, "This sync page is unavailable.");
  const prefix = headsPrefix(scope, id);
  const [page, rooms] = await Promise.all([
    bucket.list({ prefix, cursor, limit: LIST, include: ["customMetadata"] }), readLiveRooms(bucket, scope)
  ]);
  const items = page.objects.flatMap(({ key, customMetadata }) => {
    const fitId = key.slice(prefix.length), room = rooms.get(fitId);
    return room && !fitLiveRole(room, author) ? [] : [{ fitId, ...fitHeadInfo(customMetadata, epoch) }];
  });
  return json(200, { items, ...(page.truncated ? { cursor: page.cursor } : {}) });
}

async function encryptedPart(bucket, key, extra) {
  const chunk = await bucket.get(key);
  return chunk?.body ? new Response(chunk.body, { headers: { ...headers, "Content-Type": "application/octet-stream", ...extra } }) :
    error(404, "This encrypted fit part is unavailable.");
}

async function receive(bucket, scope, transfer, method, room, main) {
  const name = suffix(transfer), chunkBase = chunksPrefix(scope, transfer.id) + name + "/";
  const manifestKey = inboxPrefix(scope, transfer.id) + name;
  if (method === "DELETE") {
    // This also clears surplus or partially uploaded pieces of this transfer.
    await cleanUpload(bucket, scope, transfer);
    return done();
  }
  const manifest = await bucket.head(manifestKey);
  if (!manifest || !(Number(transfer.part) < Number(manifest.customMetadata?.count))) {
    return error(404, "This encrypted fit part is unavailable.");
  }
  return encryptedPart(bucket, chunkBase + transfer.part, room && {
    "X-Fit-Live-Revision": room.revision,
    "X-Fit-Live-Epoch": main.customMetadata.epoch
  });
}

async function clear(bucket, prefix, keep) {
  let cursor;
  do {
    const page = await bucket.list({ prefix, cursor, limit: LIST });
    const keys = page.objects.map(object => object.key).filter(key => !keep || !key.startsWith(keep));
    if (keys.length) await bucket.delete(keys);
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
}

async function unpair(bucket, scope, id, device) {
  if (activeKey(device)) {
    await bucket.put(deviceKey(scope, id), crypto.randomUUID(), {
      onlyIf: { etagMatches: device.etag }, customMetadata: { revoked: "1" }
    });
  }
  await setMain(bucket, scope, id, false);
  for (const prefix of [inboxPrefix, chunksPrefix, receiptsPrefix, resultsPrefix, headsPrefix]) {
    await clear(bucket, prefix(scope, id));
  }
  await bucket.delete(presenceKey(scope, id));
  return done();
}

export async function fitStudioSync(request, env, subpath, signedIn) {
  const [action, ...parts] = subpath.split("/"), method = request.method, url = new URL(request.url);
  let browser = false, transfer, target;
  if (action === "devices" && !parts.length) {
    if (method !== "GET" && method !== "POST" && method !== "DELETE") return restricted("GET, POST, DELETE");
    browser = method !== "DELETE";
  } else if (action === "inbox" && !parts.length) {
    if (method !== "GET") return restricted("GET");
  } else if (action === "main" && !parts.length) {
    if (method !== "PUT" && method !== "DELETE") return restricted("PUT, DELETE");
  } else if (action === "heads" && parts.length === 1 && TOKEN.test(parts[0])) {
    if (method !== "GET") return restricted("GET");
    browser = true;
    target = parts[0];
  } else if (action === "head" && parts.length === 2 && TOKEN.test(parts[0]) && REF.test(parts[1])) {
    if (method !== "PUT") return restricted("PUT");
    target = parts[0];
  } else if (action === "transfer" && (transfer = readTransfer(parts))) {
    if (transfer.part === "status") {
      if (method !== "GET" && method !== "DELETE") return restricted("GET, DELETE");
      browser = true;
    } else {
      const native = transfer.part === "manifest" ? "DELETE" : "GET";
      if (method !== "PUT" && method !== native) return restricted(`PUT, ${native}`);
      browser = method === "PUT";
    }
  } else if (action === "result" && (transfer = readTransfer(parts)) && transfer.part !== "status") {
    const read = transfer.part === "manifest" ? "DELETE" : "GET";
    if (method !== "PUT" && method !== read) return restricted(`PUT, ${read}`);
    browser = method === read;
  } else {
    return error(404, "This sync route isn’t available.");
  }

  try {
    let secret = "", author = null;
    if (browser) {
      if (method !== "GET" && request.headers.get("Origin") !== url.origin) return error(403, "Open Fit Studio to sync web fits.");
      author = await signedIn(request, env);
      if (!author) return error(401, "Sign in to sync web fits.");
    } else {
      const auth = /^Bearer ([0-9a-f]{64})$/.exec(request.headers.get("Authorization") || "");
      if (!auth) return error(401, "Pair this Windows device to sync web fits.");
      secret = auth[1];
    }
    const clinic = env.FITTING_USERS, bucket = env.FILES_R2;
    if (!clinic || !bucket) return unavailable();
    const scope = await fitSyncScope(clinic);
    target ||= transfer?.id;
    if (browser) {
      if (action === "devices") return method === "GET" ? await listDevices(bucket, scope) : await pair(request, bucket, scope);
      const room = transfer ? await readLiveRoom(bucket, scope, transfer.fitId) : null;
      if (room && !fitLiveRole(room, author)) return denied();
      if (action === "transfer" && method === "PUT") return await upload(request, bucket, scope, transfer, author, room);
      if (!activeKey(await bucket.head(deviceKey(scope, target)))) return unpaired();
      if (action === "result") return await readResult(bucket, scope, transfer, method, author, room);
      const main = await bucket.head(mainKey(scope)), selected = ownsMain(main, target);
      if (action === "transfer" && method === "GET") return await status(bucket, scope, transfer, author, room, main);
      if (action === "heads") return selected ? await listHeads(bucket, scope, target, url, author, main.customMetadata.epoch) : unpaired();
      if (selected) return error(409, "This fit is queued for the main PC.");
      // Only discard a transfer once the old destination has been replaced.
      // If it was already saved, its receipt and encrypted reply are retained.
      return await discardUpload(bucket, scope, transfer, author, room);
    }
    const id = await sum(utf8.encode(secret));
    if (target && target !== id) return unpaired();
    const device = await bucket.head(deviceKey(scope, id));
    if (action === "devices" && device) return await unpair(bucket, scope, id, device);
    if (!activeKey(device)) return unpaired();
    if (action === "main") return await setMain(bucket, scope, id, method === "PUT");
    const room = transfer ? await readLiveRoom(bucket, scope, transfer.fitId) : null;
    if (action === "transfer" && !room) return await receive(bucket, scope, transfer, method);
    const main = await bucket.head(mainKey(scope));
    if (action === "inbox") return await inbox(bucket, scope, id, url, main);
    if (!ownsMain(main, id)) return error(409, "This PC is no longer the main Windows destination.");
    if (room && url.searchParams.get("live") !== "1") return error(409, "Update the main PC to sync this shared fit.");
    if (action === "transfer") return await receive(bucket, scope, transfer, method, room, main);
    if (action === "head") return await writeHead(request, bucket, scope, id, parts[1], main.customMetadata.epoch);
    return await writeResult(request, bucket, scope, transfer, room, main);
  } catch (cause) {
    if (cause?.status === 413) return error(413, "This sync request is too large.");
    if (cause?.status === 400) return error(400, "This sync request is invalid.");
    return unavailable();
  }
}
