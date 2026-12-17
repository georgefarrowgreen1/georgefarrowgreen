import {h,icon} from "./ui.js";
import {astraAPI,openCompanion} from "./astra-club.js";
import {courseList,distanceOf} from "./astra-deck.js";
import {continentRegions,continentRoutes} from "./astra-continent.js";

export function openPhone(owner,current,metric=true,accountLink){
  if(current())return openCompanion(owner,current,metric,accountLink);
}

const roads=new Map(continentRoutes.map(r=>[r.id,r]));
const courses=new Map([["free","Free ride"],...courseList(),...continentRoutes.map(r=>[r.id,r.name])]);
const directions=course=>course.startsWith("summit")||roads.has(course)?["Forward","Reverse"]:["Anticlockwise","Clockwise"];
const valid=route=>courses.has(route?.course)&&[1,-1].includes(route.dir);
const button=(title,onclick,cls="")=>h("button"+cls,{type:"button",onclick},title);
function styles(){
  // The desktop engine bundles these rules with alpine.css.
  if(location.protocol==="file:"||document.querySelector("link[data-astra-handoff]"))return;
  const link=h("link",{rel:"stylesheet",href:new URL("./astra-handoff.css",import.meta.url).href,
    "data-astra-handoff":"",onerror:()=>link.remove()});
  document.head.append(link);
}

// Home can prepare a route. Only an idle ride setup can accept one, and only
// after the rider has seen the exact course and direction being consumed.
export function openHandoff(owner,current,accountLink,metric=true,{selected,apply}={}){
  if(!current())return;
  styles();
  const api=accountLink||astraAPI(owner);
  const controller=new AbortController();
  let pending,expires,timer,busy=false;
  const close=()=>dialog.close();
  const dismiss=button(icon("x",20),close,".ah-close");
  dismiss.setAttribute("aria-label","Close");
  const status=h("p",{role:"status"}),incoming=h("section.ah-incoming",{hidden:true});
  const retry=button([icon("loop",16),"Check again"],()=>request("read"),".ah-retry");
  const region=h("select",{},h("option",{value:""},"Astra world"),continentRegions.map(r=>h("option",{value:r.id,text:r.name})));
  const course=h("select");
  function routes(){
    course.replaceChildren(...[...courses].filter(([key])=>(roads.get(key)?.region||"")===region.value)
      .map(([value,text])=>h("option",{value,text})));
  }
  const direction=h("select",{},h("option",{value:"1"}),h("option",{value:"-1"}));
  const details=h("small");
  const draft=()=>({course:course.value,dir:Number(direction.value)});
  const send=button("",()=>request("send"),".ah-main");
  const card=h("section.ah-outgoing",{},
    h("label",{},"Region",region),h("label",{},"Route",course),h("label",{},"Direction",direction),details,send);
  const change=button("Choose a different route",()=>{
    change.hidden=true;card.hidden=false;region.focus();
  },".ah-change");
  change.hidden=true;
  const dialog=h("dialog.ah-dialog",{"aria-label":"Route handoff"},
    h("header",{},icon("device",22),h("h2",{},"Route handoff"),dismiss),
    h("p",{},"Send a route and direction to another device on this account. The handoff expires after 10 minutes."),
    incoming,change,card,h("footer",{},status,retry));
  const active=()=>dialog.open&&current()&&!controller.signal.aborted;
  function preview(){
    const {course:key,dir}=draft();
    const options=directions(key);
    options.forEach((name,i)=>direction.options[i].text=name);
    const length=key==="free"?"Choose at junctions":((roads.get(key)?.length||distanceOf(key))/(metric?1000:1609.344)).toFixed(1)+(metric?" km":" mi");
    details.textContent=length+" · Standard start";
    send.textContent=pending?"Replace handoff":"Send route";
    send.disabled=busy||pending===undefined||pending?.course===key&&pending?.dir===dir;
  }
  function refresh(){
    clearTimeout(timer);
    incoming.hidden=!pending;
    change.hidden=!pending;
    card.hidden=!!pending;
    if(pending){
      const {course,dir}=pending;
      const left=h("span");
      const update=()=>{
        if(!active())return;
        const seconds=Math.ceil((expires-Date.now())/1000);
        if(seconds<=0){
          if(!busy){pending=undefined;status.textContent="Handoff expired. Check again.";refresh();}
          return;
        }
        left.textContent="Expires in "+Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
        timer=setTimeout(update,1000);
      };
      const buttons=h("div",{},apply&&button("Use route",()=>request("accept"),".ah-main"),
        button("Cancel handoff",()=>request("cancel")));
      incoming.replaceChildren(h("small",{},"Pending route",left),
        h("strong",{},courses.get(course)),h("p",{},directions(course)[dir===1?0:1]+" · Standard start"),
        h("p",{},apply?"Use this route for a solo ride. Your ride starts only when you choose Start ride.":
          "On your ride screen, open Set up ride → Ride → Route handoff and choose Use route."),buttons);
      update();
    }
    preview();
  }
  async function request(action){
    if(!active()||busy)return;
    const before=pending;
    const body={action};
    if(action==="send")Object.assign(body,draft());
    if(action!=="read"&&before)body.id=before.id;
    busy=true;
    status.textContent=action==="read"?"Checking…":"Updating…";
    for(const node of dialog.querySelectorAll("button,select"))if(node!==dismiss)node.disabled=true;
    const start=performance.now();
    try{
      const result=await api("handoff",body,controller.signal);
      if(!active())return;
      if(action==="accept"){
        if(!valid(result)||before.course!==result.course||before.dir!==result.dir)throw Error();
        close();apply(result);
        return;
      }
      const item=result.pending;
      if(item!==null&&(!valid(item)||typeof item.id!=="string"||!/^[a-f0-9]{32}$/.test(item.id)||
         !Number.isInteger(item.remaining)||item.remaining<=0||item.remaining>600000))throw Error();
      pending=item;
      if(item)expires=Date.now()+item.remaining-(performance.now()-start);
      status.textContent=action==="send"?"Route sent.":action==="cancel"?"Handoff cancelled.":item?"":"No pending route.";
    }catch(error){
      if(!active())return;
      pending=undefined;
      status.textContent=error.status===409?"Handoff changed or expired. Check again.":
        error.status===401?"Sign in again on this device.":"Couldn’t confirm the handoff. Check again.";
    }finally{
      if(active()){
        busy=false;
        for(const node of dialog.querySelectorAll("button,select"))node.disabled=false;
        refresh();
        if(action!=="read")retry.focus({preventScroll:true});
      }
    }
  }
  region.value=roads.get(selected?.course)?.region||"";
  routes();
  if(valid(selected)){course.value=selected.course;direction.value=String(selected.dir);}
  region.onchange=()=>{routes();preview();};
  course.onchange=direction.onchange=preview;
  dialog.addEventListener("close",()=>{
    controller.abort();clearTimeout(timer);dialog.remove();
  },{once:true});
  document.body.append(dialog);
  dialog.showModal();
  preview();
  request("read");
  return close;
}
