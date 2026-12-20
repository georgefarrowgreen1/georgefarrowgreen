-- Migration 0002: what the code made at runtime that production's bio-db didn't have yet on 2026-12-20
-- (.tools/db/prod-schema-2026-12-20.sql): tables for features no one had used there. Each statement is the code's own,
-- as it was made when first wanted, so a database made by migrations has exactly what one made by the old code had.
-- 9 tables, 6 indexes and 2 triggers, all new: nothing here changes a table production has.

-- Astra's standalone companion display (functions/_astra-companion.js standaloneCompanion; Fitness's own is
-- fs_astra_display, in 0001)
CREATE TABLE IF NOT EXISTS fx_astra_display (
      owner TEXT PRIMARY KEY REFERENCES fx_astra_riders(id) ON DELETE CASCADE,
      id TEXT NOT NULL, updated INTEGER NOT NULL, payload TEXT NOT NULL,
      seq INTEGER DEFAULT 0, command TEXT, sent INTEGER);
CREATE INDEX IF NOT EXISTS fx_astra_display_age ON fx_astra_display(updated);

-- Astra route handoffs, for an InFlite account and for a standalone Astra account (functions/_astra-handoff.js)
CREATE TABLE IF NOT EXISTS fs_astra_handoff (
      owner TEXT PRIMARY KEY NOT NULL REFERENCES pg_users(id) ON DELETE CASCADE,
      id TEXT NOT NULL, course TEXT NOT NULL, dir INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS fs_astra_handoff_expiry ON fs_astra_handoff(expires);
CREATE TABLE IF NOT EXISTS fx_astra_handoff (
      owner TEXT PRIMARY KEY NOT NULL REFERENCES fx_astra_riders(id) ON DELETE CASCADE,
      id TEXT NOT NULL, course TEXT NOT NULL, dir INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS fx_astra_handoff_expiry ON fx_astra_handoff(expires);

-- A standalone Astra account's garage (functions/_astra-only-setup.js)
CREATE TABLE IF NOT EXISTS fx_astra_only_setup (
    user_id TEXT PRIMARY KEY NOT NULL REFERENCES fx_astra_riders(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL CHECK(revision > 0),
    setup TEXT
  );

-- Standalone Astra passkeys, cleared by the database when the password is reset or the licence revoked
-- (functions/_astra-passkeys.js)
CREATE TABLE IF NOT EXISTS fx_astra_passkeys (
      id TEXT PRIMARY KEY NOT NULL, rider TEXT NOT NULL REFERENCES fx_astra_riders(id) ON DELETE CASCADE,
      credential TEXT UNIQUE NOT NULL, public_key TEXT NOT NULL, alg INTEGER NOT NULL,
      sign_count INTEGER NOT NULL, created_at INTEGER NOT NULL, used_at INTEGER
    );
CREATE INDEX IF NOT EXISTS fx_astra_passkey_owner ON fx_astra_passkeys(rider);
CREATE TRIGGER IF NOT EXISTS fx_astra_reset_keys AFTER UPDATE OF password,salt ON fx_astra_riders
      BEGIN DELETE FROM fx_astra_passkeys WHERE rider=NEW.id; END;
CREATE TRIGGER IF NOT EXISTS fx_astra_revoke_keys AFTER UPDATE OF revoked_at ON fx_astra_licences
      WHEN NEW.revoked_at IS NOT NULL
      BEGIN DELETE FROM fx_astra_passkeys WHERE rider=(SELECT id FROM fx_astra_riders WHERE licence=NEW.id); END;

-- Standalone Astra sign-in by QR code (functions/_astra-qr.js)
CREATE TABLE IF NOT EXISTS fx_astra_qr (
      link TEXT PRIMARY KEY NOT NULL, proof TEXT NOT NULL, digits TEXT NOT NULL,
      device TEXT NOT NULL, expires_at INTEGER NOT NULL,
      reviewer TEXT REFERENCES fx_astra_sessions(digest) ON DELETE CASCADE,
      approved INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS fx_astra_qr_expiry ON fx_astra_qr(expires_at);
CREATE INDEX IF NOT EXISTS fx_astra_qr_reviewer ON fx_astra_qr(reviewer);

-- A backed-up Astra road, for an InFlite account and for a standalone Astra account (functions/_astra-road.js)
CREATE TABLE IF NOT EXISTS fx_astra_road (
    user_id TEXT PRIMARY KEY NOT NULL REFERENCES pg_users(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL CHECK(revision>0), road BLOB
  );
CREATE TABLE IF NOT EXISTS fx_astra_only_road (
    user_id TEXT PRIMARY KEY NOT NULL REFERENCES fx_astra_riders(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL CHECK(revision>0), road BLOB
  );

-- Fitness's race bikes, predictions and results (functions/_fitness-races.js raceRecords)
CREATE TABLE IF NOT EXISTS fx_races (user_id TEXT NOT NULL, rid TEXT NOT NULL, rev INTEGER NOT NULL, data TEXT, PRIMARY KEY(user_id,rid));
