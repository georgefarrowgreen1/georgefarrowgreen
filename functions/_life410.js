// Private preferences and read-only external calendars. Fetching is deliberately
// limited to reviewed calendar-provider paths; credentials never leave InFlite.
import {HttpError,DAY,sha256,hex,pace} from './_pigeon.js';
import {tablesOnce} from './_fitness.js';
import {parseCalendar} from './_calendar410.js';
const fail=(s,m)=>{throw new HttpError(s,m)},ID=/^[a-f0-9]{32}$/,owned='EXISTS(SELECT 1 FROM pg_users WHERE id=?1 AND delete_at IS NULL)';
const text=(v,n)=>typeof v==='string'&&v.length<=n&&!/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(v)?v.trim():fail(400,'Check the calendar details.');
const identifier=v=>ID.test(v||'')?v:fail(400,'Choose a valid calendar.');
export async function lifedb(env){const D=await tablesOnce(env,'life-410-v1',X=>X.batch([
 X.prepare("CREATE TABLE IF NOT EXISTS ifl_life_prefs(user_id TEXT PRIMARY KEY,value TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,modified INTEGER NOT NULL)"),
 X.prepare("CREATE TABLE IF NOT EXISTS ifl_calendars(user_id TEXT NOT NULL,id TEXT NOT NULL,name TEXT NOT NULL,url TEXT NOT NULL,contents TEXT NOT NULL,version INTEGER NOT NULL,modified INTEGER NOT NULL,synced INTEGER NOT NULL,timezone TEXT NOT NULL DEFAULT 'UTC',PRIMARY KEY(user_id,id))")
 ]));return D.withSession?D.withSession('first-primary'):D}
export function calendarURL(value){let u;try{u=new URL(value)}catch(_){fail(400,'Paste an HTTPS calendar subscription link from Google Calendar or Outlook.')}
 const allowed=u.hostname==='calendar.google.com'&&/^\/calendar\/ical\/[^/]+\/(?:private-[A-Za-z0-9]+|public)\/[^/]+\.ics$/.test(u.pathname)||['outlook.live.com','outlook.office365.com','outlook.office.com'].includes(u.hostname)&&/^\/owa\/calendar\/[A-Za-z0-9@._~%/-]+\.ics$/.test(u.pathname);
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash||u.href.length>2048||!allowed)fail(400,'Use a Google Calendar or Outlook iCalendar subscription link.');return u.href;
}
async function readFeed(url){let r;const timeout=AbortSignal.timeout(6000);try{r=await fetch(url,{redirect:'manual',signal:timeout,headers:{Accept:'text/calendar, text/plain;q=0.8','User-Agent':'InFlite-Calendar/4.10'}})}catch(_){fail(502,'The calendar provider could not be reached. Your saved calendar is unchanged.')}
 if(!r.ok||r.status>=300){await r.body?.cancel();fail(502,'The provider did not return a calendar. Check its subscription link.')}
 const reader=r.body?.getReader();if(!reader)fail(502,'The provider returned an empty calendar.');let size=0;const chunks=[];try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>512*1024)fail(413,'Use a calendar feed up to 512 KB.');chunks.push(value)}}finally{await reader.cancel().catch(()=>{});reader.releaseLock()}return new Blob(chunks).text();
}
const publicCalendar=r=>({id:r.id,name:r.name,version:r.version,updatedAt:r.modified,syncedAt:r.synced,provider:r.url?(new URL(r.url).hostname==='calendar.google.com'?'Google Calendar':'Outlook'):'Imported calendar',readOnly:true,timezone:r.timezone});
export async function calendars(env,o){const D=await lifedb(env),r=await D.prepare(`SELECT * FROM ifl_calendars WHERE user_id=?1 AND ${owned} ORDER BY name,id LIMIT 6`).bind(o).all();return{calendars:r.results.map(publicCalendar)}}
export async function previewCalendar(env,o,b){if(b.url)await pace(env,'calendar-feed:'+o,20,60000);const contents=b.url?await readFeed(calendarURL(b.url)):b.contents;return parseCalendar(contents,{timezone:b.timezone||'UTC'})}
export async function saveCalendar(env,o,b){const id=identifier(b?.id),version=b.version,name=text(b.name,80);if(!name||!Number.isInteger(version)||version<0)fail(400,'Name the calendar and refresh its current version.');
 const D=await lifedb(env),prior=await D.prepare(`SELECT * FROM ifl_calendars WHERE user_id=?1 AND id=?2 AND ${owned}`).bind(o,id).first();if((prior?.version||0)!==version){const url=b.url?calendarURL(b.url):'';if(prior?.version===version+1&&prior.name===name&&prior.url===url&&prior.timezone===(b.timezone||'UTC')&&(url||prior.contents===b.contents))return calendars(env,o);fail(409,'This calendar changed. Refresh before saving.');}
 const timezone=text(b.timezone||'UTC',80);try{new Intl.DateTimeFormat('en',{timeZone:timezone})}catch(_){fail(400,'Choose a valid calendar time zone.')}
 if(b.url)await pace(env,'calendar-feed:'+o,20,60000);const url=b.url?calendarURL(b.url):'',contents=url?await readFeed(url):b.contents,parsed=parseCalendar(contents,{timezone:b.timezone||'UTC'});if(!parsed.events.length)fail(400,'No supported events were found. Review the calendar preview.');const now=Date.now();
 const r=version===0?await D.prepare(`INSERT INTO ifl_calendars(user_id,id,name,url,contents,version,modified,synced,timezone) SELECT ?1,?2,?3,?4,?5,1,?6,?6,?7 WHERE ${owned} AND (SELECT COUNT(*) FROM ifl_calendars WHERE user_id=?1)<6 ON CONFLICT DO NOTHING`).bind(o,id,name,url,contents,now,timezone).run():await D.prepare(`UPDATE ifl_calendars SET name=?3,url=?4,contents=?5,version=version+1,modified=?6,synced=?6,timezone=?8 WHERE user_id=?1 AND id=?2 AND version=?7 AND ${owned}`).bind(o,id,name,url,contents,now,version,timezone).run();if(!r.meta?.changes)fail(409,'This calendar changed or you have six connected calendars. Refresh to review.');return{...await calendars(env,o),warnings:parsed.warnings};
}
export async function disconnectCalendar(env,o,b){const D=await lifedb(env),r=await D.prepare(`DELETE FROM ifl_calendars WHERE user_id=?1 AND id=?2 AND version=?3 AND ${owned}`).bind(o,identifier(b.id),Number(b.version)).run();if(!r.meta?.changes)fail(409,'This calendar changed. Refresh before removing it.');return calendars(env,o)}
export async function refreshCalendar(env,o,b){const D=await lifedb(env),r=await D.prepare(`SELECT * FROM ifl_calendars WHERE user_id=?1 AND id=?2 AND ${owned}`).bind(o,identifier(b.id)).first();if(!r)fail(404,'That calendar is no longer connected.');if(!r.url)fail(400,'Import a new file to update this calendar.');if(r.version!==b.version)fail(409,'This calendar changed. Refresh before updating.');if(Date.now()-r.synced<60000)return calendars(env,o);await pace(env,'calendar-feed:'+o,20,60000);const contents=await readFeed(calendarURL(r.url));parseCalendar(contents);await D.prepare(`UPDATE ifl_calendars SET contents=?3,synced=?4 WHERE user_id=?1 AND id=?2 AND version=?5 AND ${owned}`).bind(o,r.id,contents,Date.now(),r.version).run();return calendars(env,o)}
export async function calendarEvents(env,o,b,{busyOnly=false}={}){const from=b.from,to=b.to;if(!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||to<=from||to-from>367*DAY)fail(400,'Choose a calendar range within a year.');const D=await lifedb(env),r=await D.prepare(`SELECT * FROM ifl_calendars WHERE user_id=?1 AND ${owned} ORDER BY name,id LIMIT 6`).bind(o).all(),events=[],warnings=[];
 for(const c of r.results){
  const parsed=parseCalendar(c.contents,{from,to,timezone:c.timezone,busyOnly});
  for(const v of parsed.events){
   if(busyOnly){
    events.push(v.allDay?{allDay:true,startDate:v.startDate,endDate:v.endDate,timezone:v.timezone}:{allDay:false,start:v.start,end:v.end});
   }else{
    const token=hex(await sha256(c.id+':'+v.uid)).slice(0,32);
    events.push({...v,id:token,calendarId:c.id,calendarName:c.name,readOnly:true,source:{app:'calendar-feed',id:c.id},label:c.name+' · read only',syncedAt:c.synced});
   }
   if(events.length>=1000)break;
  }
  for(const warning of parsed.warnings)warnings.push(c.name+': '+warning);
  if(events.length>=1000)break;
 }
 return{events,warnings:[...new Set(warnings)],calendars:r.results.map(publicCalendar)};
}
export async function lifePrefs(env,o,b=null){const D=await lifedb(env);if(b){const allowed=['calendar','reminders','continue','activity'];if(!Number.isSafeInteger(b.version)||b.version<0||!Array.isArray(b.hidden)||b.hidden.length>4||b.hidden.some(v=>!allowed.includes(v))||new Set(b.hidden).size!==b.hidden.length)fail(400,'Check the Today settings.');const now=Date.now(),value=JSON.stringify({hidden:b.hidden});const r=b.version===0?await D.prepare(`INSERT INTO ifl_life_prefs(user_id,value,version,modified) SELECT ?1,?2,1,?3 WHERE ${owned} ON CONFLICT DO NOTHING`).bind(o,value,now).run():await D.prepare(`UPDATE ifl_life_prefs SET value=?2,version=version+1,modified=?3 WHERE user_id=?1 AND version=?4 AND ${owned}`).bind(o,value,now,b.version).run();if(!r.meta?.changes)fail(409,'Today settings changed on another device. Reopen to review.');}
 const r=await D.prepare(`SELECT * FROM ifl_life_prefs WHERE user_id=?1 AND ${owned}`).bind(o).first();return{prefs:{hidden:r?JSON.parse(r.value).hidden:[],version:r?.version||0}};
}
export async function exportLife(env,o){const D=await lifedb(env);return{prefs:(await lifePrefs(env,o)).prefs,calendars:(await D.prepare(`SELECT id,name,contents,version,modified,synced,timezone FROM ifl_calendars WHERE user_id=?1 AND ${owned}`).bind(o).all()).results}}
