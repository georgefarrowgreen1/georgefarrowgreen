import {h,svg,icon} from "./ui.js";
import {hudBar,pulses} from "./ride-hud.js";
import {continentRegions,continentRoutes} from "./astra-continent.js";
import {alpineBackdrop,courseList,islandFeature,distanceOf,duration,titleOf} from "./astra-deck.js";
import {drawMap,cafes} from "./alpine-land.js";
import {summits} from "./astra-expeditions.js";
import {climbLabel} from "./astra-expeditions.js";
import {clubs as roadClubs} from "./astra-peloton.js";
import {roadGap,lineClear,airflow,clamp,at,travel,roads,fork,left,IMPORTED,roadPick,earthJunction,turnBearing,turnAngles,turnHint} from "./alpine-course.js";
import {earthLabels} from "./astra-earth-data.js";

import {formats,formatName,venueOf,eligibleCourse,eventLength,raceCalls} from "./astra-race-rules.js";
import {championshipView,finishReview} from "./astra-racing.js";
export {standings,teamTimes} from "./astra-racing.js";
// A caller's signal cancels its own request. With no network, or no answer
// in 8.5 s, say so in Astra's words, never the browser's. A proxy's or a
// signed-out reply can be an empty or HTML page: keep its status either way.
export const astraAPI=owner=>async(op,params={},signal)=>{
  const timeout=AbortSignal.timeout(8500);
  let res,data;
  try{
    res=await fetch("/api/fitness/astra",{method:"POST",headers:{"Content-Type":"application/json",
      "X-Inflite-Route-Owner":owner},body:JSON.stringify({op,...params}),signal:signal?AbortSignal.any([signal,timeout]):timeout});
  }catch(e){
    if(signal?.aborted)throw e;
    throw Object.assign(Error("Couldn’t reach Astra. Check your connection and try again."),{cause:e});
  }
  try{data=await res.json();}catch{}
  if(!res.ok||!data)throw Object.assign(Error(data?.error||"Astra is offline."),{status:res.status});
  return data;
};
// Only active riders can get a one-use ticket. Browser and native transports
// share the same lifecycle. Older hosts and spectators keep HTTP snapshots.
function rideTransport(){
  if(typeof globalThis.astraRelay==="function")return globalThis.astraRelay;
  if(typeof WebSocket==="function"&&["https://fitness.inflite.ai","https://astra.inflite.ai","https://inflite.ai","https://os.inflite.ai"].includes(globalThis.location?.origin))
    return (_,token)=>new WebSocket("wss://fitness.inflite.ai/api/fitness/ride-stream",["astra-v1","a"+token]);
}

export function rideStream(owner,active,connect=rideTransport()){
  if(!connect)return;
  const poses=new Map();
  let socket,retryAt=0,backoff=1600,seq=0,pending=0,sent=0,heard=0,offset,uplink=0;
  let last,burstUntil=0,closed=false,leaseUntil=0,rtt=null;
  const stale=now=>now>=leaseUntil||now-heard>3000||socket?.readyState>=2;
  function stop(failed){
    const old=socket;
    socket=null;
    last=undefined;burstUntil=0;
    // An established link can ask for a fresh ticket at the next scheduled
    // roster pulse. Repeated unsuccessful handshakes still back off.
    if(failed&&rtt===null){
      retryAt=performance.now()+backoff;
      backoff=Math.min(backoff*2,30000);
    }else{retryAt=0;backoff=1600;}
    pending=0;rtt=null;
    try{old?.close();}catch{}
  }
  function receive(data){
    const now=performance.now();
    if(typeof data!=="string"||data.length>512||!active()||stale(now))return stop(true);
    const p=JSON.parse(data);
    if(p.ack!==undefined){
      if(!pending||p.ack!==pending||!Number.isFinite(p.now))return;
      rtt=Math.round(now-sent);
      const half=clamp((now-sent)/2,0,850);
      offset=p.now+half-now;
      uplink=Math.min(150,half);
      heard=now;pending=0;backoff=1600;
      return;
    }
    const history=poses.get(p.id);
    if(!history||!Number.isInteger(p.updated)||p.updated<=(history.at(-1)?.updated??0)||
       !Number.isInteger(p.edge)||!roads[p.edge]||!Number.isFinite(p.s)||p.s<0||p.s>roads[p.edge].length||
       ![-1,1].includes(p.dir)||!Number.isFinite(p.speed)||p.speed<0||p.speed>35||
       ![0,1,2,3].includes(p.pick)||p.pick===3&&p.edge===IMPORTED||
       !Number.isFinite(p.lane)||Math.abs(p.lane)>3.45||
       typeof p.standing!=="boolean"||!Number.isInteger(p.sampleMs)||p.sampleMs<0||p.sampleMs>750)return;
    const age=now+offset-p.updated;
    const prior=history.at(-1);
    // A later upload can still describe the same or an older physics tick.
    // Never restart a rider's freshness clock or reverse their trajectory.
    if(!Number.isFinite(age)||age>2000||age< -1000||
       prior&&p.updated-p.sampleMs<=prior.updated-prior.sampleMs)return;
    const {edge,s,dir,speed,pick,lane,standing,coasting,sampleMs,updated}=p;
    if(coasting!==undefined&&typeof coasting!=="boolean")return;
    history.push({edge,s,dir,speed,pick,lane,standing,coasting,sampleMs,updated,received:now-Math.max(0,age)});
    // At 10 Hz retain the preceding 500 ms physics interval, its velocity
    // baseline and headroom for jitter. Roster removal clears all samples.
    if(history.length>16)history.shift();
  }
  function roster(rows,ticket,epoch,half,until=Infinity){
    if(closed||!active())return;
    for(const id of poses.keys())if(!rows.some(r=>r.id===id))poses.delete(id);
    for(const {id} of rows)if(!poses.has(id))poses.set(id,[]);
    const now=performance.now();
    // A fresh HTTP grant must never revive a timed-out socket. Keep the
    // last eligible observations for the existing timeline's bounded coast.
    if(socket&&stale(now))stop(true);
    leaseUntil=until;
    if(!rows.length||now>=leaseUntil)return stop(false);
    if(socket||now<retryAt||typeof ticket!=="string"||!/^[0-9a-f]{96}$/.test(ticket))return;
    try{
      const ws=socket=connect(owner,ticket);
      heard=now;offset=epoch;uplink=half;pending=0;
      ws.onopen=()=>{
        if(socket===ws&&(!active()||stale(performance.now())||ws.protocol!=="astra-v1"))stop(true);
      };
      ws.onmessage=event=>{
        if(socket!==ws)return;
        try{receive(event.data);}catch{stop(true);}
      };
      ws.onerror=ws.onclose=()=>{if(socket===ws)stop(true);};
    }catch{stop(true);}
  }
  return {
    poses,roster,
    get request(){
      const now=performance.now();
      if(closed||!active())return;
      if(socket&&stale(now))stop(true);
      return socket?2:now>=retryAt?1:undefined;
    },
    rtt(now){return socket?.readyState===1&&!stale(now)?rtt:null;},
    close(){closed=true;stop(false);poses.clear();},
    tick(st,time,watts,coasting){
      if(!socket)return;
      const now=performance.now();
      if(!active()||stale(now))return stop(true);
      // Drop intermediate updates under backpressure. Never queue ride data
      // for replay after reconnect, or publish the between-frame preview.
      if(socket.readyState!==1||pending||socket.bufferedAmount)return;
      // Compare with the last transmitted pose, including a change of exit
      // made while the previous packet was in flight. Watts only trigger a
      // burst locally. No sensor values are sent or copied to a ride record.
      const {edge,s,dir,speed,lane}=st,pick=fork(st).choice,standing=st.stand>=.5;
      const elapsed=now-sent;
      if(last){
        if(last.edge!==edge||last.dir!==dir||last.pick!==pick||last.standing!==standing||last.coasting!==coasting||
           Math.abs(lane-last.lane)>.025||Math.abs(speed-last.speed)>.0005*elapsed||
           Math.abs(watts-last.watts)>=85||speed>.1&&(st.brake||st.autoBraking||Math.abs(at(st).bend)*speed>.09)){
          burstUntil=now+800;
        }
        // Allow small variations in the 100 ms interval. Stay at two
        // updates per second on a steady wheel or while stopped.
        if(elapsed<(now<burstUntil?95:480))return;
      }
      const sampleMs=Math.round(clamp(now-time,0,600)+uplink);
      pending=++seq;sent=now;
      last={edge,dir,speed,lane,pick,standing,watts,coasting};
      try{socket.send(JSON.stringify({seq,edge,s,dir,speed,pick,lane,standing,coasting,sampleMs}));}
      catch{stop(true);}
    }
  };
}

const button=(label,onclick)=>h("button",{type:"button",onclick},label);
const field=(name,node)=>h("label.rr-field",{},h("span",{},name),node);
const options=items=>h("select",{},items.map(([value,label])=>h("option",{value},label)));
const issue=(node,e)=>node.textContent=e.message||"Reconnect and try again.";
const teamName=t=>t===1?"Jade":"Coral";
export function eventBrowser(api,current,enter){
  const root=h("div.ax-clubhouse"),status=h("small",{role:"status"}),list=h("div");
  root.append(status,list);
  let serial=0;
  async function load(op="events",params){
    const tick=++serial;
    status.textContent="Loading…";
    try{
      if(op!=="events")await api(op,params);
      const {events,clubs,now,series=[]}=await api("events",{volcano:true});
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
      const create=h("details.ax-tour.ax-schedule",{},h("summary",{},icon("plus",19),"Schedule a ride"),
        field("Title",title),field("Format",kind),description,courseField,field("Start",start),field("Audience",scope),
        h("small",{},"Your audience sees your name, results and live position during the ride."),
        button("Create event",()=>load("create",{title:title.value.trim()||formats[kind.value],course:kind.value==="series"?"lake":course.value,
          start:Math.max(now,Date.parse(start.value)),kind:kind.value,scope:scope.value.length===32?"club":scope.value,club:scope.value})));
      const filter=options([["","All events"],["mine","Joined"],...clubs.map(c=>[c.id,"Club · "+c.name])]);
      const cards=h("div.ax-calendar");
      filter.onchange=()=>{
        const matches=events.filter(e=>!filter.value||(filter.value==="mine"?e.team:e.club===filter.value));
        cards.replaceChildren(...(matches.length?matches.map(render):
          [h("p.ax-empty",{},icon("calendar",25),filter.value==="mine"?"No joined rides.":"No rides scheduled.")]));
      };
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
        h("div.ax-filter",{},field("Calendar",filter),button([icon("loop",19),h("span",{},"Refresh events")],()=>load())),cards);
      function render(e){
        const rows=h("div"),teamRace=!!e.series||["team","relay"].includes(e.kind);
        const enterTeam=team=>button(teamRace?"Join "+teamName(team):"Join event",()=>load("enter",{id:e.id,team}));
        const venue=venueOf(e.kind);
        const label=venue?venue.name+" · "+venue.laps+" × "+venue.lap+" m":titleOf(e.course);
        const scope=e.series?"Round "+(e.round+1)+" · "+formatName(e.kind):formatName(e.kind);
        const when=new Date(e.start);
        return h("section.ax-event",{},h("div.ax-discipline",{},scope,e.team&&h("span",{},
            icon("check",15),teamRace?teamName(e.team):"Joined")),
          h("b",{},e.title),
          h("time",{datetime:when.toISOString()},icon("today",16),when.toLocaleString(undefined,{weekday:"short",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})),
          h("div.ax-venue",{},icon("pin",16),label),
          h("small",{},e.creator+" · "+({friends:"Mutual friends",club:"Club",public:"Public"})[e.scope]),
          e.series&&!e.team&&h("small",{},"Join all four rounds. Power sensor required to score. Organiser appoints captains."),
          h("small",{},e.team?"Live position shared during the ride.":"Joining shares your name, team, result and live position during the ride."),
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

// Use the same signed road gap as drafting. Never bridge separate hairpins
// or hear a rider interpolated past the last reliable position.
export function voiceField(me,riders,peers,now){
  const near=[];
  for(const rider of riders){
    const age=now-rider.received;
    if(rider.ghost||!peers.includes(rider.id)||!(age>=0&&age<4500))continue;
    const gap=roadGap(me,rider);
    if(!Number.isFinite(gap)||Math.abs(gap)>=120)continue;
    const offset=(rider.lane??1.41)-(me.lane??1.41);
    const distance=Math.hypot(gap,offset);
    if(!(distance<120))continue;
    // Keep dialogue intelligible at overlap, with a darker sound behind
    // the shoulder. Ease out the final 30 m before disconnecting.
    const reach=Math.hypot(distance,1.2);
    near.push({id:rider.id,distance,pan:.85*offset/reach,
      cutoff:(9100+3300*gap/reach)/(1+.015*distance),
      gain:.94*clamp((120-distance)/30)/(1+distance/16)});
  }
  return near.sort((a,b)=>a.distance-b.distance||a.id.localeCompare(b.id)).slice(0,4);
}

// Direct audio is separate from presence. Both friends must explicitly turn
// it on. No microphone tracks or SDP are included in replays or broadcasts.
export function spatialVoice(api,live,position,notice){
  let active,closed=false;
  const toggle=button("Voice off",()=>{
    if(active)return active.leave();
    const group=live();
    if(closed||document.hidden||!group?.publishing||!group.session)return notice("Connect to friends first.");
    start(group.session);
  });
  async function start(session){
    // Consent belongs to one click in one ride. A late permission response,
    // SDP packet or failed offer cannot attach to a replacement call.
    const call=active={leave};
    const events=new AbortController(),connections=new Map();
    let stream,ctx,timer,monitor,confirmed,waiting,peers=[],mono=false;
    const present=()=>active===call&&!document.hidden&&live()?.session===session&&live().publishing;
    function drop(id){
      const item=connections.get(id);if(!item)return;
      connections.delete(id);
      item.finishICE?.();
      item.pc.ontrack=null;
      item.pc.close();item.source?.disconnect();item.filter.disconnect();item.pan?.disconnect();item.gain.disconnect();
      item.audio.pause();item.audio.srcObject=null;
    }
    function leave(message){
      if(active!==call)return;
      active=null;
      events.abort();
      clearTimeout(timer);clearInterval(monitor);
      stream?.getTracks().forEach(t=>t.stop());
      for(const id of connections.keys())drop(id);
      if(stream)api("voice",{session,on:false}).catch(()=>{});
      ctx?.close().catch(()=>{});
      toggle.textContent="Voice off";
      if(message)notice(message);
    }
    const lost=()=>leave("Voice disconnected · microphone off");
    async function exchange(id,packet){
      let item=connections.get(id);
      if(!item){
        if(packet?.type==="answer")return;
        const filter=ctx.createBiquadFilter(),gain=ctx.createGain();
        const pan=mono?null:ctx.createStereoPanner?.();
        gain.gain.value=0;
        filter.type="lowpass";filter.Q.value=-3;
        if(pan){filter.connect(pan);pan.connect(gain);}
        else filter.connect(gain);
        gain.connect(ctx.destination);
        const audio=new Audio(),pc=new RTCPeerConnection();
        item={pc,filter,pan,gain,audio,born:performance.now()};
        connections.set(id,item);
        pc.ontrack=e=>{
          if(!present()||connections.get(id)!==item||e.track.kind!=="audio")return;
          const incoming=new MediaStream([e.track]);
          audio.muted=true;audio.srcObject=incoming;audio.play().catch(()=>{});
          item.source?.disconnect();
          item.source=ctx.createMediaStreamSource(incoming);
          item.source.connect(filter);
        };
        for(const track of stream.getAudioTracks())pc.addTrack(track,stream);
      }
      const {pc}=item;
      if(packet)await pc.setRemoteDescription({type:packet.type,sdp:packet.sdp});
      if(packet?.type==="answer"||connections.get(id)!==item)return;
      await pc.setLocalDescription();
      if(connections.get(id)!==item)return;
      if(pc.iceGatheringState!=="complete")await new Promise(resolve=>{
        item.finishICE=()=>{
          pc.onicegatheringstatechange=null;
          clearTimeout(time);resolve();
        };
        const time=setTimeout(item.finishICE,3200);
        pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==="complete")item.finishICE();};
      });
      if(present()&&connections.get(id)===item)await api("signal",{session,to:id,type:pc.localDescription.type,sdp:pc.localDescription.sdp});
    }
    // Local updates do not poll the server. Drop the actual peer connection
    // on separation, so a rider outside the group cannot hear us either.
    function place(){
      const now=performance.now();
      if(!present()||now-confirmed>6800){lost();return [];}
      const near=voiceField(position(),live().all(now),peers,now);
      let count=0;
      for(const [id,item] of connections){
        const voice=near.find(v=>v.id===id),state=item.pc.connectionState;
        if(!voice||state==="failed"||state==="closed"||state!=="connected"&&now-item.born>18000){
          drop(id);continue;
        }
        if(state==="connected"){item.born=now;count++;}
        item.pan?.pan.setTargetAtTime(voice.pan,ctx.currentTime,.09);
        item.filter.frequency.setTargetAtTime(voice.cutoff,ctx.currentTime,.12);
        item.gain.gain.setTargetAtTime(state==="connected"?voice.gain/Math.sqrt(near.length):0,ctx.currentTime,.11);
      }
      // A direct connection isn't possible on every network. Don't leave a
      // live microphone and silently retry offers forever if nobody connects.
      if(count||!near.length)waiting=null;
      else if(now-(waiting??=now)>=20000){
        leave("Cannot reach nearby riders directly · microphone off");
        return [];
      }
      const label=waiting!=null?"Connecting voice · Leave":"Voice on · "+count+" · Leave";
      if(toggle.textContent!==label)toggle.textContent=label;
      return near;
    }
    async function tick(){
      try{
        const result=await api("voice",{session,on:true});
        if(active!==call)return;
        if(!present()||performance.now()-confirmed>6800)return lost();
        confirmed=performance.now();peers=result.peers;
        for(const {id} of place()){
          const packet=result.signals.find(s=>s.id===id);
          if(packet?.type==="offer")drop(id);
          if(packet||!connections.has(id)&&result.id<id){
            const request=exchange(id,packet),item=connections.get(id);
            request.catch(()=>{if(item&&connections.get(id)===item)drop(id);});
          }
        }
        if(active===call)timer=setTimeout(tick,2400);
      }catch{lost();}
    }
    toggle.textContent="Cancel voice";
    try{
      const options={signal:events.signal};
      window.addEventListener("pagehide",lost,options);
      window.addEventListener("offline",lost,options);
      document.addEventListener("visibilitychange",()=>{if(document.hidden)lost();},options);
      try{mono=localStorage.getItem("astra:ride-mono")==="true";}catch{}
      ctx=new AudioContext();
      await ctx.resume();
      if(!present())return lost();
      const audio=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true},video:false});
      if(!present()){audio.getTracks().forEach(t=>t.stop());return lost();}
      stream=audio;
      for(const track of stream.getAudioTracks())track.addEventListener("ended",lost,options);
      ctx.addEventListener?.("statechange",()=>{if(ctx.state!=="running")lost();},options);
      if(!stream.getAudioTracks().some(t=>t.readyState==="live"))return lost();
      toggle.textContent="Mute & leave";
      confirmed=performance.now();
      monitor=setInterval(place,200);
      tick();
    }catch{leave("Allow microphone access or check the audio device.");}
  }
  return {toggle,close(){closed=true;active?.leave();}};
}

export const reactions={wave:"Hello!",wait:"Ease up",nice:"Great effort!",regroup:"Regroup",
  left:"Turn left",right:"Turn right",hazard:"Hazard",slow:"Slowing down"};

// Suspend at the start of network coasting, before the forecast's
// artificial deceleration can persuade the rider to change lines.
const wheelStale=(r,now)=>now-r.received>=(Number.isInteger(r.sampleMs)?3500:3000);

// Only live mutual friends on our chosen road can lead. Use the actual gap
// along the road, including through a shared exit, never screen proximity.
export function wheelLines(st,riders,now,held){
  if(st.tt||st.brake||!riders.length)return [];
  const choices=[],traffic=[];
  const road=at(st),wind=airflow(st,road,st.conditions),probe={...st};
  const apparent=st.speed+(st.headwind??wind.head);
  const drift=(st.crosswind??wind.side)/Math.max(3,apparent);
  for(const r of riders){
    if(!r.id||r.ghost||!roads[r.edge]||!Number.isFinite(r.lane)||!Number.isFinite(r.speed))continue;
    const gap=roadGap(st,r);
    if(!Number.isFinite(gap))continue;
    const pace=r.speed-st.speed;
    traffic.push({gap,lane:r.lane,targetLane:r.targetLane,closing:-pace});
    // Keep a small margin outside the wake for a rider already selected.
    // Forecasts are stationary at five seconds and leave the choices.
    if(gap<2.1||gap>(held===r.id?20:17)||r.speed<1||
       !Number.isFinite(r.received)||r.received>now||now-r.received>=5000)continue;
    // Aim at the downwind centre of the wake as we settle onto the
    // line. A leader slowing into our path is never a safe target.
    const projected=gap+2*pace;
    const stale=wheelStale(r,now);
    probe.lane=clamp(r.lane-drift*clamp(gap+.75*pace,2.1,17),-3.2,3.2);
    const draft=stale||apparent<=1?0:airflow(probe,road,st.conditions,[r]).draft;
    // A tailwind or a wake blown completely off the road gives no
    // shelter. Ease back behind the leader instead of chasing the verge.
    const lane=clamp(r.lane+(probe.lane-r.lane)*clamp((draft-.003)/.01),-3.2,3.2);
    const score=projected>17?0:draft/(1+.65*Math.abs(pace)+.32*Math.abs(st.lane-lane));
    choices.push({id:r.id,label:r.label,gap,pace,projected,stale,score,lane});
  }
  for(const q of choices)if(q.stale||q.projected<=2.1||!lineClear(st.lane,q.lane,traffic)){
    q.lane=null;q.score=0;
  }
  return choices.sort((a,b)=>a.gap-b.gap);
}

// Auto picks once. A stronger wheel appearing later never transfers
// control to a different rider, even while a connection is recovering.
function chooseWheel(choices,id){
  if(id)return choices.find(q=>q.id===id);
  let best;
  for(const q of choices)if(q.score>(best?.score??.005))best=q;
  return best;
}

// The selection lives only in this mounted ride. The existing physics
// integrator rate-limits the steering and handles grip, power and drafting.
export function wheelControl(st,getRiders,notice,metric){
  let held="",roster="",lastSample,command,warning=false,suspended="",auto=false;
  const lines=(riders,now)=>wheelLines(st,riders,now,held).filter(q=>!q.stale);
  const select=h("select",{"aria-label":"Friend ahead",onchange:()=>refresh()});
  const hint=h("small");
  const toggle=button("Hold a wheel",()=>{
    if(held){
      release();notice("Wheel released");
    }else{
      const now=performance.now(),riders=getRiders(now);
      const q=chooseWheel(lines(riders,now),select.value);
      if(q){
        held=q.id;auto=!select.value;
        command=st.targetLane;
        notice("Following "+q.label+" · Steer or brake to release");
      }else notice("Wheel out of reach");
    }
    refresh();
  });
  const el=h("div.aw-wheel",{hidden:true},select,toggle,hint);
  function steer(lane){
    command=lane;
    if(lane==null)delete st.targetLane;
    else st.targetLane=lane;
  }
  function release(){
    if(!held)return;
    held=suspended="";warning=false;lastSample=undefined;
    if(st.targetLane===command)steer();
    if(auto)select.value="";
  }
  function aim(now,r,q){
    // The live roster is the authority. A missing rider may have
    // revoked access. Never retain a name or ID for a future rejoin.
    if(st.tt||st.brake||st.targetLane!==command)return release();
    if(!r||r.ghost||r.dir!==st.dir||!Number.isFinite(r.received)||r.received>now||
       now-r.received>=9000||lastSample!=null&&now-lastSample>=9000){
      release();notice("Wheel out of reach");
      return;
    }
    if(wheelStale(r,now)){
      suspended="link";warning=false;steer();
      return;
    }
    if(!q){
      release();notice("Wheel out of reach");
      return;
    }
    lastSample=r.received;
    suspended=q.lane==null?"line":"";
    steer(q.lane??undefined);
    // Hysteresis prevents repeated vibration near the warning threshold.
    const opening=!suspended&&q.pace>(warning?.1:.3)&&q.projected>=(warning?9.5:12);
    if(opening&&!warning)notice("Gap opening");
    warning=opening;
  }
  function refresh(now=performance.now()){
    const riders=getRiders(now),choices=lines(riders,now);
    if(held)aim(now,riders.find(r=>r.id===held),choices.find(q=>q.id===held));
    // Retain the chosen rider and avoid replacing options as gaps fluctuate.
    const waiting=suspended==="link";
    const key=waiting?"paused":"live:"+choices.map(q=>q.id).sort().join(",");
    if(roster!==key){
      roster=key;
      const id=held||select.value;
      if(waiting)select.replaceChildren(h("option",{value:""},"Wheel paused"));
      else select.replaceChildren(h("option",{value:""},"Auto · Best draft"),
        ...choices.map(q=>h("option",{value:q.id},q.label)));
      select.value=!waiting&&choices.some(q=>q.id===id)?id:"";
    }
    el.hidden=!held&&!choices.length;
    select.disabled=!!held;
    toggle.textContent=held?"Release wheel":"Hold a wheel";
    toggle.setAttribute("aria-pressed",String(!!held));
    if(held&&!waiting)select.value=held;
    const q=chooseWheel(choices,select.value);
    toggle.disabled=!held&&!q;
    hint.className=warning?"aw-warning":"";
    if(waiting){hint.textContent="Reconnecting · Steering paused";return;}
    if(!q){hint.textContent="No clear draft · Choose a rider to wait";return;}
    const gap=metric?round(q.gap)+" m":Math.round(q.gap/.3048)+" ft";
    const who=select.value?"":q.label+" · ";
    hint.textContent=who+gap+" ahead · "+(warning?"Gap opening":q.lane==null?"Waiting for a clear line":
      held?"Steer or brake to release":"Your power sets the pace");
  }
  return {el,refresh,release,get active(){return !!held;},
    get warning(){return warning;},get suspended(){return !!suspended;},
    step(now){if(held)refresh(now);}};
}

// A pin is a public road number, negative for a café and positive for
// a summit. Resolve it locally along the chosen exits, never by proximity
// to an adjacent road. Do not wrap back to a missed rendezvous next lap.
export function nextRegroup(st,point){
  if(st.tt)return;
  const q={edge:st.edge,name:st.name,pick:st.pick,dir:st.dir,s:st.s};
  let distance=0;
  for(let i=0;i<8;i++){
    const r=roads[q.edge];
    if(!r)return;
    if(q.edge===IMPORTED){
      const summit=summits.find(s=>s.key===r.source?.key&&s.code===r.source.code);
      if(summit&&q.dir===1&&left(q)>0&&(point==null||point===IMPORTED))
        return {point:IMPORTED,name:summit.name,distance:left(q)};
      return;
    }
    const cafe=cafes.find(c=>c.edge===q.edge);
    let next;
    function consider(id,s,name){
      const ahead=(s-q.s)*q.dir;
      if(ahead>0&&(point==null||point===id)&&(!next||distance+ahead<next.distance))
        next={point:id,name,distance:distance+ahead};
    }
    if(cafe)consider(-q.edge,cafe.s,cafe.name);
    if(r.gain>60)consider(q.edge,r.climb,r.name+" summit");
    if(next)return next;
    const step=left(q)+.01;
    distance+=step;
    travel(q,step);
  }
}

// Parallel legs of one district end at the same junction. Only call it
// a rejoin if both riders are heading onto the same road from there.
// Compare the remaining metres on each leg, never the distance through
// the valley. Friend presence supplies speed, not power or body data.
export function forkRejoin(st,riders,now){
  if(st.tt||st.edge===IMPORTED||!riders.length)return;
  const distance=left(st),next=fork(st);
  let best,score=Infinity;
  for(const r of riders){
    if(!r.id||r.ghost||r.ambient||r.dir!==st.dir||r.edge===st.edge||r.edge===IMPORTED||
       !roads[r.edge]||r.edge%8!==st.edge%8||!Number.isFinite(r.s)||r.s<0||r.s>roads[r.edge].length||
       !Number.isFinite(r.speed)||r.speed<0||r.speed>35||
       !Number.isFinite(r.received)||r.received>now||wheelStale(r,now)||fork(r).choice!==next.choice)continue;
    const remaining=left(r);
    // A speed on a descent says little about a distant climb. Show
    // distances until both riders are within ten minutes at this pace.
    const timed=st.speed>=1&&r.speed>=1&&distance/st.speed<=600&&remaining/r.speed<=600;
    const gap=timed?remaining/r.speed-distance/st.speed:null;
    const rank=timed?Math.abs(gap):600+Math.abs(remaining-distance);
    if(rank<score||rank===score&&r.id<best.friend.id){
      score=rank;
      best={road:next.options[next.choice].name,distance,remaining,gap,friend:r};
    }
  }
  return best;
}

// Prefer a stop beyond the merge over a summit on only one branch.
// Check both itineraries from the current position to exclude a missed
// pin on the next lap. The actual invitation still needs a button press.
function sharedStop(st,merge){
  const {edge,s,dir,name,pick}=st;
  const after=travel({edge,s,dir,name,pick},merge.distance+.01);
  const stop=nextRegroup(after);
  if(stop&&nextRegroup(merge.friend,stop.point))return nextRegroup(st,stop.point);
}

// Opting in keeps a private reminder even if the rider ahead has already
// crested. Never relay a friend's invitation to our other contacts.
export function rollingRegroup(st,getRiders,notice,metric){
  let chosen,offered,lastOffer,joined=false,near=false,direction,rejoin="";
  const distance=m=>metric?m>=1000?round(m/1000)+" km":Math.round(m)+" m":
    m>=1609?round(m/1609)+" mi":Math.round(m/.3048)+" ft";
  const status=h("small");
  const toggle=button("Set regroup",()=>{
    if(chosen){
      chosen=null;
      notice(joined?"Left regroup":"Regroup cancelled");
    }else if(offered){
      chosen=offered;joined=!!chosen.from;near=false;direction=st.dir;
      notice((joined?"Joined":"Invited friends")+" · "+chosen.name);
    }
    refresh();
  });
  const arrival=h("small.aw-rejoin",{hidden:true});
  const el=h("div.aw-meet",{hidden:true},status,toggle,arrival);
  function refresh(){
    const now=performance.now(),riders=getRiders(now);
    const merge=forkRejoin(st,riders,now);
    let hint="";
    rejoin="";
    if(merge){
      const {road,friend,gap,remaining}=merge;
      const who=friend.label||"Friend",delta=Math.abs(gap);
      const wait=delta<90?Math.round(delta/5)*5+" s":Math.round(delta/60)+" min";
      const when=gap==null?who+" has "+distance(remaining)+" to go":
        delta<5?"Together at this pace":who+" arrives about "+wait+(gap>0?" later":" earlier")+" at this pace";
      hint="Rejoin on "+road+" in "+distance(merge.distance)+" · "+when;
      if(gap!=null&&delta<=120&&merge.distance<=2000)rejoin="Rejoin · "+distance(merge.distance);
    }
    arrival.hidden=!hint;
    if(arrival.textContent!==hint)arrival.textContent=hint;
    if(chosen){
      const next=direction===st.dir&&nextRegroup(st,chosen.point);
      if(!next)notice(chosen.distance<50?"Regroup here · Roll easy together":"Regroup off route");
      else if(!near&&next.distance<=150){
        near=true;
        notice("Regroup ahead · "+next.name+" · "+distance(next.distance));
      }
      chosen=next;
    }
    if(!chosen){
      let invite;
      for(const r of riders){
        if(r.meet==null||r.dir!==st.dir||now-r.received>=5000)continue;
        const next=nextRegroup(st,r.meet);
        if(next&&(!invite||next.distance<invite.distance))invite={...next,from:r.label||"Friend"};
      }
      if(invite&&lastOffer!==invite.point)notice(invite.from+" · Regroup at "+invite.name+" · Join in Race controls");
      lastOffer=invite?.point;
      offered=invite||(merge&&sharedStop(st,merge))||nextRegroup(st);
    }
    const target=chosen||offered;
    el.hidden=!target&&!merge;
    status.hidden=toggle.hidden=!target;
    if(!target){status.textContent="";return;}
    status.textContent=(target.from?target.from+" · ":"")+target.name+" · "+distance(target.distance);
    toggle.textContent=chosen?(joined?"Leave regroup":"Cancel regroup"):target.from?"Join regroup":"Set regroup";
  }
  return {el,refresh,get point(){return joined||direction!==st.dir?undefined:chosen?.point;},
    get label(){return chosen?"Regroup · "+distance(chosen.distance):rejoin;}};
}

// Bay arenas are inside the lake loop. The other passes are beyond the hills.
export function turnOrder(i,dir,paths=4,volcano=true){
  const order=i===0?[3,2,0,1]:i===5?[2,0,1,3]:[1,4,7].includes(i)?[3,0,1,2]:[0,1,2,3];
  if(paths===3||i===0&&!volcano)order.splice(order.indexOf(3),1);
  return dir>0?order:order.reverse();
}
const round=n=>Math.round(n*10)/10;
// Keep the phone's group panel independent of identity, even for a race.
// Gaps measure a shared road, never proximity across two different bends.
export function packScreen(st,mode,others=[],eventKind){
  const type=eventKind?(eventKind==="race"?"event":eventKind):st.tt?"tt":mode;
  if(!["friends","race","event","team","relay","pace","partner","twin","group","tt","crit","track","hill","qualifier","endurance"].includes(type))return;
  const riders=others.filter(q=>!q.ghost&&!q.ambient);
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
    const gate=st.attempt?.gates?.find(g=>g.to>st.metres&&/^(?:KOM|Sprint)(?: \d+)?$/.test(g.name));
    if(gate&&type!=="relay"&&!venue){
      const active=st.metres>=gate.from;
      pack.gate={kind:gate.name.split(" ")[0],active,metres:Math.ceil((active?gate.to:gate.from)-st.metres)};
    }
  }
  return pack;
}
// One public marker per virtual group. Names and jerseys come from the
// phone's own catalogue. Private courses keep their relative trace only.
function clubFrame(st,leaders){
  if(st.edge===IMPORTED||st.tt||st.closedRoad||st.stage!=null||!leaders?.length)return;
  const rows=[];
  for(const r of leaders){
    if(!r.ambient||!r.captain||r.edge===IMPORTED||!roadClubs[r.clubIndex])continue;
    rows.push([r.clubIndex,r.wave,r.edge,Math.round(r.s),r.dir,fork(r).choice,round(r.speed),Math.ceil(r.eta),r.joined?1:0]);
  }
  if(rows.length)return rows;
}
export function clubMarkers(frame){
  const markers=[];
  for(const [clubIndex,wave,edge,s,dir,pick,speed,eta,joined] of frame.clubs||[]){
    const club=roadClubs[clubIndex];
    if(!club||!roads[edge]||edge===IMPORTED)continue;
    const r={clubIndex,wave,edge,s:Math.min(s,roads[edge].length),dir,pick,speed,eta,name:"free",
      ambient:true,captain:true,joined:!!joined,club:clubIndex+"-"+wave,clubName:club.name,clubSize:club.size,kit:club.kit};
    r.exit=fork(r).options[pick].name;
    markers.push(r);
  }
  return markers;
}

export function rideScreen(st,values,{turns,social,sim,watts,cue,mode,others,eventKind,climbInfo,wheelGap,clubs,shifting,alert}){
  const p=at(st),ahead=[],probe={...st};
  for(let i=0;i<=40;i++){
    const q=i?at(travel(probe,25)):p,dx=q.x-p.x,dz=q.z-p.z;
    // Relative geometry only, even on a personal route.
    ahead.push([round(-dx*p.fz+dz*p.fx),round(dx*p.fx+dz*p.fz),round(q.y-p.y)]);
  }
  const pack=packScreen(st,mode,others,eventKind);
  const markers=!eventKind&&["solo","friends"].includes(mode)&&clubFrame(st,clubs);
  // Only this instant's comparison reaches the phone, never the personal ghost.
  let pacing;
  if(climbInfo){
    const {gap,remaining,ramp}=climbInfo;
    pacing={remaining:Math.ceil(remaining)};
    if(Number.isFinite(gap))pacing.gap=Math.sign(gap)*Math.round(Math.abs(gap));
    if(ramp?.grade>0)pacing.ramp={grade:Math.round(ramp.grade*1000)/1000,distance:Math.max(0,Math.round(ramp.distance))};
  }
  const j=!eventKind&&st.stage==null&&earthJunction(st);
  const earth=j&&{id:j.id,pick:j.pick,distance:Math.ceil(j.distance),angles:j.angles,options:j.options.map(o=>({
    length:Math.round(o.length),gain:Math.round(o.gain),grade:round(o.grade*100)}))};
  // Public fork only. The phone knows the roads' names and elevation,
  // so no route plan, measurements or target power need to leave this screen.
  const guide=turns&&!eventKind&&st.stage==null&&st.edge!==IMPORTED&&!st.tt&&st.homeGuide;
  return {paths:4,volcano:true,edge:st.edge,...(st.edge!==IMPORTED?{s:st.s}:{}),dir:st.dir,pick:fork(st).choice,turns,social,sim,
    ...(guide?{homeGuide:{minutes:guide.minutes,budget:guide.budget,
      options:guide.options.map(({pick,minutes})=>({pick,minutes}))}}:{}),
    // A fixed circuit crosses the line in the same direction. Only share
    // this distinction, never the course or a rider's position on it.
    ...(st.edge===IMPORTED&&roads[IMPORTED].source.loop&&!j?{circuit:true}:{}),
    ...(pack?{pack}:{}),...(markers?{clubs:markers}:{}),...(earth?{earth}:{}),...(pacing?{pacing}:{}),
    ...(Number.isFinite(st.conditions?.temp)?{temperature:Math.round(clamp(st.conditions.temp,-80,70)),
      grip:st.conditions.ice>.1?"Ice":st.conditions.snow?"Snow":st.conditions.damp>.24?"Wet":"Dry"}:{}),
    ...(Number.isFinite(st.headwind)?{headwind:round(clamp(st.headwind,-70,70))}:{}),
    ...(Number.isInteger(st.virtualGear)&&st.virtualGear>=1&&st.virtualGear<=12?{gear:st.virtualGear}:{}),
    ...(shifting&&!cue&&st.virtualGear?{shifting:true}:{}),
    ...(st.edge===IMPORTED&&st.expedition?.stage?{expedition:{
      stage:st.expedition.stage,skyline:st.expedition.id==="skyline",
      left:Math.ceil(Math.max(0,roads[IMPORTED].length-st.expedition.progress))}}:{}),
    ...(cue?{cue}:{}),pwr:sim?watts:values.pwr,hr:values.hr,cad:values.cad,speed:round(st.speed),
    ...(st.draftWatts>0&&st.draftWatts<=32767?{draftWatts:st.draftWatts}:{}),
    ...(social&&wheelGap?{wheelGap:true}:{}),
    grade:round(p.grade*100),seconds:Math.floor(st.seconds),metres:Math.round(st.metres),
    climb:Math.round(st.ascent),remaining:Math.round(left(st)),ahead,
    // (a lock-screen alert for the rider's own phone: its words, nothing more)
    ...(alert?{alert:{id:String(alert.id),kind:alert.kind,title:String(alert.title),body:String(alert.body||"")}}:{})};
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
  let closed=false,timer,id,ack=0,lastShift=0,failed=false,heard=performance.now();
  const request=(action,params={})=>api("companion",{id,action,...params});
  const stop=()=>{if(id)request("close").catch(()=>{});};
  async function send(){
    if(closed||!current())return;
    let confirmTurn=false;
    try{
      const start=performance.now();
      const next=await request(id?"update":"open",{data:read(),ack});
      if(next.id)id=next.id;
      if(closed||!current()){stop();return;}
      if(next.closed){
        // The service clears a session left silent for a minute (a long
        // outage while the ride carried on): open a new one, once. A session
        // that ends while it is being kept up was taken over by another
        // screen, and stays ended.
        if(start-heard<60000){notify("Companion session ended");return;}
        id=null;ack=lastShift=0;heard=start;failed=true;
        timer=setTimeout(send,1150);
        return;
      }
      heard=start;
      // A shift can already be near its 2.2 s deadline when it leaves the
      // queue. Bound its total age with this request's round trip. Never
      // retry a refused shift if trainer ownership returns before expiry.
      const shift=next.command?.kind==="shift";
      const elapsed=performance.now()-start,age=next.shiftAgeMs??0;
      const eligible=!shift||next.seq>lastShift&&elapsed<=1000&&Number.isFinite(age)&&age>=0&&age+elapsed<2200;
      if(shift&&next.seq>lastShift)lastShift=next.seq;
      if(eligible&&next.command&&next.seq>ack&&receive(next.command)!==false){
        ack=next.seq;
        // Publish the chosen road before the next normal telemetry tick.
        confirmTurn=["turn","earth","shift"].includes(next.command.kind);
      }
      if(failed||next.id)notify("Companion ready");
      failed=false;
    }catch(error){
      // A revoked session needs a new sign-in. Never loop authenticated
      // telemetry writes with a token the service has rejected.
      if(error?.status===401){
        if(!closed&&current())notify("Sign in again for Companion");
        closed=true;id=null;
        return;
      }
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

const arrow=angle=>svg(`<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M12 21V12"/><path transform="rotate(${Math.round(angle*180/Math.PI)} 12 12)" d="M12 12V2m-5 5 5-5 5 5"/></svg>`);
function turnGuides(st,i){
  const order=turnOrder(i,st.dir,st.paths,st.volcano);
  const bearings=order.map(pick=>turnBearing(st,pick)),angles=turnAngles(bearings);
  return order.map((pick,k)=>({pick,bearing:bearings[k],angle:angles[k],hint:turnHint(angles[k])}));
}

// Each strip spans one road. All exits share a vertical scale so a gentle
// approach doesn't look like the high pass. Only use public world geometry.
export function junctionChoices(st,metric=true){
  if(st.edge===IMPORTED)return [];
  const {i,options}=fork(st),dir=st.dir;
  const guides=turnGuides(st,i);
  const height=Math.max(1,...guides.map(({pick})=>options[pick].peak-options[pick].points[0].y));
  return guides.map(guide=>{
    const r=options[guide.pick],base=r.points[0].y;
    const profile=Array.from({length:49},(_,k)=>{
      const s=r.length*((dir>0?k:48-k)/48);
      return clamp((at({edge:r.id,s,dir}).y-base)/height);
    });
    return {...guide,name:r.name,profile,grade:dir>0?r.up:r.down,metres:r.length,climb:r.gain,
      distance:(r.length/(metric?1000:1609.344)).toFixed(1)+(metric?" km":" mi"),
      gain:Math.round(r.gain*(metric?1:3.28084))+(metric?" m":" ft")};
  });
}

// A controller's left or right at a junction: the next road that way from
// the one chosen now, in the order the buttons are drawn (left to right).
export function stepChoice(choices,pick,dir){
  if(!choices?.length)return null;
  const at=choices.findIndex(c=>c.pick===pick);
  const from=at<0?(dir<0?choices.length:-1):at;
  return choices[Math.min(choices.length-1,Math.max(0,from+(dir<0?-1:1)))].pick;
}

// Build once on approach. Keep the same focus targets as positions arrive.
export function turnButtons(st,metric,choose,shortcuts=false){
  const choices=junctionChoices(st,metric);
  const forward=Math.min(...choices.map(c=>Math.abs(c.bearing)));
  const straight=choices.findIndex(c=>Math.abs(c.bearing)===forward);
  const readings=[];
  const buttons=choices.map(({pick,name,profile,grade,distance,gain,angle,hint},i)=>{
    const path="M"+profile.map((y,x)=>2*x+" "+(20-18*y).toFixed(1)).join("L");
    const strip=svg(`<svg class="ac-ridge" viewBox="0 0 96 24" preserveAspectRatio="none" aria-hidden="true">
      <path d="${path}V24H0Z" fill="currentColor" opacity=".22"/>
      <path d="${path}" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`);
    const max=grade?(100*grade).toFixed(1)+"% max":"Flat";
    const reading=h("span",{},max);
    const btn=key([h("span.ac-slope",{},arrow(angle),reading),h("strong",{},name),strip,
      h("span.ac-length",{},distance,grade>0&&h("span",{},"↑"+gain))],()=>choose(pick));
    btn.className="ac-road";
    btn.dataset.slope=grade>=.08?"steep":grade>=.03?"hill":"easy";
    const label=[hint,name,distance,grade?gain+" ascent":null,max].filter(Boolean).join(", ");
    btn.setAttribute("aria-label",label);
    readings.push({pick,reading,btn,max,label});
    if(shortcuts){
      const keys=[String(i+1)];
      if(i===0)keys.push("ArrowLeft");
      if(i===choices.length-1)keys.push("ArrowRight");
      if(i===straight)keys.push("ArrowUp");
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
  // Picks are stable across travel directions, visual indices are not.
  function returnTimes(guide){
    for(const row of readings){
      const minutes=guide?.options.find(o=>o.pick===row.pick)?.minutes;
      const spare=guide?.budget-minutes;
      const status=minutes?(spare<0?"over":spare<5?"tight":"fit"):undefined;
      if(row.minutes===minutes&&row.status===status)continue;
      row.minutes=minutes;row.status=status;
      row.reading.textContent=minutes?minutes+" min":row.max;
      if(status)row.btn.dataset.return=status;else delete row.btn.dataset.return;
      row.btn.setAttribute("aria-label",row.label+(minutes?", "+minutes+" min to return"+
        (status==="over"?", over time":status==="tight"?", tight for time":""):""));
    }
  }
  // The road that fits today's plan: a badge on it and the reason, said.
  let fitted;
  function planFit(fit){
    const pick=fit?.pick,reason=fit?.reason||"";
    if(fitted&&fitted.pick===pick&&fitted.reason===reason)return;
    fitted=fit?{pick,reason}:null;
    readings.forEach((row,i)=>{
      row.btn.querySelector(".ac-plan-fit")?.remove();
      const mine=choices[i].pick===pick;
      if(mine){row.btn.dataset.plan="fit";row.btn.append(h("span.ac-plan-fit",{title:reason},icon("today",13),"Plan"));}
      else delete row.btn.dataset.plan;
      const rest=(row.btn.getAttribute("aria-description")||"").split(". ").filter(t=>t&&!t.startsWith("Plan: ")).join(". ");
      const said=[rest,mine&&"Plan: "+reason].filter(Boolean).join(". ");
      if(said)row.btn.setAttribute("aria-description",said);else row.btn.removeAttribute("aria-description");
    });
  }
  // A controller's pick: that road lights up for a moment as it's taken.
  function flash(pick){
    const i=choices.findIndex(c=>c.pick===pick);
    if(i<0)return;
    for(const b of buttons)delete b.dataset.button;
    const b=buttons[i];
    b.dataset.button="picked";
    clearTimeout(b._flash);
    b._flash=setTimeout(()=>{delete b.dataset.button;},1600);
  }
  return {buttons,select,choices,returnTimes,planFit,flash,get fit(){return fitted;}};
}

function profile(canvas,points){
  const ctx=canvas.getContext("2d"),w=canvas.width,H=canvas.height;
  ctx.clearRect(0,0,w,H);
  const values=points.map(q=>q[2]);
  const min=Math.min(...values),max=Math.max(...values);
  const scale=(H-26)/Math.max(15,max-min);
  const x=i=>w*i/(points.length-1);
  const y=v=>H*.5-1-(v-(max+min)*.5)*scale;
  // Mark each 250 m boundary to match the gradient blocks on Climb.
  ctx.fillStyle="#bddae637";
  for(let k=1;k<4;k++)ctx.fillRect(w*k/4-1,6,2,H-6);
  ctx.beginPath();
  values.forEach((v,i)=>ctx.lineTo(x(i),y(v)));
  ctx.lineJoin="round";ctx.lineWidth=4;ctx.strokeStyle="#86ffda";ctx.stroke();
  ctx.lineTo(w,H);ctx.lineTo(0,H);ctx.closePath();
  const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,"#66f2ccaf");g.addColorStop(1,"#2e897322");
  ctx.fillStyle=g;ctx.fill();
  ctx.fillStyle="#caffee";
  for(let i=10;i<40;i+=10){
    ctx.beginPath();ctx.arc(x(i),y(values[i]),5,0,Math.PI*2);ctx.fill();
  }
}

// Personal routes are relative to the rider. Fit the whole preview even
// on tall screens and closed circuits that fall on one side of the bike.
function tracePreview(canvas,points){
  const ctx=canvas.getContext("2d"),w=canvas.width,H=canvas.height;
  const east=points.map(p=>p[0]),north=points.map(p=>p[1]);
  const l=Math.min(...east),r=Math.max(...east),b=Math.min(...north),t=Math.max(...north);
  const scale=Math.min((w-88)/Math.max(1,r-l),(H-84)/Math.max(1,t-b));
  const x=v=>w/2+(v-(l+r)/2)*scale,y=v=>H/2-(v-(b+t)/2)*scale;
  ctx.clearRect(0,0,w,H);
  ctx.beginPath();points.forEach(([a,b])=>ctx.lineTo(x(a),y(b)));
  ctx.lineCap=ctx.lineJoin="round";
  for(const [width,color] of [[26,"#041e36bd"],[16,"#1d867f"],[9,"#adffeb"]]){
    ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
  }
  ctx.beginPath();ctx.arc(x(0),y(0),18,0,Math.PI*2);
  ctx.fillStyle="#ff8052";ctx.fill();ctx.lineWidth=5;ctx.strokeStyle="#ffffff";ctx.stroke();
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
  // Older displays only sent two named exits. Keep their original
  // choice numbers and avoid guessing which branch is physically left.
  const angles=earth.angles&&turnAngles(earth.angles);
  const order=angles&&earth.angles[0]>earth.angles[1]?[1,0]:[0,1];
  const buttons=order.map(i=>{
    const opt=earth.options[i],name=exitName(earth,i),max=opt.grade?opt.grade.toFixed(1)+"% max":"Flat";
    const b=key([h("span.ac-slope",{},angles&&arrow(angles[i]),max),h("strong",{},name),
      h("span.ac-length",{},distance(opt.length),h("span",{},"↑"+gain(opt.gain)))],()=>choose(i));
    b.className="ac-road";
    b.dataset.slope=opt.grade>=8?"steep":opt.grade>=3?"hill":"easy";
    b.setAttribute("aria-label",[angles&&turnHint(angles[i]),name,distance(opt.length),gain(opt.gain)+" ascent",max].filter(Boolean).join(", "));
    return b;
  });
  return {buttons,select(pick){buttons.forEach((b,i)=>b.setAttribute("aria-pressed",String(order[i]===pick)));}};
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

// A reading can still be useful on screen after it is too late to buzz.
// Ignore delayed frames before changing any of the alert state.
const freshAlert=age=>Number.isFinite(age)&&age>=0&&age<2500;

// Keep haptics opt-in and bound to a particular approach. A repaint, new
// sample or updated choice at the same junction must not buzz again.
export function turnAlerts(){
  let junction,phase=0;
  return (session,st,age=0)=>{
    if(!freshAlert(age)||(!st.earth&&st.edge===IMPORTED))return;
    const key=[session,st.edge,st.dir,st.earth?.id].join("-");
    const d=st.earth?.distance??st.remaining;
    if(key!==junction||d>200){junction=key;phase=0;}
    const next=d<=40?2:d<=150?1:0;
    if(next<=phase)return;
    phase=next;
    return phase===1?70:[60,70,90];
  };
}

// Ignore delayed packets. A continuous warning only buzzes once, even if
// the display reconnects, and small oscillations cannot keep buzzing.
export function wheelAlerts(){
  let session,open=false,next=0;
  return (id,st,age,now)=>{
    if(!freshAlert(age))return;
    if(session!==id){session=id;open=false;next=0;}
    const gap=st.social===true&&st.wheelGap===true;
    if(open===gap)return;
    open=gap;
    if(!gap||now<next)return;
    next=now+15000;
    return [140,80,140];
  };
}

// Data choices are the only state saved on the phone. Keep owner, routes,
// messages, readings and the live session out of the preference.
const defaultTiles=["Power","Speed","Grade","Cadence / distance","Heart / ascent","Time"];
// The ride bar keeps power in the middle; these four sit either side of it.
const defaultBar=["Speed","Cadence / distance","Heart / ascent","Time"];
const tileTypes=[...defaultTiles,"Power 3s","Distance","Ascent","Cadence","Heart rate","Draft saving","Next turn","Gear","Wind","Surface","Temperature"];
function phonePreferences(){
  const key="astra:companion-display";
  let prefs;
  try{prefs=JSON.parse(localStorage.getItem(key));}catch{}
  const settings={buzz:prefs?.buzz===true,wheelBuzz:prefs?.wheelBuzz===true,large:prefs?.large===true,smart:prefs?.smart!==false,lock:prefs?.lock===true,
    slots:defaultTiles.map((v,i)=>tileTypes.includes(prefs?.slots?.[i])?prefs.slots[i]:v),
    bar:defaultBar.map((v,i)=>tileTypes.includes(prefs?.bar?.[i])&&!/^Power/.test(prefs.bar[i])?prefs.bar[i]:v)};
  return {settings,save(){try{localStorage.setItem(key,JSON.stringify(settings));}catch{}}};
}
const asGrade=n=>(n>0?"+":"")+n.toFixed(1)+"%";
function climbScreen(distance,gain,metric){
  const summary=h("b"),ramp=h("span"),summit=h("small"),pace=h("b");
  const comparison=h("div.ac-score.ac-pacing",{hidden:true},summit,pace);
  const grades=Array.from({length:4},(_,i)=>h("b"));
  const line=h("canvas",{width:680,height:156,"aria-label":"Elevation over the next kilometre"});
  const el=h("div.ac-climb",{},comparison,h("div.ac-score",{},h("small",{},icon("mountain",18),"Next "+distance(1000)),summary),line,
    h("div.ac-splits",{},grades.map((g,i)=>h("div",{},g,h("small",{},metric?
      (i+1)*250+" m":((i+1)*250/1609.344).toFixed(2)+" mi")))),ramp);
  function update(points,pacing){
    comparison.hidden=!pacing;
    if(pacing){
      summit.textContent=distance(pacing.remaining)+" to summit"+
        (pacing.ramp?" · Steepest "+distance(Math.min(pacing.remaining,250)):"");
      pace.textContent=climbLabel(pacing,distance,distance);
    }
    const info=roadPreview(points);
    summary.textContent="↑ "+gain(info.rise)+"   ↓ "+gain(info.loss);
    info.sections.forEach((s,i)=>{
      grades[i].textContent=asGrade(s);
      grades[i].dataset.grade=s>=7?"steep":s>=3?"rise":s<=-1?"down":"flat";
    });
    const where=info.start?"in "+distance(info.start):"now";
    ramp.textContent=info.steepest>=2?"Steepest "+distance(100)+" · "+asGrade(info.steepest)+" "+where:"No steep ramps in the next "+distance(1000);
    profile(line,points);
  }
  return {el,update};
}
function groupScreen(distance,unit,metre){
  const label=h("small"),total=h("b"),sector=h("div.ac-gate"),rows=h("div.ac-wheels");
  const el=h("div.ac-group",{},h("div.ac-score",{},h("div",{},icon("team",18),label),total),sector,rows);
  const modes={friends:"Friends",race:"Race",event:"Live race",relay:"Relay",team:"Team time trial",pace:"Pace group",
    partner:"Training partner",twin:"Digital twin",group:"Group ride",tt:"Time trial"};
  function update(pack){
    label.textContent=pack?(modes[pack.mode]||formatName(pack.mode)):"Solo ride";
    total.textContent=pack?.place?"P"+pack.place+" / "+(pack.count+1):pack?.count?pack.count+(pack.count===1?" other":" others"):"";
    const gate=pack?.gate;
    sector.textContent=[gate&&gate.kind+(gate.active?" ends in ":" in ")+distance(gate.metres),
       pack?.left!=null&&!venueOf(pack.mode)&&(pack.left?distance(pack.left)+" to finish":"Finished")].filter(Boolean).join(" · ");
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

// Estimate an intercept on the current road, at a common junction, or on
// one immediately reachable exit. Never extrapolate through a second fork
// or suggest cutting across switchbacks. A suggestion cannot set a turn.
export function clubMeeting(st,leaders){
  if(!leaders.length||st.edge===IMPORTED)return;
  const {i,choice}=fork(st),toFork=left(st),arrival=st.speed>=1?toFork/st.speed:Infinity;
  const canTake=pick=>pick===choice||st.turns&&arrival>5;
  let best;
  for(const rider of leaders){
    const same=rider.dir===st.dir,here=rider.edge===st.edge;
    const gap=same?roadGap(st,rider):null;
    let score=Infinity,kind="elsewhere",seconds,via;
    if(rider.joined){
      kind="joined";score=-1;
    }else if(gap!=null&&Math.abs(gap)<=100){
      kind="near";score=Math.abs(gap);
    }else if(same){
      const delta=st.speed-rider.speed;
      const pick=roadPick(rider.edge),next=rider.edge%8===i&&canTake(pick);
      const metres=here?gap:next?toFork+roads[rider.edge].length-left(rider):null;
      const meet=metres!=null&&Math.abs(delta)>.2?metres/delta:Infinity;
      if(st.speed>=1&&meet>0&&meet<=300&&meet<rider.eta&&(!here||meet<arrival)){
        kind=metres>0?"catch":"overtake";score=100+meet;seconds=meet;
        if(next)via=roads[rider.edge].name;
      }else if(rider.edge%8===st.edge%8&&canTake(rider.pick)&&arrival<=300&&rider.eta<=300&&
        Math.abs(arrival-rider.eta)*Math.max(st.speed,rider.speed,6)<=100){
        kind="junction";score=100+Math.max(arrival,rider.eta);seconds=rider.eta;via=rider.exit;
      }else if(gap!=null){
        kind="gap";score=500+Math.abs(gap);
      }
    }else if(here){
      kind="oncoming";score=100000+Math.abs(st.s-rider.s);
    }
    if(!best||score<best.score)best={rider,score,kind,seconds,via,gap};
  }
  return best;
}

function clubScreen(distance,unit,metre,locate){
  const menu=options([]),name=h("b"),pace=h("small"),hint=h("strong"),next=h("span");
  menu.setAttribute("aria-label","Virtual club to follow on the map");
  const focus=key([icon("pin",16),"Locate"],locate);
  const el=h("div.ac-group.ac-clubs",{},
    h("div.ac-picker",{},h("label",{},menu,icon("chev",18)),focus),h("div.ac-score",{},name,pace),hint,next);
  let selected,roster;
  function update(st,markers){
    const order=markers.map(r=>r.club).join(",");
    if(order!==roster){
      roster=order;
      const value=menu.value;
      menu.replaceChildren(h("option",{value:""},"Best match"),...markers.map(r=>h("option",{value:r.club})));
      if(markers.some(r=>r.club===value))menu.value=value;
    }
    markers.forEach((r,i)=>{
      const title=r.clubName+" "+(r.wave+1)+" · "+roads[r.edge].name;
      if(menu.options[i+1].text!==title)menu.options[i+1].text=title;
    });
    const match=clubMeeting(st,menu.value?markers.filter(r=>r.club===menu.value):markers);
    if(!match)return;
    const {rider:r,kind,seconds,via,gap}=match;
    selected=r;
    const eta=t=>"≈"+(t<60?Math.max(1,Math.round(t))+" s":Math.round(t/60)+" min");
    const where=gap===0?"Alongside":distance(Math.abs(gap))+(gap>0?" ahead":" behind");
    name.textContent=r.clubName;
    pace.textContent=r.clubSize+" virtual riders · "+(r.speed*3600/metre).toFixed(1)+" "+unit+"/h";
    hint.textContent=kind==="joined"?"Riding together · "+roads[r.edge].name:
      kind==="near"?where+" · Join via Riders → Clubs":
      kind==="catch"?"Catch in "+eta(seconds)+(via?" via "+via:" · "+where):
      kind==="overtake"?"They’ll reach you in "+eta(seconds):
      kind==="junction"?"Meet at the turn for "+via:
      kind==="gap"?where+" · Same direction":
      (st.dir===r.dir?"Same direction":"Opposite direction")+" · "+roads[r.edge].name;
    next.textContent="Their next turn · "+r.exit+" in "+eta(r.eta);
  }
  return {el,menu,update,get selected(){return selected;}};
}

const metricIcons={Power:"bolt","Power 3s":"bolt",Speed:"gauge",Grade:"trend",Time:"today",Distance:"pin",Ascent:"mountain",
  Cadence:"loop","Heart rate":"heart","Draft saving":"wave","Next turn":"explore",Gear:"ride",Wind:"wave",Surface:"mountain",Temperature:"contrast"};
// Smart suggestions: what a riding partner would point out, from this frame
// alone. Each has a stable id, so the phone shows it once per junction, climb
// or condition, and at most one action the rider can take with a tap.
const hardPhase=cue=>cue&&cue.kind==="work";
const easyPhase=cue=>cue&&["rest","cooldown","warmup"].includes(cue.kind);
export function smartSuggestions(st,{choices=[],distance=m=>Math.round(m)+" m",windSpeed=v=>Math.round(Math.abs(v)*3.6)+" km/h"}={}){
  const out=[],imported=st.edge===IMPORTED,remaining=st.earth?.distance??st.remaining;
  const at=[st.edge,st.dir].join("/");
  const near=Number.isFinite(remaining)&&remaining>=120&&remaining<=900;
  const current=choices.find(c=>c.pick===st.pick);
  const route=(c,why,title,icon,tone="route")=>({id:"route:"+at+":"+why,tone,icon,title,
    body:c.body,action:{label:"Take it",kind:"turn",pick:c.pick},junction:true});
  if(st.turns&&!imported&&!st.earth&&near&&choices.length>1&&current){
    const guide=st.homeGuide,time=pick=>guide?.options?.find(o=>o.pick===pick)?.minutes;
    const climbs=choices.filter(c=>c.grade>=.03).sort((a,b)=>parseFloat(b.gain)-parseFloat(a.gain));
    const flats=choices.slice().sort((a,b)=>(a.grade||0)-(b.grade||0));
    if(guide&&Number.isFinite(time(st.pick))&&time(st.pick)>guide.budget){
      // Over time on this road: the longest ride that still gets home in time,
      // or else the quickest way back.
      const fits=choices.filter(c=>time(c.pick)<=guide.budget).sort((a,b)=>time(b.pick)-time(a.pick));
      const best=fits[0]||choices.slice().sort((a,b)=>time(a.pick)-time(b.pick))[0];
      if(best&&best.pick!==st.pick){
        const spare=guide.budget-time(best.pick);
        out.push(route({...best,body:"Home in "+time(best.pick)+" min"+(spare>=0?", "+spare+" to spare":"")},
          "home","On time: "+best.name,"today","warn"));
      }
    }else if(hardPhase(st.cue)&&climbs[0]&&climbs[0].pick!==st.pick&&(current.grade||0)<.03){
      out.push(route({...climbs[0],body:"Made for this interval · ↑"+climbs[0].gain},"work","Hard effort? "+climbs[0].name,"mountain"));
    }else if(easyPhase(st.cue)&&(current.grade||0)>=.03&&flats[0].pick!==st.pick&&(flats[0].grade||0)<.03){
      out.push(route({...flats[0],body:"Flat, to keep the legs easy"},"easy","Recover on "+flats[0].name,"level"));
    }else if(!st.cue&&!guide&&climbs[0]&&climbs[0].pick!==st.pick&&parseFloat(climbs[0].gain)>=60){
      out.push(route({...climbs[0],body:"↑"+climbs[0].gain+" · "+(100*climbs[0].grade).toFixed(1)+"% max · "+climbs[0].distance},"climb","Try "+climbs[0].name,"mountain"));
    }
  }
  const ramp=st.pacing?.ramp;
  if(ramp&&ramp.distance<=400&&ramp.grade>=.06)out.push({id:"ramp:"+at+":"+Math.round(ramp.grade*1000),tone:"warn",icon:"trend",
    title:"Steep ramp in "+distance(ramp.distance),cell:"Cadence",body:(ramp.grade*100).toFixed(1)+"% · "+(st.shifting?"shift down early":"ease into it"),
    action:st.shifting&&st.gear>1?{label:"Shift easier",kind:"shift",pick:-1}:null});
  const pace=st.pacing;
  if(Number.isFinite(pace?.gap)&&pace.gap<0&&pace.remaining<=1500)out.push({id:"pb:"+at,tone:"good",icon:"sparkle",
    title:"On for a personal best",cell:"Power",body:-pace.gap+" s up, "+distance(pace.remaining)+" to the top",action:null});
  if(st.social&&st.wheelGap)out.push({id:"gap",tone:"alert",icon:"team",title:"Losing the wheel",body:"The group is pulling away.",
    action:{label:"Ask to wait",kind:"wait"},again:120});
  if(st.draftWatts>=40)out.push({id:"draft",tone:"good",icon:"wave",title:"Saving "+st.draftWatts+" W on the wheel",cell:"Power",
    body:"Stay tucked in behind them.",action:null,again:600});
  if(st.grip&&st.grip!=="Dry")out.push({id:"grip:"+st.grip,tone:"warn",icon:"info",title:st.grip+" roads",
    body:"Brake earlier and take the corners wide.",action:null,again:900});
  if(Number.isFinite(st.headwind)&&st.headwind>=5)out.push({id:"wind",tone:"info",icon:"wave",title:"Headwind "+windSpeed(st.headwind),cell:"Speed",
    body:st.social?"Tuck in behind a rider.":"Stay low on the drops.",action:null,again:900});
  return out;
}

// Lock-screen alerts: a climb about to start, a junction about to come.
// Heights are every `step` metres along the road chosen, from here. A climb
// is at least `min` metres averaging `grade`, running on while the last
// 200 m still rise at 2%, to its top. null with no climb in sight.
export function climbAhead(heights,step=50,{min=400,grade=.03}={}){
  const n=Math.max(1,Math.round(min/step)),w=Math.max(1,Math.round(200/step));
  if(!Array.isArray(heights)||heights.length<=n)return null;
  for(let i=0;i+n<heights.length;i++){
    if((heights[i+n]-heights[i])/(n*step)<grade)continue;
    let j=i+n;
    while(j+1<heights.length&&(heights[j+1]-heights[Math.max(i,j+1-w)])/(Math.min(w,j+1-i)*step)>=.02)j++;
    // (it starts where the road starts to rise, not on the flat before it)
    while(i<j&&(heights[i+1]-heights[i])/step<.02)i++;
    let top=i;
    for(let k=i;k<=j;k++)if(heights[k]>heights[top])top=k;
    const length=(top-i)*step,gain=heights[top]-heights[i];
    if(length<min)return null;
    return {start:i*step,length,gain,grade:gain/length,open:j+1>=heights.length};
  }
  return null;
}
// What's worth waking a phone for, now: a climb starting in about 500 m, a
// junction in about 250 m. Each has an id for the place it's about (so it's
// said once), and words only: no position, route or rider data.
export function rideAlerts(st,{climb=null,choices=[],fit=null,remaining=st.remaining,distance=m=>Math.round(m)+" m",gain=m=>Math.round(m)+" m"}={}){
  const out=[];
  const metres=Number(st.metres)||0;
  if(st.turns!==false&&choices.length>1&&Number.isFinite(remaining)&&remaining>=60&&remaining<=290){
    const chosen=fit&&choices.find(c=>c.pick===fit.pick)||choices.find(c=>c.pick===st.pick);
    const roads=choices.map(c=>[c.hint,c.name].filter(Boolean).join(" ")+(c.climb>=20?" ↑"+gain(c.climb):"")).join(" · ");
    const pick=chosen?(fit&&chosen.pick===fit.pick?"Suggested: "+chosen.name+" · "+fit.reason:"Selected: "+chosen.name):"";
    out.push({id:"junction:"+Math.round((metres+remaining)/50),kind:"junction",title:"Junction in "+distance(Math.round(remaining/10)*10),
      body:[roads,pick].filter(Boolean).join("\n")});
  }
  if(climb&&climb.start>=330&&climb.start<=680&&climb.length>=400&&climb.grade>=.03){
    out.push({id:"climb:"+Math.round((metres+climb.start)/100),kind:"climb",title:"Climb in "+distance(Math.round(climb.start/10)*10),
      body:(climb.open?"At least ":"")+distance(climb.length)+" at "+(climb.grade*100).toFixed(1)+"% average · ↑"+gain(climb.gain)});
  }
  return out;
}
// Never more than one alert every `gap` ms, nor `hourly` an hour, nor the
// same one twice. A junction goes before a climb: it won't wait.
export function alertGate({gap=45000,hourly=20}={}){
  const said=new Set();let last=-Infinity,times=[];
  return {
    take(list,now=Date.now()){
      times=times.filter(t=>now-t<3600e3);
      if(now-last<gap||times.length>=hourly)return null;
      const next=list.filter(a=>a&&!said.has(a.id)).sort((a,b)=>(a.kind==="junction"?0:1)-(b.kind==="junction"?0:1))[0];
      if(!next)return null;
      said.add(next.id);last=now;times.push(now);
      return {id:next.id,kind:next.kind,title:next.title,body:next.body};
    },
    seen:id=>said.has(id),
  };
}

// The lane of notifications, shown as the ride screens' Pulses (ride-hud.js): they
// arrive over the headline, count down and leave by themselves, two at most. Each is
// shown once (or again after its own pause); one with an action keeps it as its button.
// A route suggestion also leaves once its junction is behind: it waits here, not in
// the Pulses' own queue, so a passed junction's offer is never shown late.
const pulseTones={warn:"amber",good:"mint",info:"sky",route:"mint",alert:"rose"};
const pulseIcons={mountain:"climb",trend:"climb",today:"clock",level:"descend",sparkle:"clock",team:"draft",wave:"draft",
  info:"info",explore:"fork",ride:"gear"};
export function suggestionLane({act,buzz,glow}={}){
  const el=h("div.ac-pulse-host");
  const lane=pulses(el,{glow:(k,ink)=>glow?.(k,ink)});
  const shown=new Map(),live=new Map();let queue=[];
  function remove(id){
    queue=queue.filter(n=>n.id!==id);
    if(live.delete(id))lane.dismiss(id);
  }
  function next(){
    while(queue.length&&lane.count<2){
      const n=queue.shift();
      shown.set(n.id,Date.now());
      live.set(n.id,{junction:n.junction});
      lane.show({key:n.id,tone:pulseTones[n.tone]||n.tone||"sky",icon:n.pulse||pulseIcons[n.icon]||"info",title:n.title,text:n.body,
        cell:n.cell,ttl:n.ttl||(n.action?14000:8000),
        ...(n.action?{action:n.action.label,onAction:()=>{live.delete(n.id);act?.(n.action);}}:{})});
      buzz?.();
    }
  }
  // (a pulse that has left by itself no longer counts as live)
  const settle=()=>{if(!lane.count)live.clear();};
  function update(list,now=Date.now()){
    settle();
    const ids=new Set(list.map(n=>n.id));
    // A route offer is only good until its junction: drop it, shown or queued, once passed.
    queue=queue.filter(n=>!n.junction||ids.has(n.id));
    for(const [id,note] of live)if(note.junction&&!ids.has(id))remove(id);
    for(const n of list){
      if(queue.some(q=>q.id===n.id))continue;
      const last=shown.get(n.id);
      if(last!=null&&(n.again==null||now-last<n.again*1000))continue;
      // Routes jump the queue (their junction won't wait), then anything asking for a decision.
      if(n.junction)queue.unshift(n);
      else if(n.action){const at=queue.findIndex(q=>!q.junction&&!q.action);at<0?queue.push(n):queue.splice(at,0,n);}
      else queue.push(n);
    }
    queue=queue.slice(0,4);
    next();
  }
  // An alert of the ride's own (a turn coming up): shown now, replacing its last.
  function alert(n){
    settle();
    if(live.has(n.id)||lane.count<2){live.set(n.id,{});shown.set(n.id,Date.now());
      lane.show({key:n.id,tone:pulseTones[n.tone]||n.tone||"sky",icon:n.pulse||"info",title:n.title,text:n.body,ttl:n.ttl||6000,cell:n.cell});}
    else queue.unshift(n);
  }
  function clear(){queue=[];live.clear();lane.clear();shown.clear();}
  return {el,update,alert,clear,get count(){return lane.count;}};
}
// Power over the frames that reached the phone: a 3 s mean for the field, and
// the time, distance and mean power since the last lap press for its summary.
export function lapTally(){
  let at=null,energy=0,timed=0,recent=[],laps=0,start=null;
  return {
    add(st){
      const t=st?.seconds;
      if(!Number.isFinite(t))return;
      if(start==null)start={seconds:t,metres:st.metres||0,energy:0,timed:0};
      if(at!=null&&t>at&&Number.isFinite(st.pwr)){const dt=Math.min(t-at,5);energy+=st.pwr*dt;timed+=dt;}
      if(at==null||t>at){at=t;if(Number.isFinite(st.pwr))recent.push([t,st.pwr]);}
      recent=recent.filter(([s])=>s>at-3);
    },
    smooth(){return recent.length?recent.reduce((a,[,p])=>a+p,0)/recent.length:null;},
    lap(st,distance){
      if(start==null||!Number.isFinite(st?.seconds))return null;
      const secs=Math.max(0,st.seconds-start.seconds),metres=Math.max(0,(st.metres||0)-start.metres);
      const watts=timed>start.timed?Math.round((energy-start.energy)/(timed-start.timed)):null;
      start={seconds:st.seconds,metres:st.metres||0,energy,timed};laps++;
      return "Lap "+laps+" · "+elapsed(Math.round(secs))+" · "+distance(metres)+(watts!=null?" · "+watts+" W avg":"");
    },
  };
}
// The ride bar's profile: the last kilometre the phone has seen, then the one ahead.
// Frames carry heights relative to the rider, 25 m apart; each frame's height is
// read off the previous frame's road ahead, so the climb behind needs no extra data.
export function rideProfile(span=1000){
  let past=[],prev=null;
  const height=(ahead,d)=>{
    const i=d/25,a=Math.floor(i);
    if(!ahead||a+1>=ahead.length)return null;
    return ahead[a][2]+(ahead[a+1][2]-ahead[a][2])*(i-a);
  };
  return st=>{
    const ahead=st?.ahead||[],m=st?.metres;
    if(!Number.isFinite(m)||!ahead.length){past=[];prev=null;return {heights:[],done:0};}
    let y=0;
    const step=prev?m-prev.m:NaN,rel=prev&&step>=0?height(prev.ahead,step):null;
    if(rel==null){if(!prev||step!==0)past=[];}else y=prev.y+rel;
    if(!past.length||m>past[past.length-1][0])past.push([m,y]);
    past=past.filter(([x])=>x>=m-span);
    prev={m,y,ahead};
    const heights=[];
    const start=past[0][0];
    for(let x=start;x<m;x+=25){
      const k=past.findIndex(([q])=>q>=x),[x1,y1]=past[k],[x0,y0]=past[Math.max(0,k-1)];
      heights.push(x1===x0?y1:y0+(y1-y0)*(x-x0)/(x1-x0));
    }
    const behind=heights.length;
    for(const p of ahead)heights.push(y+p[2]);
    return {heights,done:heights.length>1?behind/(heights.length-1):0};
  };
}
// Mean gradient (%) over the next 200 m of road ahead.
export function gradeAhead(ahead){
  if(!ahead||ahead.length<9)return null;
  return (ahead[8][2]-ahead[0][2])/2;
}
function companionStandby(status,standalone){
  const signal=svg(`<svg width="74" height="68" viewBox="0 0 74 68" stroke="currentColor" fill="none"
    stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
      <rect x="5" y="16" width="48" height="35" rx="5"/><path d="M2 56h37M15 41l6-8 6 7 7-11 5 7"/>
      <rect x="44" y="26" width="24" height="39" rx="6" fill="#21445c"/><path d="M54 60h4"/>
      <path d="M48 7q10-8 20 0m-15 6q5-4 10 0m-5 5h.1" stroke="#98ffe4"/>
    </svg>`);
  return h("div.ac-wait",{},h("div.ac-handshake",{},signal),h("div.ac-setup",{},status,
    h("strong",{},"Ready for your ride"),
    h("div",{},icon("sliders",22),h("p",{},h("b",{},"Astra → Devices"),"Turn on Share directions and live readings.")),
    h("div",{},icon("ride",23),h("p",{},h("b",{},"Start a ride"),standalone?
      "Use the same Astra account on both devices. Pair sensors on the ride screen.":"Use the same InFlite account on both devices."))));
}
export function openCompanion(owner,current,metric=true,accountLink){
  const api=accountLink||astraAPI(owner),unit=metric?"km":"mi",metre=metric?1000:1609.344;
  const distance=m=>m>metre*.3?(m/metre).toFixed(1)+" "+unit:Math.round(m*(metric?1:1.09361))+(metric?" m":" yd");
  const gain=m=>Math.round(m*(metric?1:3.28084))+(metric?" m":" ft");
  let data,id,stopped=false,timer,expiry,last=0,signature="",pending=false,reading,waitingFor,wake,clearAt=0;
  let page="Ride",zoom=0,view={level:0,metric},drag,markers=[],clubsTab;
  // What the phone has seen of this ride: its power, smoothed over 3 s, and the
  // energy and time since the last lap, for the lap's summary. (The host sends
  // no lap figures; these come from the frames that reached this phone.)
  let tally=lapTally();
  const status=h("span.ac-connection",{role:"status"},"Connecting"),close=key([icon("x",24),"Close"],()=>dialog.close());
  close.className="ac-close";
  const title=h("b",{tabindex:-1,autofocus:true},icon("mountain",27),"Astra Companion"),tabs=h("div.ac-tabs",{hidden:true,role:"group","aria-label":"Companion screens"});
  const {settings,save}=phonePreferences(),alertPattern=turnAlerts(),gapPattern=wheelAlerts();
  for(const [name,symbol] of Object.entries({Ride:"ride",Climb:"mountain",Group:"team",Clubs:"explore",Customise:"sliders"})){
    const btn=key([icon(symbol,name==="Customise"?20:17),name!=="Customise"&&name],()=>select(name));
    btn.setAttribute("aria-label",name);
    if(name==="Clubs"){clubsTab=btn;btn.hidden=true;}
    tabs.append(btn);
  }
  function select(name){
    if(page==="Clubs"&&name!==page){zoom=0;view={level:0,metric};drag=null;}
    page=name;panel.dataset.page=page;
    for(const btn of tabs.children)btn.setAttribute("aria-pressed",String(btn.getAttribute("aria-label")===page));
    tiles.hidden=page!=="Ride"||!settings.large;
    bar.el.hidden=page!=="Ride"||settings.large;
    slopes.el.hidden=page!=="Climb";
    group.el.hidden=page!=="Group";
    peloton.el.hidden=page!=="Clubs";
    settingsPanel.hidden=page!=="Customise";
    dialog.scrollTop=0;
    paint();
  }
  const road=h("strong"),instruction=h("span.ac-instruction"),turns=h("div.ac-turns",{role:"group","aria-label":"Choose the next road"});
  const slope=h("span.ac-slope-now",{hidden:true});
  let choices,nextTurn;
  const map=h("canvas",{width:680,height:334,"aria-label":"Ride map"});
  const home=h("span.ac-return",{hidden:true});
  const mapToggle=key("Overview",()=>{zoom=(zoom+1)%3;view={level:zoom===2?4:0,metric};drag=null;paint();});
  const metrics=defaultTiles.map(()=>h("b",{},"—"));
  const tiles=h("div.ac-metrics",{},metrics.map(value=>h("div",{},h("small"),value)));
  const shortNames={"Power 3s":"3s power","Cadence / distance":"RPM / "+unit,"Heart / ascent":"HR / "+(metric?"m":"ft"),
    "Draft saving":"Draft","Next turn":"Turn",Temperature:"Temp"};
  // Large numbers keep the grid of six; otherwise four fields either side of power, in the bar.
  const fieldList=h("div.ac-fields");
  const slotList=()=>settings.large?settings.slots:settings.bar;
  function fields(){
    const list=slotList(),types=settings.large?tileTypes:tileTypes.filter(k=>!/^Power/.test(k));
    fieldList.replaceChildren(...list.map((name,i)=>{
      const pick=options(types.map(k=>[k,shortNames[k]||k]));
      for(const opt of pick.options)opt.setAttribute("aria-label",opt.value);
      pick.value=name;
      pick.onchange=()=>{list[i]=pick.value;save();};
      return h("label",{},"Field "+(i+1),pick);
    }));
    fieldList.dataset.mode=settings.large?"grid":"bar";
  }
  fields();
  // The ride bar: power in the middle, larger; the rider's four fields around it.
  // (rebuilt only when the fields change: a cadence field carries its 80–95 band)
  let bar=hudBar([]),barShape="";
  const barHost=h("div.ac-bar",{},bar.el);
  const barNames={"Heart rate":"Heart","Draft saving":"Draft",Temperature:"Temp"};
  const barKey=name=>"f"+barShape.split("|").indexOf(name);
  function barCells(labels){
    const shape=labels.join("|");
    if(shape===barShape)return;
    barShape=shape;
    const cell=(name,i)=>({k:"f"+i,label:barNames[name]||name,...(name==="Cadence"?{meter:"band",band:[30/70,45/70]}:{})});
    const list=labels.map(cell);
    const hidden=bar.el.hidden;
    bar=hudBar([...list.slice(0,2),{k:"pwr",label:"Power",unit:" W",main:true},...list.slice(2)]);
    bar.el.hidden=hidden;
    barHost.replaceChildren(bar.el);
  }
  const ridden=rideProfile();
  const vibrate=pattern=>{try{navigator.vibrate?.(pattern);}catch{}};
  const buzz=h("input",{type:"checkbox",checked:settings.buzz,onchange:()=>{
    settings.buzz=buzz.checked;save();vibrate(settings.buzz?70:0);
  }});
  const wheelBuzz=h("input",{type:"checkbox",checked:settings.wheelBuzz,onchange:()=>{
    settings.wheelBuzz=wheelBuzz.checked;save();vibrate(settings.wheelBuzz?[140,80,140]:0);
  }});
  const smart=h("input",{type:"checkbox",checked:settings.smart,onchange:()=>{
    settings.smart=smart.checked;save();if(!settings.smart)lane.clear();
  }});
  // (seen, not felt: the turn and gap buzzes keep their own patterns)
  const lane=suggestionLane({act:a=>command(a.kind,a.pick),glow:(name,ink)=>{
    if(name==="Power")bar.glow("pwr",ink);else if(barShape.split("|").includes(name))bar.glow(barKey(name),ink);
  }});
  // Lock-screen alerts: climbs and junctions while this phone's screen is
  // off, sent by push (Fitness's service worker shows them). Opt-in, here.
  const lockable=!accountLink&&canLockAlerts();
  const lockNote=h("small.ac-lock-note",{hidden:!lockable||!settings.lock},"Climbs and junctions come to the lock screen while this screen is off.");
  const lock=lockable&&h("input",{type:"checkbox",checked:settings.lock,onchange:async()=>{
    const on=lock.checked;
    lock.disabled=true;
    try{await lockAlerts(on);settings.lock=on;save();lockNote.textContent=on?"Climbs and junctions come to the lock screen while this screen is off.":"";}
    catch(e){lock.checked=settings.lock;lockNote.textContent=e.message||"Lock-screen alerts are unavailable here.";}
    finally{lock.disabled=false;lockNote.hidden=!lockNote.textContent;}
  }});
  const large=h("input",{type:"checkbox",checked:settings.large,onchange:()=>{
    settings.large=large.checked;save();dialog.classList.toggle("ac-large",settings.large);fields();select(page);
  }});
  const settingsPanel=h("div.ac-custom",{},h("div.ac-score",{},h("b",{},icon("gallery",18),"Ride display"),
    key([icon("loop",16),"Reset fields"],()=>{
      if(settings.large)settings.slots=defaultTiles.slice();else settings.bar=defaultBar.slice();
      fields();save();
    })),fieldList,
    h("label.ac-haptic",{},smart,"Smart suggestions"),
    lock&&h("label.ac-haptic",{},lock,"Lock-screen alerts · climbs & junctions"),lock&&lockNote,
    h("label.ac-haptic",{},large,"Large numbers"),
    typeof navigator.vibrate==="function"?[
      h("label.ac-haptic",{},buzz,"Vibrate before turns"),
      h("label.ac-haptic",{},wheelBuzz,"Vibrate when a gap opens")]:null);
  const feedback=h("p.ac-feedback",{role:"status"}),actions=h("div.ac-actions.ac-control",{},key([icon("today",20),"Lap"],()=>command("lap")),key("Pause ride",()=>command("pause")));
  const easier=key("− Easier",()=>command("shift",-1)),harder=key("Harder +",()=>command("shift",1));
  const gearLabel=h("b");
  const gears=h("div.ac-actions.ac-gears",{hidden:true,role:"group","aria-label":"Virtual gears"},easier,gearLabel,harder);
  const symbols={wave:"wave",wait:"fall",nice:"sparkle",regroup:"team",left:"back",right:"chev",hazard:"info",slow:"level"};
  const wave=h("div.ac-actions.ac-wave",{role:"group","aria-label":"Send to group"},Object.entries(reactions).map(([kind,label])=>key([icon(symbols[kind],18),label],()=>command(kind))));
  const workout=intervalPanel(),draft=draftReadout();
  const slopes=climbScreen(distance,gain,metric),group=groupScreen(distance,unit,metre);
  const peloton=clubScreen(distance,unit,metre,()=>{
    zoom=2;view={level:4,locate:true,metric};drag=null;paint();
  });
  peloton.menu.onchange=paint;
  const guidance=h("div.ac-guidance",{},road,instruction,slope);
  const panel=h("section",{hidden:true},
    h("div.ac-directions",{},guidance,h("div.ac-map",{},map,home,draft.el,mapToggle),turns),
    h("div.ac-data",{},workout.el,!accountLink&&gears,tiles,slopes.el,group.el,peloton.el,settingsPanel,
      barHost,!accountLink&&[wave,actions],feedback));
  const waiting=companionStandby(status,!!accountLink);
  const day=getComputedStyle(document.documentElement).colorScheme==="light";
  const dialog=h("dialog.ac-screen"+(settings.large?".ac-large":""),{"aria-label":"Astra Companion"},h("div.ac-sky",{},alpineBackdrop(day)),
    h("header",{},title,tabs,close),lane.el,waiting,panel);
  select(page);
  document.body.append(dialog);
  const seen=new Set();
  function offline(reason){
    clearTimeout(expiry);
    data=null;id=null;waitingFor=null;pending=false;signature="";panel.hidden=true;waiting.hidden=false;markers=[];lane.clear();
    title.hidden=false;tabs.hidden=true;drag=null;
    if(status.classList.contains("online"))waiting.lastChild.prepend(status);
    if(status.textContent!==reason)status.textContent=reason;
    status.classList.remove("online");
  }
  // The mini map follows the rider. A deliberate zoom lets a mounted
  // rider drag to explore other roads without changing the chosen turn.
  map.onpointerdown=e=>{
    if(!data||zoom!==2||data.edge===IMPORTED)return;
    const p=at(data);
    view.locate=false;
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
      panFrame=null;if(drag&&data&&map.clientWidth)drawMap(map,{...data,name:"free"},markers,"full",view);
    });
  };
  function paintMap(){
    if(!data||!map.clientWidth||!map.clientHeight)return;
    const imported=data.edge===IMPORTED;
    if(!zoom||imported){
      const width=map.clientWidth*2,height=map.clientHeight*2;
      if(map.width!==width||map.height!==height){map.width=width;map.height=height;}
    }
    map.parentElement.classList.toggle("ac-trace",imported);
    if(imported)return tracePreview(map,data.ahead);
    if(mapToggle.dataset.zoom!==String(zoom)){
      mapToggle.dataset.zoom=zoom;
      mapToggle.replaceChildren(icon(["explore","lookup","pin"][zoom],17),["Overview","Zoom in","Follow"][zoom]);
    }
    map.classList.toggle("ac-pan",zoom===2);
    if(view.locate&&peloton.selected){
      const p=at(peloton.selected);
      view.x=p.x;view.z=p.z;
    }
    drawMap(map,{...data,name:"free"},markers,zoom?"full":"mini",view);
  }
  const resize=new ResizeObserver(paintMap);
  resize.observe(map);
  function navigate(angle,remaining,name){
    const message=[h("b.ac-dist",{},distance(remaining)),h("span.ac-onto",{}," · "+name)];
    nextTurn={hint:angle==null?null:turnHint(angle),name,remaining};
    if(angle==null){instruction.replaceChildren(...message);return;}
    const sign=arrow(angle);
    sign.removeAttribute("aria-hidden");sign.setAttribute("role","img");sign.setAttribute("aria-label",turnHint(angle));
    instruction.replaceChildren(sign,...message);
  }
  function paint(){
    if(!data)return;
    const st={...data,name:"free"},imported=st.edge===IMPORTED;
    const junction=imported?null:fork(st);
    const venue=venueOf(st.pack?.mode);
    nextTurn=null;
    const remaining=st.earth?.distance??st.remaining;
    guidance.classList.toggle("ac-near",remaining<=150&&!venue);
    road.textContent=st.earth?st.earth.id>=20?"Astra":"Astra Earth":imported?(venue?.name||"Follow the route"):islandFeature(st)||roads[st.edge].name;
    gears.hidden=!st.shifting||!st.gear||page==="Customise"||page==="Clubs";
    if(!gears.hidden){
      gearLabel.textContent="Gear "+st.gear;
      easier.disabled=st.gear<=1||!!pending||!!waitingFor;
      harder.disabled=st.gear>=12||!!pending||!!waitingFor;
    }
    if(st.expedition){
      road.textContent=(st.expedition.skyline?"High passes":"Grand Crossing")+" · "+st.expedition.stage+"/16";
      instruction.textContent=st.expedition.left?distance(st.expedition.left)+" left in stage":"Stage complete";
    }else if(st.earth){
      const angle=st.earth.angles&&turnAngles(st.earth.angles)[st.earth.pick];
      navigate(angle,remaining,exitName(st.earth,st.earth.pick));
    }
    else if(venue){
      const lap=Math.min(venue.laps,1+Math.floor(st.metres/venue.lap));
      const toGo=st.pack.left??Math.max(0,venue.lap*venue.laps-st.metres);
      instruction.textContent=toGo?"Lap "+lap+"/"+venue.laps+" · "+distance(toGo)+" to go":"Finished";
    }else if(imported)instruction.textContent=distance(remaining)+(st.circuit?" to next lap":" to turnaround");
    else navigate(turnGuides(st,junction.i).find(c=>c.pick===st.pick)?.angle,remaining,junction.options[st.pick].name);
    mapToggle.hidden=imported;
    const show=st.earth?remaining<=250:data.turns&&!imported;
    const layout=show?[st.edge,st.dir,st.earth?.id,st.earth?.angles,st.paths,st.volcano].join("/"):"off";
    if(signature!==layout){
      signature=layout;
      choices=!show?null:st.earth?earthButtons(st.earth,distance,gain,n=>command("earth",n)):turnButtons(st,metric,n=>command("turn",n));
      turns.replaceChildren(...(choices?.buttons||[]));
    }
    turns.hidden=!show;
    choices?.select(st.earth?.pick??st.pick);
    const guide=!imported&&show&&st.homeGuide;
    choices?.returnTimes?.(guide||null);
    home.hidden=!guide;
    if(guide){
      const spare=guide.budget-guide.minutes;
      const text=guide.minutes+" min to return · "+(spare<0?-spare+" min over":spare===0?"No spare time":spare+" min spare");
      if(home.textContent!==text)home.textContent=text;
      home.classList.toggle("ac-tight",spare<5);
    }
    workout.update(st.cue,null,Date.now()-last);
    draft.update(st.draftWatts);
    if(Number.isFinite(st.cad))seen.add("Cadence");
    if(Number.isFinite(st.hr))seen.add("Heart rate");
    const travelled=(st.metres/metre).toFixed(2)+" "+unit;
    const ascent=gain(st.climb);
    const readings={Power:num(st.pwr)+(st.sim?" W · sim":" W"),"Power 3s":num(tally.smooth())+" W",Speed:(st.speed*3600/metre).toFixed(1)+" "+unit+"/h",
      Grade:(st.grade>0?"+":"")+st.grade+"%",Time:elapsed(st.seconds),Distance:travelled,Ascent:ascent,
      Cadence:num(st.cad)+" rpm","Heart rate":num(st.hr)+" bpm","Draft saving":"≈"+(st.draftWatts||0)+" W",
      "Next turn":distance(remaining),Gear:st.gear?String(st.gear):"—",Surface:st.grip||"—",
      Wind:Number.isFinite(st.headwind)?Math.round(Math.abs(st.headwind)*3600/metre)+" "+unit+"/h"+(st.headwind===0?"":st.headwind<0?" tail":" head"):"—",
      Temperature:Number.isFinite(st.temperature)?(metric?st.temperature+" °C":Math.round(st.temperature*1.8+32)+" °F"):"—"};
    const resolve=list=>list.map(k=>k==="Cadence / distance"?(seen.has("Cadence")||list.includes("Distance")?"Cadence":"Distance"):
      k==="Heart / ascent"?(seen.has("Heart rate")||list.includes("Ascent")?"Heart rate":"Ascent"):k);
    const shown=name=>name==="Next turn"&&st.circuit?"Next lap":name;
    if(settings.large){
      resolve(settings.slots).forEach((name,i)=>{
        const field=metrics[i].previousElementSibling;
        const label=shown(name);
        if(field.dataset.unit!==label){
          field.dataset.unit=label;
          field.replaceChildren(icon(metricIcons[name],16),label);
        }
        if(metrics[i].textContent!==readings[name]){
          const [value,...parts]=readings[name].split(" ");
          metrics[i].replaceChildren(value,...(parts.length?[h("span",{}," "+parts.join(" "))]:[]));
        }
      });
    }else{
      const names=resolve(settings.bar);
      barCells(names.map(shown));
      const has=name=>names.includes(name);
      // (a unit keeps its space in the text, so it reads "29.9 km/h", not "29.9km/h")
      const subs={Speed:st.seconds>0?"avg "+(st.metres/st.seconds*3600/metre).toFixed(1):"",
        Time:has("Distance")?"":travelled,Distance:has("Ascent")?"":"↑ "+ascent,
        Cadence:"",Grade:"","Next turn":nextTurn?.hint||""};
      names.forEach((name,i)=>{
        // (the clock without leading zeros, to fit beside the others)
        const [value,...parts]=name==="Time"?[elapsed(st.seconds).replace(/^00:0?/,"")]:readings[name].split(" ");
        bar.set("f"+i,value,{unit:parts.length?" "+parts.join(" "):"",sub:subs[name]??"",
          at:name==="Cadence"&&Number.isFinite(st.cad)?(st.cad-50)/70:null});
      });
      const smooth=tally.smooth();
      bar.set("pwr",num(st.pwr),{unit:st.sim?" W · sim":" W",sub:Number.isFinite(smooth)?"3 s avg · "+Math.round(smooth)+" W":""});
      const {heights,done}=ridden(data);
      bar.profile(heights,done);
    }
    // The gradient now, and how it changes over the next 200 m (not when it is one of the bar's fields).
    const grade=Number(st.grade)||0,rise=gradeAhead(data.ahead);
    slope.hidden=page!=="Ride"||settings.large||settings.bar.includes("Grade")||st.expedition!=null;
    if(!slope.hidden){
      const trend=rise==null||Math.abs(rise-grade)<1.5?"":rise>grade?" · rising":" · easing";
      const text=(Math.abs(grade)<.5?"Flat":(grade>0?"▲ ":"▼ ")+Math.abs(grade).toFixed(1)+"%")+trend;
      if(slope.textContent!==text)slope.textContent=text;
      slope.dataset.slope=grade>=6?"steep":grade>=2?"rise":grade<=-2?"down":"flat";
    }
    if(page==="Climb")slopes.update(data.ahead,data.pacing);
    if(page==="Group")group.update(st.pack);
    if(page==="Clubs")peloton.update(st,markers);
    wave.hidden=!st.social||page!=="Group";
    paintMap();
    if(settings.smart){
      const near=show&&!st.earth&&remaining<=900;
      const list=smartSuggestions(st,{choices:near?junctionChoices(st,metric):[],distance,
        windSpeed:v=>Math.round(Math.abs(v)*3600/metre)+" "+unit+"/h"});
      // A linked account may steer but not send the ride's other commands.
      lane.update(accountLink?list.map(n=>n.action&&!["turn","earth"].includes(n.action.kind)?{...n,action:null}:n):list);
    }
  }
  async function command(kind,pick){
    if(accountLink&&kind!=="turn"&&kind!=="earth")return;
    if(!data||stopped||!current()||Date.now()-last>5000)return;
    if(pending&&kind!=="pause")return;
    if(kind==="shift"&&(!data.shifting||waitingFor||Date.now()-last>=2200))return;
    const fields=kind==="shift"?{gear:data.gear,delta:pick}:{pick};
    const session=id,token=Symbol(),{edge,dir}=data,junction=data.earth?.id;
    pending=token;waitingFor=null;clearAt=0;feedback.textContent="Sending…";
    try{
      if(kind==="shift")easier.disabled=harder.disabled=true;
      const {seq}=await api("companion",{id,action:"command",kind,edge,dir,...fields,junction});
      if(!stopped&&current()&&id===session&&token===pending){
        waitingFor={seq,kind,edge,dir,pick,junction};feedback.textContent="Sent to Astra";
      }
    }catch(e){
      // The service's own reason where it gave one (a standalone account
      // keeps it in the reply's body), else that Astra can't be reached.
      if(!stopped&&current()&&id===session&&token===pending)
        feedback.textContent=e.body?.error||(e.status?e.message:"Couldn’t reach Astra. Check your connection and try again.");
    }
    finally{if(pending===token)pending=false;}
  }
  async function read(){
    clearTimeout(timer);
    if(!current()||!dialog.isConnected||!dialog.open)return end();
    if(document.hidden||reading)return;
    const token=reading=Symbol();
    try{
      const started=performance.now();
      const r=await api("companion",{action:"read",paths:4,volcano:true});
      if(reading!==token||stopped||!current()||document.hidden)return;
      const age=r.age+performance.now()-started;
      if(!r.data||!Number.isFinite(age)||age>=5000)offline("Waiting");
      else{
        if(id!==r.id){
          seen.clear();lane.clear();feedback.textContent="";waitingFor=null;pending=false;
          signature="";zoom=0;view={level:0,metric};drag=null;peloton.menu.value="";
        }
        const steer=waitingFor?.kind==="turn"||waitingFor?.kind==="earth";
        if(id!==r.id)tally=lapTally();
        tally.add(r.data);
        if(waitingFor&&r.ack===waitingFor.seq){
          const lap=waitingFor.kind==="lap"&&tally.lap(r.data,distance);
          feedback.textContent=steer?turnFeedback(waitingFor,r.data):lap||"Received by Astra";
          clearAt=Date.now()+(lap?9000:4500);waitingFor=null;
        }else if(waitingFor&&(r.expired>=waitingFor.seq||r.ack>waitingFor.seq)){
          feedback.textContent=steer?"Turn expired. Check your route.":"Command expired. Try again.";
          waitingFor=null;
        }
        // A newer phone may be steering a Mac with the original three exits
        // at Harbour. Its map and turn buttons must agree with that host.
        data={...r.data,paths:r.data.paths||3,volcano:r.data.volcano===true};
        id=r.id;last=Date.now()-age;
        markers=clubMarkers(data);clubsTab.hidden=!markers.length;
        if(page==="Clubs"&&clubsTab.hidden)select("Ride");
        clearTimeout(expiry);expiry=setTimeout(()=>offline("Reconnecting"),5000-age);
        if(!status.classList.contains("online")){
          guidance.append(status);status.classList.add("online");
        }
        const gap=data.social&&data.wheelGap&&freshAlert(age);
        const label=gap?"Gap opening":"Live";
        if(status.textContent!==label)status.textContent=label;
        status.classList.toggle("ac-gap",!!gap);
        waiting.hidden=title.hidden=true;tabs.hidden=panel.hidden=false;paint();
        const pattern=alertPattern(id,data,age),alert=gapPattern(id,data,age,performance.now());
        if(pattern&&settings.buzz)vibrate(pattern);
        else if(alert&&settings.wheelBuzz)vibrate(alert);
        // The same moments, seen: a turn coming up (and again on it), or a gap
        // opening when the smart suggestion that offers help with it is off.
        if(pattern&&nextTurn){
          const now=Array.isArray(pattern);
          lane.alert({id:"turn:"+[data.edge,data.dir,data.earth?.id].join("/"),tone:now?"amber":"sky",pulse:"fork",
            title:(nextTurn.hint==="Straight"?"Straight on":nextTurn.hint||"Next junction")+" in "+distance(nextTurn.remaining),body:"Onto "+nextTurn.name});
        }
        if(alert&&!settings.smart)lane.alert({id:"gap-alert",tone:"alert",pulse:"draft",title:"Gap opening",body:"The group is pulling away."});
      }
    }catch(error){
      if(!stopped&&reading===token){
        if(accountLink&&error.status===401){
          offline("Sign in again");
          reading=null;
        }else offline("Reconnecting");
      }
    }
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
    // (the ride's alerts come by push only while this screen is off)
    if(lockable&&settings.lock)api("companion",{action:"away",away:document.hidden}).catch(()=>{});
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
    resize.disconnect();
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
  if(lockable&&settings.lock)api("companion",{action:"away",away:false}).catch(()=>{});
  return end;
}

// This phone can be sent the ride's alerts: Fitness's service worker is in
// charge of it, and the browser can take a push (on an iPhone, only once
// Fitness is on the Home Screen).
export function canLockAlerts(){
  return typeof navigator!=="undefined"&&!!navigator.serviceWorker?.controller&&"PushManager" in globalThis&&"Notification" in globalThis;
}
async function lockAlerts(on){
  const reg=await navigator.serviceWorker.ready;
  let sub=await reg.pushManager.getSubscription();
  const send=(method,body)=>fetch("/api/fitness/ride-push",{method,credentials:"same-origin",headers:{"Content-Type":"application/json"},
    body:JSON.stringify(body),signal:AbortSignal.timeout(8500)}).then(async res=>{
      if(!res.ok)throw Error((await res.json().catch(()=>({}))).error||"Lock-screen alerts are unavailable right now.");
    });
  // (off: only the ride's alerts stop; the subscription is shared with the morning notification)
  if(!on){if(sub)await send("DELETE",{endpoint:sub.endpoint});return;}
  if(Notification.permission!=="granted"&&await Notification.requestPermission()!=="granted")
    throw Error("Notifications weren’t allowed. Turn them on for Fitness in this phone’s settings.");
  if(!sub){
    const {key}=await (await fetch("/api/fitness/push-key",{credentials:"same-origin"})).json();
    const raw=atob(key.replace(/-/g,"+").replace(/_/g,"/")+"===".slice((key.length+3)%4));
    sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(raw,c=>c.charCodeAt(0))});
  }
  await send("POST",{sub:sub.toJSON()});
}

// Send a route to the ride screen from this rider’s phone.
export function openPhone(owner,current,metric=true,accountLink){
  if(current())return openCompanion(owner,current,metric,accountLink);
}

function handoffStyles(){
  // The desktop engine bundles these rules with alpine.css.
  if(location.protocol==="file:"||document.querySelector("link[data-astra-handoff]"))return;
  const link=h("link",{rel:"stylesheet",href:new URL("./astra-handoff.css",import.meta.url).href,
    "data-astra-handoff":"",onerror:()=>link.remove()});
  document.head.append(link);
}

// Home can prepare a route. Only an idle ride setup can accept one, and only
// after the rider has seen the exact course and direction being consumed.
export function openHandoff(owner,current,accountLink,metric=true,{selected,apply}={}){
  if(!current())return;
  handoffStyles();
  const roads=new Map(continentRoutes.map(r=>[r.id,r]));
  const courses=new Map([["free","Free ride"],...courseList(),...continentRoutes.map(r=>[r.id,r.name])]);
  const directions=course=>course.startsWith("summit")||roads.has(course)?["Forward","Reverse"]:["Anticlockwise","Clockwise"];
  const valid=route=>courses.has(route?.course)&&[1,-1].includes(route.dir);
  const button=(title,onclick,cls="")=>h("button"+cls,{type:"button",onclick},title);
  const api=accountLink||astraAPI(owner);
  const controller=new AbortController();
  let pending,expires,timer,busy=false;
  const close=()=>dialog.close();
  const dismiss=button(icon("x",20),close,".ah-close");
  dismiss.setAttribute("aria-label","Close");
  const status=h("p",{role:"status"}),incoming=h("section.ah-incoming",{hidden:true});
  const retry=button([icon("loop",16),"Check again"],()=>request("read"),".ah-retry");
  const region=h("select",{},h("option",{value:""},"Astra world"),continentRegions.map(r=>h("option",{value:r.id,text:r.name})));
  const course=h("select");
  function routes(){
    course.replaceChildren(...[...courses].filter(([key])=>(roads.get(key)?.region||"")===region.value)
      .map(([value,text])=>h("option",{value,text})));
  }
  const direction=h("select",{},h("option",{value:"1"}),h("option",{value:"-1"}));
  const details=h("small");
  const draft=()=>({course:course.value,dir:Number(direction.value)});
  const send=button("",()=>request("send"),".ah-main");
  const card=h("section.ah-outgoing",{},
    h("label",{},"Region",region),h("label",{},"Route",course),h("label",{},"Direction",direction),details,send);
  const change=button("Choose a different route",()=>{
    change.hidden=true;card.hidden=false;region.focus();
  },".ah-change");
  change.hidden=true;
  const dialog=h("dialog.ah-dialog",{"aria-label":"Route handoff"},
    h("header",{},icon("device",22),h("h2",{},"Route handoff"),dismiss),
    h("p",{},"Send a route and direction to another device on this account. The handoff expires after 10 minutes."),
    incoming,change,card,h("footer",{},status,retry));
  const active=()=>dialog.open&&current()&&!controller.signal.aborted;
  function preview(){
    const {course:key,dir}=draft();
    const options=directions(key);
    options.forEach((name,i)=>direction.options[i].text=name);
    const length=key==="free"?"Choose at junctions":((roads.get(key)?.length||distanceOf(key))/(metric?1000:1609.344)).toFixed(1)+(metric?" km":" mi");
    details.textContent=length+" · Standard start";
    send.textContent=pending?"Replace handoff":"Send route";
    send.disabled=busy||pending===undefined||pending?.course===key&&pending?.dir===dir;
  }
  function refresh(){
    clearTimeout(timer);
    incoming.hidden=!pending;
    change.hidden=!pending;
    card.hidden=!!pending;
    if(pending){
      const {course,dir}=pending;
      const left=h("span");
      const update=()=>{
        if(!active())return;
        const seconds=Math.ceil((expires-Date.now())/1000);
        if(seconds<=0){
          if(!busy){pending=undefined;status.textContent="Handoff expired. Check again.";refresh();}
          return;
        }
        left.textContent="Expires in "+Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
        timer=setTimeout(update,1000);
      };
      const buttons=h("div",{},apply&&button("Use route",()=>request("accept"),".ah-main"),
        button("Cancel handoff",()=>request("cancel")));
      incoming.replaceChildren(h("small",{},"Pending route",left),
        h("strong",{},courses.get(course)),h("p",{},directions(course)[dir===1?0:1]+" · Standard start"),
        h("p",{},apply?"Use this route for a solo ride. Your ride starts only when you choose Start ride.":
          "On your ride screen, open Set up ride → Ride → Route handoff and choose Use route."),buttons);
      update();
    }
    preview();
  }
  async function request(action){
    if(!active()||busy)return;
    const before=pending;
    const body={action};
    if(action==="send")Object.assign(body,draft());
    if(action!=="read"&&before)body.id=before.id;
    busy=true;
    status.textContent=action==="read"?"Checking…":"Updating…";
    for(const node of dialog.querySelectorAll("button,select"))if(node!==dismiss)node.disabled=true;
    const start=performance.now();
    try{
      const result=await api("handoff",body,controller.signal);
      if(!active())return;
      if(action==="accept"){
        if(!valid(result)||before.course!==result.course||before.dir!==result.dir)throw Error();
        close();apply(result);
        return;
      }
      const item=result.pending;
      if(item!==null&&(!valid(item)||typeof item.id!=="string"||!/^[a-f0-9]{32}$/.test(item.id)||
         !Number.isInteger(item.remaining)||item.remaining<=0||item.remaining>600000))throw Error();
      pending=item;
      if(item)expires=Date.now()+item.remaining-(performance.now()-start);
      status.textContent=action==="send"?"Route sent.":action==="cancel"?"Handoff cancelled.":item?"":"No pending route.";
    }catch(error){
      if(!active())return;
      pending=undefined;
      status.textContent=error.status===409?"Handoff changed or expired. Check again.":
        error.status===401?"Sign in again on this device.":"Couldn’t confirm the handoff. Check again.";
    }finally{
      if(active()){
        busy=false;
        for(const node of dialog.querySelectorAll("button,select"))node.disabled=false;
        refresh();
        if(action!=="read")retry.focus({preventScroll:true});
      }
    }
  }
  region.value=roads.get(selected?.course)?.region||"";
  routes();
  if(valid(selected)){course.value=selected.course;direction.value=String(selected.dir);}
  region.onchange=()=>{routes();preview();};
  course.onchange=direction.onchange=preview;
  dialog.addEventListener("close",()=>{
    controller.abort();clearTimeout(timer);
    // Leave once the exit transition has played (astra-handoff.css); at once with reduced motion.
    if(matchMedia("(prefers-reduced-motion: reduce)").matches)return dialog.remove();
    dialog.inert=true;setTimeout(()=>dialog.remove(),320);
  },{once:true});
  document.body.append(dialog);
  dialog.showModal();
  preview();
  request("read");
  return close;
}
