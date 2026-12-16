// Saved progress lives in this rider's local Astra passport. Only catalogue
// identifiers can enter the atlas. Personal GPS roads contribute totals only.
import {h,icon} from "./ui.js";
import {drawPassport,continentRegions,continentRoutes,grandCrossing,summitsTour,continentCourse,continentPicker,verifyContinent} from "./astra-continent.js";

const routes=new Map(continentRoutes.map(r=>[r.id,r]));
export const publicJourney=source=>!!source?.continent&&verifyContinent(source);
// Recovery runs every ten seconds. A 350 km public itinerary is over
// 70,000 vertices. Rebuild it from the immutable catalogue revision once
// on restore instead of serialising several megabytes at every checkpoint.
export function recoveryCourse(track){
  return publicJourney(track)?{catalogue:track.continent.id,code:track.code}:track;
}
export function restoreCourse(saved){
  if(!saved?.catalogue)return saved;
  const plan=routes.get(saved.catalogue);
  if(!plan||plan.code!==saved.code)throw Error("This draft needs its original Astra road version.");
  return continentCourse(plan.id);
}
export const expeditions=[
  {id:"grand",name:"Grand Crossing",stages:grandCrossing},
  {id:"skyline",name:"High passes",stages:summitsTour}
];
export function itinerary(book,id){
  const tour=expeditions.find(t=>t.id===id);
  if(!tour)return null;
  const saved=book.journeys?.[id];
  const stages=tour.stages.map(k=>routes.get(k));
  const index=saved?.done?stages.length:Math.max(0,tour.stages.indexOf(saved?.route));
  const route=stages[index],total=stages.reduce((n,r)=>n+r.length,0);
  const progress=route&&saved?.route===route.id&&Number.isFinite(saved.progress)?Math.min(route.length,Math.max(0,saved.progress)):0;
  const covered=stages.slice(0,index).reduce((n,r)=>n+r.length,0)+progress;
  return {...tour,stages,index,route,total,covered,progress};
}

// Maintain the continuous stretch actually ridden from the start. Retreating,
// a return leg, jumping to another wheel and going round a loop cannot add
// shortcut distance. Read this before the next physics step, even at a U-turn.
export function markJourney(st,from,dir,metres,length,continent){
  // Register places in either direction. Progress on a timed itinerary
  // stays separate, so turning around cannot skip part of a stage.
  if(continent&&metres>0){
    const places=st.explored??={regions:[],peaks:[]};
    const end=from+dir*metres,lo=Math.min(from,end),hi=Math.max(from,end);
    for(const r of continent.sections)if(r.start<hi&&r.end>lo&&!places.regions.includes(r.region))places.regions.push(r.region);
    for(const p of continent.climbs)if(p.s>=lo&&p.s<=hi&&!places.peaks.includes(p.id))places.peaks.push(p.id);
  }
  const j=st.expedition;
  if(dir!==1||!(metres>0))return;
  if(j&&from<=j.progress+.01){
    j.progress=Math.min(length,Math.max(j.progress,from+metres));
    j.finish=j.progress>=length-.01;
  }
  if(from<=(st.covered||0)+.01)st.covered=Math.min(length,Math.max(st.covered||0,from+metres));
}

export function recordJourney(book,st,source,date=new Date()){
  if(!(st.metres>=1))return;
  const years=book.years??={},year=date.getFullYear();
  const log=years[year]??={metres:0,seconds:0,ascent:0,longest:0,rides:0,days:[],regions:[],roads:[],peaks:[]};
  log.rides++;log.metres+=st.metres;log.ascent+=st.ascent||0;log.seconds+=st.seconds||0;
  log.longest=Math.max(log.longest,st.metres);
  const add=(list,key)=>{if(!list.includes(key))list.push(key);};
  add(log.days,date.getMonth()*32+date.getDate());
  if(!publicJourney(source))return;
  const c=source.continent,journey=st.expedition;
  for(const key of st.explored?.regions||[])if(c.sections.some(r=>r.region===key))add(log.regions,key);
  for(const key of st.explored?.peaks||[])if(c.climbs.some(p=>p.id===key))add(log.peaks,key);
  const trip=journey&&itinerary(book,journey.id);
  let start=0,covered=st.covered||0;
  if(trip?.route&&trip.route.id===c.id&&journey.route===c.id&&journey.progress>=trip.progress&&
      journey.progress<=trip.progress+st.metres+.05){
    start=trip.progress;covered=journey.progress;
    const next=trip.stages[trip.index+1];
    const finished=journey.finish&&covered>=trip.route.length-.1;
    const journeys=book.journeys??={};
    journeys[trip.id]=finished?{route:next?.id,progress:0,done:!next}:{route:c.id,progress:covered};
  }
  for(const section of c.sections){
    if(section.start<covered&&section.end>start)add(log.regions,section.region);
  }
  for(const summit of c.climbs){
    if(summit.s>start&&summit.s<=covered)add(log.peaks,summit.id);
  }
  if(covered>=routes.get(c.id).length-.1)add(log.roads,c.id);
}
export function checkpoint(st,source,far){
  const j=st.expedition,tour=j&&expeditions.find(t=>t.id===j.id);
  if(!tour||source?.continent?.id!==j.route)return;
  const stage=tour.stages.indexOf(j.route)+1;
  return h("div.aj-note",{},h("strong",{},tour.name+" · "+stage+" / "+tour.stages.length),
    h("small",{},j.finish?stage===tour.stages.length?"Tour complete · Save to stamp your passport":"Stage complete · Save to unlock the next stage":
      "Save to resume from "+far(j.progress)+" on this device"));
}
export function journeyCue(st,source,far){
  const c=source.continent;
  const road=c.sections.find(r=>st.s<=r.end)||c.sections.at(-1);
  const place=[...c.towns,...c.climbs].filter(p=>(p.s-st.s)*st.dir>10).sort((a,b)=>(a.s-b.s)*st.dir)[0];
  return {title:road?.name||source.name,next:st.expedition?.finish?"Stage complete · Save to advance":
    place?place.name+" · "+far(Math.abs(place.s-st.s)):st.dir>0?"Stage finish":"Return leg"};
}

function calendar(book,far,high){
  const years=book.years||{},today=new Date().getFullYear();
  const yearsAvailable=Array.from(new Set([...Object.keys(years).map(Number),today])).sort((a,b)=>b-a);
  const content=h("div.aj-log");
  const year=h("select",{"aria-label":"Year",onchange:draw},yearsAvailable.map(y=>h("option",{value:y},y)));
  function draw(){
    const log=years[year.value],regions=new Set(log?.regions);
    const atlas=h("canvas.aj-map",{width:840,height:600,role:"img","aria-label":"Visited regions and completed roads in "+year.value});
    drawPassport(atlas,log,year.value);
    const grid=h("div.aj-days",{"aria-label":"Active days by month"});
    for(let m=0;m<12;m++){
      const month=new Date(+year.value,m,1).toLocaleString(undefined,{month:"short"});
      const days=log?.days.filter(d=>Math.floor(d/32)===m).length||0;
      grid.append(h("span",{title:month+" · "+days+" active days",vars:{"--days":days/31*100+"%"}},month,h("b",{},String(days))));
    }
    const cell=(name,value)=>h("div",{},h("b",{},String(value)),h("small",{},name));
    content.replaceChildren(h("div.aj-stamps",{},cell("Distance",far(log?.metres||0)),cell("Climbing",high(log?.ascent||0)),
      cell("Active days",log?.days.length||0),cell("Rides",log?.rides||0),cell("Longest",far(log?.longest||0)),cell("Hours",((log?.seconds||0)/3600).toFixed(1))),
      grid,atlas,h("small",{},"Mint · visited regions     Gold · completed routes"),h("b",{},regions.size+" regions · "+(log?.roads.length||0)+" routes · "+(log?.peaks.length||0)+" summits"),
      h("div.aj-places",{},continentRegions.map((r,i)=>h(regions.has(r.id)?"strong":"span",{},regions.has(r.id)&&"✓ ",(i+1)+" · "+r.name))),
      h("small",{},"Annual totals start with your first save in Astra 10. Finish a continental route from its start to trace it in gold."));
  }
  draw();
  return h("section.aj-year",{},h("div.aj-row",{},h("b",{},"Your riding year"),year),content,
    h("small",{},"All time on this device · "+(book.rides||0)+" rides · "+far(book.distance||0)+" · "+high(book.gain||0)+" up"));
}

export function journeyDesk({book,track,metric,far,high,btn,prepare,current,page,select,setTrack,depart}){
  const drawer=h("div.aj-content",{hidden:true,id:"aj-detail"});
  const tabs=h("div.aj-tabs",{"aria-label":"Astra continent",role:"group"});
  const hero=h("div.aj-head",{},icon("mountain",23),h("strong",{},"The Grand Crossing"),h("small",{},"ASTRA 10"));
  const desk=h("section.aj-desk",{},hero,tabs,drawer);
  function show(key){
    page=key;select(key);
    for(const button of tabs.children)button.setAttribute("aria-expanded",String(key===button.dataset.expedition));
    drawer.hidden=!key;drawer.replaceChildren();
    if(key==="routes")drawer.append(continentPicker({track,prepare,setTrack,metric,current,onExpedition:id=>show(id==="skyline"?"skyline":"grand")}));
    else if(key==="career")drawer.append(calendar(book,far,high));
    else if(key){
      const tour=itinerary(book,key),{route,index,stages}=tour;
      const swap=key==="grand"?"skyline":"grand";
      const fill=h("progress",{max:tour.total,"aria-label":tour.name+" distance"});fill.value=tour.covered;
      drawer.append(h("div.aj-row",{},h("b",{},tour.name),btn(itinerary(book,swap).name,()=>show(swap),".aj-switch")),
        fill,h("small",{},far(tour.covered)+" of "+far(tour.total)+" · "+index+" of "+stages.length+" stages complete"));
      if(route){
        const action=btn((tour.progress?"Resume stage ":"Load stage ")+(index+1),()=>prepare(async()=>{
          const source=continentCourse(route.id);
          return ()=>depart(source,{id:tour.id,route:route.id,stage:index+1,progress:tour.progress});
        }),".aj-go");
        drawer.append(h("div.aj-note",{},h("b",{},route.name),
          h("small",{},far(route.length-tour.progress)+" left · "+high(route.gain)+" stage ascent"),action),
          h("small",{},"Save your ride at any point to keep your place on this device."));
      }else drawer.append(h("b",{},"All stages complete"),btn("Ride a favourite again",()=>show("routes"),".aj-go"));
      drawer.append(h("details",{},h("summary",{},"Stage guide"),stages.map((r,i)=>h("div.aj-row",{},
        h("span",{},i<index?"✓ ":i===index?"→ ":"",String(i+1)+". "+r.name),h("small",{},far(r.length))))));
    }
  }
  for(const [key,label] of [["grand","Expedition"],["routes","Explore"],["career","Career"]]){
    const button=btn(label,()=>show(page===key?"":key));
    button.dataset.expedition=key;button.setAttribute("aria-controls",drawer.id);tabs.append(button);
  }
  show(page);
  return desk;
}
