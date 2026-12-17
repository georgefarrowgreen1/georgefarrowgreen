// Ride time to the starting junction, on the original graph only. Imported
// courses, private GPS tracks, expeditions and locked races keep their own rules.
import {circuits,plan,branch,roadId,roads,wrap,left,IMPORTED,fork,clamp} from "./alpine-course.js";
import {createTiming} from "./astra-timing.js";

export const durations=[30,45,60,75,90,120,150,180,240,300,360];
export const efforts=[75,100,125,150,175,200,225,250,275,300,325,350,375,400];
const loop=id=>id!=="free"&&id!=="imported"&&Object.hasOwn(circuits,id);
const minutes=seconds=>Math.max(1,Math.ceil(seconds/60));
const endNode=(edge,dir)=>wrap(edge+(dir===1?1:0));
export function timePlan(id,dir,budget,watts){
  if(!loop(id)||!(dir===1||dir===-1)||!durations.includes(budget)||!efforts.includes(watts))return null;
  return {id,dir,budget,watts,start:endNode(circuits[id].start,-dir)};
}
export function timedLoops(rows,timing,watts,budget){
  const list=[];
  for(const row of rows){
    const choice=timePlan(row.id,row.dir,budget,watts);
    if(!choice)continue;
    const {list:legs}=plan(row.id,row.dir);
    const estimate=minutes(legs.reduce((s,r)=>s+timing(r.id,row.dir,watts),0));
    if(estimate>1440)continue;
    list.push({...row,estimate,choice,spare:budget-estimate});
  }
  // Don't recommend a tight return simply because it fills the last minute.
  // Keep the closest alternatives within reach, including those over budget.
  list.sort((a,b)=>Math.abs(a.spare-5)-Math.abs(b.spare-5)||a.gain-b.gain);
  const pick=list.findIndex(r=>r.spare>=5);
  if(pick>=0)list.unshift(...list.splice(pick,1));
  return list;
}

// At a junction, confirming the planned exit keeps the itinerary. Manual
// detours switch Astra to free ride, whose default is the flat road onward.
// Mirror those rules without moving the bike or changing its power.
export function returnEstimate(st,timing,watts,wind){
  const {edge,dir,s,homePlan:p}=st;
  if(!p||p.arrived!=null||edge===IMPORTED||!roads[edge]||!loop(p.id))return null;
  const first=timing(edge,dir,watts,{from:s,wind});
  const node=endNode(edge,dir),options=[];
  let total=first;
  if(node!==p.start){
    const next=fork(st),route=circuits[st.name];
    // Every exit in a district rejoins at the same node. Calculate the two
    // possible tails once instead of walking the whole loop for each exit.
    let flat=0,planned=0;
    for(let leg=1;leg<8;leg++){
      if(wrap(node+leg*dir)===p.start)break;
      const i=wrap(next.i+leg*dir);
      const seconds=timing(i,dir,watts,{wind});
      flat+=seconds;
      const pick=branch(route,i);
      planned+=pick?timing(roadId(i,pick),dir,watts,{wind}):seconds;
    }
    for(const [pick,r] of next.options.entries()){
      const duration=first+timing(r.id,dir,watts,{wind})+(pick===next.choice?planned:flat);
      if(pick===next.choice)total=duration;
      const eta=minutes(duration);
      if(eta<=1440)options.push({pick,minutes:eta,gain:Math.round(r.gain)});
    }
  }
  const eta=minutes(total);
  if(!(eta<=1440))return null;
  return {minutes:eta,budget:Math.max(-1440,p.budget-Math.floor((st.seconds||0)/60)),options};
}

// A rider can ignore this cue. Never change the selected road simply
// because an estimate moved or a sensor dropped out near the junction.
export function shortcut(st){
  const g=st.homeGuide;
  if(!g||g.budget-g.minutes>=5||!g.options.length||st.edge===IMPORTED||left(st)>400)return;
  let fastest;
  for(const option of g.options)if(!fastest||option.minutes<fastest.minutes)fastest=option;
  const saved=g.minutes-fastest.minutes;
  if(saved<2)return;
  const road=fork(st).options[fastest.pick];
  if(road)return {name:road.name,saved};
}

// Only the small plan is checkpointed. Timing profiles and the derived
// display are local to this ride and rebuilt on resume, never in a frame loop.
export function guideRide(st,rider){
  const p=st.homePlan;
  delete st.homeGuide;
  const verified=p&&timePlan(p.id,p.dir,p.budget,p.watts);
  if(!verified||st.edge===IMPORTED||p.start!==verified.start||
    (p.arrived!=null&&(!Number.isFinite(p.arrived)||p.arrived<0||p.arrived>st.seconds))||
    (p.observed!=null&&(!Number.isFinite(p.observed)||!Number.isFinite(p.average)))){
    delete st.homePlan;
    return null;
  }
  const timing=createTiming(rider);
  let nextRefresh=-1,key="",wind,nextWeather=-1;
  Object.defineProperty(st,"homeGuide",{configurable:true,writable:true,enumerable:false,value:null});
  function update(){
    const id=st.edge+":"+st.dir+":"+st.pick;
    if(id===key&&st.seconds<nextRefresh)return;
    key=id;nextRefresh=st.seconds+1;
    if(st.seconds>=nextWeather){
      wind={...st.conditions};
      nextWeather=st.seconds+30;
    }
    const watts=p.observed>=20?Math.max(10,Math.round(p.average/5)*5):p.watts;
    st.homeGuide=returnEstimate(st,timing,watts,wind);
  }
  update();
  return {
    update,
    step(dt,power,oldEdge,metres){
      if(p.arrived!=null)return;
      if(st.edge!==oldEdge){
        if(endNode(oldEdge,st.dir)===p.start){
          // Crossing the start after turning round is also an arrival.
          const extra=st.dir>0?st.s:roads[st.edge].length-st.s;
          p.arrived=Math.max(0,st.seconds-(metres>0?dt*clamp(extra/metres):0));
          st.homeGuide=null;
          return;
        }
        if(st.edge!==roadId(wrap(st.edge),branch(circuits[p.id],wrap(st.edge))))p.detours=(p.detours||0)+1;
      }
      // A brief sprint or a descent shouldn't rewrite the whole ride. Missing
      // samples leave the recent effort untouched. A real zero counts.
      if(dt>0&&Number.isFinite(power)&&power>=0){
        p.observed=(p.observed||0)+dt;
        const average=p.average??p.watts;
        p.average=average+(Math.min(2000,power)-average)*(1-Math.exp(-dt/60));
      }
      update();
    }
  };
}
