// Local ride planning and return cues. No route search, power target or
// planned finish time is written to the public activity or the group feed.
import {h,icon} from "./ui.js";
import {createTiming} from "./astra-timing.js";
import {durations,efforts,timedLoops,shortcut} from "./astra-return.js";
import {circuits} from "./alpine-course.js";

const hint=spare=>spare<0?(-spare)+" min over":spare<5?"Tight fit":spare+" min spare";
const planHint=spare=>spare<0?hint(spare):spare===0?"No buffer":spare+" min spare";
const status=spare=>spare<0?"over":spare<5?"tight":"fit";

export function planner(dialog,rows,rider,current,far,high,accept){
  const timing=createTiming(rider);
  const title=dialog.querySelector("h2");
  const back=h("button.as-back-routes",{type:"button",onclick:close},icon("back",17),"Back to routes");
  const open=h("button.as-by-time",{type:"button",onclick:show},icon("today",17),"Plan by time");
  const count=h("small",{role:"status"});
  const options=h("div.as-timed-options",{"aria-label":"Loops by time"});
  const field=(key,list,unit,initial)=>{
    const input=h("select.as-"+key,{onchange:refresh},list.map(value=>h("option",{value},value+" "+unit)));
    input.value=initial;
    return input;
  };
  const duration=field("duration",durations,"min",current?.budget||60);
  const effort=field("effort",efforts,"W",current?.watts||200);
  const controls=h("div.as-time-controls",{},
    h("label",{},"Riding time",duration),h("label",{},"Steady power",effort));
  const note=h("div.as-time-note",{},back,count);
  const summary=h("p.as-time-hint",{},"Lago Alba loops · Estimates use your rider and bike. Power here only affects the estimate.");
  function show(){
    dialog.classList.add("as-timing");
    title.textContent="Plan by time";
    dialog.append(controls,note,options);
    refresh();duration.focus();
  }
  function close(){
    if(!dialog.classList.contains("as-timing"))return false;
    dialog.classList.remove("as-timing");
    controls.remove();note.remove();options.remove();
    title.textContent="Choose a route";open.focus({preventScroll:true});
    return true;
  }
  function refresh(){
    const fit=[],tight=[],over=[];
    for(const row of timedLoops(rows,timing,+effort.value,+duration.value)){
      (row.spare>=5?fit:row.spare>=0?tight:over).push(row);
    }
    // Keep the original recommendation and ranking within each group.
    // Show viable loops before riders have to sift through overruns.
    const loops=[...fit,...tight,...over];
    count.textContent=fit.length?fit.length+" with 5+ min spare":tight.length?"Tight fits only":over.length?"No routes fit":"No estimates";
    const buttons=loops.map((row,i)=>{
      const best=i===0&&fit.length>0;
      const direction=row.dir===-1?" · Clockwise":"";
      return h("button.as-timed-option",{type:"button","data-route":row.id,"data-recommended":String(best),
        "data-margin":status(row.spare),onclick:()=>accept(row)},
        h("span",{},best&&h("small.as-suggestion",{},icon("check",15),"Best fit"),
          h("strong",{},row.name),h("small",{},far(row.length)+" · "+high(row.gain)+" ascent"+direction)),
        h("span",{},h("strong",{},row.estimate+" min"),h("small",{},planHint(row.spare))));
    });
    options.replaceChildren(summary,...buttons);
    if(!loops.length)options.append(h("p",{},"No estimate for this effort. Try another power or browse all routes."));
    options.scrollTop=0;
  }
  return {button:open,back:close};
}

export function timeSummary(p,clear){
  const text=h("span",{},h("b",{},p.budget+" min ride · "+p.watts+" W"),
    h("small",{},"Live return time"));
  return h("div.as-time-summary",{},icon("today",19),text,
    h("button",{type:"button","aria-label":"Remove time plan",onclick:clear},"Remove"));
}
export function homeClock(){
  const el=h("div.al-home-time",{hidden:true});
  const main=h("b"),detail=h("small");
  el.append(icon("today",15),main,detail);
  function update(st){
    const {homePlan:p,homeGuide:g}=st;
    if(!p){el.hidden=true;return;}
    const margin=g&&g.budget-g.minutes;
    const label=p.arrived!=null?"Back at start":g?"Back in ~"+g.minutes+" min":"Recalculating";
    const offer=shortcut(st);
    const sub=p.arrived!=null?"Ride on or finish":!g?"Check your effort":
      offer?offer.name+" saves "+offer.saved+" min":hint(margin);
    if(el.hidden)el.hidden=false;
    if(main.textContent!==label)main.textContent=label;
    if(detail.textContent!==sub)detail.textContent=sub;
    const kind=g?status(margin):"";
    if(el.dataset.margin!==kind)el.dataset.margin=kind;
  }
  return {el,update};
}
export function timeResult(p,elapsed){
  if(!p||!Object.hasOwn(circuits,p.id))return null;
  const seconds=p.arrived??elapsed;
  const actual=Math.ceil(seconds/60);
  const duration=seconds<60?Math.round(seconds)+" s":actual+" min";
  const delta=p.budget-actual;
  const detail=p.arrived==null?"Finished away from start":
    delta===0?"Back on time":Math.abs(delta)+" min "+(delta<0?"over plan":"to spare");
  const changes=[p.turned&&"U-turn",p.detours&&p.detours+" detour"+(p.detours===1?"":"s")].filter(Boolean);
  return h("div.as-time-result",{},h("b",{},circuits[p.id].name+" · "+p.budget+" min plan"),
    h("small",{},(p.arrived!=null?"Back in ":"Rode ")+duration+" · "+detail+
      (changes.length?" · "+changes.join(" · "):"")));
}
