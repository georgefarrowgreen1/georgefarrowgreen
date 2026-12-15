import { HttpError } from './_pigeon.js';
import { tablesOnce } from './_fitness.js';
import { hiveOwner } from './_hive-service.js';
import { recipients } from './_hive-ride-watchdog.js';
import { pushToSub } from './_notify.js';
import { mailCard } from './_todaymail.js';
import { marketsCard } from './_todaymkt.js';
import { cyclingSummary } from './_hive-fitness.js';

const names = {morning:'Morning briefing',inbox:'Inbox review',training:'Training week',markets:'Portfolio review',race:'Race preparation'};
const invalid = () => { throw new HttpError(400,'Check the routine, day and time.'); };
async function store(env) {
  const db = await tablesOnce(env,'hive_routines', async D => {
    await D.batch([D.prepare('CREATE TABLE IF NOT EXISTS hive_routines(user_id TEXT NOT NULL REFERENCES pg_users(id) ON DELETE CASCADE, kind TEXT NOT NULL, weekday INTEGER NOT NULL, minute INTEGER NOT NULL, zone TEXT NOT NULL, version TEXT NOT NULL, last_day TEXT, expires INTEGER NOT NULL, PRIMARY KEY(user_id,kind))')]);
  });
  return db.withSession ? db.withSession('first-primary') : db;
}

export async function routines(env, owner, input, now=Date.now()) {
  const {op,kind,weekday,minute,zone,version} = input || {};
  const fields = op==='list' ? ['op'] : op==='remove' ? ['op','kind','version'] : ['op','kind','version','weekday','minute','zone'];
  if(!['list','save','remove'].includes(op) || Object.keys(input).some(k=>!fields.includes(k))) invalid();
  if(op!=='list' && (typeof kind!=='string' || !Object.hasOwn(names,kind) || typeof version!=='string' || version.length>40)) invalid();
  if(op==='save') {
    if(!Number.isInteger(weekday) || weekday< -1 || weekday>6 || !Number.isInteger(minute) || minute<0 || minute>=1440 || typeof zone!=='string' || zone.length>64) invalid();
    try {new Intl.DateTimeFormat('en',{timeZone:zone});} catch {invalid();}
  }
  const D=await store(env);
  if(op!=='list') {
    const result = op==='remove'
      ? await D.prepare('DELETE FROM hive_routines WHERE user_id=? AND kind=? AND version=?').bind(owner,kind,version).run()
      : version
        ? await D.prepare('UPDATE hive_routines SET weekday=?,minute=?,zone=?,version=?,expires=? WHERE user_id=? AND kind=? AND version=?').bind(weekday,minute,zone,crypto.randomUUID(),now+90*86400000,owner,kind,version).run()
        : await D.prepare('INSERT OR IGNORE INTO hive_routines(user_id,kind,weekday,minute,zone,version,expires) VALUES(?,?,?,?,?,?,?)').bind(owner,kind,weekday,minute,zone,crypto.randomUUID(),now+90*86400000).run();
    if(!result.meta.changes) throw new HttpError(409,'This schedule changed. Review your routines again.');
  }
  return {items:(await D.prepare('SELECT kind,weekday,minute,zone,version,expires FROM hive_routines WHERE user_id=? ORDER BY minute,kind').bind(owner).all()).results};
}

// Resolve wall time on each tick so travel and daylight saving do not shift the schedule.
function due(row,now) {
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:row.zone,year:'numeric',month:'2-digit',day:'2-digit',hourCycle:'h23',hour:'2-digit',minute:'2-digit'}).formatToParts(now).map(p=>[p.type,p.value]));
  const delta=(Number(parts.hour)*60+Number(parts.minute)-row.minute+1440)%1440;
  if(delta>=60) return null;
  const date=new Date(Date.UTC(+parts.year,parts.month-1,+parts.day,+parts.hour,+parts.minute-delta));
  const key=date.toISOString().slice(0,10);
  return (row.weekday===-1 || row.weekday===date.getUTCDay()) && (!row.last_day || row.last_day<key) ? key : null;
}

async function brief(env,admin,kind,now) {
  if(kind==='inbox'||kind==='morning') {
    const card=await mailCard(env,admin,null,now);
    if(card?.state==='ok') return 'Mail · '+card.people+' from people, '+card.updates+' updates.';
  } else if(kind==='markets') {
    const card=await marketsCard(env,admin,{t:now,links:{finance:'https://markets.inflite.ai'},purpose:'morning'});
    if(card?.state==='ok' && card.traded && Number.isFinite(card.pct)) return 'Portfolio today · '+card.pct.toFixed(2)+'%.';
  } else {
    const week=(await cyclingSummary(env,String(admin.id),{week:true,now})).week?.recent;
    if(Number.isFinite(week?.rides)) return 'Rides in the last seven days · '+week.rides+'.';
  }
  return '';
}

export async function routineTick(env, now, deps={}) {
  const D=await store(env);
  await D.prepare('DELETE FROM hive_routines WHERE expires<=?').bind(now).run();
  for(const row of (await D.prepare('SELECT * FROM hive_routines ORDER BY expires DESC LIMIT 50').all()).results) {
    const day=due(row,now), owner=row.user_id;
    if(!day || !Object.hasOwn(names,row.kind)) continue;
    const admin=await (deps.allowed||hiveOwner)(env,owner);
    if(!admin) continue;
    const {devices,details}=await (deps.recipients||recipients)(env,owner,now);
    if(!devices.length) continue;
    const summary=details ? await (deps.brief||brief)(env,admin,row.kind,now).catch(()=>'') : '';
    const claim=await D.prepare('UPDATE hive_routines SET last_day=? WHERE user_id=? AND kind=? AND version=? AND (last_day IS NULL OR last_day<?)').bind(day,owner,row.kind,row.version,day).run();
    if(!claim.meta.changes) continue;
    const note={app:'hive',title:details?names[row.kind]:'Hive',body:(summary?summary+' ':'')+'Open Hive for your review.',url:'/hive/#routine-'+row.kind,tag:'hive-routine-'+row.kind,ttl:3600};
    const results=await Promise.allSettled(devices.map(device=>(deps.push||pushToSub)(env,device,note)));
    if(results.every(r=>r.status==='fulfilled' && r.value!=='sent')) {
      await D.prepare('UPDATE hive_routines SET last_day=? WHERE user_id=? AND kind=? AND version=? AND last_day=?').bind(row.last_day,owner,row.kind,row.version,day).run();
    }
  }
}
