// A camera sees only a random rendezvous address. The display keeps a
// separate proof, and the user types the display's six digits on the phone.
import { HttpError, hex, limit, pace, sha256 } from "./_pigeon.js";
import { tablesOnce } from "./_fitness.js";
import { licenceDB, verifyAstraSession, startAstraSession } from "./_astra-licence.js";

const seconds = 180, ttl = seconds * 1000;
const digest = async (kind, value) => hex(await sha256("astra-qr-v1:" + kind + ":" + value));
const random = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const invalid = () => new HttpError(400, "Check the phone sign-in request.");
const ended = () => new HttpError(410, "This sign-in has ended. Show a new code on your computer.");
const actions = {
  "qr-start": ["device"], "qr-poll": ["link","proof"], "qr-cancel": ["link","proof"],
  "qr-finish": ["link","proof","handle"], "qr-review": ["link","token"],
  "qr-approve": ["link","token","code","confirmed"], "qr-decline": ["link","token"],
};

async function make(D) {
  await D.batch([
    D.prepare(`CREATE TABLE IF NOT EXISTS fx_astra_qr (
      link TEXT PRIMARY KEY NOT NULL, proof TEXT NOT NULL, digits TEXT NOT NULL,
      device TEXT NOT NULL, expires_at INTEGER NOT NULL,
      reviewer TEXT REFERENCES fx_astra_sessions(digest) ON DELETE CASCADE,
      approved INTEGER NOT NULL DEFAULT 0)`),
    D.prepare("CREATE INDEX IF NOT EXISTS fx_astra_qr_expiry ON fx_astra_qr(expires_at)"),
    D.prepare("CREATE INDEX IF NOT EXISTS fx_astra_qr_reviewer ON fx_astra_qr(reviewer)"),
  ]);
}

async function begin(D, device) {
  const link = random(16), proof = random(32);
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");
  await D.batch([
    D.prepare("DELETE FROM fx_astra_qr WHERE link IN (SELECT link FROM fx_astra_qr WHERE expires_at<=? LIMIT 100)").bind(Date.now()),
    D.prepare("INSERT INTO fx_astra_qr(link,proof,digits,device,expires_at) VALUES(?,?,?,?,?)")
      .bind(await digest("link",link), await digest("proof",proof), await digest("digits",link + code), device, Date.now()+ttl),
  ]);
  return { link, proof, code, expiresIn: seconds };
}

const active = `fx_astra_sessions s JOIN fx_astra_riders r ON r.id=s.rider
  JOIN fx_astra_licences l ON l.id=r.licence AND l.revoked_at IS NULL`;

async function phone(env, D, link, data) {
  const { sessionDigest } = await verifyAstraSession(env, data.token);
  if (data.action === "qr-decline") {
    await D.prepare("DELETE FROM fx_astra_qr WHERE link=? AND reviewer=? AND approved=0").bind(link,sessionDigest).run();
    return { ok:true };
  }
  if (data.action === "qr-review") {
    const now = Date.now();
    const row = await D.prepare(`UPDATE fx_astra_qr SET reviewer=?
      WHERE link=? AND expires_at>? AND approved=0 AND (reviewer IS NULL OR reviewer=?)
      AND EXISTS(SELECT 1 FROM ${active} WHERE s.digest=? AND s.expires_at>?)
      RETURNING device, expires_at`).bind(sessionDigest,link,now,sessionDigest,sessionDigest,now).first();
    if (!row) throw ended();
    return { device:row.device, expiresIn:Math.ceil((row.expires_at-now)/1000) };
  }
  if (data.confirmed !== true || typeof data.code !== "string" || !/^\d{6}$/.test(data.code)) throw invalid();
  await limit(env,"astra:qr:attempt:" + link,5,ttl);
  const digits = await digest("digits",data.link + data.code);
  const now = Date.now();
  const change = await D.prepare(`UPDATE fx_astra_qr SET approved=1
    WHERE link=? AND reviewer=? AND approved=0 AND digits=? AND expires_at>?
    AND EXISTS(SELECT 1 FROM ${active} WHERE s.digest=reviewer AND s.expires_at>?)`)
    .bind(link,sessionDigest,digits,now,now).run();
  if (!change.meta.changes) throw new HttpError(400, "The code did not match or this request ended.");
  return { ok:true };
}

async function desktop(env, D, link, data, request) {
  if (typeof data.proof !== "string" || !/^[a-f0-9]{64}$/.test(data.proof)) throw invalid();
  const proof = await digest("proof",data.proof);
  if (data.action === "qr-cancel") {
    await D.prepare("DELETE FROM fx_astra_qr WHERE link=? AND proof=?").bind(link,proof).run();
    return { ok:true };
  }
  const now = Date.now();
  const row = await D.prepare(`SELECT q.approved,r.handle,r.id,s.expires_at FROM fx_astra_qr q
    LEFT JOIN fx_astra_sessions s ON s.digest=q.reviewer AND s.expires_at>?
    LEFT JOIN fx_astra_riders r ON r.id=s.rider
    LEFT JOIN fx_astra_licences l ON l.id=r.licence AND l.revoked_at IS NULL
    WHERE q.link=? AND q.proof=? AND q.expires_at>? AND (q.reviewer IS NULL OR l.id IS NOT NULL)`)
    .bind(now,link,proof,now).first();
  if (!row) throw ended();
  if (data.action === "qr-poll") return row.approved ? { pending:false, handle:row.handle } : { pending:true };
  if (!row.approved || data.handle !== row.handle) throw ended();
  // Consume inside the same D1 batch as session issuance. A second claim, an
  // intervening logout or a revoked account must never mint another session.
  const at = Date.now();
  const claim = D.prepare(`DELETE FROM fx_astra_qr WHERE link=? AND proof=? AND expires_at>? AND approved=1
    AND EXISTS(SELECT 1 FROM ${active} WHERE s.digest=reviewer AND s.expires_at>? AND r.id=? AND r.handle=?)`)
    .bind(link,proof,at,at,row.id,row.handle);
  return startAstraSession(env,row.id,claim,row.expires_at,request);
}

export async function astraQR(env, value, ip, request) {
  const action = value?.action;
  if (typeof action !== "string" || !Object.hasOwn(actions,action) ||
      Object.keys(value).length !== actions[action].length + 1 || !actions[action].every(k=>Object.hasOwn(value,k))) throw invalid();
  const key = await digest("network",ip);
  if (action === "qr-start") {
    if (!["mac","browser"].includes(value.device)) throw invalid();
    await limit(env,"astra:qr:begin:" + key,24,15*60e3);
  } else {
    if (typeof value.link !== "string" || !/^[a-f0-9]{32}$/.test(value.link)) throw invalid();
    await pace(env,"astra:qr:access:" + key,7200,3600e3);
  }
  await licenceDB(env);
  const D = await tablesOnce(env,"astra_qr",make);
  if (action === "qr-start") return begin(D,value.device);
  const link = await digest("link",value.link);
  return Object.hasOwn(value,"token") ? phone(env,D,link,value) : desktop(env,D,link,value,request);
}
