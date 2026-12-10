// The desktop encrypts both fit records and photos before upload. This relay
// stores ciphertext, immutable revision manifests and one current head per fit.
import { body, hex, json, readCapped, sha256 } from "./_pigeon.js";

const ROOT = "fit-studio/studio-sync-v1/";
const FIT_ID = /^[A-Za-z0-9_-]{1,128}$/;
const REVISION = /^[0-9a-f]{32}$/;
const DIGEST = /^[0-9a-f]{64}$/;
const PART = /^(0|[1-9]\d?)$/;
const MAX_PARTS = 64;
const MAX_BYTES = 4 * 1024 * 1024 + 28;
const CREATE_ONLY = { etagDoesNotMatch: "*" };
const PRIVATE = {
  "Cache-Control": "no-store",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow"
};

const answer = (value) => json(value, 200, PRIVATE);
const error = (status, message, extra) => json({ error: message }, status, { ...PRIVATE, ...extra });
const missing = () => error(404, "This Studio Sync item was not found.");
const conflict = () => error(409, "The fit changed. Get the latest revision and try again.");

function routeOf(path) {
  const [section, id, action, revision, part, ...rest] = path.split("/");
  if (section === "library" && id === undefined) return { kind: "library" };
  if (section !== "fits") return null;
  if (id === undefined) return { kind: "list", readOnly: true };
  if (!FIT_ID.test(id)) return null;
  if (action === "head" && revision === undefined) return { kind: "head", id };
  if (action !== "revisions" || !revision || !REVISION.test(revision) || rest.length) return null;
  if (part === undefined) return { kind: "revision", id, revision, readOnly: true };
  return PART.test(part) && Number(part) < MAX_PARTS ? { kind: "part", id, revision, part: Number(part) } : null;
}

const headKey = (scope, id) => `${scope}heads/${id}`;
const revisionKey = (scope, id, revision) => `${scope}fits/${id}/revisions/${revision}/`;
const manifestOf = (bucket, base) => readJson(bucket, base + "manifest");

async function readJson(bucket, key) {
  const object = await bucket.get(key);
  return object ? { value: await object.json(), etag: object.etag } : null;
}

async function library(request, bucket, key) {
  if (request.method === "PUT") {
    const value = await body(request, 1024);
    if (!value || Array.isArray(value) || typeof value !== "object" || Object.keys(value).length) {
      return error(400, "This Studio Sync library request is invalid.");
    }
    const createdAt = Date.now();
    if (await bucket.put(key, JSON.stringify({ createdAt }), { onlyIf: CREATE_ONLY })) return answer({ createdAt });
  }
  const existing = await readJson(bucket, key);
  return existing ? answer(existing.value) : missing();
}

async function listHeads(request, bucket, scope) {
  const cursor = new URL(request.url).searchParams.get("cursor") || undefined;
  if (cursor && (cursor.length > 8192 || /[\x00-\x1f\x7f]/.test(cursor))) return error(400, "This Studio Sync page is invalid.");
  const prefix = scope + "heads/";
  const page = await bucket.list({ prefix, cursor, limit: 100, include: ["customMetadata"] });
  const items = page.objects.map(({ key, customMetadata }) => ({
    id: key.slice(prefix.length),
    revision: customMetadata.revision,
    at: Number(customMetadata.at)
  }));
  return answer({ items, cursor: page.truncated ? page.cursor : null });
}

function validCommit(value) {
  return typeof value?.revision === "string" && REVISION.test(value.revision) &&
    (value.parent === null || (typeof value.parent === "string" && REVISION.test(value.parent) && value.parent !== value.revision)) &&
    Array.isArray(value.parts) && value.parts.length > 0 && value.parts.length <= MAX_PARTS &&
    value.parts.every(part => typeof part === "string" && DIGEST.test(part));
}

function sameCommit(a, b) {
  return a?.revision === b.revision && a.parent === b.parent &&
    a.parts.length === b.parts.length && a.parts.every((part, index) => part === b.parts[index]);
}

async function partsReady(bucket, prefix, parts) {
  const waiting = new Map(parts.map((digest, index) => [prefix + index, digest]));
  let cursor;
  do {
    const page = await bucket.list({ prefix, cursor, limit: MAX_PARTS, include: ["customMetadata"] });
    for (const object of page.objects) {
      const digest = waiting.get(object.key);
      if (!digest) continue;
      if (digest !== object.customMetadata?.sha256) return false;
      waiting.delete(object.key);
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor && waiting.size);
  return !waiting.size;
}

async function commit(request, bucket, scope, id) {
  const value = await body(request, 8192);
  if (!validCommit(value)) return error(400, "This Studio Sync revision is invalid.");
  const { revision, parent, parts } = value;
  const key = headKey(scope, id);
  const current = await readJson(bucket, key);
  if (current?.value.revision === revision) return sameCommit(current.value, value) ? answer(current.value) : conflict();
  if ((current?.value.revision ?? null) !== parent) return conflict();

  const base = revisionKey(scope, id, revision);
  let stored = await manifestOf(bucket, base);
  if (!stored) {
    if (!await partsReady(bucket, base + "parts/", parts)) {
      return error(409, "The encrypted fit parts are incomplete or do not match.");
    }
    const manifest = { revision, parent, parts, at: Date.now() };
    const created = await bucket.put(base + "manifest", JSON.stringify(manifest), { onlyIf: CREATE_ONLY });
    stored = created ? { value: manifest } : await manifestOf(bucket, base);
  }
  if (!sameCommit(stored?.value, value)) return conflict();
  const manifest = stored.value;
  // The ETag changes because the head body contains the revision, not just its metadata.
  const written = await bucket.put(key, JSON.stringify(manifest), {
    onlyIf: current ? { etagMatches: current.etag } : CREATE_ONLY,
    customMetadata: { revision, at: String(manifest.at) }
  });
  if (written) return answer(manifest);
  const winner = await readJson(bucket, key);
  return sameCommit(winner?.value, value) ? answer(winner.value) : conflict();
}

async function versionPart(request, bucket, base, index) {
  const key = base + "parts/" + index;
  const manifest = await manifestOf(bucket, base);
  const expected = manifest?.value.parts[index];
  if (request.method === "GET") {
    if (!expected) return missing();
    const object = await bucket.get(key);
    return object?.body && object.customMetadata?.sha256 === expected
      ? new Response(object.body, { headers: { ...PRIVATE, "Content-Type": "application/octet-stream" } })
      : missing();
  }
  const bytes = await readCapped(request, MAX_BYTES);
  if (bytes.byteLength < 28) return error(400, "This encrypted fit part is too short.");
  const digest = hex(await sha256(bytes));
  if (manifest && digest !== expected) return conflict();
  const written = await bucket.put(key, bytes, { onlyIf: CREATE_ONLY, customMetadata: { sha256: digest } });
  if (!written && (await bucket.head(key))?.customMetadata?.sha256 !== digest) return conflict();
  return answer({ ok: true });
}

export async function fitStudioLibrarySync(request, env, path, sessionOf) {
  const access = request.headers.get("X-Fit-Studio-Key");
  if (!access || !DIGEST.test(access) || !await sessionOf(request, env)) {
    return error(401, "Sign in and connect to a Studio Sync library.");
  }
  const route = routeOf(path);
  if (!route) return missing();
  const { method } = request;
  if (method !== "GET" && (method !== "PUT" || route.readOnly)) {
    return error(405, "This Studio Sync action is unavailable.", { Allow: route.readOnly ? "GET" : "GET, PUT" });
  }
  try {
    const bucket = env.FILES_R2;
    if (!bucket) return error(503, "Studio Sync is unavailable. Try again shortly.");
    const scope = ROOT + hex(await sha256(access)) + "/";
    const libraryKey = scope + "library";
    if (route.kind === "library") return await library(request, bucket, libraryKey);
    if (!await bucket.head(libraryKey)) return missing();

    if (route.kind === "list") return await listHeads(request, bucket, scope);
    if (route.kind === "head" && method === "PUT") return await commit(request, bucket, scope, route.id);
    if (route.kind === "part") return await versionPart(request, bucket, revisionKey(scope, route.id, route.revision), route.part);
    const stored = route.kind === "head" ? await readJson(bucket, headKey(scope, route.id))
      : await manifestOf(bucket, revisionKey(scope, route.id, route.revision));
    return stored ? answer(stored.value) : missing();
  } catch (cause) {
    if (cause?.status === 413) return error(413, "This Studio Sync request is too large.");
    if (cause?.status === 400) return error(400, "This Studio Sync request is invalid.");
    return error(503, "Studio Sync is unavailable. Try again shortly.");
  }
}
