import {h,icon} from "./ui.js";
import {outfit,bikes,clamp} from "./alpine-course.js";
import {visibleStyle,pressures} from "./astra-identity.js";
import {garageView,kitColour} from "./alpine-scene.js";
import {paintKit} from "./astra-deck.js";

// Keep the palette array readable from older installations. Each slot stores
// only the bike and outfit, never private fit data or race settings.
export function garageData(saved){
  const read=value=>({kit:outfit(value?.kit??value),style:visibleStyle(value?.style),
    psi:pressures.includes(value?.psi)?value.psi:0});
  return {...read(saved),slots:Array.from({length:3},(_,i)=>saved?.slots?.[i]?read(saved.slots[i]):null)};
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
export function fittingRoom({kit,style,view,label,select,btn,update,book,settings,metric}){
  const flat=h("canvas",{width:1140,height:472,"aria-hidden":"true"});
  const display=h("div.ag-display",{},flat);
  const slider=h("input",{type:"range",min:0,max:359,value:view.angle,step:1,"aria-label":"Rotate rider"});
  const angle=h("span",{"aria-hidden":"true"});
  const rotate=h("div.ag-rotate",{},icon("loop",18),slider,angle);
  const shots=[["all","Full",52],["bike","Bike",90],["rider","Rider",150],["fit","Top",90]];
  const views=h("div.ag-views",{role:"group","aria-label":"Inspect model"});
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
    model?.update(kit,style,view.angle,view.focus);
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
  const reset=()=>{
    drag=null;model?.destroy();model=null;
    canvas?.remove();canvas=null;
    camera.hidden=true;flat.hidden=false;
  };
  // Only allocate a GL context when the Garage tab is actually visible.
  function activate(show){
    if(!show){reset();return;}
    if(disposed||model||!hero.isConnected)return;
    canvas=h("canvas",{width:920,height:510,role:"img","aria-label":"Your rider and bike"});
    display.append(canvas);
    try{model=garageView(canvas,kit,style,view.angle,view.focus);}catch{model=null;}
    if(!model){reset();return;}
    canvas.onpointerdown=e=>{
      if(!e.isPrimary)return;
      drag={x:e.clientX,angle:view.angle};
      canvas.setPointerCapture(e.pointerId);
    };
    canvas.onpointermove=e=>{
      if(drag&&e.isPrimary)turn(drag.angle+360*(e.clientX-drag.x)/canvas.clientWidth);
    };
    canvas.onlostpointercapture=()=>drag=null;
    canvas.addEventListener("webglcontextlost",()=>{if(!disposed)reset();},{once:true});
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
    ["bars","Bar width",["40 cm","36 cm","44 cm"]],["saddle","Saddle height",["Neutral","−2 cm","+2 cm"]]
  ]);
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
    },
    update(){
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

export function locker({data,kit,style,settings,store,wear,btn,notice}){
  const list=h("div.ag-locker");
  const render=()=>list.replaceChildren(...data.slots.map((slot,i)=>{
    const row=h("div",{},h("span",{},String(i+1).padStart(2,"0")),h("strong",{},slot?bikes[slot.kit[3]].name:"Empty"));
    if(slot){
      if(slot.psi)row.lastChild.append(h("small",{},slot.psi+" psi"));
      const chip=h("i",{"aria-hidden":"true"});
      chip.style.background=slot.style.primary||kitColour(slot.kit[0]);row.firstChild.prepend(chip);
      const load=btn("Wear",()=>wear(slot));load.setAttribute("aria-label","Wear kit "+(i+1));
      row.append(load);
    }
    const save=btn(slot?"Replace":"Save",async()=>{
      const next=data.slots.slice();next[i]={kit:kit.slice(),style:visibleStyle(style),psi:settings.psi||0};
      if(await store(next)){
        data.slots=next;render();notice.textContent="Kit "+(i+1)+" saved";
      }
    });
    save.setAttribute("aria-label","Save to slot "+(i+1));
    row.append(save);
    return row;
  }));
  render();
  return h("details.ag-tailor",{},h("summary",{},icon("bookmark",16),"Saved kits"),list,
    h("small",{},"Saves your look, bike and virtual tyre pressure."));
}
