// Standalone browser host. Use the same recorder, profile conventions and FIT
// upload as Fitness, without mounting any of the other apps on this origin.
import {h,icon,svg,macBeta,macImage,macRelease} from "./ui.js";
import {me,signInWord,handback,upload,gzip,fileOf} from "./account.js";
import {approvePhone,phoneLink,signInWithPhone} from "./astra-qr.js";
import {welcome,riderHome,noteRide} from "./astra-home.js";
import {accountPanel} from "./astra-access.js";
import {astraLogin,hasTrust,restoreRider} from "./astra-licence.js";
import {idb} from "./roof/idb.js";
import {openRecorder} from "./ride-recorder.js";
import {summarise} from "./load.js";
import {readAny,fitFromActivity} from "./formats.js";

const home=document.querySelector(".aw-home"),launch=home.querySelector(".aw-launch");
const note=home.querySelector(".aw-note"),notice=text=>{note.classList.remove("aw-done");note.textContent=text;};
// A finished job gets a mint capsule with a check that springs in.
const done=text=>{
  note.classList.add("aw-done");
  note.replaceChildren(h("span.aw-tick",{"aria-hidden":"true"},icon("check",16)),text);
};
const intro=home.querySelector(".aw-intro"),slogan=intro.textContent;
const glyph=path=>svg(`<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`);
const arrow=()=>glyph('<path d="M4 12h16m-7-7 7 7-7 7"/>');
const keyIcon=()=>glyph('<path d="M10 13a6.5 6.5 0 1 1 2 2L5 22H2v-4l2-2h3v-3z"/><circle cx="16.5" cy="7.5" r="1"/>');
home.querySelector(".aw-sport").prepend(icon("ride",24));
home.querySelector(".aw-install").append(
  h("span",{id:"aw-req"}, macBeta ? "macOS 14+ · Unsigned" : "macOS 14 or later"),
  h("a",{href:macRelease+macImage,download:macImage,rel:"noreferrer noopener",
    "aria-label":"Download for Mac","aria-describedby":"aw-req"},
    icon("download",18),h("span",{},"Download for Mac"),h("b",{}, "Mac")),
  h("a",{href:"mailto:geo@inflite.ai?subject=Astra%20for%20Mac","aria-label":"Contact support",title:"Contact support"},
    icon("info",18),h("span",{},"Contact support"),h("b",{},"Support")));
const scene=welcome(home,idb,notice);
const action=(label,onclick)=>h("button.aw-action",{type:"button",onclick},label,arrow());
const loginKey="astra:sign-in";
let session=new AbortController(),installPrompt=null;
// Chrome and Edge offer installation; keep the offer for the account menu.
addEventListener("beforeinstallprompt",e=>{e.preventDefault();installPrompt=e;if(rider)render();});
addEventListener("appinstalled",()=>{installPrompt=null;if(rider)render();});
let rider,standalone,recorder,busy=false,redirecting=false,epoch=0,cleanupPhone;
const intent=location.hash;
const pairing=phoneLink(intent);
let settings=intent==="#account",switching=false;
const activating=intent==="#create";

async function signIn(){
  if(redirecting||rider)return;
  redirecting=true;
  notice("");
  launch.replaceChildren(h("div.aw-progress",{},"Opening InFlite…"));
  try{
    const {word,ask}=await signInWord();
    sessionStorage.setItem(loginKey,JSON.stringify({word,at:Date.now()}));
    const params=new URLSearchParams({signin:"fitness",ask,back:location.origin+"/",jar:"shared"});
    location.assign("https://inflite.ai/auth/#"+params);
  }catch{
    redirecting=false;
    render();
    notice("Allow browser storage to sign in with InFlite.");
  }
}
async function separate(step){
  if(busy||redirecting||recorder||(rider&&step!=="account"))return;
  busy=true;
  try{
    notice("");
    if(step==="account"){
      if(!standalone||await accountPanel(standalone)!=="renew")return;
      step="renew";
    }
    const account=step==="phone"?await signInWithPhone():await astraLogin(step,{account:standalone,withInFlite:signIn});
    if(!account)return;
    standalone=rider=account;
    render();
    if(account.warning)notice(account.warning);
    launch.querySelector(".aw-action").focus({preventScroll:true});
    if(settings){settings=false;queueMicrotask(()=>separate("account"));}
  }finally{busy=false;}
}
function logout(){
  if(!standalone||busy||recorder)return;
  dismissPhone();
  const old=standalone;
  rider=standalone=null;
  old.logout().catch(()=>{});
  render();
  notice("Signed out of Astra.");
  launch.querySelector(".aw-secondary").focus({preventScroll:true});
}
async function phone(event,send){
  if(!rider||busy||recorder)return;
  const active=rider,current=()=>rider===active,metric=rider.data?.prefs?.units!=="imperial";
  const trigger=event.currentTarget;
  busy=trigger.disabled=true;
  try{
    const {openHandoff,openPhone}=await import("./astra-club.js");
    if(!current())return;
    dismissPhone();
    cleanupPhone=send?openHandoff(active.id,current,standalone?.link,metric):openPhone(active.id,current,metric,standalone?.link);
  }catch{notice("Couldn’t open the phone controls. Try again.");}
  finally{busy=trigger.disabled=false;}
}

// Say what this browser can do before the ride, not after it starts.
function browserNote(header=false){
  const ready=!!navigator.bluetooth?.requestDevice;
  if(header)return ready&&h("p.aw-browser.aw-ready",{},h("span",{"aria-hidden":"true"}),"Trainer pairing ready");
  if(ready)return null;
  return h("p.aw-browser",{},icon("info",18),h("span",{},h("b",{},"This browser can’t pair trainers. "),
    "You can ride with simulated power, or use Chrome on desktop or Android, or Astra for Mac, to ride with your trainer."));
}
function render(){
  session.abort();session=new AbortController();
  home.querySelector(".aw-dashboard")?.remove();
  home.querySelector(".aw-account")?.remove();
  home.classList.toggle("aw-connected",!!rider);
  intro.textContent=slogan;
  if(!rider){
    scene.set(null);
    const entry=(label,hint,onclick,extra="")=>h("button.aw-action.aw-entry"+extra,
      {type:"button",onclick,"aria-label":label,"aria-description":hint},h("span",{},label,h("small",{},hint)),arrow());
    launch.replaceChildren(entry("Sign in with InFlite","Included with your InFlite account",signIn),
      entry("Sign in to Astra","Use your Astra username",()=>separate("signin"),".aw-secondary"),
      h("div.aw-links",{},
        h("button.aw-register",{type:"button",onclick:()=>separate("check")},keyIcon(),"Create Astra account"),
        h("button.aw-register",{type:"button",onclick:()=>separate("phone")},icon("device",18),"Sign in with phone")));
    return;
  }
  const name=rider.name||rider.handle||"InFlite rider";
  // The account, the Mac app and support live in one menu behind the rider's initial.
  const leave=standalone?h("button.aw-exit",{type:"button",onclick:logout},"Sign out"):
    h("button.aw-exit",{type:"button",onclick:()=>{
      if(busy||recorder)return;
      switching=true;rider=null;render();notice("InFlite is still signed in. Choose a separate Astra rider or return to InFlite.");
    }},"Switch rider");
  const mac=home.querySelector(".aw-install a[download]").cloneNode(true);
  mac.removeAttribute("aria-describedby");mac.querySelector("b")?.remove();
  const menu=h("div.aw-menu",{id:"aw-menu",hidden:true},
    h("div.aw-profile",{},h("span.aw-avatar",{"aria-hidden":"true"},Array.from(name)[0].toUpperCase()),
      h("div.aw-details",{},h("span",{},standalone?"Astra account":"InFlite account"),
        standalone?h("strong",{},"@"+name):h("a",{href:"https://inflite.ai/account/"},name))),
    standalone&&h("button.aw-item",{type:"button",onclick:()=>{toggle(false);separate("account");}},icon("sliders",18),"Account settings"),
    installPrompt&&h("button.aw-item",{type:"button",onclick:async()=>{
      const offer=installPrompt;installPrompt=null;toggle(false);
      await offer.prompt();render();
    }},icon("download",18),"Install Astra"),
    mac,h("a.aw-item",{href:"mailto:geo@inflite.ai?subject=Astra"},icon("info",18),"Contact support"),leave);
  for(const link of menu.querySelectorAll(":scope>a"))link.classList.add("aw-item");
  const me=h("button.aw-me",{type:"button","aria-label":"Account menu","aria-expanded":"false","aria-controls":"aw-menu"},
    h("span.aw-avatar",{"aria-hidden":"true"},Array.from(name)[0].toUpperCase()));
  const holder=h("div.aw-account",{},browserNote(true),me,menu);
  function toggle(open=menu.hidden){
    menu.hidden=!open;me.setAttribute("aria-expanded",String(open));
    if(open)menu.querySelector("button,a")?.focus({preventScroll:true});
  }
  me.onclick=()=>toggle();
  holder.addEventListener("keydown",e=>{
    if(menu.hidden)return;
    if(e.key==="Escape"){toggle(false);me.focus();return;}
    // Arrow keys, Home and End move through the menu, as in a native menu.
    const items=[...menu.querySelectorAll("button,a")],at=items.indexOf(document.activeElement);
    const to={ArrowDown:at+1,ArrowUp:at-1,Home:0,End:items.length-1}[e.key];
    if(to===undefined||!items.length)return;
    e.preventDefault();
    items[(to+items.length)%items.length].focus();
  });
  // Tabbing out of the menu closes it.
  holder.addEventListener("focusout",e=>{if(e.relatedTarget&&!holder.contains(e.relatedTarget)&&!menu.hidden)toggle(false);});
  document.addEventListener("pointerdown",e=>{if(!holder.contains(e.target)&&!menu.hidden)toggle(false);},{signal:session.signal});
  home.querySelector("header").append(holder);
  if(standalone)intro.textContent="Your Garage syncs across devices. Rides save as FIT files on this device.";
  const primary=h("button.aw-choice",{type:"button",hidden:true});
  const panel=h("aside.aw-dashboard",{"aria-label":"Rider overview"});
  launch.replaceChildren(action("Set up ride",ride),primary,
    h("nav.aw-tools",{"aria-label":"Astra"},
      h("button",{type:"button",onclick:e=>ride(e,{area:"Garage"})},icon("ride",18),"Garage"),
      h("button",{type:"button",onclick:e=>ride(e,{area:"Devices"})},icon("wave",18),"Devices"),
      h("button",{type:"button",onclick:e=>phone(e,true)},icon("upload",18),"Send route"),
      h("button",{type:"button",onclick:e=>phone(e,false)},icon("device",18),"Companion")));
  const warning=browserNote();
  if(warning)launch.append(warning);
  home.append(panel);
  riderHome({rider,storage:idb,scene,panel,primary,ride}).catch(()=>{
    panel.remove();
    if(primary.isConnected)notice("Couldn’t load your local ride history. Ride setup is available.");
  });
}
async function refresh(code){
  const generation=++epoch;
  // Coming back to the tab rechecks quietly behind what's already on screen, with no flash of the loading state.
  const quiet=!code&&!!rider&&!!launch.querySelector(".aw-action");
  rider=null;
  if(!quiet){
    home.querySelector(".aw-dashboard")?.remove();
    launch.replaceChildren(h("div.aw-progress",{},code?"Finishing sign-in…":"Checking your account…"),
      h("div.aw-skeleton",{"aria-hidden":"true"},h("span"),h("span")));
  }
  try{
    let answer;
    if(code&&code!=="shared"){
      const pending=JSON.parse(sessionStorage.getItem(loginKey)||"null");
      sessionStorage.removeItem(loginKey);
      if(pending?.word&&Date.now()-pending.at<1800000)answer=await handback(code,pending.word);
    }else if(code)sessionStorage.removeItem(loginKey);
    answer??=await me();
    if(generation!==epoch)return;
    if(answer.signedIn&&answer.id&&!settings&&!pairing&&!activating)rider=answer;
    if(!rider&&!code&&!activating&&hasTrust()){
      try{
        const saved=await restoreRider();
        if(generation!==epoch)return;
        if(saved)standalone=rider=saved;
      }catch{notice("Couldn’t restore your saved sign-in. Try again or use your password.");}
    }
    if(quiet){home.classList.add("aw-still");setTimeout(()=>home.classList.remove("aw-still"),1500);}
    render();
    if(code&&!rider)notice("Your InFlite sign-in didn’t finish. Try signing in again.");
    if(code&&rider)launch.querySelector(".aw-action").focus({preventScroll:true});
  }catch(error){
    if(generation!==epoch)return;
    if(error.status===401){render();return;}
    launch.replaceChildren(action("Try again",()=>{notice("");refresh();}),
      h("button.aw-action.aw-secondary",{type:"button",onclick:()=>separate("signin")},"Sign in to Astra",arrow()));
    notice("Couldn’t connect to InFlite. Check your connection.");
  }
}
function download(a,sum){
  const url=URL.createObjectURL(new Blob([fitFromActivity(a,sum)],{type:"application/octet-stream"}));
  const link=h("a",{href:url,download:a.raw.name});
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}

function dismissPhone(){
  cleanupPhone?.();cleanupPhone=null;
}
async function ride(event,{quickRide=false,onboarding=false,astraRoute,area}={}){
  if(!rider||recorder||busy)return;
  const button=event.currentTarget;
  const account=rider,owner=account.id,current=()=>account===rider;
  busy=button.disabled=true;scene.pause(true);
  const exit=launch.querySelector(".aw-exit");
  if(exit)exit.disabled=true;
  notice("");
  try{
    if(standalone){
      try{
        if(!await account.verify())throw Object.assign(Error(),{status:401});
      }catch(error){
        if(error.status===401){
          rider=standalone=null;
          render();
          notice("Sign in again or ask your admin to check your licence.");
        }else notice("Couldn’t verify your Astra account. Check your connection and try again.");
        return;
      }
    }
    if(!current())return;
    const data=account.data||{},profile={...data.profile};
    for(const k of ["weight","heightCm","ftp"])if(!profile.set?.includes(k))delete profile[k];
    const measurements=["rider",owner];
    const local=await idb.get(measurements).catch(()=>null);
    if(!current())return;
    for(const k of ["weight","heightCm"])if(Number.isFinite(local?.[k]))profile[k]=local[k];
    const summary=a=>summarise(a,profile);
    recorder=await openRecorder({
      owner,current,storage:idb,metric:data.prefs?.units!=="imperial",profile,ftp:profile.ftp,
      astra:true,astraOnly:true,astraAccount:!!standalone,verifyAstra:standalone?.verify,accountSetup:standalone?.setup,accountLink:standalone?.link,accountRoad:standalone?.road,
      quickRide,onboarding,astraRoute,area,
      loadWorld:()=>import("./alpine.js"),mine:data.workouts||[],
      summary,history:account.acts||[],activities:(account.acts||[]).filter(a=>a.sport==="ride"&&!a.indoor),
      loadActivity:standalone?undefined:async a=>{
        const bytes=await fileOf(a.id,owner);
        if(!current())throw Error("Your account changed.");
        const result=await readAny(a.file,bytes);
        return result.activities.find(x=>Math.abs(x.start-a.start)<2000)||result.activities[0];
      },
      saveNumbers(changes){
        if(!current())return;
        Object.assign(profile,changes);
        idb.put(measurements,{weight:profile.weight,heightCm:profile.heightCm}).catch(()=>notice("Couldn’t save measurements on this device."));
      },
      download:a=>download(a,summary(a)),
      async save(a){
        const sum=summary(a),file=a.raw.name;
        if(standalone){
          if(!current())throw Error("Your account changed.");
          download(a,sum);
          await noteRide(idb,owner,a,sum).catch(()=>{});
          return {done:[{file}]};
        }
        if(a.astraRoute){
          sum.route=a.astraRoute;
          if(a.astraRidden)sum.astraRidden=a.astraRidden;
          if(a.astraMap===true)sum.astraMap=true;
        }
        const meta={id:"i"+a.start,start:a.start,sport:"ride",indoor:true,name:a.name,device:"InFlite · Astra",file,type:"fit",sum};
        const body=await gzip(fitFromActivity(a,sum));
        if(!current())throw Error("Your account changed.");
        const result=await upload(meta,file,body,owner);
        if(result.already)return {done:[]};
        if(!result.kept)throw Error("Couldn’t confirm that Fitness saved your ride.");
        return {done:[meta]};
      },
      toast:notice,open:()=>{
        if(standalone){done("FIT download started.");return;}
        done("Ride saved to Fitness.");refresh();
      },
      done:()=>{
        recorder=null;scene.pause(false);
        if(current())render();
      }
    });
  }catch{
    if(current())notice("Couldn’t open Astra. Check your connection and try again.");
  }finally{
    busy=button.disabled=false;
    if(exit)exit.disabled=false;
    if(!recorder){scene.pause(false);if(current())button.focus();}
  }
}

const code=/^#signin=([A-Za-z0-9_-]{20,64}|shared)(?:&|$)/.exec(location.hash)?.[1];
if(location.hash||location.search)history.replaceState(null,"","/");
refresh(code).then(async()=>{
  if(settings){
    if(standalone){settings=false;return separate("account");}
    return separate("signin");
  }
  if(activating&&!rider)return separate("check");
  if(!pairing||rider&&!standalone)return;
  busy=true;
  try{const account=await approvePhone(pairing,standalone);if(account){standalone=rider=account;render();}}
  finally{busy=false;}
});
window.addEventListener("pageshow",event=>{if(event.persisted)location.reload();});
document.addEventListener("visibilitychange",()=>{
  if(document.hidden||redirecting||busy||recorder||document.querySelector("dialog[open]"))return;
  if(standalone)standalone.refresh().catch(()=>{});
  else if(!switching)refresh();
});
