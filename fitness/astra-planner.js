// Local ride planning and return cues. No route search, power target or
// planned finish time is written to the public activity or the group feed.
import {h,icon} from "./ui.js";
import {createTiming} from "./astra-timing.js";
import {durations,efforts,timedLoops,shortcut} from "./astra-return.js";
import {circuits,plan} from "./alpine-course.js";
import {flatten} from "./workouts.js";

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

// Fitness and Astra, talking: a ride planned in Fitness becomes a target in
// Astra (its time and its average power), and Astra suggests the loops that
// take about that long at that power for this rider and bike. The estimate
// is the same route timing behind "Plan by time".
/**
 * @typedef {{name:string, minutes:number, watts:number}} PlanTarget
 * @typedef {{id:string, dir:number, name:string, length:number, gain:number, [key:string]:any}} RouteRow
 */

/**
 * A planned ride's time and average power. Free-ride steps count as easy
 * endurance (55% of FTP). Not a ride, no FTP or no steps: null.
 * @param {any} workout a Fitness workout ({sport, name, steps})
 * @param {number|null|undefined} ftp
 * @returns {PlanTarget|null}
 */
export function planTarget(workout, ftp) {
  if (workout?.sport!=="ride" || !Array.isArray(workout.steps) || !(Number(ftp)>=40)) return null;
  let secs=0, work=0;
  for (const s of flatten(workout)) {
    if (!(s.secs>0)) continue;
    const share = s.kind==="free" || !Number.isFinite(s.from) ? .55 : (s.from+(s.to??s.from))/2;
    secs += s.secs; work += share*s.secs;
  }
  if (secs<600) return null;
  return {name:String(workout.name||"Planned ride"), minutes:Math.round(secs/60), watts:Math.round(work/secs*Number(ftp)), style:planStyle(workout)};
}

/**
 * What kind of riding a planned session wants of the roads: "hills" (hill
 * repeats, climbing), "recovery" (flat and easy), "intervals" (steady roads
 * for efforts at tempo and above) or "endurance" (the rest).
 * @param {any} workout
 * @returns {"hills"|"recovery"|"intervals"|"endurance"}
 */
export function planStyle(workout) {
  const words = [workout?.id, workout?.name].filter(Boolean).join(" ");
  if (/hill|climb|\bkom\b/i.test(words)) return "hills";
  const kind = String(workout?.kind||"").toLowerCase();
  if (kind==="recovery" || /recovery/i.test(words)) return "recovery";
  if (["tempo","sweet spot","threshold","vo₂ max","anaerobic","test"].includes(kind)) return "intervals";
  return "endurance";
}
const styleWords = {endurance:"endurance ride", recovery:"recovery ride", hills:"hill session", intervals:"interval session"};
/** The plan in a few words: "90 min endurance ride". */
export const planWords = target => target.minutes+" min "+(styleWords[target.style]||"ride");

/**
 * At a junction, the road that best fits today's plan, and why, or null.
 * `choices` are junctionChoices (each with `pick`, `name`, `grade`, and raw
 * `metres` and `climb`). `remaining` is the plan's minutes left; `minutes(pick)`,
 * where known, the minutes to get back by that road; `roadMinutes(pick)` the
 * minutes to ride that road; `cue` the workout step now running, if any.
 * @param {Array<{pick:number,name:string,grade:number,metres:number,climb:number}>} choices
 * @param {{name:string,minutes:number,style?:string}|null} target
 * @param {{remaining?:number, minutes?:(pick:number)=>number|undefined, roadMinutes?:(pick:number)=>number|undefined, cue?:{kind:string}|null}} [context]
 * @returns {{pick:number, reason:string}|null}
 */
export function junctionFit(choices, target, {remaining, minutes, roadMinutes, cue}={}) {
  if (!target || !Array.isArray(choices) || choices.length<2) return null;
  const style = target.style||"endurance", left = Number.isFinite(remaining) ? remaining : target.minutes;
  const steep = c => c.grade||0, climb = c => c.climb||0, length = c => c.metres||0;
  const by = (list, f) => list.slice().sort((a,b)=>f(a)-f(b)||a.pick-b.pick)[0];
  // Plan done: the easy way on, whatever the session was.
  if (left<=0) {
    const easy = by(choices, c=>steep(c)*1000+climb(c));
    return {pick:easy.pick, reason:"Your "+planWords(target)+" is done · easy way on"};
  }
  // Back in time, where the ride knows the way back: the longest that fits.
  const back = minutes && choices.filter(c=>Number.isFinite(minutes(c.pick)));
  if (back?.length) {
    const fits = back.filter(c=>minutes(c.pick)<=left+2);
    const best = fits.length ? by(fits, c=>-minutes(c.pick)+(style==="hills"?-climb(c)/40:style==="recovery"?climb(c)/20:0)) : by(back, c=>minutes(c.pick));
    return {pick:best.pick, reason:(fits.length?"Fits your ":"Quickest back for your ")+planWords(target)};
  }
  // Not a road that outlasts the plan, where its time is known.
  const time = c => roadMinutes?.(c.pick);
  const within = choices.filter(c=>!Number.isFinite(time(c))||time(c)<=left+5);
  const pool = within.length ? within : choices;
  if (style==="hills" || style==="intervals" && cue?.kind==="work") {
    const climbs = pool.filter(c=>steep(c)>=.03&&climb(c)>=20);
    if (!climbs.length) return null;
    const best = style==="hills" ? by(climbs, c=>-climb(c)) : by(climbs, c=>Math.abs(steep(c)-.06)-climb(c)/1000);
    const gain = Math.round(climb(best))+" m";
    return {pick:best.pick, reason:style==="hills"?"Climbs "+gain+" for your "+target.name:"Steady climb for this interval"};
  }
  if (style==="recovery") {
    const flat = by(pool, c=>steep(c)*1000+climb(c)/10);
    return {pick:flat.pick, reason:"Flattest road for your "+planWords(target)};
  }
  // Endurance and intervals between efforts: an even road, as long as the plan has time for.
  const even = by(pool, c=>(steep(c)>=.07?1000:0)+steep(c)*100-Math.min(length(c), left*400)/1000);
  return {pick:even.pick, reason:"Fits your "+planWords(target)};
}

/**
 * The loops that take closest to the plan's time at its power, best first:
 * each row gains `estimate` (minutes). Within a fifth of the planned time,
 * at most `limit` of them. Summits and imported tracks have no loop timing.
 * @param {RouteRow[]} rows from routeChoices
 * @param {(edge:number, dir:number, watts:number)=>number} timing createTiming(rider)
 * @param {PlanTarget} target
 * @param {number} [limit]
 */
export function suggestRoutes(rows, timing, target, limit=3) {
  if (!target || !(target.minutes>0) || !(target.watts>0)) return [];
  /** @type {Array<RouteRow & {estimate:number, off:number}>} */
  const out = [];
  const seen = new Set();
  for (const row of rows) {
    const key = row.id+"/"+row.dir;
    if (row.id==="free" || row.id==="imported" || !Object.hasOwn(circuits,row.id) || seen.has(key)) continue;
    seen.add(key);
    let seconds = 0;
    for (const leg of plan(row.id,row.dir).list) seconds += timing(leg.id,row.dir,target.watts);
    if (!Number.isFinite(seconds) || seconds<=0) continue;
    const estimate = Math.max(1,Math.round(seconds/60)), off = Math.abs(estimate-target.minutes)/target.minutes;
    if (off>.2) continue;
    // Then the roads the session wants: climbing for hills, flat for recovery,
    // nothing too steep for endurance. Within a fifth of the time either way.
    const rate = row.length>0 ? row.gain/row.length*1000 : 0;   // metres climbed a kilometre
    const terrain = target.style==="hills" ? -Math.min(.2,rate/100) : target.style==="recovery" ? Math.min(.3,rate/60)
      : target.style==="endurance" ? Math.min(.15,Math.max(0,rate-15)/150) : 0;
    out.push({...row, estimate, off, score:off+terrain, reason:routeReason(target,rate)});
  }
  return out.sort((a,b)=>a.score-b.score||a.off-b.off||a.gain-b.gain).slice(0,limit);
}
function routeReason(target, rate) {
  if (target.style==="hills") return rate>=15 ? "Climbing for your "+target.name : "About your "+target.minutes+" min";
  if (target.style==="recovery") return rate<=8 ? "Flat for your "+planWords(target) : "About your "+target.minutes+" min";
  return "Fits your "+planWords(target);
}
