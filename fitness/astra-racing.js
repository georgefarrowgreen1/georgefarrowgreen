import { beginAttempt, raceGates, raceResult, virtualStandings } from "./astra-expeditions.js";
import { h, icon } from "./ui.js";
import { roadGap, clamp, lineClear } from "./alpine-course.js";
import { distanceOf, duration } from "./astra-deck.js";
import { raceCalls, venueOf, formatName, eventLength, classify, reviews, plans } from "./astra-race-rules.js";

export { raceCalls };
const button=(title,onclick)=>h("button",{type:"button",onclick},title);
const riderName=r=>r.mine?"You":r.name;

// Only bounded, anonymous totals belong in a local recovery checkpoint.
// Starting a new recorder segment clears the rolling power window and
// dropout detectors so a pause can't create an attack or a lost connection.
export function rideAnalysis(ride,cp,sim){
  const totals=ride.analysis??={moving:0,shelter:0,saved:0,front:0,middle:0,back:0,attacks:[]};
  const samples=[];
  let span=0,joules=0,lastAttack,connected,trainerLive=false;
  function effort(dt,seconds,power){
    if(!Number.isFinite(power)||!(cp>0)||dt>.5){
      samples.length=0;span=joules=0;lastAttack=null;
      return;
    }
    samples.push({dt,power});span+=dt;joules+=dt*power;
    while(span>5){
      const first=samples[0],cut=Math.min(span-5,first.dt);
      span-=cut;joules-=cut*first.power;first.dt-=cut;
      if(first.dt<1e-8)samples.shift();
    }
    if(span<4.99999||joules+1e-6<5*cp*1.2)return;
    const watts=Math.round(joules/5);
    // Keep one best five-second window per surge, separated by a recovery.
    if(!lastAttack||seconds-lastAttack.end>10)lastAttack={best:0};
    lastAttack.end=seconds;
    if(watts<=lastAttack.best)return;
    const peak={watts,at:Math.max(0,seconds-5),sim};
    totals.attacks=totals.attacks.filter(p=>p!==lastAttack.peak);
    lastAttack.best=watts;lastAttack.peak=peak;
    totals.attacks.push(peak);
    totals.attacks.sort((a,b)=>b.watts-a.watts);
    totals.attacks.length=Math.min(3,totals.attacks.length);
  }
  return (st,dt,power,peers,link,trainer)=>{
    if(!(dt>0))return;
    effort(dt,st.seconds,power);
    if(dt>5)return;
    if(st.speed>.5){
      totals.moving+=dt;
      if(!st.tt&&st.draft>.005){
        totals.shelter+=dt;
        totals.saved+=(st.draftWatts||0)*dt;
      }
      // Same road, same direction, within 25 m. A nearby switchback or
      // personal ghost must never count as another rider in the group.
      let ahead=false,behind=false;
      if(!st.tt&&peers)for(const other of peers){
        if(other.ghost||other.speed<=.5)continue;
        const gap=roadGap(st,other);
        if(gap==null||Math.abs(gap)>25)continue;
        if(gap>0)ahead=true;
        else behind=true;
        if(ahead&&behind)break;
      }
      if(ahead||behind)totals[ahead?behind?"middle":"back":"front"]+=dt;
    }
    if(link){
      const net=totals.link??={lost:0,offline:0,samples:0,rtt:0};
      const up=link.transport==="live"||link.transport==="fallback";
      if(up&&Number.isFinite(link.rtt)){net.rtt+=dt*link.rtt;net.samples+=dt;}
      if(connected&&!up){net.lost++;connected=false;}
      if(up)connected=true;
      if(connected===false)net.offline+=dt;
    }
    if(trainer){
      const radio=totals.trainer??={lost:0};
      if(trainerLive&&!trainer.fresh)radio.lost++;
      trainerLive=trainer.fresh;
      if(Number.isFinite(trainer.reply))radio.reply=Math.round(trainer.reply);
      if(Number.isFinite(trainer.rate))radio.rate=trainer.rate;
    }
  };
}

export function analysisPanel(stats,replay){
  if(!stats)return;
  const {link,trainer,attacks,front,middle,back,moving,shelter,saved}=stats;
  const together=front+middle+back;
  if(!together&&!shelter&&!attacks.length&&!link&&!trainer)return;
  const time=t=>t<.5?"<1 s":t<59.5?Math.round(t)+" s":duration(t);
  const value=(label,text)=>h("div",{},h("dt",{},label),h("dd",{},text));
  const gaps=n=>n===1?"1 interruption":n+" interruptions";
  return h("section.rr-panel.as-analysis",{},
    h("h3",{},icon("trend",19),"Ride analysis"),
    (together>0||shelter>0)&&h("div.as-draft-total",{},
      h("dl",{},value("In the draft",shelter?time(shelter):"0 s"),
        value("Est. work saved",saved&&saved<100?"<0.1 kJ":(saved/1000).toFixed(1)+" kJ")),
      h("small",{},Math.round(100*shelter/moving)+"% of moving time · Estimated at your speed")),
    together>0&&h("div",{},h("strong",{},"Group position"),
      h("div.as-pack-bar",{"aria-hidden":"true"},[front,middle,back].map(t=>h("i",{vars:{"--share":String(t/together)}}))),
      h("dl",{},[["Front",front],["Middle",middle],["Back",back]].map(([label,t])=>value(label,t?time(t):"0 s"))),
      h("small",{},"Time with other riders within 25 m on the same road")),
    attacks.length>0&&h("div.as-efforts",{},h("strong",{},"Strongest attacks"),
      h("small",{},"Best 5 seconds at 120% of threshold or more"),
      attacks.map(p=>{
        const line=[h("span",{},duration(p.at),p.sim?" · Simulated":""),h("b",{},p.watts+" W")];
        if(!replay)return h("div",{},line);
        const play=button([...line,icon("chev",15)],()=>replay(p.at));
        play.setAttribute("aria-label","Replay "+(p.sim?"simulated ":"")+"attack at "+duration(p.at)+" · "+p.watts+" watts");
        return play;
      })),
    (link||trainer)&&h("details",{},h("summary",{},"Connections"),
      link&&h("div",{},h("strong",{},"Group connection"),
        h("small",{},link.samples?Math.round(link.rtt/link.samples)+" ms average round trip · "+gaps(link.lost)+
          (link.offline?" · "+time(link.offline)+" offline":""):"No connection timing available")),
      trainer&&h("div",{},h("strong",{},"Smart trainer"),
        h("small",{},[Number.isFinite(trainer.rate)&&"Last rate "+trainer.rate.toFixed(1)+" Hz",
          Number.isFinite(trainer.reply)&&"Last control reply "+trainer.reply+" ms",gaps(trainer.lost)].filter(Boolean).join(" · "))),
      h("small",{},"Connection details stay on this device.")));
}
const ms=value=>[Math.floor(value/60000),String(Math.floor(value%60000/1000)).padStart(2,"0")+"."+String(value%1000).padStart(3,"0")].join(":");

// Single closed course, repeated by the integrator. Use a rounded rectangle
// with equal tangents at the line and scale actual chord lengths to the lap.
export function raceCourse(entry){
  const venue=venueOf(entry?.kind);
  if(!venue)return null;
  const oval=entry.kind!=="crit", radius=oval?22:41;
  const straight=oval?55:310,side=oval?0:160;
  const xy=[];
  for(let corner=0;corner<4;corner++){
    const a=corner*Math.PI/2;
    const x=[straight,0,0,straight][corner],z=[side,side,0,0][corner];
    const arc=48;
    for(let k=0;k<=arc;k++){
      const angle=a+k*Math.PI/(2*arc);
      // An oval has no straight between its two adjacent quarter turns.
      if(!k&&oval&&corner===2)continue;
      xy.push([x+radius*Math.cos(angle),z+radius*Math.sin(angle)]);
    }
    const run=corner%2?side:straight;
    for(let k=1;k<Math.ceil(run/3);k++){
      const d=k*run/Math.ceil(run/3);
      xy.push([x-radius*Math.sin(a)-d*Math.cos(a),z+radius*Math.cos(a)-d*Math.sin(a)]);
    }
  }
  if(!oval)xy.push(xy[0]);
  else xy[xy.length-1]=xy[0];
  // Start halfway down a straight. The finish lies at the same location.
  const mid=xy.findIndex(([x,z])=>z===side+radius&&x<=straight/2);
  const lap=[...xy.slice(mid,-1),...xy.slice(0,mid+1)];
  const scale=venue.lap/lap.slice(1).reduce((d,[x,z],i)=>d+Math.hypot(x-lap[i][0],z-lap[i][1]),0);
  const line=lap.map(([x,z])=>[x*scale,16,z*scale]);
  return {name:venue.name,code:venue.code,kind:venue.laps+" × "+venue.lap+" m",loop:true,line};
}
export function raceSetup(st,event,manual){
  if(!event)return;
  st.tt=event.kind==="tt"||event.kind==="qualifier";
  st.raceGoal=eventLength(event.kind,Math.round(distanceOf(event.course)));
  st.raceRoom=true;
  if(event.series&&(st.progress??0)<st.raceGoal)st.raceSensor=(st.raceSensor??true)&&!manual;
  if(!st.metres&&event.grid){
    st.lane=st.targetLane=[0,-1.12,1.12,-2.24,2.24][(event.grid-1)%5];
  }
}
export function raceProgress(st,event,manual,input={},powerAge=0,firstAge=powerAge){
  if(!event)return;
  // Report no measured values. Loss of actual power for more than ten
  // seconds moves a series ride to the open classification for the round.
  // Like the server, lock classification once the line has been crossed.
  if(event.series&&(st.progress??0)<st.raceGoal){
    const measured=Number.isFinite(input.pwr);
    const latest=measured?Math.max(0,st.seconds-powerAge):0;
    const last=st.lastRacePower??latest;
    const gap=st.seconds-(measured?firstAge:0)-last;
    if(manual||gap>10+1e-9)st.raceSensor=false;
    st.lastRacePower=Math.max(last,latest);
  }
  const timed=event.series||venueOf(event.kind)||["tt","hill","endurance"].includes(event.kind);
  const cap=timed?st.raceGoal+200:Math.round(distanceOf(event.course));
  st.progress=Math.min(cap,Math.floor(st.metres));
}
export function raceHUD(st,event,fallback){
  if(!event||event.kind==="group"||event.kind==="relay")return fallback;
  const venue=venueOf(event.kind);
  const left=st.raceGoal-st.metres;
  const lap=venue?Math.min(venue.laps,1+Math.floor(st.metres/venue.lap)):null;
  const prefix=event.series&&!st.raceSensor?"Open · ":"";
  if(left<=0)return prefix+"Finish · "+formatName(event.kind);
  return prefix+(venue?"Lap "+lap+"/"+venue.laps+" · ":st.tt?"Solo TT · ":"")+
    (left>1000?(left/1000).toFixed(1)+" km":Math.ceil(left)+" m")+" to go";
}

// Tactical buttons only choose a line. The rider still supplies every watt.
// Avoid the nearest overlapping wheel when moving across the road.
export function pickLine(st,peers,action){
  const near=peers.filter(p=>!p.ghost).map(p=>({lane:p.lane??0,gap:roadGap(st,p),closing:st.speed-p.speed,
    eligible:st.virtualFormat!=="team"||p.team===0&&!p.finish}))
    .filter(p=>p.gap!=null&&Number.isFinite(p.gap));
  const lane=st.lane??0;
  const wind=st.crosswind||0;
  const shelter=gap=>clamp(-wind*gap/Math.max(3,st.speed+(st.headwind||0)),-1.45,1.45);
  const wheels=near.filter(p=>p.eligible&&p.gap>=1.9&&p.gap<14).sort((a,b)=>a.gap-b.gap);
  const free=x=>lineClear(lane,x,near);
  if(action==="wheel")return wheels.map(w=>clamp(w.lane+shelter(w.gap),-3,3)).find(free)??null;
  const side=Math.abs(wind)>.2?Math.sign(wind):lane>0?-1:1;
  const target=action==="peel"?lane+side*1.45:
    action==="lead"&&wheels.length?wheels[0].lane-side*1.15:-shelter(2.2);
  return [target,lane+side,lane-side].map(x=>clamp(x,-3,3)).find(free)??null;
}
export function tactics(st,nearby,notice){
  return h("div",{},[["wheel","Take wheel"],["pull","Pull"],["peel","Peel off"],["lead","Lead out"]].map(([key,title])=>
    button(title,()=>{
      const line=pickLine(st,nearby(),key);
      if(line==null)return notice(key==="wheel"?"No clear wheel nearby":"Hold your line");
      st.targetLane=line;
      if(st.raceRoom)st.gesture=key;
      notice(raceCalls[key]);
    })));
}

export function finishStrip(rows){
  const ranked=classify(rows);
  const close=ranked.filter(r=>r.gap<=1000);
  if(close.length<2)return null;
  return h("div.ax-photo",{},h("b",{},"Close finish · estimated gaps"),close.map(r=>
    h("div",{vars:{"--gap":r.gap/10+"%"}},h("span",{},riderName(r)),h("i"),h("span",{},"+"+r.gap+" ms"))));
}
function captainPanel(event,rows,now,plan,update){
  if(!event.series)return;
  const self=rows.find(r=>r.mine);
  const active=event.start>now-12*3600000;
  const lead=!!self?.captain&&active;
  if(!lead&&(!event.mine||!active)&&!plan)return;
  const play=h("select",{"aria-label":"Team plan"},h("option",{value:""},"No plan"),
    Object.entries(plans).map(([key,text])=>h("option",{value:key},text)));
  play.value=self?.strategy||"";
  return h("div",{},
    plan&&h("p",{},h("b",{},teamName(self.team)+" · "),plan),
    lead&&h("details.ax-tour",{},h("summary",{},teamName(self.team)+" · Set team plan"),
      h("small",{},"Only your team sees this round’s plan."),play,
      button("Share with team",()=>update("plan",{action:play.value}))),
    !!event.mine&&active&&h("details.ax-tour",{},h("summary",{},"Manage captains"),
      h("small",{},"A captain sets tactics for their team. Changes apply across all four rounds and clear the previous captain’s plans."),
      [1,2].map(team=>{
        const members=rows.filter(r=>r.team===team);
        if(!members.length)return null;
        const select=h("select",{"aria-label":teamName(team)+" captain"},
          h("option",{value:""},"No captain"),members.map(r=>h("option",{value:r.id},riderName(r))));
        select.value=members.find(r=>r.captain)?.id||"";
        return h("div.ax-event",{},h("b",{},teamName(team)),select,
          button("Set "+teamName(team)+" captain",()=>update("captain",{team,rider:select.value||null})));
      })));
}
export function finishReview(api,event){
  const target=h("div"),status=h("small",{role:"status"});
  let revision=0;
  async function load(op,params){
    const turn=++revision;
    status.textContent="Checking results…";
    try{
      if(op)await api(op,{id:event.id,...params});
      const {rows,now,plan}=await api("results",{id:event.id});
      if(turn!==revision)return;
      status.textContent="";
      if(op)status.textContent=op==="plan"?"Team plan updated":op==="captain"?"Captain updated":"Decision saved";
      const ranked=classify(rows),me=ranked.find(r=>r.mine);
      const finish=rows.filter(r=>r.finish!=null);
      const steward=event.mine&&event.kind!=="group"&&finish.length>0&&h("details.ax-tour",{},
        h("summary",{},"Review finishes"),
        finish.map(r=>{
          const select=h("select",{"aria-label":"Decision for "+riderName(r)},h("option",{value:""},"Classified"),
            Object.entries(reviews).map(([k,v])=>h("option",{value:k},v)));
          select.value=r.ruling||"";
          return h("div.ax-event",{},h("b",{},riderName(r)),select,
            button("Apply decision",()=>load("ruling",{rider:r.id,reason:select.value})));
        }));
      // Individual classifications earn a podium; team events are decided by team times.
      const steps=!["group","relay","team"].includes(event.kind)&&podiumCard(formatName(event.kind),podium(ranked,r=>r.mine),r=>ms(r.finish));
      target.replaceChildren(h("strong",{},event.title+(event.kind!=="group"&&me?" · P"+me.place:"")),
        steps||"",standings(event,rows),...(event.kind==="group"?[]:[
          captainPanel(event,rows,now,plan,load)||"",finishStrip(rows)||"",steward||"",h("small",{},event.series?"Power source reported by the rider’s device.":"Open event · includes simulated rides.")
        ]));
    }catch(error){if(turn===revision)status.textContent=error.message||"Try refreshing the results.";}
  }
  load();
  return h("div.ax-meet",{},status,target,button("Refresh results",()=>load()));
}
export function raceRows(event,rows){
  const grid=event.series&&!rows.some(r=>r.metres>0);
  const ranked=classify(rows),unclassified=rows.filter(r=>r.finish==null||r.ruling||r.sensor===0)
    .sort((a,b)=>grid?a.grid-b.grid:b.metres-a.metres);
  return [...ranked,...unclassified].map(r=>{
    const label=event.kind==="group"?"":r.ruling?"Excluded":r.sensor===0?"Open":
      r.place?"P"+r.place:grid?"Grid "+r.grid:"";
    const value=r.ruling?reviews[r.ruling]:r.finish!=null?ms(r.finish):(r.metres/1000).toFixed(2)+" km";
    return {r,label,value};
  });
}

const teamName=t=>t===1?"Jade":"Coral";
export function relayStart(rows,me){
  let slot=me.relaySlot;
  if(!slot){
    // Older servers return the visible board only.
    const team=rows.filter(r=>r.team===me.team),index=team.indexOf(me);
    slot=index===0?"first":index!==1?"full":team[0].finish==null?"waiting":"second";
  }
  if(slot==="first")return {leg:0,message:""};
  if(slot==="second")return {leg:1,message:""};
  return {leg:null,message:slot==="waiting"?"Waiting for the first leg":"Both legs are filled"};
}
export function teamTimes(kind,rows){
  return [1,2].map(team=>{
    const members=rows.filter(p=>p.team===team&&!p.ruling);
    const finished=members.filter(m=>m.finish!=null).sort((a,b)=>a.finish-b.finish);
    const time=finished[1]?.finish;
    return {team,count:members.length,time,metres:kind==="relay"?members.reduce((n,p)=>n+p.metres,0):
      members.map(m=>m.metres).sort((a,b)=>b-a)[1]||0};
  }).sort((a,b)=>(a.time??Infinity)-(b.time??Infinity)||b.metres-a.metres);
}
export function standings(event,rows){
  const teams=["relay","team"].includes(event.kind);
  const row=(label,value,detail="",mine=false)=>h("div.ax-split",{"data-self":mine?"yes":null},
    h("div",{},h("strong",{},label),detail&&h("small",{},detail)),h("span",{},value));
  return h("div.ax-results",{},
    teams&&teamTimes(event.kind,rows).map(t=>row(teamName(t.team)+" · "+t.count,
      t.time==null?(t.metres/1000).toFixed(2)+" km":ms(t.time))),
    raceRows(event,rows).map(({r,label,value})=>row([label,riderName(r)].filter(Boolean).join(" · "),value,
      [(teams||event.series)&&teamName(r.team),r.captain?"Captain":""].filter(Boolean).join(" · "),r.mine)));
}
export function championshipView(api,entry){
  const target=h("div"),status=h("small",{role:"status"});
  let revision=0;
  async function load(){
    const turn=++revision;
    status.textContent="Checking championship…";
    try{
      const {ranking,teamTotals,rounds}=await api("championship",{id:entry.id});
      if(turn!==revision)return;
      status.textContent="";
      target.replaceChildren(h("h4",{},"Championship standings"),
        h("div.ax-leaders",{},teamTotals.map((pts,i)=>h("div",{},h("small",{},teamName(i+1)),h("strong",{},pts+" pts")))),
        h("details.ax-tour",{},h("summary",{},"Points & divisions"),
          h("p",{},"After qualifying, stages score 20, 15, 12, 10, 8, 6, 4, 3, 2, then 1 point. Ties go to most wins, then qualifying time. Each team’s best two score per stage."),
          h("p",{},"Start in Club. With four or more finishers the top quarter move up and the bottom quarter move down between Sport, Club and Elite. Ties across a cut stay put.")),
        ranking.length?h("div.ax-results",{},ranking.map(r=>h("div.ax-split",{"data-self":r.mine?"yes":null},
          h("div",{},h("b",{},r.rank+" · "+riderName(r)),h("small",{},teamName(r.team)+" · "+r.division+
            (r.change>0?" ↑ Promoted":r.change<0?" ↓ Relegated":""))),
          h("strong",{},r.points+" pts")))):h("small",{},"Awaiting the first classified result."),
        rounds.map(r=>{
          const item=h("details.ax-tour",{},h("summary",{},formatName(r.kind),h("span",{},new Date(r.start).toLocaleDateString())));
          item.ontoggle=()=>{if(item.open&&item.childElementCount===1)item.append(finishReview(api,r));};
          return item;
        }));
    }catch(error){if(turn===revision)status.textContent=error.message||"Try refreshing the table.";}
  }
  load();
  return h("div.ax-meet",{},status,target,button("Refresh standings",load));
}

// Only the joined club can offer a wheel. Live friends and other cyclists
// still reserve their lines. Keep the rider on the correct side of the road.
export function clubLine(st,pack,traffic,action){
  const lane=st.lane??1.41;
  const near=[];
  for(const r of traffic){
    if(r.ghost)continue;
    const gap=roadGap(st,r);
    if(gap==null)continue;
    near.push({lane:r.lane??1.41,targetLane:r.targetLane,closing:st.speed-r.speed,gap,r});
  }
  const free=x=>lineClear(lane,x,near);
  if(action==="wheel"){
    const slope=(st.crosswind||0)/Math.max(3,st.speed+(st.headwind||0));
    return near.filter(w=>pack.includes(w.r)&&w.gap>=2&&w.gap<14).sort((a,b)=>a.gap-b.gap)
      .map(w=>clamp(w.lane-slope*w.gap,.52,3.08)).find(free)??null;
  }
  const lines=action==="peel"&&lane<1.8?[3.08,2.58,.52]:[.52,3.08,1.02];
  return lines.find(x=>(action!=="peel"||Math.abs(lane-x)>.85)&&free(x))??null;
}

export function clubTurns(st,traffic,notice,nearby,release){
  const text=h("small");
  function ride(action){
    const line=clubLine(st,traffic.shelter,nearby(),action);
    if(line==null)return notice(action==="wheel"?"No clear club wheel nearby":"Hold your line · opening needed");
    if(!traffic.turn(action,Math.sign(line-(st.lane??1.41))))return notice("Move closer to the front of the group");
    release();
    st.targetLane=line;
    notice(action==="peel"?"Ease off and let the next rider through":action==="pull"?"Move past the front wheel to start your pull":"Hold this wheel at your own pace");
    update();
  }
  const pull=button("Take a pull",()=>ride(traffic.rotation?.state==="lead"?"peel":"pull"));
  const wheel=button("Take wheel",()=>ride("wheel"));
  const el=h("div.ar-views",{role:"group","aria-label":"Club rotation"},pull,wheel);
  function update(){
    const a=traffic.rotation;
    text.hidden=el.hidden=!a;
    if(!a)return;
    const leading=a.state==="lead";
    pull.textContent=leading?"Peel off":a.state==="advance"?"Moving up":"Take a pull";
    pull.disabled=!leading&&a.state!=="wheel";
    wheel.disabled=leading||a.state==="peel";
    const handover=traffic.shelter.find(r=>r.gesture==="peel");
    const hint=leading?Math.floor(a.seconds)+" s on the front · Peel off when ready":
      a.state==="peel"?"Ease off to let the group through":
      a.state==="drop"?"Take a wheel to drop back in":
      a.state==="advance"?"Pass the leader under your own power":
      handover?handover.label+" is peeling off":"Take a pull or stay in the draft";
    const message=hint+(a.pulls?" · "+a.pulls+(a.pulls===1?" turn":" turns"):"");
    if(text.textContent!==message)text.textContent=message;
  }
  return {text,el,update};
}

const races={
  road:["Road race","First across the finish line wins."],
  points:["Points race","Three sprints award 5, 3, 2 and 1 points. Double points at the finish."],
  mountain:["Mountains competition","Each climbing checkpoint awards 5, 3, 2 and 1 points. Finish order breaks ties."],
  team:["Team time trial","Seven teams of three. Only teammates give draft. Your third rider sets the time."]
};

export function virtualFormat(st,book){
  const run=beginAttempt(st);
  if(!run.valid){
    delete st.virtualFormat;
    return h("small",{},"Choose a full route from the start in the forward direction for scored virtual races.");
  }
  const climbing=raceGates({...st,virtualFormat:"mountain"}).length;
  const menu=Object.keys(races).filter(key=>key!=="mountain"||climbing);
  const select=h("select",{"aria-label":"Race format"},menu.map(key=>h("option",{value:key,text:races[key][0]})));
  const text=h("small");
  select.value=menu.includes(st.virtualFormat)?st.virtualFormat:"road";
  function change(){
    if(select.value==="road")delete st.virtualFormat;
    else st.virtualFormat=select.value;
    const result=book.virtualResults?.[select.value];
    const last=result?" · Last result P"+result.position+" · "+(result.points==null?duration(result.seconds):result.points+" pts"):"";
    text.textContent=races[select.value][1]+last;
  }
  select.addEventListener("change",change);
  change();
  return h("label.rr-field",{},h("span",{},"Race format"),select,text);
}

export function virtualPosition(st,peers){
  if(st.attempt?.valid&&st.virtualFormat==="team"){
    const gaps=peers.filter(r=>r.team===0&&!r.finish).map(r=>r.metres-st.metres);
    return "Team Astra · "+(Math.min(...gaps)<-7?"Regroup":Math.max(...gaps)>7?"Close gap":"Together");
  }
  if(st.attempt?.valid&&(st.virtualFormat==="points"||st.virtualFormat==="mountain")){
    const ranked=virtualStandings(st.virtualFormat,raceResult(st,peers));
    return ranked.find(r=>r.id===0).points+" pts";
  }
  return "P"+(1+peers.filter(q=>q.metres>st.metres).length)+" / "+(peers.length+1);
}

// The top three of a finished classification, and where you placed. Only riders and teams the
// result already ranks: nothing is filled in for an empty step. Places come from the ranking itself
// (a shared place stays shared), or from its order when it gives none.
export function podium(ranked,mine=r=>r.id===0){
  const placed=ranked.map((r,i)=>({...r,place:r.place??i+1}));
  const you=placed.find(mine),top=placed.slice(0,3);
  // A dead heat can run past the third step. When you share its place you stand on it, rather than
  // reading "You finished 3rd" under a third step that names someone else.
  if(you&&top.length===3&&!top.includes(you)&&you.place===top[2].place)top[2]=you;
  return {top:top.map(r=>({...r,mine:!!mine(r)})),place:you?.place??null,total:placed.length};
}
export const ordinal=n=>n+(n%100>=11&&n%100<=13?"th":["th","st","nd","rd"][n%10]||"th");
// A finish moment: the top three on podium steps that grow in, and your own place beneath.
export function podiumCard(title,{top,place,total},value,{team=false,provisional=false}={}){
  if(!top.length)return null;
  const steps=h("ol.ax-steps",{},top.map(r=>h("li",{"data-place":String(r.place),"data-self":r.mine?"yes":null,
    "aria-label":ordinal(r.place)+", "+(r.mine&&!team?"you":r.name)+", "+value(r)},
    h("span.ax-step-name",{"aria-hidden":"true"},r.mine&&!team?"You":r.name),
    h("small",{"aria-hidden":"true"},value(r)),
    h("i.ax-step",{"aria-hidden":"true"},h("b",{},String(r.place))))));
  const you=place==null?null:(team?"Your team finished ":"You finished ")+ordinal(place)+(total>1?" of "+total:"");
  return h("section.ax-podium",{"aria-label":title+" podium"},
    h("strong",{},title+(provisional?" · Provisional":"")),steps,
    you&&h("p.ax-you",{},you));
}

export function virtualFinish(st,peers){
  const format=st.virtualFormat;
  if(!st.attempt?.finish||!st.attempt.valid||!format||!Object.hasOwn(races,format))return;
  const rows=raceResult(st,peers),ranked=virtualStandings(format,rows);
  const provisional=rows.some(r=>!r.seconds);
  const team=format==="team";
  const value=r=>!team?r.points+" pts":r.seconds?duration(r.seconds):r.finished+"/3 finished";
  // A team without three finishers has no time and no place yet.
  const placed=team?ranked.filter(r=>r.seconds):ranked;
  return h("div.ax-finish",{},
    // "of 7" counts every team in the trial, not only those with a time so far.
    podiumCard(races[format][0],{...podium(placed),total:ranked.length},value,{team,provisional})||h("strong",{},races[format][0]+(provisional?" · Provisional":"")),
    ranked.map((r,i)=>(i>=3&&!r.id||team&&!r.seconds&&!r.id)&&h("div.ax-split",{},
      h("b",{},(!team||r.seconds?i+1+". ":"")+r.name),h("span",{},value(r)))),
    provisional&&h("small",{},"The final result is calculated on save. See it in Race format on your next ride."));
}
