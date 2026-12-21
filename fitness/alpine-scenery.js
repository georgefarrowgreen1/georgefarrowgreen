// Static detail lives in the same streamed tiles as the road. All positions
// are in metres, including the gallery clearance and the marina waterline.
import {at,publicRoads,fork,portal,cascades,village,crowds,roads,TAU,PI,boardwalk,IMPORTED,wrap,turnBearing,turnAngles,VOLCANO,volcano,volcanoBridge,smooth,mix,isLavaPass,chamber} from "./alpine-course.js";
export {boardwalk};
import {cover,biomeAt,railwayNear,cafeAt,earthTown,earthCrossing,inWater,roadLift} from "./alpine-land.js";
const {sin,cos,abs,floor,hypot,min,max}=Math;
const UP=[0,1,0],timber=[.429,.287,.171],pale=[.91,.85,.728],metal=[.146,.19,.223];
// A banked bend pivots on its inside edge. Beyond the outside edge the
// shoulder eases back down to the ground over a few metres. A widened
// inside edge (see road() in alpine-course.js) moves the pivot with it.
export const camber=(bank,offset,widen=0)=>{
  if(!bank)return 0;
  const side=offset*Math.sign(bank),inner=4.5+(widen*bank<0?Math.abs(widen):0);
  const over=side-4.5,ease=over>0?Math.max(0,1-over/5.5):1;
  return Math.abs(bank)*(Math.max(-inner,Math.min(4.5,side))+inner)*ease*ease*(3-2*ease);
};
// Tight bends are wider on the inside. The lanes share the extra width and
// everything at or beyond the edge (verge, rails, posts) moves out with it.
export const spread=(widen,offset)=>!widen||offset*widen<=0?offset:
  offset+widen*Math.min(1,Math.abs(offset)/4.5);
export const pointAt=(p,rise,offset)=>{
  const o=spread(p.widen,offset);
  return [p.x-p.fz*o,p.y+rise+camber(p.bank,o,p.widen),p.z+p.fx*o];
};
export function plant(m,x,y,z,h,index,tint,width=h*.5) {
  const top=index<4?0:index<8?.5:.75,span=index<4?.5:.25;
  const bend=min(1,max(.26,h*.16));
  for(const [u,v] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]])
    m.vertex([x,y+v*h,z],[(u-.5)*width,v*bend,0],tint,(index%4+.009+.982*u)*.25,top+span*(.009+.982*(1-v)),6);
}

// Each frond arches towards its tip, with torn leaflets and a lit midrib.
function palm(m,x,y,z,h,rng){
  const lean=rng()-.5,base=[x,y-.46,z];
  let stem=base;
  for(let i=1;i<=4;i++){
    const t=i*.25,q=[x+lean*h*.28*t*t,y+h*t,z+t*.3];
    m.tube(stem,q,.23-.1*t,.22-.1*t,i%2?timber:[.352,.234,.142],5);
    stem=q;
  }
  for(let j=0;j<16;j++){
    const a=j*2.4,dx=cos(a),dz=sin(a),l=(2+rng()*2.1)*min(1,h/10);
    const drop=j/16+.4*rng(),hue=.75+rng()*.45;
    const tip=(f,w)=>[stem[0]+f*dx*l-w*dz,stem[1]+l*f*(1.08-drop*.39-f*(.55+drop*.72))-abs(w)*.44,stem[2]+f*dz*l+w*dx];
    const color=[.2*hue,.388*hue,.076*hue],shade=[.119*hue,.26*hue,.064*hue];
    for(let k=0;k<5;k++){
      const t=k*.2,w=.105+.52*sin((t+.1)*PI);
      m.quad(tip(t,0),tip(t+.23,0),tip(t+.25,w*.43),tip(t+.035,w),color,[dx*.42,.87,dz*.42]);
      m.quad(tip(t,0),tip(t+.23,0),tip(t+.25,-w*.63),tip(t+.035,-w),shade,UP);
    }
  }
}

// A weathered rail with two beams. Both endpoints use the local road tangent
// so neighbouring segments join, including through bends.
function fence(m,a,b,side){
  const at=(p,h)=>pointAt(p,h,side*5.62);
  const n=[a.fz*side,0,-a.fx*side];
  for(const h of [.34,.78]){
    m.quad(at(a,h),at(b,h),at(b,h+.124),at(a,h+.124),timber,n);
    m.quad(at(a,h+.124),at(b,h+.124),pointAt(b,h+.124,side*5.72),pointAt(a,h+.124,side*5.72),[.652,.485,.32],UP);
  }
  m.tube(at(a,-.4),at(a,1.02),.09,.081,[.321,.217,.127],5);
}

// Galvanised W-beam. Each fold uses exactly the road section endpoints
// shared by the neighbouring tile. The inner ridge stays outside 4.41 m.
const zinc=[.56,.603,.618],under=[.295,.327,.35],lip=[.79,.818,.824];
const folded=[[.402,4.502,under],[.47,4.43,zinc],[.55,4.502,under],
              [.632,4.43,zinc],[.704,4.502,lip],[.71,4.58]];
const plain=[[.402,4.46,zinc],[.704,4.46,lip],[.71,4.58]];
export function guardRail(m,{a,b,i,joint},side,economy){
  if(joint?.shared)return;
  const folds=economy?plain:folded,fx=(a.fx+b.fx)*.5,fz=(a.fz+b.fz)*.5;
  // A GPS kink or doubled-back span can fold a wide offset back onto
  // the road. Leave the opening clear instead of bridging the corner.
  if(fx*fx+fz*fz<.945)return;
  const grade=(a.grade+b.grade)*.5;
  let left=pointAt(a,folds[0][0],folds[0][1]*side),right=pointAt(b,folds[0][0],folds[0][1]*side);
  if((right[0]-left[0])*fx+(right[2]-left[2])*fz<.25)return;
  for(let j=1;j<folds.length;j++){
    const [h,r]=folds[j],[y,d,c]=folds[j-1],dh=h-y,dr=r-d;
    const l=pointAt(a,h,r*side),q=pointAt(b,h,r*side);
    // The top faces catch the sky, while the recesses face the road.
    const x=side*fz*dh-grade*fx*dr,z=-side*fx*dh-grade*fz*dr;
    const len=hypot(x,dr,z);
    m.quad(left,right,q,l,c,[x/len,dr/len,z/len]);
    left=l;right=q;
  }
  // A rolled steel upright has a flange and a web. Two thin plates are
  // enough to provide both silhouettes behind each four-metre beam.
  // Measured from the banked, widened edge, so each post stays under its beam.
  const pt=(u,h,d)=>{const q=pointAt(a,h,d*side);return [q[0]+a.fx*u,q[1],q[2]+a.fz*u];};
  const face=[a.fz*side,0,-a.fx*side],along=[a.fx,0,a.fz];
  m.quad(pt(-.07,-.56,4.51),pt(.07,-.56,4.51),pt(.07,.707,4.51),pt(-.07,.707,4.51),under,face);
  m.quad(pt(0,-.56,4.51),pt(0,-.56,4.63),pt(0,.707,4.63),pt(0,.707,4.51),metal,along);
  if(i%6===0){
    // An amber retroreflector faces both approaches. Use the gallery's
    // existing night material, with no lights or additional draw calls.
    const panel=(u,h,w,top,c,k)=>m.quad(pt(u,h,4.53-w),pt(u,h,4.53+w),
      pt(u,top,4.53+w),pt(u,top,4.53-w),c,u<0?[-a.fx,0,-a.fz]:along,k);
    panel(0,.695,.077,.84,metal,0);
    for(const u of [-.006,.006])panel(u,.747,.057,.821,[.735,.326,.035],23);
  }
}

// Open-sided avalanche galleries high on the passes. Narrow skylights
// alternate with curved stone vaults, with the valley visible on both sides.
function gallery(m,a,b,i,enclosed){
  const at=(p,j,r=5.33)=>pointAt(p,2.38+sin(j*PI/12)*r,cos(j*PI/12)*r);
  for(let j=0;j<12;j++){
    const angle=(j+.5)*PI/12;
    const n=[a.fz*cos(angle),-sin(angle),-a.fx*cos(angle)];
    const edge=(p,r1,r2,sign)=>m.quad(at(p,j,r1),at(p,j+1,r1),at(p,j+1,r2),at(p,j,r2),pale,[p.fx*sign,0,p.fz*sign]);
    if(enclosed||i%4!==0 || j<3 || j>8){
      m.quad(at(a,j),at(a,j+1),at(b,j+1),at(b,j),[.735,.714,.68],n,11);
      m.quad(at(a,j,5.8),at(a,j+1,5.8),at(b,j+1,5.8),at(b,j,5.8),[.646,.643,.623],n.map(v=>-v),11);
      edge(a,5.33,5.8,-1);edge(b,5.33,5.8,1);
    }
    if(i%2===1)edge(a,5.06,5.34,-1);
  }
  for(const d of [-1,1]){
    const foot=(p,h)=>pointAt(p,h,d*5.23);
    if(enclosed)m.quad(foot(a,-.6),foot(a,2.5),foot(b,2.5),foot(b,-.6),[.315,.347,.366],[-a.fz*d,0,a.fx*d],11);
    // Recessed warm strip lights and cool edge beacons.
    const rail=(p,h)=>pointAt(p,h,d*4.75);
    m.quad(rail(a,4.17),rail(a,4.3),rail(b,4.3),rail(b,4.17),[1,.79,.52],UP,23);
    if(i%3===0)m.quad(rail(a,.18),rail(a,.29),rail(b,.29),rail(b,.18),[.09,.78,.92],UP,23);
    m.quad(foot(a,2.3),foot(b,2.3),foot(b,2.62),foot(a,2.62),metal,UP);
    if(i%2===1){
      m.tube(foot(a,-1.2),foot(a,2.61),.41,.36,pale,6);
      m.tube(foot(a,.22),foot(a,.39),.424,.424,[.089,.576,.563],6);
    }
  }
}

// A single horizon mesh carries the load-bearing structure over the lake.
// The local tiles add a fine parapet under the rider, so towers, stays and
// the far bank never appear one road tile at a time. All distances follow
// the surveyed road, including the descent off the east side of the island.
const islandPoint=s=>at({edge:VOLCANO,s,dir:1});
const atPortal=(a,b)=>a.s<volcano.tunnel[1]+28&&b.s>volcano.tunnel[0]-28;
const pearl=[.844,.851,.819],slate=[.201,.254,.289],copper=[.82,.282,.108];
function islandBridges(m,economy){
  for(const [start,end] of volcano.bridges){
    const middle=(start+end)/2;
    let a=islandPoint(start);
    const count=Math.ceil((end-start)/(economy?29:20));
    for(let j=1;j<=count;j++){
      const b=islandPoint(mix(start,end,j/count));
      const deck=(p,d,h=-.29)=>pointAt(p,h,d*5.68);
      m.quad(deck(a,-1),deck(b,-1),deck(b,1),deck(a,1),slate,UP);
      for(const d of [-1,1]){
        m.quad(deck(a,d),deck(b,d),deck(b,d,-2.23),deck(a,d,-2.23),
          [.413,.496,.529],[-a.fz*d,0,a.fx*d]);
      }
      a=b;
    }
    // The two cable fans clear the navigation channel. On the approaches
    // slimmer concrete piers fork out to support the box girder.
    for(const dir of [-1,1]){
      for(let s=middle+dir*(volcano.pylonOffset+109);s>start&&s<end;s+=dir*77){
        const p=islandPoint(s),q=(h,d=0)=>pointAt(p,h,d);
        m.tube(q(-p.y-1),q(-2),2.2,1.5,zinc,economy?5:7);
        for(const d of [-1,1])m.tube(q(-8),q(-1.7,d*4.2),1.14,1.16,zinc,4);
      }
      const anchor=middle+dir*volcano.pylonOffset,p=islandPoint(anchor);
      const q=(h,d=0)=>pointAt(p,h,d);
      m.tube(q(-p.y-1),q(-4),3.38,2.67,zinc,8);
      m.tube(q(-3.53,-7.52),q(-3.53,7.52),2.22,2.22,zinc,6);
      // The mast legs splay beyond both verges, then converge above
      // the lane. Stays cross a straight 210 m span on each approach.
      const stays=economy?6:10;
      for(const side of [-1,1]){
        const mast=t=>q(-4+59*t,side*mix(7.76,.32,t));
        m.tube(mast(0),mast(1),1.32,.68,pearl,8);
        m.tube(mast(.19),mast(.217),1.24,1.22,copper,8);
        for(let j=1;j<=stays;j++)for(const sign of [-1,1]){
          const t=j/stays,foot=islandPoint(anchor+sign*(8+97*t));
          m.tube(mast(.49+.47*t),pointAt(foot,-.47,5.4*side),.104,.104,pearl,4);
        }
      }
      m.tube(q(54.1),q(55.5),1.13,.96,copper,8);
      for(const d of [-1,1]){
        const tip=(u,h)=>[p.x-p.fz*u+p.fx*d*.7,p.y+h,p.z+p.fx*u+p.fz*d*.7];
        m.quad(tip(-.29,55.48),tip(.29,55.48),tip(.29,56.2),tip(-.29,56.2),
          [1,.055,.013],[p.fx*d,0,p.fz*d],23);
      }
    }
  }
}

// The narrow ledge and handrail are common to the bridges and lava tube.
// Meet exactly at the surveyed cross-section to keep seams out of bends.
function parapet(m,a,b,inside,economy,sides=[-1,1]){
  for(const side of sides){
    const n=[a.fz*side,0,-a.fx*side];
    const pt=(p,h,d=4.54)=>pointAt(p,h,d*side);
    const strip=(h,y,d,r,c,k=0)=>m.quad(pt(a,h,d),pt(b,h,d),pt(b,y,r),pt(a,y,r),c,h===y?UP:n,k);
    strip(-.34,.32,4.48,4.48,metal);
    strip(.32,.32,4.48,4.83,under);
    strip(1.216,1.316,4.51,4.51,inside?under:pearl);
    strip(1.316,1.316,4.51,4.65,inside?zinc:pearl);
    strip(.619,.67,4.55,4.55,zinc);
    if(!economy)strip(.891,.942,4.55,4.55,zinc);
    m.tube(pt(a,.24),pt(a,1.3),.061,.061,metal,4);
    if(inside)strip(.18,.231,4.469,4.469,[.93,.46,.18],23);
    else if(floor(a.s/28)!==floor(b.s/28)){
      m.tube(pt(a,.26),pt(a,1.44),.112,.099,slate,6);
      for(const dir of [-1,1]){
        const face=(h,u)=>[a.x+a.fx*dir*.11-a.fz*(4.54*side+u),a.y+h,a.z+a.fz*dir*.11+a.fx*(4.54*side+u)];
        m.quad(face(.91,-.054),face(.91,.054),face(1.18,.054),face(1.18,-.054),
          [.22,.86,.84],[a.fx*dir,0,a.fz*dir],23);
      }
    }
  }
}

const lava=[1,.22,.035],basalt=[.24,.22,.23];
// Use the surveyed uphill side on both passes, even riding in reverse.
// Warm rock rises from the channel to a craggy lip, then returns below
// terrain. Every cross-section is a pure function of chainage so the
// molten surface, ledges and river banks join across tile boundaries.
function flowSection(p,start,end,gorge){
  const s=p.s,depth=min(s-start,end-s);
  const bank=smooth((depth-5)/24);
  let nearest=Infinity;
  for(const f of volcano.falls)nearest=min(nearest,abs(f-s));
  const cone=1-smooth(nearest/68),ridge=.5+.5*sin(s*.106+sin(s*.35));
  const height=(gorge?9:4)+cone*(gorge?11:17)+ridge*3.6+sin(s*.49);
  const ledge=height*(.28+.083*cos(s*.075));
  const far=(gorge?10.8:13.1)+1.27*sin(s*.069)+.42*sin(s*1.23);
  const near=5.12+.32*ridge;
  const bed=.31+.09*cos(.34*s)+.063*sin(s*1.68);
  const pt=(d,y)=>{
    const h=mix(-2.4,y,bank);
    return {xyz:pointAt(p,h,d),s,h,d};
  };
  return [
    pt(4.7,-1.1),pt(4.81,.45),pt(near,.55+.17*ridge),pt(near+.11,bed),
    pt(near*.46+far*.54,bed+.11*sin(.8*s)),pt(far,bed+.08),
    pt(far+.49,1.11+.65*ridge),pt(far+1.18,ledge),
    // Recess the upper wall to clear the elevated reverse camera.
    pt(far+3.1+.33*cos(s),ledge+.81),pt(far+3.66,min(15.2,height*.77)),
    pt(max(17.2,far+5.13),height),pt(max(19,far+7.6),height+.86*ridge),
    pt(far+12,ledge),pt(far+17,-6)
  ];
}

function spatter(m,p,h,d,economy,blast){
  const origin=pointAt(p,h,d);
  for(let j=0;j<(economy?4:10);j++){
    const phase=p.s*5.26+j*2.4;
    const motion=[sin(phase)*2.26,.36+.47*(.5+.5*cos(phase*1.92)),cos(phase)*2.26];
    const heat=[wrap(phase*.27,1),(.8+.67*sin(phase*5.3))*blast,.066+.048*cos(phase*3.7)];
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]])
      m.vertex(origin,motion,heat,u,v,70);
  }
}

function basaltColumn(m,p,off,top,phase,economy){
  const r=.69+.14*cos(phase*1.23),lean=r*.38*sin(phase*.83);
  const pt=(angle,high)=>{
    const h=high?top+.31*sin(angle+phase): -1.5;
    const u=r*cos(angle),v=(high?.87:1.08)*r*sin(angle)+(high?lean:0);
    const xyz=pointAt(p,h,off+v);
    xyz[0]+=u*p.fx;xyz[2]+=u*p.fz;
    return {xyz,u:p.s+u,v:h};
  };
  const peak={xyz:pointAt(p,top+.22,off+lean),u:p.s,v:top+.22};
  const sides=economy?5:6;
  let base=pt(phase,false),cap=pt(phase,true);
  for(let k=1;k<=sides;k++){
    const angle=phase+TAU*k/sides,face=angle-PI/sides,s=sin(face),c=cos(face);
    const normal=[p.fx*c-p.fz*s,.07,p.fz*c+p.fx*s];
    const q=pt(angle,false),t=pt(angle,true),light=.15+.08*cos(2*face);
    const ash=[light,light*.8,light*.79],glow=[.73+light,.185,.083];
    for(const v of [base,cap,t,base,t,q])m.vertex(v.xyz,normal,v.v<0?glow:ash,v.u,v.v,67);
    for(const v of [cap,t,peak])m.vertex(v.xyz,UP,under,v.u,v.v,67);
    base=q;cap=t;
  }
}

function lavaPass(m,a,b,economy){
  const zone=volcano.flows.find(([s,e])=>a.s>=s&&a.s<e);
  const [start,end]=zone,gorge=zone===volcano.flows[1];
  const section=p=>flowSection(p,start,end,gorge);
  const n=[a.fz,0,-a.fx],steps=economy?1:2;
  const mid={...a,s:(a.s+b.s)/2,x:(a.x+b.x)/2,z:(a.z+b.z)/2,y:(a.y+b.y)/2};
  let A=section(a);
  for(let j=1;j<=steps;j++){
    const p=j===steps?b:mid;
    const B=section(p),s=(A[0].s+B[0].s)/2;
    const span=min(s-start,end-s);
    let fall=Infinity;
    for(const centre of volcano.falls)fall=min(fall,abs(centre-s));
    for(let k=1;k<B.length;k++){
      const river=k===4||k===5,crest=k>=6&&k<=11;
      // A broad spill divides into fingers where the terrace recedes.
      // Shift the hot edge against the rock seams on successive shelves.
      const width=(gorge?7:11)+4*sin(s*.73)+1.74*cos(k*.85+s*.36)+2*max(0,8-k);
      const hot=span>14&&(river||crest&&fall<width);
      const normal=river||k===2||k===8||k===11?UP:n;
      const tone=k<=4?basalt:k<8?[.389,.211,.186]:[.278,.257,.258];
      const tint=river?lava:[1.35,.35,.047];
      for(const v of [A[k-1],B[k-1],B[k],A[k-1],B[k],A[k]]){
        if(hot)m.vertex(v.xyz,normal,tint,river?-v.s:-v.h,river?v.d:v.s,68);
        else m.vertex(v.xyz,normal,tone,v.s,v.h,67);
      }
    }
    A=B;
  }
  if(min(a.s-start,end-a.s)>27){
    const nearFall=volcano.falls.some(c=>abs(a.s-c)<14);
    const vent=gorge&&sin(a.s*.155)>.74;
    if(nearFall||vent||sin(a.s*4.72)>.77){
      spatter(m,a,.39,8.36+sin(a.s*.33),economy,vent?9:nearFall?4.2:1.7);
      if(nearFall&&!economy)spatter(m,b,A[8].h,A[8].d,false,3.4);
    }
    const phase=.72*a.s;
    if(!nearFall&&sin(a.s*.207)>.1){
      const top=(gorge?6.7:3.6)*(1+.46*cos(phase*.32));
      basaltColumn(m,mid,A[5].d-.81,top,phase,economy);
      if(!economy)basaltColumn(m,mid,A[5].d-2.01,top*.62,phase+2,false);
    }
    if(cos(phase)>.62)basaltColumn(m,mid,6.28+.39*sin(phase),.8+.41*sin(phase*5),phase,economy);
  }
  parapet(m,a,b,true,economy,[1]);
}

// The two dressed portal arches open into three natural chambers.
function lavaFalls(m,p,d,w,economy){
  // Sheets from fissures in the vaulted ceiling fan out over the lower
  // shelves. UVs run downhill so the molten crust flows into the channel.
  const phase=p.s*2.48+d;
  const span=.42+.63*(1+cos(phase*.93)),offset=5.85+w*(4.53+sin(phase)*1.64);
  const n=[p.fz*d,0,-p.fx*d];
  spatter(m,p,-1.35,offset*d,economy,3.36);
  for(let j=0;j<(economy?1:3);j++){
    const split=j===0?0:j===1?1:-1;
    const stream=phase+j*9;
    const band=(h,k,width,shift)=>{
      const lateral=offset+k*w+.24*sin(stream+h);
      const centre=span*split*.92+shift*sin(stream);
      const rim=width*span*(j?.088:.45);
      return [-1,1].map(sign=>{
        const u=centre+sign*rim;
        const v=pointAt(p,h,(lateral+sign*rim*.85)*d);
        return {xyz:[v[0]+p.fx*u,v[1],v[2]+p.fz*u],h,u};
      });
    };
    let lo=band(-1.43,0,1.23,.32);
    const spill=1.5+2.6*w+sin(stream*1.37);
    for(const hi of [band(.3,.31,.75,.14),band(spill,1.14,.53,.39),
      band(spill+.86,2,1.1,.24),band(6+3*w,2.27,.79,.32),band(10+10*w,2.67,.32,.35)]){
      for(const v of [lo[0],lo[1],hi[1],lo[0],hi[1],hi[0]])
        m.vertex(v.xyz,n,j?lava:[1.29,.367,.045],p.s-v.h,2.3*v.u,68);
      lo=hi;
    }
  }
}

function lavaTube(m,a,b,i,economy){
  const [start,end]=volcano.tunnel,steps=economy?10:16;
  const depth=p=>min(p.s-start,end-p.s);
  const entry=!portal(VOLCANO,roads[VOLCANO].points[i-2].s),exit=!portal(VOLCANO,b.s);
  const collar=entry?a:exit?b:null;
  const openA=chamber(a.s),openB=chamber(b.s);
  const rock=(p,d,h,v=h)=>({xyz:pointAt(p,h,d),u:p.s,v});
  function panel(l,r,s,t,n,col=basalt,material=67){
    for(const v of [l,r,s,l,s,t])m.vertex(v.xyz,n,col,v.u,v.v,material);
  }
  // At the edge of the tube the side channels descend below the road.
  // An offset joint at mid-height breaks up the angular basalt walls.
  const wall=(p,w,side,j)=>{
    const r=5.65+w*(9+2*sin(.059*p.s+side)+.92*cos(.44*p.s+.85*j));
    return rock(p,side*(r+(j===1?w*.91:0)),[-1.35,.93+w*sin(p.s*.173),2.4][j]);
  };
  for(const d of [-1,1]){
    const n=[a.fz*d,0,-a.fx*d];
    const u=j=>wall(a,openA,d,j),v=j=>wall(b,openB,d,j);
    panel(u(0),v(0),v(1),u(1),n,[.33+.19*openA,.159,.102]);
    panel(u(1),v(1),v(2),u(2),n,[.29,.184,.163]);
    const foot=(p,w)=>{
      const q=wall(p,w,d,0);
      q.v=d*hypot(q.xyz[0]-p.x,q.xyz[2]-p.z);
      return q;
    };
    panel(rock(a,d*4.43,-1.35,d*4.43),rock(b,d*4.43,-1.35,d*4.43),
      foot(b,openB),foot(a,openA),UP,lava,68);
    if(!openA&&!openB){
      const q=(p,h,r=5.42)=>pointAt(p,h,d*r);
      m.quad(q(a,3.19),q(b,3.19),q(b,3.46),q(a,3.46),metal,n);
      if(i%5!==0)m.quad(q(a,3.29,5.4),q(b,3.29,5.4),q(b,3.395,5.4),q(a,3.395,5.4),[1,.668,.39],n,23);
    }else if(openA>.28&&floor(a.s/36+d*.27)!==floor(b.s/36+d*.27)){
      lavaFalls(m,a,d,openA,economy);
    }else if(openA>.3&&sin(a.s*.27+d*1.7)>.18){
      // Cooling basalt fractures into vertical columns with stepped
      // heads. Cluster them in the shallows, leaving an open lava flow.
      const count=economy?1:3;
      for(let j=0;j<count;j++){
        const phase=.76*a.s+d*5+j*8,f=(j+.5)/count;
        const p={...a,x:mix(a.x,b.x,f),y:mix(a.y,b.y,f),z:mix(a.z,b.z,f),s:mix(a.s,b.s,f)};
        const off=(5.86+openA*(5.26+1.58*cos(phase)))*d;
        const top=(1.35+openA*(3.1+1.9*sin(phase)))*(.89+.16*cos(a.s*.167));
        basaltColumn(m,p,off,top,phase,economy);
      }
    }
  }
  const crown=(p,j,r)=>pointAt(p,2.4+r*sin(j*PI/steps),r*cos(j*PI/steps));
  const ring=(p,w)=>Array.from({length:steps+1},(_,j)=>{
    if(!j||j===steps)return wall(p,w,j?-1:1,2);
    const angle=j*PI/steps;
    const r=5.65+w*(8.1+1.6*sin(.139*p.s+3*angle)+1.5*cos(11*angle-.47*p.s));
    return rock(p,cos(angle)*r,2.4+sin(angle)*r,2.4+5.65*min(angle,PI-angle));
  });
  const A=ring(a,openA),B=ring(b,openB);
  for(let j=0;j<steps;j++){
    const t=(j+.5)*PI/steps,n=[a.fz*cos(t),-sin(t),-a.fx*cos(t)];
    const dark=.204+.036*sin(a.s*.29+j*1.7);
    panel(A[j],B[j],B[j+1],A[j+1],n,[dark+.025,dark,dark]);
    if(min(depth(a),depth(b))<125){
      m.quad(crown(a,j,6.5),crown(b,j,6.5),crown(b,j+1,6.5),crown(a,j+1,6.5),slate,n.map(x=>-x));
    }
    if(collar){
      const sign=entry?-1:1,face=[sign*collar.fx,0,sign*collar.fz];
      const band=(lo,hi,col,k)=>m.quad(crown(collar,j,lo),crown(collar,j,hi),
        crown(collar,j+1,hi),crown(collar,j+1,lo),col,face,k);
      band(5.65,5.83,metal);band(5.83,5.94,[1,.457,.151],23);
      band(5.94,6.5,j%2?under:slate);
    }
  }
  if(min(depth(a),depth(b))<125)for(const side of [-1,1]){
    const foot=(p,d,h)=>pointAt(p,h,d*side);
    m.quad(foot(a,6.5,-2),foot(b,6.5,-2),foot(b,6.5,2.4),foot(a,6.5,2.4),
      slate,[-a.fz*side,0,a.fx*side]);
    if(collar){
      const d=entry?-1:1,n=[collar.fx*d,0,collar.fz*d];
      m.quad(foot(collar,5.65,-2),foot(collar,6.5,-2),foot(collar,6.5,2.4),foot(collar,5.65,2.4),slate,n);
      m.tube(foot(collar,6.38,-2),foot(collar,6.38,2.44),.72,.49,under,6);
      // Overlap the cutout in the coarse terrain grid with the apron and
      // splayed wing walls. Their inside corners stay off the shoulder.
      const toe=(u,h,r)=>{
        const p=foot(collar,r,h+d*collar.grade*u);
        return [p[0]+u*n[0],p[1],p[2]+u*n[2]];
      };
      m.quad(toe(-2,0,4.42),toe(11,0,4.42),toe(11,-.36,11.7),toe(-2,-.36,11.7),slate,UP);
      const wing=(k,h)=>toe(k*9,h,6.31+k*4.61);
      for(const [t,h] of [[0,-2],[1,-2],[1,.81],[0,-2],[1,.81],[0,4.3]])
        m.vertex(wing(t,h),[collar.fz*side,.08,-collar.fx*side],under,10*t,h,63);
      m.quad(wing(0,4.3),wing(1,.81),toe(9,.81,11.68),toe(0,4.3,7.07),zinc,UP);
    }
  }
}

// Fixed chainage keeps the same post in both directions and in streamed
// tiles. Put one at exposed crests, bay approaches and the open lakeshore.
const windAnchor=(road,bay)=>bay?595:road.gain>=100?min(road.climb+45,road.length-45):road.length-80;
function windMarkers(m,{edge,a,b},ground,economy){
  const road=roads[edge],bay=edge===16||edge===21;
  // Start around 45 m ahead of the rider so the sleeve is visible below
  // the ride controls before it passes out of the chase camera's view.
  const anchor=windAnchor(road,bay);
  const step=Math.ceil((a.s-anchor)/250),s=anchor+250*step;
  if(s>=b.s||s<75||s>road.length-(edge===IMPORTED?40:75))return;
  // Leave the inner shoulder for guard rails, banners and spectators.
  // A low, tapered pennant between kilometre socks on open roads.
  // Leave cafés, gantries, wooded stretches and summit crowds clear.
  const streamer=step%4!==0;
  if(streamer&&(s<190||road.length-s<190||abs(s-road.climb)<125||village(edge,s)
    ||crowds(edge,s)||cafeAt(edge,s,25)||cover(a.x,a.z,a.y)[0]>.55))return;
  const offset=((streamer?step:step/4)%2?1:-1)*(bay?-6.3:6.3);
  const [x,,z]=pointAt(a,0,offset);
  const g=ground(x,z);
  if(g.dist<6)return;
  if(streamer){
    if(abs(g.y-a.y)<.75&&!inWater(x,z))pennant(m,a,offset,economy,true);
    return;
  }
  const top=pointAt(a,5.1,offset);
  m.tube(pointAt(a,-1.45,offset),top,.093,.046,[.71,.75,.77],6);
  m.tube(pointAt(a,.16,offset),pointAt(a,.85,offset),.116,.116,metal,6);

  // All fabric vertices pivot at the masthead. Store a radial normal,
  // distance fraction and radius so the GPU can bend a hollow sleeve.
  const sides=economy?6:10,steps=economy?5:10;
  const orange=[1.18,.205,.046],white=[1,.986,.932];
  const ring=(angle,t,c)=>m.vertex(top,[cos(angle),sin(angle),0],c,t,.43-.24*t,28);
  for(let j=0;j<4;j++){
    const angle=j*PI/2;
    m.vertex(top,UP,metal,-1,0,28);
    ring(angle-.054,0,metal);ring(angle+.054,0,metal);
  }
  for(let j=0;j<sides;j++){
    const lo=TAU*j/sides,hi=TAU*(j+1)/sides;
    for(let k=0;k<steps;k++){
      const u=k/steps,v=(k+1)/steps,c=floor(u*5)%2?white:orange;
      ring(lo,u,c);ring(hi,u,c);ring(hi,v,c);
      ring(lo,u,c);ring(hi,v,c);ring(lo,v,c);
    }
  }
}

// One board per approach, in the segment containing its exact chainage.
// Both Earth loops visit the same point, but from different directions.
// A private GPX, a track or a summit road has no exits to advertise.
const boardSites=new WeakMap();
const worldAdvance=145,earthAdvance=46;
// The lakeside and inner mountain lanes share one apron as they merge.
// The Opal and Sapphire bay lanes join the same apron from the other
// side. Mount one board on the outer left verge of each shared entrance.
export const guideAdvance=56;
export function guideRoad(edge,dir){
  if(edge>16&&edge!==21)return edge;
  const i=edge%8;
  return dir<0?i+8:i===0||i===5?i+16:i;
}
function approach(road,a,b,margin=0){
  if(road.id===IMPORTED){
    if(!road.exits)return;
  }else if(a.s>worldAdvance+margin&&b.s<road.length-worldAdvance-margin)return;
  let sites=boardSites.get(road);
  if(!sites){
    sites=[];
    for(const dir of [1,-1]){
      if(road.exits){
        for(const exit of road.exits[0].options)
          sites.push({edge:road.id,s:wrap(exit.s-earthAdvance*dir,road.length),dir});
      }else{
        sites.push({edge:road.id,s:dir===1?road.length-worldAdvance:worldAdvance,dir});
        sites.push({edge:road.id,s:dir===1?road.length-guideAdvance:guideAdvance,dir,guide:true});
      }
    }
    boardSites.set(road,sites);
  }
  for(const site of sites)if(a.s<=site.s+margin&&b.s>site.s-margin)return site;
}

// The 768 × 256 atlas strip has 32 name slots. The arrow uses the
// first 32 px of the private slot. The rest fits the new island road.
// Private course names must never be drawn into this shared texture.
const nameCell=id=>id===VOLCANO?[292,960,156]:[256+192*(id%4),768+32*floor(id/4),192];
export function destinationAtlas(c){
  c.save();
  c.fillStyle="#fff";c.font="bold 24px sans-serif";c.textBaseline="middle";
  for(const {id,name} of publicRoads){
    const [x,y,w]=nameCell(id);
    c.fillText(name,x+5,y+17,w-10);
  }
  const [x,y]=nameCell(IMPORTED);
  c.translate(x+4.8,y+4.8);c.scale(.7,.7);c.beginPath();
  for(const [x,y] of [[16,3],[28,14],[25,17],[18.5,11],[18.5,28],[13.5,28],[13.5,11],[7,17],[4,14]])
    c.lineTo(x,y);
  c.closePath();c.fill();c.restore();
}
// Cache all the real bearings on a public entrance. Two adjacent lanes
// can share a sign but approach it from slightly different directions.
const arrows=new Map();
export function guideArrows(st){
  if(st.edge===IMPORTED)return;
  const key=st.dir*(1+st.edge);
  if(!arrows.has(key)){
    const angles=turnAngles(fork({edge:st.edge,dir:st.dir,pick:0}).options.map((_,i)=>turnBearing(st,i)));
    arrows.set(key,angles);
  }
  return arrows.get(key);
}
function destinationBoard(m,site,ground){
  const p=at(site),n=[-p.fx,0,-p.fz];
  // Prefer the riding side, checking against every neighbouring road.
  // The small tilt towards the lane keeps the lettering legible up close.
  const side=[-1,1].find(sign=>[5.6,6.9,8.2,9.5,10.8].every(d=>{
    const [x,,z]=pointAt(p,0,d*sign),g=ground(x,z);
    return g.dist>5.2&&abs(g.y-p.y)<1.4&&!inWater(x,z);
  }));
  if(!side)return;
  const v=(u,h,d=0)=>{
    const [x,y,z]=pointAt(p,h,8.2*side+u);
    d-=side*u*.13;
    return [x+p.fx*d,y,z+p.fz*d];
  };
  const options=fork({...site,pick:0}).options;
  const angles=guideArrows(site);
  const rows=options.map((road,pick)=>({road,pick,angle:angles[pick]})).sort((a,b)=>a.angle-b.angle);
  const alloy=[.49,.56,.58],top=.99+rows.length*.92;
  for(const u of [-1.88,1.88]){
    m.tube(v(u,-1.52,.17),v(u,top-.11,.17),.088,.076,alloy,6);
    m.tube(v(u,-.68,.17),v(u,.32,.17),.132,.132,metal,6);
  }
  for(const [j,{road,pick,angle}] of rows.entries()){
    const hi=top-j*.92,lo=hi-.884;
    const corner=[[-2.6,lo],[2.6,lo],[2.6,hi],[-2.6,hi]];
    const pt=(i,d)=>v(...corner[i],d);
    for(let i=0;i<4;i++){
      const k=(i+1)%4;
      m.quad(pt(i,0),pt(k,0),pt(k,.084),pt(i,.084),alloy);
    }
    m.quad(pt(0,.084),pt(1,.084),pt(2,.084),pt(3,.084),metal,[-n[0],0,-n[2]]);
    m.quad(pt(0,0),pt(1,0),pt(2,0),pt(3,0),alloy,n);
    const key=site.dir*(site.edge+1),[x,y,w]=nameCell(road.id);
    // Signed row number distinguishes lettering from the rotating arrow.
    // An inactive board still points along its own lane's bearings.
    const face=[[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]];
    for(const [u,t] of face)
      m.vertex(v(-1.752+4.314*u,hi-.036-.812*t,-.009),n,[key,pick+1,0],(x+2+(w-4)*u)/1024,(y+1+30*t)/1024,66);
    for(const [u,t] of face)
      m.vertex(v(-2.562+.81*u,hi-.036-.812*t,-.009),n,[key,-pick-1,angle],(u-.5)*21,(t-.5)*21,66);
  }
}

function directionBoard(m,site,ground){
  const p=at(site),norm=hypot(p.fx,p.fz);
  if(!norm)return;
  const x=p.fx/norm,z=p.fz/norm;
  // All four corners and the pole fit within a metre of the anchor.
  // Reject the entire assembly beside other roads or a steep drop.
  const X=p.x-z*6.6,Z=p.z+x*6.6,g=ground(X,Z);
  if(g.dist<6.4||abs(g.y-p.y)>.8||inWater(X,Z))return;
  const v=(u,h,d=0)=>[X-z*u+x*d,p.y+h,Z+x*u+z*d];
  const front=[-x,0,-z],back=[x,0,z],alloy=[.58,.65,.69];
  const white=[.78,.89,.94],enamel=[.023,.135,.178],trim=[.42,.62,.64];
  m.tube(v(0,-1.4,.11),v(0,2.86,.11),.075,.061,alloy,6);
  m.tube(v(0,-.42,.11),v(0,.31,.11),.12,.12,metal,6);
  m.tube(v(0,.65,.11),v(0,.81,.11),.081,.081,[.98,.54,.09],6);
  // Folded rim and an opaque back. A rider passing the sign in reverse
  // must never see the arrows mirrored through the plate.
  const corner=[[-.83,-.92],[.83,-.92],[.94,-.81],[.94,.81],[.83,.92],[-.83,.92],[-.94,.81],[-.94,-.81]];
  const plate=(i,d=0,k=1)=>v(k*corner[i][0],2.16+k*corner[i][1],d);
  for(let i=0;i<8;i++){
    const j=(i+1)%8;
    m.quad(plate(i),plate(j),plate(j,0,.94),plate(i,0,.94),trim,front,23);
    m.quad(plate(i),plate(i,.07),plate(j,.07),plate(j),alloy);
  }
  for(const [i,j,k,l] of [[0,1,2,7],[7,2,3,6],[6,3,4,5]]){
    m.quad(plate(i,0,.94),plate(j,0,.94),plate(k,0,.94),plate(l,0,.94),enamel,front);
    m.quad(plate(l,.07),plate(k,.07),plate(j,.07),plate(i,.07),metal,back);
  }
  // Match the bearings and minimum arrow separation on the rider's HUD.
  // The more distant warning board shows every exit in white.
  const angles=guideArrows(site)||turnAngles([0,1,2,3].map(i=>turnBearing(site,i)).filter(Number.isFinite));
  const centre=2.16;
  m.quad(v(-.058,1.44,-.02),v(.058,1.44,-.02),v(.058,centre,-.02),v(-.058,centre,-.02),white,front,23);
  for(const angle of angles){
    const dx=sin(angle),dy=cos(angle);
    const mark=(along,side)=>v(along*dx+side*dy,centre+along*dy-side*dx,-.02);
    m.quad(mark(-.035,-.046),mark(-.035,.046),mark(.55,.046),mark(.55,-.046),white,front,23);
    const tip=mark(.774,0);
    m.quad(mark(.55,-.102),mark(.55,.102),tip,tip,white,front,23);
  }
}

// A raised pavement follows both edges of the actual carriageway. Check
// the far kerb against the neighbouring road before spanning an opening.
function promenade(m,a,b,i,side,ground,economy){
  const edge=(p,d,h)=>pointAt(p,h,d*side);
  for(const p of [a,b]){
    const [x,,z]=edge(p,7.34,0);
    if(ground(x,z).dist<7.1||inWater(x,z))return;
  }
  const strip=(d,h,e,y,col,n=UP)=>m.quad(edge(a,d,h),edge(b,d,h),edge(b,e,y),edge(a,e,y),col,n,65);
  const stone=[.574,.536,.47],kerb=[.72,.705,.652],face=[side*a.fz,0,-side*a.fx];
  strip(4.58,-.72,4.58,.21,stone,face);
  strip(4.58,.21,4.83,.21,kerb);
  strip(4.83,.208,7.34,.208,i%3?stone:[.552,.529,.462]);
  strip(7.34,.208,7.34,-.72,stone,[-face[0],0,-face[2]]);
  if(i%9===(side<0?0:5)){
    const top=edge(a,7.13,4.12);
    m.tube(edge(a,7.13,.19),top,.069,.044,metal,5);
    m.tube(top,edge(a,6.24,4.24),.045,.043,metal,4);
    m.tube(edge(a,6.52,4.25),edge(a,5.96,4.25),.108,.092,metal,6);
    stripLight(m,edge(a,6.49,4.15),edge(a,5.98,4.15),a);
  }
  if(!economy&&i%4===0){
    const pt=(f,d,h=.1)=>[a.x+a.fx*f-a.fz*d*side,a.y+h+f*a.grade,a.z+a.fz*f+a.fx*d*side];
    m.quad(pt(.04,4.18),pt(.54,4.18),pt(.54,4.49),pt(.04,4.49),metal,UP);
    for(let j=0;j<5;j++){
      const f=.08+j*.09;
      m.quad(pt(f,4.2,.108),pt(f+.038,4.2,.108),pt(f+.038,4.46,.108),pt(f,4.46,.108),[.076,.084,.095],UP);
    }
  }
}
function stripLight(m,l,r,a){
  const edge=(p,f)=>[p[0]+a.fx*f,p[1],p[2]+a.fz*f];
  m.quad(edge(l,-.063),edge(r,-.063),edge(r,.063),edge(l,.063),[1,.83,.6],[0,-1,0],23);
}

// Build a batter and coping stones only where the hillside is cut back.
// Endpoints use the same sample on both sides of a streamed tile boundary.
function retainingWall(m,a,b,side,ground,edge){
  const raw=p=>{
    const [x,,z]=pointAt(p,0,side*17),g=ground(x,z);
    const grade=min(1,max(0,(abs(p.grade)-.034)*48));
    return g.dist<13?0:min(1.88,max(0,g.y-p.y-.45))*grade;
  };
  // Hold the bank back over a run of road, never as a lone kerb-high slab:
  // take the lowest bank within 6 m either side of each end.
  const height=p=>min(raw(p),...[-6,6].map(d=>raw(at({edge,s:p.s+d,dir:1}))));
  const l=height(a),r=height(b);
  if(max(l,r)<.45)return;
  const pt=(p,d,h)=>pointAt(p,h,d*side);
  const face=[a.fz*side,.18,-a.fx*side],base=[.481,.441,.394],cap=[.597,.554,.478];
  // Local chainage and height follow every course of stone around a bend.
  for(const [p,h,d] of [[a,-1,5.22],[b,-1,5.22],[b,r,5.41],[a,-1,5.22],[b,r,5.41],[a,l,5.41]])
    m.vertex(pt(p,d,h),face,base,p.s,h,63);
  m.quad(pt(a,5.37,l),pt(b,5.37,r),pt(b,6.45,r),pt(a,6.45,l),cap,UP);
  m.quad(pt(a,5.37,l),pt(b,5.37,r),pt(b,5.37,r-.096),pt(a,5.37,l-.096),cap,face);
}

export function verge(m,grass,seg,ground,surface,rng,economy){
  const {edge,a,b,i}=seg;
  if(earthCrossing(roads[edge],a))return;
  const board=approach(roads[edge],a,b,8);
  const dock=boardwalk(edge,a.s);
  const inside=portal(edge,a.s)>0,road=roads[edge];
  if(edge===VOLCANO&&(inside||volcanoBridge(a.s))){
    if(inside)lavaTube(m,a,b,i,economy);
    parapet(m,a,b,inside,economy);
    return;
  }
  if(edge===VOLCANO&&atPortal(a,b))return;
  if(edge===VOLCANO&&isLavaPass(a.s)){
    lavaPass(m,a,b,economy);
    return;
  }
  const settled=road.source?.continent||road.source?.earth?earthTown(road,a):village(edge,a.s);
  if(settled&&!inside&&!dock&&!seg.joint?.shared&&!cafeAt(edge,a.s,24)){
    if(!board)for(const side of [-1,1]){
      promenade(m,a,b,i,side,ground,economy);
      if(road.source?.continent&&!road.source.loop){
        const extend=(p,d)=>({...p,x:p.x+d*p.fx,z:p.z+d*p.fz});
        if(i===1)promenade(m,extend(a,-12),a,-1,side,ground,true);
        if(b===road.points.at(-1))promenade(m,b,extend(b,12),-1,side,ground,true);
      }
    }
    return;
  }
  if(inside)gallery(m,a,b,i,edge>IMPORTED);
  else if(!dock&&!board&&!seg.joint?.shared)windMarkers(m,seg,ground,economy);
  if(b.s-a.s<2.45)return;
  if(!inside&&!dock&&!board&&!seg.joint?.shared&&max(abs(a.grade),abs(b.grade))>.034&&a.s>170&&road.length-a.s>170){
    for(const side of [-1,1])retainingWall(m,a,b,side,ground,edge);
  }
  if(a.y>(road.source?.continent?1630:1150))return;
  const [wood,field,sand]=cover(a.x,a.z,a.y);
  if(!economy&&!inside&&!dock&&!board&&a.s>180&&a.s<roads[edge].length-180&&!cafeAt(edge,a.s,25)){
    const side=i%2===0?1:-1;
    if(wood>.27&&i%17===1)meadow(grass,a,side,ground,surface,true,i);
    else if(i%109===2&&sand<.42&&a.y<780)meadow(m,a,side,ground,surface,false,i);
  }
  const atFork=a.s<184 || roads[edge].length-b.s<184;
  const beach=road.source?.continent&&a.y<60&&biomeAt(a.x,a.z,road)==="coast"||edge===28||edge===4 || edge===3 && a.s>1800;
  const port=edge===16||edge===21||edge===0 && a.s<880 || edge===1 && a.s>1280 && a.s<1810 || edge===7 && a.s>2310;
  for(const d of [-1,1]){
    if(cafeAt(edge,a.s)?.side===d||board?.guide||board?.dir===d)continue;
    if((edge===16||edge===21)&&a.s>609&&a.s<917&&d===1)continue;
    // The branches share a shoulder for the first and last few metres.
    if(atFork && (edge<8?d>0:d<0)){
      const [x,,z]=pointAt(a,0,d*5.43);
      if(ground(x,z).dist>5.15){
        tuft(grass,x,surface(x,z,a.y-.13),z,.57,false,rng);
        if(edge<8 && i%2===0){
          const [xx,,zz]=pointAt(a,0,6.82),g=ground(xx,zz);
          if(g.dist>6.55)plant(m,xx,surface(xx,zz,g.y)-.42,zz,1.6+.92*rng(),8,[.79,.87,.84],3.5);
        }
      }
      continue;
    }
    if(!atFork&&!inside&&!dock&&((field>.53&&d>0)||(port&&d<0))){
      const [x,,z]=pointAt(a,0,d*5.62);
      if(ground(x,z).dist>5.38)fence(m,a,b,d);
    }
    if(!dock && !inside){
      const clumps=economy?2:5;
      for(let j=0;j<clumps;j++){
        const f=(j+rng())/clumps;
        const x=a.x+(b.x-a.x)*f,z=a.z+(b.z-a.z)*f;
        const dx=d*(5.12+rng()*1.68),y=a.y+(b.y-a.y)*f;
        const h=.18+rng()*.39+.12*field;
        const X=x-a.fz*dx,Z=z+a.fx*dx;
        // A third branch can still share the outside verge after two
        // lanes have separated. Check the actual clump against all lanes.
        if((atFork||edge===IMPORTED)&&ground(X,Z).dist<5.05)continue;
        if(sand<.6 || rng()<.41)
          tuft(grass,X,surface(X,Z,y-.13),Z,h,sand>.5,rng,economy);
      }
    }
    if(i%2===1 || inside)continue;
    const [x,,z]=pointAt(a,0,d*(7.6+2.8*rng()));
    const g=ground(x,z);
    if(g.dist<6.5 || g.y<2 || inWater(x,z))continue;
    g.y=surface(x,z,g.y);
    if((beach || port) && i%6===0 && (d>0 || rng()<.52)){
      palm(m,x,g.y,z,7+rng()*10,rng);
    }else if(!dock && sand<.6 && (field>.1 || wood>.23 || rng()<.17) && rng()<.6){
      const l=.58+rng()*.34;
      if(i%8===0 && d>0 && a.y<400&&edge!==29){
        plant(m,x,g.y-.44,z,8+9*rng(),7,[l,l,l],2.2+1.6*rng());
      }else{
        plant(m,x,g.y-.38,z,1.15+rng()*2.7,8,[l,l,l],3+5*rng());
      }
    }
  }
}

// A tall mast needs room for the whole moving yacht, even when the
// lakebed is clear. Sample the two navigation lanes once, in world space.
const bridgeAxis=volcano.bridges.flatMap(([s,e])=>
  Array.from({length:1+Math.ceil((e-s)/24)},(_,i)=>islandPoint(min(e,s+24*i))));
// Place boats on the water, independently of the local terrain tile edges.
// The furled and full sails alternate along the shore.
function yacht(m,x,z,angle,length,moored,terrain){
  if(!roads[IMPORTED]&&bridgeAxis.some(p=>(p.x-x)**2+(p.z-z)**2<(moored?27:69)**2))return;
  const first=m.data?.length;
  // Only sail a full turn when both the hull and the boom clear the
  // shoreline. The boats inside narrow marinas swing on their moorings.
  let sailing=!moored;
  for(let k=0;sailing&&k<16;k++){
    const a=k*TAU/16;
    for(const r of [26,40,54])if(terrain(x+r*cos(a),z+r*sin(a))>-7)sailing=false;
  }
  if(sailing)angle=0;
  const dx=cos(angle),dz=sin(angle);
  const pt=(a,h,b=0)=>[x+length*(a*dx-b*dz),length*h,z+length*(a*dz+b*dx)];
  const white=[1.03,1.03,.98],navy=[.052,.197,.271];
  for(const side of [-1,1]){
    const n=[-side*dz,0,side*dx];
    const face=(a,b,c,d,col)=>m.quad(a,b,c,d,col,n);
    face(pt(-.44,-.04,.092*side),pt(.39,-.04,.089*side),pt(.53,.086),pt(-.51,.086,.115*side),white);
    face(pt(-.49,.04,.119*side),pt(.456,.04,.038*side),pt(.474,.058,.031*side),pt(-.49,.058,.119*side),navy);
    face(pt(-.33,.086,.08*side),pt(.21,.086,.08*side),pt(.09,.167,.08*side),pt(-.26,.167,.08*side),white);
    face(pt(-.26,.11,.09*side),pt(.14,.11,.09*side),pt(.09,.151,.09*side),pt(-.23,.151,.09*side),navy);
  }
  m.quad(pt(-.51,.086,.115),pt(-.51,.086,-.115),pt(.53,.086),pt(.53,.086),pale,UP);
  m.quad(pt(-.26,.16,.08),pt(-.26,.16,-.08),pt(.09,.16,-.08),pt(.09,.16,.08),white,UP);
  m.tube(pt(.07,.08),pt(.07,1.32),.115,.057,metal,4);
  for(const k of [-.48,.49])m.tube(pt(k,.09),pt(.07,1.31),.023,.023,metal,3);
  m.tube(pt(.07,.29),pt(-.418,.29),.084,.084,navy,4);
  if(!moored){
    const n=[-dz,.35,dx];
    m.quad(pt(.06,.31),pt(-.39,.31,.154),pt(.06,1.23),pt(.06,1.23),white,n);
    m.quad(pt(.09,.21),pt(.47,.139,.08),pt(.09,1.1),pt(.09,1.1),white,n);
    m.quad(pt(.051,.66,.011),pt(-.221,.66,.109),pt(-.188,.726,.098),pt(.052,.726,.011),[.912,.274,.066],n);
  }
  if(first!=null)for(let k=first;k<m.data.length;k+=12){
    m.data[k+9]=x;m.data[k+10]=z;m.data[k+11]=sailing?38:37;
  }
}

// The balloon launch site sits on the harbour side of the lake. A short
// stitched envelope, rigging and wicker basket share one translation.
function balloon(m,x,y,z,phase,hue){
  const pt=(a,h,b)=>[x+a,y+h,z+b];
  const sections=[[4,1.32],[7,3.9],[11,6.86],[14,7.84],[17,8],[20,7.56],[23,5.82],[24.4,3.5],[25,0]];
  const sides=18;
  movingPart(m,41,phase,()=>{
    for(let i=0;i<sides;i++){
      const theta=i*TAU/sides;
      const q=(j,f=0)=>pt(cos(theta+f)*sections[j][1],sections[j][0],sin(theta+f)*sections[j][1]);
      for(let j=1;j<sections.length;j++){
        const k=(i+Math.min(3,j-1))%6;
        const cloth=k<2?pale:k<5?hue:[.083,.14,.219];
        m.quad(q(j-1),q(j),q(j,TAU/sides),q(j-1,TAU/sides),cloth,j===sections.length-1?UP:null);
      }
    }
    m.tube(pt(0,0,0),pt(0,1.15,0),.87,1.03,timber,7);
    m.tube(pt(0,1.15,0),pt(0,1.33,0),1.05,1.05,metal,7);
    for(const a of [-1,1])for(const b of [-1,1])
      m.tube(pt(a*.68,1,b*.68),pt(a*.95,4,b*.95),.046,.046,metal,3);
  },h=>h-y);
}

export function waterfront(m,terrain,economy=false) {
  islandBridges(m,economy);
  if(m.data)for(const [s,offset,h,phase,hue] of [
    [65,-83,34,.9,[.984,.238,.047]],[154,-154,55,3.1,[.103,.608,.606]],
    [257,-94,39,5.3,[.982,.518,.102]]
  ]){
    const [x,,z]=pointAt(at({edge:0,s,dir:1}),0,offset);
    balloon(m,x,h,z,phase,hue);
  }
  for(const edge of [25,28,29,31]){
    const pts=roads[edge].points;
    for(let i=100;i<pts.length-70;i+=37){
      const [x,,z]=pointAt(pts[i],0,(edge===29?1:-1)*(88+22*sin(i)));
      if(terrain(x,z)<-6)yacht(m,x,z,i*1.25,12+5*sin(i),true,terrain);
    }
  }
  for(const edge of [0,1,3,4,7]){
    const points=roads[edge].points;
    const start=edge===7?501:edge===1?280:8;
    for(let i=start;i<min(start+182,points.length);i+=9){
      const p=points[i];
      const quay=edge===0 || edge===1 || edge===7;
      const [x,,z]=pointAt(p,0,-(quay?84+19*sin(i):178+50*sin(i)));
      if(terrain(x,z)>-8)continue;
      if(quay || i%2===0)yacht(m,x,z,i*.88,quay?18+6*cos(i):16,i%3===1 || quay && i%2===0,terrain);
    }
    // Birds are anchored over the water, away from the roads and camera.
    const [x,,z]=pointAt(points[start+50],0,-163);
    for(let b=0;b<6;b++)for(const d of [-1,1]){
      const pt=(w,t)=>[x+b*5+w*d,32+b*1.5,z+sin(1.9*b)*16+t];
      for(const [w,t] of [[0,0],[.45,.35],[.97,.31],[0,0],[.97,.31],[.37,.07]])
        m.vertex(pt(w,t),UP,[.27,.296,.342],w,b*.07,13);
    }
  }
}

// Footprints sit on the exact two triangles the GPU draws. Narrow blades
// and petals have real depth, unlike a rectangular patch on a steep hillside.
export function tuft(m,x,y,z,h,sand,rng,sparse=false){
  const pick=sand?0:rng(),hue=sand?[.713,.555,.29]:pick<.18?[.46,.43,.25]:pick<.5?[.33,.41,.15]:[.2,.32,.1];
  const petals=sand?[.916,.76,.416]:rng()<.42?[1,.415,.238]:rng()<.52?[1,.868,.292]:[.977,.94,.901];
  const flowers=rng()<.32;
  for(let j=0;j<(sparse?5:11);j++){
    const a=j*2.4,dx=cos(a),dz=sin(a),w=.018+h*.051;
    const ox=x+dx*.155,oz=z+dz*.155,r=h*(.29+rng()*.68);
    const tx=ox+dx*r*.49,ty=y+r,tz=oz+dz*r*.49;
    m.vertex([ox-w*dz,y-.08,oz+w*dx],UP,hue,0,0,9);
    m.vertex([ox+w*dz,y-.08,oz-w*dx],UP,hue,0,0,9);
    m.vertex([tx,ty,tz],UP,hue,r,1,9);
    if(flowers && j%3===0){
      const w=sand?.027:.064;
      m.vertex([tx-w*dz,ty+.033,tz+w*dx],UP,petals,r,1,9);
      m.vertex([tx+w*dz,ty+.04,tz-w*dx],UP,petals,r,1,9);
      m.vertex([tx,ty-.063,tz],UP,petals,r,1,9);
    }
  }
}

// A stone closes on a single point. One flat triangle takes the place of
// a quad whose second half would have no area.
function facet(m,a,b,c,color,kind){
  const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
  const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx,f=1/(hypot(x,y,z)||1),n=[x*f,y*f,z*f];
  m.vertex(a,n,color,0,0,kind);m.vertex(b,n,color,0,0,kind);m.vertex(c,n,color,0,0,kind);
}

// Alpine scree breaks along common bedding planes. Cut asymmetric plates
// into the rendered slope, with an inclined cap and a deep buried skirt.
export function scree(m,shadow,x,y,z,r,angle,surface,rng){
  const ct=5+floor(rng()*3),phase=rng()*TAU;
  const ca=cos(angle),sa=sin(angle),aspect=.38+.48*rng();
  const height=r*(.23+.48*rng()**2),tilt=(.2+rng()*.46)*(rng()<.5?-1:1);
  const top=.48+.43*rng(),shear=(rng()-.5)*.56;
  const ring=[],ao=[],tone=.76+.43*rng(),hue=rng();
  const granite=[(.302+.059*hue)*tone,.341*tone,(.395-.049*hue)*tone];
  const map=(u,v,h)=>[x+ca*u-sa*v,h,z+sa*u+ca*v];
  const origin=[x,y+.045,z],centre=map(r*shear,0,y+height);
  for(let i=0;i<ct;i++){
    const a=phase+TAU*(i+.34*rng())/ct;
    const u=r*cos(a)*(.78+.4*rng()),v=r*sin(a)*aspect*(.85+.31*rng());
    const [px,,pz]=map(u,v,0),floorY=surface(px,pz,y);
    const rise=height*(1+tilt*u/r+.41*(rng()-.5));
    const at=top*(.8+.28*rng());
    ring.push([map(u,v,min(floorY,y)-r*.84),
      map(u,v,y+rise*(.16+.52*rng())),
      map(u*at+r*shear,v*at,y+rise)]);
    const q=map(1.56*u,1.66*v,0);
    q[1]=surface(q[0],q[2],floorY)+.035;
    ao.push([q,cos(a),sin(a)]);
  }
  for(let i=0;i<ct;i++){
    const k=(i+1)%ct,[base,edge,cap]=ring[i],[b,e,c]=ring[k];
    m.quad(base,edge,e,b,granite.map(ch=>ch*.72),null,19);
    m.quad(edge,cap,c,e,granite,null,19);
    facet(m,cap,centre,c,granite,19);
    // Contact darkening follows the grade even outside the shadow atlas.
    if(r>.55){
      shadow.vertex(origin,UP,[.59,0,0],0,0,7);
      for(const j of [k,i])shadow.vertex(ao[j][0],UP,[.59,0,0],ao[j][1],ao[j][2],7);
    }
  }
}

// Faulted slabs with varied footprints, ledges and a lighter weathered cap.
export function boulder(m,x,y,z,r,sand,rng,formation){
  const color=formation?.ice?[.61,.808,.936]:sand?[.69,.403,.261]:[.391,.394,.379];
  const ct=6+floor(rng()*3),phase=TAU*rng(),lean=r*(rng()-.5)*.39;
  const footprint=Array.from({length:ct},(_,i)=>{
    const a=i/ct*TAU+phase,rad=r*(.72+.47*rng());
    return [cos(a)*rad,sin(a)*rad*.82,rng()*.26];
  });
  const height=formation?.high||r*(.53+.61*rng());
  const layer=(scale,h)=>footprint.map(([dx,dz,dy])=>[x+dx*scale+lean*h,y+height*(h+dy*scale*(formation&&sand?.31:1)),z+dz*scale]);
  let last=layer(1.04,-.62);
  // Hold the caprock above undercut sandstone layers. A slab of ice
  // shears nearly vertically, then breaks across an inclined upper face.
  const profile=!formation?[[1,.21],[.83,.59],[.44,.79],[0,1.03]]:
    sand?[[1,.14],[.72,.39],[.69,.62],[.54,.68],[.57,.86],[.45,.97],[0,1.01]]:
      [[.94,.2],[.74,.55],[.58,.79],[.22,.97],[0,1.06]];
  for(const [w,h] of profile){
    const rim=layer(w,h),tint=color.map(c=>c*(.94+.21*h));
    for(let j=0;j<ct;j++){
      const k=(j+1)%ct;
      // At the very top the rim is one point: each face is a single triangle.
      if(w)m.quad(last[j],rim[j],rim[k],last[k],tint,null,19);
      else facet(m,last[j],rim[j],last[k],tint,19);
    }
    last=rim;
  }
}

// These figures are part of the batched tile. Only the waving arm or
// grazing head receives an animation weight, so crowds cost no draw calls.
function movingPart(m,kind,phase,make,amount){
  const first=m.data.length;
  make();
  for(let k=first;k<m.data.length;k+=12){
    m.data[k+9]=phase;m.data[k+10]=amount(m.data[k+1]);m.data[k+11]=kind;
  }
}
function supporter(m,p,offset,phase,rng){
  const top=[[.98,.246,.042],[.047,.639,.67],[.932,.736,.322],[.414,.316,.773],[.84,.17,.31]][floor(5*rng())];
  const skin=rng()>.64?[.41,.236,.164]:[.86,.6,.43],s=.87+rng()*.18;
  // Feet and shoulders point across the road. Arms swing along the verge
  // and a little towards the rider without reaching into the riding lane.
  const side=offset>0?-1:1,ink=[.062,.079,.124],cap=phase%4===0?ivory:ink;
  const pt=(h,x=0,f=0)=>[p.x+p.fx*x-p.fz*(offset+f*side),p.y+h*s,p.z+p.fz*x+p.fx*(offset+f*side)];
  const wave=phase%3===0?-1:1;
  for(const d of [-1,1]){
    const f=.038*d*wave;
    m.tube(pt(-.14,.155*d,f),pt(.88,.092*d),.061,.099,ink,5);
    m.tube(pt(.014,.155*d,f-.041),pt(.014,.155*d,f+.18),.076,.06,cap,5);
    m.tube(pt(1.27,.145*d),pt(1.19,.241*d,.044),.086,.067,top,4);
  }
  m.tube(pt(.79),pt(1.34,0,.032),.168,.223,top,7);
  m.tube(pt(1.29,0,.025),pt(1.48,0,.065),.088,.08,skin,4);
  m.ball(pt(1.523,0,.071),[.117,.151,.123],skin,5);
  m.ball(pt(1.613,0,.056),[.13,.094,.142],cap,5);
  m.tube(pt(1.576,0,.139),pt(1.576,0,.242),.049,.029,cap,4);
  for(const d of [-1,1]){
    if(d===wave||abs(phase)%7===0){
      movingPart(m,21,phase+d*.47,()=>{
        m.tube(pt(1.19,.241*d,.044),pt(1.469,.426*d,.068),.068,.051,top,4);
        m.tube(pt(1.469,.426*d,.068),pt(1.784,.462*d,.14),.053,.037,skin,4);
        m.ball(pt(1.834,.466*d,.14),[.062,.086,.056],skin,4);
      },y=>max(0,(y-p.y-1.19*s)*1.55));
    }else{
      m.tube(pt(1.19,.241*d,.044),pt(1.016,.265*d,.056),.063,.048,top,4);
      m.tube(pt(1.016,.265*d,.056),pt(1.178,.103*d,.25),.049,.037,skin,4);
    }
  }
}
// Encode the phase and heading once per pedestrian. Signed weights below
// the hip or shoulder become opposite arm and foot strokes in the shader.
// The fractional material ID stores the longitudinal grade of the pavement.
function walker(m,p,side,seed,rng){
  const index=m.data.length,axis=Math.atan2(p.fz,p.fx)+(1+seed%8)*TAU;
  const skin=rng()<.41?[.46,.295,.211]:[.864,.62,.444],ink=[.061,.086,.129];
  const coat=[[.8,.176,.127],[.087,.437,.479],[.93,.649,.123],[.17,.29,.51]][seed%4];
  const size=.91+rng()*.15;
  const q=(h,d=0)=>pointAt(p,.21+h*size,side*6.19+d);
  for(const d of [-1,1]){
    movingPart(m,62,axis,()=>{
      m.tube(q(.87,.093*d),q(.46,.121*d),.096,.076,ink,5);
      m.tube(q(.46,.121*d),q(.085,.123*d),.076,.053,ink,5);
      m.ball(q(.065,.123*d),[.093,.067,.093],ivory,4);
    },y=>d*max(0,min(1,(q(.87)[1]-y)/(.78*size))));
    movingPart(m,62,axis,()=>{
      m.tube(q(1.32,.15*d),q(1.08,.238*d),.085,.063,coat,5);
      m.tube(q(1.08,.238*d),q(.86,.237*d),.063,.048,skin,5);
    },y=>-d*max(0,(q(1.32)[1]-y)/size));
  }
  movingPart(m,62,axis,()=>{
    m.tube(q(.79),q(1.33),.163,.222,coat,7);
    m.tube(q(1.26),q(1.53),.091,.089,skin,5);
    m.ball(q(1.513),[.119,.15,.122],skin,6);
    m.ball(q(1.602),[.13,.094,.127],seed%3?ink:coat,5);
  },()=>0);
  for(let k=index+11;k<m.data.length;k+=12)m.data[k]+=p.grade;
}
function grazing(m,p,d,rng){
  // Stand on the sampled ground at the same widened offset it was probed at.
  // The point needs its own tangent: without one every vertex came out NaN.
  const wool=[.92,.89,.79],foot=[.19,.154,.13];
  const pt=(h,w=0,x=0)=>pointAt({x:p.x+x*p.fx,y:p.y,z:p.z+x*p.fz,fx:p.fx,fz:p.fz,widen:p.widen},h,d+w);
  for(const side of [-1,1])for(const leg of [-1,1])
    m.tube(pt(.44,side*.21,leg*.13),pt(-.1,side*.23,leg*.15),.047,.025,foot,4);
  m.ball(pt(.51),[.35,.303,.34],wool,6);
  movingPart(m,22,rng()*8,()=>{
    m.ball(pt(.51,.34),[.157,.17,.164],foot,6);
    for(const side of [-1,1])m.ball(pt(.58,.31,side*.16),[.07,.05,.066],foot,4);
  },()=>1);
}
function tower(m,a,d,height,width,base,glass){
  const corners=[];
  for(const [side,forward] of [[-1,-1],[-1,1],[1,1],[1,-1]]){
    const [x,,z]=pointAt(a,0,d+side*width);
    corners.push([x+forward*width*a.fx,base,z+forward*width*a.fz]);
  }
  const roof=corners.map(([x,y,z])=>[x,y+height,z]);
  for(let k=0;k<4;k++){
    const j=(k+1)%4;
    m.quad(corners[k],corners[j],roof[j],roof[k],glass,null,24);
    m.tube(roof[k],roof[j],.13,.13,[.36,.84,.85],4);
  }
  m.quad(...roof,metal,UP);
}
// Off the bike, leaning on the café rail in a club jersey. The helmet
// has a retention strap and vents, and the rider has a bidon in hand.
function terraceRider(m,pt,shirt,economy){
  const shorts=[.054,.103,.157],skin=[.71,.43,.284],silver=[.93,.967,.974];
  for(const d of [-1,1]){
    const x=d*.125,hip=pt(x,.857),knee=pt(x*1.17,.472,-.084),ankle=pt(x*1.24,.104,.021*d);
    m.tube(hip,knee,.093,.068,shorts,5);
    m.tube(knee,ankle,.067,.037,skin,5);
    m.tube(ankle,pt(x*1.22,.241,.014*d),.043,.062,silver,5);
    m.ball(pt(x*1.24,.061,-.052),[.12,.059,.12],silver,5);
    const shoulder=pt(.15*d,1.296,-.106),elbow=pt(.245*d,1.018);
    m.tube(shoulder,elbow,.073,.055,shirt,5);
    const hand=d===1?pt(.17,1.216,-.282):pt(-.101,.86,-.239);
    m.tube(elbow,hand,.049,.04,skin,5);
    m.ball(hand,[.05,.055,.065],shorts,4);
  }
  m.tube(pt(0,.765),pt(0,.97),.161,.149,shorts,7);
  m.tube(pt(0,.94),pt(0,1.35,-.116),.157,.194,shirt,7);
  m.tube(pt(0,1.16,-.059),pt(0,1.21,-.079),.19,.192,silver,7);
  m.tube(pt(0,1.29,-.111),pt(0,1.482,-.181),.082,.081,skin,5);
  m.ball(pt(0,1.536,-.185),[.13,.155,.13],skin,6);
  m.ball(pt(0,1.568,-.233),[.121,.044,.119],navy,5);
  m.ball(pt(0,1.636,-.176),[.15,.106,.154],silver,7);
  if(!economy)for(const d of [-1,1]){
    m.tube(pt(d*.131,1.61,-.177),pt(d*.044,1.405,-.229),.014,.012,shorts,3);
    m.tube(pt(d*.051,1.706,-.083),pt(d*.051,1.703,-.266),.025,.023,shorts,3);
  }
  m.tube(pt(.164,1.137,-.321),pt(.164,1.323,-.321),.048,.046,silver,6);
  m.tube(pt(.164,1.323,-.321),pt(.164,1.361,-.321),.047,.016,shirt,6);
}

// The same stop is reachable from either direction. Its terrace is level,
// even at the summit, with a retaining wall cut into the uphill verge.
function coffeeHouse(m,stop,economy,rng){
  const p=at({...stop,dir:1}),side=stop.side;
  const deck=.22+abs(p.grade)*8.5;
  const q=(x,h,d)=>[p.x+p.fx*x-p.fz*d*side,p.y+deck+h,p.z+p.fz*x+p.fx*d*side];
  const tile=[.67,.57,.47],teal=[.032,.399,.354],apricot=[1,.339,.087];
  const accent=stop.edge===7||stop.edge===25||stop.edge===29?teal:apricot;
  const normal=[side*p.fz,0,-side*p.fx];
  const facade=(x,y,w,h,d,c,k=0)=>m.quad(q(x,y,d),q(x+w,y,d),q(x+w,y+h,d),q(x,y+h,d),c,normal,k);
  const roof=(w,d1,d2,h1,h2,c)=>m.quad(q(-w,h1,d1),q(w,h1,d1),q(w,h2,d2),q(-w,h2,d2),c,UP);
  roof(8,4.78,17,0,0,tile);
  facade(-8,-5,16,5,4.78,tile,19);
  facade(-8,-.18,16,.18,4.74,pale);
  facade(-6,0,12,4.4,10,pale,11);
  facade(-6,3.46,12,.86,9.96,accent);
  for(let j=-2;j<=2;j++){
    const x=j*2.34-1.07;
    facade(x,0,2.14,3.14,9.925,metal);
    facade(x+.07,j?.4:.07,2,j?2.51:2.84,9.86,metal,12);
    facade(x+1.03,0,.08,3,9.78,metal);
  }
  roof(6.5,9.38,13.3,4.25,6,metal);
  roof(6.5,13.3,17.2,6,4.25,metal);
  for(let j=-10;j<10;j++){
    const x=j*.6,u=(j+1)*.6,col=j%2?pale:accent;
    m.quad(q(x,3.44,10),q(u,3.44,10),q(u,2.72,7.86),q(x,2.72,7.86),col,UP);
    facade(x,2.43,.6,.29,7.86,col);
  }
  for(const d of [-1,1]){
    const end=(x,y,z)=>q(x*d,y,z),n=[p.fx*d,0,p.fz*d];
    m.quad(end(8,-5,4.78),end(8,-5,17),end(8,0,17),end(8,0,4.78),tile,n,19);
    m.quad(end(6,0,10),end(6,0,16.9),end(6,4.4,16.9),end(6,4.4,10),pale,n,11);
    m.quad(end(6,4.38,10),end(6,4.38,16.9),end(6,6,13.3),end(6,6,13.3),timber,n);
    m.quad(end(6.04,.46,10.84),end(6.04,.46,16),end(6.04,3.25,16),end(6.04,3.25,10.84),metal,n,12);
    for(const z of [10.8,12.53,14.25,15.98])
      m.quad(end(6.08,.41,z),end(6.08,.41,z+.105),end(6.08,3.31,z+.105),end(6.08,3.31,z),timber,n);
    for(const h of [.38,2.48,3.24,4.25])
      m.quad(end(6.09,h,10.57),end(6.09,h,16.29),end(6.09,h+.115,16.29),end(6.09,h+.115,10.57),accent,n);
    // Keep the upper terrace accessible from the uphill side.
    if(d*p.grade>=0){
      for(let i=0;i<3;i++){
        const u=8+i*.39,v=u+.39,h=-i*.183;
        m.quad(end(u,h,5.3),end(v,h,5.3),end(v,h,7.3),end(u,h,7.3),pale,UP);
        m.quad(end(v,h,5.3),end(v,h,7.3),end(v,h-.2,7.3),end(v,h-.2,5.3),tile,n);
      }
    }
    if(deck>.54){
      for(const h of [.46,1.01]){
        m.tube(end(0,h,4.94),end(8,h,4.94),.043,.043,metal,5);
        m.tube(end(8,h,7.55),end(8,h,16),.043,.043,metal,5);
      }
      for(let i=0;i<=8;i+=2){
        m.tube(end(i,0,4.94),end(i,1.02,4.94),.058,.058,metal,5);
        m.tube(end(8,0,7.6+i),end(8,1.02,7.6+i),.058,.058,metal,5);
      }
    }
    // A backlit cup faces each approach. All the detail is drawn in the
    // single landscape pass, with no per-stop textures or DOM overlays.
    m.tube(end(6.97,0,6.39),end(6.97,4.51,6.39),.07,.07,metal,6);
    m.tube(end(6.97,4.46,6.39),end(6.97,4.46,4.68),.054,.054,metal,5);
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]])
      m.vertex(end(6.97,3.63+v*.81,5.51+u*.81*side*d),n,accent,u,v,40);
    // Sun shades, café tables and a guest beside each table.
    m.tube(end(3.48,0,6.42),end(3.48,2.49,6.42),.057,.045,metal,5);
    m.tube(end(3.48,.76,6.42),end(3.48,.84,6.42),.64,.64,timber,8);
    m.tube(end(3.48,.84,6.04),end(3.48,1.01,6.04),.065,.081,pale,6);
    const rim=a=>end(3.48+cos(a)*1.4,2.13,6.42+sin(a)*1.4);
    for(let j=0;j<10;j++)m.quad(rim(j*TAU/10),rim((j+1)*TAU/10),end(3.48,2.64,6.42),end(3.48,2.64,6.42),j%2?pale:accent,UP);
    const [x,y,z]=end(2.57,.12,5.9);
    if(d>0)supporter(m,{...p,x,y,z},0,d*3,rng);
    else terraceRider(m,(x,h,w=0)=>end(2.53+x,h,5.83+w),accent,economy);
  }
  if(!economy){
    // Road bike resting against the rack at the centre of the terrace.
    const black=[.04,.05,.064],bike=(x,h)=>q(x,h,5.4+h*.17);
    m.tube(q(-1.3,.57,5.63),q(1.3,.57,5.63),.049,.049,metal,6);
    for(const d of [-1,1]){
      m.tube(q(d*1.3,.57,5.63),q(d*1.3,0,5.63),.047,.047,metal,5);
      const tyre=(a,r)=>bike(.55*d+r*cos(a),.35+r*sin(a));
      for(let j=0;j<16;j++){
        const a=j*TAU/16,b=(j+1)*TAU/16;
        m.quad(tyre(a,.34),tyre(a,.3),tyre(b,.3),tyre(b,.34),black,normal);
      }
    }
    const A=bike(-.55,.35),B=bike(.55,.35),C=bike(-.09,.28),D=bike(-.25,.87),E=bike(.38,.82);
    for(const [a,b] of [[A,C],[C,D],[A,D],[D,E],[E,C],[B,E]])m.tube(a,b,.031,.024,apricot,5);
    m.tube(bike(-.38,.91),bike(-.15,.91),.05,.02,black,5);
  }
}

// Index features once per road object. Rotating through imported courses
// replaces road 24 entirely, so its shelf of signs expires with the geometry.
const passCache=new WeakMap();
export function passFeatures(road){
  if(passCache.has(road))return passCache.get(road);
  const {points,source,length,climb,id:edge}=road;
  const turns=[],sites=new Map(),pack={turns,sites};
  passCache.set(road,pack);
  if(road.gain<100||edge===IMPORTED&&!source?.key&&!source?.continent)return pack;
  const place=(site)=>{
    // A gallery can cover the usual 46 m sight line. Warn before
    // entering it. A kilometre board, however, must never be moved.
    if(site.type==="bend"){
      let n=0;
      while(portal(edge,site.s)&&n++<52)site.s-=site.dir*10;
    }
    const {s}=site;
    if(s<8||s>=length||portal(edge,s)||cafeAt(edge,s,26))return;
    let lo=0,hi=points.length-1;
    while(hi-lo>1){
      const i=(lo+hi)>>1;
      if(points[i].s<=s)lo=i;else hi=i;
    }
    if(!sites.has(hi))sites.set(hi,[]);
    sites.get(hi).push(site);
  };
  // A hairpin's apex is where the recorded tangent turns fastest. Later
  // summit courses space bends unevenly, by up to hundreds of metres.
  for(let i=1;i<points.length-1;i++){
    const p=points[i],k=abs(p.bend);
    if(k<abs(points[i-1].bend)||k<=abs(points[i+1].bend))continue;
    if(source?.turns){turns.push(p);continue;}
    if(k<.005||p.s<290||p.s>length-290)continue;
    const a=at({edge,s:p.s-140,dir:1}),b=at({edge,s:p.s+140,dir:1});
    if(a.fx*b.fx+a.fz*b.fz>-.11)continue;
    if(turns.length&&p.s-turns.at(-1).s<155){
      if(k>abs(turns.at(-1).bend))turns[turns.length-1]=p;
    }else turns.push(p);
  }
  if(source?.turns){
    turns.sort((a,b)=>abs(b.bend)-abs(a.bend));
    turns.splice(source.turns);
    turns.sort((a,b)=>a.s-b.s);
  }
  for(const dir of [1,-1]){
    for(const [i,p] of turns.entries()){
      const s=p.s-46*dir;
      // The sign is on the outside of the curve. Its chevron points
      // along the actual approach, including for descending riders.
      place({type:"bend",s,dir,side:-Math.sign(p.bend)*dir,number:dir>0?i+1:turns.length-i});
    }
    if(source?.continent){
      // Each col has a local countdown, down to the final kilometre.
      for(const peak of source.continent.climbs||[]){
        place({type:"pass",s:peak.s-10*dir,dir,height:Math.round(peak.y)});
        for(let km=1;km<=3;km++){
          const s=peak.s-km*1000*dir;
          if(s<175||s>length-175)break;
          const low=at({edge,s,dir}),high=at({edge,s:s+dir*1000,dir});
          const grade=Math.round((high.y-low.y)/10);
          if(grade<2)break;
          place({type:"stone",s,dir,km,grade});
        }
      }
      continue;
    }
    for(let km=1;;km++){
      const s=climb-km*1000*dir;
      if(s<175||s>length-175)break;
      const start=at({edge,s,dir}),end=at({edge,s:s+dir*1000,dir});
      const grade=Math.round((end.y-start.y)/10);
      place({type:"stone",s,dir,km,grade});
    }
    if(dir>0||length>climb+100){
      place({type:"pass",s:climb-10*dir,dir,height:Math.round(road.peak)});
      place({type:"paint",s:climb-91*dir,dir});
      place({type:"paint",s:climb-36*dir,dir});
    }
  }
  if(road.peak>950){
    place({type:"refuge",s:climb-385,dir:1});
    place({type:"glider",s:climb-72,dir:1});
  }
  return pack;
}
export function summitBend(road,s,dir){
  const {turns}=passFeatures(road);
  if(dir===1){
    const index=turns.findIndex(p=>p.s>=s);
    return index<0?turns.length:index+1;
  }
  for(let i=turns.length-1;i>=0;i--)if(turns[i].s<=s)return turns.length-i;
  return turns.length;
}

// Flat lettering, in sign-local metres. Using strips keeps the text
// sharp at any resolution without allocating a texture per marker.
const segments=[[0,1,1,1],[1,1,1,.5],[1,.5,1,0],[0,0,1,0],[0,.5,0,0],[0,1,0,.5],[0,.5,1,.5]];
const glyphs={
  A:[[0,0,.5,1],[.5,1,1,0],[.18,.4,.82,.4]],L:[[0,1,0,0],[0,0,1,0]],
  E:[segments[0],segments[3],segments[6],[0,1,0,0]],Z:[segments[0],segments[3],[0,0,1,1]],
  m:[[0,0,0,.72],[0,.72,1,.72],[.5,.72,.5,0],[1,.72,1,0]],
  k:[[0,0,0,1],[0,.3,1,.78],[.33,.46,1,0]],"-":[segments[6]],
  "%":[[0,0,1,1],[.12,.78,.12,.91],[.88,.09,.88,.22]]
};
for(const [digit,mask] of [63,6,91,79,102,109,125,7,127,111].entries())
  glyphs[digit]=segments.filter((_,i)=>mask&(1<<i));
glyphs[1]=[[.14,.77,.55,1],[.55,1,.55,0],[.13,0,.93,0]];
function lettering(m,text,v,y,height,width,col,n){
  const cell=width/text.length;
  for(let j=0;j<text.length;j++){
    for(const [x0,y0,x1,y1] of glyphs[text[j]]){
      const x=(j+.16+x0*.68)*cell-width*.5,b=y+y0*height;
      const dx=(x1-x0)*cell*.68,dy=(y1-y0)*height;
      const w=min(cell*.068,height*.062)/hypot(dx,dy);
      const pt=(t,d)=>v(x+dx*t+dy*w*d,b+dy*t-dx*w*d);
      m.quad(pt(-w,-1),pt(-w,1),pt(1+w,1),pt(1+w,-1),col,n);
    }
  }
}
const lime=[.88,.99,.76],ivory=[1,.978,.89],navy=[.01,.079,.123],marigold=[1,.532,.044];
// Direction, phase and range are attached to each section of cloth.
// The hoist remains fixed to the pole in still and gusty conditions.
function pennant(m,p,d,economy,streamer=false){
  const pole=pointAt(p,streamer?3.24:4.14,d),steps=economy?4:8;
  m.tube(pointAt(p,-.91,d),pole,.052,.038,metal,5);
  for(let i=0;i<steps;i++)for(let row=0;row<3;row++){
    const col=row===1?ivory:d<0?[.99,.274,.064]:[.063,.656,.597];
    for(const [u,h] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
      const t=(u+i)/steps,v=(h+row)/3;
      const cloth=streamer&&i===steps-1?marigold:col;
      m.vertex(pole,UP,cloth,t,streamer?.5+(v-.5)*(.82-.58*t):v,48);
    }
  }
}

// Summit routes reverse here. Extend the tarmac into a shallow lay-by
// with a finish stripe and a view over the barrier, instead of ending
// the asphalt abruptly in the snow. No virtual kilometres are added.
function lookout(m,road){
  const p=road.points.at(-1),lift=roadLift(road.id);
  const pt=(x,h,f)=>[p.x-p.fz*x+p.fx*f,p.y+lift+h,p.z+p.fx*x+p.fz*f];
  const edge=(i,h)=>pt(4.5*cos(PI*i/16),h,5.82*sin(PI*i/16));
  for(let i=0;i<16;i++){
    for(const pos of [pt(0,0,0),edge(i,0),edge(i+1,0)])m.vertex(pos,UP,[1,0,0],0,0,39);
    m.quad(edge(i,0),edge(i+1,0),edge(i+1,-1),edge(i,-1),metal);
    m.quad(edge(i,.41),edge(i+1,.41),edge(i+1,.67),edge(i,.67),[.48,.51,.53],UP);
    m.tube(edge(i,.67),edge(i+1,.67),.041,.041,pale,4);
    if(i%2===0)m.tube(edge(i,-.27),edge(i,.67),.086,.074,metal,5);
  }
  const paint=(i,j)=>{
    const r=at({edge:road.id,s:road.length-1.8+j*.41,dir:1});
    return pointAt(r,lift+.012,(i-8)*.41);
  };
  for(let i=0;i<16;i++)for(let j=0;j<2;j++)
    m.quad(paint(i,j),paint(i+1,j),paint(i+1,j+1),paint(i,j+1),(i+j)%2?ivory:navy,UP);
  for(const d of [-1,1])pennant(m,{...p,x:p.x+p.fx*1.7,z:p.z+p.fz*1.7},d*4.28,true);
}

function ascentDetail(m,road,site,ground,economy){
  const {type,s,dir}=site,edge=road.id,p=at({edge,s,dir});
  if(type==="paint"){
    if(abs(p.bend)>.009||road.id===27)return;
    const paint=(x,y)=>{
      const r=at({edge,s:s+y*dir,dir});
      return pointAt(r,roadLift(edge)+.014,x+1.94);
    };
    lettering(m,"ALLEZ",paint,0,2.48,2.77,ivory,UP);
    return;
  }
  if(type==="glider"){
    if(!economy)sailplane(m,p);
    return;
  }
  if(type==="refuge"){
    refuge(m,p,ground,economy);
    return;
  }
  const pass=type==="pass",turn=type==="bend",side=site.side||1;
  const offset=side*(pass?6.8:6.25),n=[-p.fx,0,-p.fz];
  const pt=(x,h,d=0)=>[p.x-p.fz*(offset+x)+d*p.fx,p.y+h,p.z+p.fx*(offset+x)+d*p.fz];
  const [x,,z]=pt(0,0),g=ground(x,z);
  if(g.dist<abs(offset)-.25||abs(g.y-p.y)>.75||inWater(x,z))return;
  const w=pass?1.29:.765,base=pass?1.11:.95,top=pass?2.86:2.66;
  const bar=(low,high,col,d)=>m.quad(pt(-w,low,d),pt(w,low,d),pt(w,high,d),pt(-w,high,d),col,n);
  for(const x of pass?[-.94,.94]:[0])m.tube(pt(x,-1.1,.085),pt(x,top-.1,.085),.072,.054,metal,5);
  bar(base,top,metal,.07);
  for(const sign of [-1,1])m.quad(pt(sign*w,base),pt(sign*w,top),pt(sign*w,top,.07),pt(sign*w,base,.07),metal);
  bar(base,top,turn?navy:ivory,0);
  const text=(x,y)=>pt(x,y,-.018);
  if(turn){
    lettering(m,String(site.number).padStart(2,"0"),text,1.18,.6,.99,ivory,n);
    for(const k of [-1,0,1])for(const y of [-.265,.265]){
      const x=k*.413*side;
      m.quad(text(x+.164*side,2.22+y),text(x-.045*side,2.22),text(x-.214*side,2.22),text(x,2.22+y),marigold,n);
    }
  }else if(pass){
    bar(1.95,top,navy,-.008);
    const peak=(x,w,y,c)=>m.quad(text(x-w,2.06),text(x+w,2.06),text(x+.01,y),text(x,y),c,n);
    peak(.35,.52,2.59,lime);peak(-.2,.66,2.772,ivory);
    lettering(m,site.height+"m",text,1.29,.52,2.12,navy,n);
  }else{
    bar(1.82,top,marigold,-.009);
    lettering(m,site.km+"km",text,1.99,.514,1.31,navy,n);
    lettering(m,site.grade+"%",text,1.15,.48,1.21,navy,n);
  }
}

// A distant sailplane circles the thermal above the pass. The packed
// anchor is shared by the fuselage, wings and tail even at a tile edge.
function sailplane(m,p){
  const v=(w,y,d)=>[p.x+w,p.y+88+y,p.z+d];
  const first=m.data.length;
  m.tube(v(0,0,-3.9),v(0,0,1.33),.114,.463,ivory,6);
  m.tube(v(0,0,1.33),v(0,0,2.61),.463,.025,ivory,6);
  m.ball(v(0,.379,1.13),[.4,.39,.88],navy,6);
  for(const d of [-1,1]){
    m.quad(v(0,.13,-.61),v(8.3*d,.76,-1.32),v(8.3*d,.76,-.842),v(0,.13,.69),ivory,UP);
    m.quad(v(8.3*d,.76,-1.32),v(9*d,1.08,-1.45),v(9*d,1.08,-1.07),v(8.3*d,.76,-.842),marigold,UP);
    m.quad(v(0,1.52,-4.22),v(1.84*d,1.52,-4.42),v(1.84*d,1.52,-4),v(0,1.52,-3.44),ivory,UP);
  }
  m.quad(v(0,0,-3.98),v(0,1.54,-4.11),v(0,1.54,-3.6),v(0,0,-2.89),marigold,[1,0,0]);
  for(let k=first;k<m.data.length;k+=12){
    m.data[k+9]=p.x;m.data[k+10]=p.z;m.data[k+11]=50;
  }
}

// Warm timber walls on a stone plinth, a deep pitch to shed snow and
// shutters facing the road. Test all four corners against adjacent hairpins.
function refuge(m,p,ground,economy){
  for(const side of [-1,1]){
    const v=(f,y,d=0)=>[p.x+p.fx*f-p.fz*side*(d+14),p.y+y,p.z+p.fz*f+p.fx*side*(d+14)];
    const clear=[-6,6].every(f=>[-4,4].every(d=>{
      const [x,,z]=v(f,0,d),g=ground(x,z);
      return g.dist>8&&abs(g.y-p.y)<4&&!inWater(x,z);
    }));
    if(!clear)continue;
    const wall=[.45,.226,.111],stone=[.52,.48,.405],slate=[.119,.164,.188];
    for(const h of [-1,1]){
      const rect=(x,y,w,t,d,c,k=0)=>m.quad(v(x,y,h*d),v(x+w,y,h*d),v(x+w,y+t,h*d),v(x,y+t,h*d),c,[-h*p.fz*side,0,h*p.fx*side],k);
      rect(-6,-5,12,6,4,stone,19);rect(-6,1,12,4.1,4,wall,11);
      const sign=h*6;
      m.quad(v(sign,-5,-4),v(sign,-5,4),v(sign,5.1,4),v(sign,5.1,-4),wall,null,11);
      m.quad(v(sign,5,-4),v(sign,5,4),v(sign,8.2),v(sign,8.2),timber,null,11);
      m.quad(v(-6.92,4.5,5*h),v(-6.92,8.3),v(6.92,8.3),v(6.92,4.5,5*h),p.y>2050?ivory:slate,[-h*side*p.fz*.61,.8,h*side*p.fx*.61]);
      rect(-.94,.4,1.88,3.41,4.12,slate);
      for(const x of [-4.91,-2.87,1.51,3.55]){
        rect(x-.12,1.86,1.6,1.92,4.09,pale);
        rect(x,2,1.36,1.64,4.13,navy,12);
        rect(x+.64,2,.08,1.64,4.17,ivory);
        if(!economy)for(const u of [-.36,1.44])rect(x+u,1.89,.29,1.87,4.11,[.04,.265,.224]);
      }
    }
    m.tube(v(3.65,4,-1),v(3.65,9.16,-1),.59,.59,stone,5);
    m.tube(v(3.65,9.16,-1),v(3.65,9.45,-1),.71,.71,metal,5);
    return;
  }
}

// Tiny flocks lift off the shoulder when a rider approaches. The handful of
// vertices per bird share an anchor so there is no per-frame mesh rebuild.
function meadow(m,a,side,ground,surface,forest,i){
  const [x,,z]=pointAt(a,0,6.82*side),g=ground(x,z);
  if(g.dist<6.64||abs(g.y-a.y)>.62||inWater(x,z))return;
  if(forest){
    for(let k=0;k<11;k++){
      const t=sin(k*4.62+i),u=cos(k*7.91+i);
      const anchor=[x+t*3.2,g.y+.09,z+u*2.24],color=k%3?[.94,.45,.09]:[.724,.732,.203];
      for(const [w,b] of [[0,-1],[-.58,0],[0,1],[0,-1],[0,1],[.54,.24]])
        m.vertex(anchor,[t,u,k/11],color,w,b,51);
    }
  }else{
    for(let j=0;j<4;j++){
      const f=(j-1.5)*.83,d=side*(6.28+.38*sin(i+j));
      const X=a.x+a.fx*f-a.fz*d,Z=a.z+a.fz*f+a.fx*d;
      const anchor=[X,surface(X,Z,g.y)+.135,Z],away=[-a.fz*side,j*.877,a.fx*side];
      for(const sign of [-1,1]){
        for(const [w,b] of [[0,-.148],[0,.188],[.118,-.036],[0,.092],[.322,-.066],[.098,-.042]])
          m.vertex(anchor,away,j===2?timber:metal,w*sign,b,49);
      }
    }
  }
}

export function landmarks(m,{edge,a,b,i,joint},ground,rng,economy){
  // Leave both arch faces and their splayed approach walls clear of
  // summit pennants, spectators and kilometre stones.
  if(edge===VOLCANO&&(volcanoBridge(a.s)||atPortal(a,b)||isLavaPass(a.s)))return;
  const road=roads[edge],bay=edge===16||edge===21;
  const sign=approach(road,a,b);
  if(!joint?.shared&&road.gain>=100&&!earthCrossing(road,a)){
    const placements=passFeatures(road).sites.get(i);
    if(placements)for(const site of placements)ascentDetail(m,road,site,ground,economy);
  }
  if(sign?.guide){
    if(guideRoad(edge,sign.dir)===edge)destinationBoard(m,sign,ground);
  }
  else if(sign)directionBoard(m,sign,ground);
  const stop=cafeAt(edge,a.s,24);
  if(stop){
    if(a.s<=stop.s&&stop.s<b.s)coffeeHouse(m,stop,economy,rng);
    // Leave the summit cable car in place above the terrace.
    if(edge!==30)return;
  }
  if(joint?.shared||earthCrossing(road,a))return;
  const station=bay&&a.s>630&&a.s<900;
  const special=!!road.source?.key;
  if(special&&b===road.points.at(-1))lookout(m,road);
  const zone=road.source?.key,area=biomeAt(a.x,a.z,road);
  // Jointed limestone spires, glacier séracs and stepped sandstone buttes.
  const limestone=(edge===23||zone==="summit5"||area==="fjords")&&a.y>550;
  const ice=(edge===22||edge===30||zone==="summit7"||area==="alpine")&&a.y>1040;
  const desert=edge===20||zone==="summit8"||area==="desert"&&!earthTown(road,a);
  // A fractured rock outcrop is tied to its survey station. Both detail
  // budgets retain its position and silhouette, including on a descent.
  const seam=floor(a.s/169);
  if((limestone||ice||desert)&&floor(b.s/169)!==seam&&abs(a.s-road.climb+385)>29&&!earthTown(road,a)){
    const side=seam%2?-1:1;
    const d=side*(ice?19+rng()*14:43+rng()*26);
    const [x,,z]=pointAt(a,0,d),g=ground(x,z);
    const top=(ice?6:limestone?44:21)*(.58+rng());
    const width=ice?4:limestone?9:13;
    if(g.dist>width*1.65&&!inWater(x,z)){
      for(let j=0;j<(economy?2:3);j++){
        const X=x+a.fx*j*width*.84,Z=z+a.fz*j*width*.84;
        const footing=ground(X,Z);
        if(footing.dist<width*1.65||inWater(X,Z))continue;
        const high=top*(j===1?1:.47+rng()*.34);
        boulder(m,X,footing.y-1,Z,width,desert,rng,{high,ice});
      }
    }
  }
  if(area&&a.y<130&&floor(a.s/298)!==floor(b.s/298)){
    // The continental sea is inside the ring. Make room for both the
    // moored hull and the 40 m sailing turn before emitting any rigging.
    const berth=260/hypot(a.x,a.z),x=a.x*(1-berth),z=a.z*(1-berth);
    if(inWater(x,z)&&inWater(x-16,z)&&inWater(x+16,z)&&inWater(x,z-16)&&inWater(x,z+16))
      yacht(m,x,z,rng()*PI,13+7*rng(),false,(u,v)=>inWater(u,v)?-9:1);
  }
  const crosses=metres=>a.s<=metres&&b.s>metres;
  if(bay&&b.s>944&&a.s<1094)suspension(m,a,b,i,944);
  const rail=railwayNear(road,a.s);
  if(rail&&crosses(rail))crossing(m,at({edge,s:rail,dir:1}),false);
  if(!stop&&(edge>IMPORTED||road.source?.earth||area))regionalDetail(m,edge,a,b,i,ground,rng,economy,area);
  if(area&&a.y>930&&road.source.continent.climbs?.some(p=>crosses(p.s-540)))crossing(m,a,true);
  if(cascades(edge).some(crosses))cascade(m,a,rng);
  if(edge===30&&(crosses(10590)||crosses(16210)||crosses(39940)||crosses(46860)))crossing(m,a,true);
  if(special||edge>=17&&edge<IMPORTED&&!bay||edge===30){
    if(crosses(155)||crosses(road.climb-240)||crosses(road.climb-1870))crossing(m,a,true);
  }
  // Put the poles on the outer shoulder, leaving room for the crowd.
  const summit=road.gain>150&&abs(a.s-road.climb)<118;
  if((summit||bay&&station)&&i%(economy?9:5)===2&&!stop&&!portal(edge,a.s)
    &&abs(a.s-road.climb)>17&&abs(a.s-windAnchor(road,bay))>10){
    for(const side of [-1,1]){
      if(station&&side===1)continue;
      const d=side*6.42,[x,,z]=pointAt(a,0,d),g=ground(x,z);
      if(!approach(road,a,b,7)&&g.dist>6.1&&abs(g.y-a.y)<.75)pennant(m,a,d,economy);
    }
  }
  const fan=crowds(edge,a.s);
  if(fan&&i%(economy?3:2)===0){
    const board=approach(road,a,b,4);
    for(const side of [-1,1]){
      if(board?.guide||board?.dir===side||summit&&abs(a.s-road.climb)<24&&(side===1||!special))continue;
      const offset=side*5.11,[x,,z]=pointAt(a,0,offset);
      if(ground(x,z).dist>4.76){
        supporter(m,a,offset,i+side,rng);
        if(summit&&!economy&&i%4===0){
          const friend=at({edge,s:a.s+1.49,dir:1});
          supporter(m,friend,offset+side*.21,i*3,rng);
        }
      }
    }
  }
  if(bay){
    if(i%9===0&&!approach(road,a,b,3)){
      for(const d of [-1,1]){
        const base=pointAt(a,-1,d*4.48),top=pointAt(a,5.65,d*4.48);
        m.tube(base,top,.066,.052,metal,5);
        m.quad(top,pointAt(a,5.65,d*5.82),pointAt(a,3.38,d*5.82),pointAt(a,3.38,d*4.48),
          i%2?[1,.291,.08]:[.082,.73,.72],UP,23);
      }
    }
    if(i%12===0&&a.s>300&&a.s<road.length-300){
      const [x,,z]=pointAt(a,0,-(48+rng()*40));
      yacht(m,x,z,rng()*PI,16+rng()*10,true);
    }
    if(station){
      // Reuse the road endpoints so adjoining terraces and canopies meet.
      const strip=(h,s,y,t,col,n)=>m.quad(pointAt(a,h,s),pointAt(b,h,s),pointAt(b,y,t),pointAt(a,y,t),col,n);
      for(let j=0;j<7;j++){
        const start=7+j*1.1,h=.31+j*.61;
        strip(h,start,h,start+1.1,j%2?pale:[.15,.47,.56],UP);
        strip(h-.62,start,h,start,metal,[a.fz,0,-a.fx]);
        if(j===i%6 && i%(economy?5:2)===1)supporter(m,{...a,y:a.y+h},start+.55,i,rng);
      }
      strip(7.5,6,8,16,pale,[0,-1,0]);
      strip(7.14,6,7.5,6,[.07,.41,.46],[a.fz,0,-a.fx]);
      if(i%4===1)m.tube(pointAt(a,-.5,13),pointAt(a,8,13),.16,.12,metal);
    }
    return;
  }
  if(edge===1 && i%7===2 && a.s>155&&a.s<road.length-155){
    const d=19+rng()*11,[x,,z]=pointAt(a,0,d),g=ground(x,z);
    if(g.dist>14)tower(m,a,d,24+rng()*56,6+rng()*4,g.y-6,[.25,.32,.415]);
  }
  if((edge===2||edge===3||edge===18||edge===19||edge===IMPORTED)&&a.y<670&&i%43===0){
    const d=12+rng()*5,[x,,z]=pointAt(a,0,d),g=ground(x,z);
    if(g.dist>10&&g.y>1)grazing(m,{...a,y:g.y},d,rng);
  }
  if((edge===4||edge===20)&&i%29===1){
    const [x,,z]=pointAt(a,0,22),g=ground(x,z);
    if(g.dist>12){
      // An eroded sandstone butte with a fallen block at its foot. Its own
      // seed leaves every later placement on the tile where it was.
      const h=9+24*rng();
      let seed=floor(abs(x*73.1+z*19.7))%2147483646+1;
      const own=()=>(seed=seed*16807%2147483647)/2147483647;
      boulder(m,x,g.y-1,z,7.4,true,own,{high:h});
      const a2=own()*TAU,[u,w]=[x+cos(a2)*11,z+sin(a2)*11],f=ground(u,w);
      if(f.dist>8)boulder(m,u,f.y-1,w,3.6,true,own,{high:h*(.25+.2*own())});
    }
  }
  if((edge>=17&&edge<IMPORTED||edge===30)&&a.y>900&&i%35===2){
    for(const side of [-1,1]){
      const d=5.2*side;
      m.tube(pointAt(a,-.45,d),pointAt(a,2.02,d),.061,.045,[.95,.42,.07],5);
      m.tube(pointAt(a,1.61,d),pointAt(a,1.83,d),.052,.052,pale,5);
    }
  }
}

// Transport rides on local road axes. The vertex shader moves whole cabins
// with a shared clock, so the streams never allocate a mesh per animation.
function crossing(m,a,lift){
  const pier=[.37,.41,.47],red=[.93,.17,.073],glass=[.075,.21,.31];
  const pt=(s,y,z=0)=>[a.x-a.fz*s+a.fx*z,a.y+y,a.z+a.fx*s+a.fz*z];
  const box=(l,r,b,t,w,c)=>{
    for(const d of [-1,1]){
      m.quad(pt(l,b,w*d),pt(r,b,w*d),pt(r,t,w*d),pt(l,t,w*d),c,[d*a.fx,0,d*a.fz]);
      const end=d===1?r:l;
      m.quad(pt(end,b,-w),pt(end,b,w),pt(end,t,w),pt(end,t,-w),c,[-a.fz*d,0,a.fx*d]);
    }
    for(const y of [b,t])m.quad(pt(l,y,-w),pt(r,y,-w),pt(r,y,w),pt(l,y,w),c,y===b?[0,-1,0]:UP);
  };
  if(lift){
    const wire=s=>pt(s,13+.0015*s*s+.085*s);
    for(let j=-96;j<96;j+=6)m.tube(wire(j),wire(j+6),.067,.067,metal,4);
    for(const s of [-96,96]){
      m.tube(pt(s,-39),wire(s),1.05,.52,pier,6);
      m.tube(pt(s-1,wire(s)[1]-a.y),pt(s+1,wire(s)[1]-a.y),.44,.44,metal,6);
    }
    movingPart(m,25,-a.fz,()=>{
      m.tube(pt(0,11.5),pt(0,13),.12,.12,metal,5);
      box(-1.64,1.64,9,9.95,1.13,red);
      box(-1.59,1.59,9.95,11.34,1.08,glass);
      box(-1.68,1.68,11.34,11.6,1.15,pale);
      for(const d of [-1,1])m.tube(pt(0,9.9,d*1.09),pt(0,11.4,d*1.09),.056,.056,pale,4);
    },()=>a.fx);
  }else{
    box(-125,125,8.7,9.6,1.92,pier);
    for(let i=-7;i<=7;i++)if(i)m.tube(pt(i*16,-32),pt(i*16,9),1.22,.85,pier,8);
    for(const d of [-1,1])m.tube(pt(-125,9.8,d*.74),pt(125,9.8,d*.74),.115,.115,metal,4);
    // Both train ends are inside a covered portal when the shared
    // clock wraps, avoiding a carriage materialising over the valley.
    for(const d of [-1,1]){
      const lo=d>0?99:-157,hi=d>0?157:-99;
      box(lo,hi,8.67,9.59,2.13,pier);
      box(lo,hi,14.71,15.16,2.34,pier);
      for(const side of [-1,1]){
        const w=2.04*side;
        m.quad(pt(lo,9.59,w),pt(hi,9.59,w),pt(hi,14.74,w),pt(lo,14.74,w),pier);
        m.tube(pt(lo,14.67,w),pt(hi,14.67,w),.096,.096,metal,4);
      }
      m.tube(pt(152*d,-31),pt(152*d,9),1.22,.85,pier,7);
    }
    movingPart(m,26,-a.fz,()=>{
      for(let i=-1;i<=1;i++){
        const l=i*14;
        box(l-6.82,l+6.82,9.84,10.5,1.3,metal);
        box(l-6.83,l+6.83,10.5,11.55,1.49,red);
        box(l-6.71,l+6.71,11.55,12.74,1.44,glass);
        box(l-6.77,l+6.77,12.74,13.02,1.48,pale);
        for(const d of [-1,1]){
          const w=1.51*d;
          m.quad(pt(l-6.7,11.11,w),pt(l+6.7,11.11,w),pt(l+6.7,11.34,w),pt(l-6.7,11.34,w),ivory);
          for(const x of [-5.35,5.35]){
            m.quad(pt(l+x-.45,10.45,w),pt(l+x+.45,10.45,w),pt(l+x+.45,12.69,w),pt(l+x-.45,12.69,w),navy);
            m.tube(pt(l+x,10.13,w*.68),pt(l+x,10.13,w*.91),.29,.29,navy,6);
          }
        }
        if(i===0){
          box(-2.4,2.4,13,13.42,1.08,metal);
          m.tube(pt(-1,13.42),pt(.41,14.2),.053,.053,red,4);
          m.tube(pt(.41,14.2),pt(-.39,14.36),.053,.053,metal,4);
        }
        for(let k=-6;k<7;k+=2)for(const d of [-1,1])
          m.tube(pt(l+k,11.52,1.46*d),pt(l+k,12.8,1.46*d),.066,.066,pale,4);
      }
    },()=>a.fx);
  }
}
function cascade(m,a,rng){
  const rock=[.425,.445,.446];
  const at=(s,y,d)=>[a.x-a.fz*d+a.fx*s,a.y+y,a.z+a.fx*d+a.fz*s];
  for(let i=0;i<10;i++){
    const x=i*2.3-11;
    m.tube(at(x,-8,21),at(x,13+6*rng(),21),6,3.6,rock,6);
  }
  for(let i=-6;i<6;i++){
    const strip=(s,t)=>at(s*.44+.25*sin(s+t),15-t*t*16,17.6-5*t);
    for(let k=0;k<7;k++){
      const t=k/7,u=(k+1)/7;
      m.quad(strip(i,t),strip(i+1,t),strip(i+1,u),strip(i,u),[.62,.84,.96],[a.fz,.33,-a.fx],27);
    }
    m.ball(at(i*.51,.25,12+rng()),[.57,.22+rng(),.83],pale,5);
  }
}
function suspension(m,a,b,i,start){
  for(const side of [-1,1]){
    const pole=(p,y)=>pointAt(p,y,side*4.63);
    const cable=p=>pole(p,3.6+14*((p.s-start-75)/75)**2);
    m.tube(cable(a),cable(b),.111,.111,metal,5);
    if(i%2===1)m.tube(pole(a,.3),cable(a),.044,.044,pale,4);
    if(a.s<=start&&b.s>start||a.s<start+150&&b.s>=start+150){
      m.tube(pole(a,-9),pole(a,19.5),.72,.41,[.07,.34,.42],7);
      if(side===1)m.tube(pole(a,16),pointAt(a,16,-4.63),.43,.43,pale,7);
    }
    m.quad(pole(a,.28),pole(b,.28),pole(b,.63),pole(a,.63),metal,UP);
  }
}

// Windmills, pantile cottages and lakeside villages follow the local road
// tangent. The terrain query also checks the other side of a switchback.
function regionalDetail(m,edge,a,b,i,ground,rng,economy,area){
  const road=roads[edge],earth=road.source?.continent||road.source?.earth;
  const town=earth?earthTown(road,a):village(edge,a.s);
  const marsh=edge===29||earth?.id==="norfolk"||earth?.id==="suffolk"||area==="plains";
  const italy=edge===25||edge===31||earth?.id==="mallorca"||area==="coast"||area==="hills";
  const alps=edge===30||(area||earth?.terrain)==="alpine"||area==="fjords";
  const nordic=area==="forest"||area==="lakes"||area==="fjords";
  if(portal(edge,a.s)||a.s<130||roads[edge].length-a.s<130)return;
  const frame=d=>{
    const [x,,z]=pointAt(a,0,d),g=ground(x,z);
    if(g.y<1||g.dist<Math.abs(d)*.82||Math.abs(g.y-a.y)>6||earth&&inWater(x,z))return;
    return (f,h,s=0)=>[x+a.fx*f-a.fz*s,g.y+h+f*a.grade,z+a.fz*f+a.fx*s];
  };
  const mill=area==="plains"&&!town?floor((a.s+2170)/3100)!==floor((b.s+2170)/3100):
    marsh&&!earth&&[194,4010,8810,15100,18910].some(at=>a.s<=at&&b.s>at);
  if(mill){
    const q=frame(-21);
    if(q){
      const brick=[.51,.24,.14],slate=[.17,.18,.21];
      m.tube(q(0,-3),q(0,12),4.32,2.76,brick,16);
      m.tube(q(0,12),q(0,14.7),3.3,1.21,slate,16);
      m.tube(q(0,7.4),q(0,7.7),4.3,4.3,pale,14);
      m.tube(q(0,10),q(0,10,4.8),.57,.44,metal,8);
      for(let n=0;n<4;n++){
        const angle=n*PI/2;
        for(const [r,w] of [[.4,-.18],[8.55,-.18],[8.55,1.05],[.4,-.18],[8.55,1.05],[2.2,.56]]){
          // The rotor uses the hub position, its plane and local sail
          // coordinates, so all four sails turn around exactly one pivot.
          m.vertex(q(0,10,4.76),[a.fx,0,a.fz],pale,r*cos(angle)-w*sin(angle),r*sin(angle)+w*cos(angle),30);
        }
      }
      for(const h of [2.8,5.6,8.5])m.ball(q(0,h,4.12-h*.112),[.57,.78,.56],slate,6);
    }
  }
  if(town&&i%4===0&&rng()>.14){
    const side=marsh?1:i%8===0?1:-1;
    const q=frame(side*13.5);
    if(q){
      const h=(marsh?4.1:alps?8.4:6.2)+(rng()-.25)*1.45;
      const overhang=alps?5.15:4.16;
      const wall=nordic?(rng()<.57?[.59,.156,.134]:[.872,.589,.246]):alps?(rng()>.54?[.76,.59,.42]:[.98,.923,.851]):marsh?(rng()>.5?[.68,.52,.4]:[.93,.856,.748]):rng()>.5?[.98,.79,.56]:[.94,.85,.74];
      const roof=nordic?[.146,.189,.204]:alps?[.32,.22,.19]:[.68,.251,.135],shutter=italy?[.06,.32,.24]:metal;
      for(const sign of [-1,1]){
        const s=sign*3.75,f=sign*5.8;
        m.quad(q(-5.8,-3,s),q(5.8,-3,s),q(5.8,h,s),q(-5.8,h,s),wall,null,11);
        m.quad(q(f,-3,-3.75),q(f,-3,3.75),q(f,h,3.75),q(f,h,-3.75),wall,null,11);
        m.quad(q(f,h,-3.75),q(f,h,3.75),q(f,h+2),q(f,h+2),wall,null,11);
        m.quad(q(-6.15,h-.17,sign*overhang),q(-6.15,h+2.1),q(6.15,h+2.1),q(6.15,h-.17,sign*overhang),
          alps&&a.y>1300?[.87,.93,.97]:roof,[-a.fz*sign,.85,a.fx*sign]);
      }
      const rect=(x,y,w,height,d,c,k=0)=>{
        const pt=(f,h)=>q(f,h,-side*d);
        m.quad(pt(x,y),pt(x+w,y),pt(x+w,y+height),pt(x,y+height),c,[side*a.fz,0,-side*a.fx],k);
      };
      rect(-.86,-.4,1.72,3.16,3.8,shutter);
      for(const x of [-4.8,-2.53,.92,3.32])for(let y=1;y<h-1.42;y+=2.55){
        rect(x-.19,y-.14,1.86,1.82,3.81,pale);
        rect(x,y,1.48,1.52,3.87,[.12,.24,.31],12);
        rect(x+.69,y,.1,1.52,3.92,pale);
        if(italy||alps)for(const j of [-.36,1.48])rect(x+j,y,.35,1.52,3.92,shutter);
      }
      // Window boxes and awnings break up the repeated shutters. The
      // furthest awning edge still clears the full width of the pavement.
      if(!economy&&italy&&i%3!==0){
        const cloth=i%5?[.124,.42,.327]:[.82,.222,.125];
        for(let k=0;k<12;k++){
          const x=1.08+k*.32;
          const col=k%2?ivory:cloth;
          m.quad(q(x,2.78,-side*3.8),q(x+.32,2.78,-side*3.8),q(x+.32,2.37,-side*5.12),q(x,2.37,-side*5.12),col,UP);
          rect(x,2.19,.32,.18,5.12,col);
        }
      }
      if(!economy&&(italy||alps)){
        rect(-4.9,.72,4.01,.26,4.13,timber);
        for(let j=0;j<6;j++)
          m.ball(q(-4.68+j*.62,1.06,-side*4.03),[.39,.19,.23],j%3?[.12,.32,.124]:[.803,.194,.228],4);
      }
      for(const y of [3.23,5.78]){
        if(y>h-1)continue;
        rect(-5.86,y,11.72,.14,3.99,alps?timber:pale);
        if(!alps&&!italy)continue;
        m.quad(q(-5.66,y,-side*3.73),q(5.66,y,-side*3.73),q(5.66,y,-side*4.83),q(-5.66,y,-side*4.83),timber,UP);
        rect(-5.66,y,11.32,.13,4.83,timber);
        rect(-5.66,y+.84,11.32,.098,4.83,timber);
        for(let x=-5.62;x<5.66;x+=economy?.76:.38)rect(x,y,.082,.89,4.83,timber);
      }
      for(const f of [-5.98,5.98]){
        const pt=(y,z)=>q(f,y,z);
        for(const level of [.69,3.19,5.74]){
          if(level>h-1.66)continue;
          for(const z of [-2.6,.35]){
            m.quad(pt(level,z),pt(level,z+1.84),pt(level+1.6,z+1.84),pt(level+1.6,z),[.11,.25,.33],null,12);
            m.tube(q(f,level-.06,z-.15),q(f,level-.06,z+2),.097,.082,pale,4);
          }
        }
      }
      if(marsh||alps)m.tube(q(3.3,h),q(3.3,h+3.1),.51,.54,wall,5);
      if(italy||edge===28){
        for(const j of [-5.3,5.3])plant(m,...q(j,-.26,-side*6),9.3,7,[.72,.85,.74],2.4);
        if(i%68===0){
          // A tower always stands behind the villa, whichever side of the
          // road it occupies. A fixed positive lateral offset used to put
          // the near wall into the traffic lane on the opposite verge.
          const tower=frame(side*19.8);
          if(tower){
            m.tube(tower(0,-5),tower(0,14),2.1,1.95,wall,8);
            m.tube(tower(0,13.7),tower(0,14.1),2.2,2.2,pale,8);
            for(let j=0;j<8;j++){
              const a=j*PI*.25;
              const column=h=>tower(1.77*cos(a),h,1.77*sin(a));
              m.tube(column(14),column(16.3),.21,.21,wall,5);
            }
            m.tube(tower(0,14.71),tower(0,16.3),.88,.29,metal,8);
            m.tube(tower(0,16.1),tower(0,16.5),2.23,2.23,pale,8);
            m.tube(tower(0,16.5),tower(0,20.8),2.45,.13,roof,8);
          }
        }
      }
    }
    if(!economy||i%8===0){
      const [x,,z]=pointAt(a,0,side*6.19);
      if(ground(x,z).dist>6&&!inWater(x,z)&&!approach(road,a,b,16)){
        if(i%12===0&&abs(a.bend)<.0035&&abs(a.grade)<.068&&!crowds(edge,a.s))walker(m,a,side,i/12,rng);
        else supporter(m,{...a,y:a.y+.21},5.7*side,i,rng);
      }
    }
  }
  // Hedgerows break for the villages and leave the seaward side exposed.
  if(marsh&&!town&&(earth||a.s<8000)&&i%2===0){
    const q=frame(8.2);
    if(q)for(const along of [-2.25,2.25])plant(m,...q(along,-.44),1.94,8,[.68,.79,.54],5.15);
  }
  if(!town&&(edge===27||edge===26||nordic||earth?.terrain==="lakes")&&i%61===0){
    const q=frame(11);
    if(!q)return;
    const fawn=[.565,.312,.153];
    m.ball(q(0,.88),[.49,.27,.49],fawn,7);
    for(const leg of [-1,1])for(const d of [-1,1])
      m.tube(q(.27*leg,-.12,.18*d),q(.29*leg,.88,.16*d),.032,.059,fawn,5);
    movingPart(m,22,i,()=>{
      m.tube(q(.27,.9),q(.56,1.43),.157,.093,fawn,6);
      m.ball(q(.63,1.44),[.19,.13,.172],fawn,6);
      for(const d of [-1,1])m.tube(q(.6,1.51,d*.074),q(.52,1.7,d*.17),.064,.022,fawn,4);
    },y=>max(0,(y-a.y-.9)*2));
  }
  if((marsh||italy||edge===28)&&i%119===0){
    for(let j=0;j<5;j++)for(const d of [-1,1]){
      const p=pointAt(a,16+j,marsh?55:-65);
      for(const [w,t] of [[0,0],[.93,.19],[.26,.32],[0,0],[.26,.32],[0,.28]])
        m.vertex([p[0]+j*2.16+d*w,p[1],p[2]+j*1.8+t],UP,pale,w,j*.16,13);
    }
  }
}
