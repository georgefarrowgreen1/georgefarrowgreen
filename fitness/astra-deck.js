import {h,icon} from "./ui.js";
import {circuits,plan,roads} from "./alpine-course.js";
import {summits,tours,challenge,unlocks} from "./astra-expeditions.js";

export const titleOf=key=>summits.find(s=>s.key===key)?.name||circuits[key]?.name;
export const distanceOf=key=>summits.find(s=>s.key===key)?.length||plan(key).length;
export const courseList=()=>[
  ...summits.map(s=>[s.key,s.name]),
  ...Object.entries(circuits).filter(([key])=>key!=="free"&&key!=="imported").map(([key,c])=>[key,c.name])
];
export function duration(t){
  const s=Math.round(t);
  return (s>=3600?Math.floor(s/3600)+"h ":"")+Math.floor(s%3600/60)+"m "+s%60+"s";
}
export function deck({book,offline,launch,btn,far,current,events,board}){
  const week=challenge(),won=book.weeks[week.week],awards=unlocks(book);
  const links=h("div.ax-links"),body=h("div.ax-body");
  const deck=h("section.ax-deck",{},links,body);
  const score=key=>book.records[key];
  const jump=(key,detail)=>btn([h("strong",{},titleOf(key)),h("small",{},detail||far(distanceOf(key))),
    h("b",{},score(key)?duration(score(key).seconds):"Ride →")],()=>launch(key),".ax-row");
  const races=()=>h("div",{},h("div.ax-poster",{},h("small",{},"THIS WEEK"),h("strong",{},titleOf(week.key)),
    h("span",{},far(distanceOf(week.key))+" · "+(won?"Medal earned":"Community challenge")),
    btn("Select ride",()=>launch(week.key)),!offline&&btn("Leaderboard",()=>board(week.key))),
    h("h4",{},"Stage tours"),tours.map(([name,keys])=>{
      const n=keys.filter(key=>!!score(key)).length;
      return h("details.ax-tour",{},h("summary",{},name,h("span",{},n+" / "+keys.length)),keys.map(k=>jump(k)));
    }));
  const peaks=()=>h("div",{},h("h4",{},"Signature climbs"),summits.map(s=>h("div.ax-mountain",{},
    jump(s.key,far(s.length)+" · "+(s.grade*100).toFixed(1)+"% · "+s.peak.toLocaleString("en-GB")+" m"),
    !offline&&btn("Times",()=>board(s.key)))));
  const passport=()=>h("div",{},
    h("div.ax-stats",{},[[far(book.distance),"Distance"],[book.peaks.length,"Summits"],
      [book.roads.length+" / "+Math.min(24,roads.length),"Roads"],[Object.keys(book.weeks).length,"Weekly medals"]]
      .map(([value,caption])=>h("div",{},h("b",{},value),h("small",{},caption)))),
    h("h4",{},"Trophy room"),
    h("small",{},"Saved rides on this device · "+book.rides),
    [["First summit","Summit jersey",awards.jersey],["50 km","Gold aero wheels",awards.wheels],["Three summits","Aurora bike",awards.bike]]
      .map(([need,reward,earned])=>h("div.ax-award",{"data-earned":earned?"yes":"no"},
        icon("mountain",18),h("b",{},reward),h("small",{},earned?"Unlocked":need))),
    book.peaks.length>0&&h("p",{},book.peaks.map(key=>titleOf(key)||key).join(" · ")),
    h("h4",{},"Course medals · "+Object.keys(book.records).length+" / "+courseList().length),
    courseList().sort(([a],[b])=>Number(!!score(b))-Number(!!score(a))).map(([k])=>h("div.ax-mountain",{},jump(k),!offline&&btn("Times",()=>board(k)))));
  const tabs=[["Climbs",peaks],["Tours",races],["Passport",passport],["Events",events]];
  if(offline)tabs.pop();
  let selected=-1;
  tabs.forEach(([label,render],i)=>{
    const button=btn(label,()=>{
      selected=selected===i?-1:i;
      Array.from(links.children).forEach((b,j)=>b.setAttribute("aria-expanded",String(j===selected)));
      body.replaceChildren();
      if(selected>=0&&current())body.append(render());
    });
    button.setAttribute("aria-expanded","false");links.append(button);
  });
  return deck;
}
