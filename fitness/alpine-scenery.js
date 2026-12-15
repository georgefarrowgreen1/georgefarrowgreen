// Static detail lives in the same streamed tiles as the road. All positions
// are in metres, including the gallery clearance and the marina waterline.
import {roads,TAU,PI} from "./alpine-course.js";
import {cover} from "./alpine-land.js";
const {sin,cos,abs,floor,hypot,min,max}=Math;
const UP=[0,1,0],timber=[.429,.287,.171],pale=[.91,.85,.728],metal=[.146,.19,.223];
export const pointAt=(p,rise,offset)=>[p.x-p.fz*offset,p.y+rise,p.z+p.fx*offset];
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

export function boardwalk(edge,s) {
  return (edge===0 && s>315 && s<710) || (edge===1 && s>1480 && s<1710);
}

// Open-sided avalanche galleries high on the passes. Narrow skylights
// alternate with curved stone vaults, with the valley visible on both sides.
const galleries={10:2300,11:615,12:5810,14:3800};
function gallery(m,a,b,i){
  const at=(p,j,r=5.33)=>pointAt(p,2.38+sin(j*PI/12)*r,cos(j*PI/12)*r);
  for(let j=0;j<12;j++){
    const angle=(j+.5)*PI/12;
    const n=[a.fz*cos(angle),-sin(angle),-a.fx*cos(angle)];
    const edge=(p,r1,r2,sign)=>m.quad(at(p,j,r1),at(p,j+1,r1),at(p,j+1,r2),at(p,j,r2),pale,[p.fx*sign,0,p.fz*sign]);
    if(i%4!==0 || j<3 || j>8){
      m.quad(at(a,j),at(a,j+1),at(b,j+1),at(b,j),[.735,.714,.68],n,11);
      m.quad(at(a,j,5.8),at(a,j+1,5.8),at(b,j+1,5.8),at(b,j,5.8),[.646,.643,.623],n.map(v=>-v),11);
      edge(a,5.33,5.8,-1);edge(b,5.33,5.8,1);
    }
    if(i%2===1)edge(a,5.06,5.34,-1);
  }
  for(const d of [-1,1]){
    const foot=(p,h)=>pointAt(p,h,d*5.23);
    m.quad(foot(a,2.3),foot(b,2.3),foot(b,2.62),foot(a,2.62),metal,UP);
    if(i%2===1){
      m.tube(foot(a,-1.2),foot(a,2.61),.41,.36,pale,6);
      m.tube(foot(a,.22),foot(a,.39),.424,.424,[.089,.576,.563],6);
    }
  }
}

export function verge(m,grass,seg,ground,surface,rng,economy){
  const {edge,a,b,i}=seg;
  const dock=boardwalk(edge,a.s);
  const inside=a.s>galleries[edge] && a.s<galleries[edge]+162;
  if(inside)gallery(m,a,b,i);
  if(b.s-a.s<2.45)return;
  const [wood,field,sand]=cover(a.x,a.z,a.y);
  const atFork=a.s<184 || roads[edge].length-b.s<184;
  const beach=edge===4 || edge===3 && a.s>1800;
  const port=edge===0 && a.s<880 || edge===1 && a.s>1280 && a.s<1810 || edge===7 && a.s>2310;
  for(const d of [-1,1]){
    // The two branches share a shoulder for the first and last few metres.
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
    if(!inside && !dock && ((field>.53 && d>0) || (port && d<0)))fence(m,a,b,d);
    if(!dock && !inside){
      const clumps=economy?2:5;
      for(let j=0;j<clumps;j++){
        const f=(j+rng())/clumps;
        const x=a.x+(b.x-a.x)*f,z=a.z+(b.z-a.z)*f;
        const dx=d*(5.12+rng()*1.68),y=a.y+(b.y-a.y)*f;
        const h=.18+rng()*.39+.12*field;
        const X=x-a.fz*dx,Z=z+a.fx*dx;
        if(sand<.6 || rng()<.41)
          tuft(grass,X,surface(X,Z,y-.13),Z,h,sand>.5,rng,economy);
      }
    }
    if(i%2===1 || inside)continue;
    const [x,,z]=pointAt(a,0,d*(7.6+2.8*rng()));
    const g=ground(x,z);
    if(g.dist<6.5 || g.y<2)continue;
    g.y=surface(x,z,g.y);
    if((beach || port) && i%6===0 && (d>0 || rng()<.52)){
      palm(m,x,g.y,z,7+rng()*10,rng);
    }else if(!dock && sand<.6 && (field>.1 || wood>.23 || rng()<.17) && rng()<.6){
      const l=.58+rng()*.34;
      if(i%8===0 && d>0 && a.y<400){
        plant(m,x,g.y-.44,z,8+9*rng(),7,[l,l,l],2.2+1.6*rng());
      }else{
        plant(m,x,g.y-.38,z,1.15+rng()*2.7,8,[l,l,l],3+5*rng());
      }
    }
  }
}

// Place boats on the water, independently of the local terrain tile edges.
// The furled and full sails alternate along the shore.
function yacht(m,x,z,angle,length,moored){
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
}

export function waterfront(m,terrain) {
  for(const edge of [0,1,3,4,7]){
    const points=roads[edge].points;
    const start=edge===7?501:edge===1?280:8;
    for(let i=start;i<min(start+182,points.length);i+=9){
      const p=points[i];
      const quay=edge===0 || edge===1 || edge===7;
      const [x,,z]=pointAt(p,0,-(quay?84+19*sin(i):178+50*sin(i)));
      if(terrain(x,z)>-8)continue;
      if(quay || i%2===0)yacht(m,x,z,i*.88,quay?18+6*cos(i):16,i%3===1 || quay && i%2===0);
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
  const hue=sand?[.713,.555,.29]:rng()<.34?[.474,.542,.162]:[.277,.408,.108];
  const petals=sand?[.916,.76,.416]:rng()<.42?[1,.415,.238]:rng()<.52?[1,.868,.292]:[.977,.94,.901];
  const flowers=rng()<.32;
  for(let j=0;j<(sparse?5:11);j++){
    const a=j*2.4,dx=cos(a),dz=sin(a),w=.018+h*.051;
    const ox=x+dx*.155,oz=z+dz*.155,r=h*(.29+rng()*.68);
    const tx=ox+dx*r*.49,ty=y+r,tz=oz+dz*r*.49;
    m.vertex([ox-w*dz,y-.08,oz+w*dx],UP,hue,0,0,9);
    m.vertex([ox+w*dz,y-.08,oz-w*dx],UP,hue,0,0,9);
    m.vertex([tx,ty,tz],UP,hue,0,1,9);
    if(flowers && j%3===0){
      const w=sand?.027:.064;
      m.vertex([tx-w*dz,ty+.033,tz+w*dx],UP,petals,0,1,9);
      m.vertex([tx+w*dz,ty+.04,tz-w*dx],UP,petals,0,1,9);
      m.vertex([tx,ty-.063,tz],UP,petals,0,1,9);
    }
  }
}

// Faulted slabs with varied footprints, ledges and a lighter weathered cap.
export function boulder(m,x,y,z,r,sand,rng){
  const color=sand?[.69,.403,.261]:[.391,.394,.379];
  const ct=6+floor(rng()*3),phase=TAU*rng(),lean=r*(rng()-.5)*.39;
  const footprint=Array.from({length:ct},(_,i)=>{
    const a=i/ct*TAU+phase,rad=r*(.72+.47*rng());
    return [cos(a)*rad,sin(a)*rad*.82,rng()*.26];
  });
  const height=r*(.53+.61*rng());
  const layer=(scale,h)=>footprint.map(([dx,dz,dy])=>[x+dx*scale+lean*h,y+height*(h+dy*scale),z+dz*scale]);
  let last=layer(1.04,-.62);
  for(const [w,h] of [[1,.21],[.83,.59],[.44,.79],[0,1.03]]){
    const rim=layer(w,h);
    for(let j=0;j<ct;j++){
      const k=(j+1)%ct;
      // At the very top the two rim points coincide. Use the non-degenerate
      // triangle to derive the cap normal, including on low precision GPUs.
      m.quad(last[j],rim[j],w?rim[k]:last[k],last[k],color.map(c=>c*(.94+.21*h)),null,19);
    }
    last=rim;
  }
}
