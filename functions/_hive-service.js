import { adminOf } from "./api/pigeon/[[path]].js";

// Hive Local's routines and ride watch run only for the current administrator,
// and only while that account has a passkey.
export const hasHivePasskey = admin => Number(admin?.passkeys) > 0;

export async function currentHiveAdmin(env) {
  const admin = await adminOf(env);
  return hasHivePasskey(admin) ? admin : null;
}

export async function hiveOwner(env, owner) {
  const admin = await currentHiveAdmin(env);
  return admin && String(admin.id) === owner ? admin : null;
}
