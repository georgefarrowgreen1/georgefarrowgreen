import {openDestination,passport,permitsPersonal} from "./launch.js";
import {ridePreferences} from "../../../fitness/astra-identity.js";
import {outfit} from "../../../fitness/alpine-course.js";
import {installMetal} from "./metal.js";
import {installRelay} from "./relay.js";
import {openRecorder} from "../../../fitness/ride-recorder.js";
import * as world from "../../../fitness/alpine.js";
import {fitFromActivity,readAny} from "../../../fitness/formats.js";
import {summarise} from "../../../fitness/load.js";
import {gzip,fileOf,upload} from "../../../fitness/account.js";
import {rideQueue,retrySchedule,forgetDraft} from "./outbox.js";
import {attachBluetooth} from "./bluetooth.js";
const toast=text=>native("status",{text}).catch(()=>{});
const native=(action,args={})=>window.webkit.messageHandlers.astra.postMessage({action,...args});
const encode=bytes=>new Promise((resolve,reject)=>{
  const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(",")[1]);
  reader.onerror=reject;reader.readAsDataURL(new Blob([bytes]));
});
const plain=window.fetch.bind(window);
let account,active=false,recorder,copy,stopRelay,fanBridge=false;
installMetal(native,()=>active);
const bluetooth=attachBluetooth(params=>native("bluetooth",{params}));
const storage={
  get:async([key,owner])=>JSON.parse(await native("get",{owner,key})||"null"),
  // The stored text as it is, so a value that no longer parses can be kept.
  text:async([key,owner])=>await native("get",{owner,key})||"null",
  put:([key,owner],v)=>native("put",{owner,key,value:JSON.stringify(v)}),
  del:([key,owner])=>native("del",{owner,key})
};
// What fetch rejects with once its signal has aborted: the signal's own
// reason (an AbortError, or the TimeoutError of AbortSignal.timeout).
const stopped=signal=>signal.reason??new DOMException("The request was aborted.","AbortError");
// The native client performs only the permitted ride requests for this account.
window.fetch=async(path,opts={})=>{
  if(typeof path!=="string"||!path.startsWith("/api/fitness/"))return plain(path,opts);
  const {signal}=opts;
  if(signal?.aborted)throw stopped(signal);
  const owner=account?.id;
  if(!owner||account.offline)throw Error("Reconnect to InFlite for this feature.");
  if(account.astraAccount&&!permitsPersonal(path,opts))throw Error("Unavailable for Astra accounts.");
  // A delayed Garage save must never be reassigned to the current rider.
  if(["/api/fitness/astra-setup","/api/fitness/astra-road","/api/fitness/astra"].includes(path)
     &&new Headers(opts.headers).get("X-Inflite-Route-Owner")!==owner)
    throw Error("Rider changed.");
  let body=opts.body||null;
  if(body instanceof FormData)body={meta:body.get("meta"),file:await encode(body.get("file"))};
  if(account?.id!==owner)throw Error("Rider changed.");
  if(signal?.aborted)throw stopped(signal);
  // The native request cannot be cancelled, so its reply is read even when
  // the caller has stopped waiting: the host signs the rider out before it
  // answers 401, and the page must follow whoever asked.
  const reply=native("api",{owner,path,method:opts.method||"GET",body}).then(result=>{
    if(account?.id!==owner)throw Error("Rider changed.");
    if(result.status===401){account=null;location.reload();throw Error("Sign in again.");}
    return result;
  });
  // As in a browser, the caller's signal ends the wait at once, so the
  // engine's own timeouts apply here too. A reply after that is dropped.
  const result=await (signal?new Promise((resolve,reject)=>{
    const stop=()=>reject(stopped(signal));
    signal.addEventListener("abort",stop,{once:true});
    reply.then(resolve,reject).finally(()=>signal.removeEventListener("abort",stop));
  }):reply);
  const data=result.binary?Uint8Array.from(atob(result.body),c=>c.charCodeAt(0)):result.body;
  return new Response([204,205,304].includes(result.status)?null:data,{status:result.status});
};
const writeFile=async(name,bytes)=>native("export",{name,base64:await encode(bytes)});
const sync=rideQueue({storage,account:()=>account,read:fileOf,
  send:async(meta,bytes,owner)=>{
    const file=await gzip(bytes);
    if(account?.id!==owner||account.offline||account.astraAccount)throw Error("Rider changed.");
    return upload(meta,meta.file,file,owner);
  },
  warn:message=>{console.warn(message);toast("Unsynced ride data couldn’t be read. Astra kept a copy to export.");},
  report:(n,conflict,first,kept=0,refused="")=>{
    retry.settled(n===0);
    const unreadable=kept?"Unreadable sync data kept · Export a copy":"";
    // A ride Fitness refused stays here for export, with the reason it gave.
    const text=n?n+" waiting to sync · "+(conflict?"Check conflicting activity in Fitness":refused||"Retries when signed in")+
      (kept?" · "+unreadable:""):unreadable;
    const id=account.id;
    copy=first?()=>{if(account?.id===id)native("export",{name:first.meta.file,base64:first.body}).catch(e=>toast(e.message));}:
      kept?async()=>{
        try{
          const file=account?.id===id&&await sync.unreadable(id);
          if(!file)return;
          // Forget the set-aside copy only once it is saved where the rider chose.
          if(await native("export",{name:file.name,base64:await encode(new TextEncoder().encode(file.text))})===true&&account?.id===id){
            await sync.forgetUnreadable(id,file.count);
            flush();
          }
        }catch(e){toast(e.message);}
      }:null;
    native("sync",{owner:id,text,canExport:!!copy,exports:first?"fit":kept?"unreadable":null}).catch(()=>{});
  }});
// The timer backs off while rides stay unsynced. Sign-in and ride saves sync at once.
const retry=retrySchedule(()=>flush());
function flush(){
  if(!account||account.astraAccount||active)return Promise.resolve();
  // A sync that stops because the rider signed out or changed is not a failed
  // read: say nothing on the next rider's screen and leave their retry alone.
  const rider=account;
  return sync(rider.id).catch(()=>{if(account!==rider)return;retry.settled(false);toast("Couldn’t read unsynced rides.");});
}
window.addEventListener("online",()=>{retry.online();flush();});
retry.start();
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
async function refreshPassport(){
  const owner=account?.id;
  if(!owner)return;
  const [book,preferences,setup]=await Promise.all([storage.get(["astra",owner]).catch(()=>null),
    ridePreferences(storage,owner),storage.get(["alpine-kit",owner]).catch(()=>null)]);
  const kit=outfit(setup?.kit);
  if(account?.id===owner)await native("passport",{owner,...passport(book,account.data?.prefs?.units==="imperial"),
    jersey:kit[0],frame:kit[3],last:preferences.last?.name||null,
    region:preferences.favorites[0]?.route||null,favorites:preferences.favorites.map(f=>f.name)}).catch(()=>{});
}
window.astraLaunch=async({destination="ride",watch=false,companion=false,sensors={},autoSync=true,entry,option="",favorite}={})=>{
  if(!account||active)return false;
  const {id:owner,data,offline,astraAccount=false}=account,profile=data?.profile||{};
  if(astraAccount&&(offline||!entry||watch||destination==="clubhouse"))return false;
  active=true;
  const summary=a=>summarise(a,profile);
  try{
    // The native home performs the live check before issuing this single-use
    // entry. Recorder start and resume each require another online check.
    if(astraAccount&&(await native("begin",{owner,entry})!==true||account?.id!==owner)){
      active=false;
      return false;
    }
    const astraRoute=option==="favorite"&&Number.isInteger(favorite)?
      (await ridePreferences(storage,owner)).favorites[favorite]:null;
    if(account?.id!==owner||option==="favorite"&&!astraRoute){active=false;return false;}
    const handle=await openRecorder({
      owner,current:()=>account?.id===owner,metric:data?.prefs?.units!=="imperial",profile,ftp:profile.ftp,storage,
      loadWorld:async()=>world,astra:true,mac:true,astraAccount,offline:!!offline,bluetooth,companion:!offline&&companion,
      quickRide:option==="quick",onboarding:option==="onboarding",astraRoute,
      connected:sensors,mine:data?.workouts||[],summary,toast,
      verifyAstra:async()=>{
        if(!active||account?.id!==owner)return false;
        return !astraAccount||await native("verifyAstra",{owner})===true&&active&&account?.id===owner;
      },
      fan:fanBridge?percent=>native("fan",{owner,percent}):null,
      history:account.history,activities:(account.acts||[]).filter(a=>!a.indoor&&a.sport==="ride"),
      loadActivity:async a=>{
        const result=await readAny(a.file,await fileOf(a.id,owner));
        return result.activities.find(x=>Math.abs(x.start-a.start)<2000)||result.activities[0];
      },
      saveNumbers:changes=>{Object.assign(profile,changes);storage.put(["rider",owner],{weight:profile.weight,heightCm:profile.heightCm}).catch(()=>toast("Unable to store rider fit."));},
      download:a=>writeFile(a.raw.name,fitFromActivity(a,summary(a))),
      save:async a=>{
        const sum=summary(a),file=a.raw.name,bytes=fitFromActivity(a,sum);
        if(a.astraRoute){
          sum.route=a.astraRoute;
          if(a.astraRidden)sum.astraRidden=a.astraRidden;
          if(a.astraMap===true)sum.astraMap=true;
        }
        const meta={id:"i"+a.start,start:a.start,sport:"ride",indoor:true,name:a.name,device:"Astra for Mac",file,type:"fit",sum};
        if(offline||astraAccount)await writeFile(file,bytes);
        // Queued, the ride no longer needs its recovery copy. Removing it here, before the upload, means a
        // session that ends during the upload cannot leave a saved ride to be offered again as unfinished.
        if(!astraAccount&&(!offline||autoSync))meta.pending=await sync(owner,{meta:{...meta},body:await encode(bytes)},
          ()=>forgetDraft(storage,owner,a.start).catch(()=>{}));
        if(!offline&&!astraAccount&&!meta.pending)meta.synced=true;
        return {done:[meta]};
      },
      done:()=>{stopRelay?.();active=false;recorder=null;window.astraMetalStop?.();native("home").catch(()=>{});refreshPassport();},open:entry=>toast(entry.pending?"Saved on this Mac · Waiting to sync.":entry.synced?"Ride saved to Fitness.":"FIT saved on this Mac.")
    });
    recorder=handle;
    if(!handle)active=false;
    if(watch&&!offline)document.querySelector(".al-watch")?.click();
    else if(handle)openDestination(document.querySelector("dialog.rr[open]"),destination,offline||astraAccount,option);
    return active;
  }catch(e){active=false;toast(e.message);}
}
window.astraExportPending=()=>copy?.();
let loginEpoch=0;
window.astraSignedIn=async me=>{
  if(active)throw Error("Finish your ride first.");
  const epoch=++loginEpoch;
  stopRelay?.();
  copy=account=null;
  if(!me.id)return;
  const fit=await storage.get(["rider",me.id]).catch(()=>null);
  if(loginEpoch!==epoch)throw Error("Rider changed.");
  me.data??={};
  const profile=me.data.profile||{};
  if(profile.set)for(const key of ["heightCm","weight","ftp"])if(!profile.set.includes(key))delete profile[key];
  me.data.profile={...profile,...fit};account=me;flush();refreshPassport();
};
window.astraSleep=()=>{stopRelay?.();return recorder?.suspend();};
window.astraIdle=()=>!active;
window.astraTelemetry=values=>native("telemetry",{values}).catch(()=>{});
window.astraDisplayChanged=descriptor=>{window.astraCurrentDisplay=descriptor;};
window.astraScreens=()=>native("screens");
native("ready").then(me=>{
  fanBridge=me.fanBridge===true;
  if(me.rideRelay===true)stopRelay=installRelay(native,owner=>active&&!!account&&account.id===owner&&!account.offline&&!account.astraAccount);
  if(me.display)window.astraDisplayChanged(me.display);
}).catch(e=>toast(e.message));
