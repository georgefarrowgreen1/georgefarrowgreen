-- Migration 0003: Astra's lock-screen ride alerts (climbs and junctions ahead). Only adds.

-- The phones that asked for them, one row a phone, with the sign-in it was turned on with (functions/_fitpush.js
-- setRideAlerts; the session column follows Chat's hand-back: functions/_sessions.js SESSION_COLUMNS)
CREATE TABLE IF NOT EXISTS fx_ride_push (endpoint TEXT PRIMARY KEY, user_id TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL,
    session TEXT, added INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS fx_ride_push_user ON fx_ride_push (user_id);

-- Whether the rider's phone is away (its screen off) and when its last alert went, for the pace limit
-- (functions/_astra-companion.js alertDue)
CREATE TABLE IF NOT EXISTS fs_astra_alerts (owner TEXT PRIMARY KEY, away INTEGER NOT NULL DEFAULT 0,
    last_id TEXT, last_at INTEGER, hour_at INTEGER, hour_n INTEGER NOT NULL DEFAULT 0);
