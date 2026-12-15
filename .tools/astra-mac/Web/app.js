import {openRecorder} from "../../../fitness/ride-recorder.js";
import * as world from "../../../fitness/alpine.js";
import {fitFromActivity,readAny} from "../../../fitness/formats.js";
import {summarise} from "../../../fitness/load.js";
import {gzip,fileOf,upload} from "../../../fitness/account.js";
import {attachBluetooth} from "./bluetooth.js";
const $=id=>document.getElementById(id),toast=text=>$("status").textContent=text;
const native=(action,args={})=>window.webkit.messageHandlers.astra.postMessage({action,...args});
const encode=bytes=>new Promise((resolve,reject)=>{
  const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(",")[1]);
  reader.onerror=reject;reader.readAsDataURL(new Blob([bytes]));
});
const plain=window.fetch.bind(window);
let account,active=false;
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
        if(offline){
          await writeFile(file,bytes);return {done:[meta]};
        }
        const result=await upload(meta,file,await gzip(bytes),owner);
        if(!result.kept)throw Error(result.already?"Already saved. Check Activities or export FIT.":"Couldn’t save the ride.");
        return {done:[meta]};
      },
      done:()=>{active=false;},open:()=>toast(offline?"FIT saved on this Mac.":"Ride saved to Fitness.")
    });
    if(!handle)active=false;
    if(tv)document.querySelector(".al-watch")?.click();
  }catch(e){active=false;toast(e.message);}
}
function show(me){
  account=me?.id?me:null;
  const valid=!!account;
  for(const key of ["ride","watch","out"])$(key).hidden=!valid;
  $("watch").hidden=!valid||!!account?.offline;
  $("sign").hidden=valid&&!me.offline;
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
window.astraSleep=()=>document.querySelector(".al-pause")?.click();
native("ready").then(window.astraSignedIn).catch(e=>toast(e.message));
