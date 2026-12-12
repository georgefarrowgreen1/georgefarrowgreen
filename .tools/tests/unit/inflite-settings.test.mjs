import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { changeSettings, settingsRoutes } from "../../../functions/_settings.js";

function fixture() {
  const sql = new DatabaseSync(":memory:");
  for (const table of ["wx_accts", "fx_state"])
    sql.exec("CREATE TABLE "+table+" (user_id TEXT PRIMARY KEY,data TEXT,ver INTEGER,updated INTEGER)");
  const db = {prepare(query) {
    const statement = sql.prepare(query);
    return {bind(...values) {
      return {first:()=>statement.get(...values),run:()=>({meta:statement.run(...values)})};
    }};
  }};
  return {sql,db};
}
test("a default survives explicit overrides, resetting and other account changes",async()=>{
  const {sql,db}=fixture();
  sql.prepare("INSERT INTO wx_accts VALUES (?,?,3,0)").run("alex",JSON.stringify({settings:{wind:"ms",tune:false},places:[{name:"Home"}]}));
  const save = (revision,scope,value,key="wind") => changeSettings(db,"weather","alex",{revision,scope,key,value});
  const before=await changeSettings(db,"weather","alex");
  assert.equal(before.defaults.wind,"ms");
  assert.equal((await save(3,"override","ms")).overrides.wind,"ms");
  const changed=await save(4,"default","kn");
  assert.equal(changed.values.wind,"ms");
  assert.equal(changed.defaults.wind,"kn");
  await assert.rejects(save(4,"default","mph"),{status:409});
  assert.equal((await save(5,"override",null)).values.wind,"kn");
  const last=await save(6,"option",true,"tune");
  assert.deepEqual(last.overrides,{});
  assert.equal(last.options.tune,true);
  assert.equal(JSON.parse(sql.prepare("SELECT data FROM wx_accts").get().data).places[0].name,"Home");
  assert.equal((await changeSettings(db,"weather","sam")).values.wind,"mph");
  for(const key of ["constructor","__proto__","x","units","maps"])await assert.rejects(save(7,"default","mph",key),{status:400});
  await assert.rejects(save(7,"default",null),{status:400});
  sql.close();
});
test("fitness follows region until explicitly chosen, with scoped check-ins and maps", async()=>{
  const {db,sql}=fixture();
  const save=(revision,scope,key,value)=>changeSettings(db,"fitness","user",{revision,scope,key,value});
  const first=await save(0,"override","distance","metric");
  assert.equal(first.defaults.distance,"auto");
  assert.equal((await save(1,"option","ask",false)).options.ask,false);
  assert.equal((await save(2,"option","maps","always")).options.maps,"always");
  assert.equal((await save(3,"override","distance",null)).values.distance,"auto");
  assert.deepEqual(JSON.parse(sql.prepare("SELECT data FROM fx_state").get().data),{prefs:{maps:"always",ask:false}});
  await assert.rejects(save(4,"option","maps",true),{status:400});
  await assert.rejects(save(4,"default","distance","km"),{status:400});
  assert.equal((await save(4,"default","distance","imperial")).values.distance,"imperial");
  assert.deepEqual(Object.keys(settingsRoutes).sort(),["GET settings/fitness","GET settings/weather","PATCH settings/fitness","PATCH settings/weather"]);
  sql.close();
});
