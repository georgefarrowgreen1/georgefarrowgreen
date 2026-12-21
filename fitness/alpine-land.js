// The map and the WebGL landscape sample the same continuous, seeded world.
import {publicRoads,branch,roadId,roadPick,VOLCANO,volcano,volcanoBridge,IMPORTED,boardwalk,portal,village,at,fork,roads,circuits,span,shore,wrap,rise,districts,clamp,smooth,mix,TAU,PI} from "./alpine-course.js";
const {floor,abs,hypot,sin,max,min}=Math;
// Stable public positions. The free-ride selector, atlas and 3D terraces
// use the exact same metre on the same edge, in either riding direction.
export const cafes=[
  {name:"Harbour Café",edge:7,s:2522,side:-1},
  {name:"Cypress Café",edge:3,s:1350,side:1},
  {name:"Marsh Café",edge:29,s:334,side:-1},
  {name:"Vela Café",edge:25,s:1935,side:1},
  {name:"Summit Café",edge:30,s:16200,side:-1},
  {name:"Garda Café",edge:31,s:840,side:1}
];
const stops=new Map(cafes.map(c=>[c.edge,c]));
export function cafeAt(edge,s,padding=16){
  const c=stops.get(edge);
  return c&&abs(c.s-s)<padding?c:null;
}
function hash(i,j) {
  let k=Math.imul(i,733279)^Math.imul(j,836761);
  k=Math.imul(k^(k>>>16),0x45d9f3b);
  return ((k^(k>>>16))>>>0)/4294967296;
}
export function noise(x,z,period=0) {
  const a=floor(x),b=floor(z),u=smooth(x-a),v=smooth(z-b),mask=period?period-1:-1;
  return mix(mix(hash(a&mask,b&mask),hash((a+1)&mask,b&mask),u),
    mix(hash(a&mask,(b+1)&mask),hash((a+1)&mask,(b+1)&mask),u),v);
}
// A sparse elevation grid around an imported road. Weight the neighbouring
// samples once per course, then interpolate in constant time for every tile.
const grids=new WeakMap();
// Slice each surveyed shoreline once at its vertices. The map, terrain cut
// and reflective surface then use exactly the same piecewise linear spans,
// including multiple reaches at the same latitude on a winding lake.
function shorelines(earth,low,sea=false){
  const rows=new Map(),quads=[];
  const polygons=earth?.lakes?.length?earth.lakes:earth?.water?[earth.water]:[];
  const y=sea?0:earth?.terrain==="coast"||earth?.id==="mallorca"?min(0,low-.6):low-2;
  for(const points of polygons){
    const edges=[],cuts=[...new Set(points.map(p=>p[1]))].sort((a,b)=>a-b);
    let [x,z]=points.at(-1)||[];
    for(const [u,v] of points){
      if(z!==v)edges.push({start:min(z,v),end:max(z,v),x,z,slope:(u-x)/(v-z)});
      x=u;z=v;
    }
    for(let i=1;i<cuts.length;i++){
      const a=cuts[i-1],b=cuts[i];
      const cross=edges.filter(e=>e.start<=a&&e.end>=b)
        .map(e=>[e.x+(a-e.z)*e.slope,e.x+(b-e.z)*e.slope])
        .sort((u,v)=>u[0]+u[1]-v[0]-v[1]);
      for(let j=1;j<cross.length;j+=2){
        const [l,L]=cross[j-1],[r,R]=cross[j];
        quads.push([[l,y,a],[r,y,a],[R,y,b],[L,y,b]]);
        const span={a,b,l,r,dl:(L-l)/(b-a),dr:(R-r)/(b-a)};
        for(let k=floor(a/64);k<=floor(b/64);k++){
          if(!rows.has(k))rows.set(k,[]);
          rows.get(k).push(span);
        }
      }
    }
  }
  return {y,quads,rows};
}
export function earthWater(){
  const road=roads[IMPORTED];
  return road?.source?.continent||road?.source?.earth?grid(road).water:null;
}
export function inWater(x,z,water=earthWater()){
  const row=water?.rows.get(floor(z/64));
  if(row)for(const s of row)if(z>=s.a&&z<s.b&&x>=s.l+(z-s.a)*s.dl&&x<s.r+(z-s.a)*s.dr)return true;
  return false;
}
export function earthTown(road,p){
  const towns=(road.source?.continent||road.source?.earth)?.towns;
  if(towns)for(const t of towns)if((p.x-t.x)**2+(p.z-t.z)**2<340**2)return true;
  return false;
}
// Two chainages share this junction. Keep both carriageways clear of
// barriers and roadside planting, even on a gradual divergence.
export function earthCrossing(road,p){
  const indices=road.source?.earth?.fork?.indices;
  if(!indices)return false;
  const f=road.points[indices[0]];
  return (p.x-f.x)**2+(p.z-f.z)**2<35**2;
}
// The same asphalt ribbon may be shared by three roads for nearly 100 m.
// Build one mesh per physical junction, never one overlay per choice. Each
// successive cross-section has two shoulders, and overlapping shoulders
// share a vertex until there's room for two full-width roads.
export const roadLift=edge=>edge>=8?.085:.036;
export function roadJunctions(network){
  const groups=new Map(),spans=new Map(),faces=[],skirts=[],corners=[],kerbs=[];
  function arm(key,r,i,dir){
    if(!groups.has(key))groups.set(key,[]);
    const p=r.points[i],q=r.points[i+dir*min(12,dir===1?r.points.length-i-1:i)];
    groups.get(key).push({r,i,dir,p,bearing:Math.atan2(q.z-p.z,q.x-p.x),rows:[],join:0});
  }
  for(const r of network){
    if(r.id!==IMPORTED){
      arm(r.id%8,r,0,1);
      arm((r.id+1)%8,r,r.points.length-1,-1);
    }else if(r.source?.earth?.fork){
      for(const i of r.source.earth.fork.indices)for(const dir of [1,-1])arm("earth",r,i,dir);
    }
  }
  const mark=(r,i,entry)=>{
    if(!spans.has(r.id))spans.set(r.id,new Map());
    spans.get(r.id).set(i,entry);
  };
  function vertex(x,y,z,d=0,u=0,normal=[0,1,0]){
    return {pos:[x,y,z],normal,d,u,seam:4.5};
  }
  function row(arm,p,d){
    const {dir,r}=arm;
    const h=p.y+roadLift(r.id),normal=[-p.fx*p.grade,1,-p.fz*p.grade];
    const edge=u=>vertex(p.x-p.fz*dir*u,h,p.z+p.fx*dir*u,d-9,u,normal);
    return {l:edge(-4.5),c:edge(0),r:edge(4.5),d};
  }
  function sample(arm,d){
    const {p,r,dir}=arm;
    let i=arm.i;
    while(r.points[i+dir]&&dir*(r.points[i+dir].s-p.s)<d)i+=dir;
    const a=r.points[i],b=r.points[i+dir];
    if(!b)return row(arm,a,d);
    const t=(d-dir*(a.s-p.s))/(dir*(b.s-a.s));
    const f=k=>mix(a[k],b[k],t);
    const fx=f("fx"),fz=f("fz"),n=hypot(fx,fz)||1;
    return row(arm,{x:f("x"),y:f("y"),z:f("z"),fx:fx/n,fz:fz/n,grade:f("grade")},d);
  }
  function connect(a,b){
    // Join to the exact original road vertices at the outer edge. No cap,
    // extrusion or vertical face is allowed across a shared edge.
    for(const [l,r] of [["l","c"],["c","r"]]){
      faces.push([a[l],b[l],b[r]],[a[l],b[r],a[r]]);
    }
    if(a.l.u||b.l.u)skirts.push([a.l,b.l]);
    if(a.r.u||b.r.u)skirts.push([b.r,a.r]);
  }
  function finish(arm){
    const {r,dir,p,rows}=arm,pts=r.points,last=pts.length-1;
    let i=arm.i;
    while(pts[i+dir]&&dir*(pts[i].s-p.s)<max(13,arm.join+6,(arm.round||0)+1)){
      mark(r,max(i,i+dir),{shared:true});
      i+=dir;
    }
    const d=dir*(pts[i].s-p.s);
    while(rows.length>1&&rows.at(-1).d>d-1.5)rows.pop();
    rows.push(row(arm,pts[i],d));
    // Inside a rounded corner the paint follows the curve, not the lane.
    // The edge line keeps its distance from the kerb as the kerb curves away.
    for(const q of rows)for(const key of ["l","r"]){
      const trim=arm["trim"+key];
      if(trim&&q[key].u)q[key].u=Math.sign(q[key].u)*max(.01,4.5-trim(q.d));
    }
    for(let j=1;j<rows.length;j++)connect(rows[j-1],rows[j]);
    // Keep the sign fixed within each individual triangle, including
    // across an Earth course's arbitrary start/finish chainage.
    for(let a=0;a<250;){
      if(!pts[i+dir]){
        if(!r.source?.loop)break;
        i=dir>0?0:last;
      }
      const j=i+dir,b=a+abs(pts[j].s-pts[i].s);
      mark(r,max(i,j),{start:dir===1?-a:min(250,b),end:dir===1?-min(250,b):a});
      i=j;a=b;
    }
  }
  for(const arms of groups.values()){
    arms.sort((a,b)=>a.bearing-b.bearing);
    const n=arms.length,p=arms[0].p,centre=vertex(p.x,p.y+.065,p.z);
    for(let d=9;d<=133;d+=4){
      const ring=arms.map(a=>sample(a,d));
      let joined=false;
      for(let i=0;i<n;i++){
        const j=(i+1)%n,a=ring[i],b=ring[j],u=a.c.pos,v=b.c.pos;
        if(hypot(u[0]-v[0],u[2]-v[2])>=9.5)continue;
        a.r=b.l=vertex((u[0]+v[0])*.5,(u[1]+v[1])*.5,(u[2]+v[2])*.5,d-9);
        a.r.seam=0;
        arms[i].join=arms[j].join=d;
        arms[i].apex={d,pos:a.r.pos};
        joined=true;
      }
      for(let i=0;i<n;i++){
        const q=ring[i],a=q.l.pos,b=q.r.pos,c=q.c.pos;
        // A nearly coincident pair can share a centreline for a few
        // metres. Keep a finite strip and blend out its crossfall.
        const x=b[0]-a[0],z=b[2]-a[2],width=hypot(x,z)||1;
        const t=clamp(((c[0]-a[0])*x+(c[2]-a[2])*z)/(width*width),.17,.83);
        c[0]=a[0]+x*t;c[2]=a[2]+z*t;
        c[1]=mix(mix(a[1],b[1],t),c[1],smooth(width*min(t,1-t)/3));
        q.c.seam=min(q.l.u?4.5:width*t,q.r.u?4.5:width*(1-t));
        arms[i].rows.push(q);
      }
      if(!joined)break;
    }
    for(let i=0;i<n;i++){
      const q=arms[i].rows[0],next=arms[(i+1)%n].rows[0];
      faces.push([centre,q.l,q.c],[centre,q.c,q.r]);
      if(q.r!==next.l){
        faces.push([centre,q.r,next.l]);
        skirts.push([q.r,next.l]);
      }
    }
    for(let i=0;n>2&&i<n;i++)fillet(arms[i],arms[(i+1)%n]);
    for(const arm of arms)finish(arm);
  }
  // Kerb lines sweep round each corner on a radius, as a road crew would
  // lay them, in place of two straight edges meeting at a point.
  function fillet(a,b){
    const from=a.apex?.d||9,inset=4.3/4.5;
    const side=(arm,key,d)=>{
      const q=sample(arm,d);
      return q.c.pos.map((v,k)=>mix(v,q[key].pos[k],inset)-(k===1?.008:0));
    };
    const first=a.apex?[a.apex.pos[0],a.apex.pos[1]-.008,a.apex.pos[2]]:null;
    const left=[first||side(a,"r",from)],right=[first||side(b,"l",from)];
    // Sample both kerbs every 2.5 m until they are 12 m apart, so the
    // corner is swept on a radius that suits a bike or a car turning in.
    const step=2.5;
    for(let k=1;k<=8;k++){
      left.push(side(a,"r",from+step*k));right.push(side(b,"l",from+step*k));
      if(k>2&&hypot(left[k][0]-right[k][0],left[k][2]-right[k][2])>=12)break;
    }
    const K=left.length-1,p=left[K],q=right[K];
    const u=[p[0]-left[K-1][0],p[2]-left[K-1][2]],v=[q[0]-right[K-1][0],q[2]-right[K-1][2]];
    const cross=u[0]*v[1]-u[1]*v[0],dot=(u[0]*v[0]+u[1]*v[1])/(hypot(...u)*hypot(...v));
    if(dot<-.97||hypot(p[0]-q[0],p[2]-q[2])<2.5)return;
    // The control point is where the two kerbs would have met.
    let corner=[(left[0][0]+right[0][0])*.5,0,(left[0][2]+right[0][2])*.5];
    if(abs(cross)>.02){
      const t=((q[0]-p[0])*v[1]-(q[2]-p[2])*v[0])/cross;
      const x=[p[0]+u[0]*t,0,p[2]+u[1]*t];
      if(hypot(x[0]-corner[0],x[2]-corner[2])<30)corner=x;
    }
    corner[1]=(left[0][1]+right[0][1])*.5;
    const bezier=t=>[(1-t)*(1-t)*p[0]+2*t*(1-t)*corner[0]+t*t*q[0],
      (1-t)*(1-t)*p[1]+2*t*(1-t)*corner[1]+t*t*q[1],(1-t)*(1-t)*p[2]+2*t*(1-t)*corner[2]+t*t*q[2]];
    // Space the stones by both distance and turn, so a tight island nose
    // gets as many as a long sweeping corner.
    const fine=Array.from({length:257},(_,k)=>bezier(k/256)),walk=[0],turn=[0];
    for(let k=1;k<fine.length;k++){
      const a=fine[k-1],b=fine[k];
      walk.push(walk[k-1]+hypot(b[0]-a[0],b[2]-a[2]));
      const c=fine[min(256,k+1)],h=Math.atan2(b[2]-a[2],b[0]-a[0]),g=Math.atan2(c[2]-b[2],c[0]-b[0]);
      turn.push(turn[k-1]+(k<256?abs(Math.atan2(Math.sin(g-h),Math.cos(g-h))):0));
    }
    const measure=walk.map((w,k)=>w/(walk[256]||1)+turn[k]/(turn[256]||1));
    const curve=m=>{
      const goal=m*measure[256];
      let k=1;
      while(k<256&&measure[k]<goal)k++;
      const t=(k-1+clamp((goal-measure[k-1])/((measure[k]-measure[k-1])||1)))/256;
      const pos=bezier(t);
      const vtx=vertex(...pos,12,4.5);
      vtx.seam=4.5;
      return vtx;
    };
    const kerb=pos=>{const vtx=vertex(...pos,12,0);vtx.seam=4.5;return vtx;};
    const face=(x,y,z)=>{
      const i=x.pos,j=y.pos,k=z.pos;
      const up=(j[2]-i[2])*(k[0]-i[0])-(j[0]-i[0])*(k[2]-i[2]);
      if(abs(up)>1e-4)corners.push(up>0?[x,y,z]:[x,z,y]);
    };
    // At least 32 kerb stones, so even a sharp island nose looks round.
    const M=max(2*K,32),arc=Array.from({length:M+1},(_,k)=>curve(k/M));
    const L=left.map(kerb),R=right.map(kerb);
    const gap=(v,w)=>hypot(v.pos[0]-w.pos[0],v.pos[2]-w.pos[2]);
    const widths=side=>{
      // Distance to the nearest point of the new kerb, not to one sample.
      const reach=v=>{
        let best=Infinity;
        for(let j=1;j<arc.length;j++){
          const e=arc[j-1].pos,f=arc[j].pos,x=e[0],z=e[2],dx=f[0]-x,dz=f[2]-z;
          const t=clamp(((v.pos[0]-x)*dx+(v.pos[2]-z)*dz)/(dx*dx+dz*dz||1));
          best=min(best,hypot(v.pos[0]-x-t*dx,v.pos[2]-z-t*dz));
        }
        return best;
      };
      const w=side.map(reach);
      // Paint stays 0.96 m inside the new kerb, also at a broad nose.
      side.forEach((v,k)=>{v.u=max(-3,4.5-w[k]);});
      return d=>{
        const x=clamp((d-from)/step,0,K),k=min(K-1,floor(x));
        return mix(w[k],w[k+1],x-k);
      };
    };
    // Pave the corner in two bands. A narrow strip follows the new kerb, so
    // the edge line keeps its distance from it all the way round; the rest
    // reaches back to both arms' original kerbs from the new kerb to the nose.
    let chain=[...L.slice().reverse(),...(first?R.slice(1):R)];
    // Two kerbs that already cross before the first sample meet at a point.
    if(!first)search:for(let i=0;i<K;i++)for(let j=0;j<K;j++){
      const [a,b,c,d]=[L[i],L[i+1],R[j],R[j+1]].map(v=>v.pos);
      const ex=b[0]-a[0],ez=b[2]-a[2],fx=d[0]-c[0],fz=d[2]-c[2],den=ex*fz-ez*fx;
      if(abs(den)<1e-9)continue;
      const t=((c[0]-a[0])*fz-(c[2]-a[2])*fx)/den,u=((c[0]-a[0])*ez-(c[2]-a[2])*ex)/den;
      if(t<0||t>1||u<0||u>1)continue;
      const meet=kerb(a.map((v,k)=>mix(v,b[k],t)));
      meet.u=0;
      chain=[...L.slice(i+1).reverse(),meet,...R.slice(j+1)];
      break search;
    }
    const toChain=v=>{
      let best=Infinity;
      for(let j=1;j<chain.length;j++){
        const e=chain[j-1].pos,f=chain[j].pos,x=e[0],z=e[2],dx=f[0]-x,dz=f[2]-z;
        const t=clamp(((v[0]-x)*dx+(v[2]-z)*dz)/(dx*dx+dz*dz||1));
        best=min(best,hypot(v[0]-x-t*dx,v[2]-z-t*dz));
      }
      return best;
    };
    // A nearly straight-through pair keeps its kerbs: a curve that would
    // cross them adds nothing but overlapping tarmac.
    const crosses=(a,b,c,d)=>{
      const ex=b[0]-a[0],ez=b[2]-a[2],fx=d[0]-c[0],fz=d[2]-c[2],den=ex*fz-ez*fx;
      if(abs(den)<1e-9)return false;
      const t=((c[0]-a[0])*fz-(c[2]-a[2])*fx)/den,u=((c[0]-a[0])*ez-(c[2]-a[2])*ex)/den;
      return t>1e-3&&t<1-1e-3&&u>1e-3&&u<1-1e-3;
    };
    for(let i=1;i<arc.length;i++)for(let j=1;j<chain.length;j++)
      if(crosses(arc[i-1].pos,arc[i].pos,chain[j-1].pos,chain[j].pos))return;
    a.round=max(a.round||0,from+step*K);b.round=max(b.round||0,from+step*K);
    a.trimr=widths(L);b.triml=widths(R);
    // The paved side is the one facing where the kerbs would have met.
    const half=arc[M>>1].pos,hp=arc[(M>>1)-1].pos,hn=arc[(M>>1)+1].pos;
    const facing=Math.sign(-(hn[2]-hp[2])*(corner[0]-half[0])+(hn[0]-hp[0])*(corner[2]-half[2]))||1;
    const inner=arc.map((v,j)=>{
      const prev=arc[max(0,j-1)].pos,next=arc[min(arc.length-1,j+1)].pos;
      let nx=-(next[2]-prev[2])*facing,nz=(next[0]-prev[0])*facing;
      const l=hypot(nx,nz)||1;nx/=l;nz/=l;
      // Never offset past the kerb's own centre of curvature at a tight nose.
      const ax=v.pos[0]-prev[0],az=v.pos[2]-prev[2],bx=next[0]-v.pos[0],bz=next[2]-v.pos[2];
      const bend=abs(ax*bz-az*bx)/((hypot(ax,az)*hypot(bx,bz)*hypot(next[0]-prev[0],next[2]-prev[2]))||1)*2;
      const d=min(1.6,.85*toChain(v.pos),bend>1e-6?.6/bend:1.6);
      const w=vertex(v.pos[0]+nx*d,v.pos[1],v.pos[2]+nz*d,12,4.5-d);
      w.seam=4.5;
      return w;
    });
    for(let j=1;j<arc.length;j++){face(arc[j-1],arc[j],inner[j]);face(arc[j-1],inner[j],inner[j-1]);}
    // Zip the inner band to the old kerbs in step along both, by the share
    // of each one's length, so no two triangles fold over each other.
    const share=list=>{
      const t=[0];
      for(let j=1;j<list.length;j++)t.push(t[j-1]+gap(list[j-1],list[j]));
      return t.map(v=>v/(t.at(-1)||1));
    };
    const ti=share(inner),tc=share(chain);
    for(let i=0,j=0;i<inner.length-1||j<chain.length-1;){
      const a=inner[i],b=chain[j];
      if(j>=chain.length-1||i<inner.length-1&&ti[i+1]<=tc[j+1]){face(a,inner[i+1],b);i++;}
      else{face(a,chain[j+1],b);j++;}
    }
    for(let k=0;k<M;k++)kerbs.push([arc[k],arc[k+1]]);
  }
  // A verge belongs only on an exposed edge. Where a neighbouring arm or a
  // rounded corner already paves the ground beyond it, its skirt would
  // poke through that surface as a dark seam across the junction.
  const cells=new Map(),cell=(x,z)=>Math.floor(x/12)*100003+Math.floor(z/12);
  for(const list of [faces,corners])for(const face of list){
    const a=face[0].pos,b=face[1].pos,c=face[2].pos;
    for(let i=Math.floor(min(a[0],b[0],c[0])/12);i<=Math.floor(max(a[0],b[0],c[0])/12);i++)
      for(let j=Math.floor(min(a[2],b[2],c[2])/12);j<=Math.floor(max(a[2],b[2],c[2])/12);j++){
        const key=i*100003+j;
        if(!cells.has(key))cells.set(key,[]);
        cells.get(key).push(face);
      }
  }
  // Thousands of edges are tested against the faces of their cell, in each
  // worker that builds roads: plain loops, and one verdict per edge.
  const paved=(x,z,skip)=>{
    const near=cells.get(cell(x,z));
    if(near)for(const face of near){
      if(face.includes(skip[0])&&face.includes(skip[1]))continue;
      const a=face[0].pos,b=face[1].pos,c=face[2].pos;
      const d=(b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0]);
      if(abs(d)<1e-9)continue;
      const u=((x-a[0])*(c[2]-a[2])-(z-a[2])*(c[0]-a[0]))/d,v=((b[0]-a[0])*(z-a[2])-(b[2]-a[2])*(x-a[0]))/d;
      if(u>-1e-6&&v>-1e-6&&u+v<1+1e-6)return true;
    }
    return false;
  };
  const probes=[.2,.5,.8];
  const exposed=edge=>{
    const a=edge[0].pos,b=edge[1].pos,dx=b[0]-a[0],dz=b[2]-a[2],l=hypot(dx,dz);
    if(l<1e-6)return false;
    for(const t of probes)if(!paved(mix(a[0],b[0],t)+dz/l*.6,mix(a[2],b[2],t)-dx/l*.6,edge))return true;
    return false;
  };
  // Buried edges stay listed: they are borders of the arms, under a corner.
  const open=[],buried=[];
  for(const edge of skirts)(exposed(edge)?open:buried).push(edge);
  return {spans,faces,skirts:open,buried,corners,kerbs:kerbs.filter(exposed)};
}

// The continent is divided into sixteen sectors around the sea. Select
// buildings by sector, but crossfade terrain and vegetation over the border.
const provinces={
  // Long ridge height, rock detail, forest threshold, tree line, farm, sand.
  alpine:[1720,1.1,.38,1730,.44,0], fjords:[1310,1.22,.39,785,.26,0],
  lakes:[770,.73,.4,1210,.85,0], forest:[460,.56,.19,1460,.18,0],
  hills:[294,.38,.51,1240,1,0], plains:[46,.16,.62,640,1,0],
  coast:[236,.45,.54,820,.68,.11], desert:[448,.59,.82,1100,0,.96]
};
const sector=(x,z)=>Math.atan2(x,z)*8/PI+16;
const biome=(continent,k)=>continent.biomes?.[k&15]||continent.terrain;
export function biomeAt(x,z,road=roads[IMPORTED]){
  const c=road?.source?.continent;
  return c?biome(c,floor(sector(x,z))):undefined;
}
// Regional snow-line anomaly, in metres. Blend it across the same sector
// boundaries as the terrain so a group never hits a wall of snow on a
// border. Explicit forecasts and the Snow preset still take precedence.
const snowShift={coast:880,hills:490,plains:95,lakes:120,forest:80,desert:1610};
export function snowRise(road,p){
  const c=road?.source?.continent;
  if(c&&p){
    const t=sector(p.x,p.z),i=floor(t),r=t-i;
    const a=snowShift[biome(c,i)]||0,b=snowShift[biome(c,i+(r<.5?-1:1))]||0;
    return mix(a,b,.5*smooth(1-min(r,1-r)/.082));
  }
  if(road?.id===20||road?.source?.key==="summit8")return snowShift.desert;
  if(road?.source?.earth?.id==="mallorca")return snowShift.coast;
  return 0;
}

// A viaduct and the sound of its rolling stock use one chainage. Bound
// the lookup to the closest span even on a coast-to-coast itinerary.
export function railwayNear(road,s){
  if(!road)return;
  if(road.id===1||road.id===7||road.id===21)return 310;
  if(!road.source?.continent)return;
  const span=5700,site=685+span*Math.round((s-685)/span);
  if(site<450||site>road.length-450||abs(s-site)>165)return;
  const p=at({edge:road.id,s:site,dir:1});
  if(p.y>940||abs(p.grade)>.032||abs(p.bend)>.013||earthTown(road,p)||earthCrossing(road,p))return;
  return site;
}
function province(c,k){return provinces[biome(c,k)]||provinces.hills;}

// A second, coarse set of contour samples lets a 2,000 m pass extend into
// the surrounding massif without lifting a seaside town at the other end
// of the course. A 900 m grid gives the background horizon a soft falloff.
function contour(cells,p){
  const u=p.x/900,v=p.z/900;
  for(let i=floor(u)-2;i<=u+3;i++)for(let j=floor(v)-2;j<=v+3;j++){
    const d=(i-u)**2+(j-v)**2;
    if(d>=9)continue;
    const k=i*10000+j,w=(1-d/9)**2/(d+.06),g=cells.get(k)||{sum:0,n:0,d:9};
    g.sum+=w*p.y;g.n+=w;g.d=min(d,g.d);
    cells.set(k,g);
  }
}

function bedrock(data,c,i,j){
  const {cells,contours,peaks}=data,key=i*10000+j;
  const known=peaks.get(key);
  if(known!==undefined)return known;
  const x=i*180,z=j*180,t=sector(x,z),k=floor(t),s=t-k;
  const a=province(c,k),b=province(c,k+(s<.5?-1:1));
  const blend=.5*smooth(1-min(s,1-s)/.082);
  const relief=mix(a[0],b[0],blend),scale=mix(a[1],b[1],blend);
  const sand=mix(a[5],b[5],blend);
  // Rotated, warped ridges share a drainage divide. The finest octaves
  // erode the same folds instead of placing unrelated craters on them.
  const u=.84*i-.54*j+2.3*noise(.13*i,.13*j);
  const v=.54*i+.84*j+1.9*noise(.09*i+5,.09*j);
  const trunk=abs(2*noise(u*.084,v*.049)-1);
  const spur=abs(2*noise(u*.19+4,v*.128)-1);
  const rib=abs(2*noise(u*.34,v*.36+12)-1);
  const folds=1-.63*trunk-.26*spur-.11*rib;
  const valley=smooth((.46-folds)/.36);
  let height=relief*(.16+folds*folds*1.14-.27*valley);
  // Hard caprock resists erosion and breaks into terraces in the badlands.
  if(sand>.4){
    const bench=height/68;
    height=mix(height,68*(floor(bench)+smooth((bench-floor(bench)-.34)*3.1)),sand*.73);
  }
  const l=floor(i/5),r=floor(j/5),f=smooth(i/5-l);
  const survey=(m,n)=>{
    const g=contours.get(m*10000+n);
    if(!g)return height;
    const weight=smooth(1-g.d/9);
    return mix(height,g.sum/g.n+g.d**.5*(folds-.28)*.38*relief,weight);
  };
  const land=mix(mix(survey(l,r),survey(l+1,r),f),
    mix(survey(l,r+1),survey(l+1,r+1),f),smooth(j/5-r));
  const g=cells.get(key);
  let y=land;
  if(g){
    const p=g.near,along=(x-p.x)*p.fx+(z-p.z)*p.fz;
    const lip=p.y+p.grade*clamp(along,-95,95);
    const shelf=mix(lip,g.sum/g.n,.45)+Math.sqrt(g.d)*scale*(folds-.48)*156;
    y=mix(shelf,land,smooth((g.d-.4)/8.6));
  }
  // Keep the cache bounded even on a transcontinental overview map.
  if(peaks.size>=16384)peaks.clear();
  peaks.set(key,y);
  return y;
}

// Reconstruct a local tilted shelf around the centreline. Two adjacent
// corners may sit beside different switchbacks, so prefer the tangent
// nearest the query before blending back to the broader watershed.
function contourShelf(data,x,z,land,detail,scale){
  const u=x/180,v=z/180,i=floor(u),j=floor(v);
  let h=0,dx=0,dz=0,distance=0,total=0;
  function sample(a,b){
    const p=data.cells.get(a*10000+b)?.near;
    if(!p)return;
    const X=x-p.x,Z=z-p.z,t=X*p.fx+Z*p.fz,side=Z*p.fx-X*p.fz;
    const d=side*side+max(0,abs(t)-48)**2;
    const weight=smooth(1-abs(a-u))*smooth(1-abs(b-v))/(1+d/2304)**2;
    h+=weight*(p.y+p.grade*t);
    dx-=weight*side*p.fz;dz+=weight*side*p.fx;
    distance+=weight*d;total+=weight;
  }
  sample(i,j);sample(i+1,j);sample(i,j+1);sample(i+1,j+1);
  if(total<.0001)return land;
  const d=Math.sqrt(distance/total);
  if(d>=185)return land;
  const tiltX=noise(x*.0014,z*.0014+12)-.5+x/248000;
  const tiltZ=noise(x*.0014+7,z*.0014)-.5+z/248000;
  const tilt=(tiltX*dx+tiltZ*dz)*scale;
  const contour=(h+tilt)/total+detail*smooth(d/104);
  return mix(contour,land,smooth((d-32)/153));
}

function continentLand(x,z,data,c){
  const u=x/180,v=z/180,i=floor(u),j=floor(v),f=smooth(u-i);
  const y=mix(mix(bedrock(data,c,i,j),bedrock(data,c,i+1,j),f),
    mix(bedrock(data,c,i,j+1),bedrock(data,c,i+1,j+1),f),smooth(v-j));
  const t=sector(x,z),k=floor(t),r=t-k;
  const scale=mix(province(c,k)[1],province(c,k+(r<.5?-1:1))[1],.5*smooth(1-min(r,1-r)/.082));
  const n=noise(x*.006,z*.006);
  const ravine=1-smooth(abs(noise(.0028*x+n*.31,.0028*z)-.49)*13);
  const detail=scale*(17*(n-.46)+3*noise(x*.026,z*.026)-9*ravine);
  return max(.35,contourShelf(data,x,z,y+detail,detail,scale));
}

function continentCover(c,x,z,y,local,regional){
  const t=sector(x,z),k=floor(t),r=t-k;
  const a=province(c,k),b=province(c,k+(r<.5?-1:1));
  const blend=.5*smooth(1-min(r,1-r)/.082);
  const treeline=mix(a[3],b[3],blend)+180*(local-.5);
  const fertile=1-smooth((y-treeline+150)/310);
  const dunes=mix(a[5],b[5],blend);
  const sand=max(1-smooth((y-.4)/6),dunes*(.75+.25*regional));
  const woodland=smooth((.63*regional+.37*local-mix(a[2],b[2],blend))*5.7);
  const wood=woodland*fertile*(1-sand);
  const field=(1-sand-wood)*mix(a[4],b[4],blend)*(1-smooth((y-.52*treeline)/340));
  return [wood,field,sand];
}

function grid(road,spacing=180){
  if(grids.has(road))return grids.get(road);
  const points=road.points,cells=new Map(),reach=540/spacing,unit=(spacing/180)**2;
  const continent=road.source?.continent,contours=continent?new Map():null;
  let low=Infinity,high=-Infinity,left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  let next=0,coarse=0;
  for(let i=0;i<points.length;i++){
    const {x,y,z}=points[i];
    left=min(x,left);right=max(x,right);top=min(z,top);bottom=max(z,bottom);
    low=min(low,y);high=max(high,y);
    if(continent){
      if(points[i].s<next&&i!==points.length-1)continue;
      next=points[i].s+48;
      if(points[i].s>=coarse||i===points.length-1){
        contour(contours,points[i]);
        coarse=points[i].s+246;
      }
    }else if(i%14&&i!==points.length-1)continue;
    const u=x/spacing,v=z/spacing;
    // About a million weights for the native passes: a square root is far
    // cheaper than a general power, and a cell is only stored once.
    for(let a=floor(u)-reach+1;a<=u+reach;a++)for(let b=floor(v)-reach+1;b<=v+reach;b++){
      const d=((u-a)**2+(v-b)**2)*unit;
      if(d>9)continue;
      const t=.03+d,k=a*10000+b,w=1/(t*Math.sqrt(t));
      let p=cells.get(k);
      if(!p)cells.set(k,p={sum:0,n:0,d:Infinity,near:undefined});
      if(d<p.d){p.d=d;p.near=points[i];}
      p.sum+=y*w;p.n+=w;
    }
  }
  const data={x:(left+right)*.5,z:(top+bottom)*.5,w:right-left,h:bottom-top,
    corners:{a:NaN,b:NaN,y00:0,y10:0,y01:0,y11:0},
    altitude:(high+low)*.5,cells,relief:new Map(),contours,peaks:continent?new Map():null,
    water:shorelines(continent||road.source?.earth,low,!!continent)};
  grids.set(road,data);
  return data;
}
// Map pixels and terrain vertices traverse the same 180 m cell in runs.
// Keep just its four corner heights per road. Interpolation, water and
// fine relief still use each sample's exact coordinates.
function sampleRidge(data,road,a,b){
  const {cells,altitude,water,corners}=data,earth=road.source?.earth;
  // Long passes climb thousands of metres. Anchor the far terrain to
  // the local contour along the valley, including beyond both ends.
  const summit=road.source?.key,first=road.points[0],last=road.points.at(-1);
  const node=(i,j)=>{
    const g=cells.get(i*10000+j);
    const rough=abs(noise(i*.31,j*.31)-.5);
    if(earth){
      // The road controls the near contour. The land between surveyed
      // lines is illustrative, with different relief for each region.
      const height=earth.id==="mallorca"?374:earth.terrain==="coast"?24:
        earth.terrain==="hills"?55:earth.terrain==="lakes"?716:1530;
      const ridge=altitude+height*(.88*noise(i*.125+8,j*.125)+rough-.28);
      const local=g?mix(g.sum/g.n+g.d*(.3+rough)*min(17,height*.013),ridge,smooth((g.d-1)/8)):ridge;
      return max(water.y+1,local);
    }
    if(summit){
      const t=clamp((j*180-first.z)/(last.z-first.z));
      const baseline=mix(first.y,last.y,t);
      const rise=abs(i*180-last.x*t);
      const reach=hypot(rise,max(0,j*180-first.z,last.z-j*180));
      const crags=abs(noise(i*.22,j*.22)-.5)*2;
      const relief=noise(i*.1,j*.1);
      const crest=summit==="summit8"?Math.floor(relief*6)*68+crags*83:
        summit==="summit5"?relief*950+crags**2*1110:summit==="summit6"?relief*662+crags*175:
        relief*1120+crags*570;
      const ridge=baseline+(crest-160)*smooth((reach-300)/2100);
      return g?mix(g.sum/g.n+g.d*(7+15*rough),ridge,smooth((g.d-2)/7)):ridge;
    }
    const ridge=altitude+370+rough*720+noise(i*.08,j*.08)*720;
    return g?mix(g.sum/g.n+g.d*(7+15*rough),ridge,smooth((g.d-3)/6)):ridge;
  };
  corners.a=a;corners.b=b;
  corners.y00=node(a,b);corners.y10=node(a+1,b);
  corners.y01=node(a,b+1);corners.y11=node(a+1,b+1);
}
function valley(x,z,road){
  const data=grid(road),{water,corners}=data,earth=road.source?.earth,continent=road.source?.continent;
  if((continent||earth)&&inWater(x,z,water))return water.y-4;
  if(continent)return continentLand(x,z,data,continent);
  const u=x/180,v=z/180,a=floor(u),b=floor(v);
  if(corners.a!==a||corners.b!==b)sampleRidge(data,road,a,b);
  const k=smooth(u-a);
  return mix(mix(corners.y00,corners.y10,k),mix(corners.y01,corners.y11,k),smooth(v-b))
    +(earth&&earth.terrain!=="alpine"?.23:1)*(12*(noise(x*.009,z*.009)-.5)+2*noise(x*.04,z*.04));
}
let highlands;
// Where the approach roads are only a few fields apart, the 90 m relief
// grid can blend two different valleys. Pin the inner cut to the nearest
// road and hand off to the broad relief before the next ridge.
const cuts=new Map(),waterSide=new WeakMap();
const passes=publicRoads.slice(16).filter(r=>r.id!==VOLCANO);
for(const r of passes){
  const lake=r.id===25||r.id===28||r.id===31;
  if(lake||r.id===29){
    // Project the shoreline from the road normal, not from the rider's
    // heading. Both directions and all map zoom levels see the same inlets.
    for(const p of r.points){
      const reach=lake?min(p.s,r.length-p.s)-290:1780-abs(p.s-10210);
      if(reach>0)waterSide.set(p,(lake?-1:1)*smooth(reach/380));
    }
  }
  for(let k=0;k<r.points.length;k+=5){
    const p=r.points[k],i=floor(p.x/72),j=floor(p.z/72);
    for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
      const key=(i+dx)*10000+j+dz;
      if(!cuts.has(key))cuts.set(key,[]);
      cuts.get(key).push(p);
    }
  }
}
function passHeight(base,x,z){
  const nearby=cuts.get(floor(x/72)*10000+floor(z/72));
  let d2=72**2,closest;
  if(nearby)for(const p of nearby){
    const d=(p.x-x)**2+(p.z-z)**2;
    if(d<d2){d2=d;closest=p;}
  }
  const broad=wideShelf(base,x,z);
  if(!closest)return broad;
  const p=closest,dx=x-p.x,dz=z-p.z;
  const y=p.y+p.grade*(dx*p.fx+dz*p.fz);
  const off=dz*p.fx-dx*p.fz,sea=waterSide.get(p)||0;
  const shoulder=off*(.07+.21*smooth((y-510)/700));
  const fade=smooth((Math.sqrt(d2)-39)/33);
  const shelf=y+shoulder+(noise(x*.041,z*.041)-.5)*min(4,d2*.003);
  const water=abs(sea)*smooth((off*Math.sign(sea)-12)/max(26,y*.82));
  return mix(mix(shelf,-6,water),broad,fade);
}
function wideShelf(base,x,z){
  if(!highlands){
    highlands=grid({points:passes.flatMap(r=>r.points)},90);
    // Every sample reads four cells: keep each one's shore with it.
    for(const g of highlands.cells.values())g.sea=waterSide.get(g.near)||0;
  }
  const u=x/90,v=z/90,a=floor(u),b=floor(v),cells=highlands.cells;
  // Project onto the local road tangent at each grid corner. Weight the
  // closest projections more heavily so a hairpin on another contour
  // cannot pull a shelf up across the carriageway.
  let sum=0,weight=0,offset=0,dist=0,water=0;
  for(let corner=0;corner<4;corner++){
    const i=a+(corner&1),j=b+(corner>>1),g=cells.get(i*10000+j);
    if(!g)continue;
    const p=g.near,dx=x-p.x,dz=z-p.z,along=dx*p.fx+dz*p.fz,side=dz*p.fx-dx*p.fz;
    const past=max(0,abs(along)-62),r=Math.sqrt(side*side+past*past);
    const w=smooth(1-abs(u-i))*smooth(1-abs(v-j))*smooth((9-g.d)/3)/(1+(r/90)**2)**2;
    sum+=w*(p.y+p.grade*along);weight+=w;
    offset+=w*side;dist+=w*r;
    water+=w*clamp(side*g.sea/max(45,p.y*.72));
  }
  if(!weight)return base;
  const y=sum/weight,side=offset/weight,d=dist/weight;
  // The high road traverses a tilted shelf, with a drop on one side and
  // broken rock on the other. Fade the spurs out well before the road cut.
  const high=smooth((y-510)/700),n=noise(x*.0027,z*.0027);
  const relief=(.24-abs(n-.56))*310+(noise(x*.0101,z*.0101)-.5)*54;
  const shelf=y+side*(.07+high*(.1+.25*n))+relief*smooth(d/215)*high+
    (noise(x*.041,z*.041)-.5)*min(10,d*.12);
  return mix(base,mix(shelf,-16,smooth(water/weight)),smooth(weight*420)*(1-smooth((d-180)/320)));
}
// The crater and its fluted slopes are one continuous surface. Sample the
// gullies on a ring, retaining the same valleys from rim to shoreline.
function cone(x,z) {
  const dx=x-volcano.x,dz=z-volcano.z,r=Math.sqrt(dx*dx+dz*dz);
  if(r>=1780)return -28;
  const u=dx/max(1,r),v=dz/max(1,r);
  const spur=noise(3*u+18,3*v);
  const bend=(noise(x*.002,z*.002)-.5)*.85;
  const flute=abs(2*noise(7*u+v*bend,7*v-u*bend)-1);
  const crags=noise(x*.007,z*.007)-.5,stone=noise(x*.031,z*.031)-.5;
  const rim=292+36*(spur-.5)+24*crags;
  const apron=smooth((r-rim)/900);
  const reach=1550+188*(spur-.5)+106*bend+62*flute+34*crags;
  const flank=clamp((reach-r)/(reach-rim));
  const lip=438+270*smooth((r-91)/(rim-91));
  const ridges=(1-apron)*(91*(spur-.5)+74*(flute-.36));
  // Keep distant views of the lip broad and low. The deepest ravines
  // are on the flanks, where runoff has had further to gather.
  const erosion=.24+.76*smooth((r-315)/325);
  return max(-28,min(lip,708*flank**1.54)-28+
    (ridges+32*crags+9*stone)*erosion*smooth((r-76)/183)*(1-smooth((r-1210)/405)));
}

// Charcoal basalt breaks through the forest in tongues on the lower
// slopes. Reuse the same mask in both cartographic palettes and WebGL.
export function basalt(x,z,y) {
  if(roads[IMPORTED])return 0;
  const r2=(x-volcano.x)**2+(z-volcano.z)**2;
  if(r2>=1450**2)return 0;
  const vein=noise(x*.004,z*.004);
  return (1-smooth((r2-1170**2)/(1450**2-1170**2)))*
    smooth((y-125+315*(vein-.5))/160);
}

// Sparse, overlapping tangents form the cut on the outside of the
// island. Keep this survey out of the ordinary 540 m pass shelf, which
// would fill in the two sea crossings and level the crater over the bore.
const islandCuts=new Map();
{
  let next=0;
  for(const p of roads[VOLCANO].points){
    if(p.s<next)continue;
    next=p.s+21;
    const u=floor(p.x/168),v=floor(p.z/168);
    for(let i=u-1;i<=u+1;i++)for(let j=v-1;j<=v+1;j++){
      const k=i*10000+j;
      if(!islandCuts.has(k))islandCuts.set(k,[]);
      islandCuts.get(k).push(p);
    }
  }
}
function islandShelf(h,x,z,coast=1){
  const points=islandCuts.get(floor(x/168)*10000+floor(z/168));
  if(!points)return h;
  let height=0,distance=0,chain=0,weight=0;
  for(const p of points){
    const dx=x-p.x,dz=z-p.z,d=dx*dx+dz*dz;
    if(d>=168**2)continue;
    const along=dx*p.fx+dz*p.fz,side=dz*p.fx-dx*p.fz;
    const w=(1-d/168**2)**2/(1+d/1200)**2;
    height+=w*(p.y+along*p.grade);
    chain+=w*(p.s+along);
    distance+=w*abs(side);
    weight+=w;
  }
  if(!weight)return h;
  const y=height/weight,s=chain/weight,d=distance/weight;
  const [a,b]=volcano.tunnel;
  const roof=smooth(min(s-a,b-s)/110);
  if(roof===1)return h;
  const [[west,land],[sea,east]]=volcano.bridges;
  const span=max(min(s-west,land-s),min(s-sea,east-s));
  const channel=smooth(span/49);
  const shelf=y+(noise(x*.024,z*.024)-.5)*min(d*.1,7);
  const influence=coast*smooth(weight*100000)*(1-smooth((d-21)/139));
  return mix(h,mix(shelf,min(-23,h),channel),influence*(1-roof));
}

// A warm vent floor gives both maps a landmark at any heading. Oxidised
// cinders soften to charcoal as the slopes cool.
function basaltColour(x,z) {
  const r=hypot(x-volcano.x,z-volcano.z)+38*(noise(x*.008,z*.008)-.5);
  const scoria=1-smooth((r-201)/380),vent=1-smooth((r-98)/133);
  return [82+67*scoria+106*vent,83+13*scoria+34*vent,91-17*scoria-44*vent];
}
export function terrain(x,z){
  if(roads[IMPORTED])return valley(x,z,roads[IMPORTED]);
  const a=wrap(Math.atan2(x,z),TAU), i=floor(a/span)%8;
  const r=hypot(x,z),d=r-shore(a);
  const t=a/span%1;
  // The bays continue around a junction. A hard sector boundary used to
  // leave a vertical cut in the beach at the exact bearing of each fork.
  const adj=wrap(i+(t<.5?-1:1)),blend=.5*smooth(1-min(t,1-t)/.11);
  const bay=i===1||i===4||i===7?1:adj===1||adj===4||adj===7?1-smooth(min(t,1-t)*r*span/90):0;
  if(d < -100){
    const h=cone(x,z);
    return islandShelf(bay?mix(h,passHeight(h,x,z),bay):h,x,z);
  }
  const waterline=d+sin(t*PI)**2*(24+30*sin(5*PI*t)+10*sin(13*PI*t));
  // Keep the gently contoured valleys distinct from the high granite skyline.
  const edge=1-smooth((t-.015)/.075)*smooth((.985-t)/.075);
  const setback=mix(districts[i][2],districts[adj][2],blend);
  const high=smooth((d-setback-280)/2750);
  const ridge=max(high,edge*smooth(d/2300)*.55,smooth((d-6900)/3300));
  // Warp the mountain ridges away from the noise grid. Leave the road
  // corridor and beach relief continuous with the original map.
  const wx=x+ridge*(noise(x*.00082+3,z*.00082)*692-346);
  const wz=z+ridge*(noise(x*.00082,z*.00082+6)*692-346);
  let rough=0;
  for(let k=0,f=.00061,w=1;k<8;k++,f*=2.03,w*=.51){
    const n=noise(wx*f+79,wz*f-98);
    rough+=w*(1-abs(n*2-1));
  }
  const base=16+mix(rise(i,d),rise(adj,d),blend)-32*smooth((-waterline-4)/33);
  const natural=base+ridge*max(0,rough-.5)*(1100+smooth((d-11500)/6100)*205+smooth((d-18500)/1800)*750) + smooth((d-7200)/4500)*460+
    (rough-1.08)*(7+min(27,max(0,d*.01)))+noise(x*.026,z*.026)*1.6;
  if(d<0 && bay){
    // Let the peninsulas taper into open water between successive coves.
    return islandShelf(mix(natural,passHeight(natural,x,z),smooth(-d/39)*bay),x,z,smooth(-d/28));
  }
  let basin=natural;
  if(i===5 && d>190){
    // North Sea, tidal flats, low dunes and drained fields. Fade back to the
    // original ridgeline before either neighbouring mountain pass.
    const marsh=5+noise(x*.001,z*.001)*11-31*smooth((d-8750)/280);
    basin=mix(natural,marsh,smooth((d-190)/810)*smooth(min(t,1-t)/.023));
  }
  if(i===2 && d>10500)basin=mix(natural,60+rough*58,smooth((d-10500)/2250)*smooth(min(t,1-t)/.048));
  return d<0?islandShelf(basin,x,z,smooth(-d/28)):mix(basin,passHeight(basin,x,z),smooth(d/175));
}

// Irregular treelines, a leeward sandy basin and rotated parcels of cropland.
// Values are also the three material weights carried by terrain vertices.
export function cover(x,z,y) {
  const local=noise(x*.0061,z*.0061),regional=noise(x*.0017+5,z*.0017+19);
  if(roads[IMPORTED]){
    const {key:zone,earth,continent}=roads[IMPORTED].source||{};
    if(continent)return continentCover(continent,x,z,y,local,regional);
    if(earth){
      if(earth.id==="mallorca")return [local*.36,.18*regional,.3+.32*regional];
      if(earth.terrain==="coast"||earth.terrain==="hills"){
        const wood=smooth((regional*.67+local*.33-.53)*5);
        const beach=earth.terrain==="coast"?1-smooth((y-1)/5):0;
        return [wood*(1-beach),(1-beach)*(1-wood)*.92,beach];
      }
      if(earth.terrain==="lakes"){
        const wood=smooth((regional*.7+local*.3-.44)*6)*(1-smooth((y-170)/190));
        return [wood,(1-wood)*(1-smooth((y-150)/240)),0];
      }
    }
    if(zone==="summit8")return [.045*local,0,.79+regional*.2];
    if(zone==="summit6")return [local*.33,regional*.54,0];
    if(zone==="summit7"&&y>1580)return [0,0,0];
    const wood=smooth((regional*.56+local*.44-.33)*4.1)*(1-smooth((y-1700)/610));
    return [wood,(1-wood)*smooth((regional-.32)*5),0];
  }
  if((x-volcano.x)**2+(z-volcano.z)**2<1450**2){
    const beach=1-smooth((y-2)/7);
    const grove=smooth((regional*.54+local*.46-.34)*5);
    return [grove*(1-basalt(x,z,y))*(1-beach),0,.36*beach];
  }
  if(x<-2180&&z<0&&x<z&&y<50&&hypot(x+4200,z+610)>410){
    const beach=1-smooth((y-3)/8);
    return [0,(1-beach)*smooth((regional-.13)/.52),beach];
  }
  const sand=max(1-smooth((y-3)/9),smooth((.94-hypot((x+920)/2120,(z+3590)/1070)+.31*local)*5)*(1-smooth((y-45)/138)));
  const farm=clamp(max(1-hypot((x-1380)/2450,(z-3640)/1430),
    1-hypot((x+3110)/1700,(z-2180)/1200)) * 4 + regional*1.25-.47);
  const field=(1-sand)*farm*(1-smooth((y-56)/135))*smooth((local-.1)/.29);
  const wood=(1-sand-field)*smooth((regional*.46+local*.54-.39)*5.4)*(1-smooth((y-620)/390))*smooth((y-7)/12);
  return [wood,field,sand];
}
export function parcel(x,z) {
  const u=(x*.866+z*.5)/132,v=(z*.866-x*.5)/88;
  const col=floor(u),row=floor(v);
  return {tone:hash(col,row),line:min(u-col,v-row)};
}


// Cache relief tiles independently of the route and moving markers. Each
// includes a gutter so that a rotating mini-map cannot expose seams.
const nativeRelief=new Map(),size=80;
const reliefStore=()=>roads[IMPORTED]?grid(roads[IMPORTED]).relief:nativeRelief;
function keepRelief(relief,key,map) {
  if(relief.size>=100)relief.delete(relief.keys().next().value);
  relief.set(key,map);
  return map;
}
// Shade a tile of `span` cells a few rows at a time. Each call works until
// the `until` time (always at least one row) and returns the canvas once the
// last row is done; with no time given it finishes in one call.
function reliefJob(col,row,m,span=size) {
  const water=earthWater(),n=span+2,stride=n+2;
  const x0=(col*span-1)*m,z0=(row*span-1)*m;
  let y,map,c,image,data,sampled=-1,shaded=0;
  return until=>{
    y??=new Float32Array(stride*stride);
    while(sampled<=n){
      const j=sampled++;
      for(let i=-1;i<=n;i++)y[(j+1)*stride+i+1]=terrain(x0+i*m,z0+j*m);
      if(until&&performance.now()>=until)return null;
    }
    if(!map){
      map=document.createElement("canvas");
      map.width=map.height=n;
      c=map.getContext("2d");image=c.createImageData(n,n);data=image.data;
    }
    while(shaded<n){
      const j=shaded++;
      reliefRow(data,y,j,n,stride,x0,z0,m,col*span,row*span,water);
      if(until&&shaded<n&&performance.now()>=until)return null;
    }
    c.putImageData(image,0,0);
    return map;
  };
}
function tile(col,row,m,span=size) {
  const relief=reliefStore(),key=col+","+row+","+m+(span===size?"":"/"+span);
  if(relief.has(key)){
    const tile=relief.get(key);
    relief.delete(key);relief.set(key,tile);
    return tile;
  }
  // Finish a tile the idle builder has begun instead of sampling it twice.
  const begun=relief===streaming.relief&&streaming.queue.get(key);
  if(begun)streaming.queue.delete(key);
  return keepRelief(relief,key,(begun?.job||reliefJob(col,row,m,span))());
}
function reliefRow(data,y,j,n,stride,x0,z0,m,left,top,water) {
  for(let i=0;i<n;i++) {
    const k=(j+1)*stride+i+1,x=x0+i*m,z=z0+j*m,h=y[k];
    const dx=(y[k+1]-y[k-1])/(2*m),dz=(y[k+stride]-y[k-stride])/(2*m);
    const slope=hypot(dx,dz),fleck=hash(left+i,top+j);
    let r,g,b;
    if(roads[IMPORTED]?water&&inWater(x,z,water):h<0){
      const shore=1-smooth(((water?.y||0)-h)/26);
      r=46+shore*58;g=130+shore*68;b=170+shore*32;
    }else{
      const [trees,fields,sand]=cover(x,z,h);
      const rock=smooth((slope-.19)*2.45+(h-700)/2050);
      const snow=smooth((h-1450-1400*sand-min(slope,1.1)*515)/510);
      r=157;g=188;b=113;
      const dye=(ar,ag,ab,t)=>{r+=t*(ar-r);g+=t*(ag-g);b+=t*(ab-b);};
      if(fields>.01){
        const {tone,line}=parcel(x,z);
        dye(138+tone*104,175+tone*31,90+tone*30,fields);
        if(m<16 && line<.038)dye(87,123,73,.64);
      }
      dye(45+fleck*27,113+fleck*26,82,trees);
      const ripple=sin((x+z*.4)/9+noise(x/238,z/176)*14);
      dye(231+ripple*8,201+ripple*8,143+ripple*8,sand);
      dye(149,149,139,rock);
      dye(206,221,228,snow);
      const lava=basalt(x,z,h);
      if(lava)dye(...basaltColour(x,z),lava);
    }
    const contour=h>65 && h%max(25,m*2)<min(9,slope*m*.85);
    const light=clamp(.97+(dx*.31+dz*.24)/Math.sqrt(1+.88*slope*slope),.67,1.19)
      +(fleck-.5)*.067-(contour?.115:0);
    const q=4*(j*n+i);data[q]=r*light;data[q+1]=g*light;data[q+2]=b*light;data[q+3]=255;
  }
}
// The ride's own mini map never samples the land while it draws. A tile not
// yet shaded shows a quick stand-in at a quarter of the detail, and the full
// tile is shaded in idle moments: those in view first, then a margin around
// the view so that the map has them before the rider arrives.
const COARSE=4,streaming={relief:null,queue:new Map(),armed:false,notify:null,drawn:0,told:0};
function streamRelief(c,x,z,m,side,box,notify) {
  const relief=reliefStore(),M=m*COARSE,wanted=[];
  const [l,t,right,bottom]=box.map(v=>floor(v/side)),reach=side/2;
  const L=floor((box[0]-reach)/side),T=floor((box[1]-reach)/side);
  const R=floor((box[2]+reach)/side),B=floor((box[3]+reach)/side);
  const ready=[];
  for(let j=T;j<=B;j++)for(let i=L;i<=R;i++){
    const key=i+","+j+","+m,visible=i>=l&&i<=right&&j>=t&&j<=bottom;
    if(relief.has(key)){
      if(visible)ready.push(i,j,tile(i,j,m));
      continue;
    }
    wanted.push({key,col:i,row:j,m,visible,far:hypot((i+.5)*side-x,(j+.5)*side-z)});
    // Stand-ins go down first: their wider gutter must not cover a finished neighbour.
    if(visible)c.drawImage(tile(i,j,M,size/COARSE),i*side-M,j*side-M,side+2*M,side+2*M);
  }
  for(let k=0;k<ready.length;k+=3)
    c.drawImage(ready[k+2],ready[k]*side-m,ready[k+1]*side-m,side+2*m,side+2*m);
  wanted.sort((a,b)=>b.visible-a.visible||a.far-b.far);
  const begun=streaming.relief===relief?streaming.queue:null;
  streaming.queue=new Map(wanted.map(q=>[q.key,Object.assign(begun?.get(q.key)||q,{visible:q.visible})]));
  streaming.relief=relief;streaming.drawn=performance.now();
  streaming.notify=typeof notify==="function"&&wanted.some(q=>q.visible)?notify:null;
  armRelief();
}
function armRelief() {
  if(streaming.armed||!streaming.queue.size)return;
  streaming.armed=true;
  if(globalThis.requestIdleCallback)requestIdleCallback(pumpRelief,{timeout:250});
  else setTimeout(pumpRelief,12);
}
function pumpRelief(deadline) {
  const s=streaming,now=performance.now(),idle=deadline?.timeRemaining?.();
  s.armed=false;
  // A new course, or a map that is no longer drawn: its tiles are not wanted.
  if(reliefStore()!==s.relief||now-s.drawn>5000){s.queue.clear();s.notify=null;return;}
  const until=now+(idle>=0?clamp(idle-1,2,6):3);
  let landed=false;
  for(const [key,q] of s.queue){
    q.job??=reliefJob(q.col,q.row,q.m);
    const map=q.job(until);
    if(!map)break;
    s.queue.delete(key);
    keepRelief(s.relief,key,map);
    s.relief.delete(q.col+","+q.row+","+q.m*COARSE+"/"+size/COARSE);
    landed||=q.visible;
    if(performance.now()>=until)break;
  }
  if(landed&&s.notify){
    let more=false;
    for(const q of s.queue.values())if(q.visible){more=true;break;}
    // Redraw with the finished tiles: at once when the view is complete.
    if(!more||now-s.told>300){
      const tell=s.notify;
      s.told=now;
      if(!more)s.notify=null;
      tell();
    }
  }
  armRelief();
}
// Setup maps have a separate LRU. Keep private/imported relief tied to its
// road object and avoid evicting any tiles used by the live ride map.
const atlases=new WeakMap(),atlasSize=36;
function atlasTile(col,row,m) {
  const road=roads[IMPORTED],owner=road||publicRoads;
  let tiles=atlases.get(owner);
  if(!tiles)atlases.set(owner,tiles=new Map());
  const key=col+","+row+","+m;
  if(tiles.has(key)){
    const tile=tiles.get(key);
    tiles.delete(key);tiles.set(key,tile);
    return tile;
  }
  // One terrain sample per grid point. A four-cell margin for hillshade
  // and shallow water keeps neighbouring tile edges identical when panning.
  const n=atlasSize+2,s=n+9,count=s*s,water=earthWater();
  const left=col*atlasSize-5,top=row*atlasSize-5;
  const y=new Float32Array(count),depth=new Float32Array(count);
  const forest=new Float32Array(count),crop=new Float32Array(count),dunes=new Float32Array(count);
  let coast=false;
  for(let j=0;j<s;j++)for(let i=0;i<s;i++){
    const k=j*s+i,x=(left+i)*m,z=(top+j)*m;
    const h=y[k]=terrain(x,z);
    if(road?water&&inWater(x,z,water):h<0){
      depth[k]=4;coast=true;
    }else if(i>2&&j>2&&i<s-3&&j<s-3){
      const [trees,fields,sand]=cover(x,z,h);
      forest[k]=trees;
      crop[k]=fields>.01?fields*(.4+parcel(x,z).tone*.6):0;
      dunes[k]=sand;
    }
  }
  if(coast){
    // Distance to the shoreline, including surveyed lakes with a flat bed.
    for(let k=s+1;k<count-s-1;k++)if(depth[k])
      depth[k]=min(depth[k],1+min(depth[k-1],depth[k-s]),1.414+min(depth[k-s-1],depth[k-s+1]));
    for(let k=count-s-2;k>s;k--)if(depth[k])
      depth[k]=min(depth[k],1+min(depth[k+1],depth[k+s]),1.414+min(depth[k+s+1],depth[k+s-1]));
  }
  function softened(a,k){
    const sides=a[k-1]+a[k+1]+a[k-s]+a[k+s];
    const corners=a[k-s-1]+a[k-s+1]+a[k+s-1]+a[k+s+1];
    return (a[k]*4+2*sides+corners)/16;
  }
  const shore=new Float32Array(count);
  const red=new Float32Array(count),green=new Float32Array(count),blue=new Float32Array(count);
  const height=new Float32Array(count),rise=new Float32Array(count);
  for(let j=4;j<=s-5;j++)for(let i=4;i<=s-5;i++){
    const k=j*s+i,h=y[k];
    if(coast)shore[k]=mix(depth[k],softened(depth,k),.65);
    // Blend local folds with the mass of the ridge, lit from the northwest.
    const dx=(y[k+1]-y[k-1]+(y[k+3]-y[k-3])*.5)/(5*m);
    const dz=(y[k+s]-y[k-s]+(y[k+3*s]-y[k-3*s])*.5)/(5*m);
    const slope=Math.sqrt(dx*dx+dz*dz),near=(y[k+1]+y[k-1]+y[k+s]+y[k-s])*.25;
    const light=(dx*.4+dz*.31)/Math.sqrt(1+slope*slope)+clamp((h-near)/m,-1,1)*.085;
    height[k]=mix(h,near,.47);rise[k]=slope*m;
    const wood=softened(forest,k),field=crop[k],sand=softened(dunes,k);
    const granite=smooth((h-540)/1200+slope*.76)*(1-sand);
    const snow=smooth((h-1810-1400*sand-min(slope,1)*410)/1110);
    const r=mix(mix(137-94*wood+42*field+68*sand,130,granite),204,snow);
    const g=mix(mix(169-71*wood+18*field+12*sand,151,granite),218,snow);
    const b=mix(mix(130-45*wood-14*field+2*sand,157,granite),224,snow);
    const x=(left+i)*m,z=(top+j)*m,lava=basalt(x,z,h);
    red[k]=r+light*195;green[k]=g+light*168;blue[k]=b+light*134;
    if(lava){
      const [R,G,B]=basaltColour(x,z);
      red[k]+=lava*(R-r);green[k]+=lava*(G-g);blue[k]+=lava*(B-b);
    }
  }
  // Interpolate colour and altitude separately. Fine contour lines and
  // the littoral bands then stay crisp without resampling the 3D terrain.
  const px=3*n,interval=max(25,m*2),map=document.createElement("canvas");
  map.width=map.height=px;
  const c=map.getContext("2d"),image=c.createImageData(px,px),data=image.data;
  function sample(a,k,u,v){
    return mix(mix(a[k],a[k+1],u),mix(a[k+s],a[k+s+1],u),v);
  }
  for(let j=0;j<px;j++)for(let i=0;i<px;i++){
    const k=(floor(j/3)+4)*s+floor(i/3)+4,u=(i%3+.5)/3,v=(j%3+.5)/3;
    const d=coast?sample(shore,k,u,v):0,q=(j*px+i)*4;
    const grain=hash(col*atlasSize*3+i,row*atlasSize*3+j)-.5;
    if(d>.5){
      const shallow=1-smooth((d-.5)/3.5),foam=clamp(1-abs(d-.56)*3);
      const tide=clamp(1-abs(d-1.85)*3)*24+grain*6;
      data[q]=13+50*shallow+113*foam+tide;
      data[q+1]=83+86*shallow+64*foam+tide;
      data[q+2]=108+61*shallow+54*foam+tide;
    }else{
      const h=sample(height,k,u,v),steep=sample(rise,k,u,v);
      const level=Math.round(h/interval);
      const line=level>0?clamp(1-abs(h-level*interval)/max(1,steep*.32)):0;
      const ink=grain*(12+sample(forest,k,u,v)*20)-line*(level%4?26:38);
      data[q]=sample(red,k,u,v)+ink;
      data[q+1]=sample(green,k,u,v)+ink;
      data[q+2]=sample(blue,k,u,v)+ink;
    }
    data[q+3]=255;
  }
  c.putImageData(image,0,0);
  // Reuse elevation and cover for lightweight, north-facing vector firs.
  const trees=new Path2D();
  for(let j=0;j<atlasSize;j+=12)for(let i=0;i<atlasSize;i+=12){
    const a=left+i,b=top+j;
    const u=i+3+floor(hash(a,b)*7),v=j+3+floor(hash(b,a)*7),k=(v+5)*s+u+5;
    if(forest[k]<.55||y[k]<5||y[k]>840)continue;
    for(const d of [-2,2]){
      const x=(left+u+5+d*.49)*m,z=(top+v+5-d*.2)*m;
      trees.moveTo(x,z+1.2*m);trees.lineTo(x,z-.8*m);
      for(const f of [-3,-1]){
        const tip=z+f*.5*m;
        trees.moveTo(x-.8*m,tip+m);trees.lineTo(x,tip);trees.lineTo(x+.8*m,tip+m);
      }
    }
  }
  // 64 × 114² RGBA pixels, under 4 MiB for an active course.
  if(tiles.size>=64)tiles.delete(tiles.keys().next().value);
  const tile={map,trees};
  tiles.set(key,tile);
  return tile;
}
function reliefLayer(c,x,z,w,h,scale,rotated,atlas=false,stream=null) {
  const half=rotated?hypot(w,h)*.51:w/2, height=rotated?half:h/2;
  // The atlas shades three pixels per sample. Round its grid step up to
  // reusable zoom levels (64, 96, 128, 192, …), bounding square maps too.
  let m;
  if(atlas){
    const step=max(1,max(w,h)/scale/280,Math.sqrt(w*h)/scale/180);
    const unit=2**(floor(Math.log2(step))-1);
    m=Math.ceil(step/unit)*unit;
  }else m=2**Math.ceil(Math.log2(max(1,2/scale,max(w,h)/scale/460)));
  const side=(atlas?atlasSize:size)*m;
  const l=floor((x-half/scale)/side),t=floor((z-height/scale)/side);
  const right=floor((x+half/scale)/side),bottom=floor((z+height/scale)/side);
  if(stream&&!atlas)return streamRelief(c,x,z,m,side,[x-half/scale,z-height/scale,x+half/scale,z+height/scale],stream);
  const trees=atlas&&m*scale<=9?new Path2D():null;
  for(let j=t;j<=bottom;j++)for(let i=l;i<=right;i++){
    const land=atlas?atlasTile(i,j,m):null;
    c.drawImage(land?land.map:tile(i,j,m),i*side-m,j*side-m,side+2*m,side+2*m);
    if(trees)trees.addPath(land.trees);
  }
  if(trees){
    c.strokeStyle="#103f3ca6";c.lineWidth=1.6/scale;c.lineJoin="round";c.stroke(trees);
  }
}
// Small cartographic symbols are drawn upright at every heading.
function symbols(c,xy,scale,x,z,w,h,atlas=false) {
  if(atlas)return;
  const step=2**Math.round(Math.log2(37/scale));
  const radius=hypot(w,h)/scale*.61;
  for(let i=floor((x-radius)/step);i<(x+radius)/step;i++)
    for(let j=floor((z-radius)/step);j<(z+radius)/step;j++){
      const a=(i+.12+.76*hash(i,j))*step,b=(j+.12+.76*hash(j,i))*step;
      const [X,Y]=xy({x:a,z:b});
      if(X<4||Y<4||X>w-4||Y>h-4)continue;
      const alt=terrain(a,b);
      if(alt<5 || alt>840)continue;
      const [wood,fields,sand]=cover(a,b,alt);
      if(wood>.47){
        for(const [dx,d,r] of [[-6,2,4.6],[4,-2,6]]){
          c.fillStyle="#164634ba";c.beginPath();
          c.moveTo(X+dx,Y+d-1.7*r);c.lineTo(X+dx+r,Y+d+r);c.lineTo(X+dx-r,Y+d+r);c.fill();
          c.fillStyle="#addbb95c";c.beginPath();c.moveTo(X+dx,Y+d-1.7*r);
          c.lineTo(X+dx-r,Y+d+r);c.lineTo(X+dx,Y+d+.4*r);c.fill();
        }
      }else if(sand>.7 && hash(i,-j)<.55){
        c.strokeStyle="#986f345c";c.lineWidth=1.6;
        for(let k=0;k<=4;k+=4){
          c.beginPath();c.moveTo(X-8,Y+k);c.quadraticCurveTo(X,Y-8+k,X+8,Y+k);c.stroke();
        }
      }else if(fields>.62 && hash(-i,j)<.45){
        c.strokeStyle="#65803f63";c.lineWidth=1.8;
        for(let d=-1;d<=1;d++){
          c.beginPath();c.moveTo(X-3+d*5,Y+6);c.lineTo(X+3+d*5,Y-6);c.stroke();
        }
      }
    }
}
function marker(c,x,y,angle,friend=false){
  c.save();c.translate(x,y);c.rotate(angle);
  c.beginPath();
  if(friend)c.arc(0,0,7,0,TAU);
  else{c.moveTo(0,-18);c.lineTo(13,12);c.lineTo(0,6);c.lineTo(-13,12);c.closePath();}
  c.shadowColor="#152d3a";c.shadowBlur=6;
  c.fillStyle=friend?"#6b41d3":"#f5491d";c.strokeStyle="white";c.lineWidth=3.5;
  c.fill();c.stroke();c.restore();
}
// Place a chevron on the right of each rider's actual road tangent. At
// passing distance widen that separation so the orange player stays clear.
export function roadArrows(others,dir,xy,rotation,[px,py],w,h,spacing=0){
  const arrows=[],clubs=new Set();
  function place(r){
    if(r.club&&clubs.has(r.club))return;
    const p=at(r),[mx,my]=xy(p);
    const angle=Math.atan2(p.fx,-p.fz)+rotation;
    const lane=(r.club?21:11)+20*smooth(1-hypot(mx-px,my-py)/42);
    const x=mx+Math.cos(angle)*lane,y=my+sin(angle)*lane;
    if(x< -14||x>w+14||y< -14||y>h+14)return;
    const radius=r.club?18:10.5;
    if(r.club&&!r.joined&&hypot(x-px,y-py)<radius+18)return;
    if(arrows.some(a=>hypot(a.x-x,a.y-y)<radius+(a.group?18:10.5)+spacing))return;
    arrows.push({x,y,angle,joined:r.joined,oncoming:r.dir!==dir,group:r.club?r:null});
    if(r.club)clubs.add(r.club);
  }
  // Show each wave once, preferring its captain. A group can still be
  // visible at the edge of the mini map after the captain has ridden off.
  for(const joined of [true,false]){
    for(const r of others)if(r.ambient&&!!r.joined===joined&&r.club&&r.captain)place(r);
    for(const r of others)if(r.ambient&&!!r.joined===joined&&!r.captain&&(joined||r.club))place(r);
  }
  for(const r of others)if(r.ambient&&!r.club&&!r.joined)place(r);
  return arrows;
}
// Bright variants of the team colours remain distinct over the relief.
const clubRing=r=>["","#53e4cd","#ba9aff","#ffd35a","#76b8ff","#ff7590"][r.kit]||"#fff";
function roadArrow(c,{x,y,angle,joined,oncoming,group}){
  c.save();c.translate(x,y);c.rotate(angle);
  if(group){
    c.beginPath();c.arc(0,0,15,0,TAU);c.fillStyle="#082637";c.fill();
    c.strokeStyle="#082637";c.lineWidth=6;c.stroke();
    c.strokeStyle=clubRing(group);c.lineWidth=3.5;c.stroke();
  }
  c.beginPath();
  const tip=dy=>{c.moveTo(-7,dy+4);c.lineTo(0,dy-4);c.lineTo(7,dy+4);};
  tip(joined?-5:0);
  if(joined)tip(5);
  if(!group){c.strokeStyle="#082637";c.lineWidth=10;c.stroke();}
  c.strokeStyle=joined?"#72ffbb":oncoming?"white":"#55dbff";
  c.lineWidth=5;c.stroke();c.restore();
}

// Leader labels sit on the verge, never over another pin, the rider or
// the HUD. Keep the chosen club first, then the closest visible groups.
// Obstacles are centre x/y and half width/height, all in canvas pixels.
export function clubLabels(arrows,player,obstacles,w,h,font,metric=true){
  const labels=[],seen=new Set();
  const distance=a=>hypot(a.x-player[0],a.y-player[1]);
  const groups=arrows.filter(a=>a.group).sort((a,b)=>
    Number(!!b.joined)-Number(!!a.joined)||distance(a)-distance(b));
  const rw=font*5.65,rh=font*1.39;
  const limit=clamp(floor(w*h/(rw*rh*40)),1,5);
  for(const a of groups){
    const {x,y,group:r}=a;
    if(labels.length>=limit)break;
    if(a.covered||seen.has(r.clubName)||x<0||y<0||x>w||y>h)continue;
    const sx=x<w/2?-1:1,sy=y<h/2?-1:1;
    const cx=clamp(x,rw+8,w-rw-8),cy=clamp(y,rh+8,h-rh-8);
    // If all four verges are busy, the joined club's card can replace
    // unselected arrows. Never displace a friend, control or the player.
    let slot,cost=Infinity;
    for(const gap of [26,54,88]){
      const choices=[[x+sx*(rw+gap),cy],[cx,y+sy*(rh+gap)],
        [x-sx*(rw+gap),cy],[cx,y-sy*(rh+gap)]];
      for(const [u,v] of choices){
        if(u<rw+8||u>w-rw-8||v<rh+8||v>h-rh-8)continue;
        let penalty=0;
        for(const [px,py,l,t,pin] of obstacles){
          if(abs(u-px)>=rw+l+5||abs(v-py)>=rh+t+5)continue;
          if(!a.joined||!pin||pin.joined){penalty=Infinity;break;}
          penalty+=pin.group?4:1;
        }
        if(penalty<cost){slot=[u,v];cost=penalty;}
        if(!cost)break;
      }
      if(!cost)break;
    }
    if(!slot)continue;
    const speed=Math.round(r.speed*(metric?3.6:3.6/1.609344))+(metric?" km/h":" mph");
    const eta=Number.isFinite(r.eta)&&r.eta>=0?r.eta<60?Math.ceil(r.eta)+" s":Math.round(r.eta/60)+" min":"";
    const next=r.edge===IMPORTED?r.exit==="Next lap"?"Lap":"Turn":"Fork";
    labels.push({pin:a,x:slot[0],y:slot[1],rw,rh,title:r.clubName+" · "+r.clubSize,
      detail:speed+(eta?" · "+next+" in "+eta:"")});
    if(cost)for(const [px,py,l,t,pin] of obstacles){
      if(pin&&abs(slot[0]-px)<rw+l+5&&abs(slot[1]-py)<rh+t+5)pin.covered=true;
    }
    obstacles.push([...slot,rw,rh]);seen.add(r.clubName);
  }
  return labels;
}

function mapClubs(canvas,c,arrows,player,occupied,font,view){
  const {width:w,height:h}=canvas;
  const holder=canvas.parentElement;
  if(holder?.matches(".al-hud,.ac-map")){
    const map=canvas.getBoundingClientRect(),s=w/map.width,t=h/map.height;
    for(const node of holder.querySelectorAll(".al-card,.al-map,.al-turn,.al-tools,.al-actions>div,.al-map-tools,.al-crowd,.al-racing,.al-target,.ac-map>button,.ac-map>.ac-draft")){
      const q=node.getBoundingClientRect();
      if(q.width&&q.height&&q.left<map.right&&q.right>map.left&&q.top<map.bottom&&q.bottom>map.top)
        occupied.push([(q.left-map.left+q.width/2)*s,(q.top-map.top+q.height/2)*t,q.width*s/2,q.height*t/2]);
    }
  }
  const labels=clubLabels(arrows,player,occupied,w,h,font,view.metric);
  const description=labels.map(({pin,title,detail})=>{
    const dir=["north","northeast","east","southeast","south","southwest","west","northwest"][wrap(Math.round(pin.angle*4/PI))];
    return title+" riders, "+dir+", "+detail+(pin.group.exit&&pin.group.edge!==IMPORTED?" towards "+pin.group.exit:"");
  }).join(". ");
  if(description){
    if(canvas.getAttribute("aria-description")!==description)canvas.setAttribute("aria-description",description);
  }
  else canvas.removeAttribute("aria-description");
  c.save();c.textAlign="center";c.textBaseline="middle";
  for(const {x,y,rw,rh,pin,title,detail} of labels){
    const accent=clubRing(pin.group);
    c.beginPath();c.moveTo(pin.x,pin.y);c.lineTo(x,y);
    c.strokeStyle="#082637";c.lineWidth=6;c.stroke();
    c.strokeStyle=accent;c.lineWidth=3;c.stroke();
    c.beginPath();c.roundRect(x-rw,y-rh,2*rw,2*rh,font*.7);
    c.fillStyle="#082637f5";c.fill();c.strokeStyle=accent;c.lineWidth=2.5;c.stroke();
    c.font="bold "+font+"px system-ui";c.fillStyle="white";
    c.fillText(title,x,y-font*.51,rw*2-12);
    c.font="600 "+font*.9+"px system-ui";c.fillStyle="#d0e7ed";
    c.fillText(detail,x,y+font*.55,rw*2-12);
  }
  c.restore();
}
// Mini maps move every telemetry tick. Reject whole sections before
// projecting the individual samples. 96 is a multiple of every map stride.
const mapBounds=new WeakMap();
function sections(road){
  if(mapBounds.has(road))return mapBounds.get(road);
  const boxes=[];
  for(let start=0;start<road.points.length;start+=96){
    const end=min(start+96,road.points.length);
    let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
    for(let j=start;j<end;j++){
      const {x,z}=road.points[j];
      l=min(l,x);r=max(r,x);t=min(t,z);b=max(b,z);
    }
    boxes.push({start,end,l,r,t,b});
  }
  mapBounds.set(road,boxes);
  return boxes;
}
// Replay rows identify the actual road and distance at that instant, even
// after reversing or taking a different branch. Never project a planned lap.
export function riddenPath(replay){
  const paths=[];
  let path,last,total=0,longest=0,main;
  for(const row of replay||[]){
    if(!Array.isArray(row))continue;
    const [time,edge,s,dir,,metres]=row;
    if(!Number.isInteger(edge)||!roads[edge]||!Number.isFinite(s)||!Number.isFinite(time))continue;
    const {x,z}=at({edge,s,dir});
    if(!Number.isFinite(x)||!Number.isFinite(z))continue;
    const gap=last?hypot(x-last.x,z-last.z):0;
    if(last&&gap<.01&&!row[10])continue;
    // Break the stroke after a relocation (e.g. joining another rider).
    const travelled=last?metres-last.metres:0;
    if(!last||row[10]||gap>(Number.isFinite(travelled)?max(0,travelled)*1.2:45*(time-last.time))+8){
      paths.push(path=[]);total=0;
    }else total+=gap;
    last={x,z,time,metres};path.push({x,z});
    if(total>longest){longest=total;main=path;}
  }
  if(!main)return null;
  // Activity thumbnails have a single stroke of at most 48 points. Keep
  // the longest continuous section, with the most significant bends first.
  const keep=[0,main.length-1];
  while(keep.length<48){
    let best=.0001,split,insert;
    for(let j=1;j<keep.length;j++){
      const a=main[keep[j-1]],b=main[keep[j]],dx=b.x-a.x,dz=b.z-a.z;
      for(let k=keep[j-1]+1;k<keep[j];k++){
        const x=main[k].x-a.x,z=main[k].z-a.z;
        const t=clamp((x*dx+z*dz)/(dx*dx+dz*dz||1));
        const d=(x-t*dx)**2+(z-t*dz)**2;
        if(d>best){best=d;split=k;insert=j;}
      }
    }
    if(split==null)break;
    keep.splice(insert,0,split);
  }
  function bounds(lines){
    let west=Infinity,east=-Infinity,north=Infinity,south=-Infinity;
    for(const line of lines)for(const {x,z} of line){
      west=min(west,x);east=max(east,x);north=min(north,z);south=max(south,z);
    }
    return {width:east-west,height:south-north,x:(east+west)/2,z:(north+south)/2};
  }
  const lines=paths.filter(line=>line.length>1);
  const {width,height,x,z}=bounds([main]),scale=88/max(width,height);
  const route=keep.flatMap(i=>[Math.round(50+(main[i].x-x)*scale),Math.round(50+(main[i].z-z)*scale)]);
  return {paths:lines,...bounds(lines),route};
}

function traceRide(c,xy,paths,w,h){
  c.fillStyle="#0922334d";c.fillRect(0,0,w,h);
  const pen=new Path2D();
  for(const path of paths){
    pen.moveTo(...xy(path[0]));
    for(const q of path)pen.lineTo(...xy(q));
  }
  c.strokeStyle="#073042";c.lineWidth=16;c.stroke(pen);
  c.strokeStyle="#61ffdb";c.lineWidth=9;c.stroke(pen);
  const start=xy(paths[0][0]),end=xy(paths.at(-1).at(-1));
  const dot=([x,y],colour,r)=>{
    c.beginPath();c.arc(x,y,r,0,TAU);c.fillStyle=colour;c.fill();
    c.lineWidth=4;c.strokeStyle="#112e43";c.stroke();
  };
  // On a closed loop the start stays visible as a ring around the finish.
  const loop=hypot(start[0]-end[0],start[1]-end[1])<32;
  dot(start,"#61ffdb",loop?26:16);
  dot(end,"white",16);
  c.fillStyle="#102b3f";
  for(const a of [0,PI]){
    c.beginPath();c.moveTo(...end);c.arc(...end,14,a,a+PI/2);c.fill();
  }
}

// A paired phone must not offer roads its host cannot enter.
const visibleRoad=(st,id)=>id<=IMPORTED||st.paths!==3&&(id!==VOLCANO||st.volcano!==false);

// Draw molten rock below roads and wayfinding. Cache the paths in metres
// so zoom, heading and camera motion never change the fissure positions.
let lavaPaths;
function lavaSurvey(){
  const seams=new Path2D(),heat=new Path2D(),cracks=new Path2D(),falls=new Path2D();
  const {x,z,flows}=volcano;
  // Cooled plates with yellow seams across the vent, sampled once at
  // two metres per pixel even when viewing the entire lake.
  const pool=document.createElement("canvas");
  pool.width=pool.height=180;
  const ctx=pool.getContext("2d"),img=ctx.createImageData(180,180);
  for(let j=0;j<180;j++)for(let i=0;i<180;i++){
    const k=(j*180+i)*4,r=hypot(i-90,j-90)+14*noise(i*.05,j*.05);
    const n=noise(i*.085,j*.085)+.27*noise(i*.21,j*.21)+.09*hash(i,j);
    const core=1-smooth(abs(n-.63)*7);
    img.data[k]=184+86*n+85*core;img.data[k+1]=22+64*n+137*core;
    img.data[k+2]=9+58*core;img.data[k+3]=255*(1-smooth((r-70)/13));
  }
  ctx.putImageData(img,0,0);
  for(let k=0;k<8;k++){
    const split=11+floor(11*hash(k,7)),side=k%2?1:-1;
    for(let j=0;j<=32+hash(k,3)*8;j++){
      // Match the eight lava channels in the terrain shader. Bright runs
      // break up as the surface cools on the lower flank.
      const r=140+j*17,phase=(r-280)*.012;
      const a=k*PI/4+.16+.043*sin(phase)+.024*sin(phase*2.7)+.036*(hash(k,j)-.5);
      const X=x+r*Math.cos(a),Z=z+r*sin(a);
      if(j>=split&&j<split+14){
        const b=a+side*(j-split)*.016;
        if(j===split)cracks.moveTo(X,Z);
        else cracks.lineTo(x+r*Math.cos(b),z+r*sin(b));
      }
      if(!j)seams.moveTo(X,Z);else seams.lineTo(X,Z);
      if(!j||noise(j*.16,k+3)<j/49)heat.moveTo(X,Z);else heat.lineTo(X,Z);
    }
  }
  for(const [a,b] of flows)for(let j=0;j<=112;j++){
    const p=at({edge:VOLCANO,s:mix(a,b,j/112),dir:1}),d=11+sin(j*.6)+4*hash(j,a);
    const X=p.x-d*p.fz,Z=p.z+d*p.fx;
    if(!j)falls.moveTo(X,Z);else falls.lineTo(X,Z);
  }
  for(const s of volcano.falls){
    const p=at({edge:VOLCANO,s,dir:1});
    falls.moveTo(p.x-12*p.fz,p.z+12*p.fx);
    falls.lineTo(p.x-23*p.fz,p.z+23*p.fx);
  }
  return {seams,heat,cracks,pool,falls};
}
function lavaLayer(c,units) {
  const {seams,heat,cracks,pool,falls}=lavaPaths??=lavaSurvey();
  const {x,z}=volcano;
  c.save();c.lineJoin=c.lineCap="round";
  const glow=c.createRadialGradient(x,z,0,x,z,385);
  glow.addColorStop(0,"#fff78e");glow.addColorStop(.29,"#ff6822");
  glow.addColorStop(.52,"#ff3604a0");glow.addColorStop(1,"#ff180000");
  c.fillStyle=glow;c.fillRect(x-385,z-385,770,770);
  const stroke=(path,width,ink)=>{c.lineWidth=width;c.strokeStyle=ink;c.stroke(path);};
  const fine=clamp(4,.55*units,1.75*units);
  stroke(cracks,fine*2,"#ff2e173c");stroke(cracks,fine,"#ff69339e");
  stroke(seams,fine*4.5,"#ff26082e");stroke(seams,fine*1.85,"#ff4216bf");
  stroke(heat,fine,"#ffcf66");
  c.drawImage(pool,x-180,z-180,360,360);
  if(units<10){
    stroke(falls,19,"#ff28005c");stroke(falls,9,"#ff3218");stroke(falls,3,"#ffcd53");
  }
  c.restore();
}

// Project only the structures in the visible road sections of the setup
// atlas. Their positions and dimensions follow landmarks() in alpine-scenery.
function atlasFeatures(c,st,xy,scale,ratio,w,h,level){
  const density=scale/ratio,imported=st.edge===IMPORTED;
  if(!level||density<.095)return;
  // A real GPX or offline Earth road has no surveyed building inventory.
  const source=roads[st.edge].source;
  if(imported&&!source?.continent&&!source?.key)return;
  const galleries=new Path2D(),decks=new Path2D(),rails=new Path2D(),lifts=new Path2D();
  const roofs=new Path2D(),towers=new Path2D(),shade=new Path2D();
  const [x,z]=xy({x:0,z:0}),pad=160*scale;
  const left=(-pad-x)/scale,right=(w+pad-x)/scale,top=(-pad-z)/scale,bottom=(h+pad-z)/scale;
  for(const road of imported?[roads[IMPORTED]]:publicRoads){
    const edge=road.id,bay=edge===16||edge===21;
    if(edge===VOLCANO||!visibleRoad(st,edge))continue; // Island spans are drawn at every zoom.
    const ski=road.source?.key||edge>=17&&edge<IMPORTED&&!bay||edge===30;
    let previous,strip;
    for(const box of sections(road)){
      if(box.l>right||box.r<left||box.t>bottom||box.b<top)continue;
      for(let i=max(1,box.start);i<box.end;i++){
        const a=road.points[i-1],b=road.points[i];
        if(a.x<left||a.x>right||a.z<top||a.z>bottom)continue;
        const tunnel=portal(edge,a.s)>0;
        if(tunnel||boardwalk(edge,a.s)||bay&&a.s<1094&&b.s>944){
          const path=tunnel?galleries:decks;
          if(previous!==a||strip!==path)path.moveTo(...xy(a));
          path.lineTo(...xy(b));previous=b;strip=path;
        }
        const crosses=s=>a.s<=s&&s<b.s;
        const rail=railwayNear(road,a.s);
        const lift=ski&&(crosses(155)||crosses(road.climb-240)||crosses(road.climb-1870))||
          edge===30&&[10590,16210,39940,46860].some(crosses);
        if(lift||crosses(rail)){
          const p=lift?a:at({edge,s:rail,dir:1}),span=lift?96:125,path=lift?lifts:rails;
          path.moveTo(...xy({x:p.x-p.fz*span,z:p.z+p.fx*span}));
          path.lineTo(...xy({x:p.x+p.fz*span,z:p.z-p.fx*span}));
        }
        if(density<.34||tunnel||a.s<130||road.length-a.s<130||cafeAt(edge,a.s,24))continue;
        const city=edge===1&&i%7===2&&a.s>155&&a.s<road.length-155;
        if(!city&&(i%4||!(imported?earthTown(road,a):village(edge,a.s))))continue;
        const side=edge===29||i%8===0||biomeAt(a.x,a.z,road)==="plains"?1:-1;
        // Same per-segment seed and setbacks as the 3D street.
        let seed=Math.imul(i,34171)^edge;
        const random=()=>((seed=Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
        if(!city&&random()<=.14)continue;
        const d=city?19+random()*11:side*13.5;
        if(city)random(); // Height precedes width in the tower geometry.
        const centre={x:a.x-a.fz*d,z:a.z+a.fx*d};
        if(terrain(centre.x,centre.z)<1)continue;
        const [u,v]=xy(centre),fx=a.fx*scale,fz=a.fz*scale;
        const l=city?6+random()*4:6,r=city?l:4,path=city?towers:roofs;
        path.moveTo(u-l*fx+r*fz,v-l*fz-r*fx);path.lineTo(u+l*fx+r*fz,v+l*fz-r*fx);
        path.lineTo(u+l*fx-r*fz,v+l*fz+r*fx);path.lineTo(u-l*fx-r*fz,v-l*fz+r*fx);
        path.closePath();
        if(!city&&density>.5){
          const t=fx>0?r:-r;
          shade.moveTo(u-l*fx,v-l*fz);shade.lineTo(u+l*fx,v+l*fz);
          shade.lineTo(u+l*fx-t*fz,v+l*fz+t*fx);shade.lineTo(u-l*fx-t*fz,v-l*fz+t*fx);
          shade.closePath();
        }
      }
    }
  }
  c.save();
  c.lineCap="butt";
  const stroke=(path,colour,width,dash=[])=>{
    c.setLineDash(dash.map(n=>n*ratio));c.lineWidth=width*ratio;c.strokeStyle=colour;c.stroke(path);
  };
  // The road strokes drawn next cover the middle, leaving a slim parapet
  // or a broken dark rim along the gallery walls.
  stroke(decks,"#4c4743ce",11);stroke(decks,"#f9dba7",9);
  stroke(galleries,"#e8e3da",10);stroke(galleries,"#263a45",11,[3.5,2.5]);
  stroke(rails,"#34454a",3);stroke(rails,"#f5eed9",1.6,[4,3]);
  stroke(lifts,"#33474dc2",1);stroke(lifts,"#293d43",3,[1,6]);
  for(const path of [roofs,towers]){
    c.fillStyle=path===roofs?"#da9974":"#96b1b8";c.fill(path);
    stroke(path,"#344448a8",.8);
  }
  c.fillStyle="#67413270";c.fill(shade);
  c.restore();
}

// Transport symbols share the projected road samples, even on the rotating
// mini map. Keep the caldera visible through the broken underground stroke.
function islandCrossings(c,xy,{decks,bore,picked,offset},scale,unit,width){
  c.save();c.lineCap="butt";
  function stroke(path,ink,size){
    c.strokeStyle=ink;c.lineWidth=size;c.stroke(path);
  }
  stroke(decks,"#122c3b",width+4*unit);
  stroke(decks,"#ddf9f9",width+2.3*unit);
  const bars=new Path2D();
  function bar(s){
    const p=at({edge:VOLCANO,s,dir:1});
    const d=(width*.5+3*unit)/scale;
    bars.moveTo(...xy({x:p.x+d*p.fz,z:p.z-d*p.fx}));
    bars.lineTo(...xy({x:p.x-d*p.fz,z:p.z+d*p.fx}));
  }
  if(scale*volcano.pylonOffset*2>unit*4.5){
    for(const [a,b] of volcano.bridges){
      bar((a+b)*.5-volcano.pylonOffset);bar((a+b)*.5+volcano.pylonOffset);
    }
    for(const s of volcano.tunnel)bar(s);
    stroke(bars,"#142936",3.2*unit);
    stroke(bars,"#fff3d6",1.5*unit);
  }
  stroke(bore,"#251c29bd",width*.86+unit);
  c.setLineDash([4*unit,2.5*unit]);
  c.lineDashOffset=offset*scale; // Anchor dashes when the moving map clips the approach.
  stroke(bore,picked?"#ffac52":"#fff3d6",width*.5);
  c.restore();
}

// A nice round interval in the rider's units. Limit the number of
// projections for very long tracks or repeated loops in one small area.
export function courseMarks(st,route,units,metric){
  const unit=metric?1000:1609.344;
  const {list,length}=route;
  const start=list.findIndex(r=>r.id===st.edge);
  if(start<0)return [];
  const offset=st.dir===1?st.s:list[start].length-st.s;
  const open=st.edge===IMPORTED&&!list[start].source.loop;
  const total=open?length-offset:length;
  const target=max(length/300,units*135)/unit;
  const base=10**floor(Math.log10(target));
  const step=base*(target>=7*base?10:target>=3*base?5:target>=1.5*base?2:1);
  const marks=[];
  let index=start,begin=-offset;
  for(let i=1;i*step*unit<total;i++){
    const distance=i*step*unit;
    while(distance>begin+list[index].length){
      begin+=list[index].length;
      index=(index+1)%list.length;
    }
    const r=list[index],s=st.dir===1?distance-begin:r.length-distance+begin;
    const text=metric&&distance<1000?Math.round(distance)+" m":Number((i*step).toFixed(3))+(metric?" km":" mi");
    marks.push({point:at({edge:r.id,s,dir:st.dir}),text,distance});
  }
  return marks;
}

// Setup only. Keep the route, direction cues and pin labels clear of one
// another. Use the installed road geometry, including private local tracks.
function routeAtlas(c,st,view,xy,paths,samples,ratio,w,h) {
  const road=roads[st.edge],source=road.source;
  const imported=st.edge===IMPORTED;
  const start=at(st),finish=imported&&!source.loop?road.points.at(st.dir>0?-1:0):null;
  const startXY=xy(start),endXY=finish&&xy(finish);
  const spots=[[...startXY,16,16]];
  if(endXY)spots.push([...endXY,16,16]);
  if(view.probe)spots.push([...xy(view.probe),10,10]);
  // Text and symbols use CSS pixel dimensions, independent of the backing store.
  const clear=(x,y,a,b)=>x>a*ratio&&x<w-a*ratio&&y>b*ratio&&y<h-b*ratio&&
    spots.every(([u,v,s,t])=>abs(u-x)>(s+a)*ratio||abs(v-y)>(t+b)*ratio);
  const stroke=(p,color,size)=>{
    c.strokeStyle=color;c.lineWidth=size*ratio;c.stroke(p);
  };
  c.save();
  stroke(paths[0],"#17393965",2.7);
  stroke(paths[0],"#fff9dcaf",1.35);
  stroke(paths[1],"#122c37db",7);
  stroke(paths[1],"#fff4ce",5.2);
  stroke(paths[1],"#ff902e",3.7);
  // Screen-spaced samples are drawn from the visible path only. Even a
  // 500 km import at full zoom never needs a second pass over the track.
  const arrows=[];
  for(const [x,y,q] of samples){
    if(!clear(x,y,8,8)||arrows.some(([u,v])=>hypot(x-u,y-v)<90*ratio))continue;
    arrows.push([x,y]);
    c.save();c.translate(x,y);c.rotate(Math.atan2(st.dir*q.fx,-st.dir*q.fz));c.scale(ratio,ratio);
    c.beginPath();c.moveTo(-3.2,1.7);c.lineTo(0,-2);c.lineTo(3.2,1.7);
    c.strokeStyle="#642c0c";c.lineWidth=3.6;c.stroke();
    c.strokeStyle="#fff";c.lineWidth=1.9;c.stroke();c.restore();
  }
  for(const [x,y] of samples)spots.push([x,y,6,6]);
  c.textBaseline="middle";c.textAlign="center";
  c.font="bold "+11.5*ratio+"px system-ui";
  function label(q,text,kind="place"){
    const pin=kind==="pin",distance=kind==="distance",peak=kind==="volcano",lava=kind==="lava";
    const [x,y]=xy(q);
    if(x<0||x>w||y<0||y>h)return;
    const a=c.measureText(text).width/(2*ratio)+(distance||lava?4:7),b=distance||lava?8:10;
    const d=pin?19:10,e=pin?29:20;
    if(distance&&(hypot(x-startXY[0],y-startXY[1])<21*ratio||endXY&&hypot(x-endXY[0],y-endXY[1])<21*ratio))return;
    // Try the rim, then the lake just beyond the north flank when the
    // selected circuit leaves too little room between its two hairpins.
    const offsets=peak?[[0,-max(23,260/view.units+13)],[0,-max(36,340/view.units+14)],
      [0,-1240/view.units-16],[a+1150/view.units+10,0]]:
      [[a+d,0],[-a-d,0],[0,-e],[0,e],[a+d,-18],[-a-d,-18],[a+d,18],[-a-d,18],[a+32,0],[-a-32,0]];
    if(pin&&!imported)offsets.push([a+d,15],[-a-d,15]);
    if(lava)offsets.push([0,26],[0,-26],[a+10,28],[-a-10,28]);
    for(const [dx,dy] of offsets){
      const u=x+dx*ratio,v=y+dy*ratio;
      if(!clear(u,v,a,b))continue;
      spots.push([u,v,a+9,b+6]);
      if(distance){
        c.beginPath();c.moveTo(x,y);c.lineTo(u,v);
        c.lineWidth=1.1*ratio;c.strokeStyle="#14354c";c.stroke();
        c.beginPath();c.arc(x,y,2.6*ratio,0,TAU);c.fillStyle="#fffcdd";c.fill();c.stroke();
      }
      if(pin||distance){
        c.beginPath();c.roundRect(u-a*ratio,v-b*ratio,2*a*ratio,2*b*ratio,b*ratio);
        c.fillStyle=distance?"#fff9e8f2":"#082339e8";c.fill();
        if(distance){c.lineWidth=ratio;c.strokeStyle="#0c284d87";c.stroke();}
      }else{
        c.lineWidth=3*ratio;c.strokeStyle=lava?"#461619de":"#153530bf";c.strokeText(text,u,v);
      }
      c.fillStyle=distance?"#08283c":peak||lava?"#fff0cb":"#fff";c.fillText(text,u,v);
      return true;
    }
  }
  function pin(q,end=false){
    const [x,y]=xy(q);
    if(x<0||x>w||y<0||y>h)return;
    c.save();c.translate(x,y);c.scale(ratio,ratio);
    c.beginPath();c.arc(0,0,10,0,TAU);c.fillStyle="#082339";c.fill();
    c.beginPath();c.arc(0,0,7.2,0,TAU);c.fillStyle=end?"white":"#54ffd0";c.fill();
    if(end){
      c.clip();c.fillStyle="#092638";
      for(let i=-2;i<2;i++)for(let j=-2;j<2;j++)if((i+j)%2===0)c.fillRect(i*4,j*4,4,4);
    }else{
      c.beginPath();c.arc(0,0,3,0,TAU);c.fillStyle="#093544";c.fill();
    }
    c.restore();
    const height=source?.key?(" · "+Math.round(view.metric?q.y:q.y*3.28084)+(view.metric?" m":" ft")):"";
    label(q,(end?"Finish":"Start")+height,"pin");
  }
  const island=!imported&&visibleRoad(st,VOLCANO)&&view.units<65;
  if(island){
    spots.push([...xy(volcano),9,9]);
    for(const [a,b] of volcano.bridges)spots.push([...xy(at({edge:VOLCANO,s:(a+b)*.5,dir:1})),10,10]);
  }
  pin(start);
  if(endXY&&hypot(startXY[0]-endXY[0],startXY[1]-endXY[1])>22*ratio)pin(finish,true);
  if(island)label(volcano,roads[VOLCANO].name,"volcano");
  if(island&&view.units<17)volcano.flows.forEach(([a,b],i)=>{
    const p=at({edge:VOLCANO,s:(a+b)/2,dir:1}),d=max(14,15*view.units);
    c.save();c.font="bold "+10.5*ratio+"px system-ui";
    let site;
    for(const side of [d,-d]){
      const spot={x:p.x-p.fz*side,z:p.z+p.fx*side},point=xy(spot);
      if(!clear(...point,5,5))continue;
      site??=point;
      if(label(spot,volcano.flowNames[i],"lava")){site=point;break;}
    }
    c.restore();
    if(!site)return;
    // Keep the map key attached to its roadside location, even when the
    // only room for a label is out over the lake.
    const [x,y]=site,[u,v]=xy(p);
    c.beginPath();c.moveTo(x,y);c.lineTo(u,v);
    c.lineWidth=2.4*ratio;c.strokeStyle="#512017";c.stroke();
    c.lineWidth=ratio;c.strokeStyle="#ffe58f";c.stroke();
    c.beginPath();c.arc(x,y,4*ratio,0,TAU);c.lineWidth=2*ratio;c.strokeStyle="#4a1910";c.stroke();
    c.fillStyle="#ff5021";c.fill();
    c.beginPath();c.arc(x,y,2*ratio,0,TAU);c.fillStyle="#fff5a0";c.fill();
    spots.push([x,y,5,5]);
  });
  const area=source?.continent||source?.earth;
  const summitName=(name,point)=>point.y>=190?
    name+" · "+Math.round(view.metric?point.y:point.y*3.28084)+(view.metric?" m":" ft"):name;
  if(view.route){
    for(const r of view.route.list)if(r.id>=8&&r.id!==IMPORTED&&r.id!==VOLCANO){
      const top=at({edge:r.id,s:r.climb||r.length/2,dir:1});
      label(top,summitName(r.name,top));
    }
    for(const peak of area?.climbs||[])label(peak,summitName(peak.name,peak));
    c.save();c.font="bold "+10*ratio+"px system-ui";
    for(const mark of courseMarks(st,view.route,view.units,view.metric))label(mark.point,mark.text,"distance");
    c.restore();
  }
  if(imported){
    for(const town of area?.towns||[])label(town,town.name);
  }else{
    for(const lake of [{x:1020,z:-1570},{x:1650,z:-500}]){
      if(!clear(...xy(lake),39,12))continue;
      const [x,y]=xy(lake);
      spots.push([x,y,45,15]);
      c.save();
      c.font="italic 600 "+12*ratio+"px system-ui";
      c.lineWidth=2.5*ratio;c.strokeStyle="#123c52c4";c.strokeText("Lago Alba",x,y);
      c.fillStyle="#bbf5ff";c.fillText("Lago Alba",x,y);c.restore();break;
    }
    for(const cafe of cafes)if(visibleRoad(st,cafe.edge))label(at({...cafe,dir:1}),cafe.name);
    if(view.level)for(const r of publicRoads.slice(0,8))label(at({edge:r.id,s:r.length/2,dir:1}),r.name);
  }
  if(view.probe){
    c.beginPath();c.arc(...xy(view.probe),6*ratio,0,TAU);
    c.fillStyle="#022b4f";c.fill();c.strokeStyle="white";c.lineWidth=2*ratio;c.stroke();
  }
  c.restore();
}

// Setup-only numbered pins pair the map with the accessible live roster.
function setupFriendPins(c,others,xy,ratio,w,h){
  const occupied=[];
  for(const r of [...others].sort((a,b)=>Number(b.selected)-Number(a.selected))){
    if(!r.friendPin)continue;
    const q=at(r),[x,y]=xy(q),d=13*ratio;
    if(x<0||x>w||y<0||y>h)continue;
    const slots=[[0,-23],[23,0],[-23,0],[0,23],[24,-24],[-24,-24],[24,24],[-24,24],[0,-48],[48,0],[-48,0],[0,48]];
    const [cx,cy]=slots.map(([u,v])=>[x+u*ratio,y+v*ratio]).find(([u,v])=>u>=d&&u<=w-d&&v>=d&&v<=h-d&&
      occupied.every(([a,b])=>hypot(u-a,v-b)>2*d))||[clamp(x,d,w-d),clamp(y,d,h-d)];
    occupied.push([cx,cy]);
    c.save();
    const ink=r.stale?"#d1dbe0":r.selected?"#a7e8ff":"#71efd4";
    c.beginPath();c.moveTo(x,y);c.lineTo(cx,cy);c.strokeStyle="#082538";c.lineWidth=4*ratio;c.stroke();
    c.strokeStyle=ink;c.lineWidth=2*ratio;c.stroke();
    c.beginPath();c.arc(x,y,3*ratio,0,TAU);c.fillStyle=ink;c.fill();
    c.beginPath();c.arc(cx,cy,11*ratio,0,TAU);c.fillStyle="#082538";c.fill();
    c.lineWidth=(r.selected?3:2)*ratio;c.stroke();
    c.fillStyle=ink;c.font="bold "+12*ratio+"px system-ui";c.textAlign="center";c.textBaseline="middle";
    c.fillText(r.friendPin,cx,cy);
    c.restore();
  }
}

export function drawMap(canvas,st,others,mode="mini",view={}) {
  const trail=view.trail,mini=mode==="mini",preview=mode==="preview",full=!mini&&!preview&&!trail;
  const p=at(st),level=view.level||0;
  if(full){
    const dpi=min(2,1400/max(canvas.clientWidth,canvas.clientHeight));
    const w=Math.round(canvas.clientWidth*dpi),h=Math.round(canvas.clientHeight*dpi);
    if(w && h && (w!==canvas.width || h!==canvas.height)){canvas.width=w;canvas.height=h;}
  }
  const c=canvas.getContext("2d"),w=canvas.width,h=canvas.height;
  // The high passes extend into the outermost ridge.
  const bounds=st.edge===IMPORTED?grid(roads[IMPORTED]):null;
  const atlas=full&&!!view.fit,ratio=full?w/canvas.clientWidth:1;
  const scale=atlas?view.fit*ratio*2**level:trail?min((w-112)/max(.01,trail.width),(h-96)/max(.01,trail.height),70):
    mini?w/550:bounds?min(w/max(250,bounds.w+80),h/max(250,bounds.h+80))*(view.theatre?.64:.88)*2**level:preview?min(w,h)/50500:min(w/50500,h/43000)*2**level;
  const heading=Math.atan2(p.fx,-p.fz),rotation=mini?-heading:0;
  const x=mini?p.x+p.fx*62:trail?.x??view.x??(level?p.x:bounds?.x||0),z=mini?p.z+p.fz*62:trail?.z??view.z??(level?p.z:bounds?.z||0);
  if(bounds){view.originX=bounds.x;view.originZ=bounds.z;}
  const s=scale*sin(rotation),u=scale*Math.cos(rotation);
  const xy=q=>[w/2+(q.x-x)*u-(q.z-z)*s,h/2+(q.z-z)*u+(q.x-x)*s];
  if(full)view.units=canvas.width/canvas.clientWidth/scale;
  c.save();c.translate(w/2,h/2);c.rotate(rotation);c.scale(scale,scale);c.translate(-x,-z);
  reliefLayer(c,x,z,w,h,scale,mini,atlas,mini&&view.stream);
  if(!bounds&&!preview&&visibleRoad(st,VOLCANO)&&scale>=.015*ratio&&
    hypot(x-volcano.x,z-volcano.z)<1240+hypot(w,h)*.5/scale)lavaLayer(c,ratio/scale);
  c.restore();
  if(!preview)symbols(c,xy,scale,x,z,w,h,atlas);
  if(atlas)atlasFeatures(c,st,xy,scale,ratio,w,h,level);
  const next=fork(st),paths=[new Path2D(),new Path2D()];
  const samples=atlas?[]:null;
  const radius=hypot(w,h)/scale*.55+60;
  const width=trail?6:mini?10:preview?1.7:clamp(4+level*1.6,4,14);
  let crossings;
  for(const r of bounds?[roads[IMPORTED]]:publicRoads){
    if(!visibleRoad(st,r.id))continue;
    const picked=trail?false:bounds?true:mini||st.name==="free"?r.id===st.edge||r.id===roadId(next.i,next.choice):
      branch(circuits[st.name],r.id%8)===roadPick(r.id);
    const path=paths[Number(picked)],stride=scale<.05?6:scale<.2?3:1;
    const island=r.id===VOLCANO&&!preview&&scale>=.015*ratio;
    let pen=false,prior,strip;
    for(const box of sections(r)){
      if(box.l>x+radius||box.r<x-radius||box.t>z+radius||box.b<z-radius){pen=false;continue;}
      for(let i=box.start;i<box.end;i+=stride){
        const q=r.points[i];
        if(abs(q.x-x)>radius||abs(q.z-z)>radius){pen=false;continue;}
        const point=xy(q);
        if(island){
          if(!crossings)crossings={picked,decks:new Path2D(),bore:new Path2D(),offset:0};
          const section=volcanoBridge(q.s)?crossings.decks:portal(VOLCANO,q.s)?crossings.bore:null;
          if(section&&pen){
            if(section!==strip){
              section.moveTo(...prior);
              if(section===crossings.bore)crossings.offset=r.points[i-stride].s;
            }
            section.lineTo(...point);
          }
          prior=point;strip=pen?section:null;
          if(section===crossings.bore)pen=false;
        }
        if(pen)path.lineTo(...point);else path.moveTo(...point);
        if(samples&&picked){
          const [px,py]=point,last=samples.at(-1);
          if(px>=0&&px<=w&&py>=0&&py<=h&&(!last||hypot(px-last[0],py-last[1])>=6*ratio))
            samples.push([px,py,q]);
        }
        pen=true;
      }
    }
    if(pen)path.lineTo(...xy(r.points.at(-1)));
  }
  c.lineCap="round";c.lineJoin="round";
  if(crossings)islandCrossings(c,xy,crossings,scale,ratio,atlas?(crossings.picked?7:2.7)*ratio:width+3);
  if(atlas){
    routeAtlas(c,st,view,xy,paths,samples,ratio,w,h);
    if(others.some(r=>r.friendPin))setupFriendPins(c,others,xy,ratio,w,h);
    return;
  }
  for(const k of [0,1]){
    c.strokeStyle=k?"#91401c":"#354331cf";c.lineWidth=width+(preview?1.6:3);c.stroke(paths[k]);
    c.strokeStyle=k?"#ff902e":"#fff8e8";c.lineWidth=width;c.stroke(paths[k]);
  }
  if(trail)return traceRide(c,xy,trail.paths,w,h);
  const player=xy(p);
  // Spread out a busy field on the atlas. Zooming in reveals individual
  // wheels, while the cycling mini map always has the full resolution.
  const spacing=full&&level<2&&others.some(r=>r.club)?(2-level)*8:0;
  const arrows=others.some(r=>r.ambient)?roadArrows(others,st.dir,xy,rotation,player,w,h,spacing):[];
  if(full&&bounds){
    for(const p of [roads[IMPORTED].points[0],roads[IMPORTED].points.at(-1)]){
      c.beginPath();c.arc(...xy(p),9,0,TAU);c.fillStyle="#172135";c.fill();c.strokeStyle="white";c.lineWidth=3;c.stroke();
    }
  }
  const earth=bounds&&(roads[IMPORTED].source.continent||roads[IMPORTED].source.earth);
  const occupied=full?[[...player,21,21],...arrows.map(a=>[a.x,a.y,a.group?18:12,a.group?18:12,a])]:null;
  const font=clamp(max(w,h)*.017,21,26);
  if(full&&arrows.some(a=>a.group)){
    for(const r of others)if(!r.ambient)occupied.push([...xy(at(r)),12,12]);
    if(!bounds&&level)for(const stop of cafes)occupied.push([...xy(at({...stop,dir:1})),17,17]);
    if(view.probe)occupied.push([...xy(view.probe),14,14]);
    mapClubs(canvas,c,arrows,player,occupied,font,view);
  }else if(canvas.hasAttribute?.("aria-description"))canvas.removeAttribute("aria-description");
  if(full&&(!bounds||earth)){
    function label(text,q,priority=false){
      const [X,Y]=xy(q);
      c.font="bold "+font+"px system-ui";
      const width=c.measureText(text).width*.5+8;
      if(X<width||X>w-width||Y<font||Y>h-font||
          occupied.some(([a,b,r,t])=>abs(X-a)<width+r && abs(Y-b)<font+t))return;
      occupied.push([X,Y,width,font*.65]);c.textAlign="center";c.textBaseline="middle";
      c.strokeStyle="#142e32ce";c.lineWidth=5;c.strokeText(text,X,Y);
      c.fillStyle=priority?"#fff2c0":"white";c.fillText(text,X,Y);
    }
    if(earth){
      for(const town of earth.towns||[])label(town.name,town,earth.fork?.names?.includes(town.name));
      for(const peak of earth.climbs||[])label(peak.name,peak,true);
    }else{
    if(level>=2)for(const cafe of cafes){
      if(!visibleRoad(st,cafe.edge))continue;
      const p=at({...cafe,dir:1});
      label(cafe.name,{x:p.x,z:p.z-36/scale},true);
    }
    label("LAGO ALBA",{x:1020,z:-1570},true);
    if(visibleRoad(st,VOLCANO)&&level)label(roads[VOLCANO].name,{x:volcano.x,z:volcano.z-36/scale},true);
    if(visibleRoad(st,VOLCANO)&&view.units<10)volcano.flows.forEach(([a,b],i)=>{
      const p=at({edge:VOLCANO,s:(a+b)*.5,dir:1});
      label(volcano.flowNames[i],{x:p.x,z:p.z-36/scale},true);
    });
    for(const r of publicRoads.slice(8).sort((a,b)=>Number(b.id===st.edge)-Number(a.id===st.edge))){
      if(r.id===VOLCANO||!visibleRoad(st,r.id))continue;
      const peak=r.points.find(p=>p.s===r.climb);
      if(r.id===16||r.id===21||r.id>24&&r.peak<190){label(r.name,peak,true);continue;}
      const [px,py]=xy(peak);
      if(!occupied.some(([a,b,r,t])=>abs(px-a)<r+12 && abs(py-b)<t+12)){
        c.beginPath();c.moveTo(px,py-12);c.lineTo(px+10,py+6);c.lineTo(px-10,py+6);c.closePath();
        c.fillStyle="#243f40";c.strokeStyle="#ffefbc";c.lineWidth=3;c.stroke();c.fill();
      }
      label(r.name,{x:peak.x,z:peak.z-31/scale},true);
    }
    if(level)for(const r of roads.slice(0,8))label(r.name,r.points[300]);
    label("Dune flats",{x:-1280,z:-3290});
    label("Alba fields",{x:1300,z:3910});
    label("West woods",{x:-4200,z:-610});
    }
  }
  if(!bounds&&!preview&&(mini||level>=1))for(const cafe of cafes){
    if(!visibleRoad(st,cafe.edge))continue;
    const q=at({...cafe,dir:1}),[mx,my]=xy(q);
    // A visible pin can still have its anchor just outside the viewport.
    const pad=mini?76:16;
    if(mx< -pad||my< -pad||mx>w+pad||my>h+pad)continue;
    let cx=mx,cy=my;
    // Keep the café pin on its own verge, clear of both passing lanes.
    if(mini){
      const d=cafe.side*(40+20*smooth(1-hypot(mx-player[0],my-player[1])/58));
      const angle=Math.atan2(q.fx,-q.fz)+rotation;
      cx+=d*Math.cos(angle);cy+=d*sin(angle);
      c.beginPath();c.moveTo(mx,my);c.lineTo(cx,cy);
      c.strokeStyle="#15333c";c.lineWidth=3;c.stroke();
    }
    c.save();c.translate(cx,cy);
    c.beginPath();c.arc(0,0,15,0,TAU);c.fillStyle="#15333c";c.fill();
    c.lineWidth=2;c.strokeStyle="#90ffd9";c.stroke();
    c.beginPath();c.arc(5,-1,4,-1.57,1.57);c.stroke();
    c.fillStyle="#90ffd9";c.fillRect(-7,-5,12,9);c.fillRect(-8,6,16,1.75);c.restore();
  }
  for(const arrow of arrows)if(!arrow.covered)roadArrow(c,arrow);
  for(const r of others)if(!r.ambient&&!r.friendPin)marker(c,...xy(at(r)),0,true);
  marker(c,...player,heading+rotation);
  if(others.some(r=>r.friendPin))setupFriendPins(c,others,xy,ratio,w,h);
  if(full && view.probe){
    const [x,y]=xy(view.probe);
    c.beginPath();c.arc(x,y,11,0,TAU);c.fillStyle="#112f46";c.fill();
    c.strokeStyle="#fff";c.lineWidth=4;c.stroke();
    c.beginPath();c.arc(x,y,5,0,TAU);c.fillStyle="#65ffce";c.fill();
  }
  if(mini){
    c.save();c.translate(32,33);c.rotate(rotation);
    c.beginPath();c.arc(0,0,22,0,TAU);c.fillStyle="#132f3ebf";c.fill();
    c.beginPath();c.moveTo(0,-18);c.lineTo(9,4);c.lineTo(0,0);c.lineTo(-9,4);c.fillStyle="#fff6eb";c.fill();
    c.beginPath();c.moveTo(0,15);c.lineTo(9,4);c.lineTo(0,0);c.lineTo(-9,4);c.fillStyle="#fa763e";c.fill();
    c.restore();
  }
}

// This renderer shares the post-ride terrain, road and trace layers. Do not
// replace another recorder's current imported world just to draw history.
export function drawSavedAstraMap(canvas,trail,edge){
  if(roads[IMPORTED]||edge===IMPORTED||!roads[edge]||!canvas.getContext("2d"))return false;
  drawMap(canvas,{edge,s:0,dir:1,name:"free"},[],"review",{trail});
  return true;
}
