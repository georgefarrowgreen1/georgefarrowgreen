// Settings 2. A single compare-and-swap updates both the inherited choice and
// the effective value consumed by existing clients. No copying user profiles.
import { HttpError, pace } from "./_pigeon.js";
import { json, route } from "./_accountapi.js";
import { wxdb, unitsForAccount } from "./_wxpush.js";
import { fitdb } from "./_fitness.js";

export const WEATHER_UNITS = Object.freeze({
  temp: ["c","f"], wind: ["mph","kmh","ms","kn"], precip: ["mm","in"],
  pressure: ["hpa","inhg","mmhg"], clock: ["24","12"]
});
const fields = {weather: WEATHER_UNITS, fitness: {distance:["auto","metric","imperial"]}};
const fail = () => { throw new HttpError(400,"Choose a preference shown in Settings."); };
const conflict = () => { throw new HttpError(409,"Preferences changed on another device. Check the latest values and try again."); };
const read = async (db, app, id) => {
  const r = await db.prepare(app === "weather"
    ? "SELECT data, ver FROM wx_accts WHERE user_id = ?"
    : "SELECT data, ver FROM fx_state WHERE user_id = ?").bind(id).first();
  if (!r) return {ver:0,data:app === "weather" ? {places:[],settings:{},notify:{places:[],brief:null,briefAt:"07:00"}} : {}};
  const data = JSON.parse(r.data);
  if (!data || typeof data!=="object" || Array.isArray(data)) throw new HttpError(409,"Your preferences need to be refreshed.");
  return {ver:r.ver,data};
};

export function snapshot(app, {ver,data}) {
  const defaults = {}, overrides = {}, values = {};
  for (const [key,choices] of Object.entries(fields[app])) {
    const stored = app === "weather" ? data.settings?.[key] : data.prefs?.units;
    const value = choices.includes(stored) ? stored : choices[0];
    values[key] = value;
    const base = data.iflDefaults?.[key];
    defaults[key] = choices.includes(base) ? base : value;
    if (choices.includes(base)) overrides[key] = value;
  }
  return {contract:2,app,revision:ver,defaults,overrides,values,
    options:app === "weather" ? {tune:data.settings?.tune!==false} :
      {ask:data.prefs?.ask!==false, maps:data.prefs?.maps==="always"?"always":"tap"}};
}

export function applySetting(app, record, change) {
  const state = snapshot(app,record), data = {...record.data};
  const {key,value,scope,revision} = change;
  if (!Number.isSafeInteger(revision) || typeof key!=="string" || Object.keys(change).length!==4) fail();
  if (revision!==record.ver) conflict();
  const area = app === "weather" ? "settings" : "prefs";
  const prefs = data[area] = {...data[area]};
  if (scope === "option") {
    if (!Object.hasOwn(state.options,key) || (key === "maps" ? !["tap","always"].includes(value) : typeof value!=="boolean")) fail();
    if (app==="fitness" && (value==="tap" || value===true)) delete prefs[key];
    else prefs[key]=value;
    return data;
  }
  if (!Object.hasOwn(fields[app],key) || !["default","override"].includes(scope)) fail();
  if (!(scope==="override" && value===null) && !fields[app][key].includes(value)) fail();
  // Only overridden keys need a separate default. Also retain explicit
  // overrides equal to today's default when a different default is selected.
  const bases = Object.fromEntries(Object.keys(state.overrides).map(k=>[k,state.defaults[k]]));
  let next=value;
  if (scope==="default" && Object.hasOwn(bases,key)) {
    bases[key]=value; next=state.values[key];
  } else if (scope==="override") {
    if (value===null) {next=state.defaults[key];delete bases[key];}
    else bases[key]=state.defaults[key];
  }
  if (Object.keys(bases).length) data.iflDefaults=bases;
  else delete data.iflDefaults;
  if (app==="weather") prefs[key]=next;
  else if (next==="auto") delete prefs.units;
  else prefs.units=next;
  return data;
}

export async function changeSettings(db, app, id, change) {
  const rec = await read(db,app,id);
  if (!change) return snapshot(app,rec);
  const data=applySetting(app,rec,change);
  const insert = app==="weather"
    ? "INSERT INTO wx_accts (user_id,data,ver,updated) VALUES (?1,?2,1,?3) ON CONFLICT(user_id) DO NOTHING"
    : "INSERT INTO fx_state (user_id,data,ver,updated) VALUES (?1,?2,1,?3) ON CONFLICT(user_id) DO NOTHING";
  const update = app==="weather"
    ? "UPDATE wx_accts SET data=?2, ver=ver+1, updated=?3 WHERE user_id=?1 AND ver=?4"
    : "UPDATE fx_state SET data=?2, ver=ver+1, updated=?3 WHERE user_id=?1 AND ver=?4";
  const args = [id,JSON.stringify(data),Date.now()];
  if (rec.ver) args.push(rec.ver);
  const r = await db.prepare(rec.ver?update:insert).bind(...args).run();
  if (!r.meta?.changes) conflict();
  return snapshot(app,{ver:rec.ver+1,data});
}

export const settingsRoutes = Object.fromEntries(Object.keys(fields).flatMap(app =>
  // (signed in, as the account Settings was opened for: its X-Inflite-Owner; a change from Settings' own page)
  ["GET","PATCH"].map(method => [method+" settings/"+app, route({access:"session",origin:method==="PATCH",guard:({request,user})=>{
    if (request.headers.get("X-Inflite-Owner")!==user.id) throw new HttpError(401,"Your account changed. Reopen Settings.");
  },...(method==="PATCH"?{body:{limit:1024,lazy:true}}:{})}, async ({env,user,readBody})=>{
    const {id}=user;
    let change;
    if (method==="PATCH") {
      await pace(env,"prefs:"+id,120,3600e3);
      change=await readBody();
    }
    const db=await (app==="weather"?wxdb(env):fitdb(env));
    const result=await changeSettings(db,app,id,change);
    if (app==="weather" && change && change.scope!=="option") {
      const current=await read(db,app,id);
      await unitsForAccount(env,id,current.data.settings||{});
    }
    return json({id,...result});
  })])
));
