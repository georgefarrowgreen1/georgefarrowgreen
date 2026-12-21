// InFlite 2's way in (functions/_gen2.js), through the real middleware and account API against Node's own SQLite: off
// without its key, and what each of its routes gives and changes. What's made there works at the routes everyone uses
// (the cookie at the account's, the bearer token at Chat's), and only what it made can be removed.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createIdentityBackend } from "../fixtures/identity-backend.mjs";
import { db, issueSession, hex, sha256, requireUser, DAY } from "../../../functions/_pigeon.js";
import { withSession } from "../../../functions/_account.js";
import { proofHash, lockVault } from "../../../functions/_atrest.js";

const KEY = "gen2-key-for-tests-0123456789abcdef", HOST = "https://account.inflite.ai";
let B, D, seq = 0;
before(async () => { B = await createIdentityBackend(); B.env.GEN2_KEY = KEY; B.env.PIGEON_PEPPER = "a-pepper-for-tests"; D = await db(B.env); });
after(async () => { delete B.env.GEN2_KEY; delete B.env.PIGEON_PEPPER; await B.close(); });

const pair = async () => { const k = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]), { kty, crv, x, y } = await crypto.subtle.exportKey("jwk", k.publicKey); return { kty, crv, x, y }; };
async function ask(path, body = {}, { key = KEY, cookie, method = "POST", host = HOST } = {}) {
  const r = await B.dispatch(new Request(`${host}/api/account/${path}`, { method, headers: { "Content-Type": "application/json", Origin: "https://inflite.ai", ...(key ? { "X-Gen2-Key": key } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: method === "GET" ? undefined : JSON.stringify(body) }));
  return { status: r.status, value: await r.json().catch(() => null) };
}
const me = async (cookie) => (await ask("me", {}, { key: null, cookie, method: "GET" })).value;
const bearerIs = (bearer) => requireUser(new Request("https://chat.inflite.ai/api/pigeon/sync", { headers: { Authorization: "Bearer " + bearer } }), B.env).then((u) => u.id, (e) => e.status);
// (an account as one's made here, with a password's proof, a confirmed email and a passkey with its own copy of the key)
async function account({ authAt = Date.now() } = {}) {
  const id = crypto.randomUUID(), h = "bridge" + (++seq), now = Date.now(), pub = JSON.stringify(await pair());
  await D.prepare("INSERT INTO pg_users(id,handle,name,email,email_ok,pub,salt,proof_hash,vault,swift,swift_at,created_at,pw_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)")
    .bind(id, h, "Maya", h + "@home.example", now, pub, "a2:" + "s".repeat(22), await proofHash(B.env, "x".repeat(43)), await lockVault(B.env, id, "the-locked-key-" + h), 1, now, now, now).run();
  await D.prepare("INSERT INTO pg_passkeys(id,user_id,public_key,alg,label,vault,created_at,sign_count,rp) VALUES(?,?,?,?,?,?,?,?,?)").bind("cred-" + h, id, "spki", -7, "iPhone", await lockVault(B.env, id, "the-passkeys-copy-" + h), now, 7, "inflite.ai").run();
  const request = new Request(HOST + "/api/account/me", { headers: { Origin: HOST } }), token = await issueSession(B.env, id, request, authAt);
  const cookie = (await withSession(Response.json({}), request, B.env, hex(await sha256(token)), true)).headers.get("set-cookie").split(";")[0];
  return { id, h, cookie, token, pub: JSON.parse(pub) };
}
const ROUTES = ["adopt", "session", "create", "rename", "alive", "end", "remove"];

test("without its key set, or with a short one, none of it is here; with the wrong one, it's refused before anything's read", async () => {
  const a = await account();
  for (const set of [undefined, "", "short"]) {
    if (set === undefined) delete B.env.GEN2_KEY; else B.env.GEN2_KEY = set;
    for (const r of ROUTES) assert.equal((await ask("gen2/" + r, { id: a.id }, { key: set || "x" })).status, 404, r);
  }
  B.env.GEN2_KEY = KEY;
  for (const r of ROUTES) for (const key of [null, KEY + "x", KEY.slice(0, -1)]) assert.deepEqual(await ask("gen2/" + r, { id: a.id, all: true }, { key, cookie: a.cookie }), { status: 401, value: { error: "Not allowed." } }, r);
  assert.equal((await me(a.cookie)).id, a.id, "nothing was ended");
  assert.equal((await ask("gen2/adopt", {}, { host: "https://auth.inflite.ai", cookie: a.cookie })).status, 404, "only at the account's own address");
});

test("adopt: whose a cookie is, its passkeys' public halves, and the locked key only when it's asked for", async () => {
  const authAt = Date.now() - 3600e3, a = await account({ authAt }), r = (await ask("gen2/adopt", {}, { cookie: a.cookie })).value;
  assert.deepEqual({ ...r, passkeys: r.passkeys.length }, { signedIn: true, id: a.id, name: "Maya", handle: a.h, email: a.h + "@home.example", authAt, pub: a.pub, made: false, password: true, salt: null, vault: null, passkeys: 1 });
  assert.deepEqual({ ...r.passkeys[0], createdAt: 0 }, { id: "cred-" + a.h, publicKey: "spki", alg: -7, count: 7, rp: "inflite.ai", label: "iPhone", createdAt: 0, vault: null });
  const v = (await ask("gen2/adopt", { vaults: true }, { cookie: a.cookie })).value;
  assert.equal(v.vault, "the-locked-key-" + a.h); assert.equal(v.passkeys[0].vault, "the-passkeys-copy-" + a.h); assert.match(v.salt, /^a2:/);
  assert.doesNotMatch(JSON.stringify(v), /proof/i);
  for (const cookie of [undefined, "__Secure-account=" + "z".repeat(43), `${a.cookie}; ${a.cookie}`]) assert.deepEqual((await ask("gen2/adopt", { vaults: true }, { cookie })).value, { signedIn: false });
  await D.prepare("UPDATE pg_sessions SET handed = 1 WHERE user_id = ?").bind(a.id).run();
  assert.deepEqual((await ask("gen2/adopt", {}, { cookie: a.cookie })).value, { signedIn: false }, "a sign-in handed to a browser signed in to nothing isn't theirs yet");
});

test("adopt: an email that isn't confirmed isn't said, and an account being deleted is signed out", async () => {
  const a = await account(); await D.prepare("UPDATE pg_users SET email_ok = NULL WHERE id = ?").bind(a.id).run();
  assert.equal((await ask("gen2/adopt", {}, { cookie: a.cookie })).value.email, null);
  await D.prepare("UPDATE pg_users SET delete_at = ? WHERE id = ?").bind(Date.now() + DAY, a.id).run();
  assert.deepEqual((await ask("gen2/adopt", {}, { cookie: a.cookie })).value, { signedIn: false });
  assert.equal((await ask("gen2/session", { id: a.id })).status, 403);
});

test("adopt, by a passkey: whose it is, for one still on an account, and never a locked key", async () => {
  const a = await account(), r = (await ask("gen2/adopt", { passkey: "cred-" + a.h, vaults: true })).value;
  assert.equal(r.id, a.id); assert.equal(r.authAt, 0); assert.deepEqual([r.salt, r.vault, r.passkeys[0].vault], [null, null, null]); assert.equal(r.passkeys[0].publicKey, "spki");
  const other = await account(); assert.equal((await ask("gen2/adopt", { passkey: "cred-" + a.h }, { cookie: other.cookie })).value.id, a.id, "the passkey's, whoever's cookie came along");
  assert.deepEqual((await ask("gen2/adopt", { passkey: "cred-nobody" })).value, { signedIn: false }); assert.equal((await ask("gen2/adopt", { passkey: "not one!" })).status, 400);
  await D.prepare("UPDATE pg_users SET delete_at = ? WHERE id = ?").bind(Date.now() + DAY, a.id).run(); assert.deepEqual((await ask("gen2/adopt", { passkey: "cred-" + a.h })).value, { signedIn: false });
});

test("session: the cookie works at the account's routes and the token at Chat's; asked again, it's the same one", async () => {
  const a = await account(), s = (await ask("gen2/session", { id: a.id })).value, cookie = "__Secure-account=" + s.cookie;
  assert.equal(await bearerIs(s.bearer), a.id); assert.equal(await bearerIs(s.cookie), 401, "the cookie isn't Chat's token");
  const v = await me(cookie); assert.equal(v.id, a.id); assert.equal(v.fresh, false, "no fresher than it's been shown to be");
  assert.deepEqual(s.passkeys, ["cred-" + a.h]);
  assert.ok(v.devices.some((d) => d.label === "InFlite 2"), "said among their devices, to be signed out there");
  assert.deepEqual((await ask("gen2/session", { id: a.id, had: s.bearer })).value, { same: true, passkeys: ["cred-" + a.h] });
  await ask("gen2/session", { id: a.id, had: s.bearer, proved: true }); assert.equal((await me(cookie)).fresh, true);
  assert.equal((await me(a.cookie)).id, a.id, "their own sign-in's untouched");
  const other = await account(); assert.equal((await ask("gen2/session", { id: other.id, had: s.bearer })).value.ended, true, "one account's isn't another's");
});

test("session: ended here, it's said to be ended, not quietly made again; an old one's replaced; and there's one at a time", async () => {
  const a = await account(), s = (await ask("gen2/session", { id: a.id })).value;
  await D.prepare("DELETE FROM pg_sessions WHERE user_id = ? AND label = 'InFlite 2'").bind(a.id).run();
  const r = (await ask("gen2/session", { id: a.id, had: s.bearer })).value; assert.equal(r.ended, true); assert.equal(r.cookie, undefined);
  const n = (await ask("gen2/session", { id: a.id })).value; await D.prepare("UPDATE pg_sessions SET created_at = ? WHERE user_id = ? AND label = 'InFlite 2'").bind(Date.now() - 340 * DAY, a.id).run();
  const renewed = (await ask("gen2/session", { id: a.id, had: n.bearer })).value; assert.ok(renewed.cookie && renewed.bearer !== n.bearer);
  assert.equal(await bearerIs(n.bearer), 401); assert.equal(await bearerIs(renewed.bearer), a.id);
  await ask("gen2/session", { id: a.id }); assert.equal((await D.prepare("SELECT COUNT(*) n FROM pg_sessions WHERE user_id = ? AND label = 'InFlite 2'").bind(a.id).first()).n, 1);
  assert.equal((await ask("gen2/session", { id: crypto.randomUUID() })).status, 404);
});

test("create: an account with no password that Chat works for; the same again for the same key; another's never", async () => {
  const id = crypto.randomUUID(), pub = await pair(), r = await ask("gen2/create", { id, name: "Zoë B-W", pub });
  assert.deepEqual(r, { status: 201, value: { id, handle: "zoe_b_w" } });
  assert.deepEqual((await ask("gen2/create", { id, name: "Zoë B-W", pub })).value, { id, handle: "zoe_b_w" });
  assert.equal((await D.prepare("SELECT COUNT(*) n FROM pg_users WHERE id = ?").bind(id).first()).n, 1);
  assert.equal((await ask("gen2/create", { id, name: "Zoë", pub: await pair() })).status, 409, "the same id with another key");
  const a = await account(); assert.equal((await ask("gen2/create", { id: a.id, name: "Maya", pub: a.pub })).status, 409, "an account made here isn't taken over");
  const u = await D.prepare("SELECT * FROM pg_users WHERE id = ?").bind(id).first();
  assert.deepEqual(JSON.parse(u.pub), pub); assert.equal(u.pw_at, null); assert.equal(u.email_ok, null); assert.match(u.email, /\.invalid$/); assert.match(u.proof_hash, /^p1:/);
  const s = (await ask("gen2/session", { id })).value; assert.equal(await bearerIs(s.bearer), id); assert.equal((await me("__Secure-account=" + s.cookie)).name, "Zoë B-W");
});

test("create: a handle that's taken or held gets a number, names are made ones that are fine here, and a made-up key is refused", async () => {
  const make = async (name, pub) => ask("gen2/create", { id: crypto.randomUUID(), name, pub: pub || await pair() });
  assert.equal((await make("Tom Reed")).value.handle, "tom_reed"); assert.match((await make("Tom Reed")).value.handle, /^tom_reed_\d{4}$/);
  await D.prepare("INSERT INTO pg_handles_held (handle, user_id, until) VALUES ('ada', NULL, ?)").bind(Date.now() + DAY).run(); assert.match((await make("Ada")).value.handle, /^ada_\d{4}$/);
  const many = await Promise.all(Array.from({ length: 6 }, () => make("Same Name"))); assert.equal(new Set(many.map((m) => m.value.handle)).size, 6, "six at once, six handles");
  for (const [name, here] of [["www.evil.example/x", "evil. example x"], ["李雷", "李雷"], ["@@@", "Someone"], ["x".repeat(80), "x".repeat(50)]]) {
    const r = await make(name); assert.equal(r.status, 201, name); assert.match(r.value.handle, /^[a-z0-9_]{3,20}$/);
    assert.equal((await D.prepare("SELECT name FROM pg_users WHERE id = ?").bind(r.value.id).first()).name, here);
  }
  const p = await pair(); assert.equal((await make("Ada", { ...p, y: p.x })).status, 400); assert.equal((await ask("gen2/create", { id: "not-an-id", name: "A", pub: p })).status, 400);
});

test("alive: who's here, being deleted and gone, each said; and an account made there isn't idle while it's asked after", async () => {
  const a = await account(), d = await account(), lost = crypto.randomUUID(), mine = (await ask("gen2/create", { id: crypto.randomUUID(), name: "Ada", pub: await pair() })).value.id;
  const old = Date.now() - 400 * DAY; await D.prepare("UPDATE pg_users SET delete_at = ? WHERE id = ?").bind(Date.now() + DAY, d.id).run();
  await D.prepare("UPDATE pg_users SET seen_at = ? WHERE id IN (?, ?)").bind(old, a.id, mine).run();
  assert.deepEqual((await ask("gen2/alive", { ids: [a.id, d.id, lost, mine] })).value, { alive: [a.id, mine], deleting: [d.id], gone: [lost] });
  const seen = async (id) => (await D.prepare("SELECT seen_at FROM pg_users WHERE id = ?").bind(id).first()).seen_at;
  assert.ok(await seen(mine) > Date.now() - 60e3); assert.equal(await seen(a.id), old, "one of ours goes by its own use");
  assert.equal((await ask("gen2/alive", { ids: Array(201).fill("x") })).status, 400);
});

test("end: InFlite 2's sign-in alone, or, for “This wasn't me”, every one and what someone in there might have begun", async () => {
  const a = await account(), s = (await ask("gen2/session", { id: a.id })).value;
  await ask("gen2/end", { id: a.id }); assert.equal(await bearerIs(s.bearer), 401); assert.equal((await me(a.cookie)).id, a.id);
  await D.prepare("UPDATE pg_users SET email_new = 'other@away.example', email_new_code = 'c' WHERE id = ?").bind(a.id).run();
  const b = await account(); await ask("gen2/end", { id: a.id, all: true });
  assert.equal((await me(a.cookie)).signedIn, false); assert.equal((await D.prepare("SELECT email_new FROM pg_users WHERE id = ?").bind(a.id).first()).email_new, null);
  assert.equal((await me(b.cookie)).id, b.id, "nobody else's");
});

test("rename; and remove, which takes only an account that was made there", async () => {
  const a = await account(), id = crypto.randomUUID(); await ask("gen2/create", { id, name: "Tom", pub: await pair() });
  assert.equal((await ask("gen2/rename", { id, name: "Thomas" })).value.name, "Thomas"); assert.equal((await D.prepare("SELECT name FROM pg_users WHERE id = ?").bind(id).first()).name, "Thomas");
  assert.deepEqual((await ask("gen2/remove", { id: a.id })).value, { removed: false }); assert.equal((await me(a.cookie)).id, a.id);
  assert.deepEqual((await ask("gen2/remove", { id })).value, { removed: true }); assert.deepEqual((await ask("gen2/alive", { ids: [id] })).value.gone, [id]);
  assert.deepEqual((await ask("gen2/remove", { id })).value, { removed: false }, "and again does nothing");
});
