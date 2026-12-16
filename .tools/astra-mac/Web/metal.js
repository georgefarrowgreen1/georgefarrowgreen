import {dayCycle,lighting as presets} from "../../../fitness/alpine-light.js";
import {at,travel,roadGap,roadSurface,left,IMPORTED,roads} from "../../../fitness/alpine-course.js";

// Local camera coordinates only. The native view never receives account data,
// rider IDs, sensor identifiers, GPS or a copy of the course.
export function metalPacket(st,riders,lighting,now,reduced){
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
  const road=[];
  const pose=r=>{
    const p=at(r),v=r.pose||{},lane=v.line??r.lane??1.41;
    const pos=project({x:p.x-p.fz*lane,y:p.y,z:p.z+p.fx*lane});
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
  const group=riders.map(r=>({r,d:roadGap(st,r)}))
    .filter(({d,r})=>d!=null&&d>=-1.4&&d<=110&&(r.opacity??1)>.35)
    .sort((a,b)=>a.d-b.d).slice(0,11).map(({r})=>pose(r));
  const light=(lighting==="cycle"?dayCycle():presets[lighting])||presets.day;
  return {road,actors:[pose(st),...group],wet:st.conditions?.wet||0,
    light:[...light.horizon,...light.beam],metres:(st.metres||0)%4096,
    snow:!!st.conditions?.snow||st.season==="winter",gravel:roadSurface(st)==="Gravel"};
}

export function installMetal(native,active){
  let enabled=false,inFlight=false,prev=-Infinity,session=0;
  window.astraMetalEnable=on=>{enabled=!!on;prev=-Infinity;session++;};
  window.astraMetalStop=()=>{
    if(enabled)native("metalStop").catch(()=>{});
    prev=-Infinity;
  };
  window.astraMetalFrame=(st,riders,lighting,now,reduced)=>{
    if(!enabled||!active()||inFlight||now-prev<15)return;
    const current=session;prev=now;
    // Never block the WebGL view, or allow callbacks to queue behind a
    // busy external display. A native failure only disables its own mirror.
    try{
      const packet=metalPacket(st,riders,lighting,now,reduced);
      inFlight=true;
      native("metalFrame",{packet}).then(ok=>{if(!ok&&current===session)enabled=false;},
        ()=>{if(current===session)enabled=false;}).finally(()=>{inFlight=false;});
    }catch{
      inFlight=false;
      enabled=false;
      native("metalStop").catch(()=>{});
    }
  };
}
