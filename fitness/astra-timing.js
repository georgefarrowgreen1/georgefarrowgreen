// Planning only. Never run advance() on a live rider or feed estimates back
// into the trainer, recorder or draft. Sample the same roads, turn limits,
// tyre contacts and air density as the 60 Hz simulation, in distance steps.
import {clamp,IMPORTED,roads,roadSurface,tyreContact,windFlow} from "./alpine-course.js";

const stride=8;
function profile(road,dir,rider,watts,wind){
  const {points,id}=road,end=points.length-1,n=Math.ceil(end/stride);
  const times=new Float64Array(n+1),blocked=[];
  const flow=windFlow(wind),headwind=typeof wind==="number"?wind:0;
  const wet=clamp(Math.max(wind.wet||0,wind.damp||0));
  const ice=clamp(wind.ice||0),snow=wind.snow?clamp(wind.wet||0):0;
  const temp=288.15/(273.15+clamp(wind.temp??15,-40,52));
  const contacts=new Map(),gravity=9.81*rider.mass;
  const radius=.342+((rider.parts?.width??28)-28)*.001;
  const mass=rider.mass+((rider.frontInertia??.068)+(rider.rearInertia??.078))/(radius*radius);
  const power=.972*watts;
  // Edges follow one another without a stop. Start at rolling speed.
  let speed=Math.min(32,Math.cbrt(power/(.56*rider.cda))*.94);
  for(let step=0;step<n;step++){
    const i=dir>0?step:n-step;
    const lo=Math.min(i,i+dir)*stride,hi=Math.min(end,lo+stride);
    const a=points[lo],b=points[hi],mid=points[(lo+hi)>>1],ds=b.s-a.s;
    const surface=roadSurface({edge:id,s:mid.s});
    let contact=contacts.get(surface);
    if(!contact){
      contact=tyreContact(rider,surface,wet,ice,snow);
      contacts.set(surface,contact);
    }
    const rise=dir*(b.y-a.y)/ds;
    const resistance=gravity*(rise+contact.rolling*Math.sqrt(Math.max(0,1-rise*rise)));
    const aero=.5*1.225*Math.exp(-(880+mid.y)/8500)*temp*rider.cda;
    const head=headwind-dir*flow.speed*(flow.dx*mid.fx+flow.dz*mid.fz);
    const side=flow.speed*(flow.dx*mid.fz-flow.dz*mid.fx);
    const limit=dir>0?Math.min(mid.forward,b.forward):Math.min(mid.reverse,a.reverse);
    // Solve the change in kinetic energy over ds. With drag and inertial
    // coefficients frozen this is a quadratic in exit speed. Refine once.
    // A time step proportional to 1/speed would be unstable on steep ramps.
    let v=speed;
    for(let j=0;j<2;j++){
      const inertia=mass*Math.max(.65,v+speed)/(2*ds),drag=aero*Math.sqrt((v+head)**2+side*side);
      const k=inertia+drag,c=resistance+drag*head-inertia*speed;
      v=(Math.sqrt(c*c+4*k*power)-c)/(2*k);
      if(v<.65)v=Math.max(0,(power/.65-c)/k);
    }
    v=Math.max(Math.sqrt(Math.max(0,speed*speed-6*ds)),Math.min(v,limit*Math.sqrt(contact.grip)));
    if(!v)blocked.push([a.s,b.s]);
    times[i+dir]=times[i]+2*ds/Math.max(.01,v+speed);
    speed=v;
  }
  // Time at absolute chainage, so overlapping queries and U-turns don't
  // require any further integration. The last interval can be shorter.
  function elapsed(s){
    if(s===0)return times[0];
    if(s===road.length)return times[n];
    let lo=0,hi=n;
    while(hi-lo>1){
      const m=(lo+hi)>>1;
      if(points[m*stride].s<=s)lo=m;else hi=m;
    }
    const a=points[lo*stride].s,b=points[Math.min(end,hi*stride)].s;
    return times[lo]+(times[hi]-times[lo])*((s-a)/(b-a));
  }
  return (from,to)=>{
    for(const [a,b] of blocked)if(Math.max(from,to)>a&&Math.min(from,to)<b)return Infinity;
    return Math.abs(elapsed(to)-elapsed(from));
  };
}

// One bounded cache per rider. Wind may be an Astra weather report or
// a signed headwind (m/s). Invalid, private and impassable legs have no ETA.
export function createTiming(rider){
  const cache=new Map();
  return (edge,dir,watts,{from,to,wind=0}={})=>{
    if(!Number.isInteger(edge)||edge===IMPORTED||!roads[edge]||(dir!==1&&dir!==-1)||
      !Number.isFinite(watts)||watts<=0||!(rider?.mass>0&&rider.cda>0))return Infinity;
    const road=roads[edge],end=road.length;
    from??=dir>0?0:end;
    to??=dir>0?end:0;
    if(!Number.isFinite(from)||!Number.isFinite(to))return Infinity;
    from=clamp(from,0,end);
    to=clamp(to,0,end);
    if(from===to)return 0;
    if((to-from)*dir<0)return Infinity;
    watts=Math.min(watts,2000);
    wind??=0;
    const weather=typeof wind==="number"?wind:
      [wind.wind,wind.dir,wind.temp,wind.wet,wind.damp,wind.ice,wind.snow].join("/");
    const key=edge+"/"+dir+"/"+watts+"/"+weather;
    if(!cache.has(key)){
      if(cache.size>=128)cache.delete(cache.keys().next().value);
      cache.set(key,profile(road,dir,rider,watts,wind));
    }
    const seconds=cache.get(key)(from,to);
    return Number.isFinite(seconds)?seconds:Infinity;
  };
}
