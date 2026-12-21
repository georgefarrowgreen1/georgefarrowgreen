import { saveAstraRidden } from "./routes-geometry.js";
// Indoor ride surface shared by Fitness and InFlite. Only loaded on request.
import {stages,sector,jerseys,raceResult,standings as tourTable,category,crossesSummit,
  summits,summitCourse,climbPacing,climbLabel,beginAttempt,trackAttempt,scoreRide,finishField,emptyBook,courseKey,field,raceStep,livingRoads,roadDensities,regroup,ghostAt,ghostOrigin,unlocks} from "./astra-expeditions.js";
import {guideRide,timePlan} from "./astra-return.js";
import {planner,timeSummary,timeResult,homeClock,planTarget,suggestRoutes,junctionFit} from "./astra-planner.js";
import {clubTurns,virtualFormat,virtualFinish,virtualPosition} from "./astra-racing.js";
import {encounterBook} from "./astra-regulars.js";
import {director,rideMoments,highlights,replayTravel,instantReplay,clipWriter,raceGroups} from "./astra-tv.js";
import {rideStream,wheelControl,rollingRegroup,rideScreen,shareScreen,openCompanion,intervalPanel,workoutLine,draftReadout,reactions,turnButtons,junctionChoices,stepChoice,climbAhead,rideAlerts,alertGate,
  openHandoff,astraAPI,eventBrowser,standings,timesBoard,spatialVoice} from "./astra-club.js";
import {routeChoices,matchRoutes,islandFeature,alpineBackdrop,studioNav,speedTrace,deck,duration,titleOf,distanceOf,junctionHeading,slidingPill,flipRows} from "./astra-deck.js";
import {readPacingCourse} from "./roof/route-files.js";
import {journeyDesk,recordJourney,markJourney,journeyCue,checkpoint,publicJourney,restoreCourse,recoveryCourse} from "./astra-journeys.js";
import {earthPicker,earthTurnPanel} from "./astra-earth.js";
import {worldWind,rainBand,applyEarthChoice,showHandSignal,roadViewGap} from "./alpine-course.js";
import {setupSnapshot,setupRequest,cloudGarage,cloudRoad,fittingRoom,locker} from "./astra-garage.js";
import {continentCourse,continentRoutes} from "./astra-continent.js";
import {favoriteLimit,publicRoute,visibleStyle} from "./astra-identity.js";
import {twinForms,twinSetup,spawnTwin,stepTwin,tyreSetup,twinGap} from "./astra-twin.js";
import {raceCourse,raceSetup,raceProgress,tactics,raceHUD,finishReview,raceCalls,rideAnalysis,analysisPanel,relayStart} from "./astra-racing.js";
import {drawMap,cafes,cafeAt,riddenPath,cover,terrain,snowRise} from "./alpine-land.js";
import {rideStep,trainerFeel} from "./astra-ride-core.js";
import {personalBests,elevationReplay,downloadRideCard,summitCard,finishHeading,finishLayout} from "./astra-review.js";
import {createTiming} from "./astra-timing.js";
import {h,icon,svg} from "./ui.js";
import {hudBar,pulses,idleControls,zoneAt,zoneName,spring} from "./ride-hud.js";
import {elevation,instruments,rideDisplay,rideTools,rideSoundControls} from "./alpine-desktop.js";
import {portal,VOLCANO,volcano,bendPreview,publicRoads,dashboardProfile,packetRiders,forecast,riderTimeline,riderMotion,projectCourse,installCourse,IMPORTED,outfit,bikes,bikeParts,region,roadSurface,roads,at,travel,spawn,plan,circuits,advance,riderPhysics,clamp,left,fork,roadGap,riderPose,paceGroup,roadHeight} from "./alpine-course.js";
import {createScene,adaptiveDisplay,displayBudget,framePacer,kitColour,skinColour,rendererNames,rendererSetting} from "./alpine-scene.js";
import {summitBend} from "./alpine-scenery.js";
import {dayCycle,lighting,weatherLayer} from "./alpine-light.js";

// A surface pack contains RGBA pixels only. No scripts, account data or tracks.
let ultraTexture;
const btn=(title,action,cls="")=>h("button"+cls,{type:"button",onclick:action},title);
const label=(name,node)=>h("label.rr-field",{},h("span",{text:name}),node);
// A reading for the ride screen: fixed decimals, "—" when there is none, and never "-0".
export const display=(n,d=0)=>Number.isFinite(n)?n.toFixed(d).replace(/^-(?=[0.]+$)/,""):"—";
// Live text is written only when it changed, and into the text node already
// there: replacing a node (or setting an attribute to the value it has) is a
// change to the tree, and every :has() rule above it restyles the ride screen.
const put=(el,text)=>{
  text=text==null?"":String(text);
  const node=el.firstChild;
  if(node&&node===el.lastChild&&node.nodeType===3){if(node.data!==text)node.data=text;}
  else if(el.textContent!==text)el.textContent=text;
};
const hide=(el,hidden)=>{if(el.hidden!==hidden)el.hidden=hidden;};
const press=(el,on)=>{on=String(on);if(el.getAttribute("aria-pressed")!==on)el.setAttribute("aria-pressed",on);};
const disable=(el,off)=>{if(el.disabled!==off)el.disabled=off;};
// Cadence meter spans 50–120 rpm; automatic gears aim for 80–95.
const CAD_MIN=50,CAD_MAX=120,CAD_RPM=[80,95];
const CAD_LOW=(CAD_RPM[0]-CAD_MIN)/(CAD_MAX-CAD_MIN),CAD_HIGH=(CAD_RPM[1]-CAD_MIN)/(CAD_MAX-CAD_MIN);
// Heart rate as a share of threshold, placed on the same five-zone bar.
function heartAt(ratio){
  const edges=[[.6,0],[.81,.2],[.89,.4],[.94,.62],[1,.82],[1.1,1]];
  if(!(ratio>edges[0][0]))return 0;
  for(let i=1;i<edges.length;i++)if(ratio<=edges[i][0]){
    const [a,x]=edges[i-1],[b,y]=edges[i];return x+(y-x)*(ratio-a)/(b-a);
  }
  return 1;
}
// Tone and icon for a plain ride message shown as a Pulse.
function pulseTone(msg){
  const m=String(msg);
  if(/lost|dropp|unavailable|stale|reconnect|failed|can.t|offline/i.test(m))return {tone:"rose",icon:"link"};
  if(/back|restored|connected|complete|done|best|record|saved/i.test(m))return {tone:"mint",icon:"check"};
  if(/summit|climb|↑|KOM|ascent/i.test(m))return {tone:"amber",icon:"climb"};
  if(/descen|downhill/i.test(m))return {tone:"sky",icon:"descend"};
  if(/caf[eé]/i.test(m))return {tone:"amber",icon:"cafe"};
  if(/draft|wheel|gap|group|rider|friend|regroup|pack/i.test(m))return {tone:"sky",icon:"draft"};
  if(/lap|split|finish|sector/i.test(m))return {tone:"mint",icon:"flag"};
  if(/turn|fork|exit|junction/i.test(m))return {tone:"sky",icon:"fork"};
  return {tone:"sky",icon:"info"};
}
function select(options,key,change) {
  const sel=h("select",{},options.map(([value,text])=>h("option",{value,text})));
  sel.value=key;
  sel.onchange=()=>{
    // A keyboard selection can rebuild both columns. Keep tab order anchored
    // to the same field instead of dropping focus to the document.
    const dialog=sel.closest("dialog");
    const field=dialog&&sel===document.activeElement&&sel.closest(".rr-field")?.firstChild.textContent;
    change(sel.value);
    if(field&&!sel.isConnected){
      const same=[...dialog.querySelectorAll(".al-options .rr-field")].find(label=>label.firstChild.textContent===field);
      same?.querySelector("select")?.focus({preventScroll:true});
    }
  };
  return sel;
}
function profileIcon(row){
  if(row.grade){
    const grade=display(100*row.grade,1)+"%";
    return h("span.as-route-grade",{title:"Average gradient"},icon("mountain",22),grade);
  }
  if(!row.profile){
    const map=icon("explore",26);
    map.classList.add("as-route-free");
    return map;
  }
  const heights=row.profile.map(([,y])=>y),low=Math.min(...heights);
  // Retain a meaningful vertical scale for nearly level coastal circuits.
  const span=Math.max(100,Math.max(...heights)-low);
  const path=row.profile.map(([x,y])=>(100*x).toFixed(1)+" "+(27-24*(y-low)/span).toFixed(1)).join("L");
  return svg(`<svg class="as-route-profile" aria-hidden="true" viewBox="0 0 100 30" preserveAspectRatio="none">
    <path class="as-route-fill" d="M${path}V30H0Z"/><path class="as-route-line" d="M${path}"/></svg>`);
}
function browseRoutes(trigger,rows,far,high,rider,current,done,target=null){
  const host=trigger.closest("dialog");
  const close=btn(icon("x"),()=>dismiss(),".as-route-close");
  close.setAttribute("aria-label","Close route picker");
  const search=h("input",{type:"search","aria-label":"Search routes",placeholder:"Route or region",autocomplete:"off"});
  const filters=h("div.as-route-filters",{role:"group","aria-label":"Filter routes"});
  slidingPill(filters);
  const count=h("div.as-route-count",{role:"status"});
  const results=h("div.as-route-results");
  const dialog=h("dialog.as-route-browser",{"aria-labelledby":"astra-route-title"},
    h("header.as-route-top",{},h("h2",{id:"astra-route-title"},"Choose a route"),close),
    h("label.as-route-search",{},icon("lookup"),search),filters,h("div.as-route-actions",{},count),results);
  const timePlanner=planner(dialog,rows,rider,current,far,high,dismiss);
  count.after(timePlanner.button);
  let filter="all",matches=[],shown=0;
  function dismiss(row){
    if(!dialog.open)return;
    dialog.close();dialog.remove();
    done(row);
    // Selection may have rebuilt the entire setup.
    host?.querySelector(".as-route-change")?.focus({preventScroll:true});
    if(row)host?.querySelector(".al-course .al-atlas")?.scrollIntoView({block:"nearest"});
  }
  function choice(row){
    const {id,dir,selected,place,length,gain,terrain,favorite}=row;
    const loop=circuits[id]&&id!=="imported";
    const direction=loop?(dir===1?"Anticlockwise":"Clockwise"):(dir===1?"Forward":"Reverse");
    const region=place&&!row.name.startsWith(place)&&place!=="Summits"&&place!=="Regions"?place:"";
    const info=[region,favorite&&direction].filter(Boolean).join(" · ");
    const stats=id==="free"?"Choose at each junction":far(length)+" · "+high(gain)+" ascent";
    const copy=h("span.as-route-copy",{},
      h("strong",{},row.name),h("span.as-route-stats",{},stats),
      info&&h("small.as-route-region",{},favorite&&icon("bookmark",14),info));
    const button=btn([copy,profileIcon(row),h("span.as-route-mark",{},icon(selected?"check":"chev",18))],()=>dismiss(row),".as-route-choice");
    const gradient=row.grade&&display(row.grade*100,1)+"% average gradient";
    const detail=[row.name,stats,info,terrain!=="free"&&terrain,gradient,favorite&&"Favourite"];
    button.setAttribute("aria-label",detail.filter(Boolean).join(", "));
    button.dataset.route=id;
    button.dataset.terrain=terrain;
    if(selected)button.setAttribute("aria-current","true");
    return button;
  }
  // Build short batches. Searching always covers the entire catalogue.
  const more=btn("Show more routes",()=>append(true),".as-route-more");
  function append(focus=false){
    more.remove();
    const batch=matches.slice(shown,shown+30).map(choice);
    results.append(...batch);shown+=batch.length;
    if(shown<matches.length)results.append(more);
    if(focus)batch[0]?.focus();
  }
  // Today's planned ride from Fitness: the loops that take about as long at its average power.
  let fits=[];
  try{fits=target&&rider?suggestRoutes(rows,createTiming(rider),target):[];}catch{fits=[];}
  function planned(){
    if(!fits.length||search.value||filter!=="all")return null;
    return h("section.as-plan-fit",{"aria-label":"Routes for today's plan"},
      h("header",{},icon("today",18),h("span",{},h("b",{},"For today's plan"),
        h("small",{},target.name+" · "+target.minutes+" min at "+target.watts+" W"))),
      fits.map(row=>{
        const button=choice(row);
        button.classList.add("as-plan-route");
        button.querySelector(".as-route-stats").textContent="About "+row.estimate+" min · "+far(row.length)+" · "+high(row.gain)+" ascent";
        if(row.reason)button.querySelector(".as-route-copy").append(h("small.as-plan-why",{},icon("check",13),row.reason));
        button.setAttribute("aria-label",row.name+", about "+row.estimate+" minutes at "+target.watts+" watts, "+far(row.length)+(row.reason?", "+row.reason:""));
        return button;
      }));
  }
  function update(){
    for(const button of filters.children)
      button.setAttribute("aria-pressed",String(button.dataset.filter===filter));
    matches=matchRoutes(rows,search.value,filter);
    count.textContent=matches.length+(matches.length===1?" route":" routes");
    results.replaceChildren();shown=0;results.scrollTop=0;
    const fitting=planned();
    if(fitting)results.append(fitting);
    if(matches.length)return append();
    const empty=filter==="favorites"&&!rows.some(r=>r.favorite);
    const message=empty?"Use the bookmark beside a route to save it here.":"No matching routes. Try a different name or terrain.";
    results.append(h("div.as-route-empty",{},h("p",{},message),btn("Reset filters",()=>{
      search.value="";filter="all";update();search.focus();
    })));
  }
  for(const [key,text] of [["all","All"],["flat","Flat"],["rolling","Rolling"],["climb","Climbs"],["favorites","Favourites"]]){
    const button=btn(text,()=>{filter=key;update();});
    button.dataset.filter=key;
    filters.append(button);
  }
  results.onscroll=()=>{
    if(shown<matches.length&&results.scrollHeight-results.scrollTop-results.clientHeight<150&&document.activeElement!==more)append();
  };
  search.oninput=update;
  const backOrDismiss=()=>{if(!timePlanner.back())dismiss();};
  dialog.onkeydown=e=>{
    e.stopPropagation();
    if(e.key==="Escape"&&!e.isComposing){e.preventDefault();backOrDismiss();}
    if(e.target===search&&!e.isComposing&&e.key==="Enter"&&matches.length===1){
      e.preventDefault();dismiss(matches[0]);
    }
  };
  dialog.oncancel=e=>{e.preventDefault();backOrDismiss();};
  dialog.onclick=e=>{
    if(e.target!==dialog)return;
    const rect=dialog.getBoundingClientRect();
    if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)dismiss();
  };
  update();
  document.body.append(dialog);
  dialog.showModal();
  return ()=>dismiss();
}

// The same drawer works by touch, keyboard and gamepad. Keep each picker
// stable across overtakes, including a change of the closest wheel in a club.
function roadPanel(st,traffic,history,notice,range,pace,locate,nearby,release){
  let clubs=false,roster,selected,remember=["",""];
  const menu=h("select",{onchange:()=>{remember[+clubs]=menu.value;update();}});
  const info=h("small"),description=h("small"),familiar=h("small.ar-familiar");
  const tab=(label,show)=>btn(label,()=>{clubs=show;update();});
  const riders=tab("Cyclists",false),groups=tab("Clubs",true);
  const tabs=h("div.ar-views",{role:"group","aria-label":"Virtual riders"},riders,groups);
  slidingPill(tabs);
  const marker=(cls,text)=>h("span",{},h("i."+cls,{"aria-hidden":"true"}),text);
  const key=h("div.ar-key",{},marker("ar-ahead","Same way"),marker("ar-facing","Oncoming"),marker("ar-pair","Together"));
  const action=btn("Ride together",()=>{
    if(traffic.partner){
      traffic.leave();
      notice(traffic.shared?"Left the virtual ride":"Riding solo");
    }else if(selected&&traffic.join(menu.value)){
      notice(clubs?"Riding with "+selected.clubName+" · Choose your turns":
        "Riding with "+selected.label+(traffic.shared?"":" · Your power sets the pace"));
    }else notice("Out of range · Ride within "+range(100)+" to join");
    update();
  });
  const pin=btn([icon("pin",15),"Show on map"],()=>{if(selected)locate(selected);},".ar-pin");
  const el=h("div.ar-riders",{},h("b",{},traffic.shared?"Shared virtual riders":"Virtual riders"),
    tabs,menu,action,info,description,familiar,pin,key);
  const turns=clubTurns(st,traffic,notice,nearby,release);
  pin.before(turns.text,turns.el);
  const id=r=>r.club||r.id;
  const title=r=>r.club?r.clubName+" "+(r.wave+1)+" · "+roads[r.edge].name:r.label+" · "+r.kind;
  // (called twice a second while the drawer is open: it writes only what changed,
  // as every attribute or text node replaced restyles the whole ride screen)
  function update(){
    const partner=traffic.partner;
    if(traffic.rotation||!turns.el.hidden)turns.update();
    if(partner)clubs=!!partner.club;
    hide(tabs,!!partner||!traffic.leaders.length);
    press(riders,!clubs);
    press(groups,clubs);
    const local=clubs?traffic.groups():[];
    const choices=partner?[partner]:!clubs?traffic.candidates():[
      ...local.filter(r=>Math.abs(roadGap(st,r)??Infinity)<=100),
      ...local.filter(r=>Math.abs(roadGap(st,r)??Infinity)>100),
      ...traffic.leaders.filter(r=>!local.some(q=>q.club===r.club))];
    const signature=clubs+":"+choices.map(id).sort().join(",");
    if(roster!==signature){
      roster=signature;
      menu.setAttribute("aria-label",clubs?"Cycling club":"Nearby cyclist");
      menu.replaceChildren(...(choices.length?choices.map(r=>h("option",{value:id(r),name:id(r)},title(r))):
        [h("option",{value:""},"No rider nearby")]));
      if(choices.some(r=>id(r)===remember[+clubs]))menu.value=remember[+clubs];
    }
    if(clubs)for(const r of choices){
      const item=menu.namedItem(r.club);
      if(item&&item.text!==title(r))item.text=title(r);
    }
    const r=selected=partner||choices.find(q=>id(q)===menu.value);
    const gap=!r?null:partner?traffic.approach(r):roadViewGap(st,r);
    const eligible=r&&Math.abs(roadGap(st,r)??Infinity)<=100;
    disable(menu,!!partner||!r);
    disable(action,!partner&&!eligible);
    put(action,clubs?partner?"Leave group":"Join group":partner?"Leave rider":"Ride together");
    press(action,!!partner);
    hide(pin,!clubs||!r);
    if(!r){
      hide(familiar,true);
      put(info,"Ride within "+range(100)+" of someone going your way.");
      put(description,"Make a U-turn to follow an oncoming rider.");
      return;
    }
    const pos=gap==null?roads[r.edge].name:Math.abs(gap)<1?"Alongside":range(Math.abs(gap))+(gap>0?" ahead":" behind");
    const direction=r.dir===st.dir?"":"Oncoming · ";
    put(info,direction+pos+" · "+pace(r.speed)+(clubs?" · "+r.clubSize+" riders":" · "+(r.cruise/r.body.kg).toFixed(1)+" W/kg typical"));
    const prev=history.read(r);
    const visits=prev.count?"Seen on "+prev.count+(prev.count===1?" ride":" rides")+
      (prev.together?" · Rode together ×"+prev.together:"")+" · "+new Date(prev.last).toLocaleDateString():"";
    if(clubs){
      const eta=Math.max(1,Math.round(r.eta));
      const turn=r.exit&&Number.isFinite(eta)?" · "+r.exit+" in about "+(eta<60?eta+"s":duration(eta)):"";
      const via=partner&&traffic.exit();
      const forkName=via!=null&&fork(st).options[via].name;
      put(description,partner&&st.edge!==r.edge&&forkName?"Take "+forkName+" to stay together":r.kind+turn);
      put(familiar,partner?"With "+r.label+(visits?" · "+visits:" · Choose the same exit to stay together."):
        eligible?"Ride at their pace to stay in the group.":"Get within "+range(100)+" going the same way to join.");
    }else{
      put(description,r.personality+" · "+r.session+" ride · "+(traffic.shared?"Match their pace to stay together.":
        partner?"Take turns leading. Leave at any time or make a U-turn.":"They’ll adjust their pace. You control your effort."));
      put(familiar,visits||"Usually rides "+roads[r.home].name);
    }
    hide(familiar,false);
  }
  update();
  return {el,update};
}

function styles(){
  if(document.querySelector('link[data-alpine]'))return;
  const link=document.createElement("link");
  link.href=new URL("./alpine.css",import.meta.url).href;
  link.rel="stylesheet";link.dataset.alpine="";
  link.onerror=()=>link.remove();
  document.head.append(link);
}

// All presence data stays in memory. The server resolves identity from the session.
export function liveGroup(owner,active,position,change,{course,watch=false,room,meet,sampledAt,connect}={}) {
  let session="",closed=false,timer,backoff=2000,lastGrant=-Infinity,epoch,uplink=0;
  const stream=position?rideStream(owner,()=>!closed&&active(),connect):null;
  let riders=[],timeline,message="Connecting…";
  let failed=false,httpRtt=null,serverAt=-Infinity,signal;
  // Presence lasts 12 s. A socket acknowledgement cannot renew it.
  const fresh=now=>now-lastGrant<12000;
  function health(now=performance.now()){
    if(!closed&&active()){
      if(!failed&&httpRtt===null)return {transport:"connecting",rtt:null};
      if(fresh(now)){
        const rtt=stream?.rtt(now);
        if(rtt!=null)return {transport:"live",rtt};
        if(!failed)return {transport:"fallback",rtt:httpRtt};
      }
    }
    return {transport:"offline",rtt:null};
  }
  async function send(op,data,abort) {
    const timeout=AbortSignal.timeout(op==="move"?3200:6000);
    const res=await fetch("/api/fitness/ride-world",{method:"POST",credentials:"same-origin",
      headers:{"Content-Type":"application/json","X-Inflite-Route-Owner":owner},
      signal:abort?AbortSignal.any([timeout,abort]):timeout,keepalive:op==="leave",body:JSON.stringify({op,paths:4,volcano:true,...(room?{room,...(position?{progress:position().progress,sensor:position().raceSensor}: {})}:{}),...data})});
    if(op==="leave")return;
    let result;
    try{result=await res.json();}catch{}
    // A signed-out response can also be an empty or non-JSON error page.
    if(!res.ok)throw Object.assign(Error(result?.error||"Live ride unavailable."),{status:res.status});
    return result;
  }
  const leave=async (id,flush=true)=>{
    if(!id)return;
    // Flush the last metres before presence is removed, even if the rider
    // pauses immediately after crossing the line between two live updates.
    if(flush&&room&&position){
      const st=position();
      await send("move",{session:id,edge:st.edge,s:st.s,dir:st.dir,speed:st.speed,pick:fork(st).choice,course}).catch(()=>{});
    }
    send("leave",{session:id,course,relay:stream?2:undefined}).catch(()=>{});
  };
  function close(notify=true){
    if(closed)return;
    closed=true;stream?.close();clearTimeout(timer);
    if(notify)leave(session);
    session="";riders=[];timeline=null;
  }
  async function sync(){
    if(closed || !active())return close();
    if(document.hidden && !position){
      timer=setTimeout(sync,2000);return;
    }
    const st=position?.(),now=performance.now(),joining=st&&!session;
    // A roadside signal is useful for one approach. Consume on send, even
    // if the acknowledgement is lost, and never persist it in the ride.
    const gesture=signal&&now<signal.expires?signal.kind:st?.gesture;
    signal=null;
    // Send the age of the *physics tick*, never a device timestamp or
    // speculative race position. Bound link compensation on a slow uplink.
    const tick=st&&sampledAt?.();
    const sampleMs=Number.isFinite(tick)?Math.round(clamp(now-tick,0,600)+uplink):undefined;
    try{
      const packet=await send(st?session?"move":"join":watch?"watch":"list",st?
        {edge:st.edge,s:st.s,dir:st.dir,speed:st.speed,pick:fork(st).choice,session,course,sampleMs,relay:stream?.request,
          kit:st.outfit,style:st.style,lane:st.lane,standing:st.stand>=.5,gesture,meet:meet?.(),
          broadcast:st.broadcast||undefined,scene:st.broadcast?st.scene:undefined}:{course});
      if(closed || !active()){
        // close() already released an established session. Only a pending
        // first join can return a previously unknown session to release.
        if(joining)leave(packet?.session,false);
        return close();
      }
      if(!Array.isArray(packet?.riders)||!Number.isFinite(packet.now)||packet.now<=serverAt||
         st&&(typeof packet.session!=="string"||!packet.session))throw Error("Missing ride response.");
      if(session&&packet.session!==session)
        throw Object.assign(Error("Live ride changed. Reconnect from the pause screen."),{status:409,changed:true});
      const clock=performance.now(),elapsed=clock-now;
      const rows=packet.riders.filter(r=>roads[r.edge] && r.s<=roads[r.edge].length);
      const next=packetRiders(rows,riders,packet.now,clock,elapsed);
      if(gesture&&st.gesture===gesture)delete st.gesture;
      if(joining)session=packet.session;
      lastGrant=now;serverAt=packet.now;httpRtt=Math.round(elapsed);failed=false;
      // Anchor shared weather to the world clock, independent of device time.
      epoch=packet.now-(now+clock)/2;
      uplink=clamp(elapsed/2,0,150);
      // The relay lease is shorter than HTTP presence. Count from request
      // start so a delayed response never buys extra authorisation time.
      stream?.roster(next,packet.relay,epoch,uplink,now+3400);
      timeline=riderTimeline(next,riders,stream?.poses);
      riders=next;
      message=riders.length?"":room?"No other event riders nearby":"No friends riding yet";
      // Space active requests by start time, with no overlap or backlog.
      // At most 2,250 per hour under the 2,700/hour presence budget.
      backoff=st?Math.max(1000,1600-elapsed):watch?2000:5500;
    }catch(e){
      if(closed)return;
      const clock=performance.now();
      // The service forgets a rider after 12 s of silence (a suspended tab,
      // a sleeping screen, a long outage) while the ride itself carries on.
      // Once our own grant has lapsed that long, an expired session is ours
      // to renew: join again, once, from where the rider is now. A session
      // refused while its grant is still fresh was replaced or released
      // elsewhere, and a refused join is final. Both end presence.
      const lapsed=e.status===409&&!e.changed&&!joining&&!!session&&!fresh(clock);
      if([401,403,409].includes(e.status)&&!lapsed) {
        message=e.message;close(false);change();return;
      }
      if(lapsed)session="";
      failed=true;
      // Short interruptions get another normal heartbeat with the original
      // session, event and current position. Never replay queued positions
      // or send a position from before the gap.
      if(!fresh(clock)&&timeline){
        riders=[];timeline=null;stream?.roster([]);
      }
      backoff=lapsed?1000:session&&fresh(clock)&&e.status!==429?Math.max(250,1600-(clock-now)):
        Math.min(Math.max(1600,backoff*1.6),8500);
      message="Reconnecting…";
    }
    if(closed)return;
    change();
    timer=setTimeout(sync,backoff);
  }
  sync();
  return {close,health,async freshFriend(id,abort){
    // Use the same mutually visible, course-scoped list. Do not create a
    // ride or change presence as a side effect of this lookup.
    if(closed||!active()||watch||room)return null;
    const sent=performance.now();
    const packet=await send("list",{course},abort);
    if(closed||!active()||abort?.aborted||!Number.isFinite(packet?.now)||!Array.isArray(packet.riders))return null;
    const row=packet.riders.find(r=>r.id===id);
    const now=performance.now(),elapsed=now-sent;
    if(!row||!Number.isFinite(row.updated)||packet.now-row.updated<0||packet.now-row.updated+elapsed/2>3500||
       !roads[row.edge]||!Number.isFinite(row.s)||row.s<0||row.s>roads[row.edge].length||
       ![1,-1].includes(row.dir)||!Number.isInteger(row.pick)||row.pick<0||row.pick>3||
       !Number.isFinite(row.speed)||row.speed<0||row.speed>35)return null;
    return forecast(packetRiders([row],[],packet.now,now,elapsed)[0],now);
  },preview(now=performance.now()){
    // Setup shows measured speed and last-known positions, not the
    // coasting forecast used by an already-riding client's renderer.
    return !position&&!watch&&!room&&fresh(now)?riders.filter(r=>now-r.received<12000):[];
  },signal(kind){
    if(!closed&&position&&Object.hasOwn(reactions,kind))signal={kind,expires:performance.now()+2500};
  },tick(watts,coasting){
    stream?.tick(position(),sampledAt?.()??performance.now(),watts,coasting);
  },utc:()=>epoch==null?Date.now():epoch+performance.now(),get session(){return session;},get publishing(){return !!session&&fresh(performance.now());},get message(){return message;},all(now=performance.now()){
    return fresh(now)&&timeline?timeline(now):[];
  }};
}

export function initialView({list,position},w,h){
  if(position)return {level:3,x:position.x,z:position.z};
  let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;
  for(const road of list)for(const p of road.points){
    l=Math.min(l,p.x);t=Math.min(t,p.z);
    r=Math.max(r,p.x);b=Math.max(b,p.z);
  }
  // Fit the geometry once in CSS pixels. Leave room for both end pins
  // even on a tall pass, a very short import or an ultrawide display.
  const fit=Math.min(Math.max(1,w-56)/Math.max(10,r-l),Math.max(1,h-54)/Math.max(10,b-t));
  return {level:0,x:(l+r)/2,z:(t+b)/2,fit};
}

// The setup map and the ride map use the same pan and zoom behaviour.
function mapControls(state,others=()=>[],framing=null,metric=true) {
  const zoom=h("canvas.al-overview",{width:900,height:720,hidden:true});
  const cart={level:0},bound=state.edge===IMPORTED?501000:24500;
  const atlas=!!framing?.list;
  const ruler=atlas?h("span.al-distance-scale",{"aria-hidden":"true"}):null;
  let drag,pinch,pending=0,skipTap=false,home,islandView,islandFocused=false;
  const fingers=new Map();
  const centre=()=>{
    const p=at(state);
    return {x:cart.x??(cart.level?p.x:cart.originX||0),z:cart.z??(cart.level?p.z:cart.originZ||0)};
  };
  const mapView=()=>{
    if(zoom.hidden||!zoom.isConnected||!zoom.clientWidth||!zoom.clientHeight)return;
    const width=zoom.clientWidth,height=zoom.clientHeight;
    if(atlas){
      if(home?.width!==width||home.height!==height){
        home={...initialView(framing,width,height),width,height};
        cart.fit=home.fit;cart.metric=metric;cart.route=framing;
        if(!cart.level){cart.x=home.x;cart.z=home.z;}
      }
    }else if(framing){
      Object.assign(cart,initialView(framing,width,height));
      framing=null;
    }
    const riders=others();
    drawMap(zoom,state,riders,"full",cart);
    if(riders.some(r=>r.friendPin))zoom.setAttribute("aria-description","Numbered markers show live friends from the ride list. Grey markers have not updated recently.");
    if(islandView){
      const label=islandFocused?"Full route":"View island";
      if(islandView.textContent!==label)islandView.textContent=label;
    }
    // Keep keyboard focus on the setup map's control at its zoom limit.
    // zoomBy already ignores requests beyond either end.
    for(const [button,atLimit] of [[plus,cart.level===5],[minus,!cart.level]]){
      if(atlas)button.setAttribute("aria-disabled",String(atLimit));
      else button.disabled=atLimit;
    }
    reset.textContent=cart.level && cart.x==null?(atlas?"Fit route":"World"):"Locate";
    if(atlas){
      const unit=metric?1000:1609.344;
      const span=cart.units*68/unit;
      const step=10**Math.floor(Math.log10(span));
      const size=step*(span>=5*step?5:span>=2*step?2:1);
      ruler.style.width=(size*unit/cart.units)+"px";
      ruler.textContent=metric&&size<1?Math.round(size*1000)+" m":Number(size.toPrecision(2))+(metric?" km":" mi");
    }
  };
  const zoomBy=(n,pointer)=>{
    const level=clamp(cart.level+n,0,5);
    if(level===cart.level)return;
    if(pointer && level && cart.units){
      // Keep the terrain under the cursor fixed when zooming with a mouse.
      const rect=zoom.getBoundingClientRect(),centre=at(state);
      const shift=cart.units*(1-2**(cart.level-level));
      cart.x=clamp((cart.x??(cart.level?centre.x:cart.originX||0))+(pointer.clientX-rect.left-rect.width/2)*shift,-bound,bound);
      cart.z=clamp((cart.z??(cart.level?centre.z:cart.originZ||0))+(pointer.clientY-rect.top-rect.height/2)*shift,-bound,bound);
    }
    cart.level=level;
    if(!cart.level){cart.x=home?.x;cart.z=home?.z;islandFocused=false;}
    mapView();
  };
  const minus=btn("−",()=>zoomBy(-1)),plus=btn("+",()=>zoomBy(1));
  minus.setAttribute("aria-label","Zoom out");plus.setAttribute("aria-label","Zoom in");
  const reset=btn("Locate",()=>{
    islandFocused=false;
    cart.level=cart.level && cart.x==null?0:4;
    cart.x=cart.level?null:home?.x;
    cart.z=cart.level?null:home?.z;
    mapView();
  });
  const tools=h("div.al-map-tools",{hidden:true},ruler,minus,reset,plus);
  zoom.setAttribute("aria-label",atlas?circuits[state.name].name+" route in orange. Start marked in green. Pinch to zoom. Select the route or move the elevation slider for distance, height and gradient.":"Route terrain and roads. Drag to explore or pinch to zoom.");
  let wheelAt=-Infinity;
  zoom.addEventListener("wheel",e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||!e.deltaY)return;
    const direction=Math.sign(-e.deltaY);
    if(!cart.level && direction<0 || cart.level===5 && direction>0)return;
    e.preventDefault();
    if(e.timeStamp-wheelAt<110)return;
    wheelAt=e.timeStamp;zoomBy(direction,e);
  },{passive:false});
  function redraw(){
    if(!pending)pending=requestAnimationFrame(()=>{
      pending=0;
      mapView();
    });
  }
  function twoFingers(){
    const [a,b]=fingers.values();
    return {x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2,distance:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)};
  }
  zoom.onpointerdown=e=>{
    if(e.button!==0||pinch||drag&&e.pointerType!=="touch")return;
    if(e.pointerType==="touch"){
      if(fingers.size===2)return;
      fingers.set(e.pointerId,e);
      zoom.setPointerCapture(e.pointerId);
      if(fingers.size===2){
        const {x,y,distance}=twoFingers();
        const {left,top,width,height}=zoom.getBoundingClientRect(),origin=centre();
        const units=cart.units;
        if(units)pinch={level:cart.level,distance:Math.max(1,distance),units,
          x:origin.x+(x-left-width/2)*units,z:origin.z+(y-top-height/2)*units};
        drag=null;
        skipTap=true;
        return;
      }
    }
    skipTap=false;
    if(!cart.level)return;
    const p=centre();
    drag={x:e.clientX,y:e.clientY,cx:p.x,cz:p.z,id:e.pointerId};
    if(e.pointerType!=="touch")zoom.setPointerCapture(e.pointerId);
  };
  function release(e){
    if(fingers.delete(e.pointerId))pinch=null;
    if(drag?.id===e.pointerId)drag=null;
  }
  zoom.onpointerup=zoom.onpointercancel=zoom.onlostpointercapture=release;
  // On some touch browsers the last finger still generates a click. Do
  // not turn a pinch into an elevation probe when the fingers lift.
  zoom.addEventListener("click",e=>{
    if(skipTap&&e.detail){e.preventDefault();e.stopImmediatePropagation();}
  },true);
  zoom.onpointermove=e=>{
    if(fingers.has(e.pointerId))fingers.set(e.pointerId,e);
    if(pinch&&fingers.has(e.pointerId)){
      const {x,y,distance}=twoFingers();
      const level=clamp(pinch.level+Math.log2(Math.max(1,distance)/pinch.distance),0,5);
      const units=pinch.units*2**(pinch.level-level),rect=zoom.getBoundingClientRect();
      cart.level=level;
      cart.x=level?clamp(pinch.x-(x-rect.left-rect.width/2)*units,-bound,bound):home?.x;
      cart.z=level?clamp(pinch.z-(y-rect.top-rect.height/2)*units,-bound,bound):home?.z;
      if(!level)islandFocused=false;
      redraw();
      return;
    }
    if(drag?.id!==e.pointerId)return;
    cart.x=clamp(drag.cx+(drag.x-e.clientX)*cart.units,-bound,bound);
    cart.z=clamp(drag.cz+(drag.y-e.clientY)*cart.units,-bound,bound);
    redraw();
  };
  function islandGuide(){
    islandView=btn("View island",()=>{
      if(islandFocused)zoomBy(-cart.level);
      else {
        islandFocused=true;
        Object.assign(cart,{x:volcano.x,z:volcano.z,level:1});
        mapView();
      }
      zoom.closest(".al-atlas").scrollIntoView({block:"nearest"});
    });
    return h("div.as-island-guide",{},
      h("p",{},"Cross the twin bridges, circle Monte Fiamma and ride through its lava tunnel."),islandView);
  }
  function focusAt(p){
    mapView(); // Initialise the current framing if the compact map was closed.
    islandFocused=false;
    Object.assign(cart,{level:3,x:p.x,z:p.z});
    mapView();
  }
  return {zoom,tools,cart,mapView,reset,islandGuide,focusAt};
}

function profile(canvas,st) {
  const c=canvas.getContext("2d"),w=canvas.width,h=canvas.height,s={...st};
  const rows=Array.from({length:101},(_,i)=>at(i?travel(s,10):s));
  const low=Math.min(...rows.map(p=>p.y)),rise=Math.max(...rows.map(p=>p.y))-low;
  const range=Math.max(15,rise);
  const flat=rise<.4;
  if(flat!==canvas.classList.contains("al-flat")){
    canvas.classList.toggle("al-flat",flat);
    canvas.setAttribute("aria-label",flat?"Progress to the next fork":"Elevation over the next kilometre");
  }
  c.clearRect(0,0,w,h);
  if(flat){
    const progress=clamp(1-left(st)/roads[st.edge].length);
    c.fillStyle="#ffffff30";c.fillRect(0,0,w,h);
    c.fillStyle="#58dfc4";c.fillRect(0,0,w*progress,h);
    return;
  }
  c.fillStyle="#ffffff30";
  for(let i=1;i<4;i++)c.fillRect(w*i*.25,0,2,h);
  const line=[];
  for(let i=0;i<rows.length;i++){
    const {y,grade}=rows[i],top=h-9-(h-17)*(y-low)/range,x=i*w/100;
    c.fillStyle=grade>.09?"#fa5346":grade>.055?"#ff8a39":grade>.025?"#ffcc51":grade<-.02?"#4ea7e9":"#44cdb3";
    c.fillRect(x,top,w/100+1,h-top);line.push([x,top]);
  }
  c.strokeStyle="#fbffff";c.lineWidth=3;c.beginPath();
  for(const [x,y] of line)c.lineTo(x,y);
  c.stroke();
}
function groupSelect() {
  return [["solo","Solo"],["friends","Friends · live"],["pace","Virtual pace group"],["race","Race the peloton"],["partner","Adaptive partner"],["twin","Your digital twin"]];
}
// The shared UTC cycle lets people entering the same world see the same
// fronts. A chosen forecast supplies the real wind in km/h instead.
export function calendarSeason(date=new Date()){
  return ["winter","spring","summer","autumn"][Math.floor(((date.getUTCMonth()+1)%12)/3)];
}
// Precipitation follows the front. The surface has its own slower response,
// so a change in the sky never instantaneously restores dry-road grip.
export function roadClimate(weather,previous,dt){
  const {temp,wet,snow,wind}=weather;
  const start=Number.isFinite(previous)?clamp(previous):wet;
  const seconds=wet>start?14:clamp(260-5*temp-2*wind,65,360);
  const damp=weather.film??wet+(start-wet)*Math.exp(-Math.max(dt,0)/seconds);
  return {...weather,damp,ice:damp*clamp((1-temp)/5)*(snow?.75:1)};
}

export {frontAt} from "./alpine-course.js";

// The ridge shadow follows the same UTC sun for every rider, independent
// of preferred camera lighting. Only terrain is cached, never weather or a
// rider's clock. Keys are road objects so unloading a course releases it.
const horizons=new WeakMap();
function roadSun(position,p,now,wood){
  const road=roads[position.edge];
  let cache=horizons.get(road);
  if(!cache)horizons.set(road,cache=new Map());
  // Sample the lip of the road cut and the distant hillside. Interpolate
  // both along the road and between compass bearings to avoid jumps in grip.
  function slope(index,point){
    point=(point+8)%8;
    const key=8*index+point;
    const known=cache.get(key);
    if(known!=null)return known;
    const a=at({edge:position.edge,s:Math.min(road.length,index*20),dir:1});
    const dx=Math.cos(point*Math.PI/4),dz=Math.sin(point*Math.PI/4);
    const rise=d=>(terrain(a.x+d*dx,a.z+d*dz)-a.y)/d;
    const value=Math.max(0,rise(42),rise(205));
    if(cache.size>=64)cache.delete(cache.keys().next().value);
    cache.set(key,value);
    return value;
  }
  const index=position.s/20,i=Math.floor(index);
  const blend=(a,b,t)=>a+(b-a)*t;
  const horizon=k=>blend(slope(i,k),slope(i+1,k),index-i);
  const {sun:[x,y,z],twilight}=dayCycle((now%2880000+2880000)%2880000);
  const azimuth=Math.atan2(z,x)*4/Math.PI,k=Math.floor(azimuth);
  const ridge=blend(horizon(k),horizon(k+1),azimuth-k);
  const light=clamp(.5+3*(y/Math.hypot(x,z)-ridge));
  // Pitch and tangent both reverse on a U-turn. Their product does not.
  const incidence=(y-p.grade*(x*p.fx+z*p.fz))/Math.hypot(x,y,z)/Math.hypot(1,p.grade);
  return clamp(incidence*1.62)*light*(1-.84*wood)*(1-twilight);
}

export function conditions(sky,hours,height,now=Date.now(),position){
  const p=position&&at(position);
  const mist=p&&([18,19].includes(position.edge)||roads[position.edge]?.source?.key==="summit6")?
    .42*clamp((830-height)/610):0;
  const local=sky==="forecast"&&hours?.find(h=>h.t<=now&&now<h.t+36e5);
  const snowLine=({winter:360,spring:1150,summer:1980,autumn:850}[position?.season]??810)
    +snowRise(roads[position?.edge],p);
  const cloudBand=clamp(1-Math.abs(height-(snowLine-240))/180);
  if(local){
    const wet=clamp((local.rain||0)*.6+(local.code>=51?.28:0));
    const snow=local.code>=71&&local.code<=77||[85,86].includes(local.code),thunder=local.code>=95;
    return {wet,snow,thunder,mist:local.code===45||local.code===48?.95:wet*.62,
      wind:local.wind||0,dir:local.dir||0,temp:local.temp??15,label:snow?"Snow":thunder?"Thunderstorm":wet?"Rain":"Forecast"};
  }
  const dynamic=sky==="live"||sky==="forecast";
  if(dynamic){
    const {x,z}=p||{x:0,z:0},{t,west,south,storm,dir,wind:gust}=worldWind(x,z,now/1000);
    const wood=p?cover(x,z,height)[0]:0;
    // Lift at the windward lip, rain shadow behind a distant ridge, and
    // acceleration between two flanking walls. The samples follow the
    // shared front normal so turning around never changes the local air.
    const upwind=p?terrain(x+west*260,z+south*260)-height:0;
    const ridge=clamp((upwind-10)/125);
    const lift=clamp((-upwind-8)/110);
    const shadow=p?clamp((terrain(x+west*830,z+south*830)-height-46)/335):0;
    const throat=p?Math.min(terrain(x-south*182,z+west*182),terrain(x+south*182,z-west*182))-height:0;
    const channel=clamp((throat-7)/74)*(1-ridge);
    const roof=p?portal(position.edge,position.s):0;
    const shelter=clamp(.46*wood+.58*ridge+.17*shadow);
    const exposed=(1-.48*ridge-.14*wood)*(1-.33*shadow)*(1-roof);
    const wind=gust*(1-.84*shelter)*(1+.27*channel+.11*lift)*(1-roof);
    const sun=p&&roof<1?roadSun(position,p,now,wood)*(1-roof):0;
    const temp=2+(snowLine-height)*.0065-storm*2-.65*shelter+.76*shadow-.64*lift;
    // Use the same local precipitation function for the rider, the road's
    // ten-minute history and the advancing edge seen across the valley.
    const rainfall=value=>exposed*clamp(value*(1+.27*lift));
    const wet=rainfall(storm),snow=wet>0&&(height>snowLine||temp<=.7);
    const thunder=!snow&&storm>.92&&roof<1;
    // Reconstruct the last ten minutes at this point. Use short, fixed
    // midpoint steps, so neither frame rate nor arrival time affects grip.
    // Exposed slopes drain and warm first. Shaded bends and snow stay wet.
    const runoff=clamp(Math.abs(p?.grade||0)*8);
    const drying=clamp(258-6*temp-1.8*wind+125*shelter-105*sun-28*runoff,60,410);
    const drain=Math.exp(-20/drying),soak=Math.exp(-20/14);
    let film=0;
    if(exposed>0)for(let age=590;age>0;age-=20){
      const rain=rainfall(rainBand(t-age));
      film=rain+(film-rain)*(rain>film?soak:drain);
    }
    // Use a weighted centroid rather than jumping from one rain sample
    // to the next. A small far-horizon weight lets a clearing bank recede.
    const near=rainBand(t+65),middle=rainBand(t+135),far=rainBand(t+210);
    const incoming=Math.max(near,middle,far);
    const range=(11*(65*near+135*.6*middle+210*.3*far)+180*storm+2600*.03)/
      (near+.6*middle+.3*far+storm+.03);
    const front=clamp(Math.max(storm*.68,incoming));
    const label=snow?"Snow":thunder?"Thunderstorm":wet>.03?"Rain":shelter>.45||roof>.7?"Sheltered":"Breeze";
    return {wet,film,wind,dir,temp,snow,thunder,front,west,south,shelter,incoming,range,lift,channel,shadow,
      mist:Math.max(mist,wet*.7,cloudBand*(.32+.44*storm+.18*lift)),
      label:sky==="forecast"?"Simulated · "+label:label};
  }
  const thunder=sky==="thunder",snow=sky==="snow";
  const wet=thunder?1:sky==="rain"||snow?.86:0;
  const label=snow?"Snow":thunder?"Thunderstorm":wet?"Rain":"Clear";
  return {wet,snow,thunder,label,front:wet,mist:wet*.7,wind:sky==="clear"?0:19,dir:245,
    temp:snow?Math.min(-1,(snowLine-height)*.0065):wet?8:(position?.season?2+snowLine*.0065:18)-height*.0065};
}
// Forecast the first stretch beyond a fork when the choice opens. A
// consistent travel time keeps the comparison stable during a sprint.
export function exitWeather(st,pick,utc){
  const r=fork(st).options[pick],distance=Math.min(850,r.length*.65);
  const probe={edge:r.id,s:st.dir>0?distance:r.length-distance,dir:st.dir,season:st.season};
  const atExit=conditions("live",null,at(probe).y,utc+1000*(left(st)+distance)/8,probe);
  const {ice,snow,thunder,wet,damp,shelter,wind}=roadClimate(atExit,0,0);
  return ice>.1?"Ice":snow?"Snow":thunder?"Storm":wet>.05?"Rain":damp>.24?"Damp":
    shelter>.42?"Sheltered":wind>18?"Windy":"Dry";
}

// Drop old poses so a returning rider doesn't resume a turn from a
// previous session. Allocate only when someone has left.
function retainRiders(motion,riders,local=false){
  if(motion.size<=riders.length+Number(local))return;
  const present=new Set(riders.map(r=>r.id));
  if(local)present.add("self");
  for(const id of motion.keys())if(!present.has(id))motion.delete(id);
}
export function createWorld({owner,current,metric,profile:known,saveNumbers,redraw,restored,preferences,passport,storage,ftp,plannedRide=null,mac,astraOnly,astraAccount,accountSetup,accountRoad,ridePrefs,offline:disconnected,shareCompanion=false,accountLink,activities=[],history=activities,loadActivity,area:opening}){
  styles();
  // Private device links are independent of InFlite social and Fitness data.
  // Mac supplies the separate session via its native request bridge.
  const offline=disconnected||astraAccount;
  const linked=!disconnected&&(!astraAccount||mac||typeof accountLink==="function");
  const unit=metric?"km":"mi", scale=metric?1000:1609.344;
  const high=alt=>Math.round(metric?alt:alt*3.28084)+(metric?" m":" ft");
  const far=m=>display(m/scale,1)+" "+unit;
  const near=m=>Math.round(metric?m:m*1.09361)+(metric?" m":" yd");
  const initial=!restored?.ride&&ridePrefs?.route;
  const picked=initial&&publicRoute(initial.route)?initial.route:null;
  const summit=summits.findIndex(s=>s.key===picked);
  const continent=continentRoutes.find(r=>r.id===picked);
  let track=summit>=0?summitCourse(summit):continent?continentCourse(picked):restoreCourse(restored?.ride?.track)||null;
  let serial=0,busy=false,problem="",broadcast=false,companion=!!shareCompanion&&linked;
  installCourse(track);
  let state=restored?.ride?.world||spawn(track?"imported":Object.hasOwn(circuits,picked)?picked:"free",initial?.dir===-1?-1:1), mode=restored?.ride?.mode||"solo", selected="";
  const routeInfo=()=>{
    const route=track?track.key||track.continent?.id:state.name;
    return publicRoute(route)?{route,dir:state.dir,name:circuits[state.name].name}:null;
  };
  const book=passport||emptyBook(),earned=unlocks(book);
  let ghost=null,ghostBase=null,event=null,cohesion=false,season=state.calendar?"calendar":state.season||"calendar",quality=state.quality||"auto",rate=state.rate||0;
  function chooseCourse(key,entry=null,opponent=null,stage=null){
    ghost=null;event=null;selected="";mode="solo";
    const i=summits.findIndex(s=>s.key===key);
    setTrack(i<0?null:summitCourse(i));
    const venue=raceCourse(entry);
    if(venue)setTrack(venue);
    else if(i<0)state=spawn(key);
    if(entry){
      event=entry;mode="friends";broadcast=false;cohesion=false;lightingMode="cycle";sky="live";
      if(event.kind!=="group")settings.equal=true;
    }
    if(stage!=null){
      mode="race";state.stage=stage;state.tt=stage===2;
      settings.equal=true;settings.rivals=book.tourStrength||0;
    }
    if(opponent)ghost=opponent;
    explore=!entry;redraw();
  }
  const api=astraAPI(owner);
  let eventReady=false,refreshEvent=()=>{},stopEvent=()=>{};
  function eventsPanel(){
    return eventBrowser(api,current,e=>chooseCourse(e.course,e));
  }
  function leaderboard(key){
    timesBoard(document.querySelector("dialog.rr[open]"),api,key,book.records[key],g=>chooseCourse(key,null,g));
  }
  function meet(){
    const e=event,info=h("div.ax-meet"),clock=h("strong"),result=h("div");
    let paused=false,timer;
    eventReady=false;
    const poll=async()=>{
      clearTimeout(timer);
      try{
        const {rows,now,plan}=await api("results",{id:e.id});
        if(paused||!current())return;
        const me=rows.find(r=>r.mine);
        e.grid=me?.grid;
        const relay=e.kind==="relay"&&me?relayStart(rows,me):null;
        const time=e.start-now;
        const text=time>0?"Starts "+new Date(e.start).toLocaleString():!me?"Join the event again":
          me.finish!=null?"Event complete":relay?.message||"";
        eventReady=!text;
        clock.textContent=text||"Ready · "+e.title;
        if(relay)e.leg=relay.leg;
        result.replaceChildren(standings(e,rows));
        if(plan)result.prepend(h("p.ax-team-plan",{},"Team plan · "+plan));
      }catch(err){if(!paused){eventReady=false;clock.textContent=err.message;}}
      if(!paused)timer=setTimeout(poll,6000);
    };
    refreshEvent=poll;stopEvent=()=>{paused=true;clearTimeout(timer);};
    info.append(clock,h("small",{},e.scope+" · "+(raceCourse(e)?.name||titleOf(e.course))+" · live position shared with participants"),
      result,btn("Refresh",poll),btn("Exit setup",()=>{event=null;mode="solo";broadcast=false;redraw();}));
    poll();return info;
  }
  const wardrobe=setupSnapshot(preferences),view={angle:52,custom:false};
  let closeGarage=()=>{};
  let kit=outfit(state.outfit||wardrobe.kit),style=visibleStyle(state.style||wardrobe.style);
  const forms=twinForms(history,ftp);
  const encounters=encounterBook(book.encounters);
  let traffic=null,density="regular",splitNotice="";
  let rollInOpt=false,friendRide=null,rollInUntil=0;
  try{
    const value=localStorage.getItem("astra:road-riders");
    if(Object.hasOwn(roadDensities,value))density=value;
  }catch{}
  const gaugeChoices=[
    ["distance","Distance",unit,"pin"],["height","Ascent",metric?"m ↑":"ft ↑","mountain"],
    ["work","Work","kJ","bolt"],["gear","Virtual gear","Gear","ride"],["temp","Air temperature","°C","contrast"],
    ["wind","Headwind",metric?"km/h":"mph","wave"],["average","Average speed",metric?"km/h":"mph","gauge"],
    ["elevation","Altitude",metric?"m":"ft","mountain"]
  ];
  const hud=["distance","height"];
  try{
    const saved=JSON.parse(localStorage.getItem("astra:instruments"));
    if(Array.isArray(saved)&&saved.length===2&&saved[0]!==saved[1]&&saved.every(k=>gaugeChoices.some(([key])=>key===k)))hud.splice(0,2,...saved);
  }catch{}
  const chase={distance:0,height:0,comfort:false};
  try{
    const saved=JSON.parse(localStorage.getItem("astra:camera"));
    if([-.4,0,1.6].includes(saved?.distance))chase.distance=saved.distance;
    if([-.2,0,.62].includes(saved?.height))chase.height=saved.height;
    chase.comfort=saved?.comfort===true;
  }catch{}
  function adjust(key,value){
    chase[key]=value;
    try{localStorage.setItem("astra:camera",JSON.stringify(chase));}catch{}
  }
  // Climb and junction alerts on this device's lock screen, for riding
  // with the screen off (a phone on the bars). The Companion has its own.
  function lockAlertSetting(){
    if(!("Notification" in globalThis))return null;
    let on=false;
    try{on=localStorage.getItem("astra:ride-alerts")==="on";}catch{}
    const note=h("small.al-lock-note",{},"A climb about 500 m ahead and a junction about 250 m ahead, while Astra is out of sight. One at a time, at most one every 45 seconds.");
    const box=h("input",{type:"checkbox",checked:on&&Notification.permission==="granted",onchange:async()=>{
      let want=box.checked;
      if(want&&Notification.permission!=="granted")want=(await Notification.requestPermission().catch(()=>"denied"))==="granted";
      box.checked=want;
      if(!want&&Notification.permission==="denied")note.textContent="Notifications are blocked for this site in the browser’s settings.";
      try{want?localStorage.setItem("astra:ride-alerts","on"):localStorage.removeItem("astra:ride-alerts");}catch{}
    }});
    return h("div.al-lock-alerts",{},h("label.al-remember",{},box,"Lock-screen alerts · climbs & junctions"),note);
  }
  let summitPhoto=null,shutter=null;
  function climate(dt){
    const utc=group?.utc()??Date.now();
    if(sky==="live"&&mode==="friends")state.season=calendarSeason(new Date(utc));
    const weather=conditions(sky,forecastHours,at(state).y,utc,state);
    state.conditions=roadClimate(weather,state.damp,dt);
    state.damp=state.conditions.damp;
  }
  let sky=restored?.ride?.sky||"live",forecastHours=null;
  let area=["Garage","Devices","Display"].includes(opening)?opening:"Ride",selectArea=()=>{},closeWatch=()=>{},replay=restored?.ride?.replay||[],fitOpen=false;
  // One wallpaper for the studio. Release it for the 3D ride and regenerate
  // only when the device rotates or the colour scheme changes.
  let mural,backgroundFrame=0,viewport,scheme="";
  const theme=matchMedia("(prefers-color-scheme: light)");
  function clearStudio(){
    cancelAnimationFrame(backgroundFrame);backgroundFrame=0;
    viewport?.disconnect();viewport=null;theme.onchange=null;
    mural?.remove();mural=null;scheme="";
  }
  function decorate(modal){
    if(!modal.classList.contains("as-studio"))return clearStudio();
    if(viewport)return;
    const layout=()=>{
      if(backgroundFrame)return;
      backgroundFrame=requestAnimationFrame(()=>{
        backgroundFrame=0;
        if(!modal.isConnected||!modal.open||!current())return;
        const w=modal.clientWidth,h=modal.clientHeight;
        const light=getComputedStyle(modal).colorScheme;
        const day=light==="light"||light!=="dark"&&theme.matches;
        const key=(day?"day":"dusk")+"-"+Math.round(4*w/Math.max(1,h));
        if(key===scheme||!h)return;
        const next=alpineBackdrop(day,w,h);
        if(mural)mural.replaceWith(next);
        else modal.prepend(next);
        mural=next;scheme=key;
      });
    };
    viewport=new ResizeObserver(layout);
    viewport.observe(modal);
    theme.onchange=layout;
    layout();
  }
  const banner=(place,title,detail,action)=>h("div.al-tour",{},
    h("div.as-place",{},h("small",{},icon("pin",14),place),h("h3",{title},title),detail&&h("span",{},detail)),action);
  const roadName=()=>state.name==="free"?roads[state.edge].name:circuits[state.name].name;
  const location=()=>state.expedition?(state.expedition.id==="grand"?"Grand Crossing":"High passes")+" · "+state.expedition.stage+"/16":
    track?.continent?"Continent":track?.key?"Summits":track?"Ride anywhere":state.name==="volcano"?region(VOLCANO):circuits[state.name].regional?
    (state.name.startsWith("region")?region(24+circuits[state.name].start):"Regions"):"Lago Alba";
  if(sky==="forecast")sky="live";
  const savedLight=restored?.ride?.lighting;
  let lightingMode=savedLight==="cycle"||Object.hasOwn(lighting,savedLight)?savedLight:"day";
  let group=null,analyse,returning,active=false,scene,frame=0,manual=false,watts=140,pace=27;
  let peers=restored?.ride?.bunch||[],wheel,meetup,pack,input={},rollout=0,clock=0,tag=0,stopDraw=()=>{},refresh=()=>{},rebuild=()=>{};
  // Measurements remain local unless the rider asks to update their private profile.
  const settings=restored?.ride?.physics ? {...restored.ride.physics} : {weight:known.weight,heightCm:known.heightCm,position:wardrobe.position,psi:wardrobe.psi,parts:wardrobe.parts,bike:wardrobe.bike};
  let remember=false,fields=[],rider,explore=!!picked&&picked!=="free",showFPS=false;
  const displayPrefs=()=>({quality,rate,season,lighting:lightingMode,sky:sky==="forecast"?"live":sky,density,fps:showFPS,
    distance:chase.distance,height:chase.height,comfort:chase.comfort,hud:[...hud]});
  function applyDisplay(d){
    if(!d)return;
    quality=d.quality;rate=mac||d.rate<=120?d.rate:0;season=d.season;
    lightingMode=d.lighting;sky=d.sky;density=d.density;showFPS=d.fps;
    Object.assign(chase,{distance:d.distance,height:d.height,comfort:d.comfort});
    hud.splice(0,2,...d.hud);
  }
  if(!restored?.ride)applyDisplay(ridePrefs?.display);
  const build=(slots=wardrobe.slots)=>setupSnapshot({kit,style,psi:settings.psi,parts:settings.parts,slots,
    bike:settings.bike??9,position:settings.position});
  let endPreview=()=>{};
  const screen=rideDisplay();
  const sounds=rideSoundControls();
  const summary=()=>h("div.al-summary",{},icon("ride",20),h("b",{},circuits[state.name].name),
    h("span",{},groupSelect().find(([id])=>id===mode)[1]));
  function measurements(estimate){
    fields=[];
    const output=h("small"),row=h("div.al-measures");
    const text=()=>{
      rider=riderPhysics(settings.weight||75,settings.heightCm||175,settings.position,settings.bike||9,
        {frame:kit[3],wheel:kit[5],geometry:style.geometry,saddle:style.saddle,equal:settings.equal,psi:settings.psi,parts:settings.parts,ftp:ftp||220});
      estimate?.(rider);
      output.textContent=`${metric?rider.mass.toFixed(1)+" kg":(rider.mass*2.20462).toFixed(1)+" lb"} total · ${Math.round(rider.psi)} psi`;
    };
    for(const [key,name,lo,hi,fallback] of [["weight","Weight",25,250,75],["heightCm","Height",100,235,175],["bike","Bike + kit",4,35,9]]){
      const height=key==="heightCm", factor=metric?1:height?1/2.54:2.20462;
      const unit=height?(metric?"cm":"in"):(metric?"kg":"lb");
      const node=h("input",{type:"number",min:Number((lo*factor).toFixed(1)),max:Number((hi*factor).toFixed(1)),step:"0.1",inputmode:"decimal",
        value:settings[key]?Number((settings[key]*factor).toFixed(1)):"",placeholder:display(fallback*factor,1)});
      node.oninput=()=>{
        if(!node.checkValidity())return;
        settings[key]=node.value?clamp(Math.round(node.valueAsNumber/factor*100)/100,lo,hi):null;
        text();
      };
      fields.push(node);row.append(label(name+" ("+unit+")",node));
    }
    const save=h("input",{type:"checkbox",checked:remember,onchange:()=>remember=save.checked});
    const box=h("div.al-fit",{},row,
      label("Riding position",select([["hoods","Hoods"],["tops","Upright"],["drops","Drops"]],settings.position,k=>{settings.position=k;text();})),
      output,h("label.al-remember",{},save,mac?"Remember height and weight on this Mac":astraOnly?"Remember height and weight on this device":"Save height and weight to Fitness"));
    box.append(tyreSetup(settings,text));
    if(!settings.weight || !settings.heightCm) box.append(h("small",{},"Blank fields use the estimates shown."));
    text();return {box,refresh:text};
  }
  function leave(){
    group?.close();group=null;
  }
  function stop(){
    if(active&&state.seconds>replay.at(-1)?.[0])sample(true);
    active=false;rollInUntil=0;stopEvent();endPreview();closeGarage();if(mac)window.astraMetalStop?.();screen.leave();closeWatch();
    leave();cancelAnimationFrame(frame);stopDraw();stopDraw=refresh=rebuild=()=>{};
    scene?.destroy();scene=null;
  }
  let journeyPage="",pendingStage=null,phoneShift=false;
  // Reverse previews and rides begin at the far end without earning stage
  // credit. Keep the selected checkpoint until the rider loads another course.
  function startPoint(name,dir=1){
    state=spawn(name,dir);
    if(name==="imported"&&dir===1&&pendingStage){
      state.expedition={...pendingStage};
      state.s=pendingStage.progress;
    }
  }
  function setTrack(source,journey=null){
    journeyPage="";pendingStage=journey;
    serial++;busy=false;problem="";selected="";event=null;ghost=null;track=source;
    installCourse(track);
    forecastHours=null;
    if(sky==="forecast")sky="live";
    if(track){startPoint("imported");explore=true;}
  }
  async function prepare(work){
    const turn=++serial;
    busy=true;problem="";redraw();
    try{
      const apply=await work();
      if(turn!==serial||!current())return;
      apply();
    }catch(e){
      if(turn!==serial||!current())return;
      problem=e.message||"Couldn’t load this course.";
    }
    busy=false;redraw();
  }
  function anywhere(){
    const file=h("input",{type:"file",accept:".gpx,application/gpx+xml",hidden:true,"aria-label":"GPX course"});
    file.onchange=()=>{
      const f=file.files[0];
      if(f)prepare(async()=>{
        const route=await readPacingCourse(f);
        const course=await projectCourse(route.coords,route.name);
        return ()=>setTrack(course);
      });
    };
    const planned=()=>prepare(async()=>{
      const response=await fetch("/api/fitness/routes/plan",{headers:{"X-Inflite-Route-Owner":owner},
        cache:"no-store",signal:AbortSignal.timeout(9000)});
      if(!response.ok)throw Error("Couldn’t open your route plan. Try again when connected.");
      const route=(await response.json()).plan?.route;
      if(!route)throw Error("Save a plan in Fitness Routes to ride it here.");
      const course=await projectCourse(route.coords,route.name,"Fitness Routes");
      course.surface=["gravel","mtb"].includes(route.surface)?"Gravel":"Asphalt";
      return ()=>setTrack(course);
    });
    const box=h("div.al-anywhere",{},h("b",{},icon("explore",20),"Ride anywhere"),file,
      btn("Import GPX",()=>file.click()),!offline&&btn("Use planned route",planned));
    box.append(earthPicker({track,prepare,setTrack,metric,storage,owner,current}));
    if(!event)box.append(cloudRoad({owner,current,offline:disconnected,track,btn,mac,astraAccount,accountRoad,
      restore(source){
        mode="solo";broadcast=false;companion=false;selected="";
        setTrack(source);redraw();
      }}));
    if(activities.length){
      const options=[...activities].sort((a,b)=>b.start-a.start);
      const past=select([["","Choose a past ride"],...options.map((a,i)=>[String(i),new Date(a.start).toLocaleDateString()+" · "+a.name])],"",index=>{
        if(!index)return;
        prepare(async()=>{
          const a=options[index],{s}=await loadActivity(a);
          const points=Array.from(s.lon||[],(x,i)=>[x,s.lat?.[i],s.ele?.[i]]).filter(([x,y])=>Number.isFinite(x)&&Number.isFinite(y));
          const course=await projectCourse(points,a.name,"Past ride");
          return ()=>setTrack(course);
        });
      });
      past.setAttribute("aria-label","Past ride");box.append(past);
    }
    if(track&&!track.continent&&!track.key&&!track.earth&&!track.loop)box.append(h("small",{},"Generated scenery · automatic U-turns at each end"),
      label("Road surface",select([["Asphalt","Asphalt"],["Gravel","Gravel"]],track.surface||"Asphalt",v=>{state.surface=track.surface=v;})));
    return box;
  }
  function atCafe(edge){
    const cafe=cafes.find(c=>c.edge===edge);
    const dir=state.dir;
    state=spawn("free",dir);
    selected="";ghost=null;
    if(cafe){state.edge=cafe.edge;state.s=cafe.s-20*dir;state.startCafe=cafe.edge;}
    redraw();
  }
  function clubHomes(){
    const holder=h("div.ag-clubs");
    const choices=[["","No home café"],...cafes.map(c=>[String(c.edge),c.name])];
    const issue=e=>{holder.textContent=e.message||"Couldn’t load club cafés.";};
    api("bases").then(({clubs})=>{
      if(!current()||!holder.isConnected)return;
      for(const club of clubs){
        const cafe=cafes.find(c=>c.edge===club.cafe);
        const card=h("details.ag-tailor",{},h("summary",{},club.name+" · "+(cafe?.name||"Set club café")));
        if(cafe)card.append(btn("Start at "+cafe.name,()=>atCafe(cafe.edge)));
        if(club.mine){
          const choose=select(choices,String(club.cafe??""),()=>{});
          const apply=btn("Save club café",async()=>{
            apply.disabled=true;
            try{
              await api("base",{club:club.id,cafe:choose.value?Number(choose.value):null});
              if(current()&&holder.isConnected)redraw();
            }catch(e){issue(e);}
          });
          card.append(label("Club meeting point",choose),apply);
        }
        holder.append(card);
      }
    }).catch(issue);
    return holder;
  }
  function weatherPicker(){
    const place=track?.place;
    const choices=[["live","Changing weather"],["clear","Clear & calm"],["rain","Rain"],["thunder","Thunderstorm"],["snow","Snow"],["forecast",place?"Weather at route start":"InFlite Weather"]];
    const picker=select(choices.filter(([k])=>!offline||k!=="forecast"),sky,key=>{
      if(key!=="forecast"){serial++;busy=false;sky=key;problem="";redraw();return;}
      prepare(async()=>{
        const res=await fetch(place?"/api/fitness/ride-weather":"/api/fitness/weather",{
          method:place?"POST":"GET",headers:{"Content-Type":"application/json","X-Inflite-Route-Owner":owner},
          signal:AbortSignal.timeout(9000),body:place?JSON.stringify({lon:track.place[0],lat:track.place[1]}):undefined});
        const data=await res.json();
        if(!res.ok||!data.hours?.some(h=>h.t<=Date.now()&&Date.now()<h.t+36e5))
          throw Error("No current forecast. Choose simulated weather or try again.");
        return ()=>{forecastHours=data.hours;sky=key;};
      });
    });
    return h("div.al-weather",{},label("Conditions",picker),
      place&&h("small",{},"Route weather sends the approximate start to InFlite Weather."),
      busy&&h("small",{role:"status"},"Loading…"),problem&&h("small",{role:"alert"},problem),
      sky==="forecast"&&h("small",{},conditions(sky,forecastHours,0).label+" · "+Math.round(conditions(sky,forecastHours,0).wind)+" km/h wind"));
  }
  function garage(){
    const names=["Ember","Lagoon","Iris","Gold","Sky","Rose","Carbon","Lime","Frost","Glacier"];
    const list=[names,["Warm","Umber","Peach","Bronze","Deep","Amber"],["Classic","Band","Split","Club stripes","Summit","Hoops","Fade","Side panels"],
      bikes.map(b=>b.name),names,["Shallow","Deep section","Aero disc","Gold aero","Mid depth","Alloy classic"],["White","Carbon","Matching"],["White","Carbon","Matching"]];
    const note=h("small",{role:"status"});
    const rack=h("div.al-rack");
    const title=h("h3");
    const panel=h("section.al-garage");
    const equipment=h("div.as-kit",{},rack);
    const switcher=h("div.as-garage-tabs",{role:"group","aria-label":"Garage sections"});
    const show=next=>{
      fitOpen=next;
      if(!astraAccount){
        if(next)fit.append(cloud.panel);
        // (after the kits kept on this device: device first, then the cloud copy of them all)
        else (equipment.querySelector(".ag-locker")?.closest("details")||note).after(cloud.panel);
      }
      equipment.hidden=next;fit.hidden=!next;
      switcher.firstChild.setAttribute("aria-pressed",String(!next));
      switcher.lastChild.setAttribute("aria-pressed",String(next));
    };
    switcher.append(btn([icon("ride",18),"Kit & bike"],()=>show(false)),btn([icon("person",18),"Rider setup"],()=>show(true)));

    const swatches=new Map(),overrides=[];
    const update=()=>{
      title.replaceChildren(icon("ride",21),"Rider garage",h("small",{},bikes[kit[3]].name+" · "+(style.framePaint?"Custom":names[kit[4]])));
      refresh();
      room.update();
      for(const showPaint of overrides)showPaint();
      for(const [i,dot] of swatches)dot.style.backgroundColor=i===1?skinColour(kit[i]):(i===0?style.primary:style.framePaint)||kitColour(kit[i]);
    };
    const room=fittingRoom({kit,style,view,label,select,btn,update,book,settings,metric});
    const {box:fit,refresh}=measurements(room.estimate);
    const snapshot=(slots=wardrobe.slots)=>({...build(slots),...ridePrefs&&{preferences:{
      display:displayPrefs(),sensors:ridePrefs.sensorSettings(),
      favorites:ridePrefs.favorites.map(({route,dir})=>({route,dir}))
    }}});
    const cloud=cloudGarage({owner,current,offline:disconnected,astraAccount,accountSetup,mac,view,btn,
      snapshot:()=>fields[2]?.validity.valid===false?null:snapshot(),
      async restore(result,live){
        if(wardrobe.saving||!live())return false;
        // Commit to this account before changing the preview. Block competing
        // edits and ride starts only for the duration of the local write.
        wardrobe.saving=wardrobe.loading=panel.inert=true;
        try{
          const saved=setupSnapshot(result.setup);
          await storage.put(["alpine-kit",owner],saved);
          if(!live())return false;
          kit=saved.kit;style=saved.style;wardrobe.slots=saved.slots;
          const {parts,psi,bike,position}=saved;
          Object.assign(settings,{parts,psi,bike,position});
          if(ridePrefs&&saved.preferences){
            const {display,sensors,favorites}=saved.preferences;
            applyDisplay(display);
            const named=favorites.map(({route,dir})=>({route,dir,name:circuits[route]?.name||
              summits.find(r=>r.key===route)?.name||continentRoutes.find(r=>r.id===route)?.name})).filter(r=>r.name);
            ridePrefs.update({display:displayPrefs(),sensors,favorites:named,last:null});
          }
          view.loaded=result;
          redraw();
          return true;
        }catch{return false;}
        finally{wardrobe.saving=wardrobe.loading=panel.inert=false;}
      }
    });
    closeGarage=()=>{cloud.destroy();room.destroy();};
    room.hero.prepend(title);
    // Both Garage tabs share one account backup. Local slots stay with the kit editor.
    if(astraAccount)room.hero.append(cloud.panel);
    panel.append(room.hero,h("div.rr-panel.ag-shop",{},switcher,fit,equipment));
    ["Jersey","Skin tone","Design","Bike","Frame colour","Wheels","Helmet","Shoes"].forEach((name,i)=>{
      const choice=select(list[i].map((v,j)=>[String(j),v]),String(kit[i]),v=>{
        kit[i]=Number(v);
        if(i===0)delete style.primary;
        if(i===4)delete style.framePaint;
        if(i===6)delete style.helmetPaint;
        note.textContent="";update();
        if(i===3){settings.bike=bikes[kit[3]].mass;redraw();}
        if(i===5){redraw();}
      });
      if(i===0&&activities.length<5&&kit[0]!==9){
        choice.lastChild.disabled=true;choice.lastChild.textContent="Glacier · 5 outdoor rides";
      }
      if(i===2&&!earned.jersey&&kit[2]!==4){choice.options[4].disabled=true;choice.options[4].textContent+=" · first summit";}
      if(i===3&&!earned.bike&&kit[3]!==5||i===5&&!earned.wheels&&kit[5]!==3){
        const locked=choice.options[i===3?5:3];
        locked.disabled=true;locked.textContent+=i===3?" · 3 summits":" · 50 km";
      }
      const paintKey=({0:"primary",4:"framePaint",6:"helmetPaint"})[i];
      if(paintKey){
        // Never label a custom paint job with the underlying palette colour.
        // Keep that colour available to choose again, including by keyboard.
        const custom=h("option",{hidden:true,disabled:true,text:"Custom"});
        choice.append(custom);
        overrides.push(()=>{
          if(style[paintKey]){
            custom.value=String(kit[i]);custom.selected=true;
          }else if(custom.selected)choice.selectedIndex=kit[i];
        });
      }
      const field=label(name,choice);
      if(i===0||i===1||i===4){
        const dot=h("i.as-swatch",{"aria-hidden":"true"});
        field.firstChild.prepend(dot);swatches.set(i,dot);
      }
      rack.append(field);
    });
    // Complete, coherent builds in one tap: frame, wheels, gearing, tyres
    // and finishing touches. Fit, crank and stem stay as the rider set them.
    const builds=h("div.ag-builds",{role:"group","aria-label":"Quick builds"});
    for(const [name,detail,frame,wheels,ring,[large,small],width,look] of [
      ["Race day","Aero · 60 mm deep",1,1,52,[30,11],28,{}],
      ["Mountains","Climbing · 34 T",2,4,46,[34,11],28,{decals:1}],
      ["Time trial","Disc · 56 T",3,2,56,[30,11],25,{}],
      ["Gravel","42 mm · tan walls",4,5,40,[44,10],42,{tyres:1}],
      ["Endurance","32 mm · mid depth",6,4,46,[36,11],32,{}],
      ["Classic","Alloy · cream walls",0,5,50,[30,11],25,{tyres:2,tape:1}]
    ]){
      const choose=btn([h("strong",{},name),h("small",{},detail)],()=>{
        kit[3]=frame;kit[5]=wheels;settings.bike=bikes[frame].mass;
        settings.parts={...bikeParts(settings.parts,frame),ring,large,small,width};
        for(const key of ["decals","tyres","tape"])if(look[key])style[key]=look[key];else delete style[key];
        note.textContent=name+" build fitted.";redraw();
      });
      choose.setAttribute("aria-pressed",String(kit[3]===frame&&kit[5]===wheels&&settings.parts?.ring===ring&&settings.parts?.width===width));
      builds.append(choose);
    }
    rack.before(h("p.ag-builds-title",{},"Quick builds"),builds);
    update();
    const store=async(slots=wardrobe.slots)=>{
      if(wardrobe.saving||!current())return false;
      wardrobe.saving=true;
      try{
        await storage.put(["alpine-kit",owner],snapshot(slots));
        note.textContent=astraAccount?"Kit saved on this device.":"Kit saved";return true;
      }catch{note.textContent="Couldn’t save this kit. It’s ready for this ride.";return false;}
      finally{wardrobe.saving=false;}
    };
    equipment.append(...room.controls,btn([icon("bookmark",17),"Save kit on device"],()=>store()),note,
      locker({data:wardrobe,kit,style,settings,store,btn,notice:note,astraAccount,view,wear(slot,index,focused){
        const dialog=focused&&panel.closest("dialog");
        kit=slot.kit.slice();style=visibleStyle(slot.style);settings.psi=slot.psi;settings.parts=slot.parts;settings.bike=bikes[kit[3]].mass;redraw();
        if(dialog)dialog.querySelector(`[data-kit-wear="${index}"]`)?.focus();
      }}));
    const fair=h("input",{type:"checkbox",checked:settings.equal,onchange:()=>{settings.equal=fair.checked;redraw();}});
    fair.disabled=state.stage!=null;
    const club=h("input",{value:book.club?.name||"",placeholder:"Club name",maxlength:28});
    equipment.append(h("details.ax-club",{},h("summary",{},"Team kit"),label("Club",club),
      btn("Save team colours",async()=>{
        const choice={name:club.value.trim()||"Astra",colours:[kit[0],kit[2],kit[4]],primary:style.primary,secondary:style.secondary,
          framePaint:style.framePaint,helmetPaint:style.helmetPaint};
        try{
          await storage.put(["astra",owner],{...book,club:choice});
          book.club=choice;redraw();
        }catch{note.textContent="Couldn’t save team kit.";}
      }),book.club&&btn("Wear "+book.club.name,()=>{
        [kit[0],kit[2],kit[4]]=book.club.colours;
        const colours=visibleStyle(book.club);
        for(const key of ["primary","secondary","framePaint","helmetPaint"])style[key]=colours[key];
        redraw();
      })));
    for(const [name,colour] of Object.values(jerseys))if(book.honours?.includes(name+" jersey"))
      equipment.append(btn("Wear "+name+" jersey",()=>{kit[0]=colour;kit[2]=1;delete style.primary;delete style.secondary;redraw();}));
    equipment.append(h("label.al-remember",{},fair,"Equal equipment · standard road bike physics"));
    if(earned.jersey||earned.wheels||earned.bike){
      const reward=select([["","Choose reward"],...(earned.jersey?[["kit","Summit jersey"]]:[]),
        ...(earned.wheels?[["wheel","Gold aero wheels"]]:[]),...(earned.bike?[["bike","Aurora bike"]]:[])],"",key=>{
        if(key==="kit"){kit[0]=8;kit[2]=4;delete style.primary;delete style.secondary;}
        if(key==="wheel")kit[5]=3;
        if(key==="bike"){kit[3]=5;kit[4]=7;delete style.framePaint;settings.bike=bikes[5].mass;}
        redraw();
      });
      equipment.append(label("Trophy room",reward));
    }
    if(room.trophies)equipment.append(room.trophies);
    show(fitOpen);
    return panel;
  }
  function paceSummary(){
    if(replay.length<2||!state.seconds)return null;
    const peak=replay.reduce((best,row)=>row[4]>best[4]?row:best);
    const average=state.metres/state.seconds;
    return h("section.as-speed.as-pace",{"aria-label":"Ride so far"},
      h("div",{},h("b",{},"Avg "+display(average*3600/scale,1)+" "+unit+"/h"),
        h("span",{},icon("bolt",16),"Peak "+display(peak[4]*3600/scale,1)+" "+unit+"/h")),
      speedTrace(replay,peak));
  }
  // The scout uses an isolated rider and scene. No sensor, control point,
  // activity, social connection or expedition progress is opened here.
  function scout(route){
    const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
    const metres=Math.max(1,state.name==="free"||track&&!track.loop?left(state):route.length);
    const seed={...state,outfit:kit.slice(),style:visibleStyle(style),lane:1.41,
      seconds:0,metres:0,speed:8,quality,parts:rider.parts,chase:{...chase},season:season==="calendar"?calendarSeason():season};
    let video=h("canvas",{"aria-label":"Third-person course preview"});
    const distance=h("b"),note=h("span",{role:"status"},"Preparing the road…");
    const scrub=h("input",{type:"range",min:0,max:metres,step:"any",value:0,"aria-label":"Preview distance",oninput:()=>{
      position=+scrub.value;dirty=true;
    }});
    let play=!reduced,position=0,dirty=true;
    const toggle=btn(play?"Pause preview":"Play preview",()=>{
      if(position>=metres){position=0;dirty=true;}
      play=!play;toggle.textContent=play?"Pause preview":"Play preview";
    });
    const exit=btn("Done",()=>stop());
    const modal=h("dialog.aj-scout",{"aria-label":"Preview ride",oncancel:e=>{e.preventDefault();stop();}},
      video,h("header",{},h("b",{},circuits[state.name].name),exit),note,h("footer",{},distance,scrub,toggle));
    document.body.append(modal);modal.showModal();
    let view,raf,last=0,closed=false,settle=0;
    const motion={rpm:85,angle:1,spin:0,stand:0,tuck:0};
    function stop(){
      if(closed)return;
      closed=true;cancelAnimationFrame(raf);view?.destroy();modal.close();modal.remove();
    }
    function frame(now){
      if(!current()||!modal.open)return stop();
      if(document.hidden||view?.waiting||now-last<33||!play&&!dirty&&settle>5){
        raf=requestAnimationFrame(frame);return;
      }
      const dt=Math.min(.12,(now-last)*.001);last=now;
      if(dirty)settle=0;
      if(play&&!dirty)position=Math.min(metres,position+dt*seed.speed);
      dirty=false;
      if(position===metres){play=false;toggle.textContent="Play preview";}
      scrub.value=position;
      const target=travel({...seed},position),p=at(target);
      target.seconds=position/seed.speed;target.metres=position;
      target.conditions=conditions(sky,forecastHours,p.y,Date.now(),target);
      target.pose=riderPose(motion,play?dt:0,target,reduced,85,true,180);
      distance.textContent=far(position)+" · "+high(p.y)+" · "+(p.grade*100).toFixed(1)+"%";
      scrub.setAttribute("aria-valuetext",distance.textContent);
      try{
        view??=createScene(video,null,fresh=>video=fresh);
        if(view.render(target,[],lightingMode,now,settings.position,1000/30,reduced)){
          note.hidden=true;settle++;
        }
      }catch{
        view?.destroy();view=null;video.hidden=true;note.hidden=false;scrub.hidden=toggle.hidden=true;
        note.textContent="3D preview unavailable on this display. Open the route map to explore.";
        return;
      }
      raf=requestAnimationFrame(frame);
    }
    raf=requestAnimationFrame(frame);
    return stop;
  }
  // Only remember the sections opened in this setup. Rebuilding the controls
  // (a new direction, workout or sensor) must not close the rider's place.
  const expanded=new Set();
  function setupSection(key,glyph,title,detail,content){
    content.id=key+"-panel";
    function show(open){
      if(open)expanded.add(key);else expanded.delete(key);
      content.hidden=!open;
      toggle.setAttribute("aria-expanded",String(open));
    }
    const toggle=btn([icon(glyph),h("span",{},title,detail&&h("small",{},detail)),icon("chev",17)],()=>{
      show(content.hidden);
      if(!content.hidden){
        // Leave room for the sticky tab bar when opening a long section.
        const body=toggle.closest(".rr-body");
        if(body&&content.getBoundingClientRect().bottom>body.getBoundingClientRect().bottom){
          const top=body.querySelector(".as-nav").getBoundingClientRect().bottom;
          body.scrollTop+=toggle.getBoundingClientRect().top-Math.max(top,body.getBoundingClientRect().top)-8;
        }
      }
    },".as-disclose."+key);
    toggle.setAttribute("aria-controls",content.id);
    show(expanded.has(key));
    // Mac home shortcuts invoke the very same destination buttons.
    content.addEventListener("click",()=>{if(content.hidden)show(true);},true);
    return h("div.as-section",{},toggle,content);
  }
  function setup(paused,hasSensor,{workout=[],pairing=[],stats,training,connected=0,guide,step}={}) {
    leave();endPreview();closeGarage();closeWatch();stopEvent();
    const course=h("section.rr-panel.al-course");
    const block=h("section.rr-panel.al-config");
    const actions=h("div.as-links.as-tools");
    const options=h("div.as-adjust");
    let routeSummary="";
    const route=plan(state.name,state.dir);
    const tour=circuits[state.name];
    const preview=btn([icon("explore",18),h("span",{},"Map")],()=>{
      explore=!explore;expand();
      if(explore)atlas.scrollIntoView({block:"nearest"});
    },".al-preview");
    preview.setAttribute("aria-label","Explore route map");
    const trip=banner(location(),paused?roadName():tour.name,
      paused?null:state.name==="free"?far(publicRoads.reduce((s,r)=>s+r.length,0))+" of roads":
        event&&track?.loop?track.kind:far(route.length)+" · "+high(route.gain)+" ascent · "+display(route.steepest*100,1)+"% max",preview);
    const details=h("div.al-explore");
    const previewRoute=!paused&&state.name!=="free";
    const framing=previewRoute?route:track?null:{position:at(state)};
    let friendPins=[];
    const controls=mapControls(state,()=>friendPins,framing,metric);
    const {zoom,tools,mapView}=controls;
    const wide=matchMedia("(min-width:880px), (min-width:740px) and (max-height:550px)");
    const atlas=h(previewRoute?"div.al-atlas.al-route-atlas":"div.al-atlas",{},zoom,tools);
    details.append(atlas);
    if(previewRoute){
      details.append(elevation(state,route,controls,far,high));
      if(state.name==="volcano")details.append(controls.islandGuide());
    }
    else details.append(h("div.al-key",{},
      (track?["Forest","Fields","Rock"]:["Forest","Fields","Sand","Rock","Water"]).map(label=>h("span",{"data-land":label},label))));
    if(!paused && state.name==="free"){
      const first=h("div.al-first",{role:"group","aria-label":"First junction"},h("b",{},"First junction"),h("span",{},near(left(state))));
      const choices=turnButtons(state,metric,k=>{
        state.pick=k;choices.select(k);mapView();
      });
      choices.select(fork(state).choice);
      first.append(...choices.buttons);
      details.append(first);
    }
    const expand=()=>{
      preview.setAttribute("aria-expanded",String(explore));
      preview.setAttribute("aria-label",explore?"Hide map":"Explore route map");
      preview.lastChild.textContent=explore?"Hide map":"Map";
      tools.hidden=zoom.hidden=details.hidden=!wide.matches&&!explore;
    };
    const observer=new ResizeObserver(mapView);
    observer.observe(zoom);
    wide.addEventListener("change",expand);
    let stopScout=()=>{},closeHandoff,closeRoutes,friendTimer;
    endPreview=()=>{closeHandoff?.();closeRoutes?.();stopScout();clearInterval(friendTimer);observer.disconnect();wide.removeEventListener("change",expand);};
    course.append(trip);
    if(paused&&stats)course.append(stats,training);
    expand();
    if(state.stage!=null){
      course.append(h("div.ax-leg",{"aria-current":"step"},h("b",{},String(state.stage+1).padStart(2,"0")),
        h("div",{},h("strong",{},"Grand Tour"),h("small",{},stages[state.stage][1]+" · "+(state.tt?"No drafting":"Equal equipment"))),
        !paused&&btn("Leave stage",()=>chooseCourse(stages[state.stage][0]))));
    }else if(!paused&&!event) {
      function pickRoute(id,dir,choice){
        const climb=summits.findIndex(s=>s.key===id);
        const continent=continentRoutes.find(r=>r.id===id);
        ghost=null;event=null;selected="";
        if(id!=="imported")setTrack(climb>=0?summitCourse(climb):continent?continentCourse(id):null);
        startPoint(track?"imported":id,dir??(track?1:state.dir));
        if(choice)state.homePlan=choice;
        explore=true;
        redraw();
      }
      const picker=label("Route",select([...Object.entries(circuits).filter(([k])=>!track?.key||k!=="imported").map(([k,r])=>[k,k===state.name?r.name:(k.startsWith("region")?region(24+r.start)+" · ":"")+r.name+" · "+r.kind]),...summits.map(s=>[s.key,s.name+" · "+s.peak+" m"])],track?.key||state.name,k=>pickRoute(k)));
      const routeFields=h("div.al-picker",{},
        label("Direction",select(track?[["1","Forward"],["-1","Reverse"]]:[["1","Anticlockwise"],["-1","Clockwise"]],String(state.dir),dir=>{
          if(state.startCafe){state.dir=Number(dir);atCafe(state.startCafe);return;}
          const p=state.homePlan;
          startPoint(state.name,Number(dir));
          if(p)state.homePlan=timePlan(state.name,state.dir,p.budget,p.watts);
          ghost=null;event=null;redraw();
        })));
      const first=route.list[0];
      if(state.name==="free"&&!event){
        routeFields.append(label(astraAccount?"Start point":"Meet at",select([["","Usual start"],...cafes.map(c=>[String(c.edge),c.name])],
          String(state.startCafe??""),v=>atCafe(Number(v)))));
      }
      if(first.id===16||first.id===21){
        routeFields.append(label("Start point",select([["port","Harbour"],["arena","Arena approach"]],state.gate||"port",gate=>{
          ghost=null;event=null;state=spawn(state.name,state.dir);state.gate=gate;
          if(gate==="arena")state.s=state.dir===1?550:980;
          redraw();
        })));
      }
      if((!track||track.key)&&state.name!=="free"&&(route.climb>0||track?.key&&state.gate==="top")&&first.gain>100){
        const climb=track?.key?first.length:route.climb;
        const split=Math.max(0,climb-2000);
        routeFields.append(label("Start point",select([["base","Valley start"],["final","Final 2 km to summit"],["top","Summit descent"]],state.gate||"base",gate=>{
          ghost=null;event=null;state=spawn(state.name,track?.key?1:state.dir);state.gate=gate;
          travel(state,gate==="top"?climb:gate==="final"?split:0);
          if(track?.key&&gate==="top")state.dir=-1;
          redraw();
        })));
      }
      // Keep the native route select for clients without modal support.
      const place=trip.querySelector(".as-place"),title=place.querySelector("h3");
      const name=h("div.al-picker.as-route-name",{},title,picker);
      if(globalThis.HTMLDialogElement?.prototype.showModal){
        picker.setAttribute("aria-hidden","true");
        picker.querySelector("select").tabIndex=-1;
        const change=btn([h("span",{},"Change route"),icon("chev",16)],()=>{
          const rows=routeChoices(routeInfo()?.route||state.name,state.dir,ridePrefs?.favorites);
          closeRoutes=browseRoutes(change,rows,far,high,rider,state.homePlan,row=>{
            closeRoutes=null;
            if(!row)return;
            if(row.selected&&!row.choice){explore=true;expand();}
            else pickRoute(row.id,row.dir,row.choice);
          },planTarget(plannedRide,ftp||rider?.cp));
        },".as-route-change");
        change.setAttribute("aria-haspopup","dialog");
        name.append(change);
      }else name.append(icon("chev",18));
      place.querySelector("small").after(name);
      const startChoices=[...routeFields.querySelectorAll("select")];
      routeSummary=startChoices.map(el=>el.selectedOptions[0]?.textContent).filter(Boolean).join(" · ");
      options.append(routeFields);
      const selectedRoute=routeInfo();
      if(ridePrefs&&selectedRoute){
        const {route,dir}=selectedRoute;
        const other=ridePrefs.favorites.filter(f=>f.route!==route||f.dir!==dir);
        const active=other.length!==ridePrefs.favorites.length;
        const full=!active&&other.length>=favoriteLimit;
        const description=full?"Remove a favourite to add another":active?"Remove favourite":"Add to favourites";
        const favorite=btn(icon("bookmark",20),()=>{
          if(full)return;
          const dialog=favorite.closest("dialog");
          const focused=document.activeElement===favorite;
          ridePrefs.update({favorites:active?other:[selectedRoute,...other]});
          redraw();
          if(focused)dialog?.querySelector(".as-favorite")?.focus({preventScroll:true});
        },".as-favorite");
        favorite.disabled=full;
        favorite.setAttribute("aria-pressed",String(active));
        favorite.setAttribute("aria-label",description);
        favorite.title=description;
        trip.append(favorite);
      }
      const record=book.records[courseKey(state)];
      if(record&&state.dir===1&&state.s<1&&!event&&(!ghost||ghost.label==="Personal best")){
        const vs=h("input",{type:"checkbox",checked:!!ghost,onchange:()=>{ghost=vs.checked?{...record,label:"Personal best"}:null;}});
        course.append(h("label.al-remember.ax-ghost",{},vs,ghost?.label||"Race personal best"," · "+duration(ghost?.seconds||record.seconds)));
      }else if(ghost)course.append(btn("Racing "+ghost.label+" · Remove",()=>{ghost=null;redraw();}));
      if(!state.gate&&route.climb && tour.mask && state.name!=="traverse")
        course.append(h("small",{},far(route.climb)+" to the first summit · "+display(100*route.list[0].gain/route.climb,1)+"% average"));
    }
    if(!paused){
      if(state.expedition)course.append(h("div.aj-note",{},h("b",{},(state.expedition.id==="grand"?"Grand Crossing":"High passes")+" · Stage "+state.expedition.stage+" / 16"),
        h("small",{},far(left(state))+" left · Save at any point to keep your place")));
      const scoutButton=btn([icon("ride",19),"3D preview"],()=>{stopScout();stopScout=scout(route);},".aj-scout-open");
      actions.append(scoutButton);
      if(guide)actions.append(guide);
    }
    if(state.homePlan&&!paused)course.append(timeSummary(state.homePlan,e=>{
      const control=e.currentTarget;
      const dialog=document.activeElement===control&&control.closest("dialog");
      delete state.homePlan;
      redraw();
      // This action removes its own button, not the chosen route.
      if(dialog)dialog.querySelector(".as-route-change")?.focus();
    }));
    course.append(details);
    if(event){
      const schedule=meet();block.append(schedule);
      requestAnimationFrame(()=>{if(schedule.isConnected)schedule.scrollIntoView({block:"nearest"});});
    }
    const environment=h("section.rr-panel.as-display",{},h("h3",{},icon("contrast"),"World & sound"),
      label("Lighting",select([["cycle","Day to night"],...Object.entries(lighting).map(([k,v])=>[k,v.name])],lightingMode,k=>{lightingMode=k;})),weatherPicker(),sounds.setup(),lockAlertSetting());
    const rideWith=select(state.stage!=null?[["race","Grand Tour"]]:event?[["friends","Event riders"]]:groupSelect().filter(([k])=>!offline||k!=="friends"),mode,k=>{mode=k;selected="";event=null;broadcast=false;redraw();});
    block.append(label("Ride with",rideWith));
    if((mode==="solo"||mode==="friends")&&!event&&state.stage==null&&!state.tt){
      const hint=h("small");
      const describe=()=>hint.textContent=density==="off"?"Ride on empty roads.":
        mode==="friends"?"Use the same density as your friends to see the same virtual riders and clubs.":
        "Cyclists and clubs ride both ways. Open Riders to join one, or just ride past.";
      (paused?block:options).append(label("Road riders",select(Object.entries(roadDensities),density,k=>{
        density=k;describe();
        try{localStorage.setItem("astra:road-riders",k);}catch{}
      })),hint);
      describe();
    }
    const graphics=h("section.rr-panel.ax-graphics",{},h("h3",{},icon("sliders"),"Graphics & display"),
      label("Season",select([["calendar","Seasonal snow line"],["summer","Summer"],["autumn","Autumn"],["winter","Winter"],["spring","Spring"]],season,k=>{season=k;})),
      label("Graphics",select([["auto","Adaptive"],["cinematic","Cinematic · up to 4K"],["ultra","Ultra"],["high","High"],["balanced","Balanced"],["performance","Performance"]],quality,k=>{quality=k;})),
      label("Frame target",select([["0",mac?"Adaptive · 60–120 fps":"Display refresh"],["60","60 fps"],["90","90 fps"],["120","120 fps"],...(mac?[["144","144 fps"],["165","165 fps"],["240","240 fps"]]:[])],String(rate),k=>rate=Number(k))));
    // WebGPU where the browser has it, else WebGL. The ride's 3D view is rebuilt on the new one.
    graphics.append(label("Renderer",select(Object.entries(rendererNames),rendererSetting(),k=>{
      try{localStorage.setItem("astra:renderer",k);}catch{}
      rebuild();
    })));
    graphics.append(
      label("Chase distance",select([["-0.4","Near"],["0","Standard"],["1.6","Far"]],String(chase.distance),v=>adjust("distance",+v))),
      label("Camera height",select([["-0.2","Low"],["0","Standard"],["0.62","High"]],String(chase.height),v=>adjust("height",+v))),
      label("Camera motion",select([["dynamic","Dynamic"],["steady","Comfort · level horizon"]],chase.comfort?"steady":"dynamic",v=>adjust("comfort",v==="steady"))));
    const instrumentFields=hud.map((value,i)=>select(gaugeChoices,value,v=>{
      if(v===hud[1-i])instrumentFields[1-i].value=hud[1-i]=hud[i];
      hud[i]=v;
      try{localStorage.setItem("astra:instruments",JSON.stringify(hud));}catch{}
    }));
    graphics.append(label("Centre left metric",instrumentFields[0]),label("Centre right metric",instrumentFields[1]));
    const texture=h("input",{type:"file",hidden:true,accept:".astraworld","aria-label":"Surface pack"});
    const ready=h("small",{role:"status"},ultraTexture?"2K surfaces ready":"");
    const metal=globalThis.webkit?.messageHandlers?.astra;
    async function install(load){
      ready.textContent="Preparing textures…";
      try{
        const bytes=await load();
        if(bytes.length!==2048*2048*4)throw Error();
        ultraTexture=bytes;quality="ultra";
        graphics.querySelectorAll("select")[1].value=quality;
        ready.textContent="2K surfaces ready · Ultra";
      }catch{ready.textContent="Couldn’t open the Astra surface pack.";}
    }
    texture.onchange=()=>{const file=texture.files[0];if(file)install(async()=>{
      if(file.size!==16777216)throw Error();
      return new Uint8Array(await file.arrayBuffer());
    });};
    graphics.append(texture,btn("Open 2K surface pack",()=>texture.click()));
    if(metal)graphics.append(btn("Generate in Metal",()=>install(async()=>{
      const data=atob(await metal.postMessage({action:"surface"})),rgba=new Uint8Array(data.length);
      for(let i=0;i<rgba.length;i++)rgba[i]=data.charCodeAt(i);
      return rgba;
    })));
    graphics.append(ready);
    if(mac){
      const s=window.astraCurrentDisplay;
      graphics.append(h("small",{},s?s.name+" · "+s.width+" × "+s.height+" · "+s.hz+" Hz":"Use the Ride menu to select a display or show live data."));
      graphics.append(label("Render resolution",select([["0","Adaptive"],["1080","Up to 1080p"],["1440","Up to 1440p"],["2160","Up to 4K"],["2880","Up to 5K"],["3384","Up to 6K"],["4320","Up to 8K"]],String(state.pixels||0),v=>state.pixels=Number(v))));
    }
    const displayPanel=h("div.as-group.as-split",{},environment,graphics);
    if(mode==="twin")block.append(twinSetup(forms,settings,paused,peers[0]));
    if(mode==="race")block.append(h("small",{},"Virtual field · "+category(book.rating)+" · "+(book.rating||1000)+" rating"));
    if(mode==="race"&&!paused&&state.stage==null&&!event)block.append(virtualFormat(state,book));
    if((mode==="race"||mode==="partner")&&!paused&&!(state.stage>0)){
      pace=pace||27;
      block.append(label("Field strength",select([["0","From saved efforts"],["135","Sport · 135 W"],["205","Club · 205 W"],["285","Elite · 285 W"]],
        String(settings.rivals||0),v=>settings.rivals=Number(v))));
    }
    const frames=h("input",{type:"checkbox",checked:showFPS,onchange:()=>showFPS=frames.checked});
    if(mode==="pace")block.append(label("Group speed",select([18,22,27,32,38].map(v=>[String(v),display(v*1000/scale)+" "+unit+"/h"]),String(pace),v=>{pace=Number(v);})));
    if(mode==="friends"){
      const stay=h("input",{type:"checkbox",checked:cohesion,onchange:()=>cohesion=stay.checked});
      if(!event||event.kind==="group")block.append(h("label.al-remember",{},stay,"Keep nearby riders together"));
      const live=h("input",{type:"checkbox",checked:broadcast,onchange:()=>broadcast=live.checked});
      block.append(h("label.al-remember",{},live,event?"Broadcast to event viewers":"Broadcast to mutual friends"),
        h("small",{},"Spectators see your virtual rider, speed, time and distance."+(track&&!track.key&&!track.continent&&!track.loop&&!track.earth?" Everyone needs the same GPX.":"")));
    }
    if(mode==="friends" && !paused&&!event){
      const empty=h("small",{role:"status"},"Checking friends…");
      const find=btn("Locate friend on map",()=>{
        const r=friendPins.find(r=>r.id===selected);
        if(!r)return;
        explore=true;expand();controls.focusAt(at(r));
        atlas.scrollIntoView({block:"nearest"});
      },".as-friend-locate");
      const note=h("small",{},"Start ride begins a 5-second countdown, then places you alongside your friend.");
      const rollIn=h("input",{type:"checkbox",checked:rollInOpt,onchange:()=>rollInOpt=rollIn.checked,
        "aria-describedby":"as-roll-help"});
      const rollOption=state.tt||state.stage!=null?null:h("div",{},
        h("label.al-remember.as-roll-option",{},rollIn,"10-second roll-in assist"),
        h("small",{id:"as-roll-help"},"Optional virtual pace help. No trainer commands or segment results."));
      const footer=h("div.as-friend-actions",{},find,note,rollOption);
      const box=h("div.al-list.as-friend-list");
      block.append(h("small",{},"Mutual Fitness + followers riding live see your virtual position and speed while you ride."),box,empty);
      const shown=new Map();
      const compass=["North","Northeast","East","Southeast","South","Southwest","West","Northwest"];
      let pins="";
      function set(el,text){
        if(el.textContent!==text)el.textContent=text;
      }
      const update=()=>{
        if(!current()||!group||!box.isConnected||document.hidden)return;
        const now=performance.now(),online=group.preview(now);
        const ids=new Set(online.map(r=>r.id));
        if(!ids.has(selected))selected="";
        for(const [id,nodes] of shown)if(!ids.has(id)){
          if(document.activeElement===nodes.button)rideWith.focus({preventScroll:true});
          nodes.button.remove();shown.delete(id);
        }
        empty.hidden=online.length>0;
        set(empty,online.length?"":group.message||"Waiting for a fresh update…");
        const byId=new Map();
        for(const r of online){
          byId.set(r.id,r);
          if(shown.has(r.id))continue;
          const name=h("strong"),pin=h("span.as-friend-pin",{"aria-hidden":"true"});
          const status=h("small"),pace=h("small"),sample=h("small"),action=h("b");
          const button=btn([h("span",{},h("span.as-friend-name",{},name,pin),status,pace,sample),action],
            ()=>{selected=r.id===selected?"":r.id;update();},".rr-sensor");
          shown.set(r.id,{button,name,pin,status,pace,sample,action});
          box.append(button);
        }
        friendPins=[...shown].map(([id,nodes],index)=>{
          const r=byId.get(id),seconds=Math.max(0,Math.floor((now-r.received+(r.sampleMs||0))/1000));
          const stale=seconds>=7,moving=r.speed>.5,here=id===selected,pin=index+1;
          const bearing=at(r);
          const direction=compass[(Math.round(Math.atan2(bearing.fx,-bearing.fz)*4/Math.PI)+8)%8];
          const gap=stale?null:roadGap(state,r);
          set(nodes.name,r.label);
          set(nodes.pin,String(pin));
          set(nodes.status,(stale?"Signal stale":moving?"Cycling now":"Live · stopped")+" · "+roads[r.edge].name);
          const speed=display(r.speed*3600/scale,1)+" "+unit+"/h";
          set(nodes.pace,(stale?"Last reported ":"")+speed+" · "+direction+"bound"+(gap==null?"":Math.abs(gap)<5?" · At your start":" · "+near(Math.abs(gap))+(gap>0?" ahead of start":" behind start")));
          set(nodes.sample,seconds<1?"Updated just now":"Updated "+seconds+"s ago");
          set(nodes.action,here?"Joining ✓":stale?"Check & join":"Ride together");
          if(nodes.button.getAttribute("aria-pressed")!==String(here))nodes.button.setAttribute("aria-pressed",String(here));
          nodes.button.dataset.fresh=stale?"stale":"live";
          return {...r,friendPin:pin,selected:here,stale};
        });
        if(footer.contains(document.activeElement)&&!selected)rideWith.focus({preventScroll:true});
        if(selected){
          if(!footer.isConnected)empty.after(footer);
        }else footer.remove();
        const signature=JSON.stringify(friendPins.map(({id,s,edge,dir,friendPin,selected,stale})=>[id,s,edge,dir,friendPin,selected,stale]));
        if(pins!==signature){
          pins=signature;
          if(!friendPins.length)zoom.removeAttribute("aria-description");
          mapView();
        }
      };
      if(sky==="live")block.append(h("small",{},"Changing weather uses the shared season and road conditions."));
      block.append(h("small",{},"When a friend is just ahead, open Race controls to hold their wheel. Steer or brake to release."));
      if(!track&&state.name==="free")block.append(clubHomes());
      group=liveGroup(owner,current,null,update,{course:track?.code});
      friendTimer=setInterval(update,1000);
    }
    const devices=h("div.as-group",{},...pairing);
    const quick=h("div.as-links");
    if(linked){
      const remote=h("input",{type:"checkbox",disabled:!companion,checked:phoneShift,onchange:()=>phoneShift=remote.checked});
      const share=h("input",{type:"checkbox",checked:companion,onchange:()=>{
        companion=share.checked;remote.disabled=!companion;
        if(!companion)remote.checked=phoneShift=false;
      }});
      const receiver=()=>btn([icon("device"),"Open Companion"],()=>openCompanion(owner,current,metric,accountLink));
      devices.append(h("section.rr-panel.as-companion",{},h("h3",{},icon("device"),"Companion"),
        h("label.al-remember",{},share,"Share directions and live readings"),
        h("small",{},astraAccount?"On your phone, sign in to astra.inflite.ai with the same Astra account and open Companion. Pair sensors on the ride screen.":"On your phone, open Fitness → Settings → Astra."),
        !mac&&h("div.as-links",{},receiver())));
      if(!offline){
        quick.append(btn([icon("pulse"),"Watch live"],()=>watch(),".al-watch"));
        if(!mac)quick.append(receiver());
      }
    }
    // During recovery the pairing panel can already be above the tabs.
    if(devices.children.length>1&&devices.querySelector(".as-devices"))devices.classList.add("as-split");
    graphics.append(h("label.al-remember",{},frames,"Show frame rate"));
    const status=btn([icon(connected?"wave":"bolt"),h("span",{},connected?connected+" connected":mac?"Mac Bluetooth":"Devices",
      h("small",{},hasSensor?"Sensor input":"Simulated watts won’t be saved")),icon("chev",17)],()=>selectArea("Devices"),".as-status");
    status.setAttribute("aria-label","Manage devices");
    status.querySelector("span").id="as-device-status";
    status.setAttribute("aria-describedby","as-device-status");
    const ride=h("div.as-group");
    if(paused){
      ride.append(paceSummary(),h("div.as-plan",{},block,...workout),status,quick);
    }else{
      const choices=h("div.as-plan.rr-panel.as-basics");
      // Choosing the route is the first decision in the Ride panel, beside the other choices.
      const change=trip.querySelector(".as-route-change"),saved=trip.querySelector(".as-favorite");
      if(change){
        const routeName=trip.querySelector(".as-place h3")?.textContent||"";
        choices.append(h("div.as-route-row",{},icon("pin"),
          h("span",{},"Route",h("small",{},routeName)),change,...(saved?[saved]:[])));
      }
      if(options.childElementCount)choices.append(setupSection("as-route-options","loop","Route options",routeSummary,options));
      // Keep the native pickers and their existing event, power and workout logic.
      for(const [panel,glyph] of [[block,"team"],[workout[0],"workout"]]){
        const field=panel?.querySelector(":scope > label.rr-field");
        if(!field)continue;
        field.classList.add("as-choice");
        field.firstElementChild.prepend(icon(glyph));
      }
      choices.append(block,...workout,status);
      ride.append(choices,actions);
      const challenges=h("div.as-group",{},deck({book,offline,launch:chooseCourse,btn,far,current,events:eventsPanel,board:leaderboard}));
      const more=h("div.rr-panel.as-more");
      if(state.stage==null&&!event){
        const imports=anywhere();
        const routes=h("div.as-group",{},imports);
        const desk=journeyDesk({book,track,metric,far,high,btn,prepare,current,page:journeyPage,select:key=>journeyPage=key,
          setTrack,depart:(source,journey)=>{
            mode="solo";cohesion=false;setTrack(source,journey);
          }});
        challenges.prepend(desk);
        if(linked){
          const handoff=btn([icon("device",22),h("span",{},"Route handoff",h("small",{},"Send or receive a route")),icon("chev",18)],()=>{
            const here=routeInfo();
            closeHandoff=openHandoff(owner,()=>current()&&handoff.isConnected,accountLink,metric,{
              selected:here&&{course:here.route,dir:here.dir},
              apply({course,dir}){
                const i=summits.findIndex(s=>s.key===course);
                setTrack(i>=0?summitCourse(i):continentRoutes.some(r=>r.id===course)?continentCourse(course):null);
                startPoint(track?"imported":course,dir);
                mode="solo";broadcast=cohesion=false;explore=true;
                redraw();selectArea("Ride");
              }
            });
          },".as-status");
          handoff.setAttribute("aria-label","Route handoff");
          handoff.setAttribute("aria-haspopup","dialog");
          routes.append(handoff);
        }
        more.append(setupSection("as-explore-earth","explore","Routes & GPX","Astra Earth, saved rides & imports",routes));
      }
      more.append(setupSection("as-challenges","medal",offline?"Challenges & tours":"Challenges & events",
        challenges.children.length>1?"Expeditions, races & career":"Climbs, tours & passport",challenges));
      ride.append(more);
      if(quick.childElementCount)ride.append(quick);
    }
    if(step!=null){area=step<2?"Garage":"Devices";fitOpen=step===0;}
    const garagePanel=garage();
    const studio=studioNav(course,[
      ["Ride","mountain",ride],["Garage","ride",garagePanel],["Devices","wave",devices],["Display","sliders",displayPanel]
    ],area,key=>area=key);
    selectArea=studio.select;
    return studio.root;
  }
  function sample(force=false,discontinuity=false){
    const run=state.attempt;
    const photo=mode==="race"&&!state.tt&&run?.valid&&run.length-state.metres<400&&(!run.finish||state.seconds-run.finish<6);
    const standing=state.stand>=.5,previous=replay.at(-1);
    // Sample a change of stance even if a short sprint falls between two
    // regular replay points. Old replays have no stance column.
    if(!force&&previous&&previous[9]===standing&&state.seconds-previous[0]<(photo?.4:2))return;
    // Keep near-line video samples bounded even if someone stops on the line.
    if(photo&&!run.finish&&replay.length>=64)replay[replay.length-64][8]=null;
    const shot=photo?peers.filter(r=>Math.abs(r.metres-state.metres)<120)
      .map(r=>[r.id,r.edge,r.s,r.dir,r.lane,r.speed,r.metres,r.kit,r.label,r.stand>=.5]):null;
    replay.push([state.seconds,state.edge,state.s,state.dir,state.speed,state.metres,state.lane,state.pick,shot,standing,...(discontinuity?[true]:[])]);
  }
  function review(ride,stats,averages,name,download,discard){
    area="Ride";
    replay=ride.replay||[];
    if(replay.length&&state.seconds>replay.at(-1)[0])sample(true);
    const peak=replay.reduce((a,p)=>!a||p[4]>a[4]?p:a,null);
    const trail=riddenPath(replay);
    // The full trace stays in the local replay. Saved activities need only
    // a small, unitless thumbnail. Private courses never get the social flag.
    ride.astraRoute=trail?.route;
    ride.astraRidden=saveAstraRidden(trail,!track?state.edge:null);
    ride.astraMap=!!trail&&(!track||publicJourney(track)||summits.some(s=>s.key===track.key&&s.code===track.code));
    let routeMap;
    if(trail){
      const canvas=h("canvas",{width:960,height:424,role:"img","aria-label":"Route ridden in Astra · "+roadName()+" · "+far(ride.distance)});
      if(canvas.getContext("2d")){
        drawMap(canvas,state,[],"review",{trail});
        routeMap=h("figure.as-ridden",{},canvas,
          h("figcaption",{},h("b",{},icon("explore",16),"Route ridden"),h("span",{},"Start"),h("span",{},"Finish")));
      }
    }
    const card=()=>downloadRideCard({backdrop:alpineBackdrop(false,1200,480),
      route:routeMap&&ride.astraMap?routeMap.firstChild:null,
      distance:display(ride.distance/scale,2)+" "+unit,
      detail:high(state.ascent)+" ascent  ·  "+duration(Math.floor(state.seconds)),
      peak:display(peak[4]*3600/scale,1)+" "+unit+"/h",trace:speedTrace(replay,peak)});
    const run=state.attempt;
    const podium=run?.finish&&mode==="race"?raceResult(state,peers).filter(r=>r.seconds):[];
    // Freeze-frame timing strip for a close sprint. The marker offsets are
    // interpolated crossing times, independent of the display's refresh rate.
    const strip=podium.length>1&&podium[1].seconds-podium[0].seconds<=1&&!state.tt?
      h("div.ax-photo",{},h("b",{},"Photo finish · first second"),
        podium.filter(r=>r.seconds-podium[0].seconds<=1).map(r=>{
          const gap=r.seconds-podium[0].seconds;
          return h("div",{vars:{"--gap":(gap*100)+"%"}},h("span",{},r.name),h("i"),h("span",{},"+"+Math.round(gap*1000)+" ms"));
        })):null;
    const line=podium.length?h("div.ax-finish",{},
      h("strong",{},(state.tt?"Time trial":"Finish line")+" · P"+(1+podium.findIndex(r=>!r.id))),
      podium.filter((r,i)=>i<3||!r.id).map(r=>h("div.ax-split",{},h("b",{},r.name),
        h("span",{},r===podium[0]?duration(r.seconds):"+"+(r.seconds-podium[0].seconds).toFixed(3)+" s"))),
      strip,
      !state.tt&&replay.length>1&&btn("Finish replay",()=>watch(replay,Math.max(0,run.finish-12))),
      h("small",{},"Virtual race · standings saved with your ride")):null;
    const fastest=peak&&h("span",{},icon("bolt",16),"Peak "+display(peak[4]*3600/scale,1)+" "+unit+"/h");
    const hasReplay=replay.length>1;
    const detail=h("section.rr-panel.al-review",{},
      h("h3",{},icon("sparkle"),"Highlights"),checkpoint(state,track,far),line,mode==="race"&&virtualFinish(state,peers),summitPhoto&&summitCard(summitPhoto,{high,duration}),
      mode==="twin"&&peers[0]&&h("strong",{},twinGap(state,peers[0],metric)),
      event&&finishReview(api,event),
      Object.entries(state.splits||{}).filter(([,s])=>s.seconds).map(([key,s])=>h("strong",{},key+" · "+s.seconds.toFixed(2)+" s")),
      state.attempt?.finish&&h("strong",{},"Course medal · "+duration(state.attempt.finish)),
      state.attempt?.peaks?.length>0&&h("small",{},"Summit · "+state.attempt.peaks.map(k=>titleOf(k)||k).join(" · ")),
      peak&&h("div.as-speed",{},
        h("div",{},h("b",{},"Speed"),fastest),
        hasReplay&&speedTrace(replay,peak),
        h("small",{},"Peak at "+(peak[0]<60?Math.floor(peak[0])+"s":duration(Math.floor(peak[0]))),hasReplay&&btn([icon("gauge",17),"Watch fastest section"],()=>watch(replay,Math.max(0,peak[0]-10))))),
      hasReplay&&h("div.as-links",{},
        btn([icon("loop",18),"Replay ride"],()=>watch(replay)),
        btn([icon("sparkle",18),"Highlight reel"],()=>watch(replay,0,true))),
      !peak&&h("small",{},"Replay unavailable for this ride."));
    // Save sits on its own beside the ride: the name, where it goes, then the other ways to keep it.
    const where=astraAccount?(mac?"Saves a FIT file on this Mac and clears this draft.":"Downloads a FIT file and clears this draft.")+" Choose Keep for later to finish on this device."
      :offline?"Saves a FIT file on this Mac. Virtual distance and elevation.":"Saved privately to your Fitness log. Virtual distance and elevation.";
    const keep=h("section.rr-panel.as-save",{},h("h3",{},"Save this ride"),h("p",{id:"as-fit-copy"},where),name);
    const exports=[peak&&btn([icon("download",18),h("span",{},"Download ride card"),icon("chev",16)],card),download].filter(Boolean);
    for(const b of exports)if(b===download)b.append(icon("chev",16));
    const started=new Date(ride.start||Date.now());
    const when=started.toLocaleDateString(undefined,{weekday:"long",day:"numeric",month:"short"})+" · "+started.toLocaleTimeString(undefined,{hour:"2-digit",minute:"2-digit"});
    // The ride's own name is the title; the pencil edits it in the save panel.
    const field=name.querySelector?.("input")||name;
    const head=finishHeading(banner("Ride complete · "+location(),field.value||roadName(),when+" · "+roadName()),
      field,roadName(),personalBests(run,book,duration));
    const climb=hasReplay&&elevationReplay(replay,t=>watch(replay,Math.max(0,t-2)),{heightAt:roadHeight,far,high});
    return finishLayout({head,stats,keep,exports,discard,panels:[routeMap&&h("section.rr-panel.as-map",{},routeMap),climb,detail,averages,
      analysisPanel(ride.analysis,hasReplay?t=>watch(replay,Math.max(0,t-2)):null),timeResult(state.homePlan,state.seconds)]});
  }
  function watch(recording,from=0,reel=false){
    closeWatch();
    const hadGroup=!!group;
    leave();
    // Read-only feed. No recorder, trainer, microphone or local presence.
    const dialog=h("dialog.al-theatre",{"aria-label":recording?"Astra replay":"Astra live"});
    let on=true,feed,raf,view,selectedId="",angle=reel?"auto":"chase",prior=0,lastUi=-Infinity,lastVoice=-Infinity;
    let cursor=from,playing=true,index=0,focus,others=[],oldList="",wasLive=false;
    const moments=recording?rideMoments(recording):[],cuts=reel?highlights(recording,moments):[];
    const buffer=recording?null:instantReplay();
    let rate=1,rewound=false,moment;
    const stage=h("div.ax-stage"),motion=new Map();
    let writer,url,shot,cut=0;
    const save=h("a",{hidden:true},"Download video");
    const record=btn("Export clip",()=>{
      if(writer){endClip();return;}
      if(url)URL.revokeObjectURL(url);save.hidden=true;
      try{
        writer=clipWriter();record.textContent="End clip";
        // A pause lets the rider choose an exact clip start. Only restart
        // a completed ride or a whole highlight reel from the beginning.
        if(cursor>=Number(seek.max)||reel){cursor=0;cut=0;motion.clear();}
        prior=0;lastUi=-Infinity;
        angle=camera.value="auto";playing=true;play.textContent="Pause replay";
        for(const o of camera.options)if(o.value==="map")o.disabled=true;
      }catch{record.textContent="Video unavailable";record.disabled=true;}
    });
    function endClip(){
      if(!writer)return;
      record.disabled=true;record.textContent="Preparing…";
      for(const o of camera.options)if(o.value==="map")o.disabled=false;
      writer.finish(blob=>{
        if(!on)return;
        record.textContent="Export clip";record.disabled=false;
        if(!blob){record.textContent="Try again";return;}
        url=URL.createObjectURL(blob);save.href=url;save.download="Astra-"+(reel?"highlights":"ride")+(blob.type.includes("mp4")?".mp4":".webm");save.hidden=false;
      });
      writer=null;
    }
    let video=h("canvas.al-video"),rain=weatherLayer(video);
    const board=h("div.al-standings"),caption=h("strong"),info=h("span");
    const empty=h("div.al-wait",{role:"status"},recording?"Loading replay…":"Rendering Astra…");
    const mapState={...state};
    const {zoom,tools,mapView,cart}=mapControls(mapState,()=>others);cart.theatre=true;
    // Follow the rider on imported courses too. A whole-route overview can
    // otherwise put the first and last kilometres underneath the controls.
    cart.level=track?1:3;
    const camera=select([["chase","Chase"],["auto","Director"],["wide","Wide"],["aerial","Aerial"],["heli","Helicopter"],["roadside","Roadside"],["map","Map"]],angle,v=>{
      angle=v;lastUi=-Infinity;
    });
    camera.setAttribute("aria-label","Spectator camera");
    const voice=h("input",{type:"checkbox"}),synth=window.speechSynthesis;
    const close=()=>{
      if(!on)return;
      on=false;writer?.finish();if(url)URL.revokeObjectURL(url);feed?.close();buffer?.clear();cancelAnimationFrame(raf);view?.destroy();rain.destroy();
      if(voice.checked)synth?.cancel();
      dialog.close();dialog.remove();document.removeEventListener("visibilitychange",hidden);
      closeWatch=()=>{};
    };
    const done=()=>{close();if(hadGroup&&current())redraw();};
    const hidden=()=>{if(document.hidden)done();};
    closeWatch=close;
    // TV mode: a watch-only big screen. Every control steps aside (inert); the leader and the groups on
    // the road read from the sofa. Escape, or Exit TV (shown on a pointer move or keyboard focus), leaves it.
    let tv=false,tvAngle=angle,tvWake=0;
    const tvLeader=h("strong"),tvStatus=h("span");
    const tvLead=h("div.at-tv-lead",{hidden:true},h("small",{},"Leader"),tvLeader,tvStatus);
    const tvGroups=h("ol.at-tv-groups",{"aria-label":"Groups on the road",hidden:true});
    const tvExit=btn([icon("x",20),"Exit TV"],()=>tvMode(false),".at-tv-exit");
    const tvButton=btn([icon("gallery",18),"TV"],()=>tvMode(true),".at-tv-on");
    tvButton.setAttribute("aria-label","TV mode");
    function tvMode(on){
      if(tv===on)return;
      tv=on;dialog.classList.toggle("at-tv",on);
      // The leader and groups appear with the next standings (tvBoard), never as empty panels in the lobby.
      tvExit.hidden=!on;tvLead.hidden=tvGroups.hidden=true;
      for(const el of [top,footer,board,tools,stage])el.inert=on;
      // The director's camera suits a sofa view, where the 3D view is available.
      if(on){tvAngle=angle;if(!camera.querySelector('[value="auto"]').disabled)angle=camera.value="auto";tvExit.focus({preventScroll:true});}
      else{angle=camera.value=tvAngle;dialog.classList.remove("at-tv-awake");tvButton.focus({preventScroll:true});}
      lastUi=-Infinity;
    }
    // A tap wakes Exit TV as a pointer move does: a touch screen sends no moves and has no Escape key.
    for(const stir of ["pointermove","pointerdown"])dialog.addEventListener(stir,()=>{
      if(!tv)return;
      dialog.classList.add("at-tv-awake");clearTimeout(tvWake);
      tvWake=setTimeout(()=>dialog.classList.remove("at-tv-awake"),2600);
    });
    tvExit.hidden=true;
    dialog.oncancel=e=>{e.preventDefault();if(tv)tvMode(false);else done();};
    document.addEventListener("visibilitychange",hidden);
    const exit=btn(icon("x",23),done,".as-exit");
    exit.setAttribute("aria-label","Close");
    const heading=h("b",{},icon(recording?"loop":"pulse",20),recording?"Astra replay":"Astra live");
    const top=h("header",{},heading,
      camera,synth&&h("label",{},voice,"Commentary"));
    if(recording&&globalThis.MediaRecorder&&video.captureStream)top.append(record,save);
    if(!recording)top.append(tvButton);
    top.append(exit);
    const message=h("h2",{role:"status"},"Looking for live rides…");
    const hint=h("p");
    function connect(){
      feed?.close();buffer?.clear();
      feed=liveGroup(owner,()=>on&&current(),null,()=>{
        lastUi=-Infinity;
        if(on&&!raf)raf=requestAnimationFrame(animate);
      },{course:track?.code,watch:true,room:event?.id});
    }
    const retry=btn("Try again",()=>{retry.hidden=true;message.textContent="Connecting…";connect();});
    const lobby=h("div.as-lobby",{hidden:!!recording},h("div",{},
      h("div.as-signal",{},icon("pulse",34)),message,hint,
      retry,btn([icon("back",17),"Back to ride"],done)));
    if(!recording){
      lobby.prepend(alpineBackdrop(false,innerWidth,innerHeight));
      dialog.classList.add("as-waiting");
      retry.hidden=empty.hidden=true;
    }
    const footer=h("footer",{},caption,info);
    dialog.append(video,zoom,tools,empty,top,lobby,stage,board,footer,tvLead,tvGroups,tvExit);
    document.body.append(dialog);dialog.showModal();
    let seek,play,rewind,chapter;
    if(recording){
      footer.className="at-playback";
      seek=h("input",{type:"range",min:0,max:recording.at(-1)[0],step:.1,value:from,"aria-label":"Replay time"});
      const jump=time=>{
        cursor=time;cut=Math.max(0,cuts.findIndex(w=>w[1]>=cursor));lastUi=-Infinity;motion.clear();
        if(voice.checked)synth?.cancel();
      };
      seek.oninput=()=>jump(seek.valueAsNumber);
      play=btn("Pause replay",()=>{
        if(cursor>=Number(seek.max))jump(0);
        playing=!playing;play.textContent=playing?"Pause replay":"Play replay";
        if(!playing){
          endClip();
          if(voice.checked)synth?.cancel();
        }
      });
      chapter=select([["","Moments"],...moments.map((m,i)=>[String(i),m.label+" · "+duration(m.time)])],"",v=>{
        if(!v)return;
        const m=moments[Number(v)];
        if(cursor>=Number(seek.max)){playing=true;play.textContent="Pause replay";}
        jump(Math.max(0,m.time-(playing?m.label==="Finish"?5:2:0)));
        chapter.value="";
      });
      chapter.setAttribute("aria-label","Ride moments");
      const speed=select([["0.5","0.5×"],["1","1×"],["1.5","1.5×"],["2","2×"]],"1",v=>rate=Number(v));
      speed.setAttribute("aria-label","Playback speed");
      footer.append(play,seek,chapter,speed);
    }else{
      footer.className="at-broadcast";
      rewind=btn("Replay",()=>{
        if(buffer.playing)buffer.clear();
        else buffer.rewind(performance.now());
        lastUi=-Infinity;
      });
      rewind.disabled=true;
      footer.append(rewind);
      connect();
    }
    function playback(dt){
      cursor=Math.min(Number(seek.max),cursor+(playing?dt:0));
      if(reel&&playing&&cut<cuts.length-1&&cursor>=cuts[cut][1]){cursor=cuts[++cut][0];motion.clear();}
      if(reel&&playing&&cuts[cut]&&cursor<cuts[cut][0])cursor=cuts[cut][0];
      if(cursor===Number(seek.max)){endClip();playing=false;play.textContent="Play replay";}
      moment=cursor>=Number(seek.max)?moments.at(-1):
        moments.find(m=>cursor>=m.time-(m.label==="Finish"?5:2)&&cursor<m.time+3);
      while(index>0&&recording[index][0]>cursor)index--;
      while(index<recording.length-1&&recording[index+1][0]<=cursor)index++;
      const a=recording[index],b=recording[index+1]||a;
      const [t,edge,s,dir,speed,distance,lane,pick]=a;
      const portion=clamp((cursor-t)/Math.max(.001,b[0]-t));
      const ds=b[5]-distance;
      const rivals=(a[8]||[]).map(([id,edge,s,dir,lane,speed,metres,kit,label,standing])=>{
        const next=b[8]?.find(r=>r[0]===id);
        const delta=next?next[6]-metres:0;
        return replayTravel({id,edge,s,dir,kit,label,standing,name:state.name,speed,lane:lane+((next?.[4]??lane)-lane)*portion,
          broadcast:{metres:metres+delta*portion,seconds:cursor}},next,delta,portion);
      });
      return [replayTravel({...state,id:"replay",edge,s,dir,pick,lane:lane+(b[6]-lane)*portion,speed:speed+(b[4]-speed)*portion,
        stand:undefined,standing:a[9],label:"You",broadcast:{metres:distance+ds*portion,seconds:cursor}},b,ds,portion),...rivals];
    }
    function readout(rider){
      const seconds=Math.floor(rider.broadcast.seconds);
      return far(rider.broadcast.metres)+" · "+display(rider.speed*3600/scale,1)+" "+unit+"/h · "+Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
    }
    function update(riders,now){
      const sorted=riders.slice().sort((a,b)=>b.broadcast.metres-a.broadcast.metres);
      const signature=sorted.map(r=>r.id+":"+r.label).join("|");
      if(signature!==oldList){
        oldList=signature;
        // Overtakes glide: rows keep rank order and slide from where they were.
        const held=board.contains(document.activeElement)&&document.activeElement.dataset.key;
        flipRows(board,!recording&&sorted.length?[h("b",{},"Distance · est. gap"),...sorted.map(r=>{
          const row=btn([h("span",{},r.label),h("b")],()=>{selectedId=r.id;lastUi=-Infinity;});
          row.dataset.key=r.id;
          return row;
        })]:[]);
        if(held)[...board.children].find(b=>b.dataset.key===held)?.focus({preventScroll:true});
      }
      if(!recording)sorted.forEach((r,i)=>{
        const row=board.children[i+1],gap=sorted[0].broadcast.metres-r.broadcast.metres;
        row.setAttribute("aria-pressed",String(focus.id===r.id));
        row.lastChild.textContent=i&&r.speed>1?"~+"+Math.round(gap/r.speed)+" s":far(r.broadcast.metres);
      });
      if(tv)tvBoard(sorted);
      if(!focus){stage.textContent="";return;}
      stage.textContent=angle==="map"?"":moment?.label||shot?.caption||"";
      if(rewind){
        rewind.disabled=!rewound&&buffer.seconds<2;
        rewind.textContent=rewound?"Go live":rewind.disabled?"Replay":"Replay "+buffer.seconds+"s";
      }
      if(seek){
        seek.value=cursor;
        seek.setAttribute("aria-valuetext",duration(cursor));
        const title=moment?.label||"Moments";
        if(chapter.options[0].text!==title)chapter.options[0].text=title;
      }
      caption.textContent=focus.label+" · "+roads[focus.edge].name;
      info.textContent=readout(focus);
      if(playing&&voice.checked&&now-lastVoice>20000&&!synth.speaking){
        lastVoice=now;
        const speed=display(focus.speed*3600/scale,1);
        const grade=Math.round(100*at(focus).grade);
        synth.speak(new SpeechSynthesisUtterance((shot?.leader?shot.caption+". ":"")+focus.label+" on "+roads[focus.edge].name+". "+
          (grade>1?"Climbing at "+grade+" percent. ":grade< -1?"Descending. ":"")+
          speed+(metric?" kilometres":" miles")+" per hour."));
      }
    }
    function tvBoard(sorted){
      const leader=sorted[0];
      tvLead.hidden=!leader;
      if(leader){
        tvLeader.textContent=leader.label;
        tvStatus.textContent=roads[leader.edge].name+" · "+readout(leader);
      }
      const groups=raceGroups(sorted.map(r=>({id:r.id,label:r.label,metres:r.broadcast.metres,speed:r.speed})));
      tvGroups.hidden=!groups.length;
      tvGroups.replaceChildren(...groups.map(g=>{
        const names=g.riders.slice(0,4).map(r=>r.label).join(", ")+(g.riders.length>4?" +"+(g.riders.length-4):"");
        return h("li",{"data-group":g.name.split(" ")[0].toLowerCase()},
          h("b",{},g.name,h("span",{},g.riders.length===1?"1 rider":g.riders.length+" riders")),
          h("strong",{},g.seconds?"+"+g.seconds+" s":g.gap?"+"+Math.round(g.gap)+" m":"Leads"),
          h("small",{},names));
      }));
    }
    const reduced=matchMedia("(prefers-reduced-motion: reduce)");
    const follow=riderMotion(),measure=displayBudget();
    function animate(now){
      if(!current()||!on)return close();
      const budget=measure(now);
      const dt=prior?clamp((now-prior)/1000,0,.5)*rate:0;
      prior=now;
      const riders=recording?playback(dt):buffer.sample(follow(feed.all(now),now),now);
      if(buffer&&rewound!==buffer.playing){
        rewound=buffer.playing;lastUi=-Infinity;motion.clear();
        if(voice.checked)synth?.cancel();
        heading.replaceChildren(icon(rewound?"loop":"pulse",20),rewound?"Instant replay":"Astra live");
      }
      focus=riders.find(r=>r.id===selectedId)||riders[0];
      others=riders.filter(q=>q!==focus);
      if(!focus){
        if(wasLive){
          if(voice.checked)synth?.cancel();
          selectedId="";shot=null;
          view?.destroy();view=null;motion.clear();wasLive=false;
          const fresh=video.cloneNode(false);video.replaceWith(fresh);rain.destroy();
          video=fresh;delete video.dataset.ready;delete zoom.dataset.ready;video.hidden=true;rain=weatherLayer(video);
        }
        empty.hidden=zoom.hidden=tools.hidden=true;rain.draw(now,{},true);
        caption.textContent=info.textContent="";
        const idle=feed.message==="No friends riding yet"||feed.message==="No other event riders nearby"||!feed.message;
        const connecting=["Connecting…","Reconnecting…"].includes(feed.message);
        lobby.hidden=false;dialog.classList.add("as-waiting");
        retry.hidden=idle||connecting;
        const next=idle?(event?"No event riders live yet":track?"No friends live on this course":"No live rides yet"):feed.message;
        if(message.textContent!==next){
          message.textContent=next;
          hint.textContent=idle?(event?"The broadcast will open here when a rider goes live.":
            "When a mutual friend broadcasts"+(track?" on this course":"")+", their ride will open here automatically."):
            connecting?"Checking for broadcasts.":"Check your connection or return to your ride.";
        }
        update([],now);
        // The presence callback wakes the renderer. An empty theatre has
        // no camera, standings or animation to update between polls.
        raf=0;prior=0;return;
      }else{
        if(!lobby.hidden){dialog.classList.remove("as-waiting");lobby.hidden=true;}
        const sceneTime=recording?cursor:now/1000;
        shot=director(focus,others,sceneTime);
        if(angle==="auto"&&shot.leader&&!moment&&!reduced.matches&&Math.floor(sceneTime/8)%2===1){
          focus=shot.leader;others=riders.filter(q=>q!==focus);
        }
        if(!riders.some(r=>r.id===selectedId))selectedId=riders[0].id;
        wasLive=true;empty.hidden=angle==="map"||!!video.dataset.ready;
        if(!empty.hidden&&empty.textContent==="Loading replay…")empty.textContent="Rendering Astra…";
        video.hidden=angle==="map";zoom.hidden=tools.hidden=!video.hidden;
        if(angle==="map"){
          if(motion.size)motion.clear();
          rain.draw(now,{},true);record.disabled=true;
          if(now-lastUi>240||!zoom.dataset.ready){Object.assign(mapState,focus);mapView();zoom.dataset.ready="true";}
        }else{
          try{
            if(!view)view=createScene(video,quality==="ultra"||quality==="cinematic"?ultraTexture:null,fresh=>{
              rain.destroy();video=fresh;rain=weatherLayer(video);
            });
            if(!writer&&record.textContent==="Export clip")record.disabled=false;
            for(const r of riders){
              if(!motion.has(r.id))motion.set(r.id,{angle:0,rpm:0,spin:0,tuck:0,stand:r.standing?1:0});
              r.pose=riderPose(motion.get(r.id),playing?dt:0,r,reduced.matches);
            }
            retainRiders(motion,riders);
            focus.camera=angle==="auto"?(reduced.matches?"chase":moment?.camera||shot.camera):angle;focus.quality=quality;focus.season=season;focus.conditions??=conditions(focus.scene?.weather||"live",null,at(focus).y,Date.now(),focus);
            rain.draw(now,focus,reduced.matches);
            if(view.render(focus,others,recording?lightingMode:focus.scene?.light||"cycle",now,"hoods",budget,reduced.matches)&&!video.dataset.ready)
              video.dataset.ready="true";
            if(writer)try{
              const title=moment?.label||(focus.edge===IMPORTED?"Ride":roads[focus.edge].name);
              writer.draw(video,now,title+"    ·    "+readout(focus),cursor/Number(seek.max));
            }catch{endClip();}
          }catch{
            endClip();record.hidden=true;
            view?.destroy();view=null;angle=camera.value="map";lastUi=-Infinity;
            for(const opt of camera.options)opt.disabled=opt.value!=="map";
          }
        }
      }
      if(now-lastUi>240){update(riders,now);lastUi=now;}
      raf=requestAnimationFrame(animate);
    }
    raf=requestAnimationFrame(animate);
  }
  function broadcastState(){
    if(!broadcast||mode!=="friends"){state.broadcast=null;state.scene=null;return;}
    const {wet,snow}=state.conditions;
    // Never broadcast a forecast, precise wind or location. Send only
    // visual presets so the spectator sees the same light and precipitation.
    state.scene={light:lightingMode,weather:sky==="forecast"?snow?"snow":wet?"rain":"clear":sky==="thunder"?"rain":sky};
    state.broadcast={metres:Math.round(state.metres),seconds:Math.floor(state.seconds)};
  }
  function resetHandling(){
    state.stand=state.tuck=state.sprintHold=0;
    state.brakeHold=0;state.autoBraking=false;
    state.draft=state.draftWatts=state.draftSaving=0;
    state.climbCycle=null;
  }
  function saveMeasurements(){
    if(!remember)return;
    const changed={};
    for(const k of ["weight","heightCm"])if(settings[k]&&settings[k]!==known[k])changed[k]=known[k]=settings[k];
    if(Object.keys(changed).length)saveNumbers(changed);
  }
  function friendStart(){
    if(mode!=="friends"||event||!selected||!group)return null;
    const id=selected,source=group;
    const active=()=>current()&&mode==="friends"&&!event&&group===source&&selected===id;
    return {name:source.all().find(r=>r.id===id)?.label||"your friend",active,async land(abort){
      if(!active())return null;
      const place=await source.freshFriend(id,abort);
      return active()&&place?{...place,rollIn:rollInOpt}:null;
    }};
  }
  const currentFriend=(now=performance.now())=>friendRide&&group?.all(now).find(row=>
    row.id===friendRide.id&&now-row.received<=3500);
  function gapToFriend(friend){
    return friend&&roadGap(state,friend);
  }
  function offerRejoin(){
    if(!active||mode!=="friends"||event||state.tt||state.closedRoad||state.stage!=null||!friendRide)return null;
    const friend=currentFriend(),gap=gapToFriend(friend);
    if(!friend||gap!=null&&Math.abs(gap)<20)return null;
    const source=group,target=friendRide;
    const valid=()=>current()&&active&&mode==="friends"&&!event&&group===source&&friendRide===target&&!document.hidden;
    return {name:friend.label||target.name,active:valid,async land(abort){
      if(!valid())return null;
      const place=await source.freshFriend(target.id,abort);
      return valid()?place:null;
    },place(landing){
      if(!valid()||!landing||landing.id!==target.id)return false;
      sample(true);
      wheel?.release();traffic?.leave();
      Object.assign(state,{edge:landing.edge,s:landing.s,dir:landing.dir,pick:landing.pick,
        lane:(landing.lane??1.41)>1.6?.68:2.52,speed:state.brake?0:landing.speed});
      delete state.targetLane;
      resetHandling();
      state.attempt.assisted=true;
      state.attempt.valid=state.attempt.roadStart=false;
      ghostBase=null;
      returning?.update();
      // No time/distance added for the jump. Leave an explicit trace break.
      sample(true,true);
      rollInUntil=target.rollIn&&!state.brake&&landing.speed>.5?performance.now()+10000:0;
      splitNotice="Rejoined "+target.name;
      refresh();
      return true;
    }};
  }
  function start(ride,hasSensor,landing) {
    area="Ride";explore=false;
    endPreview();closeGarage();stopEvent();
    if(state.stage!=null||event&&event.kind!=="group"){settings.equal=true;measurements();cohesion=false;}
    if(event?.kind==="relay"&&event.leg===1&&!ride.world)travel(state,distanceOf(event.course)/2);
    rollInUntil=0;
    if(mode!=="friends"||event||!ride.world)friendRide=null;
    if(landing&&!ride.world){
      friendRide={id:landing.id,name:landing.label||"your friend",rollIn:landing.rollIn&&!state.tt&&state.stage==null};
      if(friendRide.rollIn&&landing.speed>.5)rollInUntil=performance.now()+10000;
      state={...spawn(track?"imported":"free",landing.dir),edge:landing.edge,s:landing.s,pick:landing.pick,
        lane:(landing.lane??1.41)>1.6?.68:2.52};
    }
    selected="";
    leave();
    state.surface=track?.surface;state.outfit=kit.slice();state.style=visibleStyle(style);
    if(state.stage>0){
      const {leaders}=tourTable(book.tour);
      for(const [key,r] of Object.entries(leaders))if(r?.id===0){state.outfit[0]=jerseys[key][1];delete state.style.primary;delete state.style.secondary;break;}
    }
    state.lane??=1.41;state.brake=false;delete state.targetLane;
    state.metres??=ride.distance||0;state.seconds??=ride.s?.t?.at(-1)||0;
    // Starting or resuming sets off from rest. A U-turn changes heading
    // at the current speed, then normal forces apply in the new direction.
    state.speed=landing?clamp(landing.speed,0,35):0;
    resetHandling();manual=!hasSensor;
    analyse=rideAnalysis(ride,rider.cp,manual);
    saveMeasurements();
    ride.track=recoveryCourse(track);ride.sky=sky;replay=ride.replay??=[];
    state.light=lightingMode;
    state.closedRoad=!!event||state.stage!=null||mode==="race";
    state.calendar=season==="calendar";
    state.season=state.calendar?calendarSeason():season;state.quality=quality;state.rate=rate;
    state.chase={...chase};
    state.cp=rider.cp;state.parts=rider.parts;
    climate(0);
    returning=guideRide(state,rider);
    raceSetup(state,event,manual);
    if(mode!=="race"||state.stage!=null||event)delete state.virtualFormat;
    state.attempt??=beginAttempt(state);
    if(event)state.progress??=0;
    if(event?.kind==="relay"){state.attempt.valid=false;state.attempt.roadStart=false;}
    if(ghost&&state.attempt.valid)ghostBase=ghostOrigin(state);
    else ghostBase=null;
    if(landing){
      state.attempt.assisted=true;
      state.attempt.valid=state.attempt.roadStart=false;
      ghostBase=null;
    }
    if(cohesion&&mode==="friends")state.attempt.assisted=true;
    broadcastState();
    sample();
    ride.physics={...settings};
    ride.lighting=lightingMode;
    ride.world=state;active=true;clock=performance.now();
    if(mode==="friends"){
      // A hidden or covered window keeps recording, so it keeps its place
      // among friends too. Only pausing or leaving the ride ends presence.
      group=liveGroup(owner,()=>current() && active,()=>state,()=>refresh(),{course:track?.code,room:event?.id,meet:()=>meetup?.point,sampledAt:()=>clock});
    }
    const same=ride.mode===mode;
    // Freeze this local population over a pause. Keep it out of ride.bunch,
    // which is checkpointed and used for race results and the digital twin.
    const virtual=(mode==="solo"||mode==="friends")&&!state.closedRoad&&!state.tt;
    traffic=!virtual?null:same&&mode==="solo"&&!traffic?.shared&&traffic?.density===density?traffic:
      livingRoads(state,density,{history:encounters,now:mode==="friends"?()=>group?.session?group.utc()/1000:null:null});
    ride.mode=mode==="friends"?"solo":mode;
    peers=[];
    if(mode==="twin"){
      peers=same&&ride.bunch?.[0]?.id==="twin"?ride.bunch:[spawnTwin(state,rider,forms,settings)];
      ride.bunch=peers;
    }else if(mode==="race"||mode==="partner"){
      state.strength=state.strength||settings.rivals||book.effort||ftp||175;
      peers=same&&ride.bunch?.length?ride.bunch:field(state,state.strength,mode==="race"?20:1,book);
      ride.bunch=peers;
    }else delete ride.bunch;
    if(mode==="pace"){
      pack=ride.pack=same&&ride.pack||{edge:state.edge,name:state.name,s:state.s,dir:state.dir,pick:state.pick,speed:state.speed};
      rollout=pack.rollout||0;
      peers=paceGroup(pack,rollout,state.conditions);
    }
  }
  // The recorder and the between-tick preview need the same draft model.
  // Ghosts are visual only and time trials never provide a slipstream.
  function drafting(start){
    if(state.tt)return [];
    if(mode==="friends")return elapsed=>{
      const live=group?.all(start+1000*elapsed)||[];
      if(!traffic?.partner)return live;
      // Friends are already forecast at this instant. Project only the
      // selected virtual wheels through this physics substep.
      for(const r of traffic.shelter){
        const gap=roadGap(state,r);
        if(gap!=null&&gap>=-elapsed*r.speed&&gap<18)live.push(elapsed?travel({...r},r.speed*elapsed):r);
      }
      return live;
    };
    if(mode==="race"&&state.virtualFormat==="team")return peers.filter(r=>!r.finish&&r.team===0);
    if(traffic?.partner)return traffic.shelter;
    return peers;
  }
  function step(dt,values,now=performance.now(),powerWindow,trainer){
    // At the start of integration both wheels are still at the previous
    // tick. Never compare a friend's current forecast with our old position.
    wheel?.step(now);
    clock=now;
    state.virtualGear=values.gear;
    input={pwr:values.pwr,spd:values.spd,cad:values.cad,hr:values.hr};
    climate(dt);
    const approach=roads[state.edge];
    const oldS=state.s,oldDir=state.dir;
    const riderAtStart=mode==="race"||mode==="partner"||mode==="twin"?{...state}:null;
    // Use integrated work for the completed interval and the last live
    // reading for the preview ahead. Never reuse the mean as the next input.
    const effortInput=powerWindow&&!manual?{...input,pwr:powerWindow.watts}:input;
    const startWork=state.joules||0;
    const paired=traffic?.partner;
    const prior=paired&&{edge:state.edge,s:state.s,dir:state.dir,pick:state.pick,name:state.name,
      lane:state.lane,speed:state.speed,stand:state.stand,tuck:state.tuck};
    if(rollInUntil){
      const friend=currentFriend(clock-dt*1000),gap=gapToFriend(friend);
      if(now>=rollInUntil||state.brake||state.autoBraking||wheel?.active||
         friend&&(friend.speed<=.5||gap==null||Math.abs(gap)>50)){
        rollInUntil=0;
      }else if(friend&&dt>0&&dt<=.7&&gap>=-2){
        // A small virtual acceleration, not a watt or resistance command.
        // Never brake the rider or pull them toward a distant/stale sample.
        const target=Math.min(35,friend.speed+clamp((gap-2)*.25,-.3,.8));
        state.speed+=clamp(target-state.speed,0,1.6*dt);
      }
    }
    const metres=rideStep(state,dt,{input:effortInput,rider,manual:manual?watts:0,effort:manual?watts:input.pwr,
      conditions:state.conditions,peers:drafting(clock-dt*1000)});
    traffic?.step(dt,prior);
    if(paired&&!traffic.partner)splitNotice=paired.club?"Split from "+paired.clubName:paired.label+" left your ride";
    const friends=mode==="friends"?group?.all(clock)||[]:null;
    if(cohesion&&friends&&!wheel?.active&&(!event||event.kind==="group"))regroup(state,friends,dt);
    state.seconds+=dt;state.metres+=metres;
    if(track?.continent)markJourney(state,oldS,oldDir,metres,approach.length,track.continent);
    if(event)raceProgress(state,event,manual,input,powerWindow?.age,powerWindow?.firstAge);
    if(!state.attempt.assisted)trackAttempt(state.attempt,state,oldS,oldDir,dt,metres);
    if(crossesSummit(approach,oldS,oldDir,metres)){
      shutter={name:approach.name,height:at({...state,edge:approach.id,s:approach.climb,dir:1}).y,seconds:state.seconds};
    }
    if(mode==="twin")stepTwin(peers[0],riderAtStart,dt,state.conditions,state.attempt.length);
    else if(riderAtStart)raceStep(peers,state,dt,state.conditions,state.attempt.length,riderAtStart);
    if(state.broadcast)broadcastState();
    // Match the local crank animation. Wheel speed alone cannot tell us
    // whether the rider is pedalling, so let older/unknown poses infer it.
    const crank=manual?watts:input.cad??input.pwr;
    group?.tick(manual?watts:input.pwr,crank==null?undefined:crank===0);
    // Score only measured power or explicitly simulated efforts. Wheel and
    // cadence estimates can move the bike but never qualify as an attack.
    const power=manual&&dt>0?(state.joules-startWork)/dt:effortInput.pwr;
    returning?.step(dt,power,approach.id,metres);
    analyse(state,dt,power,friends??(traffic?.partner?traffic.shelter:peers),group?.health(clock),trainer);
    sample();
    rollout+=dt;
    if(mode==="pace"){
      pack.rollout=rollout;
      const road=at(pack),desired=Math.min(road.limit,pace/3.6*clamp(1-4*road.grade,.42,1.61));
      const start=Math.min(desired,state.speed+.1);
      const target=start+(desired-start)*clamp((rollout-12)/10);
      const old=pack.speed;
      pack.speed+=clamp(target-pack.speed,-2*dt,2.7*dt);
      if(dt<=5)travel(pack,(old+pack.speed)*.5*dt);
      peers=paceGroup(pack,rollout,state.conditions);
    }
    values.spd=state.speed;
    values.ele=at(state).y;
    return metres;
  }

  function mount(host,{pause,flush,lap,adjust,shift,release,hasPlan,control,gearing,gamepad,rejoin,buttons}){
    stopDraw(); cancelAnimationFrame(frame);
    scene?.destroy();scene=null;
    // Pausing settles the ride before the pause card: the road slows to a
    // stop, the view softens and the bar steps down, then the ride pauses.
    // Resuming springs back. Reduced motion, a hidden page and automated
    // browsers (which read the paused state straight away) pause at once.
    const halt=pause,hushed=()=>navigator.webdriver||matchMedia("(prefers-reduced-motion: reduce)").matches;
    let settling=null;
    pause=halt&&settledPause({halt,flush,calm:()=>!active||!panel.isConnected||lost||document.hidden||hushed(),
      begin(dur){
        const at=performance.now();
        settling={at,held:clamp((at-clock)/1000,0,.6),state:{...state},dur};
        panel.classList.add("al-settling");
      },
      end(){
        if(active&&panel.isConnected)halt();
        if(panel.isConnected){settling=null;panel.classList.remove("al-settling");}
      }});
    let canvas=h("canvas.al-road",{"aria-label":"Third-person ride through Astra"});
    const panel=h("div.al-hud");
    let rain=weatherLayer(canvas);
    const map=h("canvas",{width:382,height:254,role:"img","aria-label":"Your position"});
    const art=h("canvas.al-profile",{width:660,height:82,role:"img","aria-label":"Elevation over the next kilometre"});
    const gradient=h("b.al-grade");
    const {zoom,tools,cart,mapView,reset}=mapControls(state,()=>nearby(clock,true));
    cart.metric=metric;
    const flipMap=()=>{
      tools.hidden=zoom.hidden=!zoom.hidden;
      panel.classList.toggle("al-reading",!zoom.hidden);
      names.hidden=!zoom.hidden&&!desktop.wide.matches;
      mapBtn.setAttribute("aria-expanded",String(!zoom.hidden));
      mapView();
      place();
    };
    // The round map grows into the route map (and back) as one View
    // Transition where the browser has them: the map, junction chooser and
    // settings glide to their new places while the 3D view carries on live.
    // Automated browsers swap at once, as they read the new state straight away.
    const toggleMap=()=>{
      if(lost){reset.click();return;}
      const calm=matchMedia("(prefers-reduced-motion: reduce)").matches;
      if(!document.startViewTransition||calm||navigator.webdriver||document.hidden){flipMap();return;}
      panel.classList.add("al-morph");
      try{
        const t=document.startViewTransition(flipMap);
        t.finished.finally(()=>panel.classList.remove("al-morph"));
      }catch{panel.classList.remove("al-morph");flipMap();}
    };
    const mapBtn=btn([map,gradient],toggleMap,".al-map");
    mapBtn.setAttribute("aria-label","Toggle route map");
    mapBtn.setAttribute("aria-expanded","false");
    // One glass instrument bar: power centred, cadence and speed to its
    // left, heart and time to its right; the two chosen centre metrics
    // join at the ends when the screen has room.
    const data={};
    const choice=key=>gaugeChoices.find(([k])=>k===key);
    const bar=hudBar([
      {k:hud[0],label:choice(hud[0])[1],unit:choice(hud[0])[2],wide:true},
      {k:"speed",label:"Speed",unit:unit+"/h"},
      {k:"cad",label:"Cadence",unit:"rpm",meter:"band",band:[CAD_LOW,CAD_HIGH]},
      {k:"power",label:"Power",unit:"W",main:true,meter:"zones"},
      {k:"hr",label:"Heart",unit:"bpm",meter:"zones"},
      {k:"time",label:"Time"},
      {k:hud[1],label:choice(hud[1])[1],unit:choice(hud[1])[2],wide:true}
    ]);
    // Readouts roll their digits: write and read them through the bar.
    for(const k of ["speed","cad","power","hr","time",...hud])data[k]={get textContent(){return bar.text(k);},set textContent(v){bar.set(k,v);}};
    bar.part("power").cell.classList.add("al-power");
    const heartScale=known?.lthr>=100&&known.lthr<=220?known.lthr:null;
    if(!heartScale)bar.part("hr").cell.querySelector(".rh-meter").hidden=true;
    const insight=pulses(panel,{glow:bar.glow});
    // The effort ring and live gear badge are retired: the power zone
    // meter shows effort and gears are automatic. Kept detached for state.
    const ring=h("span.al-effort",{role:"img"});
    const gearLiveNumber=h("b",{text:"6"});
    const gearLive=h("span.al-gear-live",{hidden:true},gearLiveNumber);
    // Only announce link changes. Frame rate, control targets and stale age
    // can update on every refresh and belong outside the live region.
    const linkStatus=h("span",{role:"status","aria-atomic":"true"}),sourceInfo=h("span");
    const source=h("span.al-source",{},linkStatus,sourceInfo);
    const gauges=instruments(),draft=draftReadout();
    const sensors=h("section.al-card.al-sensors",{},source,gauges.history,gauges.split,draft.el);
    // A simulated ride may still have a heart strap. Once a reading has
    // arrived, keep its slot visible so a dropout is never mistaken for zero.
    if(manual)for(const k of ["cad","hr"])bar.set(k,null,{hidden:true});
    let climbInfo=null;
    const road=h("b"),ascent=h("span"),automatic=h("i.al-automatic",{hidden:true},"Auto");
    const home=homeClock();
    const top=h("section.al-card.al-top",{},
      h("div.al-heading",{},icon("mountain",18),automatic,road,ascent),art,home.el);
    const crowdRows=h("section");
    // (the roster's heading, group message and rows, kept between refreshes)
    const roster={title:document.createTextNode(""),count:h("b"),message:h("div"),rows:new Map(),order:null};
    roster.head=h("strong",{},icon("team",17),roster.title,roster.count);
    const rollStatus=h("span",{role:"status",hidden:true},"Roll-in assist active");
    const rejoinButton=btn("Rejoin",()=>{
      const target=offerRejoin();
      if(target)rejoin?.(target);
    });
    rejoinButton.hidden=true;
    const friendActions=h("section.as-friend-live-actions",{hidden:true},rollStatus,rejoinButton);
    const crowd=h("div.al-crowd",{},crowdRows,friendActions);
    const names=h("div.al-names"),tags=[];
    // The panel's size, kept by its resize observer (place, below): frames and
    // refreshes read it from here rather than asking for layout.
    const view={w:0,h:0,k:1};
    const forkBox=h("div.al-turn",{hidden:true});
    const turnInfo=junctionHeading(metric),options=h("div",{role:"group","aria-label":"Choose the next road"});
    const brakeStatus=h("span.al-brake-status",{role:"status","aria-atomic":"true"});
    const turnStatus=h("span.al-turn-status",{role:"status","aria-atomic":"true"});
    // Today's plan: the road that fits it, and why, under the roads.
    const planWhy=h("p.al-plan-why",{hidden:true});
    forkBox.append(turnInfo.el,options,planWhy);
    const workout=intervalPanel(),target=workout.el;
    target.classList.add("al-target");
    const reverse=btn("U-turn",()=>{
      if(state.stage!=null||event)return;
      wheel?.release();
      if(traffic?.partner){traffic.leave();notice(traffic.shared?"Left the virtual ride":"Riding solo");}
      else notice("U-turn · riding the other way");
      state.attempt.valid=state.attempt.roadStart=false;ghostBase=null;
      rollInUntil=0;state.dir*=-1;state.pick=null;state.name=track?"imported":"free";
      if(state.homePlan&&state.homePlan.arrived==null)state.homePlan.turned=true;
      returning?.update();
      resetHandling();
      // Split the replay at the exact turnaround. Repeated taps before
      // the next physics tick replace the point instead of stacking it.
      if(replay.at(-1)?.[0]===state.seconds)replay.pop();
      sample(true);
      turnKey="";refresh();
    });
    if(state.stage!=null)reverse.disabled=true;
    const steer=dir=>{rollInUntil=0;wheel?.release();state.targetLane=clamp((state.targetLane??state.lane)+dir*.45,-3.2,3.2);refresh();};
    const braking=btn("Brake",()=>{
      rollInUntil=0;wheel?.release();
      state.brake=!state.brake;braking.setAttribute("aria-pressed",String(state.brake));
      if(state.brake)state.draftWatts=0;
      braking.textContent=state.brake?"Release brake":"Brake";refresh();
    });
    braking.setAttribute("aria-pressed","false");
    const motion=new Map();
    const line=h("b"),forces=h("span"),reserve=h("span");
    const racing=h("div.al-racing",{hidden:true},line,forces,reserve,
      h("div",{},btn("Move left",()=>steer(-1)),braking,btn("Move right",()=>steer(1))));
    const mic=mode==="friends"&&!event&&navigator.mediaDevices?.getUserMedia&&globalThis.RTCPeerConnection?
      spatialVoice(api,()=>group,()=>state,msg=>notice(msg)):null;
    const react=kind=>{group?.signal(kind);showHandSignal(motion.get("self"),kind);notice(reactions[kind]);};
    const announced=new Map();
    if(mode==="friends")racing.append(h("div.al-react",{role:"group","aria-label":"Signal to group"},Object.entries(reactions).map(([kind,name])=>btn(name,()=>react(kind)))));
    if(mic)racing.append(h("div",{},mic.toggle,h("span",{},"Direct audio with nearby mutual friends")));
    if(event){reverse.disabled=true;racing.append(h("b",{},event.title));}
    const race=btn(traffic?"Riders":"Race",()=>{
      racing.hidden=!racing.hidden;race.setAttribute("aria-expanded",String(!racing.hidden));
      if(roadControls)refresh();
    });
    race.setAttribute("aria-expanded","false");
    const action=btn([h("i",{"aria-hidden":"true"}),"Pause"],pause,".al-pause");
    const mark=btn([icon("today",18),"Lap"],lap);
    const controls=h("div.al-buttons",{},reverse,race,mark,action);
    const tune=h("div.al-tune");
    const dial=(title,callback,center=h("span",{},title))=>{
      const down=btn("−",()=>callback(-1)),up=btn("+",()=>callback(1));
      down.setAttribute("aria-label","Decrease "+title);
      up.setAttribute("aria-label","Increase "+title);
      const controls=h("div",{},down,center,up);
      tune.append(controls);
      return controls;
    };
    const delivered=()=>state.reserve<1?Math.min(watts,rider.cp):watts;
    let effort;
    if(manual){
      const setPower=value=>{
        if(Number.isFinite(value))watts=clamp(Math.round(value),0,2000);
        setpoint.value=watts;
        refresh();
      };
      const setpoint=h("input.al-sim-watts",{type:"number",min:0,max:2000,step:1,inputmode:"numeric",value:watts,
        "aria-label":"Simulated power in watts",title:"Simulated power · 0–2000 W",onfocus:()=>setpoint.select(),
        onchange:()=>setPower(setpoint.valueAsNumber),
        onkeydown:e=>{
          if(e.key!=="Enter"&&e.key!=="Escape")return;
          e.preventDefault();
          if(e.key==="Escape")setpoint.value=watts;
          setpoint.blur();
        }});
      effort=d=>setPower(watts+d*10);
      dial("Sim watts",effort,h("label.al-sim",{},setpoint,"W"));
    }
    const intensity=hasPlan?dial("Intensity",adjust):null;
    const gearReadout=gearing?h("b.al-gear",{role:"status","aria-live":"polite",text:"Gear 6"}):null;
    if(gearing)tune.append(h("div",{},gearReadout));
    if(!hasPlan&&control!=="free"&&control!=="terrain")dial("Target",adjust);
    if(control!=="free"){
      const stopControl=btn("Release",release);
      stopControl.setAttribute("aria-label","Release trainer control");
      tune.append(stopControl);
    }
    const foot=h("div.al-actions",{id:"al-controls",role:"group","aria-label":"Ride controls"},tune,controls);
    // Ride controls live behind a small settings button beside the round map.
    // The Riders and shortcuts drawers open beneath the controls and close with them.
    const openControls=open=>{
      foot.classList.toggle("al-open",open);
      gear.setAttribute("aria-expanded",String(open));
      panel.classList.toggle("al-controls-open",open);
      if(!open&&!racing.hidden){racing.hidden=true;race.setAttribute("aria-expanded","false");}
      if(!open&&desktopTools&&!desktopTools.help.hidden){
        const had=document.activeElement;
        desktopTools.help.querySelector("header button")?.click();
        had?.focus?.({preventScroll:true});
      }
      if(typeof place==="function")requestAnimationFrame(place);
    };
    let desktopTools=null;
    const gear=h("button.al-gear-button",{type:"button","aria-label":"Ride controls","aria-controls":"al-controls","aria-expanded":"false",title:"Ride controls",
      onclick:()=>openControls(!foot.classList.contains("al-open"))},icon("sliders",20));
    foot.addEventListener("keydown",e=>{if(e.key==="Escape"&&!e.defaultPrevented&&foot.classList.contains("al-open")){e.stopPropagation();openControls(false);gear.focus();}});
    const gearDock=h("div.al-gear-dock.rh-dock",{},gear);
    // Automated browsers start with the controls out, as they never sleep either.
    if(globalThis.navigator?.webdriver)openControls(true);
    else panel.classList.add("al-tucks");
    const loading=h("div.al-load",{role:"status"},"Building Astra…");
    let status={},turnKey="",junction,lost=false,lastAudio=-Infinity;
    function listen(now,bike,others){
      lastAudio=now;
      sound.update(bike,manual?{pwr:delivered()}:input,others,motion.get("self")?.gear);
    }
    const nearby=(now,full=false,render=false)=>{
      const virtual=traffic&&(full?traffic.all:render?traffic.visible:traffic.nearby);
      const list=mode==="friends"?(group?.all(now)||[]).concat(virtual||[]):virtual||(state.tt?[]:peers);
      const rival=ghostBase&&ghostAt(ghost.trace,state.attempt.seconds,ghostBase,ghost.label);
      return rival?[...list,rival]:list;
    };
    race.setAttribute("aria-label",traffic&&!traffic.shared?"Riders":"Race controls");
    const show=msg=>{if(msg)notice(msg);else insight.clear();};
    const choose=n=>{
      // A tap, key press or Companion confirmation of the planned branch
      // must preserve the remaining itinerary, pacers and timed attempt.
      if(event||track||state.stage!=null||!fork(state).options[n]||n===fork(state).choice)return;
      wheel?.release();
      state.attempt.valid=false;ghostBase=null;
      rollInUntil=0;state.pick=n;state.name="free";
      returning?.update();
      for(const q of peers)if(q.edge===state.edge){q.pick=n;q.name="free";}
      if(mode==="pace" && pack.edge===state.edge && pack.dir===state.dir){
        pack.pick=n;pack.name="free";
      }
      refresh();
    };
    // Every short message is a Pulse: it floats in, counts down and goes.
    // Its first phrase is the title; the same title updates in place.
    let tipTimer;
    const notice=(msg,extra={})=>{
      if(!msg)return;
      const [title,...rest]=String(msg).split(" · ");
      insight.show({key:"n:"+title,ttl:5200,...pulseTone(msg),title,text:rest.join(" · "),...extra});
    };
    const roadControls=traffic&&roadPanel(state,traffic,encounters,notice,
      metres=>metres<1000?near(metres):far(metres),speed=>display(speed*3600/scale,1)+" "+unit+"/h",r=>{
        const p=at(r);
        Object.assign(cart,{level:4,x:p.x,z:p.z});
        racing.hidden=true;race.setAttribute("aria-expanded","false");show("");
        if(zoom.hidden)toggleMap();else mapView();
        race.focus({preventScroll:true});
      },()=>nearby(clock),()=>wheel?.release());
    if(roadControls){
      if(traffic.shared){
        const toggle=btn("Virtual riders & clubs",()=>{
          roadControls.el.hidden=!roadControls.el.hidden;
          toggle.setAttribute("aria-expanded",String(!roadControls.el.hidden));
          if(!roadControls.el.hidden){
            roadControls.update();
            roadControls.el.scrollIntoView({block:"nearest"});
          }
        },".ar-toggle");
        toggle.setAttribute("aria-expanded","false");
        roadControls.el.hidden=true;
        racing.append(toggle,roadControls.el);
      }else racing.prepend(roadControls.el);
    }
    if(mode==="friends"&&!event&&!state.tt){
      wheel=wheelControl(state,()=>group?.all(clock)||[],notice,metric);
      reserve.after(wheel.el);
      if(!track||summits.some(s=>s.key===track.key&&s.code===track.code)){
        meetup=rollingRegroup(state,()=>group?.all(clock)||[],notice,metric);
        wheel.el.after(meetup.el);
      }
    }
    if((event||mode==="race")&&!state.tt)racing.append(tactics(state,()=>mode==="friends"?group?.all(clock)||[]:peers,notice));
    const {sound,speaker,row}=sounds.live(notice);
    racing.append(row);
    const desktop=desktopTools=rideTools(panel,{screen,manual,pause:action,mark,reverse,map:mapBtn,effort,notice,steer,braking,race,speaker,controls,
      gamepad,shiftGear:null,
      turn:right=>{
        if(track?.earth)return earthTurns?.choose(right)??false;
        if(forkBox.hidden)return false;
        const key=typeof right==="number"?String(right+1):right===null?"ArrowUp":right?"ArrowRight":"ArrowLeft";
        const index=junction.buttons.findIndex(b=>b.getAttribute("aria-keyshortcuts").split(" ").includes(key));
        if(index<0)return false;
        choose(junction.choices[index].pick);
        return true;
      }});
    // Zwift controller buttons (ride-recorder.js: what each one does, chosen
    // in Devices). At a junction left and right step through the roads, and
    // the road taken lights up; elsewhere they shift, where gears are manual,
    // or move the riding line. Long presses turn round or pause.
    const cameras=[["Standard",0,0],["Near",-.4,-.2],["Far",1.6,.62],["High",0,.62]];
    function nextCamera(){
      const now=cameras.findIndex(([,d,y])=>d===chase.distance&&y===chase.height);
      const [name,d,y]=cameras[(now+1)%cameras.length];
      // (the mount's own adjust is the recorder's; the camera's saved as Display saves it)
      chase.distance=d;chase.height=y;state.chase={...chase};
      try{localStorage.setItem("astra:camera",JSON.stringify(chase));}catch{}
      notice("Camera · "+name);
    }
    function takeRoad(pick,how){
      if(pick==null||!junction)return false;
      choose(pick);
      if(fork(state).choice!==pick)return false;
      junction.flash(pick);
      const road=junction.choices.find(q=>q.pick===pick);
      if(road)notice(how+" · "+road.name);
      return true;
    }
    function controllerAction(kind){
      if(kind==="left"||kind==="right"){
        const dir=kind==="left"?-1:1;
        if(track?.earth&&earthTurns?.choose(dir>0))return true;
        if(!forkBox.hidden&&junction){
          const pick=stepChoice(junction.choices,fork(state).choice,dir);
          if(pick===fork(state).choice){junction.flash(pick);return true;}
          return takeRoad(pick,dir<0?"Left":"Right");
        }
        if(shift?.({kind:"shift",delta:dir}))return true;
        steer(dir);return true;
      }
      if(kind==="confirm"){
        if(forkBox.hidden||!junction)return false;
        const ahead=junction.buttons.findIndex(b=>(b.getAttribute("aria-keyshortcuts")||"").split(" ").includes("ArrowUp"));
        const pick=junction.fit?.pick??junction.choices[ahead]?.pick??fork(state).choice;
        if(pick===fork(state).choice){junction.flash(pick);notice("Taking · "+(junction.choices.find(q=>q.pick===pick)?.name||""));return true;}
        return takeRoad(pick,"Taking");
      }
      if(kind==="camera"){nextCamera();return true;}
      if(kind==="uturn"){if(!reverse.disabled)reverse.click();return true;}
      if(kind==="pause"){pause?.();return true;}
      if(kind==="lap"){lap?.();return true;}
      if(kind==="easier"||kind==="harder"){
        if(!shift?.({kind:"shift",delta:kind==="easier"?-1:1}))notice("Gears are automatic · Astra shifts for you");
        return true;
      }
      return false;
    }
    const unbutton=buttons?.(controllerAction)||(()=>{});
    // The road today's plan wants at this junction (astra-planner.js).
    const goal=planTarget(plannedRide,ftp||rider?.cp);
    let goalTiming=null,goalKey="",goalRoads=new Map();
    function planPick(choices){
      if(!goal||!choices?.length)return null;
      const key=state.edge+":"+state.dir;
      if(key!==goalKey){goalKey=key;goalRoads=new Map();}
      const roadMinutes=pick=>{
        if(!goalRoads.has(pick)){
          let minutes;
          try{
            goalTiming??=createTiming(rider);
            const seconds=goalTiming(fork(state).options[pick].id,state.dir,goal.watts);
            minutes=Number.isFinite(seconds)&&seconds>0?seconds/60:undefined;
          }catch{minutes=undefined;}
          goalRoads.set(pick,minutes);
        }
        return goalRoads.get(pick);
      };
      const back=state.homeGuide;
      return junctionFit(choices,goal,{remaining:goal.minutes-(state.seconds||0)/60,roadMinutes,cue:status.cue,
        minutes:back?pick=>back.options?.find(o=>o.pick===pick)?.minutes:undefined});
    }
    // Lock-screen alerts (astra-club.js rideAlerts): a climb in about 500 m,
    // a junction in about 250 m. To the rider's phone by push, through the
    // Companion; or here, while this page is out of sight (a phone riding
    // with its screen off). At most one every 45 s, each said once.
    const gate=alertGate();
    let alertCheck=-Infinity,shared=null,sharedUntil=0;
    const localAlerts=()=>{try{return localStorage.getItem("astra:ride-alerts")==="on";}catch{return false;}};
    function heightsAhead(){
      const probe={...state},out=[at(state).y];
      for(let i=0;i<60;i++)out.push(at(travel(probe,50)).y);
      return out;
    }
    async function showHere(a){
      try{
        if(globalThis.Notification?.permission!=="granted")return;
        const reg=await navigator.serviceWorker?.getRegistration?.();
        const options={body:a.body,tag:"astra-ride",renotify:true,icon:"./icon-192.png",data:{url:"./"}};
        if(reg?.showNotification)await reg.showNotification(a.title,options);
        else new Notification(a.title,options);
      }catch{}
    }
    function alertsNow(now){
      if(now-alertCheck<1000)return;
      alertCheck=now;
      const here=document.hidden&&localAlerts(),phone=!!(companion&&linked);
      if(!here&&!phone)return;
      const turnsOn=!track&&!event&&state.stage==null&&state.edge!==IMPORTED;
      const remaining=left(state);
      const choices=turnsOn&&remaining<=300?junctionChoices(state,metric):[];
      let climb=null;
      try{climb=climbAhead(heightsAhead());}catch{}
      const list=rideAlerts({...state,turns:turnsOn},{climb,choices,remaining,fit:choices.length?junction?.fit||planPick(choices):null,
        distance:m=>m<1000?near(m):far(m),gain:high});
      const next=gate.take(list);
      if(!next)return;
      if(phone){shared=next;sharedUntil=now+12000;}
      if(here)showHere(next);
    }
    const navigation=h("div.al-navigation",{},top,target);
    // One dock: the power dial, the view tools and the ride controls.
    controls.before(desktop.strip);
    panel.append(canvas,zoom,tools,names,sensors,navigation,mapBtn,crowd,forkBox,turnStatus,brakeStatus,foot,gearDock,bar.el,racing,desktop.help,loading);
    panel.classList.add("al-glass");
    // A resumed ride starts soft and stepped down, and springs back once drawn.
    const wake=()=>{clearTimeout(wakeTimer);if(panel.classList.contains("al-settled"))requestAnimationFrame(()=>panel.classList.remove("al-settled"));};
    let wakeTimer=0;
    if(state.seconds>0&&!hushed()){panel.classList.add("al-settled");wakeTimer=setTimeout(wake,1500);}
    // On phones and split views the controls and Riders open as a bottom sheet.
    const sheet=rideSheet(panel,[foot,racing],{close:()=>openControls(false),opener:()=>gear,place:()=>place(),lifted:()=>[tools,crowd]});
    canvas.after(sheet.scrim);loading.before(sheet.el);
    sheet.sync(false);
    // Group rides, races and events keep their roster on screen.
    panel.classList.toggle("al-social",mode==="friends"||mode==="race"||mode==="twin"||!!event);
    const idle=idleControls(panel);
    const seen={gear:0,link:"",climb:"",draft:-Infinity,band:0,zone:"",ahead:-Infinity,trail:[],trailAt:-Infinity};
    const earthTurns=track?.earth?earthTurnPanel(panel,state,metric,turnStatus,()=>refresh()):null;
    host.replaceChildren(panel);
    // The bar's height lifts the bottom controls; Pulses float just under
    // the route card.
    // A box within the ride panel as laid out, before any transform or scale
    // (a panel mid-spring measures where it will settle).
    const laid=el=>{
      let x=0,y=0,n=el;
      while(n&&n!==panel){x+=n.offsetLeft;y+=n.offsetTop;n=n.offsetParent;}
      if(n!==panel||!el.offsetHeight)return null;
      return {left:x,top:y,right:x+el.offsetWidth,bottom:y+el.offsetHeight};
    };
    // (a custom property is rewritten only when its value changed: each write restyles the whole panel)
    const vars=new Map();
    const setVar=(name,value)=>{
      if(vars.get(name)===value)return;
      vars.set(name,value);
      if(value==null)panel.style.removeProperty(name);else panel.style.setProperty(name,value);
    };
    function place(){
      if(!panel.isConnected)return;
      const box=panel.getBoundingClientRect();
      view.w=panel.clientWidth;view.h=panel.clientHeight;
      // The bar is drawn smaller on a short window and larger on a very large
      // screen: lift what sits above it by its height as drawn.
      const barScale=parseFloat(getComputedStyle(bar.el).scale)||1;
      setVar("--rh-h",Math.round(bar.el.offsetHeight*barScale)+"px");
      view.k=Math.max(1,barScale);
      // The route title's foot: the settings sit under it over the route map.
      const head=laid(top);
      if(head)setVar("--al-head",Math.round(head.bottom)+"px");
      // With the bottom sheet out, the Pulse pill sits under the route title, the
      // round map and the settings button, and the junction chooser under it.
      if(sheet.open){
        // (on a phone held upright the map and settings step aside while a junction is chosen)
        const aside=panel.classList.contains("al-choosing")&&box.width<=640&&box.height>box.width;
        const side=aside?[]:[mapBtn,gradient,gearDock].map(laid).filter(b=>b&&b.top<box.height/2);
        const pill=Math.round((head?.bottom??0)+8);
        // (over the route map the settings button is on the left, under the title: the pill starts beside it)
        const [from,edge]=pillSpan(box.width,head?.left??12,side.filter(b=>b.top<pill+44&&b.bottom>pill));
        setVar("--al-pill-top",pill+"px");
        setVar("--al-pill-x",from>(head?.left??12)?Math.round(from)+"px":null);
        setVar("--al-pill-w",Math.round(Math.max(160,edge-from))+"px");
        setVar("--al-turn-top",Math.round(Math.max(pill+52,...side.map(b=>b.bottom+10)))+"px");
        setVar("--rh-x",null);setVar("--rh-w",null);
        return;
      }
      // On a phone the controls open beneath the round map, its grade and the settings button.
      if(box.width<=640){
        const low=Math.max(0,...[mapBtn,gradient,gearDock].map(el=>laid(el)?.bottom||0));
        if(low)setVar("--al-menu-top",Math.round(low+10)+"px");
      }
      const tucked=panel.classList.contains("al-tucks")&&panel.classList.contains("al-controls-open");
      const turn=forkBox.hidden||tucked?null:laid(forkBox);
      const mid=box.width/2,half=Math.min(280,box.width/2-12);
      // (the column is drawn larger on a very large screen)
      const drawn=new DOMMatrixReadOnly(getComputedStyle(insight.el).transform).a||1;
      const menu=foot.classList.contains("al-open")?laid(foot):null;
      // (the route map counts when it is a panel at the side, not when it fills the screen behind everything)
      const atlas=laid(zoom),sidePanel=atlas&&atlas.left>mid?atlas:null;
      // The Riders and shortcuts drawers stop short of the controls (or their button)...
      const anchor=menu||laid(gearDock);
      const hang=anchor?Math.round(anchor.bottom+10):null;
      if(anchor)setVar("--al-drawer-top",hang+"px");
      // ...and hang from there down to the bar. A window too short for that gives
      // them the column beside the bar instead, down to the floor.
      const rail=laid(bar.el);
      if(rail&&hang!=null&&box.width>880){
        const slot=drawerColumn({hang,mid,barTop:rail.bottom-(rail.bottom-rail.top)*barScale,barHalf:(rail.right-rail.left)*barScale/2,
          edge:box.width-(laid(mapBtn)?.right??box.width-14)});
        panel.classList.toggle("al-drawer-side",slot>0);
        setVar("--al-drawer-w",slot?slot+"px":null);
      }else{panel.classList.remove("al-drawer-side");setVar("--al-drawer-w",null);}
      // Pulses keep to the open side of the screen while a drawer is out. There
      // they share the top edge with the route title where their column fits
      // between the title and whatever else is up there (the settings button,
      // the open controls). Where it does not (a narrow window, a long title)
      // they sit under the title, short of the round map and the controls. On
      // a phone they take the top edge, and under the junction chooser while it
      // shows (unless the open controls have tucked it away).
      const drawer=box.width>640&&[racing,desktopTools?.help].map(d=>d&&!d.hidden&&laid(d)).find(Boolean);
      const free=!drawer?null:drawer.left>mid?[0,drawer.left]:drawer.right<mid?[drawer.right,box.width]:null;
      const side=free&&free[1]-free[0]>=300?[free[0]+12,free[1]-12]:null;
      // (the draft chip under the title is in their way too; its edge is taken to
      // the next 40 px, so a changing number in it does not nudge the Pulses)
      const chip=laid(sensors);
      if(chip)chip.right=Math.ceil(chip.right/40)*40;
      let {below,span}=turn?{below:turn.bottom+10,span:null}:box.width>600&&head?
        pulseRow(box.width,Math.min(420*drawn,(side?side[1]-side[0]:box.width-24)),head,[laid(gearDock),laid(mapBtn),laid(gradient),chip,sidePanel,menu].filter(Boolean),
          side?(side[0]+side[1])/2:mid):{below:null,span:null};
      const reach=side&&span?[Math.max(side[0],span[0]),Math.min(side[1],span[1])]:side||span;
      const fits=r=>r&&r[1]-r[0]>=276;
      const lane=fits(reach)?reach:fits(side)?side:fits(span)?span:null;
      // Never under the open controls (with no lane of their own, Pulses are a column up to 560 px wide, centred).
      const [from,to]=lane||[mid-half,mid+half];
      if(below!=null&&menu&&menu.left<to&&menu.right>from&&menu.top<below+80&&menu.bottom>below)below=menu.bottom+10;
      setVar("--rh-top",below==null?null:Math.round(below)+"px");
      // (their column is drawn larger on a very large screen: divide its width back)
      if(lane){
        setVar("--rh-x",Math.round((lane[0]+lane[1])/2)+"px");
        setVar("--rh-w",Math.round((lane[1]-lane[0])/drawn)+"px");
      }else{setVar("--rh-x",null);setVar("--rh-w",null);}
    }
    const resize=new ResizeObserver(()=>{place();if(active&&panel.isConnected)refresh();});
    for(const el of [panel,bar.el,navigation,top,forkBox,foot,racing,desktop.help])resize.observe(el);
    // (the draft chip comes and goes, and its number changes: Pulses are placed again, nothing else is redrawn)
    const chipWatch=new ResizeObserver(()=>place());
    chipWatch.observe(sensors);
    // The chooser moves (not only resizes) as the controls open and close.
    forkBox.addEventListener("transitionend",e=>{if(e.target===forkBox)place();});
    const shifting=false; // gears are automatic
    const unlink=companion&&linked?shareScreen(accountLink||api,()=>active&&current()&&panel.isConnected,
      ()=>rideScreen(state,input,{shifting,climbInfo,others:nearby(clock),clubs:traffic?.leaders,wheelGap:wheel?.warning&&!wheel.suspended,mode,eventKind:event?.kind,cue:status.cue,turns:!track&&!event&&state.stage==null,social:mode==="friends",sim:manual,watts:delivered(),
        alert:performance.now()<sharedUntil?shared:null}),cmd=>{
        if(astraAccount&&cmd.kind!=="turn"&&cmd.kind!=="earth")return false;
        if(cmd.kind==="shift")return shifting&&shift(cmd);
        if(cmd.kind==="turn"){
          if(cmd.edge!==state.edge||cmd.dir!==state.dir||track||event||state.stage!=null)return false;
          choose(cmd.pick);
        }
        else if(cmd.kind==="earth"){
          if(!track?.earth||event||state.stage!=null||!applyEarthChoice(state,cmd.junction,cmd.pick))return false;
          refresh();return true;
        }
        else if(cmd.kind==="pause")pause();
        else if(cmd.kind==="lap")lap();
        else if(mode==="friends"&&Object.hasOwn(reactions,cmd.kind))react(cmd.kind);
      },notice):()=>{};
    stopDraw=()=>{sheet.stop();pause?.cancel();clearTimeout(wakeTimer);settling=null;unbutton();wheel?.release();wheel=null;meetup=null;sound.close();if(mac)window.astraTelemetry?.({});unlink();mic?.close();rain.destroy();resize.disconnect();chipWatch.disconnect();desktop.stop();clearTimeout(tipTimer);idle.stop();insight.clear();};
    const riding=()=>zoom.hidden||desktop.wide.matches&&!lost;
    let guided;
    // Locked races and automatic turnarounds use the road-name row. Never
    // offer an exit that would take a rider off a mandatory course.
    function guidance(remain){
      const auto=remain<=220&&(track?!track.loop&&!track.earth:event||state.stage!=null);
      hide(automatic,!auto);
      if(!auto){
        if(guided){guided=null;turnStatus.textContent="";}
        return;
      }
      if(!guided||guided.edge!==state.edge||guided.dir!==state.dir){
        const pick=track?null:fork(state).choice;
        const exit=track?null:junctionChoices(state,metric).find(q=>q.pick===pick);
        const label=exit?exit.hint+" · "+exit.name:"U-turn";
        guided={edge:state.edge,dir:state.dir,label};
        turnStatus.textContent="Automatic turn in "+near(remain)+". "+label+".";
      }
      return near(remain)+" · "+guided.label;
    }
    // The junction chooser glides in and out; on phones the round map and
    // settings step aside while it shows and return once the turn is made.
    let forkOut=null;
    const still=()=>!!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    function showFork(on){
      panel.classList.toggle("al-choosing",on);
      if(on){
        if(forkOut){forkOut.cancel();forkOut=null;}
        if(!forkBox.hidden)return;
        forkBox.hidden=false;
        if(!still()&&forkBox.animate){
          forkBox.animate([{translate:"0 -18px",scale:.94,filter:"blur(8px)"},{translate:"0 0",scale:1,filter:"blur(0)"}],{duration:560,easing:spring("bounce")});
          forkBox.animate([{opacity:0},{opacity:1}],{duration:220,easing:"ease-out"});
        }
        requestAnimationFrame(place);
        return;
      }
      if(forkBox.hidden||forkOut)return;
      if(still()||!forkBox.animate){forkBox.hidden=true;place();return;}
      forkOut=forkBox.animate([{opacity:1,translate:"0 0",scale:1,filter:"blur(0)"},{opacity:0,translate:"0 -12px",scale:.97,filter:"blur(6px)"}],
        {duration:320,easing:spring("exit"),fill:"forwards"});
      forkOut.onfinish=()=>{forkBox.hidden=true;forkOut.cancel();forkOut=null;place();};
    }
    function turns(){
      const remain=left(state);
      if(track||event||state.stage!=null||remain>220){
        if(!forkBox.hidden&&!forkOut){
          showFork(false);turnKey="";turnStatus.textContent="";
        }
        return;
      }
      showFork(true);
      const buddy=traffic?.partner;
      const clubExit=traffic?.exit();
      const n=fork(state),key=state.edge+":"+state.dir+":"+clubExit;
      if(key!==turnKey){
        turnKey=key;
        junction=turnButtons(state,metric,choose,true);
        if(sky==="live"){
          const utc=group?.utc()??Date.now();
          for(const [i,b] of junction.buttons.entries()){
            const label=exitWeather(state,junction.choices[i].pick,utc);
            b.append(h("span.al-outlook",{},label));
            b.setAttribute("aria-description","Weather ahead · "+label);
          }
        }
        const via=junction.choices.findIndex(q=>q.pick===clubExit);
        if(via>=0){
          const button=junction.buttons[via];
          button.append(h("span.ar-exit",{},"Group"));
          button.setAttribute("aria-description",[button.getAttribute("aria-description"),buddy.clubName+" takes this exit"].filter(Boolean).join(". "));
        }
        options.replaceChildren(...junction.buttons);
      }
      junction.returnTimes(state.homeGuide);
      const fit=planPick(junction.choices);
      junction.planFit(fit);
      const why=fit?"Plan · "+fit.reason:"";
      if(planWhy.textContent!==why)planWhy.textContent=why;
      hide(planWhy,!fit);
      const selectedExit=junction.choices.find(q=>q.pick===n.choice);
      const range=turnInfo.update(remain,selectedExit);
      // Announce the incoming junction and changed choices, never every metre.
      const selected=junction.select(n.choice);
      if(selected)turnStatus.textContent="Junction in "+range+". Selected "+selected+".";
    }
    // The mini map shades new relief in idle moments, and draws again when it lands.
    const relief={stream:()=>refresh()};
    refresh=()=>{
      if(!active)return;
      const {values={},elapsed="00:00",distance=0,cue,intervalName,light=""}=status;
      if(gearReadout && values.gear){
        const name="Gear "+values.gear;
        if(gearReadout.textContent!==name)gearReadout.textContent=name;
      }
      const wattsShown=manual?delivered():values.pwr;
      const air=state.conditions;
      put(line,air.label+" · "+Math.round(air.temp)+" °C · "+(air.ice>.1?"Icy ":air.damp>.24?"Wet ":"")+roadSurface(state)+" · "+display(air.wind*1000/scale)+" "+unit+"/h wind");
      put(forces,display(Math.abs(state.headwind||0)*3600/scale)+" "+unit+"/h "+(state.headwind<0?"tail":"head")+"wind · "+
        display(Math.abs(state.crosswind||0)*3600/scale)+" crosswind · "+display((state.draft||0)*100)+"% draft"+
        (state.draftWatts?" · ≈"+state.draftWatts+" W saved":""));
      // (the draft chip, the return clock and the workout step set their own hidden
      // attribute on every call, and each such write restyles the whole panel:
      // they are called only when what they show has changed)
      if(seen.saved!==state.draftWatts){seen.saved=state.draftWatts;draft.update(state.draftWatts);}
      put(reserve,"Reserve "+display((state.reserve??20000)/200)+"% · "+(ftp?"FTP ":"Est. FTP ")+rider.cp+" W · Line "+display(state.lane,1)+" m"+(values.gear?" · Gear "+values.gear:motion.get("self")?.gear?" · Est. gear "+motion.get("self").gear:""));
      wheel?.refresh();meetup?.refresh();
      if(state.homePlan||!home.el.hidden)home.update(state);
      if(splitNotice){notice(splitNotice);splitNotice="";}
      if(!racing.hidden&&roadControls&&!roadControls.el.hidden)roadControls.update();
      put(race,state.brake?"Braking":wheel?.suspended?"Wheel paused":wheel?.warning?"Gap opening":wheel?.active?"On wheel":traffic?"Riders":state.autoBraking?"Cornering":state.draft>.005?display(state.draft*100)+"% draft":"Race");
      data.power.textContent=display(wattsShown);
      const intensityPct=Number.isFinite(wattsShown)?Math.round(100*wattsShown/rider.cp):null;
      const load=intensityPct==null?"Power unavailable":intensityPct+"% of "+(ftp?"FTP":"estimated FTP");
      if(ring.title!==load){
        ring.title=load;
        ring.setAttribute("aria-label",load);
        ring.style.setProperty("--effort",Math.min(100,intensityPct||0)+"%");
        ring.classList.toggle("al-above",intensityPct>100);
      }
      const share=Number.isFinite(wattsShown)&&rider.cp?wattsShown/rider.cp:null,zone=zoneName(share);
      bar.set("power",display(wattsShown),{at:zoneAt(share),tone:zone?.[1],
        sub:zone?zone[0]+" · "+display(wattsShown/rider.kg,1)+" W/kg":""});
      bar.set("cad",display(values.cad),{at:Number.isFinite(values.cad)?(values.cad-CAD_MIN)/(CAD_MAX-CAD_MIN):null,
        hidden:bar.part("cad").cell.hidden&&!Number.isFinite(values.cad)});
      bar.set("hr",display(values.hr),{at:heartScale&&Number.isFinite(values.hr)?heartAt(values.hr/heartScale):null,
        hidden:bar.part("hr").cell.hidden&&!Number.isFinite(values.hr)});
      // (the glass screen keeps the power history and split off screen: nothing to draw there)
      gauges.update(status,wattsShown,false);
      const link=manual?null:values.sensorStatus;
      const label=link?.label||"";
      if(linkStatus.textContent!==label)linkStatus.textContent=label;
      if(source.dataset.link!==link?.state){
        if(link)source.dataset.link=link.state;
        else delete source.dataset.link;
      }
      const info=[manual?"Simulated":light||(link?"":"Live sensors"),
        state.broadcast&&(group?.publishing?"On air":"Off air"),
        showFPS&&riding()&&[rendererNames[scene?.backend],(scene?.fps||"…")+" fps"].filter(Boolean).join(" · ")].filter(Boolean).join(" · ");
      if(sourceInfo.textContent!==info)sourceInfo.textContent=info;
      source.classList.toggle("al-stale",!!values.trainerStale);
      data.speed.textContent=display(state.speed*3600/scale,1);
      bar.set("speed",data.speed.textContent,{sub:state.seconds>60?"avg "+display(state.metres*3600/scale/state.seconds,1):""});
      const distanceText=display(distance/scale,2),heightText=display(state.ascent*(metric?1:3.28084));
      if(data.distance)data.distance.textContent=distanceText;
      if(data.height)data.height.textContent=heightText;
      if(data.temp)data.temp.textContent=display(state.conditions?.temp);
      const shownGear=values.gear??state.virtualGear;
      if(data.gear)data.gear.textContent=display(state.virtualGear??shownGear);
      if(shownGear){
        gearLive.hidden=false;
        const text=String(shownGear);
        if(gearLiveNumber.textContent!==text)gearLiveNumber.textContent=text;
        gearLive.setAttribute("aria-label","Gear "+text);
      }else if(!gearLive.hidden)gearLive.hidden=true;
      if(data.wind)data.wind.textContent=display(state.headwind*3600/scale);
      if(data.average)data.average.textContent=display(state.metres*3600/scale/state.seconds,1);
      if(data.work)data.work.textContent=display(state.joules/1000);
      if(data.elevation)data.elevation.textContent=high(at(state).y).split(" ")[0];
      data.time.textContent=elapsed;
      const toGo=state.homePlan?.arrived==null?state.homeGuide?.minutes:null;
      bar.set("time",elapsed,{sub:Number.isFinite(toGo)&&toGo>0?"~"+Math.round(toGo)+" min to go":""});
      const r=roads[state.edge],p=at(state),g=p.grade*100;
      const cafe=!track&&cafeAt(state.edge,state.s,85);
      const peak=state.dir>0?r.climb-state.s:state.s-r.climb;
      const remain=left(state),guidedRoad=guidance(remain);
      // (the title's words are worked out first and written once, below)
      let roadText,roadTitle="",ascentText;
      const site=islandFeature(state);
      roadText=guidedRoad||(track||state.edge===VOLCANO&&!site?r.name:region(state.edge)+" · "+(cafe?.name||site||r.name));
      if(guidedRoad)ascentText=r.name;
      else if(track?.continent&&!track.earth){
        const cue=journeyCue(state,track,remain<1000?near:far);
        roadText=cue.title;ascentText=cue.next;
      }else if(track?.key){
        const turn=summitBend(r,state.s,state.dir);
        roadText=track.name+" · Bend "+turn+"/"+track.turns;
        ascentText=(remain<1000?near(remain):far(remain))+(state.dir===1?" to summit":" to valley");
      }else if(track?.earth){
        const exit=earthTurns?.();
        ascentText=exit?"Next · "+exit.name:"Free ride";
      }
      else if(track?.loop)ascentText="Circuit";
      else if(track)ascentText=(remain<1000?near(remain):far(remain))+" to turnaround";
      else if(remain<=220){
        const next=fork(state);
        ascentText="Next · "+next.options[next.choice].name;
      }else if(state.edge===VOLCANO&&portal(state.edge,state.s)>0){
        const end=volcano.tunnel[state.dir===1?1:0],distance=Math.abs(end-state.s);
        ascentText=(distance<1000?near(distance):far(distance))+" to tunnel exit";
      }else if(r.gain>60 && peak>0)ascentText=(peak<1000?near(peak):far(peak))+" to summit";
      else ascentText=(remain<1000?near(remain):far(remain))+" to fork";
      // Keep turn choices, stage directions and the existing race readouts
      // authoritative. Personal timing stays on this rider's own screens.
      const openRoad=!guidedRoad&&(!!track||remain>220);
      climbInfo=openRoad&&!state.attempt?.assisted?climbPacing(state,book):null;
      if(event?.kind==="relay"){
        const left=distanceOf(event.course)/2-state.metres;
        ascentText=left<=0?"Relay leg complete":(left>1000?far(left):near(left))+(event.leg?" to finish":" to handoff");
      }else if(state.attempt?.finish)ascentText="Finish · "+duration(state.attempt.finish);
      else if(mode==="race")ascentText=virtualPosition(state,peers)+" · "+(sector(state)||ascentText);
      if(mode==="twin")ascentText=twinGap(state,peers[0],metric);
      if(event)ascentText=raceHUD(state,event,ascentText);
      const bend=openRoad&&!state.attempt?.finish?bendPreview(state,rider):null;
      const climb=climbInfo&&!event&&mode!=="race"&&mode!=="twin"&&!state.attempt?.finish?
        climbLabel(climbInfo,near,far):"";
      const advice=bend?"bend":climb?"climb":"";
      if(ascent.dataset.guide!==advice)ascent.dataset.guide=advice;
      const warn=bend?.brake?"Brake for "+bend.direction.toLowerCase()+" bend":"";
      if(brakeStatus.textContent!==warn)brakeStatus.textContent=warn;
      ascent.classList.toggle("al-brake-cue",!!bend?.brake);
      if(bend){
        const entry=display(bend.speed*3600/scale)+" "+unit+"/h";
        ascentText=(bend.brake?"Brake · ":"")+bend.direction+" in "+near(bend.distance)+" · "+entry;
      }else if(climb){
        const left=climbInfo.remaining;
        const distance=left>=1000?far(left):near(left);
        roadText=desktop.wide.matches?distance+" to summit · "+(site||r.name):distance+" ↑";
        roadTitle=(site||r.name)+" · "+distance+" to summit";
        ascentText=climb;
      }
      if(openRoad&&meetup?.label){
        if(bend||climb)roadText=meetup.label;
        else ascentText=meetup.label;
      }
      put(road,roadText);put(ascent,ascentText);
      if(road.title!==roadTitle){if(roadTitle)road.title=roadTitle;else road.removeAttribute("title");}
      put(gradient,(g>.04?"+":"")+display(g,1)+"%");
      if(mac)window.astraTelemetry?.({
        profile:dashboardProfile(state),road:cue?road.textContent+" · "+ascent.textContent:road.textContent,
        next:cue?workoutLine(cue):ascent.textContent,Time:String(elapsed),
        Power:data.power.textContent+(manual?" W · sim":" W"),Speed:data.speed.textContent+" "+unit+"/h",
        Grade:gradient.textContent,"Heart rate":data.hr.textContent+" bpm",Cadence:data.cad.textContent+" rpm",
        Distance:distanceText+" "+unit,Climb:heightText+(metric?" m":" ft")
      });
      const climbing=g>6?"steep":g>2?"up":g< -1?"down":"flat";
      if(gradient.dataset.climb!==climbing)gradient.dataset.climb=climbing;
      // The bar's base is an elevation profile: the last kilometre lit in mint
      // up to the rider's marker, then the next three kilometres in white.
      const here=at(state).y;
      if(!(Math.abs(state.metres-seen.trailAt)<25)){
        seen.trailAt=state.metres;seen.trail.push(here);
        if(seen.trail.length>41)seen.trail.shift();
      }
      if(clock-seen.ahead>1000){
        seen.ahead=clock;
        const probe={...state},ahead=[];
        for(let i=0;i<120;i++){travel(probe,25);ahead.push(at(probe).y);}
        const ridden=[...seen.trail.slice(0,-1),here],behind=[...Array(41-ridden.length).fill(ridden[0]),...ridden];
        const rise=ahead.reduce((sum,y,i)=>sum+Math.max(0,y-(i?ahead[i-1]:here)),0),feet=!metric;
        const climbText=rise<3?"Flat next 3 km":"↑ "+Math.round(feet?rise*3.281:rise)+(feet?" ft":" m")+" in next "+(metric?"3 km":"1.9 mi");
        bar.profile([...behind,...ahead],40/160,{past:metric?"Last 1 km":"Last 0.6 mi",next:climbText});
      }
      // Ride insights: each fires on a change, never on every refresh.
      if(values.gear&&seen.gear&&values.gear!==seen.gear)bar.glow("cad","#8ef5cf");
      seen.gear=values.gear||seen.gear;
      const linkState=link?.state||"";
      if(linkState!==seen.link){
        if(linkState==="reconnecting")insight.show({key:"link",tone:"rose",icon:"link",title:"Trainer dropped · riding on",text:link.label,ttl:7000,cell:"power"});
        else if(linkState==="restored"||!linkState&&seen.link==="reconnecting")insight.show({key:"link",tone:"mint",icon:"check",title:"Trainer back",text:link?.label||"Resistance restored",ttl:4200,cell:"power"});
        seen.link=linkState;
      }
      const climbKey=climb?state.edge+":"+state.dir:"";
      if(climbKey&&climbKey!==seen.climb)insight.show({key:"climb",tone:"amber",icon:"climb",title:"Climb · "+(site||r.name),text:climb,ttl:6500,cell:"power"});
      if(climbKey||!climbInfo)seen.climb=climbKey;
      if(state.draftWatts>=25&&clock-seen.draft>90000){
        seen.draft=clock;
        insight.show({key:"draft",tone:"sky",icon:"draft",title:"In the draft",text:"Saving ≈"+state.draftWatts+" W",ttl:4600,cell:"power"});
      }
      const outOfBand=!manual&&Number.isFinite(values.cad)&&values.cad>20&&(values.cad<CAD_RPM[0]-6||values.cad>CAD_RPM[1]+6);
      seen.band=outOfBand?seen.band||clock:0;
      if(seen.band&&clock-seen.band>12000){
        seen.band=clock+60000;
        insight.show({key:"cadence",tone:"sky",icon:"gear",title:values.cad<CAD_RPM[0]?"Spin a little quicker":"Ease the spin",text:"Gears hold you near "+CAD_RPM[0]+"–"+CAD_RPM[1]+" rpm",ttl:5000,cell:"cad"});
      }
      if(zone&&heartScale&&values.hr>heartScale*1.02&&seen.zone!=="hr"){
        seen.zone="hr";
        insight.show({key:"hr",tone:"rose",icon:"heart",title:"Above threshold heart rate",text:display(values.hr)+" bpm · ease off to recover",ttl:5600,cell:"hr"});
      }else if(heartScale&&values.hr<heartScale*.95)seen.zone="";

      const others=nearby(clock);
      if(mode==="friends"){
        // A signal can appear in several consecutive polls. Only announce
        // it on arrival, and keep no identity after a rider leaves.
        for(const id of announced.keys())if(!others.some(r=>r.id===id))announced.delete(id);
        const signals=[];
        for(const q of others)if(!q.ambient&&q.sent&&q.sent!==announced.get(q.id)&&Object.hasOwn(reactions,q.gesture)){
          announced.set(q.id,q.sent);
          const gap=roadGap(state,q);
          if(gap!=null&&Math.abs(gap)<=50)signals.push((q.label||"Rider")+" · "+reactions[q.gesture]);
        }
        if(signals.length)notice(signals.slice(0,2).join(" • "));
      }
      // Keep the mix alive in map mode and when the 3D view is suspended.
      if(lost||clock-lastAudio>500)listen(clock,state,others);
      if(!desktop.wide.matches || zoom.hidden&&!panel.classList.contains("al-minimal") || lost){
        const width=desktop.wide.matches?506:382;
        if(map.width!==width){map.width=width;map.height=desktop.wide.matches?320:254;}
        drawMap(map,state,others,"mini",relief);
      }
      mapView();
      hide(names,!riding());
      // (the glass screen draws the road's profile in the bar; the title card's own is never shown)
      if(!panel.classList.contains("al-glass"))profile(art,state);
      turns();
      alertsNow(performance.now());
      if(!target.hidden&&!cue)notice("Workout complete · Free ride");
      if(cue||!target.hidden)workout.update(cue,intervalName);
      if(intensity&&!cue&&status.seconds!=null)intensity.remove();
      hide(crowd,!!(state.tt||mode==="solo"&&!ghostBase&&(!traffic||!others.length)));
      if(!crowd.hidden){
        const canRejoin=!!offerRejoin();
        if(!canRejoin&&document.activeElement===rejoinButton)race.focus({preventScroll:true});
        hide(rejoinButton,!canRejoin);
        hide(rollStatus,!rollInUntil||!currentFriend());
        hide(friendActions,rollStatus.hidden&&rejoinButton.hidden);
      }
      // The list itself shows only in company (a group ride, a race, an event) or
      // with Riders open (alpine.css): out of sight it is left as it is.
      if(!crowd.hidden&&(panel.classList.contains("al-social")||!racing.hidden)){
        const wide=desktop.wide.matches;
        const height=view.h;
        const limit=!wide?8:height<605?3:height<=740?4:7;
        // Keep the roster above both Riders and Race controls. Budget for
        // the heading and our own row, plus the extra line on virtual riders.
        const room=wide&&!racing.hidden?racing.offsetTop-crowd.offsetTop:Infinity;
        const rows=clamp(Math.floor((room-90)/(traffic?60:44)),1,traffic?4:limit);
        crowd.classList.toggle("ar-compact",room<150);
        // Friends keep priority in the live roster, even in a large pack.
        const visible=mode==="friends"?others.filter(q=>!q.ambient):others;
        const list=visible.map((q,i)=>{
          const a=at(q),gap=q.ambient?roadViewGap(state,q):wide?roadGap(state,q):null;
          const d=gap==null?Math.hypot(p.x-a.x,p.z-a.z,p.y-a.y):Math.abs(gap);
          const action=q.gesture?reactions[q.gesture]||raceCalls[q.gesture]:mode==="race"?q.tactic:null;
          return {key:String(q.id??q.label??"pacer-"+i),who:(q.label||"Pacer "+(i+1))+(action?" · "+action:""),kind:q.ambient&&(q.clubName||q.kind),
            d,speed:q.speed,kit:q.kit,gap,road:roads[q.edge].name,facing:q.ambient&&q.dir!==state.dir,joined:q.joined};
        }).sort((a,b)=>(b.joined?1:0)-(a.joined?1:0)||a.d-b.d).slice(0,Math.min(limit,rows));
        if(wide && list.length){
          list.push({key:"you",who:"You",speed:state.speed,kit:kit[0],gap:0});
          list.sort((a,b)=>a.gap==null?Number(b.gap!=null):b.gap==null?-1:b.gap-a.gap);
        }
        // The roster's rows are kept and rewritten where they changed. Only a
        // change of order (an overtake, a rider arriving or leaving) lays them
        // out again, and then they glide (astra-deck.js flipRows): each row
        // slides from where it was to its new place.
        const heading=traffic&&!traffic.shared?"Virtual riders":event?"Event riders":mode==="friends"?"Friends · live":mode==="race"?"Peloton":mode==="twin"?"Digital twin":mode==="partner"?"Partner":mode==="solo"?"Ghost":"Pace group";
        if(roster.title.data!==heading)roster.title.data=heading;
        put(roster.count,String(visible.length));
        const message=group?.message||"";
        put(roster.message,message);
        const taken=new Set();
        const lines=list.map(({key,who,d,speed,kit,gap,road,facing,joined,kind})=>{
          // (two riders may share a name: each still gets a row of its own)
          for(let n=2,base=key;taken.has(key);n++)key=base+"\u0002"+n;
          taken.add(key);
          const you=d==null;
          const offset=you?"":d>999?far(d):near(d);
          const direction=gap==null?"":joined?"⇈ ":facing?"⇄ ":gap>0?"↑ ":gap<0?"↓ ":"";
          const title=you?"Your speed":gap==null?road+" · "+offset+" away":
            gap===0?"Alongside":offset+(gap>0?" ahead":" behind");
          const detail=(joined?"Riding together · ":facing?"Opposite direction · ":"")+title;
          const style=kind&&wide&&height>740?kind:"";
          let row=roster.rows.get(key);
          if(!row){
            row={dot:h("i",{"aria-hidden":"true"}),who:h("span"),gap:h("b"),speed:h("small")};
            row.el=h("div",{"data-key":key},row.dot,row.who,row.gap,row.speed);
            roster.rows.set(key,row);
          }
          const face=[you?"al-self":joined?"ar-together":"",kitColour(kit),who,style].join("\u0001");
          if(row.face!==face){
            row.face=face;
            row.el.className=you?"al-self":joined?"ar-together":"";
            row.dot.style.backgroundColor=kitColour(kit);
            row.who.replaceChildren(who,...(style?[h("em.ar-style",{},style)]:[]));
            if(you){row.gap.removeAttribute("role");row.gap.setAttribute("aria-hidden","true");}
            else{row.gap.removeAttribute("aria-hidden");row.gap.setAttribute("role","img");}
          }
          if(row.detail!==detail){
            row.detail=detail;
            row.el.title=detail;
            if(you)row.gap.removeAttribute("aria-label");else row.gap.setAttribute("aria-label",detail);
          }
          put(row.gap,direction+offset);
          put(row.speed,display(speed*3600/scale,1)+" "+unit+"/h");
          return row;
        });
        const order=(message?"m":"")+"\u0001"+lines.map(row=>row.el.dataset.key).join("\u0001");
        if(roster.order!==order){
          roster.order=order;
          flipRows(crowdRows,[roster.head,...(message?[roster.message]:[]),...lines.map(row=>row.el)]);
          for(const [key,row] of roster.rows)if(!row.el.isConnected)roster.rows.delete(key);
        }
      }

    };
    function fallback(){
      scene?.destroy();scene=null;
      rain.destroy();lost=true;loading.remove();canvas.hidden=true;zoom.hidden=tools.hidden=false;
      panel.classList.remove("al-reading");
      panel.classList.add("al-fallback");
      mapBtn.setAttribute("aria-expanded","true");names.hidden=true;
      mapLevel=cart.level;cart.level=3;
      // A lost graphics context or one bad frame is usually temporary.
      // Rebuild the world while the ride carries on, at widening intervals.
      clearTimeout(reviveTimer);
      // Only a view that has drawn before can come back: without WebGL at all, the map is the ride.
      const wait=drawn?[1500,3000,6000,12000,20000,30000][revives++]:0;
      notice(wait?"3D view lost · rebuilding it while you ride":"3D unavailable · riding on the course map");
      if(wait)reviveTimer=setTimeout(restore,wait);
      refresh();
    }
    let revives=0,reviveTimer,revivedAt=0,mapLevel=1,drawn=false;
    // A new renderer choice: the next frame builds the view on a new canvas.
    rebuild=()=>{
      if(!scene)return;
      scene.destroy();scene=null;
      const fresh=canvas.cloneNode(false);
      canvas.replaceWith(fresh);canvas=fresh;rain.destroy();rain=weatherLayer(canvas);
    };
    function restore(){
      if(!active||!current()||tag!==instance||!lost)return;
      // Nothing draws while hidden. Wait without spending an attempt.
      if(document.hidden){reviveTimer=setTimeout(restore,1000);return;}
      const fresh=h("canvas.al-road",{"aria-label":"Third-person ride through Astra"});
      canvas.replaceWith(fresh);canvas=fresh;rain=weatherLayer(canvas);
      lost=false;zoom.hidden=tools.hidden=true;
      panel.classList.remove("al-fallback");
      mapBtn.setAttribute("aria-expanded","false");names.hidden=false;
      cart.level=mapLevel;
      last=undefined;revivedAt=performance.now();
      refresh();
      frame=requestAnimationFrame(animate);
    }
    let last;
    const present=framePacer(rate),measure=displayBudget(rate);
    const auto=mac&&!rate?adaptiveDisplay():null;
    const reduced=matchMedia("(prefers-reduced-motion: reduce)");
    const follow=riderMotion();
    function cyclist(r,key,dt,cad,pedalling){
      if(!motion.has(key))motion.set(key,{rpm:0,angle:r.angle??r.kit??0,spin:0,stand:0,tuck:0});
      r.pose=riderPose(motion.get(key),dt,r,reduced.matches,cad,pedalling,key==="self"?(manual?watts:input.pwr):r.effort);
      return r;
    }
    function animate(now){
      if(!active||!current()||tag!==instance)return;
      const budget=auto?auto(now,window.astraCurrentDisplay?.hz,scene?.fps):measure(now);
      const web=budget&&(auto||present(now))&&!scene?.waiting;
      // Each display can skip independently. Share one prediction and one
      // pass through riderMotion even when both displays want this frame.
      if(!web&&!(mac&&window.astraMetalFrame?.ready?.(now)&&riding())){
        frame=requestAnimationFrame(animate);return;
      }
      const elapsed=last===undefined?0:now-last;
      last=now;
      const dt=clamp(elapsed*.001,0,.25);
      if(!riding())rain.draw(now,{},true);
      if(riding()){
        try{
          if(web&&!scene)scene=createScene(canvas,quality==="ultra"||quality==="cinematic"?ultraTexture:null,fresh=>{
            rain.destroy();canvas=fresh;rain=weatherLayer(canvas);
          });
          // While pausing, the road eases to a stop on the last known state.
          const ease=settling?clamp((now-settling.at)/settling.dur,0,1):0;
          const held=settling?settling.held+settling.dur/1000*(ease-ease*ease/2):clamp((now-clock)/1000,0,.6);
          const {attempt,...st}=settling?settling.state:state;
          const fieldNow=nearby(now,false,true);
          advance(st,held,input,rider,manual?watts:0,state.conditions,drafting(clock));
          // Visual only, applied to the predictive copy. A simulated club
          // signal must never become a message to friends or a sensor value.
          const rotation=traffic?.rotation;
          if(rotation?.state==="peel"&&!reduced.matches&&!st.brake&&!st.autoBraking&&st.speed>2&&!(st.stand>.2)){
            st.gesture="peel";st.gestureSide=rotation.side;st.gesturePhase=clamp((rotation.elapsed+held)/1.4);
          }
          if(settling)st.speed*=1-ease;
          cyclist(st,"self",dt,settling&&input.cad!=null?input.cad*(1-ease):input.cad,!settling&&(manual?watts:input.pwr??input.spd??0)>0||settling&&ease<.6);
          const predicted=fieldNow.map(r=>mode==="friends"&&!r.ambient?r:travel({...r},r.speed*held));
          const people=follow(predicted,now,st).map(other=>{
            const cad=other.cadence??(mode==="pace" && other.speed>.25 && at(other).grade>-.045 ?
              clamp(40+other.speed*4.8+other.kit%4*3,49,105):null);
            return cyclist(other,other.id,dt,cad,Number.isFinite(other.effort)?other.effort>0:at(other).grade>-.045);
          });
          retainRiders(motion,people,true);
          // Pan each freehub with the same smoothed wheel seen on screen.
          if(now-lastAudio>=95)listen(now,st,people);
          if(mac)window.astraMetalFrame?.(st,people,lightingMode,now,reduced.matches);
          if(!web){frame=requestAnimationFrame(animate);return;}
          rain.draw(now,st,reduced.matches);
          if(shutter&&state.seconds-shutter.seconds>4)shutter=null;
          if(shutter)st.capture=true;
          const labels=scene.render(st,people,lightingMode,now,settings.position,budget,reduced.matches);
          if(shutter){
            const image=scene.takePhoto();
            if(image){
              summitPhoto?.image.close?.();
              summitPhoto={...shutter,image};shutter=null;
            }
          }
          if(!labels){frame=requestAnimationFrame(animate);return;}
          loading.remove();drawn=true;wake();
          if(revivedAt){
            if(revivedAt>0){notice("3D view restored");revivedAt=-now;}
            else if(now+revivedAt>20000){revives=0;revivedAt=0;}
          }
          if(labels.length||tags.length){
            // Every frame: the panel's size comes from its resize observer, and a
            // label is touched only where it changed (a tag kept out of the way
            // is hidden through its style, which no selector watches).
            while(tags.length>labels.length)tags.pop().el.remove();
            // (name tags, and the corners they keep out of, grow with the rest on a very large screen)
            const w=view.w,hgt=view.h,k=view.k,occupied=[],wide=desktop.wide.matches;
            labels.forEach(({x,y,text,joined},i)=>{
              let tag=tags[i];
              if(!tag){tag=tags[i]={el:h("span"),text:"",joined:false,out:false};names.append(tag.el);}
              if(tag.text!==text){tag.text=text;put(tag.el,text);}
              if(tag.joined!==!!joined){tag.joined=!!joined;tag.el.classList.toggle("ar-joined",tag.joined);}
              const cx=x*w,cy=y*hgt;
              const out=cx<85*k||cx>w-85*k||cy<30*k||wide&&(cx<390*k&&cy<340*k||cx>w-395*k&&cy<555*k)||occupied.some(p=>Math.abs(p.x-cx)<176*k&&Math.abs(p.y-cy)<27*k);
              if(tag.out!==out){tag.out=out;tag.el.style.display=out?"none":"";}
              if(out)return;
              occupied.push({x:cx,y:cy});
              tag.el.style.transform=`translate(${cx}px, ${cy}px) translate(-50%,-100%)`;
            });
          }
        } catch(e) {
          console.warn("3D view unavailable",e.message);
          fallback();return;
        }
      }
      frame=requestAnimationFrame(animate);
    }
    const instance=++tag;
    frame=requestAnimationFrame(animate);
    // The recorder's own passing notes (a lap marked) come through as Pulses too.
    return Object.assign(details=>{status=details;refresh();},{notice:msg=>{if(!active||!panel.isConnected)return false;notice(msg);return true;},
      settling:()=>!!pause?.holding()});
  }
  return {
    setup,summary,start,friendStart,step,mount,stop,decorate,saveMeasurements,
    checkCloud:signal=>setupRequest(owner,undefined,{accountSetup,astraAccount,mac,signal}),
    preferences:()=>({display:displayPrefs(),build:build(),route:routeInfo(),
      auto:mode==="solo"&&!companion&&!event&&!ghost&&!state.gate&&!state.startCafe&&!state.expedition&&state.stage==null}),
    readiness:()=>({companion,offline,quality,rate,mode,astraAccount}),
    show:key=>selectArea(key),
    saved:async()=>{
      if(mode==="race")await finishField(state,peers,current);
      if(!current())return;
      const next=scoreRide(book,state);
      recordJourney(next,state,track);
      if(state.metres>=1)next.encounters=encounters.snapshot();
      if(state.stage===0&&next.tour?.length)next.tourStrength=state.strength;
      await storage.put(["astra",owner],next);
    },
    review,destroy(){serial++;clearStudio();stop();summitPhoto?.image.close?.();summitPhoto=shutter=null;installCourse(null);},
    valid:()=>{
      if(event&&!eventReady){selectArea("Ride");refreshEvent();document.querySelector(".ax-meet")?.scrollIntoView({block:"nearest"});return false;}
      if(busy||wardrobe.loading)return false;
      const invalid=fields.find(el=>!el.validity.valid);
      if(!invalid)return true;
      selectArea("Garage");
      if(!fitOpen)invalid.closest(".al-garage").querySelector(".as-garage-tabs").lastChild.click();
      invalid.reportValidity();
      return false;
    },
    // Anticipate the selected road, without mutating the rider or overshooting a crest at speed.
    grade:(ahead=0)=>at(ahead>0?travel({...state},Math.min(30,Math.max(0,state.speed||0)*ahead)):state).grade,
    // What the virtual bike feels beyond grade, for the trainer. Nothing once the ride is not live.
    feel:()=>active?trainerFeel(state,rider):null,
    surface:()=>roadSurface(state),
    get name(){return circuits[state.name].name;}
  };
}

// The pause that settles (see mount). The ride itself ends at the press:
// `flush` records up to that instant, and while `holding()` the recorder
// leaves its clock still, so the half second of settling adds no time,
// distance or samples to the ride. `end` pauses for real, still held, so the
// final tick adds nothing either. `calm` (reduced motion, a hidden page, an
// automated browser, a ride that is not live) pauses at once.
export function settledPause({halt,flush,calm,begin,end,dur=560}){
  let timer=0,on=false;
  const pause=()=>{
    if(on)return;
    if(calm()){halt();return;}
    flush?.();
    // That last tick can end the recording itself (a stall, the 24 hour
    // limit); `halt` is then a no-op.
    if(calm()){halt();return;}
    on=true;begin(dur);
    timer=setTimeout(()=>{try{end();}finally{on=false;}},dur);
  };
  return Object.assign(pause,{holding:()=>on,cancel(){clearTimeout(timer);on=false;}});
}
// Where Pulses go on a ride screen wider than a phone. They share the top row
// with the route title when their column (need px wide, centred) clears the
// title and everything else up there (the settings button, the round map, the
// open controls, the route map). Otherwise they sit under the title, and span
// says how far they may reach: between whatever is level with them on either
// side. Boxes are {left,top,right,bottom} within the ride panel.
export function pulseRow(width,need,head,others,mid=width/2){
  const half=need/2+12,row=[head,...others].filter(b=>b.top<head.top+70&&b.bottom>head.top);
  if(!row.some(b=>b.left<mid+half&&b.right>mid-half)){
    // (still centred on mid: as wide as the nearest thing on either side allows)
    const room=Math.min(mid-Math.max(12,...row.filter(b=>b.right<=mid).map(b=>b.right+12)),
      Math.min(width-12,...row.filter(b=>b.left>=mid).map(b=>b.left-12))-mid);
    return {below:head.top,span:[mid-room,mid+room]};
  }
  const below=head.bottom+10,level=others.filter(b=>b.top<below+76&&b.bottom>below);
  return {below,span:[Math.max(head.left,...level.filter(b=>b.right<=mid).map(b=>b.right+12)),
    Math.min(width-12,...level.filter(b=>b.right>mid).map(b=>b.left-12))]};
}
// The Pulse pill's row while the bottom sheet is out: from the title's left edge
// (or past whatever sits level with it on the left) to whatever is on the right.
export function pillSpan(width,left,level){
  const mid=width/2;
  return [Math.max(left,...level.filter(b=>b.left<mid).map(b=>b.right+10)),
    Math.min(width-12,...level.filter(b=>b.left>=mid).map(b=>b.left-12))];
}
// Where a drawer (Riders, shortcuts) hangs: from beneath the controls (hang)
// down to the bar while there are 300 px of height for it; on a shorter window
// in the column beside the bar, if that is 300 px wide. Returns that column's
// width, or 0 to hang above the bar. edge: the drawer's gap to the screen edge.
export function drawerColumn({hang,mid,barTop,barHalf,edge}){
  const slot=Math.floor(mid-barHalf-12-edge);
  return barTop-12-hang<300&&slot>=300?slot:0;
}

// Phones and split views (880 px wide or less): the ride controls and the Riders
// drawer open together as one bottom sheet. It opens at half height; drag its
// handle up for full height or down to put it away (it follows the finger and
// settles on a spring), tap the handle to switch, or close it with its Close
// button, a tap on the scene around it or Escape. While it is out, Pulses
// shrink to a pill under the route title and the ride bar steps aside
// (alpine.css). parts: [controls, riders]; above 880 px they go back in place.
// lifted(): what floats above the sheet (the map's tools, the riders list).
export function rideSheet(panel,[controls,riders],{close,opener,place,lifted=()=>[]}){
  const narrow=matchMedia("(max-width:880px)");
  const handle=h("button.al-sheet-handle",{type:"button","aria-label":"Expand panel"},h("i",{"aria-hidden":"true"}));
  const shut=h("button.al-sheet-close",{type:"button","aria-label":"Close panel",title:"Close panel",onclick:()=>close()},icon("x",18));
  const body=h("div.al-sheet-body");
  const el=h("div.al-sheet",{role:"region","aria-label":"Ride panel",tabindex:"-1","data-snap":"half"},
    h("div.al-sheet-top",{},handle,shut),body);
  const scrim=h("div.al-scrim",{"aria-hidden":"true",onclick:()=>close()});
  const marks=[controls,riders].map(part=>{const mark=document.createComment("");part.before(mark);return mark;});
  let placed=false,shown=false,snap="half",back=null,ridersOpen=false,drag=null,dragged=false;
  const isOpen=()=>controls.classList.contains("al-open")||!riders.hidden;
  const later=()=>requestAnimationFrame(()=>place());
  // What floats above the sheet keeps to its top edge while it moves (a drag,
  // a snap, opening, closing): each frame its --base is the sheet's height as
  // drawn, never lower than the ride bar's. Once the sheet rests, the
  // stylesheet's own value (the same place) takes over again.
  let following=0,held=[];
  const settle=()=>{for(const node of held)node.style.removeProperty("--base");held=[];following=0;};
  function follow(){
    if(following)return;
    const step=()=>{
      const moving=panel.isConnected&&narrow.matches&&(!!drag||el.getAnimations().some(a=>a.playState==="running"));
      const nodes=moving?lifted().filter(node=>node&&!node.hidden):[];
      for(const node of held)if(!nodes.includes(node))node.style.removeProperty("--base");
      held=nodes;
      if(!moving){following=0;return;}
      const out=Math.max(0,panel.getBoundingClientRect().bottom-el.getBoundingClientRect().top);
      const base="max("+(Math.round(out)+10)+"px,calc(var(--rh-floor) + var(--rh-lift)))";
      for(const node of nodes)node.style.setProperty("--base",base);
      following=requestAnimationFrame(step);
    };
    following=requestAnimationFrame(step);
  }
  function setSnap(next){
    snap=next;el.dataset.snap=next;
    handle.setAttribute("aria-label",next==="full"?"Shrink panel":"Expand panel");
    panel.classList.toggle("al-sheet-full",shown&&next==="full");
    later();follow();
  }
  function sync(focus=true){
    const on=narrow.matches;
    if(on!==placed){
      placed=on;
      if(on)body.append(controls,riders);
      else{marks[0].after(controls);marks[1].after(riders);}
    }
    const want=on&&isOpen();
    if(want!==shown){
      shown=want;
      if(want){
        // Each time it opens at half height, wherever the last one was dragged.
        el.classList.add("al-sheet-drag");el.style.removeProperty("height");setSnap("half");
        void el.offsetHeight;el.classList.remove("al-sheet-drag");
        el.classList.add("al-sheet-open");panel.classList.add("al-sheeted");
        if(focus&&!el.contains(document.activeElement)){back=document.activeElement;el.focus({preventScroll:true});}
      }else{
        // (closed under a finger still on its handle: the drag ends with it)
        if(drag){drag=null;el.classList.remove("al-sheet-drag");}
        el.classList.remove("al-sheet-open");panel.classList.remove("al-sheeted","al-sheet-full");
        const at=document.activeElement;
        // (a tap on the scene leaves focus on the ride dialog itself)
        if(!at||el.contains(at)||!at.matches("button,input,select,textarea,a[href],[tabindex]:not([tabindex='-1'])")){
          const to=back?.isConnected&&!el.contains(back)?back:opener();
          to?.focus({preventScroll:true});
        }
        back=null;
      }
      later();follow();
    }
    // Riders is a long drawer: the sheet grows to full height if it doesn't fit.
    const now=!riders.hidden;
    if(shown&&now&&!ridersOpen)requestAnimationFrame(()=>{if(shown&&snap==="half"&&body.scrollHeight>body.clientHeight+1)setSnap("full");});
    ridersOpen=now;
  }
  handle.addEventListener("click",()=>{
    if(dragged){dragged=false;return;}
    if(shown)setSnap(snap==="full"?"half":"full");
  });
  handle.addEventListener("pointerdown",e=>{
    if(!shown||e.button>0)return;
    dragged=false;
    const start=el.offsetHeight;
    el.classList.add("al-sheet-drag");
    el.style.setProperty("height","100000px");
    const full=el.offsetHeight;
    el.style.setProperty("height",start+"px");
    drag={id:e.pointerId,y:e.clientY,start,full,half:panel.clientHeight/2,h:start,v:0,at:e.timeStamp,last:e.clientY};
    try{handle.setPointerCapture(e.pointerId);}catch{}
    follow();
  });
  handle.addEventListener("pointermove",e=>{
    if(!drag||e.pointerId!==drag.id)return;
    const dy=e.clientY-drag.y;
    if(!dragged&&Math.abs(dy)<5)return;
    dragged=true;
    const dt=Math.max(1,e.timeStamp-drag.at);
    drag.v=.7*(drag.last-e.clientY)/dt+.3*drag.v;
    drag.at=e.timeStamp;drag.last=e.clientY;
    drag.h=Math.max(0,Math.min(drag.full,drag.start-dy));
    el.style.setProperty("height",drag.h+"px");
  });
  // A drag the system takes back (pointercancel, or the capture lost without
  // a release) returns the sheet to the stop it was at: nothing is flung, and
  // no later hover is mistaken for the same drag.
  const release=(e,cancelled=false)=>{
    if(!drag||e.pointerId!==drag.id)return;
    const {h:height,half,full}=drag,v=e.timeStamp-drag.at>120?0:drag.v;
    drag=null;
    el.classList.remove("al-sheet-drag");
    if(!dragged||cancelled||!shown){el.style.removeProperty("height");dragged=false;follow();return;}
    // Settle where it's heading: a flick carries it on to the next stop.
    const aim=height+v*180;
    const to=[0,half,full].reduce((a,b)=>Math.abs(b-aim)<Math.abs(a-aim)?b:a);
    if(to===0){close();return;}
    el.style.removeProperty("height");
    setSnap(to===full?"full":"half");
  };
  handle.addEventListener("pointerup",e=>release(e));
  for(const type of ["pointercancel","lostpointercapture"])handle.addEventListener(type,e=>release(e,true));
  // Escape puts the sheet away from anywhere on the ride screen (focus can be
  // on the settings button behind it, or nowhere at all after the window was
  // resized); with no sheet out, Escape pauses as ever. The ride's dialog keeps
  // its keys to itself, so the ride screen listens for those from within it
  // and the document for one pressed with nothing focused.
  const escape=e=>{
    if(e.key!=="Escape"||e.defaultPrevented||!shown||!panel.isConnected)return;
    if(!panel.contains(e.target)&&e.target!==document.body&&e.target!==document.documentElement)return;
    e.preventDefault();e.stopPropagation();close();
  };
  panel.addEventListener("keydown",escape);
  document.addEventListener("keydown",escape);
  const watch=new MutationObserver(()=>sync());
  watch.observe(controls,{attributes:true,attributeFilter:["class"]});
  watch.observe(riders,{attributes:true,attributeFilter:["hidden"]});
  const change=()=>sync(false);
  narrow.addEventListener("change",change);
  return {el,scrim,sync,get open(){return shown;},
    stop(){watch.disconnect();narrow.removeEventListener("change",change);panel.removeEventListener("keydown",escape);document.removeEventListener("keydown",escape);cancelAnimationFrame(following);settle();}};
}
