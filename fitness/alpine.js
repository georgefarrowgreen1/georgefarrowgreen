// Indoor ride surface shared by Fitness and InFlite. Only loaded on request.
import {drawMap} from "./alpine-land.js";
import {h,icon} from "./ui.js";
import {elevation,instruments,rideDisplay,rideTools} from "./alpine-desktop.js";
import {roads,at,travel,spawn,plan,circuits,advance,riderPhysics,clamp,left,fork,roadGap,pedalStroke,paceGroup} from "./alpine-course.js";
import {createScene,kitColour} from "./alpine-scene.js";
import {lighting} from "./alpine-light.js";

const btn=(title,action,cls="")=>h("button"+cls,{type:"button",onclick:action},title);
const label=(name,node)=>h("label.rr-field",{},h("span",{text:name}),node);
const display=(n,d=0)=>Number.isFinite(n)?n.toFixed(d):"—";
function select(options,key,change) {
  const sel=h("select",{},options.map(([value,text])=>h("option",{value,text})));
  sel.value=key;
  sel.onchange=()=>{
    // A keyboard selection can rebuild both columns. Keep tab order anchored
    // to the same field instead of dropping focus to the document.
    const dialog=sel.closest("dialog");
    const index=dialog && sel===document.activeElement?[...dialog.querySelectorAll(".al-options select")].indexOf(sel):-1;
    change(sel.value);
    if(index>=0 && !sel.isConnected)dialog.querySelectorAll(".al-options select")[index]?.focus({preventScroll:true});
  };
  return sel;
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
// Interpolate between updates and stop predicting through stale data.
function forecast(r,now) {
  const dt=clamp((now-r.received)/1000,0,4);
  return travel({...r,name:"free"},r.speed*dt);
}
export function liveGroup(owner,active,position,change) {
  let session="",closed=false,timer,backoff=2000;
  let riders=[],message="Connecting…";
  async function send(op,data) {
    const res=await fetch("/api/fitness/ride-world",{method:"POST",credentials:"same-origin",
      headers:{"Content-Type":"application/json","X-Inflite-Route-Owner":owner},
      signal:AbortSignal.timeout(6000),keepalive:op==="leave",body:JSON.stringify({op,...data})});
    if(op==="leave")return;
    const result=await res.json();
    if(!res.ok)throw Object.assign(Error(result.error||"Live ride unavailable."),{status:res.status});
    return result;
  }
  const leave=id=>{if(id)send("leave",{session:id}).catch(()=>{});};
  function close(){
    if(closed)return;
    closed=true;clearTimeout(timer);leave(session);session="";riders=[];
  }
  async function sync(){
    if(closed || !active())return close();
    if(document.hidden && !position){
      timer=setTimeout(sync,2000);return;
    }
    const st=position?.(), now=performance.now();
    try{
      const packet=await send(st?session?"move":"join":"list",st?
        {edge:st.edge,s:st.s,dir:st.dir,speed:st.speed,pick:fork(st).choice,session}:undefined);
      if(closed || !active()){leave(packet.session);return close();}
      session=packet.session||"";
      const clock=performance.now();
      riders=packet.riders.filter(r=>roads[r.edge] && r.s<=roads[r.edge].length).map(r=>{
        const received=clock-clamp(packet.now-r.updated,0,12000)-(clock-now)*.5;
        // Blend small corrections over the next second without sliding across a fork.
        const was=riders.find(other=>other.id===r.id);
        const delta=was && was.edge===r.edge && was.dir===r.dir ?
          forecast(was,clock).s-(r.s+(clock-received)*.001*r.dir*r.speed):0;
        const slot=parseInt(r.id.slice(-5),16);
        return {...r,label:r.name||r.handle,received,correction:Math.abs(delta)<9?delta:0,
          synced:clock,kit:1+slot%5,lane:slot%2?.66:2.45};
      });
      message=riders.length?"":"No friends riding yet";
      backoff=st?2000:5500;
    }catch(e){
      if(closed)return;
      if([401,403,409].includes(e.status)) {
        message=e.message;close();change();return;
      }
      backoff=Math.min(backoff*1.6,8500);
      message="Reconnecting…";
    }
    if(closed)return;
    change();
    timer=setTimeout(sync,backoff);
  }
  sync();
  return {close,get message(){return message;},all(now=performance.now()){
    return riders.filter(r=>now-r.received<12000).map(r=>{
      const q=forecast(r,now);
      q.s=clamp(q.s+r.correction*clamp(1-(now-r.synced)/950),0,roads[q.edge].length);
      return q;
    });
  }};
}

// The setup map and the ride map use the same pan and zoom behaviour.
function mapControls(state,others=()=>[]) {
  const zoom=h("canvas.al-overview",{width:900,height:720,hidden:true});
  const cart={level:0};
  let drag;
  const mapView=()=>{
    if(zoom.hidden||!zoom.isConnected||!zoom.clientWidth)return;
    drawMap(zoom,state,others(),"full",cart);
    plus.disabled=cart.level===5;
    minus.disabled=!cart.level;
    reset.textContent=cart.level && cart.x==null?"World":"Locate";
  };
  const zoomBy=(n,pointer)=>{
    const level=clamp(cart.level+n,0,5);
    if(level===cart.level)return;
    if(pointer && level && cart.units){
      // Keep the terrain under the cursor fixed when zooming with a mouse.
      const rect=zoom.getBoundingClientRect(),centre=at(state);
      const shift=cart.units*(1-2**(cart.level-level));
      cart.x=clamp((cart.x??centre.x*(cart.level?1:0))+(pointer.clientX-rect.left-rect.width/2)*shift,-10600,10600);
      cart.z=clamp((cart.z??centre.z*(cart.level?1:0))+(pointer.clientY-rect.top-rect.height/2)*shift,-10600,10600);
    }
    cart.level=level;
    if(!cart.level)cart.x=cart.z=null;
    mapView();
  };
  const minus=btn("−",()=>zoomBy(-1)),plus=btn("+",()=>zoomBy(1));
  minus.setAttribute("aria-label","Zoom out");plus.setAttribute("aria-label","Zoom in");
  const reset=btn("Locate",()=>{
    cart.level=cart.level && cart.x==null?0:4;
    cart.x=cart.z=null;mapView();
  });
  const tools=h("div.al-map-tools",{hidden:true},minus,reset,plus);
  zoom.setAttribute("aria-label","Lago Alba terrain and roads. Drag to explore.");
  let wheelAt=-Infinity;
  zoom.addEventListener("wheel",e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||!e.deltaY)return;
    const direction=Math.sign(-e.deltaY);
    if(!cart.level && direction<0 || cart.level===5 && direction>0)return;
    e.preventDefault();
    if(e.timeStamp-wheelAt<110)return;
    wheelAt=e.timeStamp;zoomBy(direction,e);
  },{passive:false});
  zoom.onpointerdown=e=>{
    if(!cart.level)return;
    const p=at(state);
    drag={x:e.clientX,y:e.clientY,cx:cart.x??p.x,cz:cart.z??p.z,id:e.pointerId};
    zoom.setPointerCapture(e.pointerId);
  };
  zoom.onlostpointercapture=()=>drag=null;
  zoom.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return;
    cart.x=clamp(drag.cx+(drag.x-e.clientX)*cart.units,-10600,10600);
    cart.z=clamp(drag.cz+(drag.y-e.clientY)*cart.units,-10600,10600);
    if(!drag.pending)drag.pending=requestAnimationFrame(()=>{
      if(drag)drag.pending=0;
      if(zoom.isConnected)mapView();
    });
  };
  return {zoom,tools,cart,mapView,reset};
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
  return [["solo","Solo"],["friends","Friends · live"],["pace","Virtual pace group"]];
}
export function createWorld({owner,current,metric,profile:known,saveNumbers,redraw,restored}){
  styles();
  const unit=metric?"km":"mi", scale=metric?1000:1609.344;
  const high=alt=>Math.round(metric?alt:alt*3.28084)+(metric?" m":" ft");
  const far=m=>display(m/scale,1)+" "+unit;
  const near=m=>Math.round(metric?m:m*1.09361)+(metric?" m":" yd");
  let state=restored?.ride?.world||spawn("free"), mode="solo", selected="";
  const savedLight=restored?.ride?.lighting;
  let lightingMode=Object.hasOwn(lighting,savedLight)?savedLight:"day";
  let group=null,active=false,scene,frame=0,manual=false,watts=140,pace=27;
  let peers=[],pack,input={},rollout=0,clock=0,tag=0,stopDraw=()=>{},refresh=()=>{};
  // Measurements remain local unless the rider asks to update their private profile.
  const settings=restored?.ride?.physics ? {...restored.ride.physics} : {weight:known.weight,heightCm:known.heightCm,position:"hoods",bike:9};
  let remember=false,fields=[],rider,explore=false,showFPS=false;
  let endPreview=()=>{};
  const screen=rideDisplay();
  const summary=()=>h("div.al-summary",{},icon("ride",20),h("b",{},circuits[state.name].name),
    h("span",{},groupSelect().find(([id])=>id===mode)[1]));
  function measurements(){
    fields=[];
    const output=h("small"),row=h("div.al-measures");
    const text=()=>{
      rider=riderPhysics(settings.weight||75,settings.heightCm||175,settings.position,settings.bike||9);
      output.textContent=`Estimated CdA ${rider.cda.toFixed(3)} m² · ${metric?rider.mass.toFixed(1)+" kg":(rider.mass*2.20462).toFixed(1)+" lb"} total`;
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
    const box=h("div.al-fit",{},h("b",{},"Rider setup"),row,
      label("Riding position",select([["hoods","Hoods"],["tops","Upright"],["drops","Drops"]],settings.position,k=>{settings.position=k;text();})),
      output,h("label.al-remember",{},save,"Save height and weight to Fitness"));
    if(!settings.weight || !settings.heightCm) box.append(h("small",{},"Blank fields use the estimates shown."));
    text();return box;
  }
  function leave(){
    group?.close();group=null;
  }
  function stop(){
    active=false;endPreview();screen.leave();
    leave();cancelAnimationFrame(frame);stopDraw();stopDraw=refresh=()=>{};
    scene?.destroy();scene=null;
  }
  function setup(paused,hasSensor,gear=[]) {
    leave();endPreview();
    const course=h("section.rr-panel.al-course");
    const block=h("section.rr-panel.al-config");
    const route=plan(state.name,state.dir);
    const tour=circuits[state.name];
    const map=h("canvas",{width:262,height:232,"aria-label":"Lago Alba road network",role:"img"});
    drawMap(map,state,[],"preview");
    const preview=btn([map,h("span",{},"Map")],()=>{
      explore=!explore;expand();
      if(explore)details.scrollIntoView({block:"nearest"});
    },".al-preview");
    preview.setAttribute("aria-label","Explore route map");
    const trip=h("div.al-tour",{},h("div",{},h("small",{},"LAGO ALBA"),h("h3",{},tour.name),
      h("span",{},state.name==="free"?far(roads.reduce((s,r)=>s+r.length,0))+" of roads":far(route.length)+" · "+high(route.gain)+" ↑"),
      h("small",{},state.name==="free"?"Turn at any fork":tour.kind+" · "+display(route.steepest*100,1)+"% max")),preview);
    const details=h("div.al-explore");
    const controls=mapControls(state);
    const {zoom,tools,mapView}=controls;
    const wide=matchMedia("(min-width:880px)");
    const atlas=h("div.al-atlas",{},zoom,tools);
    details.append(atlas,h("div.al-key",{},
      ["Forest","Fields","Sand","Rock","Water"].map(label=>h("span",{},label))));
    if(!paused && state.name!=="free")details.append(elevation(state,route,controls,far,high));
    if(!paused && state.name==="free"){
      const forkInfo=fork(state);
      const first=h("div.al-first",{},h("b",{},"First junction"),h("span",{},near(left(state))));
      const buttons=[forkInfo.flat,forkInfo.high].map((r,k)=>{
        const button=btn([r.name,h("small",{},far(r.length)+(r.gain?" · "+high(r.gain)+" ↑":" · Flat"))],()=>{
          state.pick=k;selectTurn();mapView();
        });
        return button;
      });
      const selectTurn=()=>buttons.forEach((b,k)=>b.setAttribute("aria-pressed",String(k===fork(state).choice)));
      selectTurn();
      first.append(...(state.dir>0?buttons:buttons.slice().reverse()));
      details.append(first);
    }
    const expand=()=>{
      preview.setAttribute("aria-expanded",String(explore));
      preview.lastChild.textContent=explore?"Hide map":"Map";
      tools.hidden=zoom.hidden=details.hidden=!wide.matches&&!explore;
    };
    const observer=new ResizeObserver(mapView);
    observer.observe(zoom);
    wide.addEventListener("change",expand);
    endPreview=()=>{observer.disconnect();wide.removeEventListener("change",expand);};
    course.append(trip,details);expand();
    if(!paused) {
      const routeFields=h("div.al-picker",{},
        label("Route",select(Object.entries(circuits).map(([k,r])=>[k,r.name+" · "+r.kind]),state.name,k=>{
          state=spawn(k,state.dir);selected="";redraw();
        })),
        label("Direction",select([["1","Anticlockwise"],["-1","Clockwise"]],String(state.dir),dir=>{
          state=spawn(state.name,Number(dir));redraw();
        })));
      course.append(routeFields);
      if(route.climb && tour.mask && state.name!=="traverse")
        course.append(h("small",{},far(route.climb)+" to the first summit · "+display(100*route.list[0].gain/route.climb,1)+"% average"));
    }
    block.append(h("div.al-picker",{},
      label("Lighting",select(Object.entries(lighting).map(([k,v])=>[k,v.name]),lightingMode,k=>{lightingMode=k;})),
      label("Ride with",select(groupSelect(),mode,k=>{mode=k;selected="";redraw();}))));
    const frames=h("input",{type:"checkbox",checked:showFPS,onchange:()=>showFPS=frames.checked});
    if(mode==="pace")block.append(label("Group speed",select([18,22,27,32,38].map(v=>[String(v),display(v*1000/scale)+" "+unit+"/h"]),String(pace),v=>{pace=Number(v);})));
    if(mode==="friends" && !paused){
      const box=h("div.al-list",{role:"status"},"Checking friends…");
      block.append(h("small",{},"Mutual Fitness + followers riding live see your virtual position and speed while you ride."),box);
      const update=()=>{
        if(!current()||!group)return;
        const online=group.all();
        if(!online.some(r=>r.id===selected))selected="";
        box.replaceChildren(...(online.length?online.map(r=>{
          const b=btn([h("span",{},r.label,h("small",{},roads[r.edge].name)),h("b",{},r.id===selected?"Joining ✓":"Ride together")],
            ()=>{selected=r.id===selected?"":r.id;update();},".rr-sensor");
          b.setAttribute("aria-pressed",String(r.id===selected));return b;
        }):[h("small",{},group.message)]));
        if(selected)box.append(h("small",{},"Start beside your friend in free ride."));
      };
      group=liveGroup(owner,current,null,update);
    }
    block.append(h("label.al-remember",{},frames,"Show frame rate"));
    if(!hasSensor)block.append(h("small",{},"Use − and + for simulated power. Only sensor readings are saved."));
    return h("div.al-options",{},course,h("div.al-equipment",{},block,h("section.rr-panel",{},measurements()),...gear));
  }
  function start(ride,hasSensor) {
    endPreview();
    const other=selected && group?.all().find(r=>r.id===selected);
    if(other && !ride.world){
      state={...spawn("free",other.dir),edge:other.edge,s:other.s,pick:other.pick};
    }
    selected="";
    leave();
    state.speed=0;manual=!hasSensor;
    if(remember){
      const changed={};
      for(const k of ["weight","heightCm"])if(settings[k] && settings[k]!==known[k])changed[k]=known[k]=settings[k];
      saveNumbers(changed);
    }
    ride.physics={...settings};
    ride.lighting=lightingMode;
    ride.world=state;active=true;clock=performance.now();
    if(mode==="friends"){
      group=liveGroup(owner,()=>current() && active && !document.hidden,()=>state,()=>refresh());
    }
    if(mode==="pace"){
      rollout=0;
      pack={...state};
      peers=paceGroup(pack,0);
    }
  }
  function step(dt,values){
    clock=performance.now();
    input={pwr:values.pwr,spd:values.spd,cad:values.cad};
    const metres=advance(state,dt,input,rider,manual?watts:0);
    rollout+=dt;
    if(mode==="pace"){
      const road=at(pack),desired=Math.min(road.limit,pace/3.6*clamp(1-4*road.grade,.42,1.61));
      const start=Math.min(desired,state.speed+.1);
      const target=start+(desired-start)*clamp((rollout-12)/10);
      const old=pack.speed;
      pack.speed+=clamp(target-pack.speed,-2*dt,2.7*dt);
      if(dt<=5)travel(pack,(old+pack.speed)*.5*dt);
      peers=paceGroup(pack,rollout);
    }
    values.spd=state.speed;
    values.ele=at(state).y;
    return metres;
  }

  function mount(host,{pause,lap,adjust,release,hasPlan,control}){
    stopDraw(); cancelAnimationFrame(frame);
    scene?.destroy();scene=null;
    const canvas=h("canvas.al-road",{"aria-label":"3D ride through Lago Alba"});
    const panel=h("div.al-hud");
    const map=h("canvas",{width:382,height:254,role:"img","aria-label":"Your position"});
    const art=h("canvas.al-profile",{width:660,height:82,role:"img","aria-label":"Elevation over the next kilometre"});
    const gradient=h("b.al-grade");
    const {zoom,tools,cart,mapView,reset}=mapControls(state,()=>nearby(performance.now()));
    const toggleMap=()=>{
      if(lost){reset.click();return;}
      tools.hidden=zoom.hidden=!zoom.hidden;
      panel.classList.toggle("al-reading",!zoom.hidden);
      names.hidden=!zoom.hidden&&!desktop.wide.matches;
      mapBtn.setAttribute("aria-expanded",String(!zoom.hidden));
      mapView();
    };
    const mapBtn=btn([map,gradient],toggleMap,".al-map");
    mapBtn.setAttribute("aria-label","Toggle route map");
    mapBtn.setAttribute("aria-expanded","false");
    const data={};
    const stat=(key,unit)=>h("div",{},data[key]=h("b",{},"—"),h("span",{},unit));
    const power=stat("power","W");
    power.className="al-power";
    const source=h("span.al-source");
    const gauges=instruments();
    const sensors=h("section.al-card.al-sensors",{},power,stat("kg","W/kg"),stat("cad","RPM"),stat("hr","BPM"),source,gauges.history,gauges.split);
    const road=h("b"),ascent=h("span");
    const top=h("section.al-card.al-top",{},
      h("div.al-totals",{},stat("speed",unit+"/h"),stat("distance",unit),stat("height",metric?"m ↑":"ft ↑"),stat("time","Time")),
      h("div.al-heading",{},icon("mountain",18),road,ascent),art);
    const crowd=h("div.al-crowd");
    const names=h("div.al-names");
    const forkBox=h("div.al-turn",{hidden:true}),tip=h("div.al-tip",{hidden:true,role:"status"});
    const turnInfo=h("b"),options=h("div");
    forkBox.append(turnInfo,options);
    const target=h("div.al-target",{hidden:true});
    const reverse=btn("U-turn",()=>{
      state.dir*=-1;state.pick=null;state.name="free";state.speed=0;
      turnKey="";refresh();
    });
    const action=btn([h("i",{"aria-hidden":"true"}),"Pause"],pause,".al-pause");
    const mark=btn([icon("today",18),"Lap"],lap);
    const controls=h("div.al-buttons",{},reverse,mark,action);
    const tune=h("div.al-tune");
    const dial=(title,callback)=>{
      const down=btn("−",()=>callback(-1)),up=btn("+",()=>callback(1));
      down.setAttribute("aria-label","Decrease "+title);
      up.setAttribute("aria-label","Increase "+title);
      tune.append(h("div",{},down,h("span",{},title),up));
    };
    const effort=d=>{watts=clamp(watts+d*10,0,650);refresh();};
    if(manual)dial("Sim watts",effort);
    if(hasPlan || (control!=="free" && control!=="terrain"))dial(hasPlan?"Intensity":"Target",adjust);
    if(control!=="free")tune.append(btn("Release",release));
    const foot=h("div.al-actions",{},tune,controls);
    const loading=h("div.al-load",{role:"status"},"Building Lago Alba…");
    let status={},turnKey="",choices=[],lost=false;
    const nearby=now=>mode==="friends"?group?.all(now)||[]:mode==="pace"?peers:[];
    const show=msg=>{tip.textContent=msg;tip.hidden=!msg;};
    const choose=n=>{
      state.pick=n;state.name="free";
      if(mode==="pace" && pack.edge===state.edge && pack.dir===state.dir){
        pack.pick=n;pack.name="free";
      }
      refresh();
    };
    let tipTimer;
    const notice=msg=>{
      clearTimeout(tipTimer);show(msg);
      tipTimer=setTimeout(()=>show(""),3600);
    };
    const desktop=rideTools(panel,{screen,manual,pause:action,mark,reverse,map:mapBtn,effort,notice,
      turn:right=>{
        if(forkBox.hidden)return false;
        choose(Number(right===(state.dir>0)));
        return true;
      }});
    const navigation=h("div.al-navigation",{},top,target);
    panel.append(canvas,zoom,tools,names,sensors,navigation,mapBtn,crowd,forkBox,tip,foot,desktop.strip,desktop.help,loading);
    host.replaceChildren(panel);
    const resize=new ResizeObserver(()=>{if(active&&panel.isConnected)refresh();});
    resize.observe(panel);
    stopDraw=()=>{resize.disconnect();desktop.stop();clearTimeout(tipTimer);};
    const riding=()=>zoom.hidden||desktop.wide.matches&&!lost;
    function turns(){
      const n=fork(state),remain=left(state);
      if(remain>220){forkBox.hidden=true;return;}
      forkBox.hidden=false;
      const key=n.i+":"+state.dir;
      if(key!==turnKey){
        turnKey=key;
        choices=[n.flat,n.high].map((r,k)=>btn([h("strong",{},h("i",{class:k===Number(state.dir===1)?"al-right":"al-left","aria-hidden":"true"}),r.name),
          h("span",{},far(r.length)+(r.gain?" · "+high(r.gain)+" ↑":" · Flat"))],()=>choose(k)));
        options.replaceChildren(...(state.dir>0?choices:choices.slice().reverse()));
      }
      turnInfo.textContent="Junction in "+near(remain);
      choices.forEach((b,k)=>b.setAttribute("aria-pressed",String(k===n.choice)));
    }
    refresh=()=>{
      if(!active)return;
      const {values={},elapsed="00:00",distance=0,goal="",light=""}=status;
      const wattsShown=manual?watts:values.pwr;
      data.power.textContent=display(wattsShown);
      data.kg.textContent=display(wattsShown==null?null:wattsShown/rider.kg,1);
      data.cad.textContent=display(values.cad);
      data.hr.textContent=display(values.hr);
      gauges.update(status,wattsShown,desktop.wide.matches&&!panel.classList.contains("al-minimal"));
      const rate=showFPS && riding()?" · "+(scene?.fps||"…")+" fps":"";
      source.textContent=(manual?"Simulated":light||"Live sensors")+rate;
      data.speed.textContent=display(state.speed*3600/scale,1);
      data.distance.textContent=display(distance/scale,2);
      data.height.textContent=display(state.ascent*(metric?1:3.28084));
      data.time.textContent=elapsed;
      const r=roads[state.edge],p=at(state),g=p.grade*100;
      road.textContent=r.name;
      const peak=state.dir>0?r.climb-state.s:state.s-r.climb;
      const remain=left(state);
      if(remain<=220){
        const next=fork(state);
        ascent.textContent="Next · "+(next.choice?next.high:next.flat).name;
      }else if(r.gain && peak>0)ascent.textContent=(peak<1000?near(peak):far(peak))+" to summit";
      else ascent.textContent=(remain<1000?near(remain):far(remain))+" to fork";
      gradient.textContent=(g>.04?"+":"")+display(g,1)+"%";
      gradient.dataset.climb=g>6?"steep":g>2?"up":g< -1?"down":"flat";
      const others=nearby(performance.now());
      if(!desktop.wide.matches || zoom.hidden&&!panel.classList.contains("al-minimal") || lost){
        const width=desktop.wide.matches?506:382;
        if(map.width!==width){map.width=width;map.height=desktop.wide.matches?320:254;}
        drawMap(map,state,others);
      }
      mapView();
      names.hidden=!riding();
      profile(art,state);
      turns();
      target.hidden=!goal;
      target.textContent=goal;
      crowd.hidden=mode==="solo";
      if(mode!=="solo"){
        const wide=desktop.wide.matches;
        const height=panel.clientHeight;
        const limit=!wide?8:height<605?3:height<=740?4:7;
        const list=others.map((q,i)=>{
          const a=at(q),gap=wide?roadGap(state,q):null;
          const d=gap==null?Math.hypot(p.x-a.x,p.z-a.z,p.y-a.y):Math.abs(gap);
          return {who:q.label||"Pacer "+(i+1),d,speed:q.speed,kit:q.kit,gap,road:roads[q.edge].name};
        }).sort((a,b)=>a.d-b.d).slice(0,limit);
        if(wide && list.length){
          list.push({who:"You",speed:state.speed,kit:0,gap:0});
          list.sort((a,b)=>a.gap==null?Number(b.gap!=null):b.gap==null?-1:b.gap-a.gap);
        }
        crowd.replaceChildren(h("strong",{},icon("team",17),mode==="friends"?"Friends · live":"Pace group",h("b",{},String(others.length))),
          ...(group?.message?[h("div",{},group.message)]:[]),...list.map(({who,d,speed,kit,gap,road})=>{
            const dot=h("i",{"aria-hidden":"true"});
            dot.style.backgroundColor=kitColour(kit);
            const you=d==null;
            const offset=you?"":d>999?far(d):near(d);
            const direction=gap==null?"":gap>0?"↑ ":gap<0?"↓ ":"";
            const title=you?"Your speed":gap==null?road+" · "+offset+" away":
              gap===0?"Alongside":offset+(gap>0?" ahead":" behind");
            return h(you?"div.al-self":"div",{title},dot,h("span",{},who),
              h("b",{"aria-label":title},direction,offset),h("small",{},display(speed*3600/scale,1)+" "+unit+"/h"));
          }));
      }

    };
    function fallback(){
      scene?.destroy();scene=null;
      lost=true;loading.remove();canvas.hidden=true;zoom.hidden=tools.hidden=false;
      panel.classList.remove("al-reading");
      panel.classList.add("al-fallback");
      mapBtn.setAttribute("aria-expanded","true");names.hidden=true;
      cart.level=3;
      notice("3D unavailable · riding on the course map");
      refresh();
    }
    let last=0,budget=1000/60;
    const intervals=[];
    const motion=new Map(),reduced=matchMedia("(prefers-reduced-motion: reduce)");
    function cyclist(r,key,dt,cad,pedalling){
      if(!motion.has(key))motion.set(key,{rpm:0,angle:r.angle??r.kit??0,spin:0,stand:0,tuck:0});
      r.pose=pedalStroke(motion.get(key),dt,r.speed,at(r).grade,cad,pedalling);
      return r;
    }
    function animate(now){
      if(!active||!current()||tag!==instance)return;
      // Present on every animation callback, including 90, 120 and 144 Hz.
      const elapsed=last?now-last:0;
      last=now;
      // A short interval after a dropped frame is not a new refresh rate.
      if(elapsed>=3 && elapsed<40){
        intervals.push(elapsed);
        if(intervals.length===24){
          intervals.sort((a,b)=>a-b);
          budget=Math.min(1000/60,intervals[5]);
          intervals.length=0;
        }
      }
      const dt=clamp(elapsed*.001,0,.25);
      if(riding()){
        try{
          if(!scene)scene=createScene(canvas);
          const held=clamp((now-clock)/1000,0,.6);
          const st={...state};
          advance(st,held,input,rider,manual?watts:0);
          cyclist(st,"self",dt,input.cad,(manual?watts:input.pwr??input.spd??0)>0);
          const people=nearby(now).map((r,i)=>{
            const other=mode==="friends"?r:travel({...r},r.speed*held);
            const cad=mode==="pace" && other.speed>.25 && at(other).grade>-.045 ?
              clamp(40+other.speed*4.8+i%4*3,49,105):null;
            return cyclist(other,r.id||i,dt,cad,at(other).grade>-.045);
          });
          const labels=scene.render(st,people,lightingMode,now,settings.position,budget,reduced.matches);
          if(!labels){frame=requestAnimationFrame(animate);return;}
          loading.remove();
          if(labels.length||names.childElementCount){
            while(names.childElementCount>labels.length)names.lastChild.remove();
            labels.forEach(({x,y,text},i)=>{
              if(i>=names.childElementCount)names.append(h("span"));
              const el=names.children[i];
              if(el.textContent!==text)el.textContent=text;
              el.style.transform=`translate(${x*panel.clientWidth}px, ${y*panel.clientHeight}px) translate(-50%,-100%)`;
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
    return details=>{status=details;refresh();};
  }
  return {
    setup,summary,start,step,mount,stop,
    valid:()=>fields.every(el=>el.reportValidity()),
    grade:()=>at(state).grade,
    get name(){return circuits[state.name].name;}
  };
}
