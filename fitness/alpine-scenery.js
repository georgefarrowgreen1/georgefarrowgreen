// Static detail lives in the same streamed tiles as the road. All positions
// are in metres, including the gallery clearance and the marina waterline.
import {at,portal,cascades,village,crowds,roads,TAU,PI,boardwalk,IMPORTED,wrap,turnBearing,turnAngles} from "./alpine-course.js";
export {boardwalk};
import {cover,cafeAt,earthTown,earthCrossing,inWater} from "./alpine-land.js";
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

// Fixed chainage keeps the same post in both directions and in streamed
// tiles. Put one at exposed crests, bay approaches and the open lakeshore.
function windsock(m,{edge,a,b},ground,economy){
  const road=roads[edge],bay=edge===16||edge===21;
  // Start around 45 m ahead of the rider so the sleeve is visible below
  // the ride controls before it passes out of the chase camera's view.
  const anchor=bay?595:road.gain>=100?min(road.climb+45,road.length-45):road.length-80;
  const interval=Math.ceil((a.s-anchor)/1000),s=anchor+1000*interval;
  if(s>=b.s||s<75||s>road.length-(edge===IMPORTED?40:75))return;
  // Leave the inner shoulder for guard rails, banners and spectators.
  const offset=(interval%2?1:-1)*(bay?-6.3:6.3);
  const [x,,z]=pointAt(a,0,offset);
  if(ground(x,z).dist<6)return;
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
      }else sites.push({edge:road.id,s:dir===1?road.length-worldAdvance:worldAdvance,dir});
    }
    boardSites.set(road,sites);
  }
  for(const site of sites)if(a.s<=site.s+margin&&b.s>site.s-margin)return site;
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
  // All exits are white. Only the HUD knows the rider's chosen route.
  const angles=turnAngles([0,1,2,3].map(i=>turnBearing(site,i)).filter(Number.isFinite));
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

export function verge(m,grass,seg,ground,surface,rng,economy){
  const {edge,a,b,i}=seg;
  if(earthCrossing(roads[edge],a))return;
  const board=approach(roads[edge],a,b,8);
  const dock=boardwalk(edge,a.s);
  const inside=portal(edge,a.s)>0;
  if(inside)gallery(m,a,b,i,edge>IMPORTED);
  else if(!dock&&!board)windsock(m,seg,ground,economy);
  if(b.s-a.s<2.45)return;
  if(a.y>1150)return;
  const [wood,field,sand]=cover(a.x,a.z,a.y);
  const atFork=a.s<184 || roads[edge].length-b.s<184;
  const beach=edge===28||edge===4 || edge===3 && a.s>1800;
  const port=edge===16||edge===21||edge===0 && a.s<880 || edge===1 && a.s>1280 && a.s<1810 || edge===7 && a.s>2310;
  for(const d of [-1,1]){
    if(cafeAt(edge,a.s)?.side===d||board?.dir===d)continue;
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

// Place boats on the water, independently of the local terrain tile edges.
// The furled and full sails alternate along the shore.
function yacht(m,x,z,angle,length,moored,terrain){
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

export function waterfront(m,terrain) {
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
  const top=[[1,.38,.09],[.11,.65,.67],[.9,.84,.56],[.52,.42,.95]][floor(4*rng())];
  const skin=rng()>.64?[.41,.236,.164]:[.86,.6,.43],s=.87+rng()*.18;
  const pt=(h,x=0)=>pointAt(p,h*s,offset+x);
  for(const d of [-1,1]){
    m.tube(pt(-.18,.17*d),pt(.84,.086*d),.067,.099,metal,4);
    m.tube(pt(1.28,.145*d),pt(1.14,.28*d),.076,.062,top,4);
  }
  m.tube(pt(.78),pt(1.34),.155,.211,top,6);
  m.ball(pt(1.53),[.117,.151,.123],skin,5);
  m.ball(pt(1.61),[.13,.094,.142],metal,5);
  const side=offset>0?-1:1;
  m.tube(pt(1.14,-.28*side),pt(.88,-.26*side),.055,.04,skin,4);
  movingPart(m,21,phase,()=>{
    m.tube(pt(1.14,.28*side),pt(1.76,.43*side),.063,.042,skin,4);
    m.ball(pt(1.79,.43*side),[.066,.083,.058],skin,4);
  },y=>max(0,(y-p.y-1.14*s)*1.6));
}
function grazing(m,p,d,rng){
  const wool=[.92,.89,.79],foot=[.19,.154,.13],pt=(h,w=0,x=0)=>pointAt({x:p.x+x*p.fx,y:p.y,z:p.z+x*p.fz},h,d+w);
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
    supporter(m,{...p,x,y,z},0,d*3,rng);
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

export function landmarks(m,{edge,a,b,i,joint},ground,rng,economy){
  const road=roads[edge],bay=edge===16||edge===21;
  const sign=approach(road,a,b);
  if(sign)directionBoard(m,sign,ground);
  const stop=cafeAt(edge,a.s,24);
  if(stop){
    if(a.s<=stop.s&&stop.s<b.s)coffeeHouse(m,stop,economy,rng);
    // Leave the summit cable car in place above the terrace.
    if(edge!==30)return;
  }
  if(joint?.shared||earthCrossing(road,a))return;
  const station=bay&&a.s>630&&a.s<900;
  const special=!!road.source?.key;
  const zone=road.source?.key;
  // Jointed limestone spires, glacier séracs and stepped sandstone buttes.
  const limestone=(edge===23||zone==="summit5")&&a.y>550,ice=(edge===22||edge===30||zone==="summit7")&&a.y>1040;
  const desert=edge===20||zone==="summit8";
  if((limestone||ice||desert)&&i%(economy?32:19)===1){
    const side=i%2?-1:1;
    const d=side*(ice?15+rng()*15:39+rng()*35);
    const [x,,z]=pointAt(a,0,d),g=ground(x,z);
    const top=(ice?10:limestone?52:28)*(.58+rng());
    const width=ice?4:limestone?8:12;
    if(g.dist>width*1.6){
      for(let j=0;j<3;j++){
        const base=[x+a.fx*j*width*.68,g.y-5,z+a.fz*j*width*.68];
        const high=top*(.6+rng()*.6);
        const stone=ice?[.55,.79,.89]:desert?[.68,.33,.19]:[.645,.602,.557];
        const peak=ice?[.91,.98,1]:desert?[.9,.59,.36]:[.86,.777,.696];
        let lower=base;
        const layers=desert?7:3;
        for(let k=0;k<layers;k++){
          const t=(k+1)/layers;
          const upper=[lower[0]+(rng()-.5)*width*.24,base[1]+t*high,lower[2]+(rng()-.5)*width*.24];
          const radius=width*(1-(t-1/layers)*(ice?.8:.58));
          m.tube(lower,upper,radius,radius*(ice?.48:desert?.97:.76),k===layers-1||desert&&k%3===1?peak:stone,6);
          if(limestone)for(const sign of [-1,1]){
            const spur=[lower[0]+sign*radius*.74,lower[1]-3,lower[2]+radius*.35];
            m.tube(spur,[spur[0]+rng()*2,upper[1]+rng()*5,spur[2]-rng()*3],radius*.7,.48,stone,5);
          }
          lower=upper;
        }
        m.ball(lower,[width*.31,.14*width,width*.31],peak,6);
      }
    }
  }
  const crosses=metres=>a.s<=metres&&b.s>metres;
  if(bay&&b.s>944&&a.s<1094)suspension(m,a,b,i,944);
  if((edge===1||edge===7||edge===21)&&crosses(310))crossing(m,a,false);
  if(!stop&&(edge>IMPORTED||road.source?.earth))regionalDetail(m,edge,a,b,i,ground,rng,economy);
  if(cascades(edge).some(crosses))cascade(m,a,rng);
  if(edge===30&&(crosses(10590)||crosses(16210)||crosses(39940)||crosses(46860)))crossing(m,a,true);
  if(special||edge>=17&&edge<IMPORTED&&!bay||edge===30){
    if(crosses(155)||crosses(road.climb-240)||crosses(road.climb-1870))crossing(m,a,true);
  }
  if(special){
    const turn=Math.floor(a.s*road.source.turns/road.length+.5);
    const corner=(turn+.5)*road.length/road.source.turns-26;
    if(crosses(corner)){
      // Chevron tips point into the bend. The marker on the outside
      // shoulder carries a two-digit number on the approach face.
      const side=turn%2?-1:1;
      const post=(x,y,t=0)=>[a.x-a.fz*(side*5.1+x)+a.fx*(t-10),a.y+y,a.z+a.fx*(side*5.1+x)+a.fz*(t-10)];
      m.tube(post(0,-2.2),post(0,1.4),.052,.052,metal,5);
      m.quad(post(-.55,.75),post(.55,.75),post(.55,1.72),post(-.55,1.72),[.02,.12,.16],[-a.fx,0,-a.fz]);
      const segments=[[0,2,1,2],[1,2,1,1],[1,1,1,0],[0,0,1,0],[0,1,0,0],[0,2,0,1],[0,1,1,1]];
      for(const [digit,num] of Array.from(String(turn+1).padStart(2,"0")).entries()){
        const mark=(x,y)=>post(-.36+digit*.43+x*.29,.95+y*.28,-.045);
        const mask=[63,6,91,79,102,109,125,7,127,111][num];
        for(const [k,[x,y,u,v]] of segments.entries())if(mask&(1<<k))m.tube(mark(x,y),mark(u,v),.033,.033,[.92,.99,.92],5);
      }
      for(let k=0;k<3;k++){
        const at=(x,y)=>[a.x-a.fz*side*(5.1+k*1.54+x),a.y+y,a.z+a.fx*side*(5.1+k*1.54+x)];
        m.tube(at(0,-.7),at(0,1.84),.058,.058,metal,4);
        m.quad(at(-.65,.83),at(.65,.83),at(.65,1.94),at(-.65,1.94),[.98,.72,.1],UP);
        for(const dy of [-.44,.44])m.tube(at(.25,1.4+dy),at(-.23,1.4),.147,.147,metal,4);
      }
    }
  }
  const fan=crowds(edge,a.s);
  if(fan&&i%(economy?3:2)===0){
    const board=approach(road,a,b,4);
    for(const side of [-1,1]){
      if(board?.dir===side)continue;
      const offset=side*5.11,[x,,z]=pointAt(a,0,offset);
      if(ground(x,z).dist>4.76)supporter(m,a,offset,i+side,rng);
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
      const h=9+24*rng();
      for(let j=0;j<4;j++)m.tube([x,g.y-1+j*h*.25,z],[x,g.y+(j+1)*h*.25,z],
        7.8-j*1.2,6.6-j*1.2,j%2?[.72,.362,.206]:[.86,.51,.31],7);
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
    movingPart(m,26,-a.fz,()=>{
      for(let i=-1;i<=1;i++){
        const l=i*14;
        box(l-6.82,l+6.82,9.84,10.5,1.3,metal);
        box(l-6.83,l+6.83,10.5,11.55,1.49,red);
        box(l-6.71,l+6.71,11.55,12.74,1.44,glass);
        box(l-6.77,l+6.77,12.74,13.02,1.48,pale);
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
function regionalDetail(m,edge,a,b,i,ground,rng,economy){
  const road=roads[edge],earth=road.source?.earth;
  const town=earth?earthTown(road,a):village(edge,a.s);
  const marsh=edge===29||earth?.id==="norfolk"||earth?.id==="suffolk";
  const italy=edge===25||edge===31||earth?.id==="mallorca",alps=edge===30||earth?.terrain==="alpine";
  if(portal(edge,a.s)||a.s<130||roads[edge].length-a.s<130)return;
  const frame=d=>{
    const [x,,z]=pointAt(a,0,d),g=ground(x,z);
    if(g.y<1||g.dist<Math.abs(d)*.82||Math.abs(g.y-a.y)>6||earth&&inWater(x,z))return;
    return (f,h,s=0)=>[x+a.fx*f-a.fz*s,g.y+h+f*a.grade,z+a.fz*f+a.fx*s];
  };
  if(marsh&&!earth&&[194,4010,8810,15100,18910].some(at=>a.s<=at&&b.s>at)){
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
      const wall=alps?(rng()>.54?[.76,.59,.42]:[.98,.923,.851]):marsh?(rng()>.5?[.68,.52,.4]:[.93,.856,.748]):rng()>.5?[.98,.79,.56]:[.94,.85,.74];
      const roof=alps?[.32,.22,.19]:[.68,.251,.135],shutter=italy?[.06,.32,.24]:metal;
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
        if(i%12===0){
          m.tube(q(1,-3,8),q(1,16,8),2.1,1.95,wall,8);
          m.tube(q(1,16,8),q(1,20,8),2.45,.13,roof,8);
        }
      }
    }
    if(!economy||i%8===0)supporter(m,a,5.7*side,i,rng);
  }
  // Hedgerows break for the villages and leave the seaward side exposed.
  if(marsh&&!town&&(earth||a.s<8000)&&i%2===0){
    const q=frame(8.2);
    if(q)for(const along of [-2.25,2.25])plant(m,...q(along,-.44),1.94,8,[.68,.79,.54],5.15);
  }
  if((edge===27||edge===26||earth?.terrain==="lakes")&&i%61===0){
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
