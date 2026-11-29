// A saved Fitness route and its private Calendar reservation share the account DB.
// The watch is the compare-and-swap gate for a single D1 transaction across all three.
import { HttpError, hex, sha256 } from './_pigeon.js';
import { tablesOnce } from './_fitness.js';
import { routePlan } from './_fitroutes.js';
import { organisedb } from './_organise400.js';
import { lifedb } from './_life410.js';
import {
  HIVE_RIDE_WATCH_TABLE as watchTable, HIVE_RIDE_RECEIPTS_TABLE as receiptTable, HIVE_RIDE_DUE_INDEX as dueIndex,
} from './_hive-compat.js';

const MIN = 60000, DAY = 86400000;
const owned = 'EXISTS(SELECT 1 FROM pg_users WHERE id=?1 AND delete_at IS NULL)';
const fail = (status, message) => { throw new HttpError(status, message); };
const changed = () => fail(409, 'Your ride or calendar changed. Review the latest times before saving.');
const id = () => crypto.randomUUID().replaceAll('-', '');
const watching = status => status === 'watching' || status === 'suggestion';
const dayAt = (stamp, timezone) => new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(stamp);
const timeAt = (stamp, timezone) => new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(stamp);

async function store(env) {
  const db = await tablesOnce(env, watchTable, async D => {
    await D.batch([
      D.prepare(`CREATE TABLE IF NOT EXISTS ${watchTable}(user_id TEXT PRIMARY KEY REFERENCES pg_users(id) ON DELETE CASCADE, data TEXT NOT NULL, write_token TEXT NOT NULL)`),
      D.prepare(`CREATE INDEX IF NOT EXISTS ${dueIndex} ON ${watchTable}(json_extract(data,'$.nextCheck'))`),
      D.prepare(`CREATE TABLE IF NOT EXISTS ${receiptTable}(user_id TEXT NOT NULL REFERENCES pg_users(id) ON DELETE CASCADE, operation TEXT NOT NULL, signature TEXT NOT NULL, receipt TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(user_id,operation))`)
    ]);
  });
  return db.withSession ? db.withSession('first-primary') : db;
}

export async function readRideWatch(env, owner) {
  const D = await store(env);
  const row = await D.prepare(`SELECT data FROM ${watchTable} WHERE user_id=?1 AND ${owned}`).bind(owner).first();
  return row ? JSON.parse(row.data) : null;
}

function operationKey(value) {
  if (typeof value !== 'string' || !/^(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i.test(value)) fail(400, 'Choose a valid ride confirmation.');
  return value.toLowerCase().replaceAll('-', '');
}

export async function readRideReceipt(env, owner, operationId, requestSignature) {
  const D = await store(env);
  const row = await D.prepare(`SELECT signature,receipt FROM ${receiptTable} WHERE user_id=?1 AND operation=?2 AND ${owned}`).bind(owner, operationKey(operationId)).first();
  if (!row) return null;
  if (requestSignature !== undefined && row.signature !== requestSignature) fail(409, 'This confirmation already belongs to another ride change.');
  return JSON.parse(row.receipt);
}

// Native all-day events retain their own civil time zone. The two-day envelope
// includes every time zone, including either side of the international date line.
const allDayCandidates = `SELECT id,version,payload FROM ifl_records WHERE user_id=?1 AND kind='calendar' AND deleted=0
  AND json_extract(payload,'$.allDay')=1 AND json_extract(payload,'$.startDate')<=?2
  AND json_extract(payload,'$.endDate')>?3 ORDER BY id`;

async function allDayFence(D, owner, start, end) {
  const upper = new Date(end+2*DAY).toISOString().slice(0,10), lower = new Date(start-2*DAY).toISOString().slice(0,10);
  const { results } = await D.prepare(allDayCandidates).bind(owner, upper, lower).all();
  for (const row of results) {
    const event = JSON.parse(row.payload);
    if (event.startDate <= dayAt(end-1, event.timezone) && event.endDate > dayAt(start, event.timezone)) changed();
  }
  return { upper, lower, versions: results.map(row => row.id+':'+row.version).join(',') };
}

const importedVersions = `SELECT COALESCE(group_concat(mark,','),'') FROM
 (SELECT id||':'||version||':'||synced AS mark FROM ifl_calendars WHERE user_id=?1 ORDER BY id)`;

// This one guarded write checks every version the user reviewed. A unique write
// token makes all subsequent statements no-ops if a competing save won.
const claim = `INSERT INTO ${watchTable}(user_id,data,write_token) SELECT ?1,?2,?3
 WHERE ${owned}
 AND COALESCE((SELECT json_extract(data,'$.revision') FROM ${watchTable} WHERE user_id=?1),0)=?4
 AND EXISTS(SELECT 1 FROM fx_route_plan WHERE user_id=?1 AND json_extract(plan,'$.version')=?5)
 AND COALESCE((SELECT version FROM ifl_records WHERE user_id=?1 AND kind='calendar' AND id=?6),0)=?7
 AND (?7>0 OR (SELECT COUNT(*) FROM ifl_records WHERE user_id=?1 AND kind='calendar' AND deleted=0)<2000)
 AND NOT EXISTS(SELECT 1 FROM ifl_records WHERE user_id=?1 AND kind='calendar' AND deleted=0 AND id<>?6
   AND json_extract(payload,'$.allDay')=0 AND json_extract(payload,'$.start')<?9 AND json_extract(payload,'$.end')>?8)
 AND (${importedVersions})=?10
 AND (SELECT COALESCE(group_concat(id||':'||version,','),'') FROM (${allDayCandidates.replaceAll('?2','?11').replaceAll('?3','?12')}))=?13
 AND NOT EXISTS(SELECT 1 FROM ${receiptTable} WHERE user_id=?1 AND operation=?14)
 ON CONFLICT(user_id) DO UPDATE SET data=excluded.data, write_token=excluded.write_token`;
const won = `EXISTS(SELECT 1 FROM ${watchTable} WHERE user_id=?1 AND write_token=?2)`;

// Only persist the four conditions used for comparisons. A partial observation
// stays unknown; a missing metric cannot be interpreted as calm or dry.
function forecastBaseline(value) {
  if (value == null) return null;
  const { rainChance = null, gust = null, daylight = null, warnings } = value;
  if (rainChance!==null && (!Number.isFinite(rainChance) || rainChance<0 || rainChance>100) ||
      gust!==null && (!Number.isFinite(gust) || gust<0) ||
      daylight!==null && typeof daylight!=='boolean' ||
      !Number.isInteger(warnings) || warnings<0 || warnings>6) fail(400,'Invalid route forecast.');
  return {rainChance,gust,daylight,warnings};
}

export async function commitRideWatch(env, owner, input, { now = Date.now(), automatic = false } = {}) {
  const { routeVersion, start, end, timezone, minutes, returnBy = null, mode = 'suggest', maxEarlier = 0, expectedRevision } = input;
  const expiresAt = input.expiresAt ?? start;
  if (typeof routeVersion !== 'string' || !routeVersion || !Number.isSafeInteger(expectedRevision) || expectedRevision<0 ||
      !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start%MIN || !Number.isSafeInteger(minutes) || minutes<1 || minutes>1440 ||
      end-start!==minutes*MIN || !Number.isSafeInteger(expiresAt) || expiresAt>end ||
      !['suggest','auto'].includes(mode) || !Number.isSafeInteger(maxEarlier) || maxEarlier<0 || maxEarlier>30 || mode==='auto' && !maxEarlier ||
      returnBy!==null && (typeof returnBy!=='string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(returnBy))) fail(400, 'Check the ride times and watch settings.');
  if (typeof input.calendarFingerprint!=='string' || input.calendarFingerprint.length>640) fail(409, 'Review the current calendar before saving.');
  const localSignature = hex(await sha256(JSON.stringify([routeVersion,start,end,timezone,minutes,returnBy,mode,maxEarlier,expiresAt,expectedRevision,input.calendarVersion??null,automatic])));
  const signature = input.requestSignature ?? localSignature;
  if (!/^[a-f0-9]{64}$/.test(signature)) fail(400, 'Invalid ride confirmation.');
  const operation = operationKey(input.operationId ?? localSignature.slice(0,32));
  const replay = () => readRideReceipt(env, owner, operation, signature);
  const prior = await replay();
  if (prior) return prior;
  if (start<=now || start>now+32*DAY || expiresAt<=now) changed();

  const plan = await routePlan(env, owner);
  if (!plan || plan.version!==routeVersion || timezone!==plan.tz) {
    const completed = await replay();
    if (completed) return completed;
    changed();
  }
  const day = dayAt(start, timezone), time = timeAt(start, timezone);
  if (day>dayAt(now+30*DAY,timezone)) fail(400,'Choose a ride within the next 30 days.');
  if (returnBy && (dayAt(end,timezone)!==day || timeAt(end,timezone)>returnBy)) fail(409, 'This ride would finish after your return time.');
  const previous = await readRideWatch(env,owner);
  if ((previous?.revision ?? 0)!==expectedRevision) {
    const completed = await replay();
    if (completed) return completed;
    changed();
  }
  const sameRide = previous && previous.routeId===plan.route.id && previous.end>now;
  if (automatic && (!sameRide || !watching(previous.status) || previous.expiresAt<=now || previous.start<=now ||
      previous.mode!=='auto' || mode!==previous.mode || maxEarlier!==previous.maxEarlier || previous.routeVersion!==routeVersion ||
      minutes!==previous.minutes || returnBy!==previous.returnBy || day!==previous.day || start>=previous.start ||
      start<previous.originalStart-maxEarlier*MIN || expiresAt>previous.expiresAt)) changed();

  const D = await organisedb(env);
  await lifedb(env);
  let event = sameRide ? await D.prepare("SELECT id,version,payload,deleted,title FROM ifl_records WHERE user_id=? AND kind='calendar' AND id=?").bind(owner,previous.calendarId).first() : null;
  let details = event && !event.deleted ? JSON.parse(event.payload) : null;
  if (!details || details.allDay || !details.links?.some(link => link.app==='fitness' && link.id===plan.route.id)) {
    event = null;
    details = null;
  }
  const calendarVersion = event?.version ?? 0;
  if ((input.calendarVersion ?? (sameRide ? previous.calendarVersion : 0))!==calendarVersion || automatic && calendarVersion!==previous.calendarVersion) changed();
  // Fitness permits imported route names. Calendar rejects control and direction
  // overrides, so apply that policy before creating a new title or UI receipt.
  const routeName = plan.route.name.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').trim() || 'Planned ride';
  const calendarId = event?.id ?? id(), token = id(), revision = expectedRevision+1;
  const watch = {
    id: sameRide && event ? previous.id : id(), routeId:plan.route.id, routeName,
    routeMetres:Number.isFinite(plan.route.metres) && plan.route.metres>0 ? plan.route.metres : null, routeVersion:crypto.randomUUID(), calendarId,
    calendarVersion:calendarVersion+1, start, end, day, timezone, minutes, returnBy, mode, maxEarlier,
    originalStart:automatic ? previous.originalStart : start, expiresAt, nextCheck:Math.min(expiresAt,start,now+15*MIN),
    forecastBaseline:forecastBaseline(input.forecastBaseline), revision,status:'watching',suggestion:null, pendingAlert:automatic ? 'moved-'+start : null, lastAlert:automatic ? previous.lastAlert : null
  };
  const payload = { ...(details || { description:'', links:[{app:'fitness',id:watch.routeId}] }), allDay:false, start,end,timezone };
  const allDay = await allDayFence(D,owner,start,end);
  const serialized = JSON.stringify(watch);
  const changes = await D.batch([
    D.prepare(claim).bind(owner,serialized,token,expectedRevision,routeVersion,calendarId,calendarVersion,start,end,input.calendarFingerprint,allDay.upper,allDay.lower,allDay.versions,operation),
    D.prepare(`UPDATE fx_route_plan SET plan=json_set(plan,'$.day',?3,'$.time',?4,'$.version',?5), updated=?6 WHERE user_id=?1 AND ${won}`)
      .bind(owner,token,day,time,watch.routeVersion,now),
    D.prepare(`INSERT INTO ifl_records(user_id,kind,id,title,payload,version,deleted,created,modified)
        SELECT ?1,'calendar',?3,?4,?5,1,0,?6,?6 WHERE ${won}
        ON CONFLICT(user_id,kind,id) DO UPDATE SET payload=excluded.payload,version=ifl_records.version+1,modified=excluded.modified`)
      .bind(owner,token,calendarId,event?.title ?? watch.routeName,JSON.stringify(payload),now),
    D.prepare(`INSERT INTO ${receiptTable}(user_id,operation,signature,receipt,created) SELECT ?1,?3,?4,?5,?6 WHERE ${won}`)
      .bind(owner,token,operation,signature,serialized,now),
    D.prepare(`DELETE FROM ${receiptTable} WHERE user_id=?1 AND operation<>?2 AND
      (created<?3 OR operation NOT IN(SELECT operation FROM ${receiptTable} WHERE user_id=?1 ORDER BY created DESC,operation DESC LIMIT 250))`).bind(owner,operation,now-30*DAY)
  ]);
  if (!changes[0].meta.changes) {
    const completed = await replay();
    if (completed) return completed;
    changed();
  }
  return watch;
}

const validStatus = new Set(['watching','suggestion','stopped','expired','changed']);
export async function updateRideWatch(env,owner,expectedRevision,patch) {
  const before = await readRideWatch(env,owner);
  if (!before || before.revision!==expectedRevision) return null;
  for (const key of Object.keys(patch)) {
    if (!['nextCheck','status','suggestion','pendingAlert','lastAlert','forecastBaseline'].includes(key)) fail(400,'Unknown watch update.');
  }
  const next = {...before,...patch,revision:before.revision+1};
  if (Object.hasOwn(patch,'forecastBaseline')) next.forecastBaseline=forecastBaseline(patch.forecastBaseline);
  if (!validStatus.has(next.status) || next.nextCheck!==null && !Number.isSafeInteger(next.nextCheck)) fail(400,'Invalid ride watch state.');
  const D = await store(env);
  const write = await D.prepare(`UPDATE ${watchTable} SET data=?3 WHERE user_id=?1 AND json_extract(data,'$.revision')=?2 AND ${owned}`)
    .bind(owner,expectedRevision,JSON.stringify(next)).run();
  return write.meta.changes ? next : null;
}

export async function stopRideWatch(env,owner,expectedRevision) {
  const prior = await readRideWatch(env,owner);
  if (prior?.status==='stopped' && (prior.revision===expectedRevision || prior.revision===expectedRevision+1)) return prior;
  const watch = await updateRideWatch(env,owner,expectedRevision,{status:'stopped',nextCheck:null,suggestion:null,pendingAlert:null,lastAlert:null});
  if (!watch) changed();
  return watch;
}

export async function keepRideWatch(env,owner,expectedRevision) {
  const before = await readRideWatch(env,owner);
  if (before?.status==='watching' && before.revision===expectedRevision+1 && before.lastAlert) return before;
  if (before?.revision!==expectedRevision || before.status!=='suggestion') changed();
  const watch = await updateRideWatch(env,owner,expectedRevision,{status:'watching',suggestion:null,pendingAlert:null,
    lastAlert:before.suggestion?.fingerprint || before.pendingAlert || before.lastAlert});
  if (!watch) changed();
  return watch;
}

export async function dueRideOwners(env,now=Date.now(),limit=12) {
  const D = await store(env);
  const result = await D.prepare(`SELECT user_id FROM ${watchTable} w JOIN pg_users u ON u.id=w.user_id AND u.delete_at IS NULL
    WHERE json_extract(data,'$.nextCheck')<=? AND (json_extract(data,'$.status') IN ('watching','suggestion')
      OR (json_extract(data,'$.status') IN ('changed','expired') AND json_extract(data,'$.pendingAlert') IS NOT NULL))
    ORDER BY json_extract(data,'$.nextCheck'),user_id LIMIT ?`).bind(now,Math.max(1,Math.min(50,Math.floor(limit)||12))).all();
  return result.results.map(row=>row.user_id);
}
