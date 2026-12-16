// Private cycling twin. Only the rider's own summary figures enter this
// model. The generated rider has no account identity or sensor connection.
import {h} from "./ui.js";
import {pressures} from "./astra-identity.js";
import {criticalPower} from "./rhythm.js";
import {advance,at,clamp,IMPORTED,mix,roadGap,smooth} from "./alpine-course.js";

const day=86400000;
const durations=[5,15,60,120,300,600,1200,3600];
const watts=n=>Number.isFinite(n)&&n>0&&n<=2000?n:0;

// Best efforts describe a power-duration envelope, not a promise that the
// cyclist can achieve every one on the same ride. Prefer the same CP/W' fit
// used in Fitness. Short recordings are anchored to their own average.
function form(key,label,rows,ftp){
  const curve={};
  let mean=0,seconds=0,cadence=0,turning=0,fade=0,long=0;
  for(const {sum} of rows){
    const time=Number.isFinite(sum.moving)?clamp(sum.moving,1,86400):1;
    for(const t of durations)curve[t]=Math.max(curve[t]||0,watts(sum.curve?.[t]));
    const avg=watts(sum.avgPwr);
    if(avg){mean+=avg*time;seconds+=time}
    if(Number.isFinite(sum.avgCad)&&sum.avgCad>=35&&sum.avgCad<=150){
      cadence+=sum.avgCad*time;turning+=time;
    }
    // Compare a late 20-minute effort only to that same ride's best.
    if(watts(sum.late20)&&watts(sum.curve?.[1200])){
      fade+=clamp(1-sum.late20/sum.curve[1200],0,.25);long++;
    }
  }
  const steady=curve[1200]*.95||curve[600]*.91||curve[300]*.84||curve[120]*.73||curve[60]*.6;
  const anchor=Math.max(steady,curve[3600])||mean/seconds||watts(ftp)||175;
  const fit=criticalPower(curve,anchor);
  const cp=clamp(Math.round(fit?.cp??anchor),30,600);
  const capacity=fit?.w??clamp(curve[300]>cp?(curve[300]-cp)*300:cp*75,3000,40000);
  const climb=clamp(curve[300]||cp+capacity/300,cp,cp*1.6);
  const sprint=clamp(curve[5]||curve[15]||cp*2.8,climb,2000);
  return {key,label,count:rows.length,cp,capacity,climb,sprint,
    cadence:turning?Math.round(cadence/turning):85,fade:long?fade/long:.09};
}

export function twinForms(history,ftp,now=Date.now()){
  const rows=(Array.isArray(history)?history:[]).filter(a=>
    a?.sport==="ride"&&!a.sample&&a.sum&&Number.isFinite(a.start)&&a.start>0&&a.start<=now&&
    (watts(a.sum.avgPwr)||durations.some(t=>t>=60&&watts(a.sum.curve?.[t]))))
    .sort((a,b)=>b.start-a.start);
  if(!rows.length)return [form("reference",watts(ftp)?"FTP estimate":"Example rider",[],ftp)];
  const result=[],recent=rows.filter(r=>now-r.start<42*day);
  if(recent.length)result.push(form("recent","Last 42 days",recent));
  const date=new Date(rows[0].start).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"});
  result.push(form("latest","Latest · "+date,[rows[0]]));
  if(rows.length>1){
    result.push(form("best","Best saved efforts",rows));
    const quarters=new Map();
    for(const row of rows){
      const start=new Date(row.start),quarter=Math.floor(start.getMonth()/3);
      const key=start.getFullYear()+"-Q"+(quarter+1);
      if(!quarters.has(key))quarters.set(key,{label:["Jan–Mar","Apr–Jun","Jul–Sep","Oct–Dec"][quarter]+" "+start.getFullYear(),rides:[]});
      quarters.get(key).rides.push(row);
    }
    if(quarters.size>1)for(const [key,{label,rides}] of quarters)result.push(form(key,label,rides));
  }
  return result;
}

function picker(label,options,value,choose){
  const select=h("select",{},options.map(([value,text])=>h("option",{value,text})));
  select.value=value;
  select.onchange=()=>choose(select.value);
  return h("label.rr-field",{},h("span",{text:label}),select);
}
export function tyreSetup(settings,update){
  const field=picker("Virtual tyre pressure",[["0","Auto · load & width"],...pressures.map(n=>[String(n),n+" psi"])],
    String(settings.equal?0:settings.psi||0),value=>{settings.psi=Number(value);update()});
  field.lastChild.disabled=!!settings.equal;
  return field;
}
const selected=(forms,settings)=>forms.find(f=>f.key===settings.twinForm)||forms[0];
export function twinSetup(forms,settings,paused,peer){
  const box=h("div.al-fit"),details=h("small",{role:"status"});
  function describe(f){
    const stats=f.cp+" W steady · "+Math.round(f.sprint)+" W sprint · "+f.cadence+" rpm";
    const basis=f.count?f.count+(f.count===1?" power ride":" power rides"):"No power history available";
    details.textContent=basis+" · Estimated "+stats;
  }
  if(paused&&peer?.id==="twin"){
    box.append(h("strong",{},peer.form.label+" · "+(peer.rideAlong?"Ride together":"Race")),details);
    describe(peer.form);
  }else{
    box.append(picker("Twin form",forms.map(f=>[f.key,f.label]),selected(forms,settings).key,key=>{
      settings.twinForm=key;describe(selected(forms,settings));
    }),details,picker("Twin pace",[["race","Race"],["ride","Ride together"]],settings.twinPace||"race",
      key=>settings.twinPace=key));
    describe(selected(forms,settings));
  }
  return box;
}

export function spawnTwin(state,rider,forms,settings){
  const profile=selected(forms,settings),kit=state.outfit?.[0]===1?2:1;
  const {edge,name,s,dir,pick,speed,surface}=state;
  return {edge,name,s,dir,pick,speed,surface,id:"twin",kit,label:profile.count?"Your twin":profile.label,
    outfit:[kit,...(state.outfit||[]).slice(1)],angle:1.8,metres:state.metres||0,ascent:0,lane:(state.lane??1.41)<0?1:-1,
    form:profile,parts:rider.parts,body:{...rider,cp:profile.cp,capacity:profile.capacity},rideAlong:settings.twinPace==="ride",
    seconds:state.seconds||0,cadence:0,effort:0};
}

// The twin shares the bike, weather, grip and wake model. It makes its own
// effort decisions. Ride together changes only its power, never its position.
export function stepTwin(twin,me,dt,conditions,length){
  if(!(dt>0&&dt<=5))return;
  if(me.edge!==IMPORTED&&twin.dir!==me.dir){
    twin.dir=me.dir;twin.name=me.name;twin.pick=null;
  }
  const {cp,capacity,climb,sprint,cadence,fade}=twin.form;
  const {grade}=at(twin);
  const reserve=twin.reserve??capacity;
  // Long-ride durability and short surge reserve are independent. Only the
  // simulated rider fades, never measured power from a paired trainer.
  const work=(twin.joules||0)/(cp*3600);
  const strength=1-fade*smooth((work-.5)/1.5);
  const target=cp*strength;
  const uphill=smooth(grade/.07);
  const climbPower=Math.min(climb*strength,target+reserve/260);
  let effort=mix(.94*target,climbPower,uphill);
  const gap=roadGap(twin,me);
  const remaining=me.attempt?.valid&&length>0?length-twin.metres:Infinity;
  const attack=!twin.rideAlong&&remaining>0&&remaining<Math.max(8,twin.speed)*16;
  // Ease onto the downwind wheel while chasing. Move out to pass before
  // drawing level, allowing time for a smooth lane change at closing speed.
  const lane=me.lane??1.41,closing=Math.max(0,twin.speed-me.speed);
  const follow=!attack&&gap>2.5+closing&&gap<17;
  const wake=-(twin.crosswind||0)*gap/Math.max(3,twin.speed+(twin.headwind||0));
  twin.targetLane=clamp(lane+(follow?clamp(wake,-1.6,1.6):lane<0?1.25:-1.25),-3.1,3.1);
  if(grade<-.04&&twin.speed>12)effort=0;
  if(twin.rideAlong){
    if(gap!=null)effort=clamp(effort+gap*6+(me.speed-twin.speed)*25,0,climbPower);
    twin.brake=gap!=null&&gap< -6&&closing>.5;
    if(twin.brake)effort=0;
  }else if(attack){
    const toFinish=Math.max(1,remaining/Math.max(4,twin.speed));
    effort=Math.min(sprint*strength,target+reserve/toFinish);
  }
  twin.effort=Math.round(clamp(effort,0,2000));
  twin.cadence=twin.effort?clamp(cadence+19*(effort/cp-1)-9*uphill,36,155):0;
  const ds=advance(twin,dt,{},twin.body,twin.effort,conditions,[me]);
  if(!twin.finish&&remaining>0&&ds>=remaining)twin.finish=twin.seconds+dt*remaining/ds;
  twin.metres+=ds;twin.seconds+=dt;
}
export function twinGap(me,twin,metric){
  if(!twin)return "";
  if(me.attempt?.valid&&(me.attempt.finish||twin.finish)){
    if(!me.attempt.finish)return "Twin finished first";
    if(!twin.finish)return "You finished first";
    const delta=twin.finish-me.attempt.finish;
    if(Math.abs(delta)<.005)return "Dead heat";
    return (delta>0?"You won":"Twin won")+" by "+Math.abs(delta).toFixed(2)+" s";
  }
  const gap=me.attempt?.valid?twin.metres-me.metres:roadGap(me,twin);
  if(gap===null)return "Twin on another road";
  if(Math.abs(gap)<1)return "Alongside twin";
  const d=Math.abs(gap);
  const value=metric?(d>=1000?(d/1000).toFixed(1)+" km":Math.round(d)+" m"):
    (d>=1609?(d/1609.344).toFixed(1)+" mi":Math.round(d/0.9144)+" yd");
  return "Twin "+value+(gap>0?" ahead":" behind");
}
