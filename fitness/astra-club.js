import {h,svg,icon} from "./ui.js";
import {panorama,courseList,duration,titleOf} from "./astra-deck.js";
import {drawMap} from "./alpine-land.js";
import {roadGap,clamp,at,travel,roads,fork,left,IMPORTED,earthJunction} from "./alpine-course.js";
import {earthLabels} from "./astra-earth-data.js";

import {formats,formatName,venueOf,eligibleCourse,eventLength,raceCalls} from "./astra-race-rules.js";
import {championshipView,finishReview} from "./astra-racing.js";
export {standings,teamTimes} from "./astra-racing.js";
export const astraAPI=owner=>async(op,params={})=>{
  const res=await fetch("/api/fitness/astra",{method:"POST",headers:{"Content-Type":"application/json",
    "X-Inflite-Route-Owner":owner},body:JSON.stringify({op,...params}),signal:AbortSignal.timeout(8500)});
  const data=await res.json();
  if(!res.ok)throw Error(data.error||"Astra is offline.");
  return data;
};
const button=(label,onclick)=>h("button",{type:"button",onclick},label);
const field=(name,node)=>h("label.rr-field",{},h("span",{},name),node);
const options=items=>h("select",{},items.map(([value,label])=>h("option",{value},label)));
const issue=(node,e)=>node.textContent=e.message||"Reconnect and try again.";
const teamName=t=>t===1?"Jade":"Coral";
export function eventBrowser(api,current,enter){
  const root=h("div"),status=h("small",{role:"status"}),list=h("div");
  root.append(status,list);
  let serial=0;
  async function load(op="events",params){
    const tick=++serial;
    status.textContent="Loading…";
    try{
      if(op!=="events")await api(op,params);
      const {events,clubs,now,series=[]}=await api("events");
      if(!current()||tick!==serial)return;
      status.textContent="";
      const course=options(courseList()),courseField=field("Course",course),kind=options(Object.entries(formats)),title=h("input",{placeholder:"Sunday spin",maxLength:60});
      const start=h("input",{type:"datetime-local",value:new Date(now-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16)});
      const scope=options([["friends","Mutual friends"],...clubs.map(c=>[c.id,"Club · "+c.name]),["public","Public · Fitness +"]]);
      const description=h("small");
      const explain=()=>{
        const k=kind.value,venue=venueOf(k),picked=course.value;
        courseField.hidden=!!venue||k==="series";
        course.replaceChildren(...courseList().filter(([id])=>eligibleCourse(k,id)).map(([value,label])=>h("option",{value},label)));
        if(Array.from(course.options).some(o=>o.value===picked))course.value=picked;
        description.textContent=venue?venue.name+" · "+venue.laps+" laps × "+venue.lap+" m. Equal equipment.":({
          team:"Second rider across the line sets the team time.",relay:"Two riders per team. The second starts after the first reaches halfway.",
          group:"Optional group assistance. No racing results.",race:"First over the line. Equal equipment.",
          tt:"Solo against the clock. Drafting off.",hill:"One ascent to the summit.",endurance:"Long courses · equal equipment.",
          series:"Four daily rounds · qualifying, criterium, hill climb and road race. A power sensor is needed to score."
        })[k];
      };
      kind.onchange=explain;explain();
      const create=h("details.ax-tour",{},h("summary",{},"Schedule a ride"),field("Title",title),courseField,
        field("Start",start),field("Format",kind),description,field("Audience",scope),
        button("Create event",()=>load("create",{title:title.value.trim()||formats[kind.value],course:kind.value==="series"?"lake":course.value,
          start:Math.max(now,Date.parse(start.value)),kind:kind.value,scope:scope.value.length===32?"club":scope.value,club:scope.value})));
      const filter=options([["","All events"],["mine","Joined"],...clubs.map(c=>[c.id,"Club · "+c.name])]);
      const cards=h("div");
      filter.onchange=()=>cards.replaceChildren(...events.filter(e=>!filter.value||(filter.value==="mine"?e.team:e.club===filter.value)).map(render));
      filter.onchange();
      const championships=series.map(s=>{
        const node=h("details.ax-tour",{},h("summary",{},s.title,h("small",{},"Standings")));
        node.ontoggle=()=>{
          if(!node.open||node.childElementCount>1)return;
          node.append(championshipView(api,s));
          if(s.team)node.append(button("Leave championship",()=>{
            if(confirm("Leave all rounds and remove your results?"))load("exit",{id:s.id});
          }));
          if(s.mine)node.append(button("Cancel championship",()=>{
            if(confirm("Cancel all four rounds and remove their results?"))load("cancel",{id:s.id});
          }));
        };
        return node;
      });
      list.replaceChildren(h("h4",{},"Clubhouse"),create,...(series.length?[h("h4",{},"Championships"),...championships]:[]),
        field("Calendar",filter),button("Refresh events",()=>load()),cards);
      if(!events.length)list.append(h("p",{},"No rides scheduled."));
      function render(e){
        const rows=h("div"),teamRace=!!e.series||["team","relay"].includes(e.kind);
        const enterTeam=team=>button(teamRace?"Join "+teamName(team):"Join event",()=>load("enter",{id:e.id,team}));
        const venue=venueOf(e.kind);
        const label=venue?venue.name+" · "+venue.laps+" × "+venue.lap+" m":titleOf(e.course);
        const scope=e.series?"Round "+(e.round+1)+" · "+formatName(e.kind):formatName(e.kind);
        return h("section.ax-event",{},h("small",{},scope+" · "+e.scope+" · "+e.creator),
          h("b",{},e.title),h("div",{},label),h("time",{},new Date(e.start).toLocaleString()),
          e.series&&h("small",{},(e.team?teamName(e.team)+" · ":"")+"Four rounds · Power sensor required to score. Open rides visible. Organiser appoints captains."),
          h("small",{},"Joining shares your name, team and result with this event. Riding shares your live position."),
          h("div.ax-links",{},e.team?button("Select ride",()=>enter({...e,venue:venue?.name})):enterTeam(1),!e.team&&teamRace&&enterTeam(2),
            button("Results",()=>rows.replaceChildren(finishReview(api,e))),
            e.team&&button("Leave",()=>{
              if(!e.series||confirm("Leave all rounds and remove your results?"))load("exit",{id:e.id});
            })),
          rows,!!e.mine&&button(e.series?"Cancel championship":"Cancel event",()=>{
            if(confirm(e.series?"Cancel all four rounds and remove their results?":"Cancel this event for everyone?"))load("cancel",{id:e.id});
          }));
      }
    }catch(e){if(current()&&serial===tick)issue(status,e);}
  }
  load();
  return root;
}

export function timesBoard(host,api,course,record,pick){
  const scores=h("div"),status=h("small",{role:"status"}),dialog=h("dialog.ax-board");
  const scope=options([["friends","Mutual friends"],["public","Fitness + community"]]);
  const period=options([["all","All time"],["week","This week"]]);
  let revision=0;
  async function load(op,params={}){
    const n=++revision;status.textContent="Loading…";
    try{
      if(op==="share"||op==="remove")await api(op,{course,...params});
      const {times}=await api("board",{course,week:period.value==="week"});
      if(!dialog.open||revision!==n)return;
      status.textContent=times.length?"Rider-reported times · includes simulated efforts":"No shared times yet.";
      scores.replaceChildren(...times.map((r,i)=>button([h("b",{},(i+1)+" · "+(r.mine?"You":r.name)),h("span",{},duration(r.seconds)),h("span",{},"Race →")],async()=>{
        try{const ghost=await api("ghost",{id:r.id,course});if(dialog.open){dialog.close();pick(ghost);}}
        catch(e){issue(status,e);}
      })));
    }catch(e){issue(status,e);}
  }
  period.onchange=()=>load();
  dialog.append(h("div.ax-links",{},h("b",{},titleOf(course)),button("Close",()=>dialog.close())),
    field("Times",period),status,scores,
    ...(record?[h("h4",{},"Personal best · "+duration(record.seconds)),field("Share with",scope),
      h("small",{},"Share your name, time and virtual distance splits for others to race. Replaces your previous time."),
      button("Share ghost",()=>{
        const stride=Math.ceil(record.trace.length/2300);
        const trace=record.trace.filter((v,i)=>i%stride===0||i===record.trace.length-1);
        load("share",{trace,scope:scope.value});
      })]:[]),button("Remove my shared time",()=>load("remove")));
  host.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();load();
}

// Direct audio is separate from presence. Both friends must explicitly turn
// it on. No microphone tracks or SDP are included in replays or broadcasts.
export function spatialVoice(api,live,position,notice){
  let stream,ctx,timer,closed=false,session,busy=false;
  const connections=new Map();
  const drop=id=>{
    const item=connections.get(id);if(!item)return;
    item.pc.close();item.source?.disconnect();item.pan.disconnect();item.gain.disconnect();
    item.audio.pause();item.audio.srcObject=null;connections.delete(id);
  };
  const leave=()=>{
    clearTimeout(timer);stream?.getTracks().forEach(t=>t.stop());stream=null;
    for(const id of connections.keys())drop(id);
    if(session)api("voice",{session,on:false}).catch(()=>{});
    session=null;ctx?.close().catch(()=>{});ctx=null;
  };
  const toggle=button("Voice off",async()=>{
    if(stream||busy){leave();toggle.textContent="Voice off";return;}
    if(!live()?.publishing)return notice("Connect to friends first.");
    busy=true;toggle.disabled=true;
    try{
      ctx=new AudioContext();await ctx.resume();
      const audio=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true},video:false});
      if(closed){audio.getTracks().forEach(t=>t.stop());return;}
      stream=audio;session=live().session;toggle.textContent="Mute & leave";
      tick();
    }catch{leave();notice("Allow microphone access or check the audio device.");}
    finally{busy=false;toggle.disabled=false;}
  });
  async function exchange(id,packet){
    let item=connections.get(id);
    if(!item){
      const pc=new RTCPeerConnection(),pan=ctx.createStereoPanner(),gain=ctx.createGain(),audio=new Audio();
      gain.gain.value=0;pan.connect(gain);gain.connect(ctx.destination);
      item={pc,pan,gain,audio,born:Date.now()};connections.set(id,item);
      pc.ontrack=e=>{
        if(!ctx||!connections.has(id))return;
        const incoming=new MediaStream([e.track]);
        audio.srcObject=incoming;audio.muted=true;audio.play().catch(()=>{});
        item.source=ctx.createMediaStreamSource(incoming);item.source.connect(pan);
      };
      for(const track of stream.getAudioTracks())pc.addTrack(track,stream);
    }
    const {pc}=item;
    if(packet)await pc.setRemoteDescription({type:packet.type,sdp:packet.sdp});
    if(packet?.type==="answer")return;
    await pc.setLocalDescription();
    if(pc.iceGatheringState!=="complete")await new Promise(resolve=>{
      const time=setTimeout(resolve,3200);
      pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==="complete"){clearTimeout(time);resolve();}};
    });
    if(!closed&&session&&connections.get(id)===item)await api("signal",{session,to:id,type:pc.localDescription.type,sdp:pc.localDescription.sdp});
  }
  async function tick(){
    const current=session;
    try{
      const result=await api("voice",{session,on:true});
      if(closed||session!==current||!current)return;
      if(!live()?.publishing)throw Error();
      const riders=live().all(),me=position();
      const near=result.peers.filter(id=>{
        const p=riders.find(r=>r.id===id);
        return p&&Math.abs(roadGap(me,p)??Infinity)<120;
      }).slice(0,4);
      for(const [id,item] of connections){
        if(!near.includes(id)||item.pc.connectionState==="failed"||item.pc.connectionState!=="connected"&&Date.now()-item.born>18000){drop(id);continue;}
        const p=riders.find(r=>r.id===id);
        item.pan.pan.setTargetAtTime(clamp((p.lane-me.lane)/3,-1,1),ctx.currentTime,.15);
        item.gain.gain.setTargetAtTime(1/(1+Math.abs(roadGap(me,p))/14),ctx.currentTime,.25);
      }
      for(const id of near){
        const packet=result.signals.find(s=>s.id===id);
        if(packet?.type==="offer")drop(id);
        if(packet||!connections.has(id)&&result.id<id)exchange(id,packet).catch(()=>drop(id));
      }
      toggle.textContent="Voice on · "+[...connections.values()].filter(p=>p.pc.connectionState==="connected").length+" · Leave";
      timer=setTimeout(tick,2400);
    }catch{leave();notice("Voice disconnected.");toggle.textContent="Voice off";}
  }
  return {toggle,close(){closed=true;leave();}};
}


export const reactions={wave:"Hello!",wait:"Ease up",nice:"Great effort!",regroup:"Regroup"};
// Bay arenas are inside the lake loop. The other passes are beyond the hills.
export function turnOrder(i,dir,paths=4){
  const order=i===0?[2,0,1]:i===5?[2,0,1,3]:[1,4,7].includes(i)?[3,0,1,2]:[0,1,2,3];
  if(paths===3&&i)order.splice(order.indexOf(3),1);
  return dir>0?order:order.reverse();
}
const round=n=>Math.round(n*10)/10;
// Keep the phone's group panel independent of identity, even for a race.
// Gaps measure a shared road, never proximity across two different bends.
export function packScreen(st,mode,others=[],eventKind){
  const type=eventKind?(eventKind==="race"?"event":eventKind):st.tt?"tt":mode;
  if(!["friends","race","event","team","relay","pace","partner","twin","group","tt","crit","track","hill","qualifier","endurance"].includes(type))return;
  const riders=others.filter(q=>!q.ghost);
  const wheels=[];
  for(const r of riders){
    const gap=roadGap(st,r);
    if(gap==null||!Number.isFinite(gap)||Math.abs(gap)>5000)continue;
    const entry={gap:Math.round(gap),speed:round(clamp(r.speed||0,0,50))};
    if(Object.hasOwn(reactions,r.gesture)||eventKind&&Object.hasOwn(raceCalls,r.gesture))entry.signal=r.gesture;
    wheels.push(entry);
  }
  wheels.sort((a,b)=>Math.abs(a.gap)-Math.abs(b.gap));
  const pack={mode:type,count:riders.length,wheels:wheels.slice(0,4)};
  // Live events do not share official placings. Never convert nearby riders
  // into a race rank. Only the complete, locally simulated field can do so.
  if(type==="race"&&riders.length)pack.place=1+riders.filter(q=>q.metres>st.metres).length;
  const venue=venueOf(type);
  const goal=eventKind&&st.raceGoal||((st.attempt?.valid||type==="relay"||venue)&&eventLength(eventKind,st.attempt?.length||0));
  if(goal>0){
    pack.left=Math.max(0,Math.ceil(goal-st.metres));
    const gate=st.attempt?.gates?.find(g=>g.to>st.metres&&["KOM","Sprint"].includes(g.name));
    if(gate&&type!=="relay"&&!venue){
      const active=st.metres>=gate.from;
      pack.gate={kind:gate.name,active,metres:Math.ceil((active?gate.to:gate.from)-st.metres)};
    }
  }
  return pack;
}
export function rideScreen(st,values,{turns,social,sim,watts,cue,mode,others,eventKind}){
  const p=at(st),ahead=[],probe={...st};
  for(let i=0;i<=40;i++){
    const q=i?at(travel(probe,25)):p,dx=q.x-p.x,dz=q.z-p.z;
    // Relative geometry only, even on a personal route.
    ahead.push([round(-dx*p.fz+dz*p.fx),round(dx*p.fx+dz*p.fz),round(q.y-p.y)]);
  }
  const pack=packScreen(st,mode,others,eventKind);
  const j=!eventKind&&st.stage==null&&earthJunction(st);
  const earth=j&&{id:j.id,pick:j.pick,distance:Math.ceil(j.distance),options:j.options.map(o=>({
    length:Math.round(o.length),gain:Math.round(o.gain),grade:round(o.grade*100)}))};
  return {paths:4,edge:st.edge,...(st.edge!==IMPORTED?{s:st.s}:{}),dir:st.dir,pick:fork(st).choice,turns,social,sim,
    ...(pack?{pack}:{}),...(earth?{earth}:{}),
    ...(cue?{cue}:{}),pwr:sim?watts:values.pwr,hr:values.hr,cad:values.cad,speed:round(st.speed),
    ...(st.draftWatts>0&&st.draftWatts<=32767?{draftWatts:st.draftWatts}:{}),
    grade:round(p.grade*100),seconds:Math.floor(st.seconds),metres:Math.round(st.metres),
    climb:Math.round(st.ascent),remaining:Math.round(left(st)),ahead};
}

// The ride and Companion show the same estimate without announcing every tick.
export function draftReadout(){
  const label="Estimated power saved by drafting at this speed";
  const value=h("strong");
  const el=h("div.ac-draft",{hidden:true,role:"group","aria-label":label,title:label},
    svg(`<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 8h9a3 3 0 1 0-3-3M2 12h17a3 3 0 1 0-3-3M5 16h9a3 3 0 1 1-3 3"/></svg>`),
    "Draft",value,h("span",{},"saved"));
  return {el,update(watts){
    el.hidden=!(watts>0);
    value.textContent=el.hidden?"":"≈"+watts+" W";
  }};
}

export function shareScreen(api,current,read,receive,notify){
  let closed=false,timer,id,ack=0,failed=false;
  const request=(action,params={})=>api("companion",{id,action,...params});
  const stop=()=>{if(id)request("close").catch(()=>{});};
  async function send(){
    if(closed||!current())return;
    let confirmTurn=false;
    try{
      const next=await request(id?"update":"open",{data:read(),ack});
      if(next.id)id=next.id;
      if(closed||!current()){stop();return;}
      if(next.closed){notify("Companion session ended");return;}
      if(next.command&&next.seq>ack&&receive(next.command)!==false){
        ack=next.seq;
        // Publish the chosen road before the next normal telemetry tick.
        confirmTurn=next.command.kind==="turn"||next.command.kind==="earth";
      }
      if(failed||next.id)notify("Companion ready");
      failed=false;
    }catch{
      if(!closed&&!failed)notify("Companion reconnecting…");
      failed=true;
    }
    if(!closed)timer=setTimeout(send,failed?2400:confirmTurn?0:1150);
  }
  send();
  return ()=>{closed=true;clearTimeout(timer);stop();};
}
const num=v=>v==null?"—":Math.round(v);
const elapsed=s=>[Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(v=>String(v).padStart(2,"0")).join(":");
const key=(title,fn)=>h("button",{type:"button",onclick:fn},title);

const phaseNames={work:"Work",rest:"Recovery",warmup:"Warm up",cooldown:"Cool down",steady:"Steady",free:"Free ride"};
const timeLeft=seconds=>seconds<3600?elapsed(seconds).slice(3):elapsed(seconds);
const effort=(part,unit)=>part.kind==="free"?"Free ride":part.target+(part.end!=null?" → "+part.end:"")+(unit==="W"?" W":"% FTP");

// The dashboard uses the same numbers as the HUD. Keep using the 6.1
// display bridge so this also works as a ride-only update on an existing Mac.
export function workoutLine(cue){
  return [timeLeft(cue.left),effort(cue,cue.unit),cue.next?"Next "+effort(cue.next,cue.unit):"Last interval"].join(" · ");
}

export function intervalPanel(){
  const count=h("span"),title=h("b"),power=h("strong"),clock=h("time"),upcoming=h("span"),detail=h("span");
  const progress=h("progress",{max:1,value:0,"aria-label":"Interval progress"});
  const el=h("div.ac-step",{hidden:true,role:"group","aria-label":"Workout interval"},
    h("div.ac-now",{},count,title,power,clock),progress,h("div.ac-next",{},upcoming,detail));
  function tick(cue,age){
    // Count down between samples, but wait for the recorder to confirm a
    // new step before changing the target or showing it as complete.
    const left=Math.max(0,cue.left-Math.floor(Math.max(0,age)/1000));
    const value=timeLeft(left);
    if(clock.textContent!==value)clock.textContent=value;
    progress.value=(cue.secs-left)/cue.secs;
    el.classList.toggle("ac-change",left<=5);
  }
  function update(cue,name,age=0){
    el.hidden=!cue;
    if(!cue)return;
    el.dataset.phase=cue.kind;
    count.textContent=cue.step+"/"+cue.total;
    title.textContent=String(name||"").replace(/ · \d+\/\d+$/,"")||phaseNames[cue.kind];
    power.textContent=effort(cue,cue.unit);
    const after=cue.next;
    upcoming.textContent=after?"Next · "+(after.kind==="free"?"":phaseNames[after.kind]+" ")+effort(after,cue.unit)+" · "+timeLeft(after.secs):"Last interval";
    detail.textContent=[cue.cad&&cue.cad.join("–")+" rpm",cue.scale!==100&&cue.scale+"%"].filter(Boolean).join(" · ");
    tick(cue,age);
  }
  return {el,tick,update};
}

const arrow=(i,n)=>svg('<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path transform="rotate('+(n===4?(i-1.5)*32:(i-1)*45)+' 12 12)" d="M12 21V3m-7 7 7-7 7 7"/></svg>');
const direction=(i,n)=>(n===4?["Left","Bear left","Bear right","Right"]:["Left","Straight","Right"])[i];

// Each strip spans one road. All exits share a vertical scale so a gentle
// approach doesn't look like the high pass. Only use public world geometry.
export function junctionChoices(st,metric=true){
  if(st.edge===IMPORTED)return [];
  const {i,options}=fork(st),dir=st.dir;
  const height=Math.max(1,...options.map(r=>r.peak-r.points[0].y));
  return turnOrder(i,dir,st.paths).map(pick=>{
    const r=options[pick],base=r.points[0].y;
    const profile=Array.from({length:49},(_,k)=>{
      const s=r.length*((dir>0?k:48-k)/48);
      return clamp((at({edge:r.id,s,dir}).y-base)/height);
    });
    return {pick,name:r.name,profile,grade:dir>0?r.up:r.down,
      distance:(r.length/(metric?1000:1609.344)).toFixed(1)+(metric?" km":" mi"),
      gain:Math.round(r.gain*(metric?1:3.28084))+(metric?" m":" ft")};
  });
}

// Build once on approach. Keep the same focus targets as positions arrive.
export function turnButtons(st,metric,choose,shortcuts=false){
  const choices=junctionChoices(st,metric);
  const buttons=choices.map(({pick,name,profile,grade,distance,gain},i)=>{
    const path="M"+profile.map((y,x)=>2*x+" "+(20-18*y).toFixed(1)).join("L");
    const strip=svg(`<svg class="ac-ridge" viewBox="0 0 96 24" preserveAspectRatio="none" aria-hidden="true">
      <path d="${path}V24H0Z" fill="currentColor" opacity=".22"/>
      <path d="${path}" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`);
    const max=grade?(100*grade).toFixed(1)+"% max":"Flat";
    const btn=key([h("span.ac-slope",{},arrow(i,choices.length),max),h("strong",{},name),strip,
      h("span.ac-length",{},distance,grade>0&&h("span",{},"↑"+gain))],()=>choose(pick));
    btn.className="ac-road";
    btn.dataset.slope=grade>=.08?"steep":grade>=.03?"hill":"easy";
    btn.setAttribute("aria-label",[direction(i,choices.length),name,distance,grade?gain+" ascent":null,max].filter(Boolean).join(", "));
    if(shortcuts){
      const keys=[String(i+1)];
      if(i===0)keys.push("ArrowLeft");
      if(i===choices.length-1)keys.push("ArrowRight");
      if(i===(choices.length===3?1:choices.findIndex(r=>r.pick===0)))keys.push("ArrowUp");
      btn.setAttribute("aria-keyshortcuts",keys.join(" "));
      btn.title="Press "+(i+1);
    }
    return btn;
  });
  let selected;
  function select(pick){
    if(selected===pick)return;
    selected=pick;
    let label;
    buttons.forEach((b,i)=>{
      const pressed=String(choices[i].pick===pick);
      if(b.getAttribute("aria-pressed")!==pressed)b.setAttribute("aria-pressed",pressed);
      if(choices[i].pick===pick)label=b.getAttribute("aria-label");
    });
    return label;
  }
  return {buttons,select};
}

function profile(canvas,points,route){
  const ctx=canvas.getContext("2d"),w=canvas.width,H=canvas.height;
  ctx.clearRect(0,0,w,H);
  if(!route){
    // Quarter markers match the four gradient blocks on the Climb screen.
    ctx.fillStyle="#bddae637";
    for(let k=1;k<4;k++)ctx.fillRect(w*k/4-1,6,2,H-6);
  }
  const values=points.map(q=>route?q[1]:q[2]);
  const min=Math.min(...values),max=Math.max(...values);
  const scale=route?Math.min((w-70)/Math.max(1,2*Math.max(...points.map(p=>Math.abs(p[0])))),(H-60)/Math.max(1,max-min)):(H-26)/Math.max(15,max-min);
  const x=(i,p)=>route?w/2+p[0]*scale:w*i/(points.length-1);
  const y=v=>H-(route?30:12)-(v-min)*scale;
  ctx.beginPath();
  points.forEach((p,i)=>ctx.lineTo(x(i,p),y(values[i])));
  ctx.lineJoin="round";ctx.lineWidth=route?10:5;ctx.strokeStyle="#86ffda";ctx.stroke();
  if(!route){
    ctx.lineTo(w,H);ctx.lineTo(0,H);ctx.closePath();
    const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,"#66f2cca1");g.addColorStop(1,"#2e897322");
    ctx.fillStyle=g;ctx.fill();
  }else{
    ctx.beginPath();ctx.arc(w/2,y(0),15,0,Math.PI*2);ctx.fillStyle="#ff854c";ctx.fill();
  }
}

// An older client may acknowledge a message after passing its junction.
// Confirm the manoeuvre against the route the rider is actually following.
export function turnFeedback(turn,ride){
  if(turn.kind==="earth"){
    if(ride.dir!==turn.dir)return "Direction changed.";
    if(ride.earth?.id!==turn.junction||ride.earth.distance>250)return "Junction passed.";
    return ride.earth.pick===turn.pick?"Turn set · "+exitName(ride.earth,turn.pick):"Turn changed.";
  }
  const road=fork(turn).options[turn.pick];
  if(ride.dir!==turn.dir)return "Direction changed.";
  if(ride.edge===road.id)return "On "+road.name;
  if(ride.edge!==turn.edge)return "Junction passed.";
  return ride.turns&&ride.pick===turn.pick?"Turn set · "+road.name:"Turn changed.";
}

const exitName=(earth,i)=>earthLabels(earth.id)?.[i]||"Loop "+(i+1);
function earthButtons(earth,distance,gain,choose){
  const buttons=earth.options.map((opt,i)=>{
    const b=key([h("strong",{},exitName(earth,i)),h("span.ac-length",{},distance(opt.length),
      h("span",{},"↑"+gain(opt.gain))),h("span.ac-slope",{},opt.grade?opt.grade.toFixed(1)+"% max":"Flat")],()=>choose(i));
    b.className="ac-road";
    return b;
  });
  return {buttons,select(pick){buttons.forEach((b,i)=>b.setAttribute("aria-pressed",String(i===pick)));}};
}

// Sampled every 25 metres. Average over 100 m to keep single-sample noise
// or a bridge joint from announcing a steep ramp.
export function roadPreview(points){
  let rise=0,loss=0,steepest=-Infinity,start=0;
  const sections=[];
  for(let i=1;i<points.length;i++){
    const d=points[i][2]-points[i-1][2];
    if(d>0)rise+=d;else loss-=d;
    if(i>=4){
      const grade=round(points[i][2]-points[i-4][2]);
      if(grade>steepest){steepest=grade;start=(i-4)*25;}
    }
    if(i%10===0)sections.push(round((points[i][2]-points[i-10][2])*.4));
  }
  return {rise,loss,steepest,start,sections};
}

// Keep haptics opt-in and bound to a particular approach. A repaint, new
// sample or updated choice at the same junction must not buzz again.
export function turnAlerts(){
  let junction,phase=0;
  return (session,st)=>{
    if(!st.earth&&st.edge===IMPORTED)return;
    const key=[session,st.edge,st.dir,st.earth?.id].join("-");
    const d=st.earth?.distance??st.remaining;
    if(key!==junction||d>200){junction=key;phase=0;}
    const next=d<=40?2:d<=150?1:0;
    if(next<=phase)return;
    phase=next;
    return phase===1?70:[60,70,90];
  };
}

// Data choices are the only state saved on the phone. Keep owner, routes,
// messages, readings and the live session out of the preference.
const defaultTiles=["Power","Speed","Grade","Cadence / distance","Heart / ascent","Time"];
const tileTypes=[...defaultTiles,"Distance","Ascent","Cadence","Heart rate","Draft saving","Next turn"];
function phonePreferences(){
  const key="astra:companion-display";
  let prefs;
  try{prefs=JSON.parse(localStorage.getItem(key));}catch{}
  const settings={buzz:prefs?.buzz===true,slots:defaultTiles.map((v,i)=>tileTypes.includes(prefs?.slots?.[i])?prefs.slots[i]:v)};
  return {settings,save(){try{localStorage.setItem(key,JSON.stringify(settings));}catch{}}};
}
const asGrade=n=>(n>0?"+":"")+n.toFixed(1)+"%";
function climbScreen(distance,gain,metric){
  const summary=h("b"),ramp=h("span");
  const grades=Array.from({length:4},(_,i)=>h("b"));
  const line=h("canvas",{width:680,height:156,"aria-label":"Elevation over the next kilometre"});
  const el=h("div.ac-climb",{},h("div.ac-score",{},h("small",{},"Next "+distance(1000)),summary),line,
    h("div.ac-splits",{},grades.map((g,i)=>h("div",{},g,h("small",{},metric?
      (i+1)*250+" m":((i+1)*250/1609.344).toFixed(2)+" mi")))),ramp);
  function update(points){
    const info=roadPreview(points);
    summary.textContent="↑ "+gain(info.rise)+"   ↓ "+gain(info.loss);
    info.sections.forEach((s,i)=>{
      grades[i].textContent=asGrade(s);
      grades[i].dataset.grade=s>=7?"steep":s>=3?"rise":s<=-1?"down":"flat";
    });
    const where=info.start?"in "+distance(info.start):"now";
    ramp.textContent=info.steepest>=2?"Steepest "+distance(100)+" · "+asGrade(info.steepest)+" "+where:"No steep climbs ahead";
    profile(line,points,false);
  }
  return {el,update};
}
function groupScreen(distance,unit,metre){
  const label=h("small"),total=h("b"),sector=h("div.ac-gate"),rows=h("div.ac-wheels");
  const el=h("div.ac-group",{},h("div.ac-score",{},label,total),sector,rows);
  const modes={friends:"Friends",race:"Race",event:"Live race",relay:"Relay",team:"Team time trial",pace:"Pace group",
    partner:"Training partner",twin:"Digital twin",group:"Group ride",tt:"Time trial"};
  function update(pack){
    label.textContent=pack?(modes[pack.mode]||formatName(pack.mode)):"Solo ride";
    total.textContent=pack?.place?"P"+pack.place+" / "+(pack.count+1):pack?.count?pack.count+" riding":"";
    const gate=pack?.gate;
    sector.textContent=[gate&&gate.kind+(gate.active?" ends in ":" in ")+distance(gate.metres),
       pack?.left!=null&&(pack.left?distance(pack.left)+" to finish":"Finished")].filter(Boolean).join(" · ");
    sector.hidden=!sector.textContent;
    const list=pack?.wheels||[];
    if(!list.length){
      rows.replaceChildren(h("p",{},pack?"No riders on your stretch of road":"Choose a group or race in Astra to see gaps."));
      return;
    }
    rows.replaceChildren(...list.map(r=>{
      const gap=r.gap?(r.gap>0?"↑ ":"↓ ")+distance(Math.abs(r.gap)):"Level";
      const where=r.gap>0?"Ahead":r.gap<0?"Behind":"Alongside";
      return h("div",{},h("b",{},gap),h("span",{},reactions[r.signal]||raceCalls[r.signal]||where),
        h("small",{},(r.speed*3600/metre).toFixed(1)+" "+unit+"/h"));
    }));
  }
  return {el,update};
}

export function openCompanion(owner,current,metric=true){
  const api=astraAPI(owner),unit=metric?"km":"mi",metre=metric?1000:1609.344;
  const distance=m=>m>metre*.3?(m/metre).toFixed(1)+" "+unit:Math.round(m*(metric?1:1.09361))+(metric?" m":" yd");
  const gain=m=>Math.round(m*(metric?1:3.28084))+(metric?" m":" ft");
  let data,id,stopped=false,timer,expiry,last=0,signature="",pending=false,reading,waitingFor,wake,clearAt=0;
  let page="Ride",zoom=0,view={level:0},drag;
  const status=h("span",{role:"status"},"Connecting"),close=key("Close",()=>dialog.close());
  const title=h("b",{},"Astra Companion"),tabs=h("div.ac-tabs",{hidden:true,role:"group","aria-label":"Companion screens"});
  const {settings,save}=phonePreferences(),alertPattern=turnAlerts();
  for(const name of ["Ride","Climb","Group","Customise"]){
    const btn=key(name==="Customise"?icon("sliders",19):name,()=>select(name));
    btn.setAttribute("aria-label",name);
    tabs.append(btn);
  }
  function select(name){
    page=name;panel.dataset.page=page;
    for(const btn of tabs.children)btn.setAttribute("aria-pressed",String(btn.getAttribute("aria-label")===page));
    tiles.hidden=preview.hidden=page!=="Ride";
    slopes.el.hidden=page!=="Climb";
    group.el.hidden=page!=="Group";
    settingsPanel.hidden=page!=="Customise";
    dialog.scrollTop=0;
    paint();
  }
  const road=h("strong"),instruction=h("span"),turns=h("div.ac-turns",{role:"group","aria-label":"Choose the next road"}),climb=h("span");
  let choices;
  const chart=h("canvas",{width:680,height:92,"aria-label":"Elevation ahead"});
  const map=h("canvas",{width:680,height:334,"aria-label":"Ride map"});
  const mapToggle=key("Overview",()=>{zoom=(zoom+1)%3;view={level:zoom===2?4:0};drag=null;paint();});
  const metrics=defaultTiles.map(()=>h("b",{},"—"));
  const tiles=h("div.ac-metrics",{},metrics.map(value=>h("div",{},h("small"),value)));
  const shortNames={"Cadence / distance":"RPM / "+unit,"Heart / ascent":"HR / "+(metric?"m":"ft"),
    "Draft saving":"Draft","Next turn":"Turn"};
  const fields=settings.slots.map((name,i)=>{
    const pick=options(tileTypes.map(k=>[k,shortNames[k]||k]));
    for(const opt of pick.options)opt.setAttribute("aria-label",opt.value);
    pick.value=name;
    pick.onchange=()=>{settings.slots[i]=pick.value;save();};
    return h("label",{},"Field "+(i+1),pick);
  });
  const vibrate=pattern=>{try{navigator.vibrate?.(pattern);}catch{}};
  const buzz=h("input",{type:"checkbox",checked:settings.buzz,onchange:()=>{
    settings.buzz=buzz.checked;save();vibrate(settings.buzz?70:0);
  }});
  const settingsPanel=h("div.ac-custom",{},h("div.ac-score",{},h("b",{},"Ride display"),
    key("Reset fields",()=>{
      settings.slots=defaultTiles.slice();fields.forEach((f,i)=>f.lastChild.value=settings.slots[i]);save();
    })),h("div.ac-fields",{},fields),
    typeof navigator.vibrate==="function"?h("label.ac-haptic",{},buzz,"Vibrate before turns"):null);
  const feedback=h("p",{role:"status"}),actions=h("div.ac-actions.ac-control",{},key([icon("today",18),"Lap"],()=>command("lap")),key("Pause ride",()=>command("pause")));
  const wave=h("div.ac-actions.ac-wave",{role:"group","aria-label":"Send to group"},Object.entries(reactions).map(([kind,label])=>key(label,()=>command(kind))));
  const workout=intervalPanel(),draft=draftReadout();
  const slopes=climbScreen(distance,gain,metric),group=groupScreen(distance,unit,metre);
  const preview=h("div.ac-profile",{},climb,chart),guidance=h("div.ac-guidance",{},road,instruction);
  const panel=h("section",{hidden:true},
    h("div.ac-directions",{},guidance,h("div.ac-map",{},map,draft.el,mapToggle),turns),
    h("div.ac-data",{},workout.el,tiles,preview,slopes.el,group.el,settingsPanel,wave,actions,feedback));
  const waiting=h("div.ac-wait",{},panorama(),h("strong",{},"Ready for your ride"),
    h("p",{},"In Astra, open Devices and turn on ",h("b",{},"Share directions and live readings"),"."),
    h("p",{},"Start a ride with the same InFlite account. Your turns and stats will appear here."));
  const dialog=h("dialog.ac-screen",{"aria-label":"Astra Companion"},h("header",{},title,tabs,status,close),waiting,panel);
  select(page);
  document.body.append(dialog);
  const seen=new Set();
  function offline(reason){
    clearTimeout(expiry);
    data=null;id=null;waitingFor=null;pending=false;signature="";panel.hidden=true;waiting.hidden=false;
    title.hidden=false;tabs.hidden=true;drag=null;
    status.textContent=reason;status.classList.remove("online");
  }
  // The mini map follows the rider. A deliberate zoom lets a mounted
  // rider drag to explore other roads without changing the chosen turn.
  map.onpointerdown=e=>{
    if(!data||zoom!==2||data.edge===IMPORTED)return;
    const p=at(data);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,cx:view.x??p.x,cz:view.z??p.z};
    map.setPointerCapture(e.pointerId);
  };
  map.onlostpointercapture=()=>drag=null;
  let panFrame;
  map.onpointermove=e=>{
    if(drag?.id!==e.pointerId||!view.units)return;
    view.x=clamp(drag.cx+(drag.x-e.clientX)*view.units,-24500,24500);
    view.z=clamp(drag.cz+(drag.y-e.clientY)*view.units,-24500,24500);
    if(!panFrame)panFrame=requestAnimationFrame(()=>{
      panFrame=null;if(drag&&data&&map.clientWidth)drawMap(map,{...data,name:"free"},[],"full",view);
    });
  };
  function paint(){
    if(!data)return;
    const st={...data,paths:data.paths||3,name:"free"},imported=st.edge===IMPORTED;
    const junction=imported?null:fork(st);
    const order=imported?[]:turnOrder(junction.i,st.dir,st.paths);
    const turn=order.indexOf(st.pick);
    const venue=venueOf(st.pack?.mode);
    const remaining=st.earth?.distance??st.remaining;
    guidance.classList.toggle("ac-near",remaining<=150&&!venue);
    road.textContent=st.earth?"Astra Earth":imported?(venue?.name||"Follow the route"):roads[st.edge].name;
    if(st.earth)instruction.textContent=distance(remaining)+" · "+exitName(st.earth,st.earth.pick);
    else if(venue){
      const lap=Math.min(venue.laps,1+Math.floor(st.metres/venue.lap));
      const toGo=st.pack.left??Math.max(0,venue.lap*venue.laps-st.metres);
      instruction.textContent=toGo?"Lap "+lap+"/"+venue.laps+" · "+distance(toGo)+" to go":"Finished";
    }else if(imported)instruction.textContent=distance(remaining)+" to turnaround";
    else instruction.replaceChildren(arrow(turn,order.length),distance(st.remaining)+" · "+junction.options[st.pick].name);
    mapToggle.hidden=imported;
    if(map.clientWidth){
      if(!zoom&&(map.width!==680||map.height!==334)){map.width=680;map.height=334;}
      if(imported)profile(map,data.ahead,true);
      else {
        mapToggle.textContent=["Overview","Zoom in","Follow"][zoom];
        map.classList.toggle("ac-pan",zoom===2);
        drawMap(map,st,[],zoom?"full":"mini",view);
      }
    }
    const show=st.earth?remaining<=250:data.turns&&!imported;
    const layout=show?[st.edge,st.dir,st.earth?.id,st.paths].join("/"):"off";
    if(signature!==layout){
      signature=layout;
      choices=!show?null:st.earth?earthButtons(st.earth,distance,gain,n=>command("earth",n)):turnButtons(st,metric,n=>command("turn",n));
      turns.replaceChildren(...(choices?.buttons||[]));
    }
    turns.hidden=!show;
    choices?.select(st.earth?.pick??st.pick);
    workout.update(st.cue,null,Date.now()-last);
    draft.update(st.draftWatts);
    if(Number.isFinite(st.cad))seen.add("Cadence");
    if(Number.isFinite(st.hr))seen.add("Heart rate");
    const travelled=(st.metres/metre).toFixed(2)+" "+unit;
    const ascent=gain(st.climb);
    const readings={Power:num(st.pwr)+(st.sim?" W · sim":" W"),Speed:(st.speed*3600/metre).toFixed(1)+" "+unit+"/h",
      Grade:(st.grade>0?"+":"")+st.grade+"%",Time:elapsed(st.seconds),Distance:travelled,Ascent:ascent,
      Cadence:num(st.cad)+" rpm","Heart rate":num(st.hr)+" bpm","Draft saving":"≈"+(st.draftWatts||0)+" W",
      "Next turn":distance(remaining)};
    const labels=settings.slots.map(k=>k==="Cadence / distance"?(seen.has("Cadence")||settings.slots.includes("Distance")?"Cadence":"Distance"):
      k==="Heart / ascent"?(seen.has("Heart rate")||settings.slots.includes("Ascent")?"Heart rate":"Ascent"):k);
    labels.forEach((name,i)=>{
      metrics[i].previousElementSibling.textContent=name;
      metrics[i].textContent=readings[name];
    });
    climb.textContent=[!labels.includes("Distance")&&travelled,!labels.includes("Ascent")&&ascent+" ↑","Next "+distance(1000)].filter(Boolean).join(" · ");
    if(page==="Ride")profile(chart,data.ahead,false);
    if(page==="Climb")slopes.update(data.ahead);
    if(page==="Group")group.update(st.pack);
    wave.hidden=!st.social||page!=="Group";
  }
  async function command(kind,pick){
    if(!data||stopped||!current()||Date.now()-last>5000)return;
    if(pending&&kind!=="pause")return;
    const session=id,token=Symbol(),{edge,dir}=data,junction=data.earth?.id;
    pending=token;waitingFor=null;clearAt=0;feedback.textContent="Sending…";
    try{
      const {seq}=await api("companion",{id,action:"command",kind,edge,dir,pick,junction});
      if(!stopped&&current()&&id===session&&token===pending){
        waitingFor={seq,kind,edge,dir,pick,junction};feedback.textContent="Sent to Astra";
      }
    }catch(e){if(!stopped&&current()&&id===session&&token===pending)feedback.textContent=e.message;}
    finally{if(pending===token)pending=false;}
  }
  async function read(){
    clearTimeout(timer);
    if(!current()||!dialog.isConnected||!dialog.open)return end();
    if(document.hidden||reading)return;
    const token=reading=Symbol();
    try{
      const started=performance.now();
      const r=await api("companion",{action:"read",paths:4});
      if(reading!==token||stopped||!current()||document.hidden)return;
      const age=r.age+performance.now()-started;
      if(!r.data||!Number.isFinite(age)||age>=5000)offline("Waiting");
      else{
        if(id!==r.id){
          seen.clear();feedback.textContent="";waitingFor=null;pending=false;
          signature="";zoom=0;view={level:0};drag=null;
        }
        const steer=waitingFor?.kind==="turn"||waitingFor?.kind==="earth";
        if(waitingFor&&r.ack===waitingFor.seq){
          feedback.textContent=steer?turnFeedback(waitingFor,r.data):"Received by Astra";
          clearAt=Date.now()+4500;waitingFor=null;
        }else if(waitingFor&&(r.expired>=waitingFor.seq||r.ack>waitingFor.seq)){
          feedback.textContent=steer?"Turn expired. Check your route.":"Command expired. Try again.";
          waitingFor=null;
        }
        data=r.data;id=r.id;last=Date.now()-age;
        clearTimeout(expiry);expiry=setTimeout(()=>offline("Reconnecting"),5000-age);
        if(!status.classList.contains("online")){
          status.textContent="Live";status.classList.add("online");
        }
        waiting.hidden=title.hidden=true;tabs.hidden=panel.hidden=false;paint();
        const pattern=alertPattern(id,data);
        if(pattern&&settings.buzz)vibrate(pattern);
      }
    }catch{if(!stopped&&reading===token)offline("Reconnecting");}
    finally{
      if(reading===token){
        reading=null;
        if(!stopped&&!document.hidden)timer=setTimeout(read,data?1150:2500);
      }
    }
  }
  async function keepAwake(){
    if(stopped||document.hidden||wake&&!wake.released)return;
    try{
      const next=await navigator.wakeLock?.request("screen");
      if(stopped||document.hidden||wake&&!wake.released)await next?.release();
      else wake=next;
    }catch{}
  }
  function visible(){
    // Ignore delayed replies from a previous network connection or from
    // before the phone went to sleep. Never retry a control command.
    reading=null;
    if(!document.hidden){keepAwake();read();}
    else {clearTimeout(timer);wake?.release().catch(()=>{});wake=null;offline("Waiting");}
  }
  function disconnected(){
    reading=null;clearTimeout(timer);offline("Reconnecting");
    if(!document.hidden)timer=setTimeout(read,2500);
  }
  const countdown=setInterval(()=>{
    if(clearAt&&Date.now()>=clearAt){feedback.textContent="";clearAt=0;}
    if(data?.cue&&!document.hidden)workout.tick(data.cue,Date.now()-last);
  },250);
  function end(){
    if(stopped)return;stopped=true;clearTimeout(timer);clearTimeout(expiry);clearInterval(countdown);
    cancelAnimationFrame(panFrame);
    document.removeEventListener("visibilitychange",visible);
    window.removeEventListener("online",visible);
    window.removeEventListener("offline",disconnected);
    wake?.release().catch(()=>{});dialog.remove();
  }
  dialog.addEventListener("close",end,{once:true});
  document.addEventListener("visibilitychange",visible);
  window.addEventListener("online",visible);
  window.addEventListener("offline",disconnected);
  dialog.showModal();keepAwake();read();
  return end;
}
