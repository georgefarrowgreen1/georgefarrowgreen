// Desktop instruments for Astra. The preview follows the course on a
// separate position so exploring a climb can never move a recorded ride.
import {h,icon,svg} from "./ui.js";
import {spawn,at,travel,roads} from "./alpine-course.js";

export function survey(name,dir,length,steps=360){
  const position=spawn(name,dir);
  return Array.from({length:steps+1},(_,i)=>{
    if(i)travel(position,length/steps);
    return {...at(position),road:roads[position.edge].name,distance:i*length/steps};
  });
}

export function elevation(state,route,{cart,mapView},far,high){
  const points=survey(state.name,state.dir,route.length);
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
  const update=()=>{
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
    if(cart.level) {
      cart.x=i?p.x:null;cart.z=i?p.z:null;
    }
    mapView();
  };
  slider.oninput=update;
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
  const history=h("div.al-power-history",{},h("div",{},label,average),canvas);
  const split=h("div.al-split",{},index,timer);
  const sample=powerWindow();
  let last,previous,start;
  function update({seconds=0,lap=1,split="00:00"},watts,visible){
    start??=seconds;
    index.textContent="Lap "+lap;timer.textContent=split;
    const {readings,avg}=sample(seconds,watts);
    history.hidden=!readings.length;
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

export function rideTools(panel,{screen,manual,pause,mark,reverse,map,turn,effort,notice,steer,braking,race}){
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
  help.append(row("Choose at a fork","←","↑","→"),...(manual?[row("Simulated power","−","+")]:[]),
    row("Riding line","A","D"),row("Brake","B"),row("Race data","R"),row("Map","M"),row("Focus mode","H"),...(screen.available?[row("Full screen","F")]:[]),
    row("U-turn","U"),row("Mark lap","L"),row("Pause","P"),row("Shortcuts","?"));
  const strip=h("div.al-tools",{role:"group","aria-label":"Ride display"},focus,fullscreen,shortcuts);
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
    else if(key==="arrowleft"||key==="arrowright"||key==="arrowup"){
      if(!turn(key==="arrowup"?null:key==="arrowright"))return;
    }
    else if(!wide.matches || e.shiftKey && key!=="?" && key!=="+")return;
    else if(manual&&(key==="+"||key==="="||key==="-"))effort(key==="-"?-1:1);
    else {
      const action=shortcutsByKey[key];
      if(!action||action.hidden)return;
      if(!e.repeat)action.click();
    }
    e.preventDefault();
  };
  document.addEventListener("keydown",keys,{capture:true,signal});
  panel.addEventListener("pointerdown",e=>{
    if(!help.hidden&&!help.contains(e.target)&&!shortcuts.contains(e.target))showHelp(false);
  },{signal});
  wide.addEventListener("change",()=>{
    showHelp(false);
    panel.classList.remove("al-minimal");
    focus.setAttribute("aria-pressed","false");
  },{signal});
  return {strip,help,wide,stop:()=>events.abort()};
}
