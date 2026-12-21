// Display, instruments and sound for Astra. The preview follows the course on a
// separate position so exploring a climb can never move a recorded ride.
import {h,icon,svg} from "./ui.js";
import {spawn,at,travel,left,roads,TAU,clamp,smooth,crankRPM,roadViewGap,roadSurface,traffic,crowds,portal,cascades,village,IMPORTED,VOLCANO,volcano,chamber} from "./alpine-course.js";
import {cover,biomeAt,earthTown,railwayNear} from "./alpine-land.js";

export function survey(name,dir,length,steps=360,start=spawn(name,dir)){
  const position={...start};
  // A summit checkpoint previews only the remaining distance to the finish.
  const open=position.edge===IMPORTED&&!roads[IMPORTED].source.loop;
  if(open)length=left(position);
  return Array.from({length:steps+1},(_,i)=>{
    if(open)position.s=start.s+dir*length*i/steps;
    else if(i)travel(position,length/steps);
    return {...at(position),road:roads[position.edge].name,distance:i*length/steps};
  });
}

export function elevation(state,route,{cart,mapView,zoom},far,high){
  const points=survey(state.name,state.dir,route.length,360,state);
  const peak=Math.max(...points.map(p=>p.y));
  const base=Math.min(...points.map(p=>p.y));
  const canvas=h("canvas",{width:900,height:112,"aria-hidden":"true"});
  const c=canvas.getContext("2d"),w=canvas.width,height=canvas.height;
  const summary=h("b"),detail=h("span");
  const slider=h("input",{type:"range",min:0,max:points.length-1,step:1,value:0,"aria-label":"Explore elevation along the route"});
  const fill=c.createLinearGradient(0,0,0,height);
  fill.addColorStop(0,"#50dfc6bd");fill.addColorStop(1,"#42deb21a");
  const line=new Path2D();
  const x=i=>8+(w-16)*i/(points.length-1);
  const y=p=>height-14-(height-27)*(p.y-base)/Math.max(peak-base,12);
  points.forEach((p,i)=>line.lineTo(x(i),y(p)));
  const area=new Path2D(line);
  area.lineTo(w-8,height);area.lineTo(8,height);area.closePath();
  const update=(follow=true)=>{
    const i=slider.valueAsNumber,p=points[i];
    const grade=(100*p.grade).toFixed(1)+"%";
    summary.textContent=p.road;
    detail.textContent=[far(p.distance),high(p.y),grade].join(" · ");
    slider.setAttribute("aria-valuetext",summary.textContent+" · "+detail.textContent);
    c.clearRect(0,0,w,height);
    c.fillStyle="#ffffff26";
    for(let n=1;n<4;n++)c.fillRect(w*n/4,0,2,height);
    c.fillStyle=fill;c.fill(area);
    c.lineWidth=4;c.strokeStyle="#76f4ce";c.stroke(line);
    c.fillStyle="#fff";c.fillRect(x(i)-1,0,2,height);
    c.beginPath();c.arc(x(i),y(p),7,0,Math.PI*2);c.fill();
    cart.probe=i?p:null;
    if(follow&&cart.level) {
      cart.x=i?p.x:null;cart.z=i?p.z:null;
    }
    mapView();
  };
  // A tap inspects the same course sample as the accessible slider.
  // Keep the current map framing and ignore the click after a pan.
  let down;
  zoom.addEventListener("pointerdown",e=>{down=[e.clientX,e.clientY];});
  zoom.addEventListener("click",e=>{
    if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>6||!cart.units)return;
    down=null;
    const rect=zoom.getBoundingClientRect(),start=at(state);
    const x=(cart.x??start.x)+(e.clientX-rect.left-rect.width/2)*cart.units;
    const z=(cart.z??start.z)+(e.clientY-rect.top-rect.height/2)*cart.units;
    let nearest=-1,best=22*cart.units;
    points.forEach((p,i)=>{
      const d=Math.hypot(p.x-x,p.z-z);
      if(d<best){nearest=i;best=d;}
    });
    if(nearest<0)return;
    slider.value=nearest;update(false);
  });
  slider.oninput=()=>update();
  update();
  return h("div.al-survey",{},h("div",{},summary,detail),h("div.al-seek",{},canvas,slider));
}

// One sample per *ride second*. Gaps in power stay empty. Simulated data
// lives here only, completely separate from recorded samples and exports.
export function powerWindow(){
  const samples=[];
  return (second,watts)=>{
    if(samples.at(-1)?.second===second)samples.pop();
    samples.push({second,watts});
    while(samples[0].second<=second-60)samples.shift();
    const readings=samples.filter(p=>Number.isFinite(p.watts));
    const avg=readings.length?readings.reduce((n,p)=>n+p.watts,0)/readings.length:null;
    return {readings,avg};
  };
}

export function instruments(){
  const canvas=h("canvas",{width:456,height:74,"aria-hidden":"true"});
  const label=h("span"),average=h("b"),index=h("span"),timer=h("b");
  // (the lap and its clock are text nodes, rewritten only when they change: a
  // replaced node is a tree change that restyles the ride screen around it)
  const lapText=document.createTextNode(""),clockText=document.createTextNode("");
  index.append(lapText);timer.append(clockText);
  const history=h("div.al-power-history",{},h("div",{},label,average),canvas);
  const split=h("div.al-split",{},index,timer);
  const sample=powerWindow();
  let last,previous,start;
  function update({seconds=0,lap=1,split="00:00"}={},watts,visible){
    start??=seconds;
    const lapName="Lap "+lap,clock=String(split);
    if(lapText.data!==lapName)lapText.data=lapName;
    if(clockText.data!==clock)clockText.data=clock;
    const {readings,avg}=sample(seconds,watts);
    if(history.hidden!==!readings.length)history.hidden=!readings.length;
    if(!visible || !readings.length){last=null;return;}
    if(last===seconds && previous===watts)return;
    last=seconds;previous=watts;
    label.textContent="Last "+Math.min(seconds-start+1,60)+" s";
    average.textContent=Math.round(avg)+" W avg";
    const c=canvas.getContext("2d"),w=canvas.width,height=canvas.height;
    c.clearRect(0,0,w,height);
    const max=Math.max(200,...readings.map(r=>r.watts))*1.08;
    const y=n=>height-2-n/max*(height-3);
    c.fillStyle="#ffffff17";
    for(let i=0;i<60;i++)c.fillRect(i*w/60,0,w/60-2,height);
    for(const {second,watts} of readings){
      c.fillStyle=watts>=avg*1.18 && watts>0?"#ffb16d":"#5bf1ce";
      c.fillRect((59+second-seconds)*w/60,y(watts),w/60-2,height-y(watts));
    }
    c.fillStyle="#fcfffdb0";c.fillRect(0,y(avg),w,2);
  }
  return {history,split,update};
}

// Fullscreen must target the document, since the ride is a modal dialog.
// Only exit a session started by the rider using this control.
export function rideDisplay(){
  const root=document.documentElement;
  let owned=false,closed=false;
  return {
    get available(){return !!document.fullscreenEnabled && !!root.requestFullscreen;},
    get on(){return document.fullscreenElement===root;},
    async toggle(){
      if(this.on){await document.exitFullscreen();return;}
      closed=false;
      await root.requestFullscreen();
      owned=true;
      if(closed)this.leave();
    },
    changed(){if(!this.on)owned=false;},
    leave(){
      closed=true;
      if(owned && this.on)document.exitFullscreen().catch(()=>{});
      owned=false;
    }
  };
}

// Standard-mapped controllers only. Require a neutral sample after focus,
// connection and pause so an already-held shoulder cannot change load.
export function ridePad({steer,turn,shiftGear}){
  let armed=false,index=-1,stick=0,repeat=0,pressed=0;
  return (pad,now)=>{
    if(!pad?.connected||pad.mapping!=="standard"){
      armed=false;index=-1;
      return;
    }
    if(pad.index!==index){armed=false;index=pad.index;}
    const down=i=>pad.buttons[i]?.pressed;
    const bits=(down(4)?1:0)|(down(5)?2:0)|(down(14)?4:0)|(down(15)?8:0)|(down(12)?16:0);
    const x=pad.axes[0]||0;
    if(!armed){
      armed=bits===0&&Math.abs(x)<.25;
      pressed=stick=0;
      return;
    }
    if((bits&3)&&!(pressed&3)&&(bits&3)!==3)shiftGear?.(bits&1?-1:1);
    if(!(pressed&28)){
      if((bits&28)===4)turn(false);
      if((bits&28)===8)turn(true);
      if((bits&28)===16)turn(null);
    }
    pressed=bits;
    if(Math.abs(x)<.25)stick=0;
    if(Math.abs(x)>.55&&(Math.sign(x)!==stick||now>=repeat)){
      stick=Math.sign(x);
      repeat=now+250;
      steer(stick);
    }
  };
}

export function rideTools(panel,{screen,manual,pause,mark,reverse,map,turn,effort,notice,steer,braking,race,speaker,controls,gamepad,shiftGear}){
  const wide=matchMedia("(min-width:880px) and (min-height:521px)");
  const events=new AbortController(),signal=events.signal;
  const glyph=path=>svg(`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`);
  const button=(label,key,symbol,click)=>{
    return h("button",{type:"button",title:label+" ("+key+")","aria-label":label,"aria-keyshortcuts":key,onclick:click},symbol);
  };
  const focus=button("Focus mode","H",[glyph("M9 4H4v5m11-5h5v5M9 20H4v-5m11 5h5v-5m-5-3a3 3 0 1 1-6 0a3 3 0 1 1 6 0"),h("span",{},"Focus")],()=>{
    focus.setAttribute("aria-pressed",String(panel.classList.toggle("al-minimal")));
  });
  focus.setAttribute("aria-pressed","false");
  const fullscreen=button("Full screen","F",null,()=>{
    screen.toggle().catch(()=>notice("Full screen unavailable in this window"));
  });
  const sync=()=>{
    screen.changed();
    const label=screen.on?"Exit full screen":"Full screen";
    const path=screen.on?"M9 3v6H3m18 6h-6v6M3 3l6 6m6 6 6 6":"M3 10V3h7m4 18h7v-7M3 3l7 7m4 4 7 7";
    fullscreen.replaceChildren(glyph(path),h("span",{},label));
    fullscreen.title=label+" (F)";
    fullscreen.setAttribute("aria-label",label);
    fullscreen.setAttribute("aria-pressed",String(screen.on));
    fullscreen.hidden=!screen.available || !!document.fullscreenElement&&!screen.on;
  };
  document.addEventListener("fullscreenchange",sync,{signal});
  sync();
  const help=h("section.al-help",{hidden:true,"aria-label":"Ride shortcuts"});
  const showHelp=open=>{
    help.hidden=!open;
    shortcuts.setAttribute("aria-expanded",String(open));
  };
  const keyboard=glyph("M2 5h20v14H2zM6 9h.2m3.8 0h.2m3.8 0h.2m3.8 0h.2M6 12h.2m3.8 0h.2m3.8 0h.2m3.8 0h.2M8 15h8");
  const shortcuts=button("Keyboard shortcuts","?",keyboard,()=>showHelp(help.hidden));
  showHelp(false);
  const dismiss=h("button",{type:"button","aria-label":"Close shortcuts",onclick:()=>{showHelp(false);shortcuts.focus();}},icon("x",16));
  help.append(h("header",{},h("b",{},"Ride shortcuts"),dismiss));
  const row=(name,...keys)=>h("div",{},h("span",{},name),keys.map(key=>h("kbd",{},key)));
  help.append(row("Choose at a fork","1","2","3","4"),...(manual?[row("Simulated power","−","+")]:[]),
    ...(shiftGear?[row("Virtual gears","−","+")]:[]),
    row("Riding line","A","D"),row("Brake","B"),row("Race data","R"),row("Map","M"),row("Focus mode","H"),...(screen.available?[row("Full screen","F")]:[]),
    row("Ride sounds","S"),row("U-turn","U"),row("Mark lap","L"),row("Pause","P"),row("Shortcuts","?"));
  const strip=h("div.al-tools",{role:"group","aria-label":"Ride display"},focus,fullscreen,shortcuts);
  const placeSpeaker=()=>(wide.matches?strip:controls).prepend(speaker);
  placeSpeaker();
  speaker.setAttribute("aria-keyshortcuts","S");
  const bind=(control,key)=>{
    control.title=control.getAttribute("aria-label")||control.innerText||control.textContent;
    control.title+=" ("+key+")";
    control.setAttribute("aria-keyshortcuts",key);
  };
  bind(mark,"L");bind(pause,"P");bind(map,"M");bind(reverse,"U");
  const shortcutsByKey={a:{click:()=>steer(-1)},d:{click:()=>steer(1)},r:race,b:braking,p:pause,l:mark,u:reverse,m:map,h:focus,f:fullscreen,"?":shortcuts};
  const keys=e=>{
    if(e.defaultPrevented||e.altKey||e.metaKey||e.ctrlKey||e.isComposing||
      e.target.closest?.("input,textarea,select,[contenteditable=true]"))return;
    const key=e.key.toLowerCase();
    const expanded=map.getAttribute("aria-expanded")==="true" && !panel.classList.contains("al-fallback");
    if(key==="escape"&&!help.hidden){showHelp(false);shortcuts.focus();}
    else if(key==="escape"&&expanded)map.click();
    else if(/^[1-4]$/.test(key)){if(!turn(Number(key)-1))return;}
    else if(key==="arrowleft"||key==="arrowright"||key==="arrowup"){
      if(!turn(key==="arrowup"?null:key==="arrowright"))return;
    }
    else if(key==="s"&&!e.shiftKey){if(!e.repeat)speaker.click();}
    else if(shiftGear&&(key==="+"||key==="="||key==="-")){
      if(!e.repeat)shiftGear(key==="-"?-1:1);
    }
    // (the keys named on buttons shown at every size - Pause, Lap, U-turn, Map - work at every size)
    else if(!wide.matches && !"plum".includes(key) || e.shiftKey && key!=="?" && key!=="+")return;
    else if(manual&&(key==="+"||key==="="||key==="-"))effort(key==="-"?-1:1);
    else {
      const action=shortcutsByKey[key];
      if(!action||action.hidden)return;
      if(!e.repeat)action.click();
    }
    e.preventDefault();
  };
  document.addEventListener("keydown",keys,{capture:true,signal});
  if(gamepad&&navigator.getGamepads){
    const poll=ridePad({steer,turn,shiftGear});
    // Browsers can suspend polling for the entire time a window is away.
    // Forget held inputs immediately, even if a new pad reuses the same slot.
    const disarm=()=>poll(null);
    window.addEventListener("blur",disarm,{signal});
    document.addEventListener("visibilitychange",disarm,{signal});
    window.addEventListener("gamepaddisconnected",disarm,{signal});
    const interval=setInterval(()=>{
      if(document.hidden||!document.hasFocus()||!help.hidden||!panel.isConnected)return disarm();
      let pad;
      try{pad=Array.from(navigator.getGamepads()).find(p=>p?.connected&&p.mapping==="standard");}
      catch{clearInterval(interval);notice("Gamepad unavailable. Use the ride controls.");return;}
      poll(pad,performance.now());
    },50);
    signal.addEventListener("abort",()=>clearInterval(interval),{once:true});
  }
  panel.addEventListener("pointerdown",e=>{
    if(!help.hidden&&!help.contains(e.target)&&!shortcuts.contains(e.target))showHelp(false);
  },{signal});
  wide.addEventListener("change",()=>{
    placeSpeaker();
    showHelp(false);
    panel.classList.remove("al-minimal");
    focus.setAttribute("aria-pressed","false");
  },{signal});
  return {strip,help,wide,stop:()=>events.abort()};
}

// Astra ride sounds. All inputs are local to the ride, including the positions
// already visible in a group. Voice chat has a separate audio graph.

// Match the open stone galleries, enclosed tunnels and overhead rail decks
// in alpine-scenery. A bridge flashes by in a fraction of a second. Ease in
// over the approach so a fast rider can hear it between recorder ticks.
export function roadAcoustics(st){
  const {edge,s}=st,p=roads[edge]?at(st):null;
  const wood=p?cover(p.x,p.z,p.y)[0]:0;
  const shelter=clamp(Math.max(.46*wood,st.conditions?.shelter||0));
  const rail=railwayNear(roads[edge],s);
  const bridge=rail?smooth((22-Math.abs(s-rail))/18):0;
  const area=p&&biomeAt(p.x,p.z,roads[edge]);
  const town=p&&earthTown(roads[edge],p);
  const storm=st.conditions;
  const bank=p&&storm?.west!=null?clamp(p.fx*storm.south-p.fz*storm.west,-1,1):0;
  const tunnel=portal(edge,s),enclosed=edge>IMPORTED;
  // The weather already reduced the wind velocity. Dampen the noisy
  // rush in the lee of a ridge without changing its speed or pitch.
  const wind=(1-.22*shelter)*(1-.09*bridge)*(1-(enclosed?.72:.49)*tunnel);
  // Leaves scatter sound. Bare cuttings and open-sided galleries return
  // early reflections, but only a full vault sustains the tail.
  const rock=shelter*(1-wood);
  const early=Math.max(.22*rock,.46*bridge,(enclosed?.9:.71)*tunnel);
  const late=Math.max(.06*rock,.04*bridge,(enclosed?1:.28)*tunnel);
  const bias=clamp((st.lane||0)/3.2,-1,1)*tunnel;
  return {altitude:p?.y??0,bend:p?.bend??0,tunnel,wind,early,late,bias,rail,bank,area,town};
}

const engagement=r=>[1,1.5,2,1.25][r.outfit?.[5]]??1;
// Rim depth changes the resonance of the freewheel. Small differences in
// the hub shell stay with the bicycle even when a voice slot is reassigned.
function hubTone(r){
  const id=String(r.id??"");
  let key=0;
  for(let i=0;i<id.length;i++)key=(key*31+id.charCodeAt(i))|0;
  const variation=(Math.imul(key,2654435761)>>>0)/4294967296;
  return ([4900,4050,3100,3600][r.outfit?.[5]]??4900)*(.83+.34*variation);
}
// Resolve the closest wheels separately. The rest of the field shares a
// quiet rolling bed. Work and audio graph size stay bounded even in a bunch.
export function wheelMix(st,others=[]){
  const speed=clamp(st.speed,0,45),rolling=clamp(speed/2);
  const wheels=[];
  let pack=0,balance=0,rollRate=0,passing=0,passSide=0,passRate=0;
  let free=0,freeSide=0,freeRate=0;
  function distantHub(weight,pan,spin){
    free+=weight;
    freeSide+=weight*pan;
    freeRate+=weight*spin;
  }
  for(const r of others){
    if(r.ghost||!(r.speed>0))continue;
    // The next switchback can be just metres away across the hillside.
    const gap=roadViewGap(st,r);
    if(!Number.isFinite(gap)||Math.abs(gap)>=18)continue;
    // Project the smoothed wheel into the listener's frame. With opposite
    // headings both the lateral axis and the longitudinal velocity reverse.
    const facing=r.dir===st.dir?1:-1;
    const offset=facing*(r.pose?.line??r.lane??1.41)-(st.pose?.line??st.lane??1.41);
    const distance=Math.hypot(gap,offset,1); // ears above the wheel
    if(!(distance<18))continue;
    const pan=.95*offset/distance;
    const velocity=clamp(r.speed,0,45);
    const relative=speed-facing*velocity;
    const closing=clamp(relative*gap/distance,-32,32);
    const weight=clamp(r.opacity??1)*clamp(velocity/10)*smooth(1-distance/18)/(1+.23*(distance*distance-1));
    if(!rolling||!weight)continue;
    const doppler=343/(343-closing);
    const rate=Math.max(.05,velocity/10),spin=rate*doppler;
    const tyreRate=(.62+.38*rate)*doppler;
    // Both overtaking and being overtaken displace air. The rush follows
    // relative speed and trails the passing wheel by a couple of metres.
    const rush=clamp(Math.abs(relative)/(facing<0?16:6))*smooth(1-Math.abs(gap)/(closing<0?10:7));
    const airRate=(.74+.034*Math.min(30,Math.abs(relative)))*doppler;
    const pass=weight*rush*rush;
    passing+=pass;
    passSide+=pass*pan;
    passRate+=pass*airRate;
    pack+=weight;
    balance+=weight*pan;
    rollRate+=weight*tyreRate;
    // Live peers share just a coasting bit. Use the same fallback as the
    // on-screen cranks for older clients and pacers without that signal.
    const coast=r.cadence!=null?r.cadence===0:r.coasting??
      (Number.isFinite(r.effort)?r.effort<=0:roads[r.edge]&&at(r).grade<=-.045);
    if(wheels.length===4&&weight<wheels[3].weight){
      if(coast)distantHub(weight,pan,spin);
      continue;
    }
    const level=rolling*Math.sqrt(weight);
    // Behind the rider, shoulders shadow the brightest clicks. Preserve
    // a continuous frequency sweep through overlap and back into open air.
    const cutoff=(8700+3600*gap/distance)/(1+.062*distance);
    wheels.push({id:r.id??r,weight,pan,cutoff,spin,tone:hubTone(r),
      tyre:[.17*level,tyreRate],air:[.18*level*rush,airRate],
      hub:[coast?.21*level:0,spin*engagement(r)]});
    wheels.sort((a,b)=>b.weight-a.weight||(a.id<b.id?-1:a.id>b.id?1:0));
    if(wheels.length>4){
      const w=wheels.pop();
      if(w.hub[0])distantHub(w.weight,w.pan,w.spin);
    }
  }
  return {wheels,
    pass:[rolling*.095*Math.sqrt(Math.min(2,passing)),passing?passRate/passing:1,passing?passSide/passing:0],
    freewheels:[rolling*.12*Math.sqrt(Math.min(2,free)),free?freeRate/free:1,free?freeSide/free:0],
    bunch:[rolling*.135*Math.sqrt(Math.min(2,pack)),pack?rollRate/pack:1,pack?balance/pack:0]};
}

const silentLayer=Object.freeze([0,1,0]);
// Each layer has gain, playback rate and (for directional sounds) stereo pan.
// Road recordings are synthesised at 10 m/s, the chain at 90 rpm.
export function rideMix(st,{cad,pwr,spd},others=[],clock=Date.now()/1000,space=roadAcoustics(st),field=wheelMix(st,others)){
  const speed=clamp(st.speed,0,45),rolling=clamp(speed/2);
  const rpm=crankRPM(speed,cad,(pwr??spd??0)>0,st.virtualGear,st.parts);
  const turning=clamp(rpm/25),load=clamp((pwr||0)/650);
  const road=roadSurface(st),wet=st.conditions?.snow?0:clamp(st.conditions?.damp??st.conditions?.wet??0);
  const side=st.crosswind||0;
  const flow=Math.hypot(speed+(st.headwind||0),side);
  const air=flow*Math.sqrt(1-clamp(st.draft||0));
  const yaw=side/Math.max(1,flow)*(1-.78*space.tunnel);
  const rush=clamp(air/18),roll=rolling*Math.sqrt(clamp(speed/15));
  const wheels=Math.max(.05,speed/10),contact=roll*Math.sqrt(st.tyreBuzz||1);
  const snow=st.conditions?.snow?clamp(st.conditions.wet||0)*(1-space.tunnel):0;
  const turn=clamp(speed*speed*(space.bend||0)/6,-1,1);
  const pressure=st.brake?clamp(Number(st.brake)):st.autoBraking?.25:0;
  const rain=st.conditions?.snow?0:clamp(st.conditions?.wet||0);
  const exertion=smooth(((pwr||0)/(st.cp||250)-.32)/1.15);
  const effort=clamp(st.breath??exertion);
  const {edge,s,dir}=st,{altitude,tunnel}=space;
  const car=traffic(st,clock,others),gap=car?.gap||0;
  const coast=edge===29||edge===28||edge===16||edge===21||space.area==="coast"&&altitude<45;
  const woods=edge===27||edge===11||edge===3||edge===18||edge===19||space.area==="forest";
  const villageHere=space.town||village(edge,s);
  const distance=coast&&edge===29?Math.abs(s-9840):0;
  const daylight=(st.light??st.scene?.light)==="night"?0:1;
  const open=rolling*(1-tunnel),quiet=open*(1-.86*wet)*daylight;
  // Match the train in the vertex shader, including its 20 second circuit.
  // Pan in the cyclist's frame, shift pitch by relative radial speed and
  // fade inside the two covered portals before the train wraps around.
  const along=(s-space.rail)*dir;
  const across=((clock%20+30)%20-10)*13.2;
  const range=space.rail?Math.hypot(along,across,11):Infinity;
  const closing=space.rail?-(speed*along+13.2*across)/range:0;
  const viaduct=smooth((112-Math.abs(across))/32)*smooth((135-range)/44);
  const rollBy=open*.34*viaduct/(1+(range/30)**2);
  let falls=0;
  for(const site of cascades(edge))falls=Math.max(falls,smooth(1-Math.abs(site-s)/106));
  // The rumble carries over water before the rider reaches the island.
  // Crust breaking is close and directional. Its pitch stays independent
  // of the drivetrain, even on the return descent.
  let rumble=silentLayer,crackle=silentLayer,lava=0;
  if(edge===VOLCANO&&rolling){
    const [[shore,west],[east,quay]]=volcano.bridges;
    const near=smooth((s-shore)/(west-shore))*smooth((quay-s)/(quay-east));
    const vault=tunnel?chamber(s):0;
    let river=0,fall=0;
    for(const [a,b] of volcano.flows)river=Math.max(river,smooth((Math.min(s-a,b-s)+45)/70));
    if(river)for(const site of volcano.falls)fall=Math.max(fall,smooth(1-Math.abs(site-s)/44));
    lava=Math.max(river,tunnel*(.33+.67*vault));
    rumble=[rolling*(.085*near+.07*lava+.055*fall),.34+.042*Math.sin(s*.004)];
    crackle=[rolling*lava*(.106+.053*fall),.62+.09*Math.cos(s*.026),river?.64*dir:.24*dir*Math.sin(s*.059)];
  }
  return {
    rumble,crackle,
    birds:[quiet*(1-lava)*(woods?.125:!coast&&altitude<700?.057:0),.95+.06*Math.sin(s*.002),.42*Math.sin(s*.008)*dir],
    gulls:[coast?quiet*.087:0,edge===29?.92:1.07,-.43*dir],
    surf:[coast?open*.21*(1-smooth(distance/2600)):0,.88+.06*rush,(edge===29?.46:-.46)*dir],
    falls:[open*.42*falls,.99,.68*dir],
    fans:[open*(crowds(edge,s)?.34:villageHere?.135:0),1,.12*dir],
    traffic:[car?rolling*.38*car.fade/(1+(gap/13)**2):0,1+Math.tanh(gap/6)*((speed+12)/343),-.68],
    rail:[rollBy,343/(343-closing),.91*dir*across/range],
    thunder:[st.conditions?.thunder&&!st.conditions.snow?open*.38:0,.94,.7*(space.bank||0)],
    cobbles:[road==="Cobbles"?contact*.39:0,wheels],
    wind:[rolling*space.wind*.72*rush**1.4,.73+.51*rush,.55*yaw],
    tyre:[contact*(road==="Asphalt"?.34:.21)*(1-.6*snow),.62+.38*wheels],
    scrub:[contact*Math.abs(turn)*(road==="Gravel"?.29:.16)*(1-.65*snow),.67+.33*wheels,.24*turn],
    crunch:[contact*.36*snow,.6+.4*wheels],
    gravel:[road==="Gravel"?contact*.45:0,.52+.48*wheels],
    timber:[road==="Timber"?contact*.37:0,wheels],
    spray:[roll*.32*wet*(1-tunnel),.86+.14*wheels],
    brake:[roll*.38*Math.sqrt(pressure),.66+.34*wheels],
    chain:[rolling*turning*(.12+.17*load+.04*(st.stand||0)),clamp(rpm/90,.12,2.6)],
    hub:[rolling*(1-turning)*(.15+.15*roll),wheels*engagement(st)],
    rain:[open*rain*(.13+.09*rush),.9+.24*rush,clamp(side/12,-.65,.65)],
    breath:[rolling*effort*.28,.55+1.19*effort],
    pass:field.pass,bunch:field.bunch,freewheels:field.freewheels
  };
}

// Short, independent PCM loops. Native audio nodes run the mix between
// recorder ticks even with the map open or a slow graphics device.
const hz=24000;
async function textures(){
  let seed=7429;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
  const noise=()=>random()*2-1;
  async function loop(seconds,fill,channels=1){
    const b=new AudioBuffer({numberOfChannels:channels,length:Math.round(seconds*hz),sampleRate:hz});
    for(let channel=0;channel<channels;channel++){
      // Yield between channels while the rider is setting up. No audio
      // device needs to be open to prepare these samples.
      await new Promise(resolve=>setTimeout(resolve,0));
      const x=b.getChannelData(channel);
      fill(x);
      // Match layer loudness and retain headroom for transient clicks.
      let power=0;
      for(let i=0;i<x.length;i++)power+=x[i]*x[i];
      const scale=.115/Math.sqrt(power/x.length);
      for(let i=0;i<x.length;i++){
        const v=x[i]*scale;
        x[i]=v/Math.sqrt(1+v*v);
      }
    }
    return b;
  }
  // Band-limited turbulence with a slowly varying envelope. The edges
  // overlap so a change of wind speed never exposes a seam.
  function wash(x,low,high,gust){
    const a=1-Math.exp(-TAU*low/hz),b=1-Math.exp(-TAU*high/hz);
    let bass=0,mid=0,smooth=0,level=1,target=1;
    const overlap=1200;
    for(let i=0;i<x.length+overlap;i++){
      if(i%2400===0)target=1+gust*noise();
      level+=(target-level)*.0006;
      mid+=b*(noise()-mid);
      bass+=a*(mid-bass);
      smooth+=b*(mid-bass-smooth);
      const v=level*(smooth+.12*(mid-bass));
      if(i<x.length)x[i]=v;
      else{
        const j=i-x.length,t=j/overlap;
        x[j]=x[j]*t+v*(1-t);
      }
    }
  }
  // A short excitation rings into two damped modes of the material.
  function tap(x,time,pitch,decay,amplitude){
    const start=Math.round(time*hz),phase=TAU*pitch/hz,fall=Math.exp(-1/(hz*decay));
    for(let i=0;i<hz*decay*6;i++){
      x[(start+i)%x.length]+=amplitude*(noise()+Math.sin(i*phase)+.46*Math.sin(i*phase*1.73));
      amplitude*=fall;
    }
  }
  // Frequency sweeps have continuous phase and soft edges. The two calls
  // use different pitch ranges, harmonic content and phrase timing.
  function call(x,start,seconds,low,high,trill,amplitude=1){
    let phase=0;
    for(let j=0;j<seconds*hz;j++){
      const t=j/(seconds*hz),idx=(Math.floor(start*hz)+j)%x.length;
      phase+=TAU/hz*(low+(high-low)*t+trill*Math.sin(t*11));
      const wave=Math.sin(phase)+.29*Math.sin(phase*2)+.12*Math.sin(phase*3);
      x[idx]+=amplitude*wave*Math.sin(t*Math.PI)**1.8;
    }
  }
  const tyre=await loop(2.89,x=>wash(x,102,960,.13));
  return {
    wind:await loop(4.73,x=>wash(x,85,430,.36),2),
    tyre,bunch:tyre,
    birds:await loop(8.3,x=>{
      for(const start of [.36,3.1,5.83]){
        const f=1900+random()*1240;
        call(x,start,.16,f,f+610,73);
        call(x,start+.19,.12,f+530,f-264,110,.85);
        for(let i=0;i<3;i++)call(x,start+.38+.083*i,.065,f+700,f+380,57,.6);
      }
    }),
    gulls:await loop(10.2,x=>{
      for(const start of [1.22,6.7]){
        call(x,start,.54,820,1190,79);
        call(x,start+.38,.68,1370,722,28,.72);
        call(x,start+1.09,.25,1070,835,36,.48);
      }
    }),
    surf:await loop(6.4,x=>{
      wash(x,72,2410,.18);
      for(let i=0;i<x.length;i++)x[i]*=.18+.82*(.5+.5*Math.sin(i*TAU/x.length*2))**2;
    },2),
    falls:await loop(2.95,x=>wash(x,126,5260,.065)),
    fans:await loop(3.85,x=>{
      wash(x,300,1740,.26);
      for(let j=0;j<42;j++){
        const pitch=243+random()*326;
        call(x,random()*3.85,.36+random()*.8,pitch,pitch*1.54,24,.093);
      }
      for(let j=0;j<120;j++)tap(x,random()*3.85,650+random()*1200,.008,.48);
    },2),
    traffic:await loop(1.5,x=>{
      wash(x,81,1340,.086);
      for(let i=0;i<x.length;i++)x[i]+=.17*Math.sin(i*TAU*118/hz)+.071*Math.sin(i*TAU*236/hz);
    }),
    rail:await loop(2,x=>{
      // Two bogies per car over a rail joint, low motor and flange tones.
      wash(x,54,730,.08);
      for(const t of [0,.18,.79,.97,1.06,1.24,1.76,1.94]){
        tap(x,t,147,.044,.17);
        tap(x,t+.016,850,.026,.058);
      }
      for(let i=0;i<x.length;i++)x[i]+=.082*Math.sin(i*TAU*82/hz)+.033*Math.sin(i*TAU*375/hz);
    }),
    thunder:await loop(13,x=>{
      wash(x,34,134,.84);
      for(let i=0;i<x.length;i++){
        const t=i/hz;
        x[i]*=smooth(t*14)*Math.exp(-t*.62)*(.67+.33*Math.cos(t*7.3))*(1-smooth(t-7));
      }
    }),
    cobbles:await loop(2,x=>{
      for(let i=0;i<136;i++){
        const at=i/68+random()*.004;
        tap(x,at,108+random()*80,.012,.28+random()*.52);
        tap(x,at+.101,81+random()*35,.01,.29);
      }
    }),
    gravel:await loop(2.61,x=>{
      wash(x,250,2600,.36);
      for(let i=0;i<620;i++)tap(x,random()*2.61,340+random()*2250,.002,.08+random()**3*.69);
    }),
    timber:await loop(2.4,x=>{
      // A metre of wheelbase separates the two impacts at each joint.
      for(let i=0;i<120;i++){
        const v=i%12===0?.54:.04+.21*random(),time=i*.02+.0015*(1+noise());
        tap(x,time,128+random()*35,.014,v);
        tap(x,time+.101,92+random()*21,.018,.74*v);
      }
    }),
    spray:await loop(3.23,x=>{
      wash(x,1400,5100,.14);
      for(let i=0;i<306;i++)tap(x,random()*3.23,800+random()*2700,.003,random()*.38);
    },2),
    // Close, hard drops on a helmet shell, distinct from road spray.
    rain:await loop(3.13,x=>{
      for(let i=0;i<394;i++)tap(x,random()*3.13,530+random()*1610,.0029,.08+random()**4);
    }),
    pass:await loop(1.79,x=>wash(x,92,760,.41)),
    // Slight variation between breaths keeps them independent of the
    // crank rhythm. Exhalation is longer, darker and softer at the end.
    breath:await loop(6,x=>{
      wash(x,240,2740,.22);
      let low=0,start=0;
      for(const [end,depth] of [[1.93,1],[3.97,.89],[6,1.06]]){
        const stop=Math.round(end*hz);
        for(let i=start;i<stop;i++){
          const t=(i-start)/(stop-start),inhale=t<.39;
          low+=.18*(x[i]-low);
          const f=inhale?t/.39:clamp((t-.43)/.57);
          x[i]=depth*(inhale?.64*x[i]:(1.78-.91*f)*low)*Math.sin(Math.PI*f)**1.6;
        }
        start=stop;
      }
    }),
    brake:await loop(1.63,x=>wash(x,840,2400,.29)),
    chain:await loop(2,x=>{
      wash(x,460,3300,.13);
      // Three crank turns, 48 teeth per turn, two loaded strokes per turn.
      for(let i=0;i<144;i++){
        const force=.64+.36*Math.sin(i*TAU/24);
        tap(x,(i+.1+noise()*.05)/72,1250+random()*1440,.0024,force*(.65+.45*random()));
      }
    }),
    hub:await loop(6*2.15/10,x=>{
      // Six turns of a 2.15 m wheel and a 36-point ratchet.
      for(let i=0;i<216;i++){
        const time=(i+.08+noise()*.045)*2.15/360;
        tap(x,time,2250+random()*780,.00086,.5+random()*.5);
        tap(x,time+.00063,1120,.0014,.26);
      }
    }),
    // Beyond the four clear wheels, several unsynchronised ratchets coast
    // together. Whole click counts keep the clatter seamless at the join.
    freewheels:await loop(2.15,x=>{
      for(const count of [345,361,378,517,552,715]){
        const offset=random(),pitch=1450+random()*1560;
        for(let i=0;i<count;i++)
          tap(x,2.15*(i+offset)/count,pitch,.0009,.4+random()*.6);
      }
    }),
    shift:await loop(.14,x=>{
      tap(x,.001,2110,.003,.66);
      tap(x,.038,522,.007,1);
      tap(x,.045,1240,.004,.4);
    }),
    scrub:await loop(1.75,x=>wash(x,670,2700,.21)),
    crunch:await loop(2,x=>{
      // Clusters of small impacts as each patch of snow packs underneath
      // the front and rear tyres, separated by the same wheelbase as timber.
      wash(x,120,810,.34);
      for(let i=0;i<56;i++){
        const time=random()*2;
        for(let j=0;j<7;j++){
          const t=time+random()*.026,pitch=310+random()*1090;
          tap(x,t,pitch,.0028,.18);
          tap(x,t+.101,pitch*.85,.003,.12);
        }
      }
    })
  };
}

// The immutable buffers can be reused after pausing without keeping an
// audio device or an AudioContext open.
let bank;
export function prepareRideAudio(){
  return bank??=textures().catch(error=>{bank=null;throw error;});
}
export function rideMixer(ctx,{shift,...loops},options={}){
  const output=ctx.createGain();
  output.gain.value=0;
  if(options.mono){
    output.channelCount=1;
    output.channelCountMode="explicit";
  }
  output.connect(ctx.destination);
  const layers={};
  const panner=()=>!options.mono&&ctx.createStereoPanner?.();
  // Short early reflections and a darker tail from the road, drivetrain
  // and vehicles only. Route all returns through the same mute control.
  const reflections=ctx.createGain(),taps=[];
  for(const [seconds,gain,side] of [[.032,.32,-.58],[.056,.24,.67],[.109,.18,-.18],[.188,.11,.34]]){
    const delay=ctx.createDelay(.25),filter=ctx.createBiquadFilter(),level=ctx.createGain();
    delay.delayTime.value=seconds;
    filter.type="lowpass";filter.frequency.value=3400/(1+seconds*12);
    level.gain.value=0;
    taps.push({level,gain,side,early:seconds<.1});
    reflections.connect(delay);delay.connect(filter);filter.connect(level);
    const pan=panner();
    if(pan){pan.pan.value=side;level.connect(pan);pan.connect(output);}
    else level.connect(output);
  }
  function loop(buffer,offset=0){
    const player=ctx.createBufferSource(),level=ctx.createGain();
    player.buffer=buffer;
    player.loop=true;
    level.gain.value=0;
    player.connect(level);
    player.start(0,offset);
    let playing=false;
    function tune(gain,rate,now){
      if(!gain&&!playing)return;
      level.gain.setTargetAtTime(gain,now,.072);
      // Let the chain fade at its last pitch as the freehub takes over.
      if(gain){
        if(playing)player.playbackRate.setTargetAtTime(rate,now,.105);
        else player.playbackRate.setValueAtTime(rate,now);
      }
      playing=gain>0;
    }
    return {level,tune};
  }
  function layer(key,buffer,offset=0){
    const {level,tune}=loop(buffer,offset);
    if(["tyre","chain","hub","freewheels","bunch","pass","traffic","rail","brake","cobbles","gravel","scrub","timber","crackle"].includes(key))level.connect(reflections);
    const pan=["wind","freewheels","bunch","pass","rain","rail","thunder","birds","gulls","surf","traffic","fans","falls","scrub","crackle"].includes(key)&&panner();
    if(pan){level.connect(pan);pan.connect(output);}
    else level.connect(output);
    layers[key]={tune,pan};
  }
  for(const [key,buffer] of Object.entries(loops))layer(key,buffer,key==="bunch"?1.37:0);
  // Allocate only for riders within earshot. The fixed pool reuses local
  // samples at different phases. No new buffers, timers or nodes per pass.
  const voices=[];
  function addWheel(){
    const n=voices.length+1;
    const tyre=loop(loops.tyre,.57*n),hub=loop(loops.hub,.293*n);
    const shell=ctx.createBiquadFilter();
    shell.type="lowpass";shell.Q.value=4;
    hub.level.connect(shell);
    const filter=ctx.createBiquadFilter(),pan=panner();
    filter.type="lowpass";
    filter.Q.value=-3;
    tyre.level.connect(filter);shell.connect(filter);
    filter.connect(reflections);
    if(pan){filter.connect(pan);pan.connect(output);}
    else filter.connect(output);
    const voice={tyre,hub,shell,filter,pan};
    voices.push(voice);
    return voice;
  }
  function position(wheels,now){
    // Keep each wheel on its own loop when the order of the pack changes.
    for(const voice of voices){
      if(voice.id!=null&&!wheels.some(w=>w.id===voice.id)){
        voice.id=null;
        voice.tyre.tune(0,1,now);
        voice.hub.tune(0,1,now);
        voice.air?.tune(0,1,now);
      }
    }
    for(const w of wheels){
      const voice=voices.find(v=>v.id===w.id)||voices.find(v=>v.id==null)||addWheel();
      if(voice.tone!==w.tone){
        voice.shell.frequency.setTargetAtTime(w.tone,now,.026);
        voice.tone=w.tone;
      }
      voice.id=w.id;
      voice.filter.frequency.setTargetAtTime(w.cutoff,now,.09);
      if(voice.pan)voice.pan.pan.setTargetAtTime(w.pan,now,.072);
      voice.tyre.tune(...w.tyre,now);
      voice.hub.tune(...w.hub,now);
      if(w.air[0]&&!voice.air&&loops.pass){
        voice.air=loop(loops.pass,.317*(voices.indexOf(voice)+1));
        voice.air.level.connect(voice.filter);
      }
      voice.air?.tune(...w.air,now);
    }
  }
  let lastGear;
  return {
    volume(percent,now=ctx.currentTime){
      output.gain.setTargetAtTime(clamp(percent/100)**1.35,now,.009);
    },
    update(state,input,others,gear,now=ctx.currentTime){
      const space=roadAcoustics(state),field=wheelMix(state,others);
      const mix=rideMix(state,input,others,undefined,space,field);
      // Repitch and offset existing turbulence and impact samples. These
      // voices share the master fader and cost nothing on other routes.
      if(mix.rumble[0]&&!layers.rumble&&loops.wind)layer("rumble",loops.wind,2.19);
      if(mix.crackle[0]&&!layers.crackle&&loops.crunch)layer("crackle",loops.crunch,.63);
      position(field.wheels,now);
      // Vary the four existing returns, never retune a running delay.
      // The nearer wall makes a stronger first reflection on its side.
      for(const {level,gain,side,early} of taps){
        const strength=early?space.early*(1+.15*side*space.bias):space.late;
        level.gain.setTargetAtTime(gain*strength,now,early?.045:.11);
      }
      // Follow the estimated sprocket shown by the bike. The first reading
      // after coasting or resuming isn't a shift.
      if(gear&&lastGear&&gear!==lastGear&&mix.chain[0]){
        const click=ctx.createBufferSource(),level=ctx.createGain();
        click.buffer=shift;
        click.playbackRate.value=gear>lastGear?1.06:.89;
        level.gain.value=.24;
        click.connect(level);level.connect(output);level.connect(reflections);
        click.start(now);
      }
      lastGear=mix.chain[0]?gear:null;
      for(const key in layers){
        const {tune,pan}=layers[key],[gain,rate,side]=mix[key];
        tune(key==="breath"&&options.breath===false?0:gain,rate,now);
        if(pan)pan.pan.setTargetAtTime(side,now,.14);
      }
    }
  };
}

// Open synchronously from Start, Resume or the speaker button. A blocked
// audio output must never interrupt recording, graphics or trainer control.
export function rideAudio(unavailable,options){
  let context,mixer,timeout,volume,latest;
  function close(){
    clearTimeout(timeout);
    const old=context;
    if(!old)return;
    const release=()=>old.close().catch(()=>{});
    if(mixer&&old.state==="running"&&!document.hidden){
      mixer.volume(0);
      setTimeout(release,65);
    }else release();
    context=mixer=null;
  }
  const fail=()=>{close();unavailable();};
  return {
    volume(level){
      if(!level)return close();
      volume=level;
      try{
        if(!context){
          const ctx=context=new AudioContext();
          const blocked=()=>{if(context===ctx)fail();};
          ctx.resume().catch(blocked);
          prepareRideAudio().then(samples=>{
            if(context!==ctx)return;
            mixer=rideMixer(ctx,samples,options);
            mixer.volume(volume);
            // Unmute at the current speed without waiting for a sensor tick.
            if(latest)mixer.update(...latest);
          }).catch(blocked);
          if(ctx.state!=="running")timeout=setTimeout(()=>{if(ctx.state!=="running")blocked();},1800);
        }
        mixer?.volume(level);
      }catch{fail();}
    },
    update(...values){
      latest=values;
      try{mixer?.update(...values);}catch{fail();}
    },
    close
  };
}

export function rideSoundControls(){
  // This device's output level stays out of ride files and shared telemetry.
  // A negative saved level keeps the previous volume while muted.
  let volume=55;
  const options={breath:true,mono:false};
  try{
    const saved=Number(localStorage.getItem("astra:ride-volume"));
    if(Number.isInteger(saved)&&saved&&Math.abs(saved)<=100)volume=saved;
    options.breath=localStorage.getItem("astra:ride-breath")!=="false";
    options.mono=localStorage.getItem("astra:ride-mono")==="true";
  }catch{}
  if(volume>0&&globalThis.AudioContext)prepareRideAudio().catch(()=>{});
  function setup(){
    const rows=document.createDocumentFragment();
    rows.append(soundLevel().row);
    for(const [key,label] of [["breath","Rider breathing"],["mono","Mono ride audio"]]){
      const box=h("input",{type:"checkbox",checked:options[key],onchange:()=>{
        options[key]=box.checked;
        try{localStorage.setItem("astra:ride-"+key,String(box.checked));}catch{}
      }});
      rows.append(h("label.al-remember",{},box,label));
    }
    return rows;
  }
  function soundLevel(change){
    const number=h("span",{"aria-hidden":"true"});
    const slider=h("input",{type:"range",min:0,max:100,step:1,"aria-label":"Ride volume",
      oninput:()=>set(slider.valueAsNumber||-Math.abs(volume))});
    function sync(){
      slider.value=Math.max(0,volume);
      number.textContent=volume>0?volume+"%":"Off";
      slider.setAttribute("aria-valuetext",number.textContent);
    }
    function set(value){
      volume=value;
      try{localStorage.setItem("astra:ride-volume",String(volume));}catch{}
      sync();
      change?.();
    }
    sync();
    return {row:h("label.al-volume",{},"Ride volume",slider,number),sync,toggle:()=>set(-volume)};
  }
  function live(notice){
    const speaker=h("button.al-sound",{type:"button","aria-label":"Ride sounds",onclick:()=>level.toggle()},svg(`<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
      <path d="M3 9h4l5-4v14l-5-4H3z"/>
      <path class="al-waves" d="M16 8q4 4 0 8M19 5q7 7 0 14"/>
      <path class="al-muted" d="m16 10 5 5m0-5-5 5"/></svg>`));
    const syncSound=()=>{
      speaker.setAttribute("aria-pressed",String(volume>0));
      speaker.title=(volume>0?"Mute":"Enable")+" ride sounds (S)";
    };
    const sound=rideAudio(()=>{
      volume=-Math.abs(volume);level.sync();syncSound();
      notice("Ride audio unavailable · tap the speaker to retry");
    },options);
    const level=soundLevel(()=>{
      syncSound();
      sound.volume(Math.max(0,volume));
    });
    syncSound();
    sound.volume(Math.max(0,volume));
    return {sound,speaker,row:level.row};
  }
  return {setup,live};
}
