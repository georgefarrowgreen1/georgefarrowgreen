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

export function fittingRoom({kit,style,view,label,select,btn,update,book}){
  const flat=h("canvas",{width:1140,height:472,"aria-hidden":"true"});
  const display=h("div.ag-display",{},flat);
  const slider=h("input",{type:"range",min:0,max:359,value:view.angle,step:1,"aria-label":"Rotate rider"});
  const rotate=h("div.ag-rotate",{hidden:true},icon("loop",18),slider);
  const hero=h("div.ag-hero",{},display,rotate);
  let model,drag,canvas,frame,disposed=false;
  const turn=value=>{
    view.angle=(Math.round(value)%360+360)%360;
    slider.value=view.angle;
    slider.setAttribute("aria-valuetext",view.angle+" degrees");
    if(model&&!frame)frame=requestAnimationFrame(()=>{frame=0;model?.update(kit,style,view.angle);});
  };
  slider.oninput=()=>turn(slider.valueAsNumber);
  const reset=()=>{
    if(frame)cancelAnimationFrame(frame);
    frame=0;model?.destroy();model=null;
    canvas?.remove();canvas=null;
    rotate.hidden=true;flat.hidden=false;
  };
  // Only allocate a GL context when the Garage tab is actually visible.
  function activate(show){
    if(!show){reset();return;}
    if(disposed||model||!hero.isConnected)return;
    canvas=h("canvas",{width:920,height:510,role:"img","aria-label":"Your rider and bike"});
    display.append(canvas);
    try{model=garageView(canvas,kit,style,view.angle);}catch{model=null;}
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
    flat.hidden=true;rotate.hidden=false;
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
  const traits=h("div.al-rack.ag-traits");
  const number=h("input",{type:"number",inputmode:"numeric",min:0,max:999,placeholder:"Off",value:style.number||""});
  number.oninput=()=>{style.number=clamp(Math.round(number.valueAsNumber||0),0,999);update();};
  number.onchange=()=>{number.value=style.number||"";};
  traits.append(label("Race number",number));
  for(const [key,title,names] of [
    ["build","Build",["Regular","Slim","Broad"]],["face","Face",["Oval","Round","Angular"]],
    ["beard","Facial hair",["Shaved","Stubble","Full"]],["glasses","Glasses",["Blue","Amber","Smoke"]]
  ]){
    traits.append(label(title,select(names.map((name,i)=>[String(i),name]),String(style[key]||0),v=>{style[key]=Number(v);update();})));
  }
  const palette=h("div.al-rack.ag-colours");
  const inputs=[];
  for(const [key,title] of [["primary","Jersey colour"],["secondary","Accent colour"]]){
    const node=h("input",{type:"color"});
    node.oninput=()=>{style[key]=node.value;update();};
    inputs.push(node);palette.append(label(title,node));
  }
  palette.append(btn("Use palette",()=>{delete style.primary;delete style.secondary;update();}));
  const controls=h("details.ag-tailor",{open:view.custom,ontoggle:e=>{if(e.currentTarget.isConnected)view.custom=e.currentTarget.open;}},
    h("summary",{},icon("person",17),"Rider & custom colours"),traits,palette,
    h("small",{},"Your colours and number are visible to other riders in live sessions."));
  const awards=[...(book.honours||[])];
  if(book.wins)awards.push(book.wins+" race win"+(book.wins===1?"":"s"));
  if(book.peaks.length)awards.push(book.peaks.length+" summits");
  const trophies=awards.length?h("div.ag-awards",{},awards.map(name=>h("span",{},icon("sparkle",16),name))):null;
  return {hero,controls,trophies,
    update(){
      paintKit(flat,kit,kitColour,style);
      inputs[0].value=style.primary||"#"+kitColour(kit[0]).match(/\d+/g).map(n=>Number(n).toString(16).padStart(2,"0")).join("");
      inputs[1].value=style.secondary||(kit[0]===6?"#49e4d1":"#122136");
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
