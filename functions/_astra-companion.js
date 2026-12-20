import {HttpError,hex} from "./_pigeon.js";
import {tablesOnce} from "./_fitness.js";
import {supportsVolcano,usesVolcano} from "./_astra-stream.js";

// Only the rider's own signed-in screens can exchange data. This is deliberately
// separate from Fitness + membership, live spectators and shared activity data.
const invalid=()=>{throw new HttpError(400,"Check the Companion request.");};
function number(n,lo,hi,integer=false){
  if(!Number.isFinite(n)||n<lo||n>hi||integer&&!Number.isInteger(n))invalid();
  return n;
}
// Only the current interval and a single preview, scoped to this rider.
// Ignore unknown fields so workout names, notes and device data stay local.
function workout(f){
  if(!f||!["W","%"].includes(f.unit))invalid();
  const target=n=>number(n,0,f.unit==="W"?32767:1000,true);
  function block(s){
    if(!s||!["warmup","work","rest","cooldown","steady","free"].includes(s.kind))invalid();
    const b={kind:s.kind,secs:number(s.secs,1,86400,true),target:target(s.target)};
    if(s.end!=null)b.end=target(s.end);
    return b;
  }
  const cue=block(f);
  cue.total=number(f.total,1,86400,true);
  cue.step=number(f.step,1,cue.total,true);
  cue.unit=f.unit;
  cue.scale=number(f.scale,50,125,true);
  cue.left=number(f.left,1,cue.secs,true);
  if(f.cad!=null){
    if(!Array.isArray(f.cad)||f.cad.length!==2)invalid();
    cue.cad=[number(f.cad[0],1,300,true),number(f.cad[1],f.cad[0],300,true)];
  }
  if(cue.step<cue.total)cue.next=block(f.next);
  return cue;
}
// Only relative gaps and finite class codes. Never retain a rider identifier,
// display name, activity title, device data or the peer's exact road position.
function pack(g){
  if(!g||!["friends","race","event","team","relay","pace","partner","twin","group","tt","crit","hill","track","qualifier","endurance"].includes(g.mode)
     ||!Array.isArray(g.wheels)||g.wheels.length>4)invalid();
  const count=number(g.count,0,128,true);
  if(g.wheels.length>count)invalid();
  const result={mode:g.mode,count,wheels:g.wheels.map(w=>{
    const rider={gap:number(w?.gap,-5000,5000,true),speed:number(w.speed,0,50)};
    if(["wave","wait","nice","regroup","left","right","hazard","slow","pull","peel","lead","wheel"].includes(w.signal))rider.signal=w.signal;
    return rider;
  })};
  if(g.place!=null)result.place=number(g.place,1,count+1,true);
  if(g.left!=null)result.left=number(g.left,0,3600000,true);
  if(g.gate!=null){
    const {kind,active,metres}=g.gate;
    if(!["Sprint","KOM"].includes(kind))invalid();
    result.gate={kind,active:active===true,metres:number(metres,0,3600000,true)};
  }
  return result;
}

// Virtual club captains are public simulation markers, separate from
// friends' anonymous gaps. No strings, rider IDs, private tracks or commands.
function captains(rows,volcano){
  if(!Array.isArray(rows)||rows.length>42)invalid();
  const seen=new Set();
  return rows.map(row=>{
    if(!Array.isArray(row)||row.length!==9)invalid();
    const [index,wave,edge,s,dir,pick,speed,eta,joined]=row;
    const id=number(index,0,4,true)*64+number(wave,0,63,true);
    number(edge,0,32,true);
    number(pick,0,3,true);
    if(seen.has(id)||edge===24||![1,-1].includes(dir)||!volcano&&usesVolcano(edge,dir,pick))invalid();
    seen.add(id);
    return [index,wave,edge,number(s,0,61000,true),dir,pick,number(speed,0,50),number(eta,0,86400,true),number(joined,0,1,true)];
  });
}

// Earth uses public, numbered branches. Resolve road names on the phone
// from its own course catalogue. Private imports never have branches.
function earth(e){
  if(!Array.isArray(e.options)||e.options.length!==2)invalid();
  // Older ride screens did not send bearings. Pass through just the two
  // relative angles on bundled junctions, never a track or GPS heading.
  if(e.angles!=null&&(!Array.isArray(e.angles)||e.angles.length!==2))invalid();
  return {id:number(e.id,1,99,true),pick:number(e.pick,0,1,true),distance:number(e.distance,0,560000,true),
    ...(e.angles?{angles:e.angles.map(a=>number(a,-Math.PI,Math.PI))}:{}),
    options:e.options.map(o=>({length:number(o?.length,0,100000,true),gain:number(o.gain,0,6000,true),grade:number(o.grade,0,35)}))};
}
// The public junction is already on the display. Only its current estimates
// need to travel to the phone, never the route plan, rider model or power goal.
function homeGuide(guide,frame){
  const count=!frame.volcano&&(frame.edge+frame.dir)%8===0?3:4;
  if(!Array.isArray(guide.options)||guide.options.length>count)invalid();
  const seen=new Set();
  return {minutes:number(guide.minutes,1,1440,true),budget:number(guide.budget,-1440,1440,true),
    options:guide.options.map(exit=>{
      const pick=number(exit?.pick,0,count-1,true);
      if(seen.has(pick))invalid();
      seen.add(pick);
      return {pick,minutes:number(exit.minutes,1,1440,true)};
    })};
}
function frame(f){
  if(!f||![1,-1].includes(f.dir)||!Array.isArray(f.ahead)||f.ahead.length!==41)invalid();
  const volcano=supportsVolcano(f);
  const result={
    ...(f.paths===4?{paths:4}:{}),...(volcano?{volcano:true}:{}),
    dir:f.dir,edge:number(f.edge,0,32,true),pick:number(f.pick,0,3,true),
    seconds:number(f.seconds,0,86410),metres:number(f.metres,0,3600000),
    speed:number(f.speed,0,50),climb:number(f.climb,0,500000),
    remaining:number(f.remaining,0,560000),grade:number(f.grade,-40,40),
    turns:f.turns===true&&f.edge!==24,social:f.social===true,sim:f.sim===true,
    ahead:f.ahead.map(a=>Array.isArray(a)&&a.length===3?
      [number(a[0],-1100,1100),number(a[1],-1100,1100),number(a[2],-500,500)]:invalid())
  };
  if(f.pick===3&&f.edge===24||!volcano&&usesVolcano(f.edge,f.dir,f.pick))invalid();
  for(const [key,max] of [["pwr",5000],["hr",260],["cad",300]])if(f[key]!=null)result[key]=number(f[key],0,max);
  if(f.draftWatts!=null)result.draftWatts=number(f.draftWatts,0,32767,true);
  if(result.social&&f.wheelGap===true)result.wheelGap=true;
  if(f.temperature!=null)result.temperature=number(f.temperature,-80,70,true);
  if(f.headwind!=null)result.headwind=number(f.headwind,-70,70);
  if(f.gear!=null)result.gear=number(f.gear,1,12,true);
  if(result.gear&&f.shifting===true&&f.cue==null)result.shifting=true;
  if(result.edge===24&&f.expedition){
    const j=f.expedition;
    result.expedition={stage:number(j.stage,1,16,true),left:number(j.left,0,550000,true),skyline:j.skyline===true};
  }
  if(f.grip!=null){
    if(!["Dry","Wet","Snow","Ice"].includes(f.grip))invalid();
    result.grip=f.grip;
  }
  if(result.edge!==24)result.s=number(f.s,0,61000);
  else if(f.earth!=null)result.earth=earth(f.earth);
  else if(f.circuit===true&&!result.expedition)result.circuit=true;
  if(f.pack!=null)result.pack=pack(f.pack);
  if(f.homeGuide!=null&&result.turns&&result.paths===4&&
     (!result.pack||["friends","pace","partner","race","twin"].includes(result.pack.mode)))
    result.homeGuide=homeGuide(f.homeGuide,result);
  if(f.clubs!=null&&result.edge!==24&&(!result.pack||result.pack.mode==="friends"))
    result.clubs=captains(f.clubs,volcano);
  if(f.pacing!=null){
    const {remaining,gap,ramp}=f.pacing;
    const pacing={remaining:number(remaining,0,61000,true)};
    if(gap!=null)pacing.gap=number(gap,-86410,86410,true);
    if(ramp!=null)pacing.ramp={grade:number(ramp.grade,0,.4),distance:number(ramp.distance,0,remaining,true)};
    result.pacing=pacing;
  }
  if(f.cue!=null)result.cue=workout(f.cue);
  return JSON.stringify(result);
}
// A lock-screen alert from the ride: its id (the place it's about), what it's
// about, and its words. Words only, capped: never a position, route or rider.
const ALERT_ID=/^(climb|junction):\d{1,7}$/;
const words=(v,n)=>String(v??"").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g," ").trim().slice(0,n);
export function rideAlert(a){
  if(a==null)return null;
  if(typeof a!=="object"||typeof a.id!=="string"||!ALERT_ID.test(a.id)||!["climb","junction"].includes(a.kind)||!a.id.startsWith(a.kind+":"))invalid();
  const title=words(a.title,60),body=words(a.body,200);
  if(!title)invalid();
  return {id:a.id,kind:a.kind,title,body};
}
async function makeAlerts(D){
  await D.prepare(`CREATE TABLE IF NOT EXISTS fs_astra_alerts (owner TEXT PRIMARY KEY, away INTEGER NOT NULL DEFAULT 0,
    last_id TEXT, last_at INTEGER, hour_at INTEGER, hour_n INTEGER NOT NULL DEFAULT 0)`).run();
}
// One alert's turn: the phone's away (its screen off), it's a new one, the
// last was at least ALERT_GAP ago, and fewer than ALERT_HOURLY this hour.
export const ALERT_GAP=30000,ALERT_HOURLY=30;
async function alertDue(D,owner,alert,now){
  await tablesOnce({DB:D},"astra_alerts",makeAlerts);
  const row=await D.prepare(`UPDATE fs_astra_alerts SET last_id=?2,last_at=?3,
      hour_n=CASE WHEN hour_at IS NULL OR hour_at<=?3-3600000 THEN 1 ELSE hour_n+1 END,
      hour_at=CASE WHEN hour_at IS NULL OR hour_at<=?3-3600000 THEN ?3 ELSE hour_at END
    WHERE owner=?1 AND away=1 AND (last_id IS NULL OR last_id<>?2) AND (last_at IS NULL OR last_at<=?3-?4)
      AND (hour_at IS NULL OR hour_at<=?3-3600000 OR hour_n<?5) RETURNING owner`)
    .bind(owner,alert.id,now,ALERT_GAP,ALERT_HOURLY).first();
  return !!row;
}
async function makeDisplay(D){
  await D.batch([
    D.prepare(`CREATE TABLE IF NOT EXISTS fx_astra_display (
      owner TEXT PRIMARY KEY REFERENCES fx_astra_riders(id) ON DELETE CASCADE,
      id TEXT NOT NULL, updated INTEGER NOT NULL, payload TEXT NOT NULL,
      seq INTEGER DEFAULT 0, command TEXT, sent INTEGER)`),
    D.prepare("CREATE INDEX IF NOT EXISTS fx_astra_display_age ON fx_astra_display(updated)")
  ]);
}
// Separate owner namespaces. A verified Astra account never needs an InFlite
// identity. On this channel a phone can choose a junction, never run a trainer.
export async function standaloneCompanion(D,owner,b,now=Date.now()){
  if(!b||typeof b!=="object"||b.action==="command"&&!["turn","earth"].includes(b.kind))invalid();
  if(b.action==="open"||b.action==="update"){
    b={...b,data:{...b.data,shifting:false,social:false}};
  }
  await tablesOnce({DB:D},"astra_display",makeDisplay);
  return display(D,owner,b,now,"fx_astra_display");
}
// `push`, where the account's phones can be sent the ride's alerts
// (functions/_fitpush.js rideAlertPush): called with one when it's due.
export function companion(D,owner,b,now=Date.now(),{push}={}){
  return display(D,owner,b,now,"fs_astra_display",push);
}
async function display(D,owner,b,now,table,push){
  const query=(sql,...params)=>D.prepare(sql).bind(owner,...params);
  // The phone's screen went off (or came back): alerts go to its lock screen
  // only meanwhile. Only the account's own Companion, never the standalone one.
  if(b.action==="away"){
    if(!push)return {};
    await tablesOnce({DB:D},"astra_alerts",makeAlerts);
    await query(`INSERT INTO fs_astra_alerts(owner,away) VALUES(?1,?2) ON CONFLICT(owner) DO UPDATE SET away=?2`,b.away===true?1:0).run();
    return {away:b.away===true};
  }
  const cutoff=now-12000;
  // Pre-ride service check. A current publisher does not establish that a
  // phone is listening. Never fetch its payload or touch pending commands.
  if(b.action==="check"){
    const active=await query(`SELECT 1 FROM ${table} WHERE owner=? AND updated>?`,cutoff).first();
    return {ready:true,sharing:!!active};
  }
  if(b.action==="read"){
    const row=await query(`SELECT id,updated,payload,seq,command,sent FROM ${table} WHERE owner=?`).first();
    if(!row)return {};
    if(row.updated<=cutoff){
      if(row.payload!=="{}")await query(`UPDATE ${table} SET payload='{}',command=NULL WHERE owner=? AND updated<=?`,cutoff).run();
      return {};
    }
    // Null command alone can mean a timeout. Only the rider's explicit
    // acknowledgement clears the send time as well.
    const expired=row.command==null&&row.sent!=null;
    const data=JSON.parse(row.payload);
    // Older Companions can still display the relative profile and telemetry.
    const volcano=supportsVolcano(b);
    if(!volcano)delete data.volcano;
    if((!volcano&&usesVolcano(data.edge,data.dir,data.pick))||(b.paths!==4&&(data.edge>24||data.pick===3))){
      data.edge=24;data.pick=0;data.turns=false;delete data.s;
    }
    if(b.paths!==4||data.edge===24){delete data.clubs;delete data.homeGuide;}
    else if(!volcano){
      if(data.clubs)data.clubs=data.clubs.filter(([,,edge,,dir,pick])=>!usesVolcano(edge,dir,pick));
      if(data.homeGuide&&(data.edge+data.dir)%8===0)
        data.homeGuide.options=data.homeGuide.options.filter(exit=>exit.pick!==3);
    }
    return {id:row.id,age:Math.max(0,now-row.updated),ack:row.seq-Number(row.command!=null||expired),
      ...(expired?{expired:row.seq}:{}),data};
  }
  if(b.action==="open"){
    const id=hex(crypto.getRandomValues(new Uint8Array(16)));
    await D.batch([
      D.prepare(`DELETE FROM ${table} WHERE updated<?`).bind(now-60000),
      query(`INSERT OR REPLACE INTO ${table}(owner,id,updated,payload) VALUES(?,?,?,?)`,id,now,frame(b.data))
    ]);
    return {id};
  }
  if(typeof b.id!=="string"||!/^[a-f0-9]{32}$/.test(b.id))invalid();
  if(b.action==="close"){
    await query(`DELETE FROM ${table} WHERE owner=? AND id=?`,b.id).run();
    return {};
  }
  if(b.action==="update"){
    const seq=number(b.ack??0,0,1e8,true);
    // A queued turn belongs to the junction shown on the phone. If the
    // rider has already crossed or reversed, expire it without an ack.
    const row=await query(`UPDATE ${table} SET updated=?3,payload=?4,
      sent=CASE WHEN seq=?5 AND command IS NOT NULL THEN NULL ELSE sent END,
      command=CASE WHEN seq=?5 OR sent<?6 THEN NULL
        WHEN json_extract(command,'$.kind')='shift' AND (sent<=?3-2200
          OR json_extract(?4,'$.shifting') IS NOT 1
          OR json_extract(?4,'$.gear') IS NOT json_extract(command,'$.gear')) THEN NULL
        WHEN json_extract(command,'$.kind')='turn' AND (
          json_extract(?4,'$.turns')<>1 OR json_extract(?4,'$.edge')<>json_extract(command,'$.edge')
          OR json_extract(?4,'$.dir')<>json_extract(command,'$.dir')) THEN NULL
        WHEN json_extract(command,'$.kind')='earth' AND (
          json_extract(?4,'$.earth.id') IS NOT json_extract(command,'$.junction')
          OR json_extract(?4,'$.earth.distance')>250
          OR json_extract(?4,'$.dir')<>json_extract(command,'$.dir')) THEN NULL
        ELSE command END
      WHERE owner=?1 AND id=?2 RETURNING command,seq,sent`,
      b.id,now,frame(b.data),seq,now-5000).first();
    if(!row)return {closed:true};
    const alert=push&&rideAlert(b.data?.alert);
    if(alert&&await alertDue(D,owner,alert,now))await push(alert).catch(()=>0);
    const command=row.command&&JSON.parse(row.command);
    // The publisher can bound the remaining transit time without comparing
    // device clocks. Keep the existing command shape for older clients.
    return {seq:row.seq,command,...(command?.kind==="shift"?{shiftAgeMs:Math.max(0,now-row.sent)}:{})};
  }
  if(b.action==="command"){
    const {kind}=b;
    if(!["turn","earth","shift","lap","pause","wave","wait","nice","regroup","left","right","hazard","slow"].includes(kind))invalid();
    const cmd={kind};
    if(kind==="shift"){
      cmd.gear=number(b.gear,1,12,true);
      if(![-1,1].includes(b.delta)||cmd.gear+b.delta<1||cmd.gear+b.delta>12)invalid();
      cmd.delta=b.delta;
    }else if(kind==="turn"){
      cmd.edge=number(b.edge,0,32,true);
      if(cmd.edge===24)invalid();
      if(![1,-1].includes(b.dir))invalid();
      cmd.dir=b.dir;
      cmd.pick=number(b.pick,0,3,true);
    }else if(kind==="earth"){
      cmd.junction=number(b.junction,1,99,true);
      if(![1,-1].includes(b.dir))invalid();
      cmd.dir=b.dir;
      cmd.pick=number(b.pick,0,1,true);
    }
    const row=await query(`UPDATE ${table} SET command=?3,seq=seq+1,sent=?4
      WHERE owner=?1 AND id=?2 AND updated>?5 AND (command IS NULL OR sent<?5 OR ?6='pause')
      AND (json_extract(?3,'$.pick') IS NOT 3 OR (json_extract(payload,'$.paths')=4
        AND ((?7+?8)%8<>0 OR json_extract(payload,'$.volcano')=1)))
      AND (?6<>'turn' OR (json_extract(payload,'$.turns')=1 AND json_extract(payload,'$.edge')=?7 AND json_extract(payload,'$.dir')=?8))
      AND (?6<>'earth' OR (json_extract(payload,'$.earth.id')=?9 AND json_extract(payload,'$.earth.distance')<=250
        AND json_extract(payload,'$.dir')=?8))
      AND (?6<>'shift' OR (updated>?4-2200 AND json_extract(payload,'$.shifting')=1
        AND json_extract(payload,'$.gear')=json_extract(?3,'$.gear')))
      AND (?6 IN ('turn','earth','shift','lap','pause') OR json_extract(payload,'$.social')=1) RETURNING seq`,
      b.id,JSON.stringify(cmd),now,now-5000,kind,cmd.edge??null,cmd.dir??null,cmd.junction??null).first();
    if(!row)throw new HttpError(409,"Ride changed or command pending. Try again.");
    return {seq:row.seq};
  }
  invalid();
}
