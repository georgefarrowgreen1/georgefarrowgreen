import {h} from "./ui.js";
import {courseList,duration,titleOf} from "./astra-deck.js";
import {roadGap,clamp} from "./alpine-course.js";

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
