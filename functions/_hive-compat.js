// Existing account data, rate limits and older Today clients survive the rename.
export function canonicalHiveAccountPath(path) {
  const previous = "today/atlas-ride";
  return path === previous || path.startsWith(previous + "/")
    ? "today/hive-ride" + path.slice(previous.length) : path;
}

export const HIVE_RIDE_WATCH_TABLE = "atlas_ride_watch";
export const HIVE_RIDE_RECEIPTS_TABLE = "atlas_ride_receipts";
export const HIVE_RIDE_DUE_INDEX = "atlas_ride_due";

export function hiveRideLimitKey(owner, scope) {
  return (scope === "forecast" ? "atlas-ride-forecast:" : "atlas-ride:") + owner;
}

export function hiveRideNotificationTag(rideId) {
  return "atlas-ride-" + rideId;
}
