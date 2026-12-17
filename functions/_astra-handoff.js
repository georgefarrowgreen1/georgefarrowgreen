// Only bundled route IDs and direction move between signed-in screens. A
// handoff can never carry location data, a workout, a ride or device settings.
import {tablesOnce} from "./_fitness.js";
import {publicRoute} from "../fitness/astra-preferences.js";
import {HttpError,hex} from "./_pigeon.js";

const lifetime=10*60*1000;
const invalid=()=>{throw new HttpError(400,"Choose an Astra route and direction.");};
const conflict=()=>{throw new HttpError(409,"This handoff changed or expired. Check again.");};
const validID=id=>typeof id==="string"&&/^[a-f0-9]{32}$/.test(id);

// Distinct foreign keys ensure account deletion clears any pending handoff.
function create(D,table,parent){
  return D.batch([
    D.prepare(`CREATE TABLE IF NOT EXISTS ${table} (
      owner TEXT PRIMARY KEY NOT NULL REFERENCES ${parent}(id) ON DELETE CASCADE,
      id TEXT NOT NULL, course TEXT NOT NULL, dir INTEGER NOT NULL, expires INTEGER NOT NULL)`),
    D.prepare(`CREATE INDEX IF NOT EXISTS ${table}_expiry ON ${table}(expires)`)
  ]);
}
const fitnessTable=D=>create(D,"fs_astra_handoff","pg_users");
const separateTable=D=>create(D,"fx_astra_handoff","fx_astra_riders");
export async function handoff(D,owner,b,now=Date.now()){
  await tablesOnce({DB:D},"fitness_handoff",fitnessTable);
  return exchange(D,"fs_astra_handoff",owner,b,now);
}
export async function standaloneHandoff(D,owner,b,now=Date.now()){
  await tablesOnce({DB:D},"astra_handoff",separateTable);
  return exchange(D,"fx_astra_handoff",owner,b,now);
}
async function exchange(D,table,owner,b,now){
  const q=(s,...params)=>D.prepare(s).bind(owner,...params);
  const fields=(...allowed)=>Object.keys(b).every(k=>k==="action"||k==="op"||allowed.includes(k));
  if(b?.action==="read"&&fields()){
    const row=await q(`SELECT id,course,dir,expires FROM ${table} WHERE owner=?`).first();
    if(!row)return {pending:null};
    if(row.expires<=now){
      await q(`DELETE FROM ${table} WHERE owner=? AND expires<=?`,now).run();
      return {pending:null};
    }
    return {pending:{id:row.id,course:row.course,dir:row.dir,remaining:row.expires-now}};
  }
  if(b?.action==="send"&&fields("course","dir","id")){
    const {course,dir,id}=b;
    if(!publicRoute(course)||![-1,1].includes(dir)||id!=null&&!validID(id))invalid();
    const next=hex(crypto.getRandomValues(new Uint8Array(16)));
    // Replace only the exact offer previewed by this sender. Once another
    // screen accepts it, a delayed response cannot bring that offer back.
    const write=id?q(`UPDATE ${table} SET id=?2,course=?3,dir=?4,expires=?5
        WHERE owner=?1 AND id=?6 AND expires>?7 RETURNING id`,next,course,dir,now+lifetime,id,now)
      :q(`INSERT INTO ${table}(owner,id,course,dir,expires) VALUES(?,?,?,?,?)
        ON CONFLICT(owner) DO NOTHING RETURNING id`,next,course,dir,now+lifetime);
    const [,result]=await D.batch([D.prepare(`DELETE FROM ${table} WHERE expires<=?`).bind(now),write]);
    if(!result.results?.length)conflict();
    return {pending:{id:next,course,dir,remaining:lifetime}};
  }
  if(!validID(b?.id)||!fields("id")||!["accept","cancel"].includes(b.action))invalid();
  // Compare and consume in a single statement, even when two screens race.
  const row=await q(`DELETE FROM ${table} WHERE owner=? AND id=? AND expires>? RETURNING course,dir`,b.id,now).first();
  if(!row)conflict();
  return b.action==="accept"?{course:row.course,dir:row.dir}:{pending:null};
}
