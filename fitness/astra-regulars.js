// A permanent, entirely fictional roster. An identity is independent of the
// spawn order, road density and current date. Only the compact ID is saved.
import {clamp,left,publicRoads,roadSurface} from "./alpine-course.js";

const given=["Amy","Omar","Sami","Tara","Arlo","Isla","Luca","Maya","Remi","Nora","Kian","Bryn","Alex","Eli","Tess","Milo",
  "Sol","Noor","June","Leo","Jade","Owen","Ana","Kit","Rae","Lena","Teo","Ines","Bo","Emil","Bea","Ari",
  "Kai","Priya","Otis","Jon","Freya","Dion","Malik","Rosa","Liv","Esme","Hugo","Pia","Jun","Ren","Cleo","Hans",
  "Niko","Idris","Sara","Evan","Uma","Safia","Mina","Elio","Vera","Drew","Theo","Anaïs","Luis","Mika","Leon","Jo"];
const family=["Reed","Khan","Aziz","Liu","Neri","Mills","Park","Chen","Dubois","Grey","Ito","Shaw","Voss","Mori","Beck","Reyes",
  "Quinn","Hall","West","Costa","Jones","Lane","Singh","Santos","Bell","Grant","Cruz","Wood","Nash","Klein","Paz","Tan"];
const frames=[6,0,6,4,0,2,1,1];
const traits=["Sociable","Competitive","Steady","Cautious"];

// Keep the original 31 × 8 encounter IDs. Assign the eight remaining
// slots to the island, so every road still has all eight rider abilities.
export const originalRoads=31;
export function rosterSlot(district,preference){
  return district===originalRoads?8*originalRoads+preference:district+originalRoads*((district-preference)&7);
}

export function regular(index){
  const regularId=index&2047,slot=regularId&255,shift=regularId>>8,preference=regularId%8,frame=frames[preference];
  const n=(regularId*157+17)&255;
  const label=given[n%32+(shift>>2)*32]+" "+family[(n*3+(n>>5)*5+shift*8)%32];
  // Every district has all four temperaments, with different personalities
  // among riders of the same ability in neighbouring districts.
  const island=slot>=8*originalRoads;
  const district=island?originalRoads:slot%originalRoads;
  const local=(island?preference:Math.floor(slot/originalRoads))+shift;
  const personality=traits[(local+2*district+(district>>2))%traits.length];
  let seed=Math.imul(regularId+1,2654435761);
  seed=Math.imul(seed^seed>>>16,2246822507);
  const pick=count=>{
    seed=Math.imul(seed,1664525)+1013904223>>>0;
    return Math.floor(seed/4294967296*count);
  };
  const kit=1+pick(9),angle=pick(6283)/1000;
  const style={build:frame===2?1:frame===1?2:pick(3),face:pick(3),glasses:pick(3),
    stature:pick(3),hair:pick(3),hairTint:pick(3),ageLook:pick(3)};
  const outfit=[kit,pick(6),pick(5),frame,pick(10),frame===1?1:0,pick(3),pick(3)];
  return {regularId,preference,home:publicRoads[district].id,label,angle,style,kit,outfit,personality};
}

// Eight recurring shifts per district, staggered so the roster never
// changes en masse. Weekend rides set off later. UTC is also the shared
// road clock, independent of the host's time zone and daylight savings.
export function rosterShift(slot,seconds){
  const stagger=(slot*997)%10800;
  const day=Math.floor((seconds-stagger)/86400);
  const weekend=(day+4)%7===0||(day+4)%7===6;
  const hour=(seconds-stagger-day*86400)/3600;
  const shift=(Math.floor((hour-(weekend?1:0))/3)+slot)&7;
  return (slot&255)+256*shift;
}

// Form builds over four weeks, with individual easy days. Equipment is
// selected once at departure and remains stable for the entire ride.
export function departure(slot,seconds){
  const r=regular(rosterShift(slot,seconds));
  const day=Math.floor(seconds/86400)+r.regularId*11;
  const easy=day%7===0;
  r.form=easy?-.105:.048*Math.sin(day*Math.PI/14);
  r.session=easy?"Recovery":r.form>.024?"Tempo":"Endurance";
  if(r.outfit[3]===1)r.outfit[5]=easy?0:1;
  else if(r.outfit[3]===0&&r.session==="Tempo")r.outfit[5]=1;
  return r;
}

// Use the same clock as the club timetable. A late arrival and a rider who
// has been following for an hour see the same person reach for a bottle.
// The pose rig takes care of hazard/turn signals and interrupts the reach
// if a rider has to brake, change line or put both hands back on the bars.
export function scheduledGesture(r,p,time){
  r.gesture=undefined;r.gesturePhase=0;r.gestureSide=0;
  const v=r.speed;
  if(v<3||v>11.5||r.brake||r.autoBraking||r.stand>.1||
     Math.abs(p.grade)>.045||Math.abs(p.bend)*v*v>.6)return;
  if(r.elbow>0&&r.elbow<1&&left(r)>4*v&&roadSurface(r)==="Asphalt"){
    r.gesture="peel";r.gesturePhase=r.elbow;r.gestureSide=1;
    return;
  }
  if(r.glance)return;
  const cycle=(time+31*r.angle)%192;
  const drink=cycle<5.8,shift=cycle%64-32;
  if(cycle<0||!drink&&!(shift>=0&&shift<2))return;
  if(left(r)<(drink?7:4)*v||roadSurface(r)!=="Asphalt")return;
  r.gesture=drink?"drink":"shift";
  r.gesturePhase=drink?cycle/5.8:shift/2;
}

// Short-lived observations stay out of the render packets and passport.
// A rider responds to a sustained acceleration, not a single speed reading.
const observations=new WeakMap();
export function reactionsOnRoad(r,me,p,gap,dt,time){
  scheduledGesture(r,p,time);
  let seen=observations.get(r);
  if(!seen||time-seen.time>5||time<seen.time||seen.dir!==me.dir||seen.heading!==r.dir){
    seen={dir:me.dir,heading:r.dir,speed:me.speed,check:-Infinity,chase:-Infinity};
    observations.set(r,seen);
  }
  seen.time=time;
  const same=r.dir===me.dir,closing=same?r.speed-me.speed:r.speed+me.speed;
  const competitive=r.personality==="Competitive",social=r.personality==="Sociable";
  const safe=r.speed>=3&&!r.brake&&!r.autoBraking&&!(r.stand>.1)&&Math.abs(p.bend)*r.speed**2<.8;
  if(safe&&gap!=null&&time-seen.check>16){
    const look=same&&closing>.5&&gap< -3&&gap>=-4-2.6*closing;
    const wave=!same&&gap>0&&gap<=2*closing&&r.speed<13&&(social||r.angle<2.4||r.familiar);
    if(look||wave){
      seen.check=time;seen.gesture=look?"look":"wave";
      seen.side=wave||(me.lane??1.41)>=2?-1:1;
    }
  }
  if(safe&&time-seen.check<1.6){
    r.gesture=seen.gesture;r.gestureSide=seen.side;r.gesturePhase=(time-seen.check)/1.6;
  }

  // W′ depletion and recovery are integrated in advance(). A tired rider
  // lets an attack go. A hard chase costs an easier spell before trying again.
  const fatigue=clamp(r.fatigue||0);
  const attack=me.speed-seen.speed;
  seen.speed+=(me.speed-seen.speed)*-Math.expm1(-dt/2.4);
  if(same&&gap!=null&&gap>=-14&&gap<5&&closing<-.3&&p.grade>-.02&&
     me.speed>3&&attack>(competitive?.55:r.familiar?.7:.95)&&fatigue<.5&&
     time-seen.chase>45&&r.personality!=="Cautious"&&!r.joined)seen.chase=time;
  const elapsed=time-seen.chase;
  const catchable=same&&gap!=null&&gap>=-35&&gap<5&&!r.autoBraking;
  const chase=catchable?clamp(Math.min(elapsed-.5,(12-elapsed)/3)):0;
  const recover=clamp(Math.min((elapsed-9)/3,(37-elapsed)/12));
  return 1-.15*fatigue+chase*(competitive?.64:.4)*(1-fatigue)-.12*recover;
}

const limit=128,empty=Object.freeze({count:0,last:0,together:0});
function validID(id){
  return Number.isInteger(id)&&id>=0&&id<2048||
    typeof id==="string"&&/^club:[0-4]-(?:[0-9]|[1-5]\d|6[0-3]):(?:[0-9]|[12]\d)$/.test(id);
}
// Only fictional riders can be remembered. Never store labels, friends,
// sensor readings or locations. Persist at the existing passport save point
// so pausing, leaving a group or discarding a ride cannot double count it.
export function encounterBook(snapshot){
  const prior=new Map(),seen=new Map();
  if(Array.isArray(snapshot))for(const row of snapshot.slice(0,limit)){
    if(!Array.isArray(row))continue;
    const [id,count,last,together]=row;
    if(validID(id)&&Number.isSafeInteger(count)&&count>0&&count<=65535&&
       Number.isSafeInteger(last)&&last>0&&last<=8640000000000000&&
       Number.isSafeInteger(together)&&together>=0&&together<=count)prior.set(id,{count,last,together});
  }
  const idOf=r=>r?.ambient?r.club?r.id:r.regularId:null;
  function meet(r){
    const id=idOf(r);
    if(!validID(id))return;
    const current=seen.get(id);
    if(current){
      if(r.joined)current.joined=true;
    }else{
      if(seen.size>=limit)seen.delete(seen.keys().next().value);
      seen.set(id,{last:Date.now(),joined:!!r.joined});
    }
  }
  return {meet,read:r=>prior.get(idOf(r))||empty,snapshot(){
    const all=new Map(prior);
    for(const [id,{last,joined}] of seen){
      const old=prior.get(id)||empty;
      all.set(id,{last,count:Math.min(65535,old.count+1),together:Math.min(65535,old.together+Number(joined))});
    }
    return Array.from(all,([id,{count,last,together}])=>[id,count,last,together])
      .sort((a,b)=>a[2]-b[2]).slice(-limit);
  }};
}
