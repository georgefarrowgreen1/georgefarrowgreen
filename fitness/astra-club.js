import {h,svg,icon} from "./ui.js";
import {panorama,courseList,duration,titleOf} from "./astra-deck.js";
import {drawMap} from "./alpine-land.js";
import {roadGap,clamp,at,travel,roads,fork,left,IMPORTED} from "./alpine-course.js";

const formats={group:"Group ride",race:"Race",team:"Team time trial",relay:"Two-leg relay"};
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
export function teamTimes(kind,rows){
  return [1,2].map(team=>{
    const members=rows.filter(p=>p.team===team);
    const finished=members.filter(m=>m.finish!=null).sort((a,b)=>a.finish-b.finish);
    const time=finished[1]?.finish;
    return {team,count:members.length,time,metres:kind==="relay"?members.reduce((n,p)=>n+p.metres,0):
      members.map(m=>m.metres).sort((a,b)=>b-a)[1]||0};
  }).sort((a,b)=>(a.time??Infinity)-(b.time??Infinity)||b.metres-a.metres);
}
export function standings(event,rows){
  const teams=["relay","team"].includes(event.kind);
  const row=(label,time,metres)=>h("div.ax-split",{},h("strong",{},label),
    h("span",{},time!=null?duration(time/1000):(metres/1000).toFixed(2)+" km"));
  return h("div.ax-results",{},
    teams&&teamTimes(event.kind,rows).map(t=>row(teamName(t.team)+" · "+t.count,t.time,t.metres)),
    rows.slice().sort((a,b)=>(a.finish??Infinity)-(b.finish??Infinity)||b.metres-a.metres)
      .map(p=>row((teams?teamName(p.team)+" · ":"")+(p.mine?"You":p.name),p.finish,p.metres)));
}
export function eventBrowser(api,current,enter){
  const root=h("div"),status=h("small",{role:"status"}),list=h("div");
  root.append(status,list);
  let serial=0;
  async function load(op="events",params){
    const tick=++serial;
    status.textContent="Loading…";
    try{
      if(op!=="events")await api(op,params);
      const {events,clubs,now}=await api("events");
      if(!current()||tick!==serial)return;
      status.textContent="";
      const course=options(courseList()),kind=options(Object.entries(formats)),title=h("input",{placeholder:"Sunday spin",maxLength:60});
      const start=h("input",{type:"datetime-local",value:new Date(now-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16)});
      const scope=options([["friends","Mutual friends"],...clubs.map(c=>[c.id,"Club · "+c.name]),["public","Public · Fitness +"]]);
      const description=h("small");
      const explain=()=>description.textContent=({team:"Second rider across the line sets the team time.",relay:"Two riders per team. The second starts after the first reaches halfway.",
        group:"Optional group assistance. No racing results.",race:"First over the line. Equal equipment."})[kind.value];
      kind.onchange=explain;explain();
      const create=h("details.ax-tour",{},h("summary",{},"Schedule a ride"),field("Title",title),field("Course",course),
        field("Start",start),field("Format",kind),description,field("Audience",scope),
        button("Create event",()=>load("create",{title:title.value.trim()||formats[kind.value],course:course.value,
          start:Math.max(now,Date.parse(start.value)),kind:kind.value,scope:scope.value.length===32?"club":scope.value,club:scope.value})));
      const filter=options([["","All events"],["mine","Joined"],...clubs.map(c=>[c.id,"Club · "+c.name])]);
      const cards=h("div");
      filter.onchange=()=>cards.replaceChildren(...events.filter(e=>!filter.value||(filter.value==="mine"?e.team:e.club===filter.value)).map(render));
      filter.onchange();
      list.replaceChildren(h("h4",{},"Clubhouse"),create,field("Calendar",filter),button("Refresh events",()=>load()),cards,
        !events.length&&h("p",{},"No rides scheduled."));
      function render(e){
        const rows=h("div"),teams=["team","relay"].includes(e.kind);
        const enterTeam=team=>button(teams?"Join "+teamName(team):"Join event",()=>load("enter",{id:e.id,team}));
        return h("section.ax-event",{},h("small",{},formats[e.kind]+" · "+e.scope+" · "+e.creator),
          h("b",{},e.title),h("div",{},titleOf(e.course)),h("time",{},new Date(e.start).toLocaleString()),
          h("small",{},"Joining shares your name, team and result with this event. Riding shares your live position."),
          h("div.ax-links",{},e.team?button("Select ride",()=>enter(e)):enterTeam(1),!e.team&&teams&&enterTeam(2),
            button("Results",async()=>{try{const r=await api("results",{id:e.id});if(current())rows.replaceChildren(standings(e,r.rows));}
              catch(err){issue(status,err);}}),e.team&&button("Leave",()=>load("exit",{id:e.id}))),
          rows,e.mine&&button("Cancel event",()=>{if(confirm("Cancel this event for everyone?"))load("cancel",{id:e.id});}));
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
export function rideScreen(st,values,{turns,social,sim,watts,cue}){
  const p=at(st),ahead=[];
  for(let i=0;i<=40;i++){
    const q=at(travel({...st},i*25)),dx=q.x-p.x,dz=q.z-p.z;
    // Relative geometry only, even on a personal route.
    ahead.push([round(-dx*p.fz+dz*p.fx),round(dx*p.fx+dz*p.fz),round(q.y-p.y)]);
  }
  return {paths:4,edge:st.edge,...(st.edge!==IMPORTED?{s:st.s}:{}),dir:st.dir,pick:fork(st).choice,turns,social,sim,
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
        confirmTurn=next.command.kind==="turn";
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
  const road=fork(turn).options[turn.pick];
  if(ride.dir!==turn.dir)return "Direction changed.";
  if(ride.edge===road.id)return "On "+road.name;
  if(ride.edge!==turn.edge)return "Junction passed.";
  return ride.turns&&ride.pick===turn.pick?"Turn set · "+road.name:"Turn changed.";
}

export function openCompanion(owner,current,metric=true){
  const api=astraAPI(owner),unit=metric?"km":"mi",metre=metric?1000:1609.344;
  const distance=m=>m>metre*.3?(m/metre).toFixed(1)+" "+unit:Math.round(m*(metric?1:1.09361))+(metric?" m":" yd");
  let data,id,stopped=false,zoom=0,timer,expiry,last=0,signature="",pending=false,reading=false,waitingFor,wake,clearAt=0;
  const status=h("span",{role:"status"},"Connecting"),close=key("Close",()=>dialog.close());
  const road=h("strong"),instruction=h("span"),turns=h("div.ac-turns",{role:"group","aria-label":"Choose the next road"}),climb=h("span");
  let choices;
  const chart=h("canvas",{width:680,height:92,"aria-label":"Elevation ahead"});
  const map=h("canvas",{width:680,height:334,"aria-label":"Ride map"});
  const mapToggle=key("Overview",()=>{zoom=(zoom+1)%3;paint();});
  const metrics={},tiles=h("div.ac-metrics",{},["Power","Speed","Grade","Cadence","Heart rate","Time"].map(k=>
    h("div",{},h("small",{},k),metrics[k]=h("b",{},"—"))));
  const feedback=h("p",{role:"status"}),actions=h("div.ac-actions.ac-control",{},key([icon("today",18),"Lap"],()=>command("lap")),key("Pause ride",()=>command("pause")));
  const wave=h("div.ac-actions",{},Object.entries(reactions).map(([kind,label])=>key(label,()=>command(kind))));
  const workout=intervalPanel(),draft=draftReadout();
  const panel=h("section",{hidden:true},
    h("div.ac-directions",{},h("div.ac-guidance",{},road,instruction),h("div.ac-map",{},map,draft.el,mapToggle),turns),
    h("div.ac-data",{},workout.el,tiles,h("div.ac-profile",{},climb,chart),actions,wave,feedback));
  const waiting=h("div.ac-wait",{},panorama(),h("strong",{},"Ready for your ride"),
    h("p",{},"In Astra, open Devices and turn on ",h("b",{},"Share directions and live readings"),"."),
    h("p",{},"Start a ride with the same InFlite account. Your turns and stats will appear here."));
  const dialog=h("dialog.ac-screen",{"aria-label":"Astra Companion"},h("header",{},h("b",{},"Astra Companion"),status,close),waiting,panel);
  document.body.append(dialog);
  const seen=new Set();
  function offline(reason){
    clearTimeout(expiry);
    data=null;id=null;waitingFor=null;pending=false;signature="";panel.hidden=true;waiting.hidden=false;
    status.textContent=reason;status.classList.remove("online");
  }
  function paint(){
    if(!data)return;
    const st={...data,paths:data.paths||3,name:"free"},imported=st.edge===IMPORTED;
    const junction=imported?null:fork(st);
    const order=imported?[]:turnOrder(junction.i,st.dir,st.paths);
    const turn=order.indexOf(st.pick);
    road.textContent=imported?"Follow the route":roads[st.edge].name;
    if(imported)instruction.textContent=distance(st.remaining)+" to turnaround";
    else instruction.replaceChildren(arrow(turn,order.length),distance(st.remaining)+" · "+junction.options[st.pick].name);
    mapToggle.hidden=imported;
    if(imported)profile(map,data.ahead,true);
    else {
      mapToggle.textContent=["Overview","Zoom in","Follow"][zoom];
      drawMap(map,st,[],zoom?"full":"mini",{level:zoom===1?0:4});
    }
    const show=data.turns&&!imported;
    const layout=show?st.edge+"/"+st.dir:"off";
    if(signature!==layout){
      signature=layout;
      choices=show?turnButtons(st,metric,n=>command("turn",n)):null;
      turns.replaceChildren(...(choices?.buttons||[]));
    }
    turns.hidden=!show;
    choices?.select(st.pick);
    workout.update(st.cue,null,Date.now()-last);
    draft.update(st.draftWatts);
    metrics.Power.textContent=num(st.pwr)+(st.sim?" W · sim":" W");
    metrics.Speed.textContent=(st.speed*3600/metre).toFixed(1)+" "+unit+"/h";
    metrics.Grade.textContent=(st.grade>0?"+":"")+st.grade+"%";
    // Use empty tiles for distance and climb, without concealing a sensor
    // that dropped out after the start of this session.
    function sensor(key,n,unit,other,value){
      if(Number.isFinite(n))seen.add(key);
      const measured=seen.has(key);
      metrics[key].previousElementSibling.textContent=measured?key:other;
      metrics[key].textContent=measured?num(n)+" "+unit:value;
    }
    const travelled=(st.metres/metre).toFixed(2)+" "+unit;
    const ascent=Math.round(st.climb*(metric?1:3.28084))+(metric?" m":" ft");
    sensor("Cadence",st.cad,"rpm","Distance",travelled);
    sensor("Heart rate",st.hr,"bpm","Ascent",ascent);
    metrics.Time.textContent=elapsed(st.seconds);
    climb.textContent=[seen.has("Cadence")&&travelled,seen.has("Heart rate")&&ascent+" ↑","Next "+distance(1000)].filter(Boolean).join(" · ");
    profile(chart,data.ahead,false);
    wave.hidden=!st.social;
  }
  async function command(kind,pick){
    if(!data||stopped||!current()||Date.now()-last>5000)return;
    if(pending&&kind!=="pause")return;
    const session=id,token=Symbol(),{edge,dir}=data;
    pending=token;waitingFor=null;clearAt=0;feedback.textContent="Sending…";
    try{
      const {seq}=await api("companion",{id,action:"command",kind,edge,dir,pick});
      if(!stopped&&current()&&id===session&&token===pending){
        waitingFor={seq,kind,edge,dir,pick};feedback.textContent="Sent to Astra";
      }
    }catch(e){if(!stopped&&current()&&id===session&&token===pending)feedback.textContent=e.message;}
    finally{if(pending===token)pending=false;}
  }
  async function read(){
    clearTimeout(timer);
    if(!current()||!dialog.isConnected||!dialog.open)return end();
    if(document.hidden||reading)return;
    reading=true;
    try{
      const started=performance.now();
      const r=await api("companion",{action:"read",paths:4});
      if(stopped||!current()||document.hidden)return;
      const age=r.age+performance.now()-started;
      if(!r.data||!Number.isFinite(age)||age>=5000)offline("Waiting");
      else{
        if(id!==r.id){seen.clear();feedback.textContent="";waitingFor=null;pending=false;}
        if(waitingFor&&r.ack===waitingFor.seq){
          feedback.textContent=waitingFor.kind==="turn"?turnFeedback(waitingFor,r.data):"Received by Astra";
          clearAt=Date.now()+4500;waitingFor=null;
        }else if(waitingFor&&(r.expired>=waitingFor.seq||r.ack>waitingFor.seq)){
          feedback.textContent=waitingFor.kind==="turn"?"Turn expired. Check your route.":"Command expired. Try again.";
          waitingFor=null;
        }
        data=r.data;id=r.id;last=Date.now()-age;
        clearTimeout(expiry);expiry=setTimeout(()=>offline("Reconnecting"),5000-age);
        if(!status.classList.contains("online")){
          status.textContent="Live";status.classList.add("online");
        }
        waiting.hidden=true;panel.hidden=false;paint();
      }
    }catch{if(!stopped)offline("Reconnecting");}
    finally{reading=false;if(!stopped&&!document.hidden)timer=setTimeout(read,data?1150:2500);}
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
    if(!document.hidden){keepAwake();read();}
    else {clearTimeout(timer);wake?.release().catch(()=>{});wake=null;offline("Waiting");}
  }
  const countdown=setInterval(()=>{
    if(clearAt&&Date.now()>=clearAt){feedback.textContent="";clearAt=0;}
    if(data?.cue&&!document.hidden)workout.tick(data.cue,Date.now()-last);
  },250);
  function end(){
    if(stopped)return;stopped=true;clearTimeout(timer);clearTimeout(expiry);clearInterval(countdown);
    document.removeEventListener("visibilitychange",visible);
    wake?.release().catch(()=>{});dialog.remove();
  }
  dialog.addEventListener("close",end,{once:true});
  document.addEventListener("visibilitychange",visible);
  dialog.showModal();keepAwake();read();
  return end;
}
