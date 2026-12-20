-- bio-db (de4ad515-52c6-4cb3-9f8f-008384ef813a), production's schema as it was on 2026-12-20, for reference.
-- Read only: SELECT type, name, tbl_name, sql FROM sqlite_master, through the Cloudflare API's D1 query endpoint.
-- One line or statement per sqlite_master row: tables, then indexes (then triggers and views: there were none), each
-- by name. Rows with no SQL (automatic indexes, and the database's own tables) are the comment lines.
-- Everything after the blank line below is the dump itself: 54,287 bytes, SHA-256
-- 6392a11d8103f8187a5668e264eefde222163df8fbf5c491e73ebe142f8e6916 (computed where it was read, and matched here).
-- migrations/0001_baseline.sql reproduces it exactly: .tools/tests/unit/migrations.test.mjs.

-- internal table _cf_KV
CREATE TABLE atlas_ride_receipts(user_id TEXT NOT NULL REFERENCES pg_users(id) ON DELETE CASCADE, operation TEXT NOT NULL, signature TEXT NOT NULL, receipt TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(user_id,operation));
CREATE TABLE atlas_ride_watch(user_id TEXT PRIMARY KEY REFERENCES pg_users(id) ON DELETE CASCADE, data TEXT NOT NULL, write_token TEXT NOT NULL);
CREATE TABLE desk_codes (code TEXT PRIMARY KEY, state TEXT NOT NULL, at INTEGER NOT NULL, until INTEGER);
CREATE TABLE desk_told (code TEXT NOT NULL, user_id TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (code, user_id));
CREATE TABLE fs_astra_bases (club TEXT NOT NULL REFERENCES fs_clubs(id) ON DELETE CASCADE PRIMARY KEY, cafe INTEGER NOT NULL);
CREATE TABLE fs_astra_captains (series TEXT, team INTEGER, rider TEXT, PRIMARY KEY(series,team), UNIQUE(series,team,rider), FOREIGN KEY(series,rider) REFERENCES fs_astra_entries(event,rider) ON DELETE CASCADE);
CREATE TABLE fs_astra_decisions (event TEXT, rider TEXT, reason TEXT NOT NULL, stamp INTEGER NOT NULL, PRIMARY KEY(event,rider), FOREIGN KEY(event,rider) REFERENCES fs_astra_entries(event,rider) ON DELETE CASCADE);
CREATE TABLE fs_astra_display (owner TEXT PRIMARY KEY REFERENCES pg_users(id) ON DELETE CASCADE,id TEXT NOT NULL,updated INTEGER NOT NULL,payload TEXT NOT NULL,seq INTEGER DEFAULT 0,command TEXT,sent INTEGER);
CREATE TABLE fs_astra_entries (event TEXT NOT NULL REFERENCES fs_astra_events(id) ON DELETE CASCADE, rider TEXT NOT NULL REFERENCES fs_people(user_id) ON DELETE CASCADE, team INTEGER NOT NULL, joined INTEGER NOT NULL, metres INTEGER DEFAULT 0, finish INTEGER, PRIMARY KEY(event,rider));
CREATE TABLE fs_astra_events (id TEXT PRIMARY KEY, host TEXT NOT NULL REFERENCES fs_people(user_id) ON DELETE CASCADE, club TEXT REFERENCES fs_clubs(id) ON DELETE CASCADE, scope TEXT NOT NULL, title TEXT NOT NULL, course TEXT NOT NULL, kind TEXT NOT NULL, start INTEGER NOT NULL);
CREATE TABLE fs_astra_here (rider TEXT PRIMARY KEY REFERENCES fs_world(rider) ON DELETE CASCADE, event TEXT NOT NULL);
CREATE TABLE fs_astra_mic (rider TEXT PRIMARY KEY REFERENCES fs_world(rider) ON DELETE CASCADE, until_ms INTEGER NOT NULL);
CREATE TABLE fs_astra_orders (event TEXT REFERENCES fs_astra_events(id) ON DELETE CASCADE, series TEXT, team INTEGER, rider TEXT, action TEXT NOT NULL, PRIMARY KEY(event,team), FOREIGN KEY(series,team,rider) REFERENCES fs_astra_captains(series,team,rider) ON DELETE CASCADE);
CREATE TABLE fs_astra_rounds (event TEXT PRIMARY KEY REFERENCES fs_astra_events(id) ON DELETE CASCADE, series TEXT NOT NULL, round INTEGER NOT NULL, UNIQUE(series,round));
CREATE TABLE fs_astra_signals (src TEXT NOT NULL REFERENCES fs_astra_mic(rider) ON DELETE CASCADE, dst TEXT NOT NULL REFERENCES fs_astra_mic(rider) ON DELETE CASCADE, made INTEGER NOT NULL, packet TEXT NOT NULL, PRIMARY KEY(src,dst));
CREATE TABLE fs_astra_times (rider TEXT NOT NULL REFERENCES fs_people(user_id) ON DELETE CASCADE, course TEXT NOT NULL, seconds REAL NOT NULL, trace TEXT NOT NULL, scope TEXT NOT NULL, made INTEGER NOT NULL, PRIMARY KEY(rider,course));
CREATE TABLE fs_astra_timing (event TEXT, rider TEXT, stamp INTEGER NOT NULL, sensor INTEGER, PRIMARY KEY(event,rider), FOREIGN KEY(event,rider) REFERENCES fs_astra_entries(event,rider) ON DELETE CASCADE);
CREATE TABLE fs_astra_wave (rider TEXT PRIMARY KEY REFERENCES fs_world(rider) ON DELETE CASCADE,gesture TEXT NOT NULL,sent INTEGER NOT NULL);
CREATE TABLE fs_clubs (id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES fs_people(user_id) ON DELETE CASCADE, name TEXT NOT NULL COLLATE NOCASE UNIQUE, place TEXT NOT NULL, sport TEXT NOT NULL, about TEXT NOT NULL, goal INTEGER NOT NULL, made INTEGER NOT NULL);
CREATE TABLE fs_follows (src TEXT NOT NULL REFERENCES fs_people(user_id) ON DELETE CASCADE, dst TEXT NOT NULL REFERENCES fs_people(user_id) ON DELETE CASCADE, approved INTEGER NOT NULL DEFAULT 0, made INTEGER NOT NULL, PRIMARY KEY(src,dst), CHECK(src<>dst));
CREATE TABLE fs_marks (member TEXT NOT NULL REFERENCES fs_people(user_id) ON DELETE CASCADE, kind TEXT NOT NULL, post TEXT REFERENCES fs_posts(id) ON DELETE CASCADE, outing TEXT REFERENCES fs_outings(id) ON DELETE CASCADE, made INTEGER NOT NULL, CHECK((post IS NULL)<>(outing IS NULL)), UNIQUE(member,kind,post), UNIQUE(member,kind,outing));
CREATE TABLE fs_members (club TEXT NOT NULL REFERENCES fs_clubs(id) ON DELETE CASCADE, member TEXT NOT NULL REFERENCES fs_people(user_id) ON DELETE CASCADE, month TEXT, joined INTEGER NOT NULL, PRIMARY KEY(club,member));
CREATE TABLE fs_messages (id TEXT PRIMARY KEY, author TEXT NOT NULL REFERENCES fs_people(user_id) ON DELETE CASCADE, post TEXT REFERENCES fs_posts(id) ON DELETE CASCADE, outing TEXT REFERENCES fs_outings(id) ON DELETE CASCADE, body TEXT NOT NULL, made INTEGER NOT NULL, CHECK((post IS NULL)<>(outing IS NULL)));
CREATE TABLE fs_mutes (src TEXT NOT NULL REFERENCES fs_people(user_id) ON DELETE CASCADE, dst TEXT NOT NULL REFERENCES fs_people(user_id) ON DELETE CASCADE, PRIMARY KEY(src,dst));
CREATE TABLE fs_outings (id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES fs_people(user_id) ON DELETE CASCADE, club TEXT NOT NULL REFERENCES fs_clubs(id) ON DELETE CASCADE, title TEXT NOT NULL, place TEXT NOT NULL, description TEXT NOT NULL, sport TEXT NOT NULL, start INTEGER NOT NULL, end INTEGER NOT NULL, distance INTEGER NOT NULL, pace TEXT NOT NULL, ascent INTEGER, shape TEXT, made INTEGER NOT NULL);
CREATE TABLE fs_people (user_id TEXT PRIMARY KEY REFERENCES pg_users(id) ON DELETE CASCADE, id TEXT UNIQUE NOT NULL, created INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0, notices INTEGER NOT NULL DEFAULT 1);
CREATE TABLE fs_photos (post TEXT REFERENCES fs_posts(id) ON DELETE CASCADE PRIMARY KEY, data BLOB NOT NULL);
CREATE TABLE fs_posts (id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES fs_people(user_id) ON DELETE CASCADE, activity TEXT NOT NULL, title TEXT NOT NULL, caption TEXT NOT NULL, scope TEXT NOT NULL, club TEXT REFERENCES fs_clubs(id) ON DELETE SET NULL, plot INTEGER NOT NULL, made INTEGER NOT NULL, version INTEGER NOT NULL, UNIQUE(owner,activity), FOREIGN KEY(owner,activity) REFERENCES fx_acts(user_id,id) ON DELETE CASCADE);
CREATE TABLE fs_reports (member TEXT NOT NULL REFERENCES fs_people(user_id) ON DELETE CASCADE, post TEXT REFERENCES fs_posts(id) ON DELETE CASCADE NOT NULL, made INTEGER NOT NULL, reason TEXT NOT NULL, PRIMARY KEY(member,post));
CREATE TABLE fs_rsvp (outing TEXT REFERENCES fs_outings(id) ON DELETE CASCADE NOT NULL, member TEXT NOT NULL REFERENCES fs_people(user_id) ON DELETE CASCADE, cal TEXT, made INTEGER NOT NULL, PRIMARY KEY(outing,member));
CREATE TABLE fs_tracks (outing TEXT REFERENCES fs_outings(id) ON DELETE CASCADE PRIMARY KEY, coords TEXT NOT NULL);
CREATE TABLE fs_world (rider TEXT NOT NULL REFERENCES fs_people(user_id) ON DELETE CASCADE PRIMARY KEY, session TEXT NOT NULL, updated INTEGER NOT NULL, edge INTEGER NOT NULL, metres REAL NOT NULL, direction INTEGER NOT NULL, speed REAL NOT NULL, fork INTEGER NOT NULL);
CREATE TABLE fs_world_view (rider TEXT PRIMARY KEY REFERENCES fs_world(rider) ON DELETE CASCADE, course TEXT NOT NULL, kit TEXT, lane REAL, metres INTEGER, seconds INTEGER, scene TEXT);
CREATE TABLE fx_acts (user_id TEXT NOT NULL, id TEXT NOT NULL, start INTEGER NOT NULL, sport TEXT NOT NULL, indoor INTEGER NOT NULL DEFAULT 0,
      name TEXT, device TEXT, file TEXT, type TEXT NOT NULL, size INTEGER NOT NULL, sum TEXT, added INTEGER NOT NULL, gz INTEGER NOT NULL DEFAULT 0, changed INTEGER, review TEXT, review_ver INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, id));
CREATE TABLE fx_astra_clients (
      access_digest TEXT PRIMARY KEY NOT NULL REFERENCES fx_astra_sessions(digest) ON DELETE CASCADE,
      id TEXT NOT NULL, client TEXT NOT NULL, label TEXT NOT NULL, seen_at INTEGER NOT NULL,
      allow_trust INTEGER NOT NULL, refresh_hash TEXT UNIQUE, trusted_until INTEGER
    );
CREATE TABLE fx_astra_licences (
      id TEXT PRIMARY KEY NOT NULL, digest TEXT UNIQUE, issued_at INTEGER NOT NULL,
      claimed_at INTEGER, revoked_at INTEGER
    );
CREATE TABLE fx_astra_recovery (
      rider TEXT PRIMARY KEY NOT NULL REFERENCES fx_astra_riders(id) ON DELETE CASCADE,
      digest TEXT NOT NULL UNIQUE
    );
CREATE TABLE fx_astra_riders (
      id TEXT PRIMARY KEY NOT NULL, handle TEXT UNIQUE NOT NULL,
      licence TEXT NOT NULL UNIQUE REFERENCES fx_astra_licences(id) ON DELETE CASCADE,
      salt TEXT NOT NULL, password TEXT NOT NULL, created_at INTEGER NOT NULL
    );
CREATE TABLE fx_astra_sessions (
      digest TEXT PRIMARY KEY NOT NULL, rider TEXT NOT NULL REFERENCES fx_astra_riders(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
CREATE TABLE fx_astra_setup (
    user_id TEXT PRIMARY KEY NOT NULL REFERENCES pg_users(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL CHECK(revision > 0),
    setup TEXT
  );
CREATE TABLE fx_garmin (user_id TEXT PRIMARY KEY, apikey TEXT NOT NULL, token TEXT, token_exp INTEGER, since INTEGER, seen TEXT,
        last INTEGER, ok INTEGER NOT NULL DEFAULT 1, said TEXT, added INTEGER NOT NULL, well_at INTEGER, back INTEGER NOT NULL DEFAULT 0, who TEXT, missed TEXT);
CREATE TABLE fx_garmin_new (user_id TEXT NOT NULL, id TEXT NOT NULL, start INTEGER, name TEXT, added INTEGER NOT NULL, size INTEGER NOT NULL DEFAULT 0, sport TEXT, secs INTEGER, dist REAL, PRIMARY KEY (user_id, id));
CREATE TABLE fx_health (user_id TEXT NOT NULL, day TEXT NOT NULL, hrv REAL, rhr INTEGER, sleep INTEGER, at INTEGER NOT NULL, PRIMARY KEY (user_id, day));
CREATE TABLE fx_health_key (user_id TEXT PRIMARY KEY, hash TEXT NOT NULL UNIQUE, added INTEGER NOT NULL, last INTEGER, said TEXT);
CREATE TABLE fx_meta (k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE fx_morning (user_id TEXT PRIMARY KEY, off INTEGER NOT NULL DEFAULT 0, at INTEGER);
CREATE TABLE fx_offers (user_id TEXT NOT NULL, id TEXT NOT NULL, start INTEGER NOT NULL, stop INTEGER NOT NULL, tz TEXT NOT NULL,
      sport TEXT NOT NULL, wid TEXT NOT NULL, name TEXT NOT NULL, secs INTEGER NOT NULL, who TEXT NOT NULL, role TEXT NOT NULL,
      far INTEGER NOT NULL DEFAULT 0, dry INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL DEFAULT 'new', made INTEGER NOT NULL, until INTEGER NOT NULL, with_id TEXT, taken INTEGER NOT NULL DEFAULT 0, opts TEXT,
      PRIMARY KEY (user_id, id));
CREATE TABLE fx_push (endpoint TEXT PRIMARY KEY, user_id TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, at INTEGER NOT NULL,
      tz TEXT NOT NULL, days TEXT NOT NULL DEFAULT '{}', sent TEXT, added INTEGER NOT NULL, session TEXT);
CREATE TABLE fx_rhythm2 (user_id TEXT NOT NULL,id TEXT NOT NULL,day TEXT NOT NULL,payload TEXT NOT NULL,feedback TEXT,revision INTEGER NOT NULL DEFAULT 0,created INTEGER NOT NULL,updated INTEGER NOT NULL,PRIMARY KEY(user_id,id));
CREATE TABLE fx_route_plan (user_id TEXT PRIMARY KEY, plan TEXT NOT NULL, updated INTEGER NOT NULL);
CREATE TABLE fx_shares (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, day TEXT NOT NULL, tz TEXT NOT NULL, sport TEXT NOT NULL,
      made INTEGER NOT NULL, until INTEGER NOT NULL);
CREATE TABLE fx_state (user_id TEXT PRIMARY KEY, data TEXT NOT NULL, ver INTEGER NOT NULL, updated INTEGER);
CREATE TABLE fx_strava (user_id TEXT PRIMARY KEY, athlete INTEGER NOT NULL, access TEXT NOT NULL, refresh TEXT NOT NULL, exp INTEGER NOT NULL,
        since INTEGER, seen TEXT, last INTEGER, due INTEGER NOT NULL DEFAULT 0, back INTEGER NOT NULL DEFAULT 0, back_at INTEGER, ok INTEGER NOT NULL DEFAULT 1, said TEXT, added INTEGER NOT NULL, name TEXT, missed TEXT, can_up INTEGER NOT NULL DEFAULT 0);
CREATE TABLE fx_strava_new (user_id TEXT NOT NULL, id TEXT NOT NULL, start INTEGER, name TEXT, sport TEXT, indoor INTEGER NOT NULL DEFAULT 0,
        device TEXT, size INTEGER NOT NULL DEFAULT 0, added INTEGER NOT NULL, secs INTEGER, dist REAL, PRIMARY KEY (user_id, id));
CREATE TABLE fx_strava_up (user_id TEXT NOT NULL, act TEXT NOT NULL, up TEXT, strava TEXT, state TEXT NOT NULL, said TEXT,
    at INTEGER NOT NULL, checked INTEGER, PRIMARY KEY (user_id, act));
CREATE TABLE fx_times (user_id TEXT NOT NULL, day TEXT NOT NULL, start INTEGER NOT NULL, stop INTEGER NOT NULL, tz TEXT NOT NULL,
      sport TEXT NOT NULL DEFAULT 'ride', source TEXT NOT NULL, made INTEGER NOT NULL, PRIMARY KEY (user_id, day));
CREATE TABLE fx_today (user_id TEXT PRIMARY KEY, tz TEXT NOT NULL, units TEXT NOT NULL, days TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE fx_well (user_id TEXT NOT NULL, day TEXT NOT NULL, hrv REAL, hrv_lo REAL, hrv_hi REAL, rhr INTEGER, sleep INTEGER, score INTEGER, PRIMARY KEY (user_id, day));
CREATE TABLE hive_routines(user_id TEXT NOT NULL REFERENCES pg_users(id) ON DELETE CASCADE, kind TEXT NOT NULL, weekday INTEGER NOT NULL, minute INTEGER NOT NULL, zone TEXT NOT NULL, version TEXT NOT NULL, last_day TEXT, expires INTEGER NOT NULL, PRIMARY KEY(user_id,kind));
CREATE TABLE ifl_action_operations(user_id TEXT NOT NULL,operation_id TEXT NOT NULL,action_id TEXT NOT NULL,signature TEXT NOT NULL,created INTEGER NOT NULL,PRIMARY KEY(user_id,operation_id));
CREATE TABLE ifl_action_repeats(user_id TEXT NOT NULL,action_id TEXT NOT NULL,rule TEXT NOT NULL,completed INTEGER NOT NULL DEFAULT 0,last_completed INTEGER,PRIMARY KEY(user_id,action_id));
CREATE TABLE ifl_actions(user_id TEXT NOT NULL,id TEXT NOT NULL,title TEXT NOT NULL,notes TEXT NOT NULL DEFAULT '',due_at INTEGER,notify INTEGER NOT NULL DEFAULT 0,status TEXT NOT NULL DEFAULT 'open',source TEXT,files TEXT NOT NULL DEFAULT '[]',version INTEGER NOT NULL DEFAULT 1,created INTEGER NOT NULL,modified INTEGER NOT NULL,completed INTEGER,notified INTEGER,operation_id TEXT NOT NULL,signature TEXT NOT NULL,PRIMARY KEY(user_id,id),UNIQUE(user_id,operation_id),CHECK(status IN('open','done','deleted')));
CREATE TABLE ifl_calendars(user_id TEXT NOT NULL,id TEXT NOT NULL,name TEXT NOT NULL,url TEXT NOT NULL,contents TEXT NOT NULL,version INTEGER NOT NULL,modified INTEGER NOT NULL,synced INTEGER NOT NULL,timezone TEXT NOT NULL DEFAULT 'UTC',PRIMARY KEY(user_id,id));
CREATE TABLE ifl_continuity(user_id TEXT NOT NULL,device_id TEXT NOT NULL,revision INTEGER NOT NULL,target TEXT NOT NULL,label TEXT NOT NULL,modified INTEGER NOT NULL, revoked INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(user_id,device_id));
CREATE TABLE ifl_draft_backups(user_id TEXT NOT NULL,device_id TEXT NOT NULL,revision INTEGER NOT NULL,cipher TEXT NOT NULL,modified INTEGER NOT NULL,operation_id TEXT NOT NULL,PRIMARY KEY(user_id,device_id));
CREATE TABLE ifl_files_accounts (user_id TEXT PRIMARY KEY, used INTEGER NOT NULL DEFAULT 0, reserved INTEGER NOT NULL DEFAULT 0, nodes INTEGER NOT NULL DEFAULT 0, revision INTEGER NOT NULL DEFAULT 1, closed INTEGER NOT NULL DEFAULT 0, CHECK(used >= 0 AND reserved >= 0 AND nodes >= 0));
CREATE TABLE ifl_files_history (user_id TEXT NOT NULL,file_id TEXT NOT NULL,id TEXT NOT NULL,storage_key TEXT NOT NULL,size INTEGER NOT NULL,mime TEXT NOT NULL,created INTEGER NOT NULL,version INTEGER NOT NULL,PRIMARY KEY(user_id,file_id,id));
CREATE TABLE ifl_files_nodes (user_id TEXT NOT NULL, id TEXT NOT NULL, parent_id TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL, name TEXT NOT NULL, name_key TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL, created INTEGER NOT NULL, modified INTEGER NOT NULL, version INTEGER NOT NULL DEFAULT 1, operation_id TEXT NOT NULL, storage_key TEXT, upload_nonce TEXT, expires INTEGER, trash_at INTEGER NOT NULL DEFAULT 0, trash_root TEXT, trash_parent TEXT, favourite INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(user_id,id), UNIQUE(user_id,parent_id,name_key), UNIQUE(user_id,operation_id), CHECK(kind IN ('file','folder')), CHECK(state IN ('pending','uploading','ready')));
CREATE TABLE ifl_files_operations (user_id TEXT NOT NULL, operation_id TEXT NOT NULL, node_id TEXT NOT NULL, signature TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(user_id,operation_id));
CREATE TABLE ifl_files_replacements (user_id TEXT NOT NULL,operation_id TEXT NOT NULL,file_id TEXT NOT NULL,expected INTEGER NOT NULL,size INTEGER NOT NULL,mime TEXT NOT NULL,storage_key TEXT,state TEXT NOT NULL,expires INTEGER NOT NULL, parts_token TEXT,PRIMARY KEY(user_id,operation_id));
CREATE TABLE ifl_focus_dismissals(user_id TEXT NOT NULL,id TEXT NOT NULL,expires INTEGER NOT NULL,PRIMARY KEY(user_id,id));
CREATE TABLE ifl_life_prefs(user_id TEXT PRIMARY KEY,value TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,modified INTEGER NOT NULL);
CREATE TABLE ifl_open_tabs(user_id TEXT NOT NULL,device_id TEXT NOT NULL,tab_id TEXT NOT NULL,seq INTEGER NOT NULL,target TEXT,updated INTEGER NOT NULL,expires INTEGER NOT NULL,PRIMARY KEY(user_id,device_id,tab_id));
CREATE TABLE ifl_record_operations(user_id TEXT NOT NULL,id TEXT NOT NULL,signature TEXT NOT NULL,result TEXT NOT NULL,created INTEGER NOT NULL,PRIMARY KEY(user_id,id));
CREATE TABLE ifl_records(user_id TEXT NOT NULL,kind TEXT NOT NULL,id TEXT NOT NULL,title TEXT NOT NULL,payload TEXT NOT NULL,version INTEGER NOT NULL,deleted INTEGER NOT NULL DEFAULT 0,created INTEGER NOT NULL,modified INTEGER NOT NULL,PRIMARY KEY(user_id,kind,id),CHECK(kind IN('calendar','notes','people')));
CREATE TABLE ifl_security_permissions(user_id TEXT NOT NULL,capability TEXT NOT NULL,mode TEXT NOT NULL,version INTEGER NOT NULL,modified INTEGER NOT NULL,PRIMARY KEY(user_id,capability));
CREATE TABLE ifl_security_tickets(hash TEXT PRIMARY KEY,user_id TEXT NOT NULL,session_hash TEXT NOT NULL,action TEXT NOT NULL,target TEXT NOT NULL,expires INTEGER NOT NULL,remaining INTEGER NOT NULL DEFAULT 1,policy_version INTEGER NOT NULL DEFAULT -1);
CREATE TABLE ifl_workspaces (user_id TEXT PRIMARY KEY, revision INTEGER NOT NULL DEFAULT 0, state TEXT, operation_id TEXT, modified INTEGER NOT NULL DEFAULT 0, closed INTEGER NOT NULL DEFAULT 0);
CREATE TABLE messages (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, email TEXT, body TEXT, created_at INTEGER, read_at INTEGER, contact_receipt TEXT);
CREATE TABLE mk_alerts (user_id TEXT NOT NULL, symbol TEXT NOT NULL, pct REAL NOT NULL DEFAULT 3, fired TEXT, PRIMARY KEY (user_id, symbol));
CREATE TABLE mk_buys (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, symbol TEXT NOT NULL, qty REAL NOT NULL, price REAL, at INTEGER NOT NULL, added INTEGER NOT NULL);
CREATE TABLE mk_cache (k TEXT PRIMARY KEY, at INTEGER NOT NULL, v TEXT NOT NULL);
CREATE TABLE mk_cash (user_id TEXT NOT NULL, id TEXT NOT NULL, name TEXT NOT NULL,
        amount REAL NOT NULL CHECK(amount >= 0 AND amount <= 1000000000000), rate REAL NOT NULL CHECK(rate >= 0 AND rate <= 100),
        account TEXT CHECK(account IS NULL OR account IN ('isa', 'sipp', 'gia')), added INTEGER NOT NULL, updated INTEGER NOT NULL, tier TEXT, payout TEXT,
        PRIMARY KEY (user_id, id));
CREATE TABLE mk_holdings (user_id TEXT NOT NULL, symbol TEXT NOT NULL, name TEXT NOT NULL, qty REAL NOT NULL DEFAULT 0, cost REAL,
        ord INTEGER NOT NULL DEFAULT 0, added INTEGER NOT NULL, account TEXT, since INTEGER, PRIMARY KEY (user_id, symbol));
CREATE TABLE mk_isa (user_id TEXT PRIMARY KEY, year TEXT NOT NULL, paid REAL NOT NULL DEFAULT 0);
CREATE TABLE mk_off (user_id TEXT PRIMARY KEY);
CREATE TABLE mk_push (endpoint TEXT PRIMARY KEY, user_id TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, added INTEGER NOT NULL, session TEXT, fails INTEGER NOT NULL DEFAULT 0, via TEXT);
CREATE TABLE mk_wrap (user_id TEXT PRIMARY KEY, off INTEGER NOT NULL DEFAULT 0, sent TEXT);
CREATE TABLE pg_active (day INTEGER NOT NULL, user_id TEXT NOT NULL, PRIMARY KEY (day, user_id)) WITHOUT ROWID;
CREATE TABLE pg_admin_log (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, action TEXT NOT NULL, target TEXT, detail TEXT);
CREATE TABLE pg_birds (id TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL, created_at INTEGER NOT NULL, km REAL NOT NULL DEFAULT 0,
  flights INTEGER NOT NULL DEFAULT 0, longest REAL NOT NULL DEFAULT 0, busy_until INTEGER, last_at INTEGER, retired_at INTEGER, lost_at INTEGER, lost_place TEXT, wear TEXT);
CREATE TABLE pg_bugs (id TEXT PRIMARY KEY, code TEXT NOT NULL, app TEXT NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL,
    version TEXT, words TEXT, at_where TEXT, stack TEXT, path TEXT, device TEXT, note TEXT, filed_at INTEGER, issue INTEGER, detail TEXT, user_id TEXT, reporter TEXT);
CREATE TABLE pg_challenges (challenge TEXT PRIMARY KEY, mode TEXT NOT NULL, user_id TEXT, expires_at INTEGER NOT NULL);
CREATE TABLE pg_errors (at INTEGER NOT NULL, src TEXT NOT NULL, msg TEXT NOT NULL);
CREATE TABLE pg_events (user_id TEXT NOT NULL, at INTEGER NOT NULL, kind TEXT NOT NULL, app TEXT, device TEXT, place TEXT, detail TEXT);
CREATE TABLE pg_feathers (user_id TEXT NOT NULL, ref TEXT NOT NULL, n INTEGER NOT NULL, at INTEGER NOT NULL, why TEXT, PRIMARY KEY (user_id, ref));
CREATE TABLE pg_flights (id TEXT PRIMARY KEY, msg_id TEXT NOT NULL, sender TEXT NOT NULL, recipient TEXT, grp INTEGER NOT NULL DEFAULT 0,
    group_id TEXT, pigeon TEXT, km REAL, sent_at INTEGER NOT NULL, deliver_at INTEGER, lost_at INTEGER, recalled INTEGER, wind REAL, from_place TEXT,
    to_place TEXT, risky INTEGER, from_lon REAL, to_lon REAL, wx_ms INTEGER, dodged INTEGER, shelter_ms INTEGER, ship INTEGER, moon TEXT);
CREATE TABLE pg_flyover (msg_id TEXT NOT NULL, user_id TEXT NOT NULL, sender TEXT NOT NULL, at INTEGER NOT NULL, km REAL, lat REAL, lon REAL,
  place TEXT, told INTEGER, waved INTEGER, PRIMARY KEY (msg_id, user_id));
CREATE TABLE pg_gdeliv (msg_id TEXT NOT NULL, user_id TEXT NOT NULL, wrap TEXT NOT NULL, km REAL NOT NULL, deliver_at INTEGER NOT NULL,
     lost_at INTEGER, read_at INTEGER, notified_at INTEGER, to_lat REAL, to_lon REAL, to_place TEXT, legs TEXT, recalled INTEGER NOT NULL DEFAULT 0, wind REAL, wind_f REAL, wx TEXT, wx_ms INTEGER, wx_at INTEGER, wx_told INTEGER, coarse INTEGER, cheer_by TEXT, cheer_ms INTEGER, viewed_at INTEGER, live_at INTEGER, ship_told INTEGER, moon TEXT, w_dodged INTEGER, w_shelter INTEGER, w_ship INTEGER, stamped INTEGER, got_at INTEGER, PRIMARY KEY (msg_id, user_id));
CREATE TABLE pg_gevents (group_id TEXT NOT NULL, at INTEGER NOT NULL, kind TEXT NOT NULL, actor TEXT NOT NULL, actor_name TEXT NOT NULL, target TEXT, target_name TEXT);
CREATE TABLE pg_gmsgs (id TEXT PRIMARY KEY, group_id TEXT NOT NULL, sender TEXT NOT NULL, body TEXT NOT NULL, sender_key TEXT NOT NULL,
     photo INTEGER NOT NULL DEFAULT 0, photo_size INTEGER, pigeon TEXT NOT NULL, risky INTEGER NOT NULL DEFAULT 0, sent_at INTEGER NOT NULL, expires_at INTEGER,
     from_lat REAL, from_lon REAL, from_place TEXT, skin TEXT, coarse INTEGER, bird TEXT, bird_name TEXT, bird_rank TEXT, bird_up TEXT, bird_done INTEGER, bird_to TEXT, mystery INTEGER, bird_wear TEXT, once INTEGER, style TEXT, vanish INTEGER, gone_at INTEGER, instant INTEGER);
CREATE TABLE pg_group_members (group_id TEXT NOT NULL, user_id TEXT NOT NULL, added_by TEXT NOT NULL, joined_at INTEGER NOT NULL,
     muted INTEGER NOT NULL DEFAULT 0, way TEXT, PRIMARY KEY (group_id, user_id));
CREATE TABLE pg_groups (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_by TEXT NOT NULL, created_at INTEGER NOT NULL, vanish INTEGER, vanish_by TEXT);
CREATE TABLE pg_handback (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, session TEXT NOT NULL, app TEXT NOT NULL, ask TEXT NOT NULL, box TEXT, pk TEXT, expires INTEGER NOT NULL);
CREATE TABLE pg_handles_held (handle TEXT PRIMARY KEY, user_id TEXT, until INTEGER NOT NULL);
CREATE TABLE pg_handoff (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, session TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE pg_held (user_id TEXT NOT NULL, kind TEXT NOT NULL, about TEXT NOT NULL, by_id TEXT, at INTEGER NOT NULL, PRIMARY KEY (user_id, kind, about));
CREATE TABLE pg_hops (hash TEXT PRIMARY KEY, note TEXT NOT NULL, user_id TEXT NOT NULL, session TEXT NOT NULL, auth_at INTEGER, held INTEGER NOT NULL DEFAULT 0, expires_at INTEGER NOT NULL);
CREATE TABLE pg_ids (id TEXT PRIMARY KEY, kind TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE pg_invites (hash TEXT PRIMARY KEY, id TEXT NOT NULL UNIQUE, note TEXT, created_at INTEGER NOT NULL, used_at INTEGER, used_by TEXT, revoked_at INTEGER);
CREATE TABLE pg_kit (user_id TEXT NOT NULL, item TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (user_id, item));
CREATE TABLE pg_limits (key TEXT PRIMARY KEY, count INTEGER NOT NULL, reset_at INTEGER NOT NULL);
CREATE TABLE pg_links (a TEXT NOT NULL, b TEXT NOT NULL, status TEXT NOT NULL, created_at INTEGER NOT NULL, asked_at INTEGER, PRIMARY KEY (a, b));
CREATE TABLE pg_meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE pg_msgs (
     id TEXT PRIMARY KEY, sender TEXT NOT NULL, recipient TEXT NOT NULL, ct TEXT NOT NULL,
     photo INTEGER NOT NULL DEFAULT 0, photo_size INTEGER, swift INTEGER NOT NULL DEFAULT 0, km REAL NOT NULL,
     sent_at INTEGER NOT NULL, deliver_at INTEGER NOT NULL, expires_at INTEGER, read_at INTEGER,
     from_lat REAL, from_lon REAL, from_place TEXT, to_lat REAL, to_lon REAL, to_place TEXT, notified_at INTEGER, pigeon TEXT, legs TEXT, risky INTEGER NOT NULL DEFAULT 0, lost_at INTEGER, recalled INTEGER NOT NULL DEFAULT 0, wind REAL, wind_f REAL, sched INTEGER, skin TEXT, via TEXT, via_ct TEXT, via_at INTEGER, via_off INTEGER, via_place TEXT, via_note TEXT, via_told INTEGER, wx TEXT, wx_ms INTEGER, wx_at INTEGER, wx_told INTEGER, coarse INTEGER, cheer_by TEXT, cheer_ms INTEGER, bird TEXT, bird_name TEXT, bird_rank TEXT, bird_up TEXT, bird_done INTEGER, mystery INTEGER, bird_wear TEXT, once INTEGER, viewed_at INTEGER, style TEXT, live_at INTEGER, spread REAL, noship INTEGER, ship_told INTEGER, vanish INTEGER, gone_at INTEGER, moon TEXT, moon_told INTEGER, w_dodged INTEGER, w_shelter INTEGER, w_ship INTEGER, stamped INTEGER, instant INTEGER, got_at INTEGER);
CREATE TABLE pg_near (a TEXT NOT NULL, b TEXT NOT NULL, at INTEGER NOT NULL, lat REAL, lon REAL, km REAL, place TEXT,
  kind TEXT, lead TEXT, told INTEGER, coarse INTEGER, PRIMARY KEY (a, b));
CREATE TABLE pg_onelinks (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, data TEXT, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, used_at INTEGER);
CREATE TABLE pg_passkeys (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL, public_key TEXT NOT NULL, alg INTEGER NOT NULL,
     label TEXT, vault TEXT, created_at INTEGER NOT NULL, used_at INTEGER, provider TEXT, sign_count INTEGER, rp TEXT);
CREATE TABLE pg_passport (user_id TEXT NOT NULL, place TEXT NOT NULL, first_at INTEGER NOT NULL, first_id TEXT, first_ord INTEGER, n INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (user_id, place));
CREATE TABLE pg_postmarks (user_id TEXT NOT NULL, mark TEXT NOT NULL, first_at INTEGER NOT NULL, first_id TEXT, n INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (user_id, mark));
CREATE TABLE pg_pulse (user_id TEXT NOT NULL, chat TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (user_id, chat)) WITHOUT ROWID;
CREATE TABLE pg_push (endpoint TEXT PRIMARY KEY, user_id TEXT NOT NULL, session TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, created_at INTEGER NOT NULL, via TEXT);
CREATE TABLE pg_qrsign (hash TEXT PRIMARY KEY, poll TEXT NOT NULL, num INTEGER NOT NULL, picks TEXT NOT NULL, label TEXT, place TEXT, cc TEXT, user_id TEXT, phone TEXT, state TEXT NOT NULL, expires INTEGER NOT NULL, session TEXT);
CREATE TABLE pg_reacts (id TEXT PRIMARY KEY, msg_id TEXT NOT NULL, group_id TEXT, sender TEXT NOT NULL, recipient TEXT,
     ct TEXT NOT NULL, keys TEXT, sent_at INTEGER NOT NULL, deliver_at INTEGER NOT NULL, notified_at INTEGER);
CREATE TABLE pg_resets (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_by TEXT NOT NULL,
     created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, used_at INTEGER, kx TEXT, email TEXT, email_change_id TEXT, claim_id TEXT);
CREATE TABLE pg_sessions (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at INTEGER NOT NULL, seen_at INTEGER NOT NULL, auth_at INTEGER, label TEXT, place TEXT, site_hash TEXT, apps TEXT, parent TEXT, home TEXT, handed INTEGER);
CREATE TABLE pg_signin_counts (day INTEGER NOT NULL, kind TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, kind));
CREATE TABLE pg_stamped (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, at INTEGER NOT NULL, places TEXT, marks TEXT);
CREATE TABLE pg_streaks (a TEXT NOT NULL, b TEXT NOT NULL, start INTEGER NOT NULL, last INTEGER NOT NULL, best INTEGER NOT NULL DEFAULT 1, warned INTEGER, PRIMARY KEY (a, b));
CREATE TABLE pg_users (
     id TEXT PRIMARY KEY, handle TEXT NOT NULL UNIQUE, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
     pub TEXT NOT NULL, salt TEXT NOT NULL, proof_hash TEXT NOT NULL, vault TEXT NOT NULL,
     lat REAL, lon REAL, place TEXT, swift INTEGER NOT NULL, swift_at INTEGER NOT NULL, created_at INTEGER NOT NULL, handle_at INTEGER, avatar_at INTEGER, notify_email INTEGER NOT NULL DEFAULT 0, email_at INTEGER, unsub TEXT, notify_prefs TEXT, appearance TEXT, turbo INTEGER, turbo_at INTEGER, loc_at INTEGER, auto_loc INTEGER NOT NULL DEFAULT 0, seen_at INTEGER, rocket INTEGER, rocket_at INTEGER, risky INTEGER NOT NULL DEFAULT 0, hide_online INTEGER NOT NULL DEFAULT 0, no_receipts INTEGER NOT NULL DEFAULT 0, skin TEXT, weekly_at INTEGER, email_ok INTEGER, email_code TEXT, email_sent INTEGER, mystery INTEGER, mystery_at INTEGER, hide_news INTEGER NOT NULL DEFAULT 0, pins TEXT, hide_tracker INTEGER NOT NULL DEFAULT 0, loc_approx INTEGER NOT NULL DEFAULT 0, moon TEXT, lunar INTEGER, lunar_at INTEGER, lunarx INTEGER, lunarx_at INTEGER, laser INTEGER, laser_at INTEGER, orbital INTEGER, orbital_at INTEGER, warned_at INTEGER, email_new TEXT, email_new_code TEXT, email_new_at INTEGER, pw_leaked INTEGER, pw_checked_at INTEGER, delete_at INTEGER, delete_code TEXT, pw_at INTEGER, poster_at INTEGER, poster_focus TEXT, no_receipts_at INTEGER, pigeons INTEGER NOT NULL DEFAULT 1, new_way TEXT NOT NULL DEFAULT 'pigeon', hide_typing INTEGER NOT NULL DEFAULT 0, noted_at INTEGER, open_chat TEXT, open_at INTEGER, warn_n INTEGER, idle_due INTEGER, theme_palette TEXT, glass_enabled INTEGER, glass_strength INTEGER, email_change_id TEXT);
CREATE TABLE pg_vanish (a TEXT NOT NULL, b TEXT NOT NULL, ms INTEGER NOT NULL, by TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (a, b));
CREATE TABLE pg_vitals (day INTEGER NOT NULL, app TEXT NOT NULL, dev TEXT NOT NULL, metric TEXT NOT NULL, b INTEGER NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, app, dev, metric, b));
CREATE TABLE pg_wayev (a TEXT NOT NULL, b TEXT NOT NULL, way TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE pg_ways (a TEXT NOT NULL, b TEXT NOT NULL, way TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (a, b)) WITHOUT ROWID;
CREATE TABLE pg_wxcache (cell TEXT PRIMARY KEY, at INTEGER NOT NULL, w TEXT NOT NULL);
-- internal table sqlite_sequence
CREATE TABLE status_checks (svc TEXT NOT NULL, at INTEGER NOT NULL, s INTEGER NOT NULL, ms INTEGER, PRIMARY KEY (svc, at));
CREATE TABLE status_days (day TEXT NOT NULL, svc TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, slow INTEGER NOT NULL DEFAULT 0, down INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, svc));
CREATE TABLE status_deploys (id TEXT PRIMARY KEY, at INTEGER NOT NULL, what TEXT NOT NULL, version TEXT, note TEXT);
CREATE TABLE status_incidents (id TEXT PRIMARY KEY, title TEXT NOT NULL, svcs TEXT NOT NULL, started INTEGER NOT NULL, ended INTEGER, updates TEXT NOT NULL, kind TEXT, code TEXT, outage INTEGER, fixup TEXT, writeup TEXT, notes TEXT, held INTEGER);
CREATE TABLE status_maint (id TEXT PRIMARY KEY, title TEXT NOT NULL, text TEXT, svcs TEXT NOT NULL, starts INTEGER NOT NULL, ends INTEGER NOT NULL, created INTEGER NOT NULL, cancelled INTEGER);
CREATE TABLE status_now (svc TEXT PRIMARY KEY, s INTEGER NOT NULL, ms INTEGER, version TEXT, why TEXT, at INTEGER NOT NULL, bad INTEGER NOT NULL DEFAULT 0, good INTEGER NOT NULL DEFAULT 0);
CREATE TABLE status_report_cursor (id INTEGER PRIMARY KEY, at INTEGER NOT NULL CONSTRAINT status_report_fresh CHECK (at >= 0));
CREATE TABLE status_subs (endpoint TEXT PRIMARY KEY, p256dh TEXT NOT NULL, auth TEXT NOT NULL, apps TEXT NOT NULL, maint INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
CREATE TABLE td_acts (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, rule TEXT NOT NULL, day TEXT NOT NULL,
      target TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL, state TEXT NOT NULL, level TEXT NOT NULL, was TEXT, now TEXT, said TEXT NOT NULL,
      made INTEGER NOT NULL, undo_until INTEGER NOT NULL, UNIQUE (user_id, rule, day, target));
CREATE TABLE td_meta (k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE td_notice (
      user_id TEXT NOT NULL, event TEXT NOT NULL, state TEXT NOT NULL, revision INTEGER NOT NULL,
      wake INTEGER, device TEXT, changed INTEGER NOT NULL, PRIMARY KEY(user_id,event));
CREATE TABLE td_plans (user_id TEXT NOT NULL, day TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (user_id, day));
CREATE TABLE td_prefs (user_id TEXT PRIMARY KEY, cards TEXT NOT NULL DEFAULT '{}', m_on INTEGER NOT NULL DEFAULT 0,
      m_at INTEGER NOT NULL DEFAULT 420, m_tz TEXT, m_lines TEXT NOT NULL DEFAULT '{}', m_sent TEXT, m_last TEXT, updated INTEGER NOT NULL, push_on INTEGER NOT NULL DEFAULT 0, push_every INTEGER NOT NULL DEFAULT 0);
CREATE TABLE td_push (endpoint TEXT PRIMARY KEY, user_id TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL,
      session TEXT, added INTEGER NOT NULL, fails INTEGER NOT NULL DEFAULT 0, ok_at INTEGER);
CREATE TABLE td_rules (user_id TEXT NOT NULL, rule TEXT NOT NULL, level TEXT NOT NULL DEFAULT 'do',
      set_by TEXT NOT NULL DEFAULT 'auto', done INTEGER NOT NULL DEFAULT 0, kept INTEGER NOT NULL DEFAULT 0, undone INTEGER NOT NULL DEFAULT 0,
      ignored INTEGER NOT NULL DEFAULT 0, held INTEGER NOT NULL DEFAULT 0, kept_since INTEGER NOT NULL DEFAULT 0, level_at INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, rule));
CREATE TABLE td_times (user_id TEXT NOT NULL, id TEXT NOT NULL, kind TEXT NOT NULL, start INTEGER NOT NULL, stop INTEGER NOT NULL,
      tz TEXT NOT NULL, with_id TEXT NOT NULL, who TEXT NOT NULL, role TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'yes', opts TEXT,
      made INTEGER NOT NULL, until INTEGER NOT NULL, PRIMARY KEY (user_id, id));
CREATE TABLE wx_accts (user_id TEXT PRIMARY KEY, data TEXT NOT NULL, ver INTEGER NOT NULL, updated INTEGER);
CREATE TABLE wx_devs (dev TEXT PRIMARY KEY, endpoint TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, user_id TEXT,
        label TEXT, units TEXT, brief_at TEXT, created INTEGER, updated INTEGER, net TEXT, sess TEXT, via TEXT);
CREATE TABLE wx_meta (k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE wx_obs (station TEXT NOT NULL, day TEXT NOT NULL, tmax REAL, tmin REAL, n INTEGER, hours TEXT, PRIMARY KEY (station, day));
CREATE TABLE wx_subs (id TEXT PRIMARY KEY, endpoint TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL,
      lat REAL NOT NULL, lon REAL NOT NULL, name TEXT, rain INTEGER NOT NULL DEFAULT 0, brief INTEGER NOT NULL DEFAULT 0, brief_at TEXT,
      units TEXT, tz_off INTEGER, last_rain INTEGER, last_brief TEXT, created INTEGER, updated INTEGER, fails INTEGER NOT NULL DEFAULT 0, last_ok INTEGER, warn INTEGER NOT NULL DEFAULT 0, told TEXT, dev TEXT, solar TEXT, last_sun TEXT);
CREATE INDEX atlas_ride_due ON atlas_ride_watch(json_extract(data,'$.nextCheck'));
CREATE INDEX fs_astra_soon ON fs_astra_events(start);
CREATE INDEX fs_by_outing ON fs_messages(outing,made);
CREATE INDEX fs_by_post ON fs_messages(post,made);
CREATE INDEX fs_club_posts ON fs_posts(club,made DESC);
CREATE INDEX fs_going ON fs_rsvp(member,outing);
CREATE INDEX fs_incoming ON fs_follows(dst,approved,made);
CREATE INDEX fs_member ON fs_members(member,club);
CREATE INDEX fs_post_marks ON fs_marks(post,kind);
CREATE INDEX fs_recent ON fs_posts(made DESC,id);
CREATE INDEX fs_soon ON fs_outings(start);
CREATE INDEX fs_world_seen ON fs_world(updated);
CREATE INDEX fx_acts_start ON fx_acts (user_id, start);
CREATE INDEX fx_astra_client_group ON fx_astra_clients(id);
CREATE UNIQUE INDEX fx_astra_client_trust ON fx_astra_clients(id) WHERE refresh_hash IS NOT NULL;
CREATE INDEX fx_astra_devices ON fx_astra_sessions(rider);
CREATE INDEX fx_astra_expiry ON fx_astra_sessions(expires_at);
CREATE INDEX fx_astra_issued ON fx_astra_licences(issued_at DESC, id DESC);
CREATE INDEX fx_garmin_last ON fx_garmin (ok, last);
CREATE INDEX fx_garmin_who ON fx_garmin (who);
CREATE INDEX fx_offers_until ON fx_offers (until);
CREATE INDEX fx_push_user ON fx_push (user_id);
CREATE INDEX fx_rhythm2_day ON fx_rhythm2(user_id,day,created);
CREATE INDEX fx_shares_until ON fx_shares (until);
CREATE INDEX fx_shares_user ON fx_shares (user_id);
CREATE UNIQUE INDEX fx_strava_athlete ON fx_strava (athlete);
CREATE INDEX fx_strava_due ON fx_strava (ok, due, last);
CREATE INDEX fx_times_start ON fx_times (start);
CREATE INDEX ifl_actions_due ON ifl_actions(status,notify,due_at,notified);
CREATE INDEX ifl_actions_owner ON ifl_actions(user_id,status,created DESC,id);
CREATE INDEX ifl_files_expiry ON ifl_files_nodes (state,expires);
CREATE UNIQUE INDEX ifl_files_object ON ifl_files_nodes (storage_key) WHERE storage_key IS NOT NULL;
CREATE INDEX ifl_files_operations_age ON ifl_files_operations (created);
CREATE INDEX ifl_files_operations_owner_age ON ifl_files_operations (user_id,created);
CREATE INDEX ifl_files_parent ON ifl_files_nodes (user_id,parent_id,kind DESC,name_key,id);
CREATE INDEX ifl_files_recent ON ifl_files_nodes (user_id,modified DESC,id);
CREATE INDEX ifl_history_object ON ifl_files_history(storage_key);
CREATE INDEX ifl_open_tabs_expiry ON ifl_open_tabs(expires);
CREATE INDEX ifl_records_list ON ifl_records(user_id,kind,deleted,modified DESC,id DESC);
CREATE INDEX ifl_security_tickets_owner ON ifl_security_tickets(user_id,expires);
CREATE UNIQUE INDEX messages_contact_receipt ON messages (contact_receipt);
CREATE INDEX mk_buys_of ON mk_buys (user_id, symbol);
CREATE INDEX mk_cache_at ON mk_cache (at);
CREATE INDEX mk_push_user ON mk_push (user_id);
CREATE INDEX pg_birds_owner ON pg_birds(owner);
CREATE INDEX pg_bugs_app_at ON pg_bugs(app, at);
CREATE INDEX pg_bugs_code ON pg_bugs(code, at);
CREATE INDEX pg_bugs_unfiled ON pg_bugs(filed_at, at);
CREATE INDEX pg_errors_at ON pg_errors(at);
CREATE INDEX pg_events_user ON pg_events(user_id, at);
CREATE INDEX pg_flights_msg ON pg_flights(msg_id);
CREATE INDEX pg_flights_sender ON pg_flights(sender, sent_at);
CREATE INDEX pg_flights_to ON pg_flights(recipient);
CREATE INDEX pg_flyover_at ON pg_flyover(at);
CREATE INDEX pg_flyover_pair ON pg_flyover(user_id, sender);
CREATE INDEX pg_gdeliv_due ON pg_gdeliv(deliver_at) WHERE notified_at IS NULL;
CREATE INDEX pg_gdeliv_lostdue ON pg_gdeliv(lost_at) WHERE lost_at IS NOT NULL AND notified_at IS NULL;
CREATE INDEX pg_gdeliv_notgot ON pg_gdeliv(user_id) WHERE got_at IS NULL;
CREATE INDEX pg_gdeliv_space ON pg_gdeliv(deliver_at) WHERE moon IS NOT NULL;
CREATE INDEX pg_gdeliv_unread ON pg_gdeliv(deliver_at) WHERE read_at IS NULL;
CREATE INDEX pg_gdeliv_unstamped ON pg_gdeliv(deliver_at) WHERE stamped IS NULL AND lost_at IS NULL;
CREATE INDEX pg_gdeliv_user ON pg_gdeliv(user_id, deliver_at);
CREATE INDEX pg_gdeliv_wx ON pg_gdeliv(wx_at) WHERE wx_at IS NOT NULL AND wx_told IS NULL;
CREATE INDEX pg_gevents_group ON pg_gevents(group_id, at);
CREATE INDEX pg_gmsgs_bird ON pg_gmsgs(bird);
CREATE INDEX pg_gmsgs_birdopen ON pg_gmsgs(bird) WHERE bird IS NOT NULL AND bird_done IS NULL;
CREATE INDEX pg_gmsgs_group ON pg_gmsgs(group_id, sent_at);
CREATE INDEX pg_gmsgs_letters ON pg_gmsgs(group_id, sender, sent_at) WHERE instant IS NULL;
CREATE INDEX pg_gmsgs_photo ON pg_gmsgs(photo, expires_at);
CREATE INDEX pg_gmsgs_sender ON pg_gmsgs(sender, id);
CREATE INDEX pg_gmsgs_vanish ON pg_gmsgs(sent_at) WHERE vanish IS NOT NULL AND gone_at IS NULL;
CREATE INDEX pg_group_members_user ON pg_group_members(user_id);
CREATE INDEX pg_held_at ON pg_held(at);
CREATE INDEX pg_links_b ON pg_links(b);
CREATE INDEX pg_msgs_air_from ON pg_msgs(sender, deliver_at) WHERE notified_at IS NULL;
CREATE INDEX pg_msgs_air_to ON pg_msgs(recipient, deliver_at) WHERE notified_at IS NULL;
CREATE INDEX pg_msgs_bird ON pg_msgs(bird);
CREATE INDEX pg_msgs_birdopen ON pg_msgs(bird) WHERE bird IS NOT NULL AND bird_done IS NULL;
CREATE INDEX pg_msgs_due ON pg_msgs(deliver_at) WHERE notified_at IS NULL;
CREATE INDEX pg_msgs_letters ON pg_msgs(sender, recipient, sent_at) WHERE instant IS NULL;
CREATE INDEX pg_msgs_lostdue ON pg_msgs(lost_at) WHERE lost_at IS NOT NULL AND notified_at IS NULL;
CREATE INDEX pg_msgs_notgot ON pg_msgs(recipient) WHERE got_at IS NULL;
CREATE INDEX pg_msgs_pair ON pg_msgs(sender, recipient, sent_at);
CREATE INDEX pg_msgs_photo ON pg_msgs(photo, expires_at);
CREATE INDEX pg_msgs_sched ON pg_msgs(sent_at) WHERE sched = 1;
CREATE INDEX pg_msgs_sent ON pg_msgs(sent_at);
CREATE INDEX pg_msgs_space ON pg_msgs(deliver_at) WHERE moon IS NOT NULL;
CREATE INDEX pg_msgs_to ON pg_msgs(recipient, read_at);
CREATE INDEX pg_msgs_unread ON pg_msgs(deliver_at) WHERE read_at IS NULL;
CREATE INDEX pg_msgs_unstamped ON pg_msgs(deliver_at) WHERE stamped IS NULL AND lost_at IS NULL;
CREATE INDEX pg_msgs_vanish ON pg_msgs(read_at) WHERE vanish IS NOT NULL AND gone_at IS NULL;
CREATE INDEX pg_msgs_via ON pg_msgs(via, sender, sent_at) WHERE via IS NOT NULL;
CREATE INDEX pg_msgs_viaat ON pg_msgs(via_at) WHERE via IS NOT NULL AND via_told IS NULL;
CREATE INDEX pg_msgs_wx ON pg_msgs(wx_at) WHERE wx_at IS NOT NULL AND wx_told IS NULL;
CREATE INDEX pg_near_at ON pg_near(at);
CREATE INDEX pg_near_b ON pg_near(b);
CREATE INDEX pg_onelinks_user ON pg_onelinks(user_id);
CREATE INDEX pg_passkeys_user ON pg_passkeys(user_id);
CREATE INDEX pg_passport_first ON pg_passport(first_id);
CREATE INDEX pg_pulse_at ON pg_pulse(at);
CREATE INDEX pg_push_user ON pg_push(user_id);
CREATE INDEX pg_reacts_due ON pg_reacts(deliver_at) WHERE notified_at IS NULL;
CREATE INDEX pg_reacts_msg ON pg_reacts(msg_id);
CREATE INDEX pg_resets_user ON pg_resets(user_id);
CREATE INDEX pg_sessions_parent ON pg_sessions(parent) WHERE parent IS NOT NULL;
CREATE INDEX pg_sessions_site ON pg_sessions(site_hash);
CREATE INDEX pg_sessions_user ON pg_sessions(user_id);
CREATE INDEX pg_stamped_user ON pg_stamped(user_id);
CREATE INDEX pg_streaks_b ON pg_streaks(b);
CREATE INDEX pg_streaks_last ON pg_streaks(last);
CREATE INDEX pg_users_delete ON pg_users(delete_at) WHERE delete_at IS NOT NULL;
CREATE INDEX pg_vanish_b ON pg_vanish(b);
CREATE INDEX pg_wayev_at ON pg_wayev(at);
CREATE INDEX pg_wayev_pair ON pg_wayev(a, b, at);
CREATE INDEX pg_ways_b ON pg_ways(b);
-- index sqlite_autoindex_atlas_ride_receipts_1 ON atlas_ride_receipts (automatic)
-- index sqlite_autoindex_atlas_ride_watch_1 ON atlas_ride_watch (automatic)
-- index sqlite_autoindex_desk_codes_1 ON desk_codes (automatic)
-- index sqlite_autoindex_desk_told_1 ON desk_told (automatic)
-- index sqlite_autoindex_fs_astra_bases_1 ON fs_astra_bases (automatic)
-- index sqlite_autoindex_fs_astra_captains_1 ON fs_astra_captains (automatic)
-- index sqlite_autoindex_fs_astra_captains_2 ON fs_astra_captains (automatic)
-- index sqlite_autoindex_fs_astra_decisions_1 ON fs_astra_decisions (automatic)
-- index sqlite_autoindex_fs_astra_display_1 ON fs_astra_display (automatic)
-- index sqlite_autoindex_fs_astra_entries_1 ON fs_astra_entries (automatic)
-- index sqlite_autoindex_fs_astra_events_1 ON fs_astra_events (automatic)
-- index sqlite_autoindex_fs_astra_here_1 ON fs_astra_here (automatic)
-- index sqlite_autoindex_fs_astra_mic_1 ON fs_astra_mic (automatic)
-- index sqlite_autoindex_fs_astra_orders_1 ON fs_astra_orders (automatic)
-- index sqlite_autoindex_fs_astra_rounds_1 ON fs_astra_rounds (automatic)
-- index sqlite_autoindex_fs_astra_rounds_2 ON fs_astra_rounds (automatic)
-- index sqlite_autoindex_fs_astra_signals_1 ON fs_astra_signals (automatic)
-- index sqlite_autoindex_fs_astra_times_1 ON fs_astra_times (automatic)
-- index sqlite_autoindex_fs_astra_timing_1 ON fs_astra_timing (automatic)
-- index sqlite_autoindex_fs_astra_wave_1 ON fs_astra_wave (automatic)
-- index sqlite_autoindex_fs_clubs_1 ON fs_clubs (automatic)
-- index sqlite_autoindex_fs_clubs_2 ON fs_clubs (automatic)
-- index sqlite_autoindex_fs_follows_1 ON fs_follows (automatic)
-- index sqlite_autoindex_fs_marks_1 ON fs_marks (automatic)
-- index sqlite_autoindex_fs_marks_2 ON fs_marks (automatic)
-- index sqlite_autoindex_fs_members_1 ON fs_members (automatic)
-- index sqlite_autoindex_fs_messages_1 ON fs_messages (automatic)
-- index sqlite_autoindex_fs_mutes_1 ON fs_mutes (automatic)
-- index sqlite_autoindex_fs_outings_1 ON fs_outings (automatic)
-- index sqlite_autoindex_fs_people_1 ON fs_people (automatic)
-- index sqlite_autoindex_fs_people_2 ON fs_people (automatic)
-- index sqlite_autoindex_fs_photos_1 ON fs_photos (automatic)
-- index sqlite_autoindex_fs_posts_1 ON fs_posts (automatic)
-- index sqlite_autoindex_fs_posts_2 ON fs_posts (automatic)
-- index sqlite_autoindex_fs_reports_1 ON fs_reports (automatic)
-- index sqlite_autoindex_fs_rsvp_1 ON fs_rsvp (automatic)
-- index sqlite_autoindex_fs_tracks_1 ON fs_tracks (automatic)
-- index sqlite_autoindex_fs_world_1 ON fs_world (automatic)
-- index sqlite_autoindex_fs_world_view_1 ON fs_world_view (automatic)
-- index sqlite_autoindex_fx_acts_1 ON fx_acts (automatic)
-- index sqlite_autoindex_fx_astra_clients_1 ON fx_astra_clients (automatic)
-- index sqlite_autoindex_fx_astra_clients_2 ON fx_astra_clients (automatic)
-- index sqlite_autoindex_fx_astra_licences_1 ON fx_astra_licences (automatic)
-- index sqlite_autoindex_fx_astra_licences_2 ON fx_astra_licences (automatic)
-- index sqlite_autoindex_fx_astra_recovery_1 ON fx_astra_recovery (automatic)
-- index sqlite_autoindex_fx_astra_recovery_2 ON fx_astra_recovery (automatic)
-- index sqlite_autoindex_fx_astra_riders_1 ON fx_astra_riders (automatic)
-- index sqlite_autoindex_fx_astra_riders_2 ON fx_astra_riders (automatic)
-- index sqlite_autoindex_fx_astra_riders_3 ON fx_astra_riders (automatic)
-- index sqlite_autoindex_fx_astra_sessions_1 ON fx_astra_sessions (automatic)
-- index sqlite_autoindex_fx_astra_setup_1 ON fx_astra_setup (automatic)
-- index sqlite_autoindex_fx_garmin_1 ON fx_garmin (automatic)
-- index sqlite_autoindex_fx_garmin_new_1 ON fx_garmin_new (automatic)
-- index sqlite_autoindex_fx_health_1 ON fx_health (automatic)
-- index sqlite_autoindex_fx_health_key_1 ON fx_health_key (automatic)
-- index sqlite_autoindex_fx_health_key_2 ON fx_health_key (automatic)
-- index sqlite_autoindex_fx_meta_1 ON fx_meta (automatic)
-- index sqlite_autoindex_fx_morning_1 ON fx_morning (automatic)
-- index sqlite_autoindex_fx_offers_1 ON fx_offers (automatic)
-- index sqlite_autoindex_fx_push_1 ON fx_push (automatic)
-- index sqlite_autoindex_fx_rhythm2_1 ON fx_rhythm2 (automatic)
-- index sqlite_autoindex_fx_route_plan_1 ON fx_route_plan (automatic)
-- index sqlite_autoindex_fx_shares_1 ON fx_shares (automatic)
-- index sqlite_autoindex_fx_state_1 ON fx_state (automatic)
-- index sqlite_autoindex_fx_strava_1 ON fx_strava (automatic)
-- index sqlite_autoindex_fx_strava_new_1 ON fx_strava_new (automatic)
-- index sqlite_autoindex_fx_strava_up_1 ON fx_strava_up (automatic)
-- index sqlite_autoindex_fx_times_1 ON fx_times (automatic)
-- index sqlite_autoindex_fx_today_1 ON fx_today (automatic)
-- index sqlite_autoindex_fx_well_1 ON fx_well (automatic)
-- index sqlite_autoindex_hive_routines_1 ON hive_routines (automatic)
-- index sqlite_autoindex_ifl_action_operations_1 ON ifl_action_operations (automatic)
-- index sqlite_autoindex_ifl_action_repeats_1 ON ifl_action_repeats (automatic)
-- index sqlite_autoindex_ifl_actions_1 ON ifl_actions (automatic)
-- index sqlite_autoindex_ifl_actions_2 ON ifl_actions (automatic)
-- index sqlite_autoindex_ifl_calendars_1 ON ifl_calendars (automatic)
-- index sqlite_autoindex_ifl_continuity_1 ON ifl_continuity (automatic)
-- index sqlite_autoindex_ifl_draft_backups_1 ON ifl_draft_backups (automatic)
-- index sqlite_autoindex_ifl_files_accounts_1 ON ifl_files_accounts (automatic)
-- index sqlite_autoindex_ifl_files_history_1 ON ifl_files_history (automatic)
-- index sqlite_autoindex_ifl_files_nodes_1 ON ifl_files_nodes (automatic)
-- index sqlite_autoindex_ifl_files_nodes_2 ON ifl_files_nodes (automatic)
-- index sqlite_autoindex_ifl_files_nodes_3 ON ifl_files_nodes (automatic)
-- index sqlite_autoindex_ifl_files_operations_1 ON ifl_files_operations (automatic)
-- index sqlite_autoindex_ifl_files_replacements_1 ON ifl_files_replacements (automatic)
-- index sqlite_autoindex_ifl_focus_dismissals_1 ON ifl_focus_dismissals (automatic)
-- index sqlite_autoindex_ifl_life_prefs_1 ON ifl_life_prefs (automatic)
-- index sqlite_autoindex_ifl_open_tabs_1 ON ifl_open_tabs (automatic)
-- index sqlite_autoindex_ifl_record_operations_1 ON ifl_record_operations (automatic)
-- index sqlite_autoindex_ifl_records_1 ON ifl_records (automatic)
-- index sqlite_autoindex_ifl_security_permissions_1 ON ifl_security_permissions (automatic)
-- index sqlite_autoindex_ifl_security_tickets_1 ON ifl_security_tickets (automatic)
-- index sqlite_autoindex_ifl_workspaces_1 ON ifl_workspaces (automatic)
-- index sqlite_autoindex_mk_alerts_1 ON mk_alerts (automatic)
-- index sqlite_autoindex_mk_cache_1 ON mk_cache (automatic)
-- index sqlite_autoindex_mk_cash_1 ON mk_cash (automatic)
-- index sqlite_autoindex_mk_holdings_1 ON mk_holdings (automatic)
-- index sqlite_autoindex_mk_isa_1 ON mk_isa (automatic)
-- index sqlite_autoindex_mk_off_1 ON mk_off (automatic)
-- index sqlite_autoindex_mk_push_1 ON mk_push (automatic)
-- index sqlite_autoindex_mk_wrap_1 ON mk_wrap (automatic)
-- index sqlite_autoindex_pg_birds_1 ON pg_birds (automatic)
-- index sqlite_autoindex_pg_bugs_1 ON pg_bugs (automatic)
-- index sqlite_autoindex_pg_challenges_1 ON pg_challenges (automatic)
-- index sqlite_autoindex_pg_feathers_1 ON pg_feathers (automatic)
-- index sqlite_autoindex_pg_flights_1 ON pg_flights (automatic)
-- index sqlite_autoindex_pg_flyover_1 ON pg_flyover (automatic)
-- index sqlite_autoindex_pg_gdeliv_1 ON pg_gdeliv (automatic)
-- index sqlite_autoindex_pg_gmsgs_1 ON pg_gmsgs (automatic)
-- index sqlite_autoindex_pg_group_members_1 ON pg_group_members (automatic)
-- index sqlite_autoindex_pg_groups_1 ON pg_groups (automatic)
-- index sqlite_autoindex_pg_handback_1 ON pg_handback (automatic)
-- index sqlite_autoindex_pg_handles_held_1 ON pg_handles_held (automatic)
-- index sqlite_autoindex_pg_handoff_1 ON pg_handoff (automatic)
-- index sqlite_autoindex_pg_held_1 ON pg_held (automatic)
-- index sqlite_autoindex_pg_hops_1 ON pg_hops (automatic)
-- index sqlite_autoindex_pg_ids_1 ON pg_ids (automatic)
-- index sqlite_autoindex_pg_invites_1 ON pg_invites (automatic)
-- index sqlite_autoindex_pg_invites_2 ON pg_invites (automatic)
-- index sqlite_autoindex_pg_kit_1 ON pg_kit (automatic)
-- index sqlite_autoindex_pg_limits_1 ON pg_limits (automatic)
-- index sqlite_autoindex_pg_links_1 ON pg_links (automatic)
-- index sqlite_autoindex_pg_meta_1 ON pg_meta (automatic)
-- index sqlite_autoindex_pg_msgs_1 ON pg_msgs (automatic)
-- index sqlite_autoindex_pg_near_1 ON pg_near (automatic)
-- index sqlite_autoindex_pg_onelinks_1 ON pg_onelinks (automatic)
-- index sqlite_autoindex_pg_passkeys_1 ON pg_passkeys (automatic)
-- index sqlite_autoindex_pg_passport_1 ON pg_passport (automatic)
-- index sqlite_autoindex_pg_postmarks_1 ON pg_postmarks (automatic)
-- index sqlite_autoindex_pg_push_1 ON pg_push (automatic)
-- index sqlite_autoindex_pg_qrsign_1 ON pg_qrsign (automatic)
-- index sqlite_autoindex_pg_reacts_1 ON pg_reacts (automatic)
-- index sqlite_autoindex_pg_resets_1 ON pg_resets (automatic)
-- index sqlite_autoindex_pg_sessions_1 ON pg_sessions (automatic)
-- index sqlite_autoindex_pg_signin_counts_1 ON pg_signin_counts (automatic)
-- index sqlite_autoindex_pg_stamped_1 ON pg_stamped (automatic)
-- index sqlite_autoindex_pg_streaks_1 ON pg_streaks (automatic)
-- index sqlite_autoindex_pg_users_1 ON pg_users (automatic)
-- index sqlite_autoindex_pg_users_2 ON pg_users (automatic)
-- index sqlite_autoindex_pg_users_3 ON pg_users (automatic)
-- index sqlite_autoindex_pg_vanish_1 ON pg_vanish (automatic)
-- index sqlite_autoindex_pg_vitals_1 ON pg_vitals (automatic)
-- index sqlite_autoindex_pg_wxcache_1 ON pg_wxcache (automatic)
-- index sqlite_autoindex_status_checks_1 ON status_checks (automatic)
-- index sqlite_autoindex_status_days_1 ON status_days (automatic)
-- index sqlite_autoindex_status_deploys_1 ON status_deploys (automatic)
-- index sqlite_autoindex_status_incidents_1 ON status_incidents (automatic)
-- index sqlite_autoindex_status_maint_1 ON status_maint (automatic)
-- index sqlite_autoindex_status_now_1 ON status_now (automatic)
-- index sqlite_autoindex_status_subs_1 ON status_subs (automatic)
-- index sqlite_autoindex_td_acts_1 ON td_acts (automatic)
-- index sqlite_autoindex_td_acts_2 ON td_acts (automatic)
-- index sqlite_autoindex_td_meta_1 ON td_meta (automatic)
-- index sqlite_autoindex_td_notice_1 ON td_notice (automatic)
-- index sqlite_autoindex_td_plans_1 ON td_plans (automatic)
-- index sqlite_autoindex_td_prefs_1 ON td_prefs (automatic)
-- index sqlite_autoindex_td_push_1 ON td_push (automatic)
-- index sqlite_autoindex_td_rules_1 ON td_rules (automatic)
-- index sqlite_autoindex_td_times_1 ON td_times (automatic)
-- index sqlite_autoindex_wx_accts_1 ON wx_accts (automatic)
-- index sqlite_autoindex_wx_devs_1 ON wx_devs (automatic)
-- index sqlite_autoindex_wx_meta_1 ON wx_meta (automatic)
-- index sqlite_autoindex_wx_obs_1 ON wx_obs (automatic)
-- index sqlite_autoindex_wx_subs_1 ON wx_subs (automatic)
CREATE INDEX status_checks_at ON status_checks(at);
CREATE INDEX status_deploys_at ON status_deploys(at);
CREATE INDEX status_incidents_started ON status_incidents(started);
CREATE INDEX td_acts_user ON td_acts (user_id, day);
CREATE INDEX td_notice_age ON td_notice(changed);
CREATE INDEX td_notice_due ON td_notice(wake) WHERE device IS NOT NULL;
CREATE INDEX td_prefs_on ON td_prefs (m_on) WHERE m_on = 1;
CREATE INDEX td_push_user ON td_push (user_id);
CREATE INDEX td_times_until ON td_times (until);
CREATE INDEX wx_devs_user ON wx_devs (user_id);
CREATE INDEX wx_obs_day ON wx_obs (day);
CREATE INDEX wx_subs_dev ON wx_subs (dev);
