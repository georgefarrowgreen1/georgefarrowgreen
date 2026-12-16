import {openRecorder} from "../../../fitness/ride-recorder.js";
import * as world from "../../../fitness/alpine.js";
import {fitFromActivity,readAny} from "../../../fitness/formats.js";
import {summarise} from "../../../fitness/load.js";
import {gzip,fileOf,upload} from "../../../fitness/account.js";
import {rideQueue} from "./outbox.js";
import {attachBluetooth} from "./bluetooth.js";
const $=id=>document.getElementById(id),toast=text=>$("status").textContent=text;
const native=(action,args={})=>window.webkit.messageHandlers.astra.postMessage({action,...args});
const encode=bytes=>new Promise((resolve,reject)=>{
  const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(",")[1]);
  reader.onerror=reject;reader.readAsDataURL(new Blob([bytes]));
});
const plain=window.fetch.bind(window);
let account,active=false,recorder;
attachBluetooth(params=>native("bluetooth",{params}));
const storage={
  get:async([key,owner])=>JSON.parse(await native("get",{owner,key})||"null"),
  put:([key,owner],v)=>native("put",{owner,key,value:JSON.stringify(v)}),
  del:([key,owner])=>native("del",{owner,key})
};
// Only calls from this bundled page cross to the signed-in InFlite window.
window.fetch=async(path,opts={})=>{
  if(typeof path!=="string"||!path.startsWith("/api/fitness/"))return plain(path,opts);
  const owner=account?.id;
  if(!owner||account.offline)throw Error("Reconnect to InFlite for this feature.");
  let body=opts.body||null;
  if(body instanceof FormData)body={meta:body.get("meta"),file:await encode(body.get("file"))};
  const result=await native("api",{owner,path,method:opts.method||"GET",body});
  if(result.status===401){account=null;location.reload();throw Error("Sign in again.");}
  const data=result.binary?Uint8Array.from(atob(result.body),c=>c.charCodeAt(0)):result.body;
  return new Response(data,{status:result.status});
};
const writeFile=async(name,bytes)=>native("export",{name,base64:await encode(bytes)});
const sync=rideQueue({storage,account:()=>account,read:fileOf,
  send:async(meta,bytes)=>upload(meta,meta.file,await gzip(bytes),account.id),
  report:(n,conflict,first)=>{
    $("sync").textContent=n?n+" waiting to sync · "+(conflict?"Check conflicting activity in Fitness":"Retries when signed in"):"";
    $("copy").hidden=!n;
    const id=account.id;
    $("copy").onclick=()=>{if(first&&account?.id===id)native("export",{name:first.meta.file,base64:first.body}).catch(e=>toast(e.message));};
  }});
function flush(){
  if(account&&!active)sync(account.id).catch(()=>toast("Couldn’t read unsynced rides."));
}
window.addEventListener("online",flush);
setInterval(flush,60000);
document.addEventListener("click",e=>{
  const link=e.target.closest("a[download]");
  if(!link||!/^(blob:|data:)/.test(link.href))return;
  e.preventDefault();plain(link.href).then(r=>r.blob()).then(b=>writeFile(link.download,b)).catch(e=>toast(e.message));
},true);
const normalClick=HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click=function(){
  if(!this.isConnected&&this.download&&this.href.startsWith("data:")){
    native("export",{name:this.download,base64:this.href.split(",")[1]}).catch(e=>toast(e.message));return;
  }
  normalClick.call(this);
};
async function enter(tv=false){
  if(!account||active)return;
  active=true;
  const {id:owner,data,offline}=account,profile=data?.profile||{};
  const summary=a=>summarise(a,profile);
  try{
    const handle=await openRecorder({
      owner,current:()=>account?.id===owner,metric:data?.prefs?.units!=="imperial",profile,ftp:profile.ftp,storage,
      loadWorld:async()=>world,astra:true,mac:true,offline,mine:data?.workouts||[],summary,toast,
      activities:(account.acts||[]).filter(a=>!a.indoor&&a.sport==="ride"),
      loadActivity:async a=>{
        const result=await readAny(a.file,await fileOf(a.id));
        return result.activities.find(x=>Math.abs(x.start-a.start)<2000)||result.activities[0];
      },
      saveNumbers:changes=>{Object.assign(profile,changes);storage.put(["rider",owner],{weight:profile.weight,heightCm:profile.heightCm}).catch(()=>toast("Unable to store rider fit."));},
      download:a=>writeFile(a.raw.name,fitFromActivity(a,summary(a))),
      save:async a=>{
        const sum=summary(a),file=a.raw.name,bytes=fitFromActivity(a,sum);
        const meta={id:"i"+a.start,start:a.start,sport:"ride",indoor:true,name:a.name,device:"Astra for Mac",file,type:"fit",sum};
        if(offline)await writeFile(file,bytes);
        if(!offline||$("auto").checked)meta.pending=await sync(owner,{meta:{...meta},body:await encode(bytes)});
        if(!offline&&!meta.pending)meta.synced=true;
        return {done:[meta]};
      },
      done:()=>{active=false;recorder=null;},open:entry=>toast(entry.pending?"Saved on this Mac · Waiting to sync.":entry.synced?"Ride saved to Fitness.":"FIT saved on this Mac.")
    });
    recorder=handle;
    if(!handle)active=false;
    if(tv)document.querySelector(".al-watch")?.click();
  }catch(e){active=false;toast(e.message);}
}
function show(me){
  account=me?.id?me:null;
  const valid=!!account;
  for(const key of ["ride","watch","out"])$(key).hidden=!valid;
  $("watch").hidden=!valid||!!account?.offline;
  $("sign").hidden=valid&&!me?.offline;
  $("sync").textContent="";$("copy").hidden=true;$("copy").onclick=null;
  $("autosync").hidden=!account?.offline;
  $("auto").checked=true;
  if(valid)flush();
  $("offline").hidden=valid||!me?.available;
  $("account").textContent=account?.name||"";
  toast(valid?(me.offline?"Offline solo rides · Save exports a FIT file.":"Choose a climb, join a group or race your best time."):"Sign in with InFlite to start.");
}
window.astraSignedIn=async me=>{
  if(!me.id)return show(me);
  const fit=await storage.get(["rider",me.id]).catch(()=>null);
  me.data??={};
  const profile=me.data.profile||{};
  if(profile.set)for(const key of ["heightCm","weight","ftp"])if(!profile.set.includes(key))delete profile[key];
  me.data.profile={...profile,...fit};show(me);
};
$("sign").onclick=()=>native("sign").catch(e=>toast(e.message));
$("offline").onclick=()=>native("offline").then(window.astraSignedIn).catch(e=>toast(e.message));
$("ride").onclick=()=>enter();
$("watch").onclick=()=>enter(true);
$("out").onclick=async()=>{if(!active){await native("out");show(null);}};
window.astraSleep=()=>recorder?.suspend();
window.astraIdle=()=>!active;
window.astraTelemetry=values=>native("telemetry",{values}).catch(()=>{});
window.astraDisplayChanged=descriptor=>{window.astraCurrentDisplay=descriptor;};
window.astraScreens=()=>native("screens");
window.astraUpdateStatus=label=>{
  $("updates").textContent=label;
  const busy=label==="Checking…"||label==="Downloading…";
  for(const n of ["sign","ride","watch","offline","out","updates"])$(n).disabled=busy;
};
$("updates").onclick=()=>native("updates").catch(e=>toast(e.message));
native("ready").then(me=>{
  if(me.display)window.astraDisplayChanged(me.display);
  if(me.engine)$("engine").textContent=me.engine+"   /   MAC BETA";
  return window.astraSignedIn(me);
}).catch(e=>toast(e.message));
