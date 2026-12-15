// Lago Alba. Metres, m/s, radians and fractional gradients.
// Eight linked districts, each with its own shore road and summit road.
export const PI=Math.PI, TAU=2*PI, span=TAU/8, radius=3410;
export const wrap=(x,m=8)=>((x%m)+m)%m;
export const clamp=(n,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n));
export const mix=(a,b,t)=>a+(b-a)*t;
export const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
export const shore=a=>radius+195*Math.sin(3*a)+85*Math.sin(7*a)+55*Math.cos(4*a);
export const districts=[
  // Shore, summit, setback, mountainside slope, hairpins
  ["Alba Marina","Orchard hills",560,.057,0],
  ["North quay","Passo del Cervo",2650,.133,6],
  ["Heron bay","Monte Lungo",5800,.068,0],
  ["Cypress point","Colle dei Pini",1350,.099,2],
  ["Glass beach","Alta Serra",3900,.158,8],
  ["Bell tower","Meadow ridge",770,.071,0],
  ["Silver cove","Forca Bianca",6700,.082,0],
  ["Old harbour","Falcon crest",2050,.126,4]
];
export const circuits={
  free:{name:"Free ride",kind:"Choose at junctions",mask:0,start:0},
  lake:{name:"Lake Alba",kind:"Flat",mask:0,start:0},
  orchard:{name:"Orchards & meadows",kind:"Rolling",mask:33,start:0},
  cervo:{name:"Passo del Cervo",kind:"Hairpins",mask:2,start:1},
  lungo:{name:"Monte Lungo",kind:"Long climb",mask:4,start:2},
  pines:{name:"Colle dei Pini",kind:"Woodland",mask:8,start:3},
  serra:{name:"Alta Serra",kind:"Steep hairpins",mask:16,start:4},
  bianca:{name:"Forca Bianca",kind:"Endurance",mask:64,start:6},
  falcon:{name:"Falcon crest",kind:"Switchbacks",mask:128,start:7},
  traverse:{name:"Eight summits",kind:"Mountain tour",mask:255,start:0}
};
export function rise(i,d) {
  const [,,height,slope]=districts[i];
  const ramp=Math.min(125,height*.19);
  return d<=0?0:d>=height?slope*(height-ramp):
    slope*(d<ramp?d*d/(2*ramp):d>height-ramp?height-ramp-(height-d)**2/(2*ramp):d-ramp*.5);
}
function highPath(i) {
  const [,,h,,bends]=districts[i], raw=[];
  const add=(u,d)=>{
    const a=(i+u)*span,r=shore(a)+d;
    raw.push([r*Math.sin(a),16+rise(i,d),r*Math.cos(a)]);
  };
  add(0,0);add(.035,9);add(.068,38);
  if (bends) {
    for(let k=0;k<=bends;k++) add(k%2?.437:.105,h*(.1+.75*k/bends));
    add(.33,h*.962);
  } else {
    for(let k=1;k<10;k++) {
      const t=k/10;
      add(.09+.35*t+(.022+.03*t)*Math.sin(t*4*PI),h*t);
    }
  }
  add(.46,h);add(.53,h);
  for(let k=1;k<=7;k++) {
    const t=k/8;
    add(.55+.36*t+.051*Math.sin(t*5*PI),h*(1-t));
  }
  add(.925,38);add(.965,9);add(1,0);
  const pts=[raw[0]], lerp=(a,b,t)=>a.map((v,k)=>mix(v,b[k],t));
  const dist=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
  function line(b) {
    const a=pts.at(-1), n=Math.max(1,Math.ceil(dist(a,b)/5));
    for(let j=1;j<=n;j++) pts.push(lerp(a,b,j/n));
  }
  for (let j=1;j<raw.length-1;j++) {
    const p=raw[j], a=raw[j-1], b=raw[j+1];
    const cut=Math.min(190,dist(p,a)*.42,dist(p,b)*.42);
    const x=lerp(p,a,cut/dist(a,p)), y=lerp(p,b,cut/dist(b,p));
    line(x);
    const count=Math.ceil(cut*.65);
    for(let n=1;n<=count;n++) {
      const t=n/count;
      pts.push(lerp(lerp(x,p,t),lerp(p,y,t),t));
    }
  }
  line(raw.at(-1));
  return pts;
}
function lakePath(i) {
  return Array.from({length:601},(_,k)=>{
    const t=k/600,a=(i+t)*span;
    const r=shore(a)-Math.sin(t*PI)**2*(24+30*Math.sin(5*PI*t)+10*Math.sin(13*PI*t));
    return [r*Math.sin(a),16,r*Math.cos(a)];
  });
}
function road(id) {
  const i=id%8, raw=id<8?lakePath(i):highPath(i);
  let length=0,gain=0,peak=0,climb=0,up=0,down=0;
  const points=raw.map(([x,y,z],k)=>{
    const last=raw[k-1]||raw[k], next=raw[k+1]||raw[k];
    const dy=y-last[1],dx=next[0]-last[0],dz=next[2]-last[2];
    const l=Math.hypot(dx,dz), grade=(next[1]-last[1])/l;
    length+=Math.hypot(x-last[0],dy,z-last[2]);
    gain+=Math.max(0,dy);
    if(y>peak){peak=y;climb=length;}
    up=Math.max(up,grade);down=Math.max(down,-grade);
    return {x,y,z,fx:dx/l,fz:dz/l,s:length,grade};
  });
  // Signed curvature in radians per metre. Propagate the cornering limit
  // backwards along each approach so braking starts before a tight switchback.
  for(let j=0;j<points.length;j++){
    const p=points[j],a=points[Math.max(0,j-1)],b=points[Math.min(points.length-1,j+1)];
    p.bend=(a.fx*b.fz-a.fz*b.fx)/(b.s-a.s);
    p.forward=p.reverse=Math.min(32,Math.sqrt(4.3/Math.abs(p.bend)));
  }
  for(const [key,step] of [["forward",-1],["reverse",1]]){
    for(let j=step>0?1:points.length-2;points[j];j+=step){
      const p=points[j],q=points[j-step];
      p[key]=Math.min(p[key],Math.sqrt(q[key]**2+4.4*Math.abs(q.s-p.s)));
    }
  }
  return {id,name:districts[i][Number(id>=8)],length,gain,peak,climb,up,down,points};
}
export const roads=Array.from({length:16},(_,i)=>road(i));
export function plan(name,dir=1) {
  const c=circuits[name], list=districts.map((_,j)=>{
    const i=wrap(c.start+dir*j);
    return roads[i+(c.mask>>i&1)*8];
  });
  const summit=list[0];
  return {list,length:list.reduce((s,r)=>s+r.length,0),gain:list.reduce((s,r)=>s+r.gain,0),
    steepest:Math.max(...list.map(r=>dir>0?r.up:r.down)),climb:dir>0?summit.climb:summit.length-summit.climb,turns:districts[c.start][4]};
}
export function spawn(name,dir=1) {
  const c=circuits[name];
  const edge=name==="free"?wrap(c.start-dir):plan(name,dir).list[0].id;
  const inset=name==="free"?125:roads[edge].length;
  return {name,edge,s:dir>0?roads[edge].length-inset:inset,dir,speed:0,ascent:0,pick:null};
}
export const left=state=>state.dir>0?roads[state.edge].length-state.s:state.s;
export function fork(state) {
  const i=wrap(state.edge+state.dir);
  const choice=state.pick??(circuits[state.name].mask>>i&1);
  return {i,choice,flat:roads[i],high:roads[i+8]};
}
// Signed metres along a shared road. Riders on separate switchbacks can
// look close across a valley, so only bridge a fork when their paths agree.
export function roadGap(st,other){
  if(st.dir!==other.dir)return null;
  if(st.edge===other.edge)return (other.s-st.s)*st.dir;
  const nextEdge=r=>{
    const {i,choice}=fork(r);
    return i+8*choice;
  };
  const travelled=r=>roads[r.edge].length-left(r);
  if(nextEdge(st)===other.edge)return left(st)+travelled(other);
  if(nextEdge(other)===st.edge)return -left(other)-travelled(st);
  return null;
}
export function travel(st,metres) {
  st.s+=st.dir*metres;
  while(left(st)<0) {
    const extra=-left(st), {i,choice}=fork(st);
    st.edge=i+8*choice;
    st.s=st.dir>0?extra:roads[st.edge].length-extra;
    st.pick=null;
  }
  return st;
}
export function at(st) {
  const pts=roads[st.edge].points;
  let a=0,b=pts.length-1;
  while(b-a>1){const k=(a+b)>>1;if(pts[k].s<=st.s)a=k;else b=k;}
  const p=pts[a],q=pts[b],t=clamp((st.s-p.s)/(q.s-p.s));
  const v=k=>mix(p[k],q[k],t);
  return {x:v("x"),y:v("y"),z:v("z"),fx:v("fx")*st.dir,fz:v("fz")*st.dir,grade:v("grade")*st.dir,
    bend:v("bend")*st.dir,limit:v(st.dir>0?"forward":"reverse")};
}
// Du Bois body surface area (cm, kg), scaled to approximate cycling drag area.
// This is an estimate, not the rider's time-trial CdA calibration.
export function riderPhysics(weight, heightCm, position="hoods", bike=9) {
  const kg=clamp(weight,25,250), height=clamp(heightCm,100,235);
  const area=.007184*height**.725*kg**.425;
  const drag=position==="drops"?.148:position==="tops"?.204:.174;
  return {kg,height,position,mass:kg+clamp(bike,4,35),cda:area*drag};
}
// Crank power takes precedence. Wheel-only input is converted to an equivalent
// flat-road effort, so coasting and grade still work. None of the estimates
// become sensor samples. SI units, with altitude in metres above sea level.
export function advance(st,dt,values,rider,manual=0) {
  if (!(dt>0 && dt<=5)) return 0;
  const {mass,cda}=rider;
  const vWheel=values.spd;
  const flat=vWheel!=null?vWheel*(mass*9.81*.0045+.5*1.16*cda*vWheel*vWheel)/.972:null;
  const watts=values.pwr??flat??(values.cad!=null?1.75*values.cad:manual);
  let distance=0,p=at(st);
  while(dt>1e-6){
    const h=Math.min(.1,dt),v=st.speed;
    const air=1.225*Math.exp(-(880+p.y)/8500);
    const drag=.5*air*cda*v*v;
    const normal=mass*9.81/Math.sqrt(1+p.grade*p.grade);
    const resistance=normal*(.0045+p.grade)+drag;
    const accel=(.972*watts/Math.max(v,.65)-resistance)/(mass+1.25);
    const speed=clamp(v+h*clamp(accel,-3,2.7),0,Math.max(p.limit,v-3*h));
    const ds=(v+speed)*.5*h;
    travel(st,ds);st.speed=speed;
    const next=at(st);
    st.ascent+=Math.max(0,next.y-p.y);
    distance+=ds;p=next;dt-=h;
  }
  return distance;
}

// Visual motion is evaluated at display refresh, independently of the
// recorder's half-second samples. No animation state enters the saved ride.
export function pedalStroke(pose,dt,speed,grade,rpm,pedalling=true) {
  const target=rpm??(pedalling && speed>.25?clamp(44+speed*4.7,51,102):0);
  const response=1-Math.exp(-dt*7);
  pose.rpm=mix(pose.rpm,target,response);
  if(target || pose.rpm>12)pose.angle+=TAU*pose.rpm*dt/60;
  else {
    // Finish the stroke with the cranks level for coasting.
    const stop=Math.ceil((pose.angle-.001)/PI)*PI;
    pose.angle=mix(pose.angle,stop,response);
  }
  pose.angle=wrap(pose.angle,TAU);
  pose.spin=wrap(pose.spin+speed*dt/.342,TAU);
  const effort=smooth((grade-.046)/.052)*smooth((pose.rpm-15)/32);
  pose.stand=mix(pose.stand,effort,1-Math.exp(-dt*2.3));
  pose.tuck=mix(pose.tuck,smooth((speed-9)/6)*smooth(-grade/.046),1-Math.exp(-dt*2));
  return pose;
}

// Metres ahead of the group's anchor and lateral position in the lane.
// A shared route distance keeps riders ordered over a crest. Staggering
// leaves a channel at 1.41 m for the user's bike to pass through.
const formation=[
  [.31,.09],[.83,2.72],[1.97,-1.18],[2.76,.53],[3.32,2.24],
  [4.26,-.44],[4.92,3.14],[5.57,.49],[6.35,2.08],[7.21,-.31],
  [8.49,2.99],[9.42,.58],[10.38,2.21],[12.25,.3],[14.41,2.16]
];
export function paceGroup(anchor,seconds){
  return formation.map(([gap,lane],i)=>{
    const wave=Math.sin(seconds*.39+i*2.4);
    return {...travel({...anchor},gap+.16*wave),lane:lane+.09*wave,kit:1+i%9,angle:i*2.399};
  });
}
