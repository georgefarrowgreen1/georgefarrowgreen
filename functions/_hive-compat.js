// Existing account data, rate limits and older Today clients survive the rename.
export const HIVE_ACCOUNT_SERVICE_PATHS = new Set([
  "/api/hive-admin", "/api/hive-context", "/api/hive-incidents",
  "/api/atlas-admin", "/api/atlas-context", "/api/atlas-incidents",
]);

export function hiveVerifierKey(env) {
  return env.HIVE_VERIFY_KEY ?? env.ATLAS_VERIFY_KEY;
}

export function canonicalHiveAccountPath(path) {
  const previous = "today/atlas-ride";
  return path === previous || path.startsWith(previous + "/")
    ? "today/hive-ride" + path.slice(previous.length) : path;
}

export const LEGACY_HIVE_INCIDENTS_PATH = "/atlas/api/internal/incidents";
export const HIVE_RIDE_WATCH_TABLE = "atlas_ride_watch";
export const HIVE_RIDE_RECEIPTS_TABLE = "atlas_ride_receipts";
export const HIVE_RIDE_DUE_INDEX = "atlas_ride_due";

export function hiveRideLimitKey(owner, scope) {
  return (scope === "forecast" ? "atlas-ride-forecast:" : "atlas-ride:") + owner;
}

export function hiveRideNotificationTag(rideId) {
  return "atlas-ride-" + rideId;
}
