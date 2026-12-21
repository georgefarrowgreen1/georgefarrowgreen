import {h,icon} from "./ui.js";
import {outfit,bikes,clamp,bikeParts,partChoices,clearance,gearRollout,tyreContact} from "./alpine-course.js";
import {visibleStyle,pressures,validSetup,validPreferences} from "./astra-identity.js";
import {garageView,kitColour} from "./alpine-scene.js";
import {paintKit,slidingPill} from "./astra-deck.js";

// Keep unselected tyre widths automatic across frame changes. Older kits
// omit parts entirely. Never copy rider measurements or race settings.
function localParts(parts,frame){
  if(!parts||typeof parts!=="object")return {};
  const build=bikeParts(parts,frame);
  if(parts.width!==build.width)delete build.width;
  return {parts:build};
}
function slotData(value){
  const kit=outfit(value?.kit??value);
  return {kit,style:visibleStyle(value?.style),psi:pressures.includes(value?.psi)?value.psi:0,
    ...localParts(value?.parts,kit[3])};
}
export function garageData(saved){
  return {...slotData(saved),slots:Array.from({length:3},(_,i)=>saved?.slots?.[i]?slotData(saved.slots[i]):null)};
}

// A private Garage backup is a separate choice from publishing an outfit or
// saving body measurements to Fitness. Never spread the ride's physics object.
export function setupSnapshot(value){
  const data=garageData(value);
  data.bike=Number.isFinite(value?.bike)&&value.bike>=4&&value.bike<=35?value.bike:bikes[data.kit[3]].mass;
  data.position=["tops","drops"].includes(value?.position)?value.position:"hoods";
  if(validPreferences(value?.preferences))data.preferences=structuredClone(value.preferences);
  return data;
}

async function fitnessSetup(owner,value,signal){
  const headers={"X-Inflite-Route-Owner":owner};
  const options={headers,cache:"no-store",signal};
  if(value){
    headers["Content-Type"]="application/json";
    options.method="POST";
    options.body=JSON.stringify(value);
  }
  const response=await fetch("/api/fitness/astra-setup",options);
  if(!response.ok)throw Object.assign(Error("Setup unavailable"),{status:response.status});
  return response.json();
}

export async function setupRequest(owner,write,{accountSetup,astraAccount,mac,signal=AbortSignal.timeout(10000)}={}){
  // A standalone web session must never fall back to a signed-in Fitness
  // account. On Mac the native bridge already handles the selected account.
  if(astraAccount&&!mac&&!accountSetup)throw Error("Setup unavailable");
  const value=write?{revision:write.revision,setup:write.setup===null?null:setupSnapshot(write.setup)}:undefined;
  const {revision,setup}=accountSetup?await accountSetup(value,signal):await fitnessSetup(owner,value,signal);
  // Don't let a partial or malformed response turn a local kit into defaults.
  if(!Number.isSafeInteger(revision)||revision<0||!validSetup(setup)||
    write&&(revision!==write.revision+1||(write.setup===null)!==(setup===null)))throw Error("Invalid setup response");
  return {revision,setup:setup&&setupSnapshot(setup)};
}

// Read only when the rider opens the disclosure. All replacements are explicit.
// A redraw, account switch or ride start invalidates pending restores.
// The panel says first whether the cloud copy matches this device (Up to date,
// Changes to save, Not backed up), then offers the one action that state needs
// most as the primary button; replacing or deleting is always asked first.
const setupWords=setup=>{
  if(!setup)return "";
  const bike=bikes[setup.kit?.[3]]?.name||"Road",kits=setup.slots?.filter(Boolean).length||0,
    routes=setup.preferences?.favorites?.length||0;
  return [bike+(/bike$/i.test(bike)?"":" bike"),kits?kits+" saved kit"+(kits===1?"":"s"):"no saved kits",
    routes?routes+" favourite route"+(routes===1?"":"s"):""].filter(Boolean).join(" · ");
};
const sameSetup=(a,b)=>{
  try{return !!a&&!!b&&JSON.stringify(setupSnapshot(a))===JSON.stringify(setupSnapshot(b));}catch{return false;}
};
export function cloudGarage({owner,current,offline,view,btn,snapshot,restore,accountSetup,astraAccount,mac}){
  const service=astraAccount?"Astra":"InFlite",destination=astraAccount?"Astra":"cloud";
  const pill=h("span.ag-sync-pill",{hidden:true});
  const heading=h("summary",{},icon("cloud",18),"Cloud setup",pill);
  if(astraAccount)heading.append(h("small.ag-scope",{},"Astra account"));
  const glyph=h("span.ag-sync-icon",{"aria-hidden":"true"}),headline=h("b"),detail=h("small");
  const card=h("div.ag-sync-card",{hidden:true},glyph,h("span",{},headline,detail));
  const status=h("small.ag-sync-status",{role:"status","aria-live":"polite"});
  const actions=h("div.ag-cloud-actions");
  const more=h("div.ag-cloud-more");
  const what=h("details.ag-what",{},h("summary",{},"What’s saved"),
    h("ul",{},h("li",{},"Your bike, kit and all three kit slots"),h("li",{},"Display, wheel size and gradient strength"),
      h("li",{},"Favourite Astra routes")),
    h("p",{},"Not saved: device pairings, body measurements and personal roads."));
  const panel=h("details.ag-tailor.ag-cloud",{open:view.cloud},heading,
    h("small.ag-cloud-lede",{},"Keep this setup privately in "+service+" and use it on your other devices."),
    card,status,actions,more,what);
  let remote,busy=false,disposed=false;
  const live=()=>!disposed&&panel.isConnected&&current();
  const focus=node=>{if(node&&panel.open&&live())node.focus({preventScroll:true});};
  const conflict="Your cloud setup changed on another device.";
  // → "none" (not backed up), "same", "changed" (this device differs), or null (unknown)
  const state=()=>{
    if(!remote)return null;
    if(!remote.setup)return "none";
    const mine=snapshot();
    return mine&&sameSetup(mine,remote.setup)?"same":"changed";
  };
  function paintState(){
    const now=state();
    const [word,title,text,ic]={
      none:["Not backed up","Not backed up yet","Save to "+destination+" to use this setup on your other devices.","cloud"],
      same:["Up to date","Up to date",setupWords(remote?.setup),"check"],
      changed:["Changes to save","This device has changes",service+" has: "+setupWords(remote?.setup),"upload"]
    }[now]||[];
    pill.hidden=card.hidden=!now;
    if(!now)return now;
    pill.textContent=word;pill.dataset.state=card.dataset.state=now;
    glyph.replaceChildren(icon(ic,18));headline.textContent=title;detail.textContent=text;
    view.cloudState=now;
    return now;
  }
  function show(message){
    status.textContent=message||"";
    actions.replaceChildren();more.replaceChildren();
    const now=paintState();
    if(!remote){
      if(!offline)actions.append(btn("Check again",()=>run("check")));
      return;
    }
    const save=btn([icon("upload",16),"Save to "+destination],()=>remote.setup?ask("save"):run("save"),now==="same"?"":".ag-primary");
    if(remote.setup){
      const load=btn([icon("download",16),"Load from "+destination],()=>ask("load"));
      actions.append(save,load);
      more.append(btn([icon("trash",15),"Delete from "+destination],()=>ask("delete"),".ag-remove"));
    }else actions.append(save);
  }
  function ask(action){
    const [prompt,title]={
      save:["Replace the setup, favourites and all three kit slots saved in "+service+"?","Replace setup"],
      load:["Replace your current setup, favourites and all three kit slots on this device?","Load setup"],
      delete:["Remove the cloud copy? Kits on your devices will stay saved.","Delete setup"]
    }[action];
    status.textContent="";
    more.replaceChildren();
    const cancel=btn("Cancel",()=>{show();focus(actions.firstChild);});
    const ok=btn(title,()=>run(action),action==="delete"?".ag-remove.ag-danger":".ag-primary");
    actions.replaceChildren(h("p.ag-confirm",{},prompt),cancel,ok);
    focus(cancel);
  }
  async function run(action){
    if(!live()||busy)return;
    if(offline||navigator.onLine===false){
      remote=null;show("Reconnect to "+service+" to use your cloud setup.");return;
    }
    const checking=action==="check",loading=action==="load";
    const before=checking||action==="delete"?null:snapshot();
    if(!before&&(loading||action==="save")){show("Check the bike weight in Rider setup.");return;}
    busy=true;
    const focused=actions.contains(document.activeElement);
    actions.replaceChildren();more.replaceChildren();
    panel.setAttribute("aria-busy","true");
    status.textContent=checking?"Checking "+service+"…":loading?"Loading setup…":action==="delete"?"Deleting setup…":"Saving setup…";
    try{
      const result=await setupRequest(owner,checking||loading?undefined:
        {revision:remote.revision,setup:action==="delete"?null:before},{accountSetup,astraAccount,mac});
      if(!live())return;
      if(loading){
        if(!panel.open||JSON.stringify(before)!==JSON.stringify(snapshot())){
          show("Your setup changed. Load again to replace it.");return;
        }
        if(!result.setup||result.revision!==remote.revision){remote=null;show(conflict);return;}
        if(!await restore(result,live)&&live())show("Couldn’t save the setup on this device. Your current kit is unchanged.");
        return;
      }
      remote=result;
      show(checking?"":action==="save"?"Setup saved to "+service+".":"Cloud setup deleted.");
    }catch(error){
      if(!live())return;
      remote=null;
      show(error.status===409?conflict:error.status===401?"Sign in again to use your cloud setup.":
        "Couldn’t reach your cloud setup. Check your connection and try again.");
    }finally{
      busy=false;
      panel.removeAttribute("aria-busy");
      if(focused&&actions.firstChild&&document.activeElement===document.body)focus(actions.firstChild);
    }
  }
  // (edits made with the panel open: its state said again as you come back to it)
  panel.addEventListener("focusin",()=>{if(remote&&!busy&&!actions.querySelector(".ag-confirm"))paintState();});
  panel.addEventListener("pointerenter",()=>{if(remote&&!busy&&!actions.querySelector(".ag-confirm"))paintState();});
  panel.ontoggle=()=>{
    if(!live())return;
    view.cloud=panel.open;
    if(!panel.open||busy)return;
    if(view.loaded){
      remote=view.loaded;delete view.loaded;
      show("Setup loaded on this device.");focus(heading);
    }else run("check");
  };
  return {panel,destroy(){disposed=true;}};
}

// Applied once, on request. Only two categorical visual presets can leave
// this function. Edits in Rider setup never change a public avatar by default.
export function suggestLook({heightCm,weight}){
  if(!Number.isFinite(heightCm)||heightCm<100||heightCm>235)return null;
  const look={stature:heightCm<163?1:heightCm>=185?2:0};
  if(Number.isFinite(weight)&&weight>=25&&weight<=250){
    const proportion=weight/(heightCm/175)**2;
    look.build=proportion<64?1:proportion>88?2:0;
  }
  return look;
}

const paint=value=>"#"+kitColour(value).match(/\d+/g).map(n=>Number(n).toString(16).padStart(2,"0")).join("");

// Predict the result of a change using exactly the same build and contact
// model as the ride. Compare surfaces at one speed on level ground.
export function buildEstimate(rider,metric){
  const speed=metric?30/3.6:19*.44704;
  const pace=gear=>Math.round(gearRollout(gear,rider.parts)*90/60*(metric?3.6:1/.44704));
  const loss=surface=>Math.round(rider.mass*9.81*speed*tyreContact(rider,surface).rolling);
  return [pace(1)+"–"+pace(12)+(metric?" km/h":" mph"),loss("Asphalt")+" W",loss("Gravel")+" W"];
}

function components({chassis,kit,settings,label,select,btn,update,metric}){
  const rack=h("div.al-rack"),pickers=[];
  const read=()=>bikeParts(settings.parts,kit[3]);
  const choose=(target,title,items,value,change)=>{
    const menu=select(items,String(value(read())),v=>{
      const next={...settings.parts,...change(Number(v))};
      settings.parts=localParts(next,kit[3]).parts;
      update();
    });
    pickers.push(parts=>{menu.value=String(value(parts));});
    target.append(label(title,menu));
  };
  const numbers=(key,unit)=>partChoices[key].map(n=>[String(n),n+" "+unit]);
  const field=(target,key,title,options)=>choose(target,title,options,p=>p[key],n=>({[key]:n}));
  field(chassis,"size","Frame size",numbers("size","cm"));
  field(chassis,"stem","Stem length",numbers("stem","mm"));
  field(chassis,"crank","Crank length",numbers("crank","mm"));
  field(chassis,"material","Frame surface",[["0","Paint"],["1","Metallic"],["2","Carbon weave"]]);
  field(rack,"ring","Chainring",numbers("ring","T"));
  const stacks=partChoices.cassettes;
  choose(rack,"Cassette",stacks.map((row,i)=>[String(i),row[11]+"–"+row[0]+" T"]),
    p=>stacks.findIndex(row=>row[0]===p.large&&row[11]===p.small),
    i=>({large:stacks[i][0],small:stacks[i][11]}));
  const stock=bikeParts(null,kit[3]);
  const widths=numbers("width","mm").filter(([n])=>Number(n)<=clearance(kit[3]));
  choose(rack,"Tyre width",[["0","Auto · "+stock.width+" mm"],...widths],
    p=>settings.parts?.width===p.width?p.width:0,n=>({width:n}));
  rack.append(btn("Reset parts",()=>{delete settings.parts;update();}));
  const stats=h("dl.ag-data",{"aria-label":"Estimated gearing and rolling resistance","aria-live":"polite"});
  const values=["At 90 rpm","Asphalt","Gravel"].map(name=>{
    const dd=h("dd");stats.append(h("div",{},h("dt",{},name),dd));return dd;
  });
  const detail=h("small");
  return {
    controls:[rack,stats,detail],
    update(){
      const parts=read();
      for(const sync of pickers)sync(parts);
    },
    estimate(rider){
      const results=buildEstimate(rider,metric);
      values.forEach((dd,i)=>dd.textContent=results[i]);
      const speed=metric?"30 km/h":"19 mph";
      detail.textContent=(settings.equal?"Equal equipment uses the standard road bike. ":"")+
        "Speed range in gears 1–12. Rolling losses at "+speed+". "+
        (settings.equal?"":("Auto pressure "+Math.round(rider.nominal)+" psi. Adjust in Rider setup."));
    }
  };
}

export function fittingRoom({kit,style,view,label,select,btn,update,book,settings,metric}){
  const preview=()=>({...style,parts:bikeParts(settings.parts,kit[3])});
  const flat=h("canvas",{width:1140,height:472,"aria-hidden":"true"});
  const display=h("div.ag-display",{},flat);
  const slider=h("input",{type:"range",min:0,max:359,value:view.angle,step:1,"aria-label":"Rotate rider"});
  const angle=h("span",{"aria-hidden":"true"});
  const rotate=h("div.ag-rotate",{},icon("loop",18),slider,angle);
  const shots=[["all","Full",52],["bike","Bike",90],["rider","Rider",150],["fit","Top",90]];
  const views=h("div.ag-views",{role:"group","aria-label":"Inspect model"});
  slidingPill(views);
  const camera=h("div.ag-camera",{hidden:true},rotate,views);
  const stats=h("dl.ag-data",{"aria-label":"Estimated performance"});
  const values=["Bike + kit","Tyre pressure",metric?"Drag at 35 km/h":"Drag at 22 mph"].map(name=>{
    const value=h("dd");
    stats.append(h("div",{},h("dt",{},name),value));
    return value;
  });
  const hero=h("div.rr-panel.ag-hero",{},display,camera,stats);
  let model,drag,canvas,disposed=false;
  const turn=value=>{
    view.angle=(Math.round(value)%360+360)%360;
    slider.value=view.angle;
    angle.textContent=view.angle+"°";
    slider.setAttribute("aria-valuetext",view.angle+" degrees");
    model?.update(kit,preview(),view.angle,view.focus);
  };
  view.focus??="all";
  const inspect=(focus,degrees)=>{
    view.focus=focus;
    shots.forEach(([part],i)=>views.children[i].setAttribute("aria-pressed",String(part===focus)));
    turn(degrees);
  };
  for(const [part,name,degrees] of shots)views.append(btn(name,()=>inspect(part,degrees)));
  inspect(view.focus,view.angle);
  slider.oninput=()=>turn(slider.valueAsNumber);
  let failures=0;
  const reset=()=>{
    watcher.disconnect();
    drag=null;model?.destroy();model=null;
    canvas?.remove();canvas=null;
    camera.hidden=true;flat.hidden=false;
  };
  const steer=target=>{
    target.onpointerdown=e=>{
      if(!e.isPrimary)return;
      drag={x:e.clientX,angle:view.angle};
      target.setPointerCapture(e.pointerId);
    };
    target.onpointermove=e=>{
      if(drag&&e.isPrimary)turn(drag.angle+360*(e.clientX-drag.x)/target.clientWidth);
    };
    target.onlostpointercapture=()=>drag=null;
    target.addEventListener("webglcontextlost",()=>{if(!disposed)reset();},{once:true});
  };
  // The renderer can give up after it has been handed the canvas (WebGPU starts asynchronously; with no adapter
  // it falls back to WebGL on a fresh canvas, and with neither it hides the canvas). Follow it: steer the canvas
  // actually on screen, and go back to the flat picture, without its rotation controls, when there is none.
  const watcher=new MutationObserver(()=>{
    if(!model)return;
    const live=display.querySelector("canvas[role=img]");
    if(!live||live.hidden){failures++;reset();}
    else if(live!==canvas){canvas=live;steer(live);}
  });
  // Only allocate a GL context when the Garage tab is actually visible.
  function activate(show){
    if(!show){failures=0;reset();return;}
    // (a renderer that keeps failing isn't retried on every layout change)
    if(disposed||model||failures>1||!hero.isConnected)return;
    canvas=h("canvas",{width:920,height:510,role:"img","aria-label":"Your rider and bike"});
    display.append(canvas);
    try{model=garageView(canvas,kit,preview(),view.angle,view.focus);}catch{model=null;}
    if(!model){reset();return;}
    steer(canvas);
    watcher.observe(display,{childList:true,attributes:true,subtree:true,attributeFilter:["hidden"]});
    flat.hidden=true;camera.hidden=false;
    turn(view.angle);
  }
  // The rotation control changes the hero height. Apply it after layout to
  // avoid a ResizeObserver feedback loop when opening Garage in WebKit.
  let layout=0;
  const resize=new ResizeObserver(()=>{
    if(!layout&&!disposed)layout=requestAnimationFrame(()=>{
      layout=0;
      if(!disposed)activate(hero.clientWidth>0);
    });
  });
  resize.observe(hero);
  const traits=h("div.al-rack.ag-traits"),chassis=h("div.al-rack");
  const selects={};
  const choices=(target,entries)=>{
    for(const [key,title,names] of entries){
      const options=names.map((name,i)=>[String(i),name]);
      selects[key]=select(options,String(style[key]||0),v=>{style[key]=Number(v);update();});
      target.append(label(title,selects[key]));
    }
  };
  const number=h("input",{type:"number",inputmode:"numeric",min:0,max:999,placeholder:"Off",value:style.number||""});
  number.oninput=()=>{style.number=clamp(Math.round(number.valueAsNumber||0),0,999);update();};
  number.onchange=()=>{number.value=style.number||"";};
  traits.append(label("Race number",number));
  choices(traits,[
    ["glasses","Glasses",["Blue","Amber","Smoke"]],
    ["build","Build",["Regular","Slim","Broad"]],["stature","Stature",["Regular","Short","Tall"]],
    ["face","Face",["Oval","Round","Angular"]],["ageLook","Appearance",["Adult","Mature","Youthful"]],
    ["hair","Hair",["Short","Curly","Long"]],["hairTint","Hair colour",["Brown","Blond","Grey"]],
    ["beard","Facial hair",["Shaved","Stubble","Full"]]
  ]);
  choices(chassis,[
    ["finish","Finish",["Gloss","Satin","Matte"]],["geometry","Reach",["Balanced","Compact","Long"]],
    ["bars","Bar width",["40 cm","36 cm","44 cm"]],["saddle","Saddle height",["Neutral","−2 cm","+2 cm"]],
    ["decals","Logos",["White","Stealth","Gold"]],["tyres","Tyre walls",["Black","Tan","Cream"]],
    ["tape","Bar tape",["Black","White","Frame colour"]]
  ]);
  const build=components({chassis,kit,settings,label,select,btn,update,metric});
  const fitNote=h("small",{role:"status"});
  const suggest=btn("Match rider setup",()=>{
    const look=suggestLook(settings);
    if(!look){fitNote.textContent="Set your height in Rider setup first.";return;}
    Object.assign(style,look);
    for(const key of Object.keys(look))selects[key].value=String(look[key]);
    fitNote.textContent=Object.hasOwn(look,"build")?"Build and stature updated.":"Stature updated.";
    update();
  });
  const inputs={};
  const swatch=(key,title)=>{
    const node=h("input",{type:"color"});
    node.oninput=()=>{style[key]=node.value;update();};
    inputs[key]=node;
    return label(title,node);
  };
  traits.append(swatch("helmetPaint","Helmet paint"));
  const palette=h("div.al-rack.ag-colours",{},swatch("primary","Jersey colour"),swatch("secondary","Accent colour"),
    btn("Use palette",()=>{delete style.primary;delete style.secondary;delete style.helmetPaint;update();}));
  const section=(key,glyph,title,...parts)=>h("details.ag-tailor",{open:view[key],
    ontoggle:e=>{if(e.currentTarget.isConnected)view[key]=e.currentTarget.open;}},
    h("summary",{},icon(glyph,17),title),parts);
  const controls=[
    section("chassis","ride","Bike fit & paint",chassis,
      h("div.al-rack",{},swatch("framePaint","Frame paint"),btn("Reset paint",()=>{delete style.framePaint;update();}))),
    section("drivetrain","ride","Drivetrain & tyres",...build.controls),
    section("custom","person","Rider & custom colours",palette,traits,
      h("small",{},"Riders see your appearance and race number. Measurements stay private."),suggest,fitNote)
  ];
  const awards=[...(book.honours||[])];
  if(book.wins)awards.push(book.wins+" race win"+(book.wins===1?"":"s"));
  if(book.peaks.length)awards.push(book.peaks.length+" summits");
  const trophies=awards.length?h("div.ag-awards",{},awards.map(name=>h("span",{},icon("sparkle",16),name))):null;
  return {hero,controls,trophies,
    estimate(rider){
      const kg=rider.mass-rider.kg;
      const speed=metric?35/3.6:22*.44704;
      values[0].textContent=metric?kg.toFixed(1)+" kg":(kg*2.20462).toFixed(1)+" lb";
      values[1].textContent=Math.round(rider.psi)+" psi";
      // Still air at standard sea level. Rolling resistance is separate.
      values[2].textContent=Math.round(.5*1.225*rider.cda*speed**3)+" W";
      build.estimate(rider);
    },
    update(){
      build.update();
      paintKit(flat,kit,kitColour,style);
      inputs.primary.value=style.primary||paint(kit[0]);
      inputs.secondary.value=style.secondary||(kit[0]===6?"#49e4d1":"#122136");
      inputs.framePaint.value=style.framePaint||paint(kit[4]);
      inputs.helmetPaint.value=style.helmetPaint||["#eef7ff","#172432",inputs.primary.value][kit[6]];
      turn(view.angle);
    },
    destroy(){disposed=true;resize.disconnect();cancelAnimationFrame(layout);reset();}
  };
}

export function locker({data,kit,style,settings,store,wear,btn,notice,astraAccount,view}){
  const list=h("div.ag-locker");
  const slotRow=(slot,i)=>{
    const row=h("div",{},h("span",{},String(i+1).padStart(2,"0")),h("strong",{},slot?bikes[slot.kit[3]].name:"Empty"));
    if(slot){
      const specs=[slot.parts?.ring&&slot.parts.ring+" T",slot.parts?.width&&slot.parts.width+" mm",slot.psi&&slot.psi+" psi"];
      if(specs.some(Boolean))row.lastChild.append(h("small",{},specs.filter(Boolean).join(" · ")));
      const chip=h("i",{"aria-hidden":"true"});
      chip.style.background=slot.style.primary||kitColour(slot.kit[0]);row.firstChild.prepend(chip);
      const load=btn("Wear",()=>{
        view.kitsOpen=true;
        wear(slot,i,document.activeElement===load);
      });
      load.setAttribute("aria-label","Wear kit "+(i+1));
      load.dataset.kitWear=i;
      row.append(load);
    }
    const save=btn(slot?"Replace":"Save",async()=>{
      const next=data.slots.slice();next[i]=slotData({kit,style,psi:settings.psi,parts:settings.parts});
      if(await store(next)){
        data.slots=next;
        if(row.isConnected){
          // Leave other slots and their focus alone during a save.
          const focused=document.activeElement===save;
          const replacement=slotRow(next[i],i);
          row.replaceWith(replacement);
          if(focused)replacement.lastElementChild.focus({preventScroll:true});
          notice.textContent="Kit "+(i+1)+" saved";
        }
      }
    });
    save.setAttribute("aria-label",(slot?"Replace kit ":"Save to slot ")+(i+1));
    row.append(save);
    return row;
  };
  list.append(...data.slots.map(slotRow));
  return h("details.ag-tailor",{open:view.kitsOpen,
    ontoggle:e=>{if(e.currentTarget.isConnected)view.kitsOpen=e.currentTarget.open;}},
    h("summary",{},icon("bookmark",16),"Saved kits",
      astraAccount&&h("small.ag-scope",{},"This device")),list,
    h("small",{},"Saves your look, bike, components and virtual tyre pressure on this device."));
}

// A private road is an explicit, independently versioned backup. Only
// projected offsets (metres), elevation and surface leave this device.
export function roadCopy(track){
  const line=track?.line;
  if(!Array.isArray(line)||track.earth||track.continent||track.key||track.loop||
      line.length<2||line.length>100102||line[0]?.[0]!==0||line[0]?.[2]!==0||
      !line.every(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)&&
        Math.abs(p[0])<=501000&&Math.abs(p[2])<=501000&&p[1]>=-500&&p[1]<=10000))
    throw Error("Invalid private road");
  return {line:line.map(([x,y,z])=>[x,y,z]),flat:!!track.flat,surface:track.surface==="Gravel"?"Gravel":"Asphalt"};
}

export async function restoreRoad(data){
  const road=roadCopy(data);
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(road.line)));
  const code=Array.from(new Uint8Array(digest).slice(0,16),v=>v.toString(16).padStart(2,"0")).join("");
  return {...road,name:"Private road",kind:"Private backup",code};
}

export async function roadRequest(owner,write,{accountRoad,astraAccount,mac}={}){
  if(astraAccount&&!mac&&!accountRoad)throw Error("Road unavailable");
  const signal=AbortSignal.timeout(60000);
  const value=write?{revision:write.revision,road:write.road===null?null:roadCopy(write.road)}:undefined;
  let result;
  if(accountRoad)result=await accountRoad(value,signal);
  else{
    const headers={"X-Inflite-Route-Owner":owner};
    const options={headers,cache:"no-store",signal};
    if(value){
      headers["Content-Type"]="application/json";
      options.method="POST";
      options.body=JSON.stringify(value);
    }
    const response=await fetch("/api/fitness/astra-road",options);
    if(!response.ok)throw Object.assign(Error("Road unavailable"),{status:response.status});
    result=await response.json();
  }
  const {revision,road}=result;
  if(!Number.isSafeInteger(revision)||revision<0||write&&(revision!==write.revision+1||
      (write.road===null)!==(road===null)))throw Error("Invalid road response");
  return {revision,road:road===null?null:roadCopy(road)};
}

export function cloudRoad({owner,current,offline,track,restore,btn,...connection}){
  const status=h("small",{role:"status"});
  const actions=h("div.ag-cloud-actions");
  const panel=h("details.ag-tailor.as-private-road",{},h("summary",{},icon("cloud",17),"Private road backup"),
    h("small",{},"Keep one personal road on your account. Only the route shape, elevation and surface are saved. The shape may still identify places."),status,actions);
  const live=()=>panel.isConnected&&current();
  const personal=track&&!track.key&&!track.loop&&!track.earth&&!track.continent;
  let remote,busy=false;
  function show(message){
    status.textContent=message;
    actions.replaceChildren();
    if(!remote){actions.append(btn("Check again",()=>run("check")));return;}
    if(personal)actions.append(btn("Back up this road",()=>ask("save")));
    if(remote.road)actions.append(btn("Load private road",()=>ask("load")),btn("Delete backup",()=>ask("delete")));
  }
  function ask(action){
    const [prompt,confirm]={
      save:[remote.road?"Replace the private road on your account?":"Upload this road to your account?","Save road"],
      load:["Replace the selected course with your private road?","Load road"],
      delete:["Delete the private road from your account? Local roads will stay on this device.","Delete road"]
    }[action];
    status.textContent=prompt;
    const cancel=btn("Cancel",()=>show(summary()));
    actions.replaceChildren(cancel,btn(confirm,()=>run(action)));
    cancel.focus({preventScroll:true});
  }
  function summary(){
    return remote?.road?"One road saved privately.":personal?"No backup yet.":"Import a GPX file to back up a road.";
  }
  async function run(action){
    if(busy||!live())return;
    busy=true;
    actions.replaceChildren();
    status.textContent="Checking your private road…";
    try{
      const read=action==="check"||action==="load";
      const next=await roadRequest(owner,read?undefined:{revision:remote.revision,road:action==="delete"?null:track},connection);
      if(!live())return;
      if(action==="load"){
        if(!next.road||next.revision!==remote.revision)throw Object.assign(Error(),{status:409});
        const source=await restoreRoad(next.road);
        if(live()&&panel.open)restore(source);
      }else {
        remote=next;
        show(action==="delete"?"Private backup deleted.":summary());
      }
    }catch(error){
      if(!live())return;
      remote=null;
      show(error.status===409?"The backup changed on another device. Check again.":
        error.status===413?"This road is too large to back up.":"Couldn’t access your private road. Check your account and connection.");
    }finally{busy=false;}
  }
  panel.ontoggle=()=>{
    if(!panel.open)return;
    if(offline||navigator.onLine===false){status.textContent="Reconnect to use your private backup.";return;}
    run("check");
  };
  return panel;
}
