// This screen can load before WebGL, bluetooth or a world download.
import {h, icon, svg} from "./ui.js";
import {ridePreferences} from "./astra-identity.js";
import {riderPortrait} from "./astra-portrait.js";

const listenIcon=on=>svg(`<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3Z"/><path d="${on?"M16 8q4 4 0 8m3-11q6 7 0 14":"M16 10l5 5m0-5-5 5"}"/></svg>`);
const keys=["auto","coast","pass"];
const names={auto:"Automatic",coast:"Coast",pass:"Alpine"};
export function landscape(hour,choice,route){
  const phase=hour<6||hour>=21?"night":hour<9?"dawn":hour<17?"day":"dusk";
  const shore=/(?:bay|coast|riviera|solara|sea|sol-|isles-|skeld-|aurelia-|nordfjord-|lake)/i.test(route||"");
  const coast=choice==="auto"?(route?shore:phase==="day"):choice==="coast";
  return {phase,coast};
}

// Wind through the trees with a slow surf swell on the coast. No sound
// until a gesture and no audio graph kept alive during a ride.
function breeze(coast){
  const ctx=new AudioContext();
  try{
    const size=ctx.sampleRate*6,noise=ctx.createBuffer(1,size,ctx.sampleRate);
    const samples=noise.getChannelData(0);
    for(let i=0;i<size;i++)samples[i]=Math.random()*2-1;
    const source=ctx.createBufferSource(),volume=ctx.createGain(),low=ctx.createBiquadFilter();
    source.buffer=noise;source.loop=true;
    low.type="lowpass";low.frequency.value=coast?1150:650;low.Q.value=.3;
    const pulse=ctx.createOscillator(),depth=ctx.createGain();
    pulse.frequency.value=coast?.126:.074;
    depth.gain.value=coast?.034:.017;volume.gain.value=.049;
    pulse.connect(depth).connect(volume.gain);
    source.connect(low).connect(volume).connect(ctx.destination);
    source.start();pulse.start();
    return ctx;
  }catch(e){ctx.close();throw e;}
}

export function welcome(home,storage,notice){
  const scene=home.querySelector(".aw-scene");
  const cloud=h("div.aw-clouds",{"aria-hidden":"true"});
  home.prepend(cloud);
  let audio,state,choice="auto",owner=null,route;
  const mute=h("button.aw-circle",{type:"button","aria-label":"Ambient sound","aria-pressed":"false",title:"Ambient sound"},listenIcon(false));
  const scenic=h("button.aw-circle",{type:"button"},icon("mountain",20));
  const header=home.querySelector(".aw-install");
  header.prepend(scenic,mute);
  function silence(){
    audio?.close().catch(()=>{});audio=null;
    mute.setAttribute("aria-pressed","false");mute.replaceChildren(listenIcon(false));
  }
  mute.onclick=async()=>{
    if(audio)return silence();
    try{
      const next=audio=breeze(state.coast);
      await audio.resume();
      if(next!==audio)return;
      mute.setAttribute("aria-pressed","true");mute.replaceChildren(listenIcon(true));
    }catch{silence();notice("Sound is unavailable on this device.");}
  };
  function paint(){
    const next=landscape(new Date().getHours(),choice,route);
    const label="Scenery · "+names[choice]+" · Switch to "+names[keys[(keys.indexOf(choice)+1)%keys.length]];
    scenic.title=label;scenic.setAttribute("aria-label",label);
    home.dataset.phase=next.phase;
    if(next.coast!==state?.coast){
      silence();home.dataset.region=next.coast?"coast":"pass";
      const src=next.coast?"/astra-coast.webp":"/astra-pass.webp";
      // A chosen change of scenery cross-fades; the first picture simply appears.
      if(scene.getAttribute("src")!==src){
        const swap=()=>{scene.src=src;return scene.decode().catch(()=>{});};
        if(state&&document.startViewTransition&&!still())document.startViewTransition(swap);
        else swap();
      }
    }
    state=next;
    scenic.replaceChildren(icon(state.coast?"wave":"mountain",20));
  }
  scenic.onclick=()=>{
    choice=keys[(keys.indexOf(choice)+1)%keys.length];paint();
    if(owner)storage.put(["astra-region",owner],choice).catch(()=>notice("Couldn’t save the scenery on this device."));
    notice("Scenery · "+names[choice]);
  };
  document.addEventListener("visibilitychange",()=>document.hidden?silence():paint());
  window.addEventListener("pagehide",silence);
  paint();
  return {
    pause(value){if(value)silence();home.classList.toggle("aw-paused",value);},
    set(id,preferred,favourite){
      if(id===null&&owner===null)return;
      if(id!==owner)silence();
      owner=id;choice=keys.includes(preferred)?preferred:"auto";route=favourite;paint();
    }
  };
}

const still=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
// Count a figure up from zero once it's on screen; the final text is set at once for reduced motion.
export function countUp(el,value,{duration=900}={}){
  el.textContent=String(value);
  if(!(value>0)||still()||!el.animate)return;
  const start=performance.now();
  const step=now=>{
    if(!el.isConnected)return;
    const t=Math.min(1,(now-start)/duration),eased=1-Math.pow(2,-10*t);
    el.textContent=String(t<1?Math.round(value*eased):value);
    if(t<1)requestAnimationFrame(step);
  };
  el.textContent="0";
  requestAnimationFrame(step);
}
const local=(storage,group,id)=>storage.get([group,id]).catch(()=>null);
const recentKey="astra-recent";
export async function noteRide(storage,owner,a,sum){
  const old=await local(storage,recentKey,owner);
  // Only a short local summary, no traces, file contents or sensor data.
  const row={at:a.start,dist:sum.dist,secs:sum.secs};
  const recent=Array.isArray(old)?old.filter(r=>r&&r.at!==a.start):[];
  await storage.put([recentKey,owner],[row,...recent].slice(0,3));
}
const recentDate=at=>{
  const day=new Date(at),today=new Date();
  const days=Math.round((new Date(today.toDateString())-new Date(day.toDateString()))/864e5);
  return days===0?"today":days===1?"yesterday":day.toLocaleDateString(undefined,{day:"numeric",month:"short"});
};
const capital=text=>text[0].toUpperCase()+text.slice(1);
export const rideLength=secs=>{
  const m=Math.max(1,Math.round(secs/60));
  return m<60?m+" min":Math.floor(m/60)+" h"+(m%60?" "+m%60+" min":"");
};
function rows(recent,history){
  const combined=new Map();
  for(const a of history||[])if(a?.indoor&&a?.sport==="ride"&&(a.device==="InFlite · Astra"||a.sum?.astraMap)){
    combined.set(a.start,{at:a.start,...a.sum});
  }
  if(Array.isArray(recent))for(const a of recent)if(a)combined.set(a.at,a);
  return [...combined.values()].filter(a=>[a.at,a.secs,a.dist].every(n=>Number.isFinite(n)&&n>=0)&&a.at<=8640000000000000)
    .sort((a,b)=>b.at-a.at).slice(0,3);
}

export async function riderHome({rider,storage,scene,panel,primary,ride}){
  const id=rider.id,metric=rider.data?.prefs?.units!=="imperial";
  const [prefs,book,portrait,recent,region]=await Promise.all([
    ridePreferences(storage,id),local(storage,"astra",id),riderPortrait(storage,id).catch(()=>null),
    local(storage,recentKey,id),local(storage,"astra-region",id)
  ]);
  if(!panel.isConnected)return;
  scene.set(id,region,(prefs.favorites[0]||prefs.last)?.route);
  const length=n=>(n/(metric?1000:1609.344)).toFixed(1)+(metric?" km":" mi");
  const quietly=panel.closest(".aw-still");
  const item=(label,value)=>{const figure=h("strong",{},String(value));if(!quietly)countUp(figure,value);return h("div",{},figure,h("span",{},label));};
  const hero=h("div.aw-portrait",{},portrait);
  const awards=h("div.aw-tally",{},item("Rides",book?.rides||0),item("Summits",book?.peaks?.length||0),
    item("Medals",Object.keys(book?.weeks||{}).length));
  const trips=rows(recent,rider.acts);
  const history=h("div.aw-recent",{},h("h3",{},icon("trend",17),"Recent rides"),
    trips.length?trips.map(a=>h("div",{},h("span",{},capital(recentDate(a.at))),h("strong",{},length(a.dist)),h("span",{},rideLength(a.secs)))):
      h("p",{},"Your first saved ride will appear here."));
  const favourites=h("div.aw-routes",{},h("h3",{},icon("bookmark",16),"Favourites"),
    prefs.favorites.length?prefs.favorites.map(f=>h("button",{type:"button",onclick:e=>ride(e,{astraRoute:f})},f.name,icon("chev",15))):
      h("p",{},"Save a route in ride setup for next time."));
  panel.replaceChildren(h("div.aw-summary",{},h("h2",{},"Your rider"),hero,awards),
    ...(book?.honours?.length?[h("div.aw-award",{},icon("medal",17),String(book.honours.at(-1)))]:[]),
    history,favourites);
  if(prefs.last){
    // The next ride leads Home: the last route set up, ready to go again.
    const when=Number.isFinite(prefs.last.at)?"Last set up "+recentDate(prefs.last.at):"Your last setup";
    primary.classList.add("aw-next");
    primary.replaceChildren(h("span",{},h("small.aw-next-eyebrow",{},icon("loop",14),"Next ride · Quick Ride"),
      h("strong",{},prefs.last.name),h("small",{},when+(prefs.last.workout?" · with your workout":""))),icon("chev",21));
    primary.setAttribute("aria-label","Quick Ride");
    primary.onclick=e=>ride(e,{quickRide:true});
    primary.title="Use your last setup. Pedalling with live power can start a recent solo ride automatically.";
  }else{
    primary.replaceChildren(icon("sparkle",18),prefs.onboarded?"Review rider setup":"Guided setup");
    primary.onclick=e=>ride(e,{onboarding:true});
  }
  primary.hidden=false;
}
