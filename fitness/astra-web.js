// Standalone browser host. Use the same recorder, profile conventions and FIT
// upload as Fitness, without mounting any of the other apps on this origin.
import {h,icon,svg,macImage,macRelease} from "./ui.js";
import {me,signInWord,handback,upload,gzip,fileOf} from "./account.js";
import {astraLogin} from "./astra-licence.js";
import {idb} from "./roof/idb.js";
import {openRecorder} from "./ride-recorder.js";
import {summarise} from "./load.js";
import {readAny,fitFromActivity} from "./formats.js";

const home=document.querySelector(".aw-home"),launch=home.querySelector(".aw-launch");
const note=home.querySelector(".aw-note"),notice=text=>{note.textContent=text;};
const intro=home.querySelector(".aw-intro"),slogan=intro.textContent;
const glyph=path=>svg(`<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`);
const arrow=()=>glyph('<path d="M4 12h16m-7-7 7 7-7 7"/>');
const keyIcon=()=>glyph('<path d="M10 13a6.5 6.5 0 1 1 2 2L5 22H2v-4l2-2h3v-3z"/><circle cx="16.5" cy="7.5" r="1"/>');
home.querySelector(".aw-sport").prepend(icon("ride",24));
home.querySelector(".aw-install").append(
  h("span",{id:"aw-req"},"macOS 14+ · Unsigned beta"),
  h("a",{href:macRelease+macImage,download:macImage,rel:"noreferrer noopener",
    "aria-label":"Download for Mac","aria-describedby":"aw-req"},
    icon("download",18),h("span",{},"Download for Mac"),h("b",{},"Mac beta")));
const action=(label,onclick)=>h("button.aw-action",{type:"button",onclick},label,arrow());
const loginKey="astra:sign-in";
let rider,standalone,recorder,busy=false,redirecting=false,epoch=0;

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
  if(busy||redirecting||recorder||(rider&&step!=="renew"))return;
  busy=true;
  try{
    notice("");
    const account=await astraLogin(step,{account:standalone,withInFlite:signIn});
    if(!account)return;
    standalone=rider=account;
    render();
    launch.querySelector(".aw-action").focus({preventScroll:true});
  }finally{busy=false;}
}
function logout(){
  if(!standalone||busy||recorder)return;
  const old=standalone;
  rider=standalone=null;
  old.logout().catch(()=>{});
  render();
  notice("Signed out of Astra.");
  launch.querySelector(".aw-secondary").focus({preventScroll:true});
}
function render(){
  home.classList.toggle("aw-connected",!!rider);
  intro.textContent=slogan;
  if(!rider){
    const entry=(label,hint,onclick,extra="")=>h("button.aw-action.aw-entry"+extra,
      {type:"button",onclick,"aria-label":label,"aria-description":hint},h("span",{},label,h("small",{},hint)),arrow());
    launch.replaceChildren(entry("Sign in with InFlite","Included with your InFlite account",signIn),
      entry("Sign in to Astra","Use your Astra username",()=>separate("signin"),".aw-secondary"),
      h("button.aw-register",{type:"button",onclick:()=>separate("check")},keyIcon(),"Create Astra account"));
    return;
  }
  const name=rider.name||rider.handle||"InFlite rider";
  const account=h("div.aw-profile",{},
    h("span.aw-avatar",{"aria-hidden":"true"},Array.from(name)[0].toUpperCase()),
    h("div.aw-details",{},h("span",{},standalone?"Astra account":"InFlite account"),
      standalone?h("strong",{},"@"+name):h("a",{href:"https://inflite.ai/account/"},name)),
    standalone&&h("button.aw-exit",{type:"button",onclick:logout},"Sign out"));
  if(standalone)intro.textContent="Your Garage syncs across devices. Rides save as FIT files on this device.";
  launch.replaceChildren(account,action("Set up ride",ride));
  if(standalone)launch.append(h("button.aw-register",{type:"button",onclick:()=>separate("renew")},icon("sliders",18),"Account settings"));
}
async function refresh(code){
  const generation=++epoch;
  rider=null;
  launch.replaceChildren(h("div.aw-progress",{},code?"Finishing sign-in…":"Checking your account…"));
  try{
    let answer;
    if(code&&code!=="shared"){
      const pending=JSON.parse(sessionStorage.getItem(loginKey)||"null");
      sessionStorage.removeItem(loginKey);
      if(pending?.word&&Date.now()-pending.at<1800000)answer=await handback(code,pending.word);
    }else if(code)sessionStorage.removeItem(loginKey);
    answer??=await me();
    if(generation!==epoch)return;
    if(answer.signedIn&&answer.id)rider=answer;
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

async function ride(event){
  if(!rider||recorder||busy)return;
  const button=event.currentTarget;
  const account=rider,owner=account.id,current=()=>account===rider;
  busy=button.disabled=true;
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
      astra:true,astraOnly:true,astraAccount:!!standalone,verifyAstra:standalone?.verify,accountSetup:standalone?.setup,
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
          return {done:[{file}]};
        }
        if(a.astraRoute){
          sum.route=a.astraRoute;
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
        if(standalone){notice("FIT download started.");return;}
        notice("Ride saved to Fitness.");refresh();
      },
      done:()=>{recorder=null;}
    });
  }catch{
    if(current())notice("Couldn’t open Astra. Check your connection and try again.");
  }finally{
    busy=button.disabled=false;
    if(exit)exit.disabled=false;
    if(!recorder&&current())button.focus();
  }
}
const code=/^#signin=([A-Za-z0-9_-]{20,64}|shared)(?:&|$)/.exec(location.hash)?.[1];
if(location.hash||location.search)history.replaceState(null,"","/");
refresh(code);
window.addEventListener("pageshow",event=>{if(event.persisted)location.reload();});
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&!redirecting&&!busy&&!recorder&&!standalone)refresh();});
