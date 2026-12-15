// Indoor ride surface shared by Fitness and InFlite. Only loaded on request.
import {readPacingCourse} from "./roof/route-files.js";
import {drawMap} from "./alpine-land.js";
import {h,icon} from "./ui.js";
import {elevation,instruments,rideDisplay,rideTools} from "./alpine-desktop.js";
import {projectCourse,installCourse,IMPORTED,outfit,bikes,region,roadSurface,roads,at,travel,spawn,plan,circuits,advance,riderPhysics,clamp,left,fork,roadGap,pedalStroke,paceGroup} from "./alpine-course.js";
import {createScene,kitColour} from "./alpine-scene.js";
import {lighting,weatherLayer} from "./alpine-light.js";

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
  return travel({...r,name:r.edge===IMPORTED?"imported":"free"},r.speed*dt);
}
export function liveGroup(owner,active,position,change,{course,watch=false}={}) {
  let session="",closed=false,timer,backoff=2000,lastAck=-Infinity;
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
      const packet=await send(st?session?"move":"join":watch?"watch":"list",st?
        {edge:st.edge,s:st.s,dir:st.dir,speed:st.speed,pick:fork(st).choice,session,course,
          kit:st.outfit,lane:st.lane,
          broadcast:st.broadcast||undefined,scene:st.broadcast?st.scene:undefined}:{course});
      if(closed || !active()){leave(packet.session);return close();}
      session=packet.session||"";
      const clock=performance.now();lastAck=clock;
      riders=packet.riders.filter(r=>roads[r.edge] && r.s<=roads[r.edge].length).map(r=>{
        const received=clock-clamp(packet.now-r.updated,0,12000)-(clock-now)*.5;
        // Blend small corrections over the next second without sliding across a fork.
        const was=riders.find(other=>other.id===r.id);
        const delta=was && was.edge===r.edge && was.dir===r.dir ?
          forecast(was,clock).s-(r.s+(clock-received)*.001*r.dir*r.speed):0;
        const slot=parseInt(r.id.slice(-5),16);
        return {...r,label:r.name||r.handle,received,correction:Math.abs(delta)<9?delta:0,
          synced:clock,kit:r.outfit?.[0]??(1+slot%5),lane:r.lane??(slot%2?.66:2.45)};
      });
      message=riders.length?"":"No friends riding yet";
      backoff=st||watch?2000:5500;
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
  return {close,get publishing(){return !!session&&performance.now()-lastAck<12000;},get message(){return message;},all(now=performance.now()){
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
  const cart={level:0},bound=state.edge===IMPORTED?501000:24500;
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
      cart.x=clamp((cart.x??(cart.level?centre.x:cart.originX||0))+(pointer.clientX-rect.left-rect.width/2)*shift,-bound,bound);
      cart.z=clamp((cart.z??(cart.level?centre.z:cart.originZ||0))+(pointer.clientY-rect.top-rect.height/2)*shift,-bound,bound);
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
  zoom.setAttribute("aria-label","Route terrain and roads. Drag to explore.");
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
    cart.x=clamp(drag.cx+(drag.x-e.clientX)*cart.units,-bound,bound);
    cart.z=clamp(drag.cz+(drag.y-e.clientY)*cart.units,-bound,bound);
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
// The shared UTC cycle lets people entering the same world see the same
// fronts. A chosen forecast supplies the real wind in km/h instead.
export function conditions(sky,hours,height,now=Date.now()){
  const t=now/1000;
  const local=sky==="forecast"&&hours?.find(h=>h.t<=now&&now<h.t+36e5);
  const cold=height>810;
  if(local){
    const wet=clamp((local.rain||0)*.6+(local.code>=51?.28:0));
    const snow=local.code>=71&&local.code<=77||[85,86].includes(local.code);
    return {wet,snow,mist:local.code===45||local.code===48?.95:wet*.62,
      wind:local.wind||0,dir:local.dir||0,temp:local.temp??15,label:snow?"Snow":wet?"Rain":"Forecast"};
  }
  const dynamic=sky==="live"||sky==="forecast";
  const storm=clamp((Math.sin(t/128)+.53*Math.sin(t/51)-.42)*1.2);
  const wet=dynamic?storm:sky==="rain"||sky==="snow"?.86:0;
  const snow=sky==="snow"||dynamic&&cold&&wet>0;
  const wind=dynamic?9+4*Math.cos(t/47)+14*storm:sky==="clear"?0:19;
  const label=snow?"Snow":wet?"Rain":wind?"Breeze":"Clear";
  return {wet,mist:wet*.7,snow,wind,dir:dynamic?210+80*Math.sin(t/201):245,temp:snow?-3:18-height*.006,
    label:sky==="forecast"?"Simulated · "+label:label};
}
export function createWorld({owner,current,metric,profile:known,saveNumbers,redraw,restored,preferences,storage,ftp,activities=[],loadActivity}){
  styles();
  const unit=metric?"km":"mi", scale=metric?1000:1609.344;
  const high=alt=>Math.round(metric?alt:alt*3.28084)+(metric?" m":" ft");
  const far=m=>display(m/scale,1)+" "+unit;
  const near=m=>Math.round(metric?m:m*1.09361)+(metric?" m":" yd");
  let track=restored?.ride?.track||null, serial=0, busy=false, problem="", broadcast=false;
  installCourse(track);
  let state=restored?.ride?.world||spawn("free"), mode="solo", selected="";
  let kit=outfit(state.outfit||preferences),sky=restored?.ride?.sky||"live",forecastHours=null;
  let garageOpen=false,closeWatch=()=>{},replay;
  if(sky==="forecast")sky="live";
  const savedLight=restored?.ride?.lighting;
  let lightingMode=savedLight==="cycle"||Object.hasOwn(lighting,savedLight)?savedLight:"day";
  let group=null,active=false,scene,frame=0,manual=false,watts=140,pace=27;
  let peers=[],pack,input={},rollout=0,clock=0,tag=0,stopDraw=()=>{},refresh=()=>{};
  // Measurements remain local unless the rider asks to update their private profile.
  const settings=restored?.ride?.physics ? {...restored.ride.physics} : {weight:known.weight,heightCm:known.heightCm,position:"hoods",bike:bikes[kit[3]].mass};
  let remember=false,fields=[],rider,explore=false,showFPS=false;
  let endPreview=()=>{};
  const screen=rideDisplay();
  const summary=()=>h("div.al-summary",{},icon("ride",20),h("b",{},circuits[state.name].name),
    h("span",{},groupSelect().find(([id])=>id===mode)[1]));
  function measurements(){
    fields=[];
    const output=h("small"),row=h("div.al-measures");
    const text=()=>{
      rider=riderPhysics(settings.weight||75,settings.heightCm||175,settings.position,settings.bike||9,{frame:kit[3],wheel:kit[5],equal:settings.equal,ftp:ftp||220});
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
    active=false;endPreview();screen.leave();closeWatch();
    leave();cancelAnimationFrame(frame);stopDraw();stopDraw=refresh=()=>{};
    scene?.destroy();scene=null;
  }
  function setTrack(source){
    serial++;busy=false;problem="";selected="";track=source;
    installCourse(track);
    forecastHours=null;
    if(sky==="forecast")sky="live";
    if(track){state=spawn("imported");explore=true;}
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
    const box=h("div.al-anywhere",{},h("b",{},"Ride anywhere"),file,
      btn("Import GPX",()=>file.click()),btn("Use planned route",planned));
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
    if(track)box.append(h("small",{},"Generated scenery · automatic U-turns at each end"),
      label("Road surface",select([["Asphalt","Asphalt"],["Gravel","Gravel"]],track.surface||"Asphalt",v=>{state.surface=track.surface=v;})));
    return box;
  }
  function weatherPicker(){
    const choices=[["live","Changing weather"],["clear","Clear & calm"],["rain","Rain"],["snow","Snow"],["forecast",track?"Weather at route start":"InFlite Weather"]];
    const picker=select(choices,sky,key=>{
      if(key!=="forecast"){serial++;busy=false;sky=key;problem="";redraw();return;}
      prepare(async()=>{
        const res=await fetch(track?"/api/fitness/ride-weather":"/api/fitness/weather",{
          method:track?"POST":"GET",headers:{"Content-Type":"application/json","X-Inflite-Route-Owner":owner},
          signal:AbortSignal.timeout(9000),body:track?JSON.stringify({lon:track.place[0],lat:track.place[1]}):undefined});
        const data=await res.json();
        if(!res.ok||!data.hours?.some(h=>h.t<=Date.now()&&Date.now()<h.t+36e5))
          throw Error("No current forecast. Choose simulated weather or try again.");
        return ()=>{forecastHours=data.hours;sky=key;};
      });
    });
    return h("div.al-weather",{},label("Conditions",picker),
      track&&h("small",{},"Route weather sends the approximate start to InFlite Weather."),
      busy&&h("small",{role:"status"},"Loading…"),problem&&h("small",{role:"alert"},problem),
      sky==="forecast"&&h("small",{},conditions(sky,forecastHours,0).label+" · "+Math.round(conditions(sky,forecastHours,0).wind)+" km/h wind"));
  }
  function garage(){
    const names=["Ember","Lagoon","Iris","Gold","Sky","Rose","Carbon","Lime","Frost","Glacier"];
    const list=[names,["Warm","Umber","Peach","Bronze","Deep","Amber"],["Classic","Band","Split","Club stripes"],
      bikes.map(b=>b.name),names,["Shallow","Deep section","Aero disc"],["White","Carbon","Matching"],["White","Carbon","Matching"]];
    const paint=h("canvas",{width:300,height:170,"aria-hidden":"true"});
    const rack=h("div.al-rack");
    const panel=h("details.rr-panel.al-garage",{open:garageOpen,ontoggle:()=>{if(panel.isConnected)garageOpen=panel.open;}},
      h("summary",{},"Rider garage"),paint,rack);
    const note=h("small",{role:"status"});
    const update=()=>{
      const c=paint.getContext("2d");
      c.clearRect(0,0,300,170);c.lineJoin="round";c.lineCap="round";
      c.fillStyle=kitColour(kit[0]);
      const top=new Path2D("M16 35L58 16Q77 36 96 16L137 35L123 74L113 68L113 150H41V68L30 74Z");
      c.fill(top);c.save();c.clip(top);
      c.fillStyle="#15263c";
      if(kit[2]===1)c.fillRect(0,67,140,25);
      if(kit[2]===2)c.fillRect(77,0,70,170);
      if(kit[2]===3){c.rotate(-.45);for(let i=0;i<240;i+=22)c.fillRect(-80,i,200,8);}
      c.fillStyle="#102a4266";c.fillRect(0,134,135,16);c.fillRect(76,20,2,130);c.restore();
      for(const x of [172,264]){
        c.strokeStyle="#d4e5eb";c.lineWidth=kit[5]?7:3;c.beginPath();c.arc(x,105,30,0,Math.PI*2);c.stroke();
        if(kit[5]===2&&x===172){c.fillStyle="#47576a";c.fill();}
      }
      c.strokeStyle=kitColour(kit[4]);c.lineWidth=[4,6,3,7,5][kit[3]];
      c.stroke(new Path2D("M172 105L194 60L246 55L264 105M172 105H210L246 55M210 105L188 43H179M246 55L243 44H258V54"));
    };
    update();
    ["Jersey","Skin tone","Design","Bike","Frame colour","Wheels","Helmet","Shoes"].forEach((name,i)=>{
      const choice=select(list[i].map((v,j)=>[String(j),v]),String(kit[i]),v=>{
        kit[i]=Number(v);note.textContent="";update();
        if(i===3){settings.bike=bikes[kit[3]].mass;garageOpen=true;redraw();}
        if(i===5){garageOpen=true;redraw();}
      });
      if(i===0&&activities.length<5&&kit[0]!==9){
        choice.lastChild.disabled=true;choice.lastChild.textContent="Glacier · 5 outdoor rides";
      }
      rack.append(label(name,choice));
    });
    const fair=h("input",{type:"checkbox",checked:settings.equal,onchange:()=>{settings.equal=fair.checked;garageOpen=true;redraw();}});
    panel.append(h("label.al-remember",{},fair,"Equal equipment · standard road bike physics"),
      btn("Save kit on device",async()=>{
        try{await storage.put(["alpine-kit",owner],kit.slice());note.textContent="Kit saved";}
        catch{note.textContent="Couldn’t save this kit. It’s ready for this ride.";}
      }),note);
    return panel;
  }
  // The arena branch is on the lake side. The long passes are beyond
  // the shorter climbs. Keep touch and keyboard in physical road order.
  function turnOrder(index){
    const order=index===0||index===5?[2,0,1]:[0,1,2];
    return state.dir>0?order:order.reverse();
  }
  function setup(paused,hasSensor,gear=[]) {
    leave();endPreview();closeWatch();
    const course=h("section.rr-panel.al-course");
    const block=h("section.rr-panel.al-config");
    const route=plan(state.name,state.dir);
    const tour=circuits[state.name];
    const map=h("canvas",{width:262,height:232,"aria-label":track?"Imported course":"Lago Alba road network",role:"img"});
    drawMap(map,state,[],"preview");
    const preview=btn([map,h("span",{},"Map")],()=>{
      explore=!explore;expand();
      if(explore)details.scrollIntoView({block:"nearest"});
    },".al-preview");
    preview.setAttribute("aria-label","Explore route map");
    const trip=h("div.al-tour",{},h("div",{},h("small",{},track?"RIDE ANYWHERE":"ASTRA  /  LAGO ALBA"),h("h3",{},tour.name),
      h("span",{},state.name==="free"?far(roads.reduce((s,r)=>s+r.length,0))+" of roads":far(route.length)+" · "+high(route.gain)+" ↑"),
      h("small",{},state.name==="free"?"Turn at any fork":tour.kind+" · "+display(route.steepest*100,1)+"% max")),preview);
    const details=h("div.al-explore");
    const controls=mapControls(state);
    const {zoom,tools,mapView}=controls;
    const wide=matchMedia("(min-width:880px)");
    const atlas=h("div.al-atlas",{},zoom,tools);
    details.append(atlas,h("div.al-key",{},
      (track?["Forest","Fields","Rock"]:["Forest","Fields","Sand","Rock","Water"]).map(label=>h("span",{},label))));
    if(!paused && state.name!=="free")details.append(elevation(state,route,controls,far,high));
    if(!paused && state.name==="free"){
      const forkInfo=fork(state);
      const first=h("div.al-first",{},h("b",{},"First junction"),h("span",{},near(left(state))));
      const buttons=forkInfo.options.map((r,k)=>{
        const button=btn([r.name,h("small",{},far(r.length)+(r.gain?" · "+high(r.gain)+" ↑":" · Flat"))],()=>{
          state.pick=k;selectTurn();mapView();
        });
        return button;
      });
      const selectTurn=()=>buttons.forEach((b,k)=>b.setAttribute("aria-pressed",String(k===fork(state).choice)));
      selectTurn();
      first.append(...turnOrder(forkInfo.i).map(i=>buttons[i]));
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
          if(k!=="imported")setTrack(null);state=spawn(k,state.dir);selected="";redraw();
        })),
        label("Direction",select(track?[["1","Forward"],["-1","Reverse"]]:[["1","Anticlockwise"],["-1","Clockwise"]],String(state.dir),dir=>{
          state=spawn(state.name,Number(dir));redraw();
        })));
      const first=route.list[0];
      if(first.id===16||first.id===21){
        routeFields.append(label("Start point",select([["port","Harbour"],["arena","Arena approach"]],state.gate||"port",gate=>{
          state=spawn(state.name,state.dir);state.gate=gate;
          if(gate==="arena")state.s=state.dir===1?550:980;
          redraw();
        })));
      }
      if(!track&&state.name!=="free"&&first.gain>100){
        const split=Math.max(0,route.climb-2000);
        routeFields.append(label("Start point",select([["base","Valley start"],["final","Final 2 km to summit"],["top","Summit descent"]],state.gate||"base",gate=>{
          state=spawn(state.name,state.dir);state.gate=gate;
          travel(state,gate==="top"?route.climb:gate==="final"?split:0);redraw();
        })));
      }
      course.append(routeFields,anywhere());
      if(!state.gate&&route.climb && tour.mask && state.name!=="traverse")
        course.append(h("small",{},far(route.climb)+" to the first summit · "+display(100*route.list[0].gain/route.climb,1)+"% average"));
    }
    block.append(h("div.al-picker",{},
      label("Lighting",select([["cycle","Day to night"],...Object.entries(lighting).map(([k,v])=>[k,v.name])],lightingMode,k=>{lightingMode=k;})),
      label("Ride with",select(groupSelect(),mode,k=>{mode=k;selected="";redraw();}))));
    block.append(weatherPicker());
    const frames=h("input",{type:"checkbox",checked:showFPS,onchange:()=>showFPS=frames.checked});
    if(mode==="pace")block.append(label("Group speed",select([18,22,27,32,38].map(v=>[String(v),display(v*1000/scale)+" "+unit+"/h"]),String(pace),v=>{pace=Number(v);})));
    if(mode==="friends"){
      const live=h("input",{type:"checkbox",checked:broadcast,onchange:()=>broadcast=live.checked});
      block.append(h("label.al-remember",{},live,"Broadcast to mutual friends"),
        h("small",{},"Spectators see your virtual rider, speed, time and distance."+(track?" Everyone needs the same GPX.":"")));
    }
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
      group=liveGroup(owner,current,null,update,{course:track?.code});
    }
    block.append(btn("Watch live",()=>watch(),".al-watch"),h("label.al-remember",{},frames,"Show frame rate"));
    if(!hasSensor)block.append(h("small",{},"Use − and + for simulated power. Only sensor readings are saved."));
    return h("div.al-options",{},course,h("div.al-equipment",{},block,garage(),h("section.rr-panel",{},measurements()),...gear));
  }
  function sample(force=false){
    if(!force&&replay.length&&state.seconds-replay.at(-1)[0]<2)return;
    replay.push([state.seconds,state.edge,state.s,state.dir,state.speed,state.metres,state.lane,state.pick]);
  }
  function review(ride){
    replay=ride.replay||[];
    if(replay.length&&state.seconds>replay.at(-1)[0])sample(true);
    const peak=replay.reduce((a,p)=>!a||p[4]>a[4]?p:a,null);
    const card=()=>{
      const picture=h("canvas",{width:1200,height:700});
      const c=picture.getContext("2d"),g=c.createLinearGradient(0,0,1200,700);
      g.addColorStop(0,"#09293d");g.addColorStop(1,"#1b635e");c.fillStyle=g;c.fillRect(0,0,1200,700);
      c.fillStyle="#95ffd4";c.font="bold 36px system-ui";c.fillText("ASTRA   /   FITNESS +",72,88);
      c.fillStyle="white";c.font="bold 104px system-ui";c.fillText(far(ride.distance),72,250);
      c.font="bold 40px system-ui";
      c.fillText(high(state.ascent)+" ascent  ·  "+Math.round(state.seconds/60)+" min  ·  Virtual ride",72,335);
      const heights=replay.map(([,edge,s,dir])=>at({edge,s,dir}).y);
      let low=Infinity,highPoint=-Infinity;
      for(const y of heights){low=Math.min(low,y);highPoint=Math.max(highPoint,y);}
      c.beginPath();c.moveTo(0,700);
      heights.forEach((y,i)=>c.lineTo(1200*i/Math.max(1,heights.length-1),630-190*(y-low)/Math.max(10,highPoint-low)));
      c.lineTo(1200,700);c.fillStyle=kitColour(kit[0]);c.fill();
      const link=h("a",{href:picture.toDataURL(),download:"Astra-ride.png"});link.click();
    };
    return h("section.rr-panel.al-review",{},h("b",{},"Astra highlights"),
      peak&&h("small",{},"Peak speed · "+display(peak[4]*3600/scale,1)+" "+unit+"/h"),
      replay.length>1&&btn("Replay ride",()=>watch(replay)),
      replay.length>1&&btn("Watch fastest section",()=>watch(replay,Math.max(0,peak[0]-10))),
      peak&&btn("Download ride card",card));
  }
  function watch(recording,from=0){
    closeWatch();
    const hadGroup=!!group;
    leave();
    // Read-only feed. No recorder, trainer, microphone or local presence.
    const dialog=h("dialog.al-theatre",{"aria-label":recording?"Astra replay":"Astra live"});
    let on=true,feed,raf,view,selectedId="",angle="chase",prior=0,lastUi=-Infinity,lastVoice=-Infinity;
    let cursor=from,playing=true,index=0,focus,others=[],oldList="",wasLive=false;
    const motion=new Map();
    let video=h("canvas.al-video"),rain=weatherLayer(video);
    const board=h("div.al-standings"),caption=h("strong"),info=h("span");
    const empty=h("div.al-wait",{role:"status"},recording?"Loading replay…":"Looking for live rides…");
    const mapState={...state};
    const {zoom,tools,mapView,cart}=mapControls(mapState,()=>others);cart.theatre=true;
    const camera=select([["chase","Chase"],["wide","Wide"],["aerial","Aerial"],["map","Map"]],angle,v=>{
      angle=v;lastUi=-Infinity;
    });
    camera.setAttribute("aria-label","Spectator camera");
    const voice=h("input",{type:"checkbox"}),synth=window.speechSynthesis;
    const close=()=>{
      if(!on)return;
      on=false;feed?.close();cancelAnimationFrame(raf);view?.destroy();rain.destroy();
      if(voice.checked)synth?.cancel();
      dialog.close();dialog.remove();document.removeEventListener("visibilitychange",hidden);
      closeWatch=()=>{};
    };
    const done=()=>{close();if(hadGroup&&current())redraw();};
    const hidden=()=>{if(document.hidden)done();};
    closeWatch=close;
    dialog.oncancel=e=>{e.preventDefault();done();};
    document.addEventListener("visibilitychange",hidden);
    const top=h("header",{},h("b",{},recording?"ASTRA  /  REPLAY":"ASTRA  /  LIVE"),camera,
      synth&&h("label",{},voice,"Commentary"),btn("Close",done));
    dialog.append(video,zoom,tools,empty,top,board,h("footer",{},caption,info));
    document.body.append(dialog);dialog.showModal();
    let seek,play;
    if(recording){
      seek=h("input",{type:"range",min:0,max:recording.at(-1)[0],step:.1,value:from,"aria-label":"Replay time"});
      seek.oninput=()=>{cursor=seek.valueAsNumber;lastUi=-Infinity;};
      play=btn("Pause replay",()=>{
        if(cursor>=Number(seek.max))cursor=0;
        playing=!playing;play.textContent=playing?"Pause replay":"Play replay";
      });
      dialog.lastChild.append(play,seek);
    }else feed=liveGroup(owner,()=>on&&current(),null,()=>{lastUi=-Infinity;},{course:track?.code,watch:true});
    function playback(dt){
      cursor=Math.min(Number(seek.max),cursor+(playing?dt:0));
      if(cursor===Number(seek.max)){playing=false;play.textContent="Play replay";}
      while(index>0&&recording[index][0]>cursor)index--;
      while(index<recording.length-1&&recording[index+1][0]<=cursor)index++;
      const a=recording[index],b=recording[index+1]||a;
      const [t,edge,s,dir,speed,distance,lane,pick]=a;
      const portion=clamp((cursor-t)/Math.max(.001,b[0]-t));
      const ds=(b[5]-distance)*portion;
      return travel({...state,id:"replay",edge,s,dir,pick,lane:lane+(b[6]-lane)*portion,speed:speed+(b[4]-speed)*portion,
        label:"You",name:track?"imported":"free",broadcast:{metres:distance+ds,seconds:cursor}},ds);
    }
    function update(riders,now){
      const sorted=riders.slice().sort((a,b)=>b.broadcast.metres-a.broadcast.metres);
      const signature=sorted.map(r=>r.id+":"+r.label).join("|");
      if(signature!==oldList){
        oldList=signature;
        board.replaceChildren();
        if(!recording&&sorted.length){
          board.append(h("b",{},"Distance · est. gap"));
          for(const r of sorted){
            board.append(btn([h("span",{},r.label),h("b")],()=>{selectedId=r.id;lastUi=-Infinity;}));
          }
        }
      }
      if(!recording)sorted.forEach((r,i)=>{
        const row=board.children[i+1],gap=sorted[0].broadcast.metres-r.broadcast.metres;
        row.setAttribute("aria-pressed",String(focus.id===r.id));
        row.lastChild.textContent=i&&r.speed>1?"~+"+Math.round(gap/r.speed)+" s":far(r.broadcast.metres);
      });
      if(!focus)return;
      if(seek)seek.value=cursor;
      const speed=display(focus.speed*3600/scale,1);
      caption.textContent=focus.label+" · "+roads[focus.edge].name;
      const seconds=Math.floor(focus.broadcast.seconds);
      info.textContent=far(focus.broadcast.metres)+" · "+speed+" "+unit+"/h · "+Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
      if(voice.checked&&now-lastVoice>20000&&!synth.speaking){
        lastVoice=now;
        const grade=Math.round(100*at(focus).grade);
        synth.speak(new SpeechSynthesisUtterance(focus.label+" on "+roads[focus.edge].name+". "+
          (grade>1?"Climbing at "+grade+" percent. ":grade< -1?"Descending. ":"")+
          speed+(metric?" kilometres":" miles")+" per hour."));
      }
    }
    const reduced=matchMedia("(prefers-reduced-motion: reduce)");
    function animate(now){
      if(!current()||!on)return close();
      const dt=prior?clamp((now-prior)/1000,0,.5):0;
      prior=now;
      const riders=recording?[playback(dt)]:feed.all(now);
      focus=riders.find(r=>r.id===selectedId)||riders[0];
      others=riders.filter(q=>q!==focus);
      if(!focus){
        if(wasLive){
          view?.destroy();view=null;motion.clear();wasLive=false;
          const fresh=video.cloneNode(false);video.replaceWith(fresh);rain.destroy();
          video=fresh;video.hidden=true;rain=weatherLayer(video);
        }
        empty.hidden=false;zoom.hidden=tools.hidden=true;rain.draw(now,{},true);
        caption.textContent=info.textContent="";
        empty.textContent=feed.message&&feed.message!=="No friends riding yet"?feed.message:
          track?"No friends broadcasting on this course":"No mutual friends broadcasting in Astra";
      }else{
        selectedId=focus.id;wasLive=true;empty.hidden=angle==="map"||!!video.dataset.ready;
        empty.textContent="Rendering Astra…";
        video.hidden=angle==="map";zoom.hidden=tools.hidden=!video.hidden;
        if(angle==="map"){
          rain.draw(now,{},true);
          if(now-lastUi>240||!zoom.dataset.ready){Object.assign(mapState,focus);mapView();zoom.dataset.ready="true";}
        }else{
          try{
            if(!view)view=createScene(video);
            for(const r of riders){
              if(!motion.has(r.id))motion.set(r.id,{angle:0,rpm:0,spin:0,tuck:0,stand:0});
              r.pose=pedalStroke(motion.get(r.id),playing?dt:0,r.speed,at(r).grade,null);
            }
            focus.camera=angle;focus.conditions??=conditions(focus.scene?.weather||"live",null,at(focus).y);
            rain.draw(now,focus,reduced.matches);
            if(view.render(focus,others,recording?lightingMode:focus.scene?.light||"cycle",now,"hoods",1000/60,reduced.matches)&&!video.dataset.ready)
              video.dataset.ready="true";
          }catch{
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
    state.scene={light:lightingMode,weather:sky==="forecast"?snow?"snow":wet?"rain":"clear":sky};
    state.broadcast={metres:Math.round(state.metres),seconds:Math.floor(state.seconds)};
  }
  function start(ride,hasSensor) {
    endPreview();
    const other=selected && group?.all().find(r=>r.id===selected);
    if(other && !ride.world){
      state={...spawn(track?"imported":"free",other.dir),edge:other.edge,s:other.s,pick:other.pick,lane:(other.lane??1.41)>1.6?.68:2.52};
    }
    selected="";
    leave();
    state.surface=track?.surface;state.outfit=kit.slice();state.lane??=1.41;state.brake=false;
    state.metres??=ride.distance||0;state.seconds??=ride.s?.t?.at(-1)||0;
    state.speed=0;manual=!hasSensor;
    if(remember){
      const changed={};
      for(const k of ["weight","heightCm"])if(settings[k] && settings[k]!==known[k])changed[k]=known[k]=settings[k];
      saveNumbers(changed);
    }
    ride.track=track;ride.sky=sky;replay=ride.replay??=[];
    state.conditions=conditions(sky,forecastHours,at(state).y);
    broadcastState();
    sample();
    ride.physics={...settings};
    ride.lighting=lightingMode;
    ride.world=state;active=true;clock=performance.now();
    if(mode==="friends"){
      group=liveGroup(owner,()=>current() && active && !document.hidden,()=>state,()=>refresh(),{course:track?.code});
    }
    if(mode==="pace"){
      rollout=0;
      pack={...state,outfit:null};
      peers=paceGroup(pack,0);
    }
  }
  function step(dt,values){
    clock=performance.now();
    input={pwr:values.pwr,spd:values.spd,cad:values.cad};
    state.conditions=conditions(sky,forecastHours,at(state).y);
    const metres=advance(state,dt,input,rider,manual?watts:0,state.conditions,mode==="friends"?group?.all()||[]:mode==="pace"?peers:[]);
    state.seconds+=dt;state.metres+=metres;
    if(state.broadcast)broadcastState();
    sample();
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
    const canvas=h("canvas.al-road",{"aria-label":"Third-person ride through Astra"});
    const panel=h("div.al-hud"),rain=weatherLayer(canvas);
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
      state.dir*=-1;state.pick=null;state.name=track?"imported":"free";state.speed=0;
      turnKey="";refresh();
    });
    const steer=dir=>{state.targetLane=clamp((state.targetLane??state.lane)+dir*.45,-3.2,3.2);refresh();};
    const braking=btn("Brake",()=>{
      state.brake=!state.brake;braking.setAttribute("aria-pressed",String(state.brake));
      braking.textContent=state.brake?"Release brake":"Brake";refresh();
    });
    braking.setAttribute("aria-pressed","false");
    const line=h("b"),forces=h("span"),reserve=h("span");
    const racing=h("div.al-racing",{hidden:true},line,forces,reserve,
      h("div",{},btn("Move left",()=>steer(-1)),braking,btn("Move right",()=>steer(1))));
    const race=btn("Race",()=>{
      racing.hidden=!racing.hidden;race.setAttribute("aria-expanded",String(!racing.hidden));
    });
    race.setAttribute("aria-expanded","false");
    const action=btn([h("i",{"aria-hidden":"true"}),"Pause"],pause,".al-pause");
    const mark=btn([icon("today",18),"Lap"],lap);
    const controls=h("div.al-buttons",{},reverse,race,mark,action);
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
    const loading=h("div.al-load",{role:"status"},"Building Astra…");
    let status={},turnKey="",choices=[],lost=false;
    const nearby=now=>mode==="friends"?group?.all(now)||[]:mode==="pace"?peers:[];
    race.setAttribute("aria-label","Race controls");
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
    const desktop=rideTools(panel,{screen,manual,pause:action,mark,reverse,map:mapBtn,effort,notice,steer,braking,race,
      turn:right=>{
        if(forkBox.hidden)return false;
        choose(turnOrder(fork(state).i)[right===null?1:right?2:0]);
        return true;
      }});
    const navigation=h("div.al-navigation",{},top,target);
    panel.append(canvas,zoom,tools,names,sensors,navigation,mapBtn,crowd,forkBox,tip,foot,racing,desktop.strip,desktop.help,loading);
    host.replaceChildren(panel);
    const resize=new ResizeObserver(()=>{if(active&&panel.isConnected)refresh();});
    resize.observe(panel);
    stopDraw=()=>{rain.destroy();resize.disconnect();desktop.stop();clearTimeout(tipTimer);};
    const riding=()=>zoom.hidden||desktop.wide.matches&&!lost;
    function turns(){
      const n=fork(state),remain=left(state);
      if(track||remain>220){forkBox.hidden=true;return;}
      forkBox.hidden=false;
      const key=n.i+":"+state.dir;
      if(key!==turnKey){
        turnKey=key;
        const order=turnOrder(n.i);
        choices=n.options.map((r,k)=>btn([h("strong",{},h("i",{class:["al-left","al-straight","al-right"][order.indexOf(k)],"aria-hidden":"true"}),r.name),
          h("span",{},far(r.length)+(r.gain?" · "+high(r.gain)+" ↑":" · Flat"))],()=>choose(k)));
        options.replaceChildren(...order.map(i=>choices[i]));
      }
      turnInfo.textContent="Junction in "+near(remain);
      choices.forEach((b,k)=>b.setAttribute("aria-pressed",String(k===n.choice)));
    }
    refresh=()=>{
      if(!active)return;
      const {values={},elapsed="00:00",distance=0,goal="",light=""}=status;
      const wattsShown=manual&&state.reserve<1?Math.min(watts,rider.cp):manual?watts:values.pwr;
      const air=state.conditions;
      line.textContent=air.label+" · "+roadSurface(state)+" · "+display(air.wind*1000/scale)+" "+unit+"/h wind";
      forces.textContent=display(Math.abs(state.headwind||0)*3600/scale)+" "+unit+"/h "+(state.headwind<0?"tail":"head")+"wind · "+
        display(Math.abs(state.crosswind||0)*3600/scale)+" crosswind · "+display((state.draft||0)*100)+"% draft";
      reserve.textContent="Reserve "+display((state.reserve??20000)/200)+"% · "+(ftp?"FTP ":"Est. FTP ")+rider.cp+" W · Line "+display(state.lane,1)+" m";
      race.textContent=state.brake?"Braking":state.draft>.005?display(state.draft*100)+"% draft":"Race";
      data.power.textContent=display(wattsShown);
      data.kg.textContent=display(wattsShown==null?null:wattsShown/rider.kg,1);
      data.cad.textContent=display(values.cad);
      data.hr.textContent=display(values.hr);
      gauges.update(status,wattsShown,desktop.wide.matches&&!panel.classList.contains("al-minimal"));
      const rate=showFPS && riding()?" · "+(scene?.fps||"…")+" fps":"";
      source.textContent=(state.broadcast?(group?.publishing?"● Live · ":"Off air · "):"")+(manual?"Simulated":light||"Live sensors")+rate;
      data.speed.textContent=display(state.speed*3600/scale,1);
      data.distance.textContent=display(distance/scale,2);
      data.height.textContent=display(state.ascent*(metric?1:3.28084));
      data.time.textContent=elapsed;
      const r=roads[state.edge],p=at(state),g=p.grade*100;
      road.textContent=track?r.name:region(state.edge)+" · "+r.name;
      const peak=state.dir>0?r.climb-state.s:state.s-r.climb;
      const remain=left(state);
      if(track)ascent.textContent=(remain<1000?near(remain):far(remain))+" to turnaround";
      else if(remain<=220){
        const next=fork(state);
        ascent.textContent="Next · "+next.options[next.choice].name;
      }else if(r.gain>60 && peak>0)ascent.textContent=(peak<1000?near(peak):far(peak))+" to summit";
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
          list.push({who:"You",speed:state.speed,kit:kit[0],gap:0});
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
      rain.destroy();lost=true;loading.remove();canvas.hidden=true;zoom.hidden=tools.hidden=false;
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
      if(!riding())rain.draw(now,{},true);
      if(riding()){
        try{
          if(!scene)scene=createScene(canvas);
          const held=clamp((now-clock)/1000,0,.6);
          const st={...state};
          advance(st,held,input,rider,manual?watts:0,state.conditions,nearby(now));
          cyclist(st,"self",dt,input.cad,(manual?watts:input.pwr??input.spd??0)>0);
          const people=nearby(now).map((r,i)=>{
            const other=mode==="friends"?r:travel({...r},r.speed*held);
            const cad=mode==="pace" && other.speed>.25 && at(other).grade>-.045 ?
              clamp(40+other.speed*4.8+i%4*3,49,105):null;
            return cyclist(other,r.id||i,dt,cad,at(other).grade>-.045);
          });
          rain.draw(now,st,reduced.matches);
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
    review,destroy(){serial++;stop();installCourse(null);},
    valid:()=>!busy&&fields.every(el=>el.reportValidity()),
    grade:()=>at(state).grade,
    get name(){return circuits[state.name].name;}
  };
}
