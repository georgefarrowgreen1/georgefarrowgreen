import { adminOf } from "./api/pigeon/[[path]].js";
import { hiveVerifierKey } from "./_hive-compat.js";

// Hive calls these internal account APIs through the APPS service binding.
// The binding keeps traffic inside Cloudflare; the shared bearer credential is
// the authentication boundary. Browser cookies never grant access here.
export function hiveServiceStatus(request, env) {
  if (request.method !== "POST") return 405;
  if (new URL(request.url).hostname !== "account.inflite.ai") return 404;
  const key = hiveVerifierKey(env);
  if (typeof key !== "string" || key.length < 32) return 503;
  const supplied = request.headers.get("Authorization") || "", expected = "Bearer " + key;
  if (supplied.length !== expected.length) return 403;
  let mismatch = 0;
  for (let i = 0; i < expected.length; i++) mismatch |= supplied.charCodeAt(i) ^ expected.charCodeAt(i);
  return mismatch ? 403 : 0;
}

export const hasHivePasskey = admin => Number(admin?.passkeys) > 0;

export async function currentHiveAdmin(env) {
  const admin = await adminOf(env);
  return hasHivePasskey(admin) ? admin : null;
}

export async function hiveOwner(env, owner) {
  const admin = await currentHiveAdmin(env);
  return admin && String(admin.id) === owner ? admin : null;
}
