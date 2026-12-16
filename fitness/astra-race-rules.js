// Shared server / rider rules. Distances in metres, server times in ms.
// A venue has its own public virtual geometry, never a personal track.
export const venues = {
  qualifier: { name:"Kilometre qualifying", lap:250, laps:4, code:"a57a7000000000000000000000000001" },
  track:     { name:"Astra Oval", lap:250, laps:16, code:"a57a7000000000000000000000000002" },
  crit:      { name:"Harbour circuit", lap:1200, laps:6, code:"a57a7000000000000000000000000003" }
};
export const championship = [
  { kind:"qualifier", course:"lake" },
  { kind:"crit", course:"lake" },
  { kind:"hill", course:"summit6" },
  { kind:"race", course:"lake" }
];
export const enduranceCourses=["traverse","grandTour","divide","classics","crystal"];
export const formats={
  group:"Group ride",race:"Race",team:"Team time trial",relay:"Two-leg relay",
  tt:"Individual time trial",hill:"Hill climb",crit:"Criterium",track:"Track scratch race",
  endurance:"Endurance",series:"Four-day championship"
};
export const raceCalls={pull:"Taking a turn",peel:"Coming off",lead:"Lead-out",wheel:"On your wheel"};
export const plans={
  sprint:"Protect the sprinter. Lead out on the final straight.",
  climb:"Set a steady pace to the climb. Attack near the crest.",
  chase:"Share the chase. Rotate through the front.",
  break:"Send a rider up the road. Cover the next attack.",
  save:"Stay sheltered. Save energy for the last kilometre."
};
export const reviews={course:"Course deviation",assistance:"Outside assistance",equipment:"Equipment issue"};
export const venueOf=kind=>Object.hasOwn(venues,kind)?venues[kind]:null;
export function eventLength(kind,metres){
  const venue=venueOf(kind);
  return venue?venue.lap*venue.laps:kind==="relay"?Math.ceil(metres/2):metres;
}
export const formatName=kind=>kind==="qualifier"?"Qualifying":formats[kind];
export const eligibleCourse=(kind,course)=>kind==="hill"?course.startsWith("summit"):
  kind==="endurance"?enduranceCourses.includes(course):venueOf(kind)?course==="lake":true;

// Qualifying sets the start order. No implicit tie-breaker on rider IDs
// for points or podiums when the clock cannot distinguish two riders.
export function classify(rows){
  const sorted=rows.filter(r=>r.finish!=null&&!r.ruling&&r.sensor!==0)
    .sort((a,b)=>a.finish-b.finish||a.joined-b.joined);
  let place;
  return sorted.map((r,i)=>{
    if(!i||r.finish!==sorted[i-1].finish)place=i+1;
    return {...r,place,gap:r.finish-sorted[0].finish};
  });
}
const divisions=["Sport","Club","Elite"];
export function championshipTable(rows){
  const riders=new Map(),teamTotals=[0,0];
  for(let round=0;round<championship.length;round++){
    const results=classify(rows.filter(r=>r.round===round));
    const scored=[0,0],cut=Math.floor(results.length/4);
    // Start in Club. In a field of at least four, move one division
    // per stage. Do not split a dead heat across a promotion boundary.
    const tied=new Map();
    for(const r of results)tied.set(r.place,(tied.get(r.place)||0)+1);
    for(const r of results){
      if(!riders.has(r.id))riders.set(r.id,{id:r.id,name:r.name,mine:r.mine,team:r.team,points:0,wins:0,starts:0,division:divisions[1],change:0});
      const rider=riders.get(r.id);
      if(!round){rider.qualifying=r.finish;continue;}
      const points=[20,15,12,10,8,6,4,3,2][r.place-1]??1;
      rider.points+=points;
      rider.wins+=Number(r.place===1);
      rider.starts++;
      const old=divisions.indexOf(rider.division);
      const step=r.place+tied.get(r.place)-1<=cut?1:r.place>results.length-cut?-1:0;
      rider.division=divisions[old+step]??rider.division;
      rider.change=divisions.indexOf(rider.division)-old;
      if(++scored[r.team-1]<=2)teamTotals[r.team-1]+=points;
    }
  }
  const compare=(a,b)=>b.points-a.points||b.wins-a.wins||
    (a.qualifying??Infinity)-(b.qualifying??Infinity)||0;
  const ranking=[...riders.values()].sort(compare);
  ranking.forEach((r,i)=>{r.rank=i&&compare(r,ranking[i-1])===0?ranking[i-1].rank:i+1;});
  return {ranking,teamTotals};
}
