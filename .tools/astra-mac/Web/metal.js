import {dayCycle,lighting as presets} from "../../../fitness/alpine-light.js";
import {at,travel,roadViewGap,roadSurface,left,IMPORTED,roads,publicRoads,markings,markingProfile,outfit} from "../../../fitness/alpine-course.js";

import {roadJunctions,terrain,cover} from "../../../fitness/alpine-land.js";
import {elbowCue} from "../../../fitness/alpine-scene.js";

const angleWithin=(n,limit)=>Number.isFinite(n)?Math.max(-limit,Math.min(n,limit)):0;
const unit=n=>Math.max(0,angleWithin(n,1));

// Two directions per accepted snapshot. The skyline follows the actual
// land mesh without rebuilding a terrain tile on a display callback. Hold
// a single local anchor throughout a sweep, even if the rider turns around.
function panorama(){
  let anchor,base,course,sweep;
  const survey=(packet,p)=>{
    const world=roads[IMPORTED]||publicRoads,heading=Math.atan2(p.fz,p.fx);
    if(course!==world){
      course=world;
      anchor=null;
      base=heading;
    }
    packet.turn=Math.atan2(Math.sin(heading-base),Math.cos(heading-base));
    if(!anchor||sweep.length===64&&Math.hypot(p.x-anchor.x,p.z-anchor.z)>=32){
      anchor=p;
      sweep=[];
    }
    if(sweep.length===64)return;
    for(let i=0;i<2;i++){
      const a=base+Math.PI*sweep.length/32,x=Math.cos(a),z=Math.sin(a);
      let peak=0;
      for(const d of [320,770,1550,3550]){
        const y=terrain(anchor.x+x*d,anchor.z+z*d);
        peak=Math.max(peak,(y-anchor.y)/d);
      }
      // Quantised apparent height, never a bearing, map point or elevation.
      sweep.push(Math.round(255*unit(peak*3.5)));
    }
    if(sweep.length===64)packet.ridge=sweep;
  };
  // Survey again from wherever the rider is now, on the same bearing, so the
  // sweep that follows replaces whatever the host is showing without turning it.
  survey.again=()=>{anchor=null;};
  return survey;
}

// Retain only the ranges where the shared road mesh owns the intersection.
// A replacement GPX / Earth course gets its own weakly held cache entry.
const aprons=new WeakMap();
function clearOfJunction(road,lo,hi){
  if(!aprons.has(road)){
    const network=road.id===IMPORTED?[road]:publicRoads;
    const {spans}=roadJunctions(network);
    for(const r of network){
      const limits=[];
      for(const [i,span] of spans.get(r.id)||[]){
        if(span.shared)limits.push([r.points[i-1].s-4,r.points[i].s+4]);
      }
      aprons.set(r,limits);
    }
  }
  return !aprons.get(road).some(([a,b])=>lo<=b&&hi>=a);
}

// One word per 4 m. Zero is bare. Bits 0–2 are profile+1, bit 3 reverses
// the pattern, the remaining bits hold only a dash offset in centimetres.
function laneWord(st,offset){
  const road=roads[st.edge],start=st.s+offset*st.dir,end=start+4*st.dir;
  const lo=Math.min(start,end),hi=Math.max(start,end);
  if(lo<0||hi>road.length||!clearOfJunction(road,lo,hi))return 0;
  const sample={edge:st.edge,s:lo,surface:st.surface||road.source?.surface};
  if(roadSurface(sample)!=="Asphalt")return 0;
  sample.s=hi;
  if(roadSurface(sample)!=="Asphalt")return 0;
  const style=markingProfile(road,{a:{s:lo},b:{s:hi}});
  const period=style===markings.local?4:style===markings.warning||style===markings.broken?9:0;
  const phase=period?Math.floor(start%period*100):0;
  return (phase<<4)|(st.dir<0?8:0)|(style+1);
}

// Local camera coordinates only. The native view never receives account data,
// rider IDs, sensor identifiers, GPS or a copy of the course.
export function metalPacket(st,riders,lighting,now,reduced,skyline){
  const origin=at(st),norm=Math.hypot(origin.fx,origin.fz)||1;
  const x=origin.fx/norm,z=origin.fz/norm;
  const vector=(dx,dz)=>[x*dz-z*dx,-x*dx-z*dz];
  const project=p=>{
    const [right,back]=vector(p.x-origin.x,p.z-origin.z);
    return [right,p.y-origin.y,back];
  };
  const bearing=p=>{
    const [right,back]=vector(p.fx,p.fz);
    return Math.atan2(-right,-back);
  };
  const road=[],paint=Array(66).fill(0),gaze=[],hands=[],flex=[];
  const pose=r=>{
    const p=at(r),v=r.pose||{},lane=v.line??r.lane??1.41;
    const pos=project({x:p.x-p.fz*lane,y:p.y,z:p.z+p.fx*lane});
    // Keep two local angles per visible actor alongside the 13-value
    // legacy rows. Match the turn and passing glance in cyclingRig.
    if(reduced)gaze.push(0,0);
    else {
      const yaw=angleWithin(v.gaze,.34)+.74*angleWithin(v.glance,1);
      gaze.push(angleWithin(yaw,.82),angleWithin(v.sight,.08));
    }
    // Only transmit the arm extension and how far to lower the wrist.
    // Gesture names, IDs and timestamps stay out of the native feed.
    const arm=reduced?0:angleWithin(v.signal,1);
    const down=angleWithin(v.hazard,1)+angleWithin(v.slow,1);
    hands.push(arm,arm?Math.max(0,Math.min(1,down)):0);
    const crank=(r.parts||r.style?.parts)?.crank;
    const flick=elbowCue(r.gesture?r:v,r.outfit?.[3],reduced);
    const suppression=Math.max(Math.abs(arm),unit(v.brace),unit(v.stand),Math.abs(angleWithin(v.greeting,1)));
    flex.push(Number.isFinite(crank)&&crank>=160&&crank<=175?crank:172,angleWithin(flick,1)*(1-suppression)||0);
    return [...pos,bearing(p),p.grade,v.angle||0,v.spin||0,v.stand||0,v.tuck||0,
      reduced?0:(v.lean||0)+(v.bank||0),r.outfit?.[0]??r.kit??0,r.outfit?.[1]??0,r.outfit?.[4]??r.kit??0];
  };
  const probe={...st};
  // A regular grid avoids the bend changing shape beneath the bicycle.
  // Don't paint the returning leg back over the approach to a GPX endpoint.
  const horizon=st.edge===IMPORTED&&!roads[IMPORTED].source.loop?Math.min(left(st),256):256;
  for(let i=-2;i<=64;i++){
    const d=i*4;
    const p=d<0?{...origin,x:origin.x+d*x,y:origin.y+d*origin.grade,z:origin.z+d*z}:at(probe);
    const angle=bearing(p),q=project(p);
    road.push(...q,angle);
    if(d+4<=horizon)paint[i+2]=laneWord(probe,Math.min(0,d));
    if(d<0)continue;
    if(d<horizon)travel(probe,Math.min(horizon-d,4));
    if(d>=horizon){
      for(let j=i+1;j<=64;j++){
        const overshoot=4*(j-i);
        road.push(q[0]-Math.sin(angle)*overshoot,q[1]+p.grade*overshoot,q[2]-Math.cos(angle)*overshoot,angle);
      }
      break;
    }
  }
  const group=riders.map(r=>({r,d:roadViewGap(st,r)}))
    .filter(({d,r})=>d!=null&&d>=-1.4&&d<=110&&(r.opacity??1)>.35)
    .sort((a,b)=>a.d-b.d).slice(0,11);
  const actors=[pose(st),...group.map(({r})=>pose(r))];
  const light=(lighting==="cycle"?dayCycle():presets[lighting])||presets.day;
  // Display adjustments are numeric and local. Never forward the profile,
  // power history or identifiers to the Metal renderer.
  // Keep a camera saved by an earlier build inside the host's bounds: one
  // value outside them would close the mirror for the rest of the ride.
  const within=(n,lo,hi)=>Number.isFinite(n)?Math.max(lo,Math.min(n,hi)):0;
  const view=[within(st.chase?.distance,-.4,2),within(st.chase?.height,-.21,.8),
    reduced||st.chase?.comfort?0:within((st.speed||0)/22,0,1)];
  // A separate, bounded local bike keeps the original 13-number poses
  // compatible with earlier clients. -1 uses the existing palette swatch.
  const kit=outfit(st.outfit),colour=st.style?.framePaint;
  const rgb=typeof colour==="string"&&/^#[0-9a-f]{6}$/i.test(colour)?parseInt(colour.slice(1),16):-1;
  const bike=[rgb,kit[3],kit[5]];
  const [sunX,sunZ]=vector(light.sun[0],light.sun[2]);
  const land=cover(origin.x,origin.z,origin.y);
  const air=[...light.sky,sunX,light.sun[1],sunZ,unit(st.conditions?.mist),...land.slice(0,3).map(unit)];
  const packet={road,paint,view,bike,actors,gaze,hands,flex,air,wet:unit(st.conditions?.damp??st.conditions?.wet),
    light:[...light.horizon,...light.beam],metres:Number.isFinite(st.metres)?(st.metres%4096+4096)%4096:0,
    snow:!!st.conditions?.snow||st.season==="winter",gravel:roadSurface(st)==="Gravel"};
  skyline?.(packet,origin);
  return packet;
}

export function installMetal(native,active){
  let enabled=false,inFlight=false,next=-Infinity,period=1000/60,session=0,skyline,sent=-Infinity;
  window.astraMetalEnable=rate=>{
    // Earlier hosts send a boolean. New ones report the mirror's refresh
    // rate (not necessarily the main screen's) and zero while occluded.
    const hz=rate===true?60:Number.isFinite(rate)&&rate>0?Math.min(120,Math.max(1,rate)):0;
    enabled=hz>0;
    // A new rate for the same mirror (its window moved to another display)
    // keeps the bearing the host's skyline was surveyed on, and sends the
    // sweep again. Only a mirror that was off starts from a fresh bearing:
    // the host cleared its skyline when it stopped.
    skyline=enabled?skyline||panorama():null;
    skyline?.again();
    period=1000/(hz||60);
    next=-Infinity;
    session++;
  };
  window.astraMetalStop=()=>{
    if(enabled)native("metalStop").catch(()=>{});
    skyline=enabled?panorama():null;
    next=-Infinity;
    session++;
  };
  // Check demand before the ride prepares a pose on a WebGL skip. Reading
  // this never reserves a frame or advances the mirror's clock.
  const ready=now=>enabled&&!inFlight&&Number.isFinite(now)&&now+0.8>=next&&active();
  window.astraMetalFrame=(st,riders,lighting,now,reduced)=>{
    if(!ready(now))return;
    const current=session;
    // Carry fractional time between displays (e.g. a 90 Hz main view
    // driving a 60 Hz TV). Drop missed deadlines instead of replaying them.
    next=(now-next>=period?now:next)+period;
    // The host forgets its skyline two seconds after the last frame (a
    // covered ride window stops drawing), and a sweep is sent only once.
    // After a gap that long, send this place's skyline again.
    if(now-sent>=1900)skyline?.again();
    sent=now;
    // Never block the WebGL view, or allow callbacks to queue behind a
    // busy external display. A native failure only disables its own mirror.
    try{
      const packet=metalPacket(st,riders,lighting,now,reduced,skyline);
      inFlight=true;
      native("metalFrame",{packet}).then(ok=>{if(!ok&&current===session)enabled=false;},
        ()=>{if(current===session)enabled=false;}).finally(()=>{inFlight=false;});
    }catch{
      inFlight=false;
      enabled=false;
      native("metalStop").catch(()=>{});
    }
  };
  window.astraMetalFrame.ready=ready;
}
