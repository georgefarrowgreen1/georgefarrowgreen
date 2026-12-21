// Astra renderer. WebGPU, with WebGL 2 as the fallback; self-contained geometry and materials.
// Terrain, lanes, buildings, wheels and animated cyclists share metre coordinates.
import {VOLCANO,volcano,volcanoBridge,isLavaPass,chamber,branch,circuits,wrap,fork,earthJunction,left,portal,traffic,village,publicRoads,installCourse,IMPORTED,roadSurface,markingProfile,windFlow,at,travel,roads,shore,clamp,smooth,mix,TAU,PI,partChoices,rearTeeth} from "./alpine-course.js";

import {basalt,terrain,cover,noise,snowRise,parcel,cafeAt,earthWater,inWater,earthTown,earthCrossing,roadLift,roadJunctions} from "./alpine-land.js";

import {vertex,fragment,depthVertex,depthFragment,makeProgram,sunlight,glShadowMap,uniformList,uniformBlocks,driftClouds,frontDrift,contactLimit,lighting,dayCycle} from "./alpine-light.js";
import {postProcess} from "./alpine-post.js";
import {pointAt,plant,destinationAtlas,guideRoad,guideArrows,guideAdvance,boardwalk,guardRail,verge,landmarks,waterfront,tuft,boulder,scree} from "./alpine-scenery.js";

import {add,sub,mul,unit,cross,UP,WHITE,Mesh} from "./alpine-mesh.js";
import {carbon,alloy,skin,paint,helmet,kits,complexions,between,across,limb,cogProfiles,chainPath,cyclingRig,bikeGeometry,riderGeometry,
  ACTOR_LAYOUT,ACTOR_STRIDE,actorStore,actorValues,packActor,pelotonBatches} from "./alpine-rider.js";
export {kitColour,skinColour,chainPath,spinePoint,elbowCue,cyclingRig,bikeGeometry,riderGeometry} from "./alpine-rider.js";

const {sin,cos,sqrt,abs,floor,hypot,min,max,exp}=Math;
function random(seed){
  return ()=>{seed=Math.imul(1664525,seed)+1013904223|0;return (seed>>>0)/4294967296;};
}
// A conifer in a 256 × 512 cell: whorls of drooping, needled branches on a
// straight trunk. Each branch is lit on its upper surface and dark beneath,
// the core near the trunk is in deep shade, and the tips are fresher green.
export function conifer(c,k,rng,economy){
  c.save();c.translate(k*256+128,0);c.beginPath();c.rect(-125,3,250,506);c.clip();
  const larch=k===1,pine=k===2,fir=k===3;
  const hue=larch?86:pine?90:fir?128:138,sat=larch?30:pine?20:fir?22:20;
  const top=10,bottom=larch?400:pine?380:466,span=bottom-top;
  // Trunk, visible between the whorls and under a pine's high crown.
  c.fillStyle="#3a2e25";
  c.beginPath();c.moveTo(-1.5,top+8);c.lineTo(1.5,top+8);c.lineTo(5,512);c.lineTo(-5,512);c.fill();
  c.fillStyle="#5a4838";c.fillRect(-3.5,top+60,1.6,452-top);
  const needles=[];
  const whorls=pine?16:larch?22:30;
  for(let w=0;w<whorls;w++){
    const t=(w+.3*rng())/whorls,y=top+span*(pine?.08+.6*t:t);
    // Cone profile: narrow tip, widest near the base, pines flat-topped.
    const reach=(pine?30+70*sqrt(t)*(1.1-.5*t):(6+104*t**.85))*(.82+.3*rng());
    const arms=pine?7:larch?6:9;
    for(let i=0;i<arms;i++){
      const a=(i/arms)*TAU+w*1.7+rng()*.6,side=cos(a),depth=sin(a);
      const len=reach*(.55+.5*rng())*(.55+.45*abs(side)+.2)*(rng()<.12?.4:1);
      const droop=(fir?.12:larch?.42:pine?.08:.3)*len,lift=(pine?.18:.08)*len;
      const steps=economy?6:11;
      for(let m=1;m<=steps;m++){
        const f=m/steps,x=side*len*f,yy=y+droop*f*f-lift*f+(depth>0?4:-4)*f;
        const tuft=(pine?14:larch?8:12)*(.45+.55*f)*(1-.2*f);
        for(let j=0;j<(economy?3:6);j++){
          const u=rng()*2-1,v=rng()*2-1;
          const px=x+u*tuft,py=yy+v*tuft*.55-abs(u)*1.5;
          // Upper surface catches the sky, underside and core fall into shade.
          const lit=.5-.5*v,core=min(1,abs(px)/(reach+1)*1.4);
          const l=(.08+.72*lit**1.4)*(.35+.65*core)*(.7+.3*(depth*.5+.5))*(.8+.35*f);
          needles.push({x:px,y:py,z:depth*40+f*5,l,a:(side>0?-.35:.35)+(rng()-.5)*.9});
        }
      }
    }
  }
  needles.sort((a,b)=>a.z-b.z);
  for(const n of needles){
    const v=rng(),L=4+40*n.l+5*v,H=hue+(n.l-.35)*24+(v-.5)*10;
    c.strokeStyle=`hsl(${H},${sat+12*(1-n.l)+8*v}%,${L}%)`;
    c.lineWidth=pine?2:1.6;
    const len=pine?6.5:4.6;
    c.beginPath();c.moveTo(n.x-cos(n.a)*len,n.y-sin(n.a)*len);c.lineTo(n.x+cos(n.a)*len,n.y+sin(n.a)*len);c.stroke();
  }
  c.restore();
}
// One crown in a 256 × 256 atlas cell, ground at the bottom edge.
export function broadleaf(c,k,rng,economy){
  const bush=k===8,column=k===7,wide=k===6;
  const ox=256*(k%4),oy=k===8?768:512;
  c.save();c.translate(ox,oy);c.beginPath();c.rect(2,2,252,252);c.clip();
  const hue=[84,92,74,112,80][k-4];
  // Crown envelope: centre, half width and half height in pixels.
  const cx=128,cy=bush?172:column?116:wide?100:106;
  const rx=bush?114:column?58:wide?118:98,ry=bush?112:column?110:wide?76:92;
  // Clumps of foliage cluster around limb tips and leave sky between them.
  const tips=[],lobes=[];
  const limbs=bush?5:column?7:wide?7:6;
  for(let j=0;j<limbs;j++){
    const a=-PI/2+(j/(limbs-1)-.5)*(column?1.2:wide?2.9:2.5)+(rng()-.5)*.35;
    const r=.58+.38*rng();
    tips.push([cx+cos(a)*r*rx,cy+sin(a)*r*ry*.9+(bush?0:ry*.2)]);
  }
  if(bush){
    // A hedge shrub is a low, dense mound that sits on the ground.
    tips.length=0;
    for(let j=0;j<12;j++){
      const t=(j+.5)/12,x=cx+(t*2-1)*rx*.78,hump=1-(t*2-1)**2;
      lobes.push({x:x+(rng()-.5)*14,y:226-ry*(.3+.9*hump)*rng(),z:rng()*2-1,r:26+14*rng()});
      lobes.push({x:x+(rng()-.5)*14,y:228-ry*.45*hump,z:rng()*2-1,r:24+10*rng()});
    }
  }
  for(const [x,y] of tips){
    const n=bush?3:column?3:4;
    for(let i=0;i<n;i++){
      const a=rng()*TAU,d=rng()*(column?.35:.55);
      lobes.push({x:x+cos(a)*d*rx*.5,y:y+sin(a)*d*ry*.45,z:rng()*2-1,r:(bush?22:column?17:wide?24:22)*(.7+.6*rng())});
    }
  }
  if(!bush)lobes.push({x:cx,y:cy-ry*.1,z:0,r:column?22:34});
  if(column){
    // A cypress is one tall, dense spindle from near the ground to the tip.
    lobes.length=0;tips.length=0;
    for(let i=0;i<16;i++){
      const t=i/15,y=cy+ry*(.95-1.9*t),w=rx*(1-.85*t**1.6)*(.65+.35*min(1,t*4));
      lobes.push({x:cx+(rng()-.5)*w*.5,y,z:rng()*2-1,r:w*(.55+.25*rng())});
    }
    tips.push([cx,cy]);
  }else if(!bush){
    // Fill the lower crown so round trees are not lollipops on a pole.
    for(let i=0;i<(wide?3:4);i++){
      const a=PI*(.15+.7*rng());
      lobes.push({x:cx+cos(a)*rx*.62*(rng()>.5?1:-1),y:cy+ry*(.18+.28*rng()),z:rng()*2-1,r:(wide?20:21)*(.75+.5*rng())});
    }
  }
  const leaves=[];
  const per=economy?140:380;
  for(const t of lobes)for(let i=0;i<per*(t.r/26)**2;i++){
    // A rough shell: leaves gather on the outside of every clump.
    const u=rng()*2-1,a=rng()*TAU,r=t.r*Math.cbrt(.18+.82*rng());
    const sx=sqrt(1-u*u)*cos(a),sy=sqrt(1-u*u)*sin(a),sz=u;
    const jag=1+.34*(noise(a*2+t.x*.1,u*2+t.y*.1,64)-.5);
    const x=t.x+sx*r*jag,y=t.y+sy*r*.88*jag;
    const gx=(x-cx)/rx,gy=(y-cy)/ry;
    const ny=-(.68*sy+.32*gy),nz=.6*sz+.4*(t.z*.5+.5);
    const up=max(0,ny+.12),depth=r/t.r,outer=min(1,gx*gx+gy*gy);
    // Sky light from above, a deep core, and the far side of the crown darker.
    const light=.16+.84*up**1.3*(.5+.5*depth)+.12*max(0,nz)*depth;
    const shade=(.38+.62*depth**1.5)*(.55+.45*outer**.5)*(.7+.3*(t.z*.5+.5));
    leaves.push({x,y,z:t.z*30+sz*t.r,l:light*shade,rot:rng()*PI,size:1.3+1.9*rng()});
  }
  leaves.sort((a,b)=>a.z-b.z);
  const paint=f=>{
    const l=f.l,v=rng();
    const L=5+44*l+5*v,S=24+16*(1-l)+10*v,H=hue+(l-.4)*22+(v-.5)*12;
    c.fillStyle=`hsl(${H},${S}%,${L}%)`;
    c.beginPath();c.ellipse(f.x,f.y,f.size,f.size*.6,f.rot,0,TAU);c.fill();
  };
  // Far leaves, then the wood, then the near leaves: limbs show through gaps.
  const back=leaves.filter(f=>f.z<-6),front=leaves.filter(f=>f.z>=-6);
  back.forEach(paint);
  if(!bush){
    const limb=(a,b,w0,w1,shade)=>{
      const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1,nx=-dy/l,ny=dx/l,bow=(rng()-.5)*12;
      c.beginPath();c.moveTo(a[0]+nx*w0,a[1]+ny*w0);
      c.quadraticCurveTo((a[0]+b[0])/2+nx*(w0+w1)*.5+bow,(a[1]+b[1])/2,b[0]+nx*w1,b[1]+ny*w1);
      c.lineTo(b[0]-nx*w1,b[1]-ny*w1);
      c.quadraticCurveTo((a[0]+b[0])/2-nx*(w0+w1)*.5+bow,(a[1]+b[1])/2,a[0]-nx*w0,a[1]-ny*w0);
      // Bark: lit on the sky side, dark on the other, with vertical furrows.
      const g=c.createLinearGradient(a[0]-nx*w0,a[1],a[0]+nx*w0,a[1]);
      g.addColorStop(0,"#57493c");g.addColorStop(.45,shade);g.addColorStop(1,"#1c1612");
      c.fillStyle=w0>2?g:shade;c.fill();
      if(w0>3){
        c.save();c.clip();c.strokeStyle="rgba(15,11,8,.45)";c.lineWidth=.8;
        for(let i=0;i<w0*3;i++){
          const o=(rng()*2-1)*w0,t0=rng()*.6,t1=t0+.2+rng()*.4;
          c.beginPath();c.moveTo(a[0]+dx*t0+nx*o,a[1]+dy*t0);c.lineTo(a[0]+dx*t1+nx*o*(1-.4*t1),a[1]+dy*t1);c.stroke();
        }
        c.restore();
      }
    };
    const base=[cx+(rng()-.5)*4,258],fork=[cx+(rng()-.5)*8,column?226:cy+ry*(wide?.62:.5)];
    limb(base,fork,column?4.5:7,column?3.5:5,"#342a22");
    for(const t of tips){
      const mid=[(fork[0]+t[0])/2+(rng()-.5)*14,(fork[1]+t[1])/2+(rng()-.5)*10];
      limb(fork,mid,column?2.4:4.2,column?1.6:2.6,"#362b23");
      limb(mid,t,column?1.6:2.6,.8,"#3b2f26");
      for(let i=0;i<2;i++){const a=rng()*TAU;limb(t,[t[0]+cos(a)*18,t[1]+sin(a)*14],.8,.3,"#40342a");}
    }
  }
  front.forEach(paint);
  c.restore();
}
// The surface grain (noise, random and signed slopes) and the tree atlas,
// built once on the CPU and uploaded by either backend.
function textureData(economy,atlasBytes){
  const size=atlasBytes?2048:512,pixels=atlasBytes||new Uint8Array(size*size*4),rng=random(95);
  if(!atlasBytes)for(let k=0;k<size*size;k++){
    const x=k%size/size,y=floor(k/size)/size;
    let value=0;
    for(let n=8,g=.49;n<=256;n*=2,g*=.53)value+=g*noise(x*n,y*n,n);
    pixels[k*4]=clamp(value)*255;
    pixels[k*4+1]=rng()*255;
  }
  // Two signed slopes from the same periodic height field. Mips average the
  // ripples naturally instead of sparkling on distant water and road grit.
  if(!atlasBytes)for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const k=(y*size+x)*4;
    const h=(a,b)=>pixels[((b&511)*size+(a&511))*4];
    pixels[k+2]=clamp(128+(h(x+1,y)-h(x-1,y))*4,0,255);
    pixels[k+3]=clamp(128+(h(x,y+1)-h(x,y-1))*4,0,255);
  }
  // Alpha-cut pine and larch crowns. A stable branching pattern at every LOD.
  const atlas=typeof document==="undefined"?new OffscreenCanvas(1024,1024):document.createElement("canvas");
  atlas.width=1024;atlas.height=1024;
  // Build the static texture on the CPU. Forwarding thousands of tiny
  // brush strokes to the compositor can stall the first ride frame.
  const c=atlas.getContext("2d",{willReadFrequently:true});
  // Upper half: spruce (0), larch (1), pine (2) and fir (3), 256 × 512 each.
  for(let k=0;k<4;k++)conifer(c,k,rng,economy);
  // Lower half of the atlas: broadleaf crowns (4–6), cypresses (7) and
  // hedgerow shrubs (8). Each crown is a trunk forking into a few limbs,
  // with a leaf mass at every limb tip built from thousands of small leaves.
  // Light comes from above: tops are warm and bright, undersides and the
  // interior fall into deep shade, and the outline stays ragged with gaps
  // where the branches show. The shader adds the sun's side at run time.
  for(let k=4;k<=8;k++)broadleaf(c,k,rng,economy);
  if(!roads[IMPORTED])destinationAtlas(c);
  return {size,pixels,atlas,context:c};
}
function textures(gl,economy,atlasBytes){
  function setup(index) {
    const t=gl.createTexture();
    gl.activeTexture(gl.TEXTURE0+index);gl.bindTexture(gl.TEXTURE_2D,t);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    return t;
  }
  const {size,pixels,atlas}=textureData(economy,atlasBytes);
  const grain=setup(0);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  gl.generateMipmap(gl.TEXTURE_2D);
  const tree=setup(1);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,atlas);
  gl.generateMipmap(gl.TEXTURE_2D);
  const ridge=setup(3);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.RG8,256,1);
  return [grain,tree,ridge];
}

const tileSize=160, grid=40, cells=new Map();
const id=(x,z)=>x*100000+z;
const hubs=new Map(),contact=new Map();
function indexJunctions(joins){
  const faces=[...joins.faces,...joins.corners],skirts=[...joins.skirts,...joins.kerbs];
  hubs.clear();contact.clear();
  function tile([x,,z]){
    const key=id(floor(x/tileSize),floor(z/tileSize));
    if(!hubs.has(key))hubs.set(key,{faces:[],skirts:[]});
    return hubs.get(key);
  }
  for(const face of faces){
    const [a,b,c]=face.map(v=>v.pos);
    tile(a).faces.push(face);
    // A sloping fork can put the two wheel tracks at different heights.
    // Cache the triangle planes in small cells for the tyre contact point.
    const x=b[0]-a[0],z=b[2]-a[2],u=c[0]-a[0],v=c[2]-a[2];
    const det=x*v-z*u;
    if(abs(det)<1e-6)continue;
    const plane={a,x:x/det,z:z/det,u:u/det,v:v/det,h:b[1]-a[1],k:c[1]-a[1]};
    for(let i=floor(min(a[0],b[0],c[0])/12);i<=floor(max(a[0],b[0],c[0])/12);i++)
      for(let j=floor(min(a[2],b[2],c[2])/12);j<=floor(max(a[2],b[2],c[2])/12);j++){
        const key=id(i,j);
        if(!contact.has(key))contact.set(key,[]);
        contact.get(key).push(plane);
      }
  }
  // Average both incident verge normals before splitting faces by tile.
  // Adjacent tiles then meet at exactly the same bevel, even on a bend.
  for(const [a,b] of skirts){
    const dx=b.pos[0]-a.pos[0],dz=b.pos[2]-a.pos[2],l=hypot(dx,dz)||1;
    for(const p of [a,b]){
      p.outX=(p.outX||0)+dz/l;
      p.outZ=(p.outZ||0)-dx/l;
    }
    tile(a.pos).skirts.push([a,b]);
  }
}
function fitJunction(foot){
  const list=contact.get(id(floor(foot[0]/12),floor(foot[2]/12)));
  if(list)for(const {a,x,z,u,v,h,k} of list){
    const dx=foot[0]-a[0],dz=foot[2]-a[2],s=dx*v-dz*u,t=dz*x-dx*z;
    if(s>=0&&t>=0&&s+t<=1){foot[1]=a[1]+s*h+t*k+.006;return;}
  }
}
const halfBore=(volcano.tunnel[1]-volcano.tunnel[0])/2;
const bore=at({edge:VOLCANO,s:volcano.tunnel[0]+halfBore,dir:1});
let indexed;
function indexRoads(){
  if(cells.size&&indexed===roads[IMPORTED])return;
  cells.clear();indexed=roads[IMPORTED];
  const network=indexed?[indexed]:publicRoads,joins=roadJunctions(network);
  indexJunctions(joins);
  for(const road of network)for(let i=1;i<road.points.length;i++){
    const a=road.points[i-1],b=road.points[i];
    const dx=b.x-a.x,dz=b.z-a.z,k=id(floor(a.x/grid),floor(a.z/grid));
    if (!cells.has(k)) cells.set(k,[]);
    // Keep tree crowns out of the sightline to each board. Reserve these
    // verges once, alongside café terraces, rather than per terrain sample.
    const edge=road.id;
    // Bridges and the lava tube are freestanding. Keep the lake bed
    // and cone intact instead of raising a causeway or digging a trench.
    const span=edge===VOLCANO&&(volcanoBridge(a.s)||portal(edge,a.s)>0);
    const reserved=span||!indexed&&abs(min(a.s,road.length-a.s)-guideAdvance)<22||
      !!cafeAt(edge,a.s,24)||edge>24&&(village(edge,a.s)||edge===29||edge===27);
    cells.get(k).push({a,b,dx,dz,inv:1/(dx*dx+dz*dz),edge,i,span,joint:joins.spans.get(edge)?.get(i),
      // Keep crowns behind the basalt at the top of each waterfall.
      clearance:edge===VOLCANO&&isLavaPass(a.s,10)?28:reserved?21:0});
  }
}
function nearest(x,z) {
  let best=1600,spanHere=false,y=0,arena=false,clearance=0,cut=Infinity;
  const cx=floor(x/grid),cz=floor(z/grid);
  for(let i=cx-1;i<=cx+1;i++)for(let j=cz-1;j<=cz+1;j++){
    const segments=cells.get(id(i,j));
    if (!segments) continue;
    for(const {a,b,dx,dz,inv,edge,span,joint,clearance:margin} of segments){
      const vx=x-a.x,vz=z-a.z,t=clamp((vx*dx+vz*dz)*inv);
      const d=(vx-t*dx)**2+(vz-t*dz)**2;
      // Cut below both branches, including the coarser terrain grid.
      // Picking only the higher arm here lets turf poke through the other.
      if(joint?.shared&&d<169)cut=min(cut,mix(a.y,b.y,t)+d*.003-.02);
      if(d<best){spanHere=span;clearance=margin;best=d;y=mix(a.y,b.y,t);arena=(edge===16||edge===21)&&a.s>610&&a.s<920&&d<470;}
    }
  }
  return {dist:sqrt(best),y:min(y,cut),arena,clearance,spanHere};
}
function ground(x,z) {
  const near=nearest(x,z);
  if(near.spanHere)return {...near,y:terrain(x,z)-.53};
  if(near.dist<7.4)return {...near,y:near.y-.13};
  const v=smooth((near.dist-7.4)/29);
  const raw=terrain(x,z);
  const y=mix(near.y,clamp(raw,near.y-16,near.y+16),v);
  if(near.dist>=36)return {...near,y:raw-.53};
  const blended=mix(y,raw,smooth((near.dist-25)/11));
  return {...near,y:blended-.13-.4*v};
}
// Incise hollows where more water flows in than out. Limit the cut by
// the slope of the outlet so it can't leave a pit. Use unmodified heights
// for every calculation, irrespective of which way the tile was streamed.
function erode(xs,zs,heights,verge){
  const stride=xs.length,out=heights.slice(),shore=earthWater()?.y??0;
  for(let j=1;j<zs.length-1;j++)for(let i=1;i<stride-1;i++){
    const k=j*stride+i,y=heights[k];
    if(y<max(120,shore+12)||verge&&verge[k]<=14)continue;
    const w=(heights[k-1]-y)/(xs[i]-xs[i-1]),e=(heights[k+1]-y)/(xs[i+1]-xs[i]);
    const s=(heights[k-stride]-y)/(zs[j]-zs[j-1]),n=(heights[k+stride]-y)/(zs[j+1]-zs[j]);
    const outlet=-min(w,e,s,n),convergence=w+e+s+n;
    if(outlet<=.04||convergence<=0)continue;
    const channel=smooth(convergence/(.16+abs(w)+abs(e)+abs(s)+abs(n)));
    const spacing=min(xs[i]-xs[i-1],xs[i+1]-xs[i],zs[j]-zs[j-1],zs[j+1]-zs[j]);
    const exposure=smooth((y-120)/560)*(verge?smooth((verge[k]-14)/18):1);
    out[k]-=min(8,spacing*min(.38,outlet*.56))*exposure*channel;
  }
  return out;
}

// A moving horizon usually overlaps most of the previous survey. Retain
// one raw grid per road, never the eroded heights or shaded vertices:
// neighbours can change when a summit moves to a different grid spacing.
const horizons=new WeakMap();
function horizonHeights(xs,zs){
  const road=roads[IMPORTED]||publicRoads,last=horizons.get(road);
  const heights=new Float64Array(xs.length*zs.length);
  function overlap(axis,previous){
    let k=0;
    return Array.from(axis,x=>{
      while(k<previous.length&&previous[k]<x)k++;
      return Object.is(previous[k],x)?k:-1;
    });
  }
  const cols=last&&overlap(xs,last.xs),rows=last&&overlap(zs,last.zs);
  let cursor=0;
  for(let j=0;j<zs.length;j++){
    const row=last&&rows[j]>=0?rows[j]*last.xs.length:-1;
    for(let i=0;i<xs.length;i++){
      heights[cursor++]=row>=0&&cols[i]>=0?last.heights[row+cols[i]]:terrain(xs[i],zs[j])-6;
    }
  }
  horizons.set(road,{xs:xs.slice(),zs:zs.slice(),heights});
  return heights;
}

// Two extra samples on each side of a local tile. One for erosion, one
// for normals and sky visibility. Adjacent tiles can arrive in any order
// and still agree on geometry AND lighting without stitching or new draws.
export function landscape(mesh,xs,zs,sample){
  const n=xs.length,pad=sample?2:0,points=[];
  const extend=a=>{
    if(!pad)return a;
    const step=a[1]-a[0],lo=a[0],hi=a[n-1];
    return [lo-2*step,lo-step,...a,hi+step,hi+2*step];
  };
  const xx=extend(xs),zz=extend(zs),stride=xx.length;
  const heights=sample?new Float64Array(stride*stride):horizonHeights(xx,zz);
  const verge=sample?new Float32Array(heights.length):null;
  if(sample){
    let cursor=0;
    for(const z of zz)for(const x of xx){
      const g=sample(x,z);
      heights[cursor]=g.y;
      verge[cursor++]=min(32,g.dist);
    }
  }
  const relief=erode(xx,zz,heights,verge);
  mesh.index=[];mesh.gridCount=n*n;
  for(let j=pad;j<n+pad;j++)for(let i=pad;i<n+pad;i++){
    const k=j*stride+i,x=xx[i],z=zz[j],y=relief[k];
    const a=i?1:0,b=i<stride-1?1:0,c=j?1:0,d=j<stride-1?1:0;
    const dx=(relief[k-a]-relief[k+b])/(xx[i+b]-xx[i-a]);
    const dz=(relief[k-c*stride]-relief[k+d*stride])/(zz[j+d]-zz[j-c]);
    const normal=unit([dx,1,dz]);
    let ao=1;
    if(a&&b&&c&&d){
      // The distant grid changes spacing. A uniform slope should not
      // darken just because a neighbour lies two cells further away.
      const bowl=(relief[k-1]-y)/(x-xx[i-1])+(relief[k+1]-y)/(xx[i+1]-x)
        +(relief[k-stride]-y)/(z-zz[j-1])+(relief[k+stride]-y)/(zz[j+1]-z);
      ao=clamp(1-bowl*.13,.53,1.075);
    }
    const weights=cover(x,z,y);
    const lava=basalt(x,z,y);
    const tone=lava>0?-lava:verge&&y>1300?verge[k]:weights[1]>.01?parcel(x,z).tone:0;
    const p=[x,y,z];
    if(sample)points.push(p);
    mesh.vertex(p,normal,weights,tone,ao,sample?3:4);
  }
  for(let j=1;j<n;j++)for(let k=1;k<n;k++){
    const i=j*n+k;
    mesh.index.push(i-n-1,i-1,i,i-n-1,i,i-n);
    if(sample){
      const skirt=(a,b)=>mesh.quad(a,b,add(b,[0,-75,0]),add(a,[0,-75,0]),[.24,.32,.17],UP,69);
      if(k===1)skirt(points[i-n-1],points[i-1]);
      if(k===n-1)skirt(points[i-n],points[i]);
      if(j===1)skirt(points[i-n-1],points[i-n]);
      if(j===n-1)skirt(points[i-1],points[i]);
    }
  }
}
// One 512-byte reflection profile for the whole lake, refreshed with the
// mountain mesh. No second full scene draw or per-frame readback.
function skyline(mesh,x,z){
  const strip=new Uint8Array(512);
  for(let j=0;j<mesh.gridCount*12;j+=12){
    const dx=mesh.data[j]-x,dz=mesh.data[j+2]-z,h=mesh.data[j+1];
    if(h<45)continue;
    const bin=floor(Math.atan2(dx,dz)*256/TAU);
    const angle=clamp(h/hypot(dx,h,dz)/1.3)*255;
    for(let i=-1;i<=1;i++){
      const k=((bin+i)&255)*2;
      if(angle>strip[k]){
        strip[k]=angle;
        strip[k+1]=255*clamp(.28*mesh.data[j+4]+smooth((h-935)/820));
      }
    }
  }
  return strip;
}
// Spatter rises from two vents inside the rim and lands back in the
// caldera. All particles share the distant mesh and move in the shader.
// The same seed survives horizon rebuilds without a jump or a new draw.
function eruption(mesh,economy){
  const rng=random(1150);
  for(let i=0;i<(economy?68:176);i++){
    const angle=TAU*rng(),distance=34+170*rng();
    const launch=[volcano.x+(i%2?48:-41),570,volcano.z+24*rng()-12];
    const height=115+205*rng()**2;
    const drift=[cos(angle)*distance,sqrt(9.81/(8*height)),sin(angle)*distance];
    const particle=[rng(),height,2.2+5*rng()];
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]])
      mesh.vertex(launch,drift,particle,u,v,70);
  }
}
function distant(x,z,economy) {
  // Nested spacings on a fixed world grid. Streaming another strip should
  // not resample every summit just because the rider moved a few metres.
  const mesh=new Mesh(),offset=[0];
  for(const [step,count] of [[24,40],[48,24],[96,20],[192,16],[384,14]]){
    const stride=economy?2:1;
    for(let j=0;j<count;j+=stride)offset.push(offset.at(-1)+step*stride);
  }
  const axis=coordinate=>{
    const center=Math.round(coordinate/384)*384;
    return [...offset.slice(1).reverse().map(r=>center-r),...offset.map(r=>center+r)];
  };
  landscape(mesh,axis(x),axis(z));
  mesh.ridge=skyline(mesh,x,z);
  if(roads[IMPORTED]){
    for(const quad of earthWater()?.quads||[])mesh.quad(...quad,WHITE,UP,2);
    return mesh;
  }
  mesh.quad([-25000,0,-25000],[25000,0,-25000],[25000,0,25000],[-25000,0,25000],WHITE,UP,2);
  waterfront(mesh,terrain,economy);
  eruption(mesh,economy);
  return mesh;
}
function hubMesh(m,hub){
  if(!hub)return;
  for(const face of hub.faces)for(const p of face)
    m.vertex(p.pos,p.normal,[1,p.seam,p.d],p.u,p.d,39);
  function bank(p){
    if(p.bank)return p.bank;
    const [x,y,z]=p.pos,l=.98/max(1,hypot(p.outX,p.outZ));
    const u=x+p.outX*l,v=z+p.outZ*l;
    return p.bank=[u,min(y-.38,ground(u,v).y-.15),v];
  }
  for(const [a,b] of hub.skirts){
    const p=bank(a),q=bank(b);
    const drop=v=>[v[0],v[1]-2.2,v[2]];
    m.quad(a.pos,b.pos,q,p,[.325,.284,.216],UP);
    m.quad(p,q,drop(q),drop(p),[.244,.211,.166],UP);
  }
}
function roadway(m,seg,economy){
  const {edge,i,joint}=seg;
  let {a,b}=seg;
  const road=roads[edge],earth=road.source?.continent||road.source?.earth;
  // Continue the surface underneath the chase camera on both ends of
  // point-to-point routes. The surveyed distance and profile stay intact.
  if(road.source?.continent&&!road.source.loop){
    const extend=(p,d)=>({...p,x:p.x+d*p.fx,z:p.z+d*p.fz,s:p.s+d});
    if(i===1)a=extend(a,-12);
    if(b===road.points.at(-1))b=extend(b,12);
  }
  const crossing=earth&&(earthCrossing(road,a)||earthCrossing(road,b));
  const lift=roadLift(edge),pier=boardwalk(edge,a.s);
  const surface=roadSurface({edge,s:a.s,surface:roads[edge].source?.surface});
  const kind=pier?16:surface==="Gravel"?20:surface==="Cobbles"?29:earth||edge>IMPORTED?32:5;
  const profile=kind===5||kind===32?markingProfile(road,seg):null;
  const shade=p=>1.045-.085*noise(p.x*.049,p.z*.049);
  for(const [p,d] of [[a,-1],[b,-1],[b,1],[a,-1],[b,1],[a,1]]){
    const c=shade(p);
    const distance=joint?(p===a?joint.start:joint.end):250;
    m.vertex(pointAt(p,lift,4.5*d),[-p.fx*p.grade+p.fz*(p.bank||0),1,-p.fz*p.grade-p.fx*(p.bank||0)],
      profile==null?[c,c,c]:[c,profile,distance],4.5*d,p.s,kind);
  }
  for(const d of [-1,1]){
    const edgeAt=(p,y)=>pointAt(p,y,d*4.5);
    m.quad(edgeAt(a,lift),edgeAt(b,lift),edgeAt(b,-1.4),edgeAt(a,-1.4),[.48,.46,.38],UP);
    if(pier){
      m.tube(edgeAt(a,-.34),edgeAt(a,1.04),.094,.094,[.147,.193,.22],6);
      for(const h of [.36,.67,.99]){
        m.quad(edgeAt(a,h),edgeAt(b,h),edgeAt(b,h+.057),edgeAt(a,h+.057),[.171,.202,.231],UP);
      }
      continue;
    }
    if(seg.span||edge===VOLCANO&&d===1&&isLavaPass(a.s)||crossing||a.s<160||road.length-b.s<160||cafeAt(edge,a.s,16)?.side===d||earth&&earthTown(road,a)||village(edge,a.s))continue;
    const rail=(d===-1 && edge<8 && sin(a.s*.012)>-.45) || (edge>=8 && d===Math.sign(a.grade) && abs(a.grade)>.032);
    if(rail){
      guardRail(m,seg,d,economy);
    } else if(i%6===1) {
      m.tube(edgeAt(a,-.48),edgeAt(a,.85),.084,.065,[.94,.936,.89],5);
      m.tube(edgeAt(a,.53),edgeAt(a,.77),.078,.075,[.062,.072,.09],5);
      m.tube(edgeAt(a,.58),edgeAt(a,.66),.081,.079,[1,.31,.09],5);
    }
  }
}
// Chalet geometry, with projecting eaves, recessed windows and shutters.
function chalet(m,x,y,z,angle,rng){
  const X=[cos(angle),0,sin(angle)],Z=[-sin(angle),0,cos(angle)];
  const pt=(a,b,c)=>[x+a*X[0]+c*Z[0],y+b,z+a*X[2]+c*Z[2]];
  const h=6.53+rng()*1.9,wall=[[.939,.814,.61],[.89,.863,.83],[.871,.584,.413],[.799,.862,.887]][floor(rng()*4)];
  const shutters=wall[2]>.7?[.12,.296,.381]:[.097,.266,.165];
  const roof=rng()<.45?[.39,.165,.091]:[.173,.194,.22],wood=[.254,.132,.079];
  for(const d of [-1,1]){
    const n=mul(Z,d);
    const rect=(a,b,w,H,f,c,k=0)=>m.quad(pt(a,b,d*f),pt(a+w,b,d*f),pt(a+w,b+H,d*f),pt(a,b+H,d*f),c,n,k);
    rect(-6,-4,12,h+4,4,wall,11);
    rect(-6,-4,12,4.48,4.02,[.539,.493,.421],11);
    // First-floor balcony, turned rail, canopy and shaded entrance.
    m.quad(pt(-5.64,3.29,d*4),pt(5.64,3.29,d*4),pt(5.64,3.29,d*5),pt(-5.64,3.29,d*5),wood,UP);
    for(let j=-5.53;j<=5.54;j+=.42)rect(j,3.28,.081,.94,4.96,wood);
    rect(-5.6,3.24,11.2,.22,5,wood);rect(-5.6,4.2,11.2,.082,5,wood);
    rect(-.89,-.1,1.6,2.82,4.05,wood);
    rect(-.74,1.44,1.31,1,4.09,wood,12);
    rect(-6,h-1,12,1.4,4.02,wood);
    for(let i=-5;i<5;i+=3)for(const floor of [.9,3.7]){
      rect(i,floor,1.65,1.73,4.05,wood);
      rect(i+.13,floor+.15,1.39,1.42,4.1,[.143,.249,.32],12);
      rect(i+.77,floor,.08,1.66,4.13,wall);
      rect(i-.36,floor,.33,1.73,4.06,shutters);
      rect(i+1.68,floor,.33,1.73,4.06,shutters);
      if(floor>3)rect(i-.18,floor-.16,2.12,.23,4.18,[.812,.122,.163]);
    }
    const side=mul(X,d);
    m.quad(pt(6*d,-4,-4),pt(6*d,-4,4),pt(6*d,h,4),pt(6*d,h,-4),wall,side,11);
    m.quad(pt(6.12*d,3.26,-4),pt(6.12*d,3.26,4),pt(6.12*d,3.47,4),pt(6.12*d,3.47,-4),wood,side);
    for(const start of [-2.6,.9])for(const low of [.94,3.7]){
      const x=6.04*d;
      m.quad(pt(x,low,start),pt(x,low,start+1.75),pt(x,low+1.82,start+1.75),pt(x,low+1.82,start),wood,side);
      m.quad(pt(x*1.01,low+.15,start+.13),pt(x*1.01,low+.15,start+1.62),pt(x*1.01,low+1.67,start+1.62),pt(x*1.01,low+1.67,start+.13),[.136,.229,.291],side,12);
    }
    m.quad(pt(6*d,h,-4),pt(6*d,h,4),pt(6*d,h+2.6,0),pt(6*d,h+2.6,0),wood,side);
    m.quad(pt(-6.7,h,4.9*d),pt(6.7,h,4.9*d),pt(6.7,h+2.7,0),pt(-6.7,h+2.7,0),roof,unit(add(UP,mul(n,.55))),10);
    rect(-6.7,h-.15,13.4,.19,4.9,wood);
    for(const k of [-5.97,5.97]){
      m.tube(pt(k,-.11,d*4),pt(k,h,d*4),.127,.127,wood,5);
    }
  }
  m.tube(pt(2,h+3.4,.94),pt(2,h+3.74,.94),.58,.58,wood,4);
  m.tube(pt(2,h,.94),pt(2,h+3.56,.94),.49,.49,[.51,.33,.237],4);
}
function terrainTile(tx,tz,economy) {
  const m=new Mesh(),shadow=new Mesh(),grass=new Mesh(),x0=tx*tileSize,z0=tz*tileSize;
  const water=earthWater(),continent=indexed?.source?.continent;
  const count=economy?22:40;
  const seq=Array.from({length:count+1},(_,i)=>i*tileSize/count);
  landscape(m,seq.map(t=>t+x0),seq.map(t=>t+z0),ground);
  hubMesh(m,hubs.get(id(tx,tz)));
  function surface(x,z,fallback){
    const u=(x-x0)*count/tileSize,v=(z-z0)*count/tileSize;
    if(u<0 || v<0 || u>=count || v>=count)return fallback;
    const i=(floor(v)*(count+1)+floor(u))*12+1,j=i+(count+1)*12;
    const a=u%1,b=v%1;
    return m.data[i]*(1-max(a,b))+m.data[j+12]*min(a,b)+
      (a>b?m.data[i+12]*(a-b):m.data[j]*(b-a));
  }
  for(let x=tx*4;x<tx*4+4;x++)for(let z=tz*4;z<tz*4+4;z++)
    for(const seg of cells.get(id(x,z))||[]){
      // Named meeting places can sit on the exposed side of a fork.
      // The junction owns the tarmac and both verges, not the café.
      landmarks(m,seg,ground,random(Math.imul(seg.i,34171)^seg.edge),economy);
      if(seg.joint?.shared)continue;
      roadway(m,seg,economy);
      verge(m,grass,seg,ground,surface,random(Math.imul(seg.i,11939)^seg.edge^0x28198),economy);
    }
  const rng=random(id(tx,tz)^0xba2ee);
  const homes=[];
  // Purpose-built summit roads have their own refuges. A random town
  // above the tree line would also intersect the refuge terrace.
  const housing=indexed?.source?.key?0:62;
  const refuge=!housing&&indexed.peak>950?at({edge:IMPORTED,s:indexed.climb-385,dir:1}):null;
  for(let i=0;i<housing;i++){
    const x=x0+9+142*rng(),z=z0+9+142*rng(),g=ground(x,z);
    if(water&&(inWater(x,z,water)||earthTown(indexed,{x,z})||i>6))continue;
    if(g.clearance||g.arena||g.dist<15||g.dist>24||!indexed&&Math.atan2(x,z)>PI/4&&Math.atan2(x,z)<PI/2||cover(x,z,g.y)[2]>.38||!indexed&&(g.y<12||g.y>43||hypot(x,z)<shore(Math.atan2(x,z)))||noise(x*.003,z*.003)<.41||homes.some(p=>hypot(p[0]-x,p[1]-z)<21))continue;
    homes.push([x,z]);
    chalet(m,x,g.y,z,-Math.atan2(x,z),rng);
    shadow.shadow([x,g.y+.18,z],[11,0,0],[0,0,9],.67);
  }
  for(let i=0;i<(economy?225:380);i++){
    const x=x0+rng()*tileSize,z=z0+rng()*tileSize;
    const g=ground(x,z);
    if(water&&(inWater(x,z,water)||g.dist<22&&earthTown(indexed,{x,z})))continue;
    if(refuge&&hypot(x-refuge.x,z-refuge.z)<25)continue;
    if (g.dist<g.clearance||g.arena||g.dist<6 || !indexed&&g.y<2 || homes.some(p=>hypot(p[0]-x,p[1]-z)<9)) continue;
    const [density,field,sand]=cover(x,z,g.y);
    g.y=surface(x,z,g.y);
    if(g.y>1150&&(!continent||density<.12)){
      if(i<(economy?15:38)&&g.dist>10){
        // Outcrops weather into aprons of smaller fragments. Sample a
        // second random stream so the economy tier retains the main slabs.
        const seam=noise(x*.016,z*.014);
        if(seam<.39)continue;
        const chips=random(id(tx,tz)^Math.imul(i+1,94849));
        const angle=1.15+seam*2.1+.42*chips();
        const radius=.36+chips()**2*min(4.05,g.dist*.27)*min(1,2*seam-.35);
        scree(m,shadow,x,g.y,z,radius,angle,surface,chips);
        if(!economy&&radius>1.1){
          // The biggest slabs split into overlapping shelves at their
          // base, followed by an apron of smaller broken pieces.
          const shelves=radius>2.3?2:0;
          for(let j=0;j<2+shelves;j++){
            const a=j<shelves?angle+j*PI+.6*(chips()-.5):angle+.75+chips()*3.8;
            const dist=radius*(j<shelves?.86:1.12);
            const px=x+cos(a)*dist,pz=z+sin(a)*dist;
            const py=surface(px,pz,NaN);
            const scale=j<shelves?.51+.24*chips():.12+.35*chips();
            if(Number.isFinite(py))scree(m,shadow,px,py,pz,radius*scale,angle+.62*chips(),surface,chips);
          }
        }
      }
      continue;
    }
    if(sand>.6 && (!water||continent) && g.dist>22 && i<(economy?7:21)){
      const r=1+rng()**2*min(12,g.dist*.42);
      boulder(m,x,g.y-.36,z,r,true,rng);
      boulder(m,x+.57*r,g.y-.22,z-r*.49,r*.56,true,rng);
      continue;
    }
    if (field>.54 && i<90 && g.dist>13 && noise(.018*x,.018*z)>.43){
      const light=.79+rng()*.27;
      plant(m,x,g.y-.41,z,3+6*rng(),4+floor(rng()*3),[light,light,light],4+2*rng());
      continue;
    }
    if(i<(economy?6:35) && field<.37 && sand<.23){
      // A slab spreads to 1.24 radii: one beside the road stays off the tarmac.
      const r=min(.38+rng()**3*3,max(.38,(g.dist-5.4)/1.24));
      boulder(m,x,g.y-.4,z,r,false,rng);
      continue;
    }
    if(density<.04||rng()>.05+density*.73||!continent&&g.y>820)continue;
    // Stands share a canopy height and species. At the alpine tree line
    // wind stunts the isolated trees before the last roots give way.
    const grove=noise(.008*x+4,.008*z);
    const h=(6+9*grove+9*rng()**1.7)*(1-.54*smooth((g.y-1020)/740));
    const light=.56+rng()*.32+.17*grove;
    const deciduous=g.y<620&&grove+.19*rng()>.585;
    const species=deciduous?4+floor(rng()*3):floor(rng()*4);
    plant(m,x,g.y-.72,z,h,species,[light,.97*light,light*(deciduous?.84:1)],h*(species<4?.54:.84));
    shadow.shadow([x,g.y+.075,z],[h*.24,0,0],[0,0,h*.18],.41);
  }
  for(let i=0;i<(economy?395:870);i++){
    const x=x0+rng()*tileSize,z=z0+rng()*tileSize;
    const g=nearest(x,z);
    if(g.arena||g.dist<5.8||g.dist>29||g.clearance&&g.dist<19||
      water&&(inWater(x,z,water)||g.dist<19&&earthTown(indexed,{x,z})))continue;
    const y=surface(x,z,g.y);
    if(y>1120||!indexed&&y<2)continue;
    const root=min(y,surface(x-.23,z,y),surface(x+.23,z,y),surface(x,z-.23,y),surface(x,z+.23,y));
    if(y-root>.12)continue;
    const [,field,sand]=cover(x,z,y);
    const r=.18+.42*rng()+.17*field;
    tuft(grass,x,root,z,r,sand>.53,rng,true);
  }
  return {m,shadow,grass};
}


// Keep the fractional remainder when refresh and target are not multiples.
// Otherwise asking for 60 on a 144 Hz panel permanently waits for every third
// callback and tops out at 48. Never replay missed frames after a long stall.
export function framePacer(fps){
  const interval=fps>0?1000/fps:0;
  let next;
  return now=>{
    if(!interval)return true;
    if(next===undefined||now>=next+interval)next=now;
    if(now+.5<next)return false;
    next+=interval;
    return true;
  };
}

// Two tyre contact points, 1.01 m apart. Sample the same road in either
// direction. A compliant gravel fork takes more of the jolt at the bars.
export function suspension(r,frame,reduced){
  if(reduced||r.speed<.35)return [0,0];
  const road=roadSurface(r);
  const size=(road==="Cobbles"?.012:road==="Gravel"?.009:road==="Timber"?.005:.0016)*smooth(r.speed/8)*(r.tyreBuzz||1);
  const vibration=s=>size*(sin(s*7.2)+.45*sin(s*12.1)+.25*sin(s*2.9));
  const brake=r.brake||r.autoBraking?smooth(r.speed/6):0;
  const rear=vibration(r.s-r.dir*.428);
  const front=vibration(r.s+r.dir*.582);
  return [rear*.76+brake*.002,front*(frame===4?.42:.8)-brake*(frame===4?.017:.006)];
}
function passingVehicle(){
  const m=new Mesh(),body=[.135,.36,.48],glass=[.08,.168,.224];
  // Tapered transverse sections from the tailgate to the bonnet.
  const sections=[[-2,.76,.83],[-1.76,.87,1.13],[-1.38,.77,1.51],[.39,.73,1.51],[1.16,.84,.94],[2,.77,.75]];
  for(let i=1;i<sections.length;i++){
    const [a,x,h]=sections[i-1],[b,y,k]=sections[i];
    for(const side of [-1,1]){
      const panel=(w,l,H,W,L,K,c)=>m.quad([w*side,l,a],[W*side,L,b],[W*side,K,b],[w*side,H,a],c,[side,0,0]);
      panel(x,.26,min(.91,h),y,.26,min(.91,k),body);
      if(i>1&&i<5)panel(x,.91,h,y,.91,k,glass);
    }
    m.quad([-x,h,a],[x,h,a],[y,k,b],[-y,k,b],i===4||i===2?glass:body,UP);
  }
  for(const d of [-1,1]){
    m.quad([-.77,.26,2*d],[.77,.26,2*d],[.77,.76,2*d],[-.77,.76,2*d],body,[0,0,d]);
    for(const other of [-1,1]){
      m.ball([d*.59,.62,2*other],[.16,.078,.038],other>0?[1,.97,.81]:[.91,.055,.038],6);
      m.tube([d*.72,.329,other*1.26],[d*.886,.329,other*1.26],.332,.332,carbon,10);
      m.ball([d*.892,.329,other*1.26],[.023,.206,.206],alloy,8);
    }
  }
  return m;
}
function droplets(){
  const m=new Mesh(),rng=random(93);
  for(const hub of [-.428,.582]){
    for(let j=0;j<62;j++){
      const seed=[rng(),rng(),rng()];
      for(const [u,v] of [[-.9,-1],[.9,-1],[0,1.5]])m.vertex([0,0,hub],seed,WHITE,u,v,31);
    }
  }
  return m;
}

// Use native display information to re-arm the pacer on screen changes.
// Let adaptive resolution work first. A persistently overloaded high-refresh
// display can settle at half refresh, then try full rate after recovery.
export function adaptiveDisplay(){
  let hz,cap,present,measure,start,slow=0,stable=0;
  function set(rate,now){
    cap=rate;present=framePacer(rate);measure=displayBudget(rate);
    start=now;slow=stable=0;
  }
  return (now,refresh,fps)=>{
    const target=clamp(Number(refresh)||60,60,120);
    if(hz!==target){hz=target;set(hz,now);}
    if(now-start>=1000){
      if(now-start>2000||!fps)slow=stable=0;
      else if(cap>60){
        slow=fps<cap*.78?slow+1:0;
        if(slow>=3)set(60,now);
      }else if(hz>60){
        stable=fps>=58?stable+1:0;
        if(stable>=15)set(hz,now);
      }
      start=now;
    }
    const budget=measure(now);
    return present(now)?budget:0;
  };
}

// Measure animation callbacks before either the frame cap or the render worker
// can skip them. A cap above the refresh rate cannot create more frames.
export function displayBudget(fps=0){
  const limit=fps>0?1000/fps:0,intervals=new Float64Array(16);
  let previous,count=0,display=1000/60;
  return now=>{
    const elapsed=now-previous;
    previous=now;
    if(elapsed>=250||elapsed<0){
      count=0;display=1000/60;
    }else if(elapsed>=3&&elapsed<40){
      intervals[count++]=elapsed;
      if(count===intervals.length){
        // Ignore isolated short callbacks and occasional dropped frames.
        // Keep the 60 Hz baseline when the main thread itself is overloaded.
        display=clamp(intervals.sort()[3],1000/240,1000/60);
        count=0;
      }
    }
    return max(limit,display);
  };
}

// The interval between submitted images includes missed callbacks when
// the worker or GPU was still busy. Keep the fast pixel adjustment separate
// from effects. Losing one frame should never clear the far end of a pack.
export function frameQuality(economy=false){
  let size=1,samples=0,load=0,stable=0,lastBudget=0;
  let actual=0,expected=0,slow=0,clear=0,target=0,stress=0;
  // A step up in resolution is on trial for three windows. `held` is the
  // size that kept time before it. `wall` is a size that has just failed
  // here, retried only after `rest` ms (4 s, doubling to 64 s).
  let held=0,trial=0,wall=Infinity,rest=0,since=0;
  return {get stress(){return stress;},sample(ms,budget,ceiling=1,reduced=false){
    size=min(ceiling,size);
    // Preserve the current image through a tab restore or monitor change.
    // Neutralise samples already counted against the old frame cap.
    const valid=ms>0&&ms<=900&&budget>0;
    if(!valid||abs(budget-lastBudget)>lastBudget*.16){
      actual=expected=slow=clear=stable=0;
      // A different display or frame cap is a different limit to learn.
      if(valid||budget!==lastBudget){trial=rest=0;wall=Infinity;}
      lastBudget=budget;
      if(!valid){load=samples=0;return size;}
      load=samples;
    }
    const ratio=clamp(ms/budget,.5,4);
    load+=ratio;samples++;since+=ms;
    // One step too many shows at once: every frame misses its slot. Go
    // straight back to the size that held, before the miss is long enough
    // to cost any effects, rather than a fifth below it, and leave that
    // step alone for a while. Otherwise a display just short of the next
    // step climbs, drops and climbs again for as long as the ride lasts.
    if(trial&&held<size&&(samples===20?load>samples*1.10:trial===3&&samples>=6&&load>samples*1.6)){
      wall=size;size=held;
      rest=rest?min(64000,rest*2):4000;since=0;
      trial=stable=load=samples=0;
      actual=expected=slow=0;
      return size;
    }
    // Wall-clock windows rather than frame counts keep the same hysteresis
    // at 60 and 240 Hz. Limit each stall's contribution and blend between
    // stages. Restoring effects requires substantially more headroom.
    actual+=min(ratio,3)*budget;expected+=budget;
    if(actual>=250){
      slow=actual>expected*1.12?slow+1:0;
      clear=actual<expected*1.045?clear+1:0;
      if(slow>=2){target=min(3,target+1);slow=0;}
      if(clear>=10){target=max(0,target-1);clear=0;}
      actual=expected=0;
    }
    const step=min(ms,60)/(reduced?960:480);
    stress+=clamp(target-stress,-step*.5,step);
    if(samples===20){
      const pressure=load/samples;
      if(pressure>1.10){
        size=max(economy?.74:.46,size*(pressure>1.65?.79:.91));
        stable=trial=0;
      }else{
        // A step that kept time through its trial has moved the wall.
        if(trial&&!--trial&&size>wall-.001){wall=Infinity;rest=0;}
        if(pressure<1.045 && ++stable>=6){
          stable=0;
          const next=min(ceiling,size+.045);
          if(next>size&&(next<wall-.001||since>=rest)){held=size;size=next;trial=3;}
        }
      }
      load=samples=0;
    }
    return size;
  }};
}

// Continuous budgets, independent of rider physics or the display pacer.
// First simplify specular detail and far terrain, then shorten soft shadows.
// Keep every nearby rider until the last stage, even in a crowded sprint.
export function renderRanges(setting,stress,economy=false){
  const low=economy||setting==="performance",balanced=setting==="balanced";
  const reflections=smooth(stress),ground=smooth((stress-.25)/1.5);
  const shadows=smooth(stress-1),pack=smooth(stress-2);
  const grass=mix(economy?40:low?48:balanced?58:70,24,ground);
  const near=low?5:balanced?6:setting==="cinematic"?14:9.5;
  const detail=mix(near,min(near,5.5),ground);
  const capacity=economy?8:low?16:contactLimit;
  return {grass,ground,shadows,reflections,detail,capacity,
    shade:mix(near*2.6,10,shadows),far:145-65*pack,limit:mix(capacity,min(11,capacity),pack)};
}

// Ease distant silhouettes away across several places in the sorted pack.
// Always retain the wheels immediately around the rider. Network opacity
// and the existing lead-in at the chase camera are applied separately.
export function riderCoverage(range,depth,rank,prior,elapsed,reduced=false){
  const tail=smooth((rank+1-range.limit)/3)*smooth((depth-16)/14);
  const goal=(1-tail)*smooth((range.far-depth)/18);
  if(prior==null||elapsed<=0||elapsed>900)return goal;
  // Limit the change even when riders swap order at the cut or a busy
  // GPU skips callbacks. Keep these silhouettes until their fade is done.
  const delta=min(elapsed,48)/(reduced?560:320);
  return prior+clamp(goal-prior,-delta,delta);
}

const riderLine=r=>r.pose?.line??r.lane??1.41;

// Turn within the road plane before leaning, so both wheels stay on the
// gradient. The shadow pass uses exactly the same frame as the lit rider.
export function bikeFrame({fx,fz,grade,bend},pose,speed,reduced=false){
  const {angle,stand,rpm,yaw=0,bank=0,curvature=0}=pose;
  const rock=reduced?0:(.003+.033*stand)*sin(angle)*smooth(rpm/40);
  const tilt=clamp((pose.lean??Math.atan(bend*speed*speed/9.81))+bank,-.51,.51)+rock;
  // Assemble the three matrix columns in place. Only the matrix and the
  // road normal need to survive for the contact, shadow and colour passes.
  const invLength=1/(hypot(fx,grade,fz)||1),invWidth=1/(hypot(-fz,0,fx)||1);
  const x=fx*invLength,y=grade*invLength,z=fz*invLength;
  const sx=-fz*invWidth,sz=fx*invWidth;
  const normal=[-sz*y,sz*x-sx*z,sx*y];
  const basis=[sx,0,sz,0,0,0,x,y,z];
  const cy=cos(yaw),sy=sin(yaw),ct=cos(tilt),st=sin(tilt);
  for(let i=0;i<3;i++){
    const side=basis[i],along=basis[i+6];
    const right=yaw?side*cy-along*sy:side;
    if(yaw)basis[i+6]=along*cy+side*sy;
    basis[i]=right*ct-normal[i]*st;
    basis[i+3]=normal[i]*ct+right*st;
  }
  return {basis,normal,steer:Math.atan(1.01*(bend+curvature))};
}

// Share the final wheel placement across contact, projected shadow and
// lit passes. Never use a predicted centreline after the bike has steered.
function placeBike(person,reduced,studio){
  const {r,p,lane}=person;
  person.frame=bikeFrame(p,r.pose,r.speed,reduced);
  person.foot=pointAt(p,roadLift(r.edge)+.006,lane);
  if(!studio)fitJunction(person.foot);
}

export function packRoadContacts(out,people,range,weather,reduced){
  let count=0;
  const water=(weather.damp??weather.wet??0)*(1-range.reflections)*(1-(weather.ice||0));
  for(const person of people){
    const {r,depth,opacity=1}=person;
    // The road material already accounts for the local rider. Ghosts
    // don't make a second dark patch when their wheel lines up with ours.
    if(!depth||r.ghost||depth>=range.shade)continue;
    const strength=opacity*smooth((range.shade-depth)/5);
    if(strength<.01||count>=contactLimit)continue;
    placeBike(person,reduced,false);
    const {basis:b,normal}=person.frame;
    const offset=count++*12;
    out.set(person.foot,offset);
    out[offset+3]=strength;
    out[offset+4]=b[6];out[offset+5]=b[7];out[offset+6]=b[8];
    out[offset+7]=water>.01?water*smooth((15-depth)/6)*(1-portal(r.edge,r.s)):0;
    out.set(normal,offset+8);
    // Sine of the lean, signed by the rider's right vector.
    out[offset+11]=-(b[0]*normal[0]+b[1]*normal[1]+b[2]*normal[2]);
  }
  return count;
}

// Third-person chase rig. Follow the rider's line without swinging the
// camera with the handlebars, even on switchbacks.
export function cameraPose(st,p,was,dt,portrait,reduced,nearby=0) {
  const comfort=reduced||st.chase?.comfort===true;
  const distance=clamp(Number(st.chase?.distance)||0,-.4,2);
  const height=clamp(Number(st.chase?.height)||0,-.21,.8);
  const effort=comfort?0:smooth(((st.pose?.rpm||0)-64)/41)*(st.pose?.stand||0);
  // Keep the same point on the back of the jersey framed as the boom
  // moves. Only riders within the immediate group affect the lens.
  const bunch=comfort?0:smooth((nearby-2)/6);
  const recoil=distance+effort*.65+bunch*.58;
  const lift=height+bunch*.37;
  const crank=comfort?0:(st.pose?.angle||0);
  const lookahead=comfort?10:clamp(6+st.speed*.44,7,15);
  const look=at(travel({...st},lookahead));
  const slope=(look.y-p.y)/lookahead;
  const bank=clamp(Math.atan(p.bend*st.speed*st.speed/9.81),-.52,.52);
  const texture=comfort?0:suspension(st,st.outfit?.[3],false);
  const vibration=comfort||!was||dt<=0?0:(texture[0]+texture[1])*.4+smooth((st.pose?.rpm||0)/60)*.005*cos(2*crank);
  const boom=(portrait?4.95:4.56)+recoil;
  const rig={
    rear:boom,high:(portrait?1.98:1.92)+lift,offset:portrait?.28:.58,
    tilt:slope*.63+p.grade*.37-(portrait?.187:.155)-(lift-.17*recoil)/(boom+.35),
    bank:comfort?0:bank*.115,
    fy:(portrait?1.56:2.02)*(comfort?1:1-.085*smooth((st.speed-7)/12)-.05*bunch),
    dx:mix(p.fx,look.fx,.09),dz:mix(p.fz,look.fz,.09),
    dir:st.dir,x:p.x,z:p.z
  };
  // Lower elevated cameras into the bore along the approach, then
  // restore the original view. This also handles replay seeks and U-turns.
  const [entry,exit]=volcano.tunnel;
  const enclosed=st.edge===VOLCANO?smooth((st.s-entry+110)/72)*smooth((exit+110-st.s)/72):0;
  // Leave room for the crater above the bridge without cutting off the
  // rear wheel. Ease out before the rider reaches the first island bend.
  if(st.edge===VOLCANO&&!portrait&&!comfort){
    const [a,b]=volcano.bridges[st.dir===1?0:1];
    rig.tilt+=.085*smooth((st.s-a+145)/320)*smooth((b+145-st.s)/320);
  }
  const close=enclosed?{...rig}:null;
  if(st.camera==="aerial")Object.assign(rig,{high:15,rear:12,tilt:-.91,fy:1.5,offset:0,bank:0});
  if(st.camera==="wide")Object.assign(rig,{high:3.6,rear:8,tilt:p.grade-.28,fy:1.71,offset:2.1});
  if(st.camera==="heli")Object.assign(rig,{high:21,rear:17,offset:14,fy:1.68,tilt:-.89,bank:0});
  if(close&&(st.camera==="aerial"||st.camera==="heli"||st.camera==="wide")){
    for(const k of ["high","rear","offset","fy","tilt","bank"])rig[k]=mix(rig[k],close[k],enclosed);
  }
  const snap=!was || was.dir!==st.dir || reduced || dt>.5 || hypot(p.x-was.x,p.z-was.z)>10;
  if(!snap){
    for(const key of ["rear","high","offset","tilt","bank","fy","dx","dz"]){
      const rate=key==="dx"||key==="dz"?16:key==="bank"?10:key==="rear"||key==="high"||key==="fy"?2.8:7;
      rig[key]=mix(was[key],rig[key],1-exp(-dt*rate));
    }
  }
  // Cap angular lag relative to the current road tangent, even with a very
  // low display rate or a discontinuity where two roads join.
  const limit=portrait?.056:.11;
  rig.dx=clamp(rig.dx,p.fx-limit,p.fx+limit);
  rig.dz=clamp(rig.dz,p.fz-limit,p.fz+limit);
  const {rear,high,offset,tilt,fy,dx,dz}=rig;
  if(st.camera==="roadside"){
    const until=22-((st.dir*st.s%19+19)%19);
    const next=at(travel({...st},until)),eye=pointAt(next,1.3,4.1);
    const target=pointAt(p,1.15,riderLine(st)),forward=unit(sub(target,eye)),right=unit(cross(forward,UP));
    return {eye,forward,right,up:cross(right,forward),fy:1.83,rig};
  }
  const eye=add(pointAt(p,.1,riderLine(st)-offset),[-p.fx*rear,high-p.grade*rear+vibration,-p.fz*rear]);
  const pan=offset/(rear+1.07);
  const forward=unit([dx-p.fz*pan,tilt,dz+p.fx*pan]);
  const level=unit(cross(forward,UP)),vertical=cross(level,forward);
  const right=add(mul(level,cos(rig.bank)),mul(vertical,-sin(rig.bank)));
  return {eye,forward,right,up:cross(right,forward),fy,rig};
}

// Use exactly the drawing frustum for both the current patch and the views
// around the next bend. A tile at the road centre precedes the distant verge.
const nearestFirst=(a,b)=>a.d-b.d;
const seasons={autumn:1,winter:2,spring:3},noWeather={};
export function tilePatch(p,fx,fz,rx,rz,lens,margin=0,radius=2,seen){
  const tx=floor(p.x/tileSize),tz=floor(p.z/tileSize),rows=[];
  for(let x=tx-radius;x<=tx+radius;x++)for(let z=tz-radius;z<=tz+radius;z++){
    const dx=(x+.5)*tileSize-p.x,dz=(z+.5)*tileSize-p.z;
    const along=dx*fx+dz*fz,across=dx*rx+dz*rz;
    if(along< -126-margin||abs(across)>max(0,along)/lens+180+margin)continue;
    const key=id(x,z);
    if(!seen?.has(key))rows.push({key,x,z,d:dx*dx+dz*dz});
  }
  return rows;
}

// Follow the selected road through hairpins, turns and summit turnarounds.
// Use a short probe beyond the other exits as insurance against a late pick.
export function tileAhead(st,lens=1){
  const route=[],scenery=new Map(),exits=new Map();
  const reach=clamp((st.speed||0)*7,96,240);
  const probe=(d,pick=st.pick)=>at(travel({edge:st.edge,s:st.s,dir:st.dir,pick,name:st.name},d));
  const byRange=(a,b)=>a.d-b.d;
  // The frusta overlap heavily, especially when braking for a fork.
  // Keep each scenery tile in its first probe's distance order. Preserve
  // the three road samples at the head even if they share a tile.
  for(const d of [10,reach*.25,reach*.55,reach]){
    const p=probe(d);
    const fresh=tilePatch(p,p.fx,p.fz,-p.fz,p.fx,lens,42,2,scenery);
    for(const row of fresh.sort(byRange))scenery.set(row.key,row);
    if(d!==10)route.push(scenery.get(id(floor(p.x/tileSize),floor(p.z/tileSize))));
  }
  const junction=st.edge===IMPORTED?earthJunction(st):left(st)<=reach?fork(st):null;
  const distance=junction?.distance??left(st);
  if(junction&&distance<=reach)for(let i=0;i<junction.options.length;i++){
    if(i===(junction.pick??junction.choice))continue;
    // Only the closest four tiles of an alternative exit are wanted.
    // At a 42 m margin they always fall in its immediate 3 × 3 patch.
    const p=probe(distance+70,i);
    const rows=tilePatch(p,p.fx,p.fz,-p.fz,p.fx,lens,42,1).sort(byRange);
    for(const row of rows.slice(0,4)){
      exits.set(row.key,row);
      scenery.delete(row.key);
    }
  }
  for(const row of route){exits.delete(row.key);scenery.delete(row.key);}
  return [...route,...exits.values(),...scenery.values()];
}

// Only one task is queued to the landscape worker. New steering decisions
// can reprioritise everything else before its next transferable mesh arrives.
export function streaming(tiles,economy){
  let worker,last=-Infinity,pending,started,route,queue=[];
  const ready=new Map(),wanted=new Map();
  function close(){
    worker?.terminate();worker=null;pending=null;queue=[];ready.clear();wanted.clear();
  }
  function pump(){
    if(!worker||pending!=null)return;
    while(queue.length){
      const job=queue.shift();
      if(ready.has(job.key)||tiles.has(job.key))continue;
      pending=job.key;started=performance.now();
      try{worker.postMessage({...job,economy});}catch{close();}
      return;
    }
  }
  try{
    worker=new Worker(new URL("./alpine-scene.js",import.meta.url),{type:"module",name:"alpine-landscape"});
    worker.onerror=worker.onmessageerror=close;
    if(indexed)worker.postMessage({course:indexed.source});
    worker.onmessage=({data})=>{
      if(!worker)return;
      if(data.error||data.key!==pending){close();return;}
      pending=null;
      if(wanted.has(data.key)&&!tiles.has(data.key))ready.set(data.key,data);
      pump();
    };
  }catch{close();}
  function prime(st,now,distance,p,visible,lens){
    if(!worker)return;
    if(pending!=null&&performance.now()-started>5000){close();return;}
    const turn=st.edge+":"+st.dir+":"+st.pick+":"+floor(p.x/tileSize)+":"+floor(p.z/tileSize);
    if(now-last<220&&route===turn&&!visible.some(t=>!tiles.has(t.key)&&!ready.has(t.key)&&pending!==t.key&&!queue.some(q=>q.key===t.key)))return;
    last=now;route=turn;
    wanted.clear();
    // A switchback can travel far along the ridge before leaving the
    // current horizon. Refresh a stale preview while there is still time.
    const hills=ready.get("hills");
    if(hills&&distance<607&&hypot(p.x-hills.x,p.z-hills.z)>315)ready.delete("hills");
    if(distance>385)wanted.set("hills",{key:"hills",x:p.x,z:p.z});
    for(const row of [...visible.slice().sort((a,b)=>a.d-b.d),...tileAhead(st,lens)]){
      if(!tiles.has(row.key))wanted.set(row.key,row);
      if(wanted.size>=18)break;
    }
    for(const key of ready.keys())if(!wanted.has(key))ready.delete(key);
    queue=[...wanted.values()];
    pump();
  }
  return {prime,close,get active(){return !!worker;},take(key){
    const tile=ready.get(key);ready.delete(key);return tile;
  },warm(tx,tz){
    for(const [key,t] of ready)if(key!=="hills"&&abs(t.x-tx)<=2&&abs(t.z-tz)<=2){
      ready.delete(key);
      if(!tiles.has(key))return t;
    }
  }};
}
function buildLandscape({key,x,z,economy}){
  indexRoads();
  const meshes=key==="hills"?{m:distant(x,z,economy)}:terrainTile(x,z,economy);
  const buffers=[];
  for(const mesh of Object.values(meshes)){
    mesh.data=new Float32Array(mesh.data);buffers.push(mesh.data.buffer);
    if(mesh.index){mesh.index=new Uint16Array(mesh.index);buffers.push(mesh.index.buffer);}
  }
  self.postMessage({key,x,z,...meshes},buffers);
}

const hairTones=[[.145,.082,.061],[.608,.427,.222],[.422,.408,.397]];
const visors=[[.048,.142,.207],[.78,.243,.026],[.074,.082,.104]];
// Each colour is parsed once: the same few are asked for by every rider in
// every frame. The result is shared, so callers must not write to it.
const pigments=new Map();
function pigment(hex,fallback){
  if(typeof hex!=="string")return fallback;
  let rgb=pigments.get(hex);
  if(rgb===undefined){
    if(/^#[a-f0-9]{6}$/i.test(hex)){
      const n=parseInt(hex.slice(1),16);
      rgb=[(n>>16)/255,((n>>8)&255)/255,(n&255)/255];
    }else rgb=null;
    if(pigments.size>=512)pigments.clear();
    pigments.set(hex,rgb);
  }
  return rgb||fallback;
}
const noOutfit=[],noStyle={};

// Two backends behind one small device interface. The renderer sets every
// shader value by name (the schema in alpine-light.js), uploads meshes and
// issues draws in exactly the same order on both. WebGL 2 keeps its state
// machine; WebGPU snapshots the two uniform blocks into ring buffers at each
// draw and picks a pipeline for the current blend, depth and stencil state.
const softwareRenderer=/swiftshader|llvmpipe|softpipe|software rasterizer/i;
function glDevice(canvas,studio,forced={}){
  // The ride draws into its own multisampled target (alpine-post.js), so the
  // canvas itself needs no antialiasing buffer. The garage draws directly.
  const gl=canvas.getContext("webgl2",{antialias:studio,alpha:studio,stencil:true,powerPreference:"high-performance"});
  if(!gl)throw Error("3D needs WebGL 2.");
  const [maxWidth,maxHeight]=gl.getParameter(gl.MAX_VIEWPORT_DIMS);
  const maxBuffer=gl.getParameter(gl.MAX_RENDERBUFFER_SIZE);
  // A software rasteriser can block compositing even in a worker. Keep the
  // terrain and physics identical, with a coarser mesh and smaller buffer.
  const info=gl.getExtension("WEBGL_debug_renderer_info");
  const economy=forced.economy??(!!info && softwareRenderer.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)));
  const post=studio?null:postProcess(gl,economy);
  const program=makeProgram(gl,vertex,economy?fragment.replace("#version 300 es","#version 300 es\n#define SOFTWARE"):post?.hdr?fragment.replace("#version 300 es","#version 300 es\n#define HDR"):fragment);
  gl.useProgram(program);
  // `last` mirrors what the program holds, so a value set to what it already
  // is costs no call (a pack of riders shares most of its kit and bike values).
  const floats={float:1,int:1,bool:1,vec2:2,vec3:3,vec4:4,mat3:9,mat4:16};
  const table=new Map(uniformList(vertex,fragment).filter(u=>!u.sampler)
    .map(u=>[u.name,{type:u.type,loc:gl.getUniformLocation(program,u.len?u.name+"[0]":u.name),
      last:new Float64Array(floats[u.type]*(u.len||1)).fill(NaN)}]));
  gl.uniform1i(gl.getUniformLocation(program,"grain"),0);gl.uniform1i(gl.getUniformLocation(program,"forest"),1);
  gl.uniform1i(gl.getUniformLocation(program,"ridge"),3);
  let tex=[],fence;
  function set(name,a,b,c,d){
    const u=table.get(name);
    if(!u||u.loc===null)return;
    const l=u.loc,last=u.last;
    if(typeof a!=="number"){
      const n=a.length;
      if(n<=last.length){
        let i=0;
        while(i<n&&last[i]===a[i])i++;
        if(i===n)return;
        for(;i<n;i++)last[i]=a[i];
      }
    }else if(last[0]===a&&(b===undefined||last[1]===b&&(c===undefined||last[2]===c&&(d===undefined||last[3]===d))))return;
    else{
      last[0]=a;
      if(b!==undefined){last[1]=b;if(c!==undefined){last[2]=c;if(d!==undefined)last[3]=d;}}
    }
    if(typeof a!=="number")switch(u.type){
      case "float":gl.uniform1fv(l,a);return;
      case "vec2":gl.uniform2fv(l,a);return;
      case "vec3":gl.uniform3fv(l,a);return;
      case "vec4":gl.uniform4fv(l,a);return;
      case "mat3":gl.uniformMatrix3fv(l,false,a);return;
      case "mat4":gl.uniformMatrix4fv(l,false,a);return;
      default:gl.uniform1iv(l,a);return;
    }
    switch(u.type){
      case "float":gl.uniform1f(l,a);return;
      case "vec2":gl.uniform2f(l,a,b);return;
      case "vec3":gl.uniform3f(l,a,b,c);return;
      case "vec4":gl.uniform4f(l,a,b,c,d);return;
      default:gl.uniform1i(l,a);
    }
  }
  function mesh(mesh){
    // Record the layout once per mesh. Colour and shadow passes reuse
    // the VAO, including the element buffer, across the entire peloton.
    const obj={buffer:gl.createBuffer(),layout:gl.createVertexArray()};
    gl.bindVertexArray(obj.layout);
    gl.bindBuffer(gl.ARRAY_BUFFER,obj.buffer);
    for(let i=0;i<4;i++){
      gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,48,12*i);
    }
    obj.count=mesh.data.length/12;
    gl.bufferData(gl.ARRAY_BUFFER,mesh.data instanceof Float32Array?mesh.data:new Float32Array(mesh.data),gl.STATIC_DRAW);
    if(mesh.index){
      obj.index=gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,obj.index);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.index instanceof Uint16Array?mesh.index:new Uint16Array(mesh.index),gl.STATIC_DRAW);
      obj.indices=mesh.index.length;obj.offset=mesh.gridCount||obj.count;
    }
    return obj;
  }
  return {
    kind:"webgl",economy,hdr:!!post?.hdr,maxWidth:min(maxWidth,maxBuffer),maxHeight:min(maxHeight,maxBuffer),set,mesh,
    drop(o){gl.deleteVertexArray(o.layout);gl.deleteBuffer(o.buffer);if(o.index)gl.deleteBuffer(o.index);},
    draw(obj,sceneryOnly=false){
      if(!obj.count)return;
      gl.bindVertexArray(obj.layout);
      if(obj.index && !sceneryOnly){
        gl.drawElements(gl.TRIANGLES,obj.indices,gl.UNSIGNED_SHORT,0);
      }
      const start=obj.offset||0;
      if(obj.count>start)gl.drawArrays(gl.TRIANGLES,start,obj.count-start);
    },
    // Procedural corners. Reuse a bound effect layout so WebGL has
    // a divisor-zero attribute even though only gl_VertexID is needed.
    procedural(obj,count,instances){
      gl.bindVertexArray(obj.layout);
      if(instances)gl.drawArraysInstanced(gl.TRIANGLES,0,count,instances);
      else gl.drawArrays(gl.TRIANGLES,0,count);
    },
    blend(mode){
      if(!mode){gl.disable(gl.BLEND);return;}
      gl.enable(gl.BLEND);
      if(mode==="over")gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      else if(mode==="alpha")gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    },
    depthMask(on){gl.depthMask(on);},
    stencil(on){
      if(!on){gl.disable(gl.STENCIL_TEST);return;}
      gl.enable(gl.STENCIL_TEST);gl.stencilFunc(gl.EQUAL,0,255);gl.stencilOp(gl.KEEP,gl.KEEP,gl.INCR);
    },
    textures(atlasBytes){tex=textures(gl,economy,atlasBytes);},
    ridge(bytes){
      gl.activeTexture(gl.TEXTURE3);
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,256,1,gl.RG,gl.UNSIGNED_BYTE,bytes);
    },
    shadowMap(size){return glShadowMap(gl,program,size);},
    // A single neutral texel replaces the road atlas for studio lighting.
    studioTextures(){
      gl.uniform1i(gl.getUniformLocation(program,"occlusion"),2);
      const flat=gl.createTexture(),depth=gl.createTexture();tex.push(flat,depth);
      for(const slot of [0,1,3]){
        gl.activeTexture(gl.TEXTURE0+slot);gl.bindTexture(gl.TEXTURE_2D,flat);
      }
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([78,128,128,128]));
      gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,depth);
      gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT16,1,1);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
      gl.enable(gl.DEPTH_TEST);
    },
    studioBegin(w,h){gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);},
    studioEnd(){},
    lost(){return gl.isContextLost()?"Graphics interrupted.":null;},
    // Do not queue multiple full scenes when a phone is still drawing the
    // last one. Sensor collection, trainer commands and DOM controls keep running.
    busy(){
      if(fence){
        if(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED)return true;
        gl.deleteSync(fence);fence=null;
      }
      return false;
    },
    begin(w,h){
      gl.viewport(0,0,w,h);
      post.begin(w,h);
      gl.clear(gl.DEPTH_BUFFER_BIT|gl.STENCIL_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
    },
    finish(options){
      post.finish(options,program);
      fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
      gl.flush();
    },
    destroy(){
      post?.destroy();
      if(fence)gl.deleteSync(fence);
      for(const t of tex)gl.deleteTexture(t);
      gl.deleteProgram(program);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  };
}

// WebGPU. Everything that can fail (adapter, device, shader compilation and
// pipelines) is tried before the canvas gives out its context, so a failure
// there still leaves this canvas free for WebGL. Later failures are marked
// `fresh`: the scene is rebuilt on WebGL in a replacement canvas.
const GPUFail=(message,fresh)=>Object.assign(Error(message),{fallback:true,fresh});
const align=(n,a)=>Math.ceil(n/a)*a;
async function gpuDevice(canvas,studio,forced={}){
  const gpu=globalThis.navigator?.gpu;
  if(!gpu)throw GPUFail("WebGPU is not available.");
  const adapter=await gpu.requestAdapter({powerPreference:"high-performance"});
  if(!adapter)throw GPUFail("No WebGPU adapter.");
  const info=adapter.info||{};
  const economy=forced.economy??!!(adapter.isFallbackAdapter||info.isFallbackAdapter||
    softwareRenderer.test([info.vendor,info.architecture,info.device,info.description].join(" ")));
  const device=await adapter.requestDevice();
  // The ride asks lost() before every frame. The garage draws only when
  // something changes, so it is told (watch) the moment the device is gone.
  let failure=null,started=false,notify=null;
  const fail=message=>{if(failure)return;failure=message;notify?.();};
  device.lost.then(i=>fail("WebGPU device lost ("+i?.reason+")"+(i?.message?": "+i.message:"")));
  device.onuncapturederror=e=>fail("WebGPU: "+(e.error?.message||"error"));
  try{
    const wgsl=await import("./alpine-wgsl.js");
    const {makeGpuPost}=await import("./alpine-post.js");
    device.pushErrorScope("validation");device.pushErrorScope("out-of-memory");
    const hdr=!studio&&!economy;
    const format=gpu.getPreferredCanvasFormat();
    const sceneFormat=hdr?"rgba16float":"rgba8unorm",samples=4;
    const list=uniformList(vertex,fragment,depthVertex,depthFragment);
    const blocks=uniformBlocks(list,[{name:"hdr",type:"int",len:0}]);
    // Scene values (group 1); per draw (group 2): the actor kind, the scenery's opacity, which record
    // a single draw reads and whether the draw is instanced (1 colour, 2 projected shadow).
    const drawBlock={name:"Draw",size:16,fields:[["actor","int"],["opacity","float"],["record","int"],["instanced","int"]]
      .map(([name,type],i)=>({name,type,len:0,offset:4*i}))};
    const view=size=>{const buffer=new ArrayBuffer(size);return {f:new Float32Array(buffer),i:new Int32Array(buffer),u:new Uint8Array(buffer)};};
    const cpu=[blocks.scene,drawBlock].map(b=>({b,...view(b.size)}));
    // Everything else a rider or vehicle owns is one Actor record (alpine-rider.js's layout) in a storage
    // buffer: instanced riders first, then a record for each other draw that changed actor values.
    const pending=view(ACTOR_STRIDE*4);
    const fields=new Map(),glsl=new Map(list.map(u=>[u.name,u]));
    const field=(k,name,o,u)=>fields.set(name,{k,o,type:u.type,int:u.type==="int"||u.type==="bool",
      max:u.len?(u.type==="float"?u.len:u.len*(u.type==="mat4"?16:4)):0});
    cpu.forEach(({b},k)=>{for(const f of b.fields)field(k,f.name,f.offset>>2,f);});
    for(const f of ACTOR_LAYOUT)if(glsl.has(f.name)&&f.name!=="opacity")field(2,f.name,f.offset,glsl.get(f.name));
    const dirty=[true,true,true];
    function set(name,a,b,c,d){
      const f=fields.get(name);
      if(!f)return;
      const store=f.k===2?pending:cpu[f.k],view=f.int?store.i:store.f,o=f.o;
      if(f.k<2){
        // Scene and Draw values: a block is snapshotted for the next draw only
        // when a value in it really changed (most are set to what they were).
        let changed=false,was;
        if(typeof a==="number"){
          was=view[o];view[o]=a;changed=view[o]!==was;
          if(b!==undefined){
            was=view[o+1];view[o+1]=b;if(view[o+1]!==was)changed=true;
            if(c!==undefined){
              was=view[o+2];view[o+2]=c;if(view[o+2]!==was)changed=true;
              if(d!==undefined){was=view[o+3];view[o+3]=d;if(view[o+3]!==was)changed=true;}
            }
          }
        }else if(f.type==="mat3"){
          for(let i=0;i<9;i++){
            const at=o+4*(i/3|0)+i%3;
            was=view[at];view[at]=a[i];if(view[at]!==was)changed=true;
          }
        }else{
          const n=f.max&&a.length>f.max?f.max:a.length;
          for(let i=0;i<n;i++){was=view[o+i];view[o+i]=a[i];if(view[o+i]!==was)changed=true;}
        }
        if(changed)dirty[f.k]=true;
        return;
      }
      dirty[2]=true;
      if(typeof a==="number"){
        view[o]=a;
        if(b!==undefined){view[o+1]=b;if(c!==undefined){view[o+2]=c;if(d!==undefined)view[o+3]=d;}}
      }else if(f.type==="mat3"){
        for(let i=0;i<3;i++){view[o+4*i]=a[3*i];view[o+4*i+1]=a[3*i+1];view[o+4*i+2]=a[3*i+2];}
      }else if(f.max&&a.length>f.max)for(let i=0;i<f.max;i++)view[o+i]=a[i];
      else view.set(a,o);
    }
    set("hdr",Number(hdr));
    const U=GPUBufferUsage,S=GPUShaderStage,T=GPUTextureUsage;
    const both=S.VERTEX|S.FRAGMENT;
    const uniformLayout=device.createBindGroupLayout({entries:[{binding:0,visibility:both,buffer:{type:"uniform",hasDynamicOffset:true}}]});
    // Per-draw uniforms: a frame's snapshots are packed into chunks, written once before submit.
    function ring(size){
      const stride=align(size,256),per=64,chunks=[];let at=0;
      // `group` and `offset` name the latest snapshot; `group` is null until a frame takes one.
      const r={group:null,offset:0,
        take(src){
          let chunk=chunks[at];
          if(chunk&&chunk.used>=per)chunk=chunks[++at];
          if(!chunk){
            const buffer=device.createBuffer({size:stride*per,usage:U.UNIFORM|U.COPY_DST});
            chunk={buffer,used:0,data:new Uint8Array(stride*per),
              group:device.createBindGroup({layout:uniformLayout,entries:[{binding:0,resource:{buffer,size}}]})};
            chunks[at]=chunk;
          }
          r.offset=chunk.used++*stride;
          chunk.data.set(src,r.offset);
          r.group=chunk.group;
        },
        flush(){
          for(const c of chunks)if(c.used){device.queue.writeBuffer(c.buffer,0,c.data,0,c.used*stride);c.used=0;}
          at=0;r.group=null;
        },
        destroy(){for(const c of chunks)c.buffer.destroy();}
      };
      return r;
    }
    const rings=cpu.map(c=>ring(c.b.size));
    const textureEntry=(binding,sampleType="float")=>({binding,visibility:both,texture:{sampleType}});
    const samplerEntry=(binding,type="filtering")=>({binding,visibility:both,sampler:{type}});
    // grain, forest, ridge and the sun's depth map, as the generated WGSL binds them.
    const mainTextures=device.createBindGroupLayout({entries:wgsl.textures.flatMap((name,i)=>name==="occlusion"?
      [textureEntry(2*i,"depth"),samplerEntry(2*i+1,"comparison")]:[textureEntry(2*i),samplerEntry(2*i+1)])});
    const depthTextures=device.createBindGroupLayout({entries:[textureEntry(0),samplerEntry(1)]});
    const actorLayout=device.createBindGroupLayout({entries:[{binding:0,visibility:both,buffer:{type:"read-only-storage"}}]});
    const mainLayout=device.createPipelineLayout({bindGroupLayouts:[mainTextures,uniformLayout,uniformLayout,actorLayout]});
    const depthLayout=device.createPipelineLayout({bindGroupLayouts:[depthTextures,uniformLayout]});
    // Room for the road's riders and a record for each vehicle, spray and breath draw. It only grows
    // between frames, never while a frame's draws still use it.
    const store=actorStore(device);
    let actorGroup=null,records=0,wanted=studio?32:128;
    function grow(){
      if(store.ensure(wanted)||!actorGroup)actorGroup=device.createBindGroup({layout:actorLayout,entries:[{binding:0,resource:{buffer:store.buffer}}]});
      records=0;dirty[2]=true;
    }
    grow();
    // A draw that changed actor values reads them from a record of its own.
    function record(){
      if(!dirty[2])return;
      dirty[2]=false;
      const at=Math.min(records,store.capacity-1);
      if(records<store.capacity)records++;else wanted=store.capacity*2;
      store.data.set(pending.f,at*ACTOR_STRIDE);
      cpu[1].i[2]=at;dirty[1]=true;
    }
    async function module(code,label){
      const m=device.createShaderModule({code,label});
      const errors=(await m.getCompilationInfo()).messages.filter(x=>x.type==="error");
      if(errors.length)throw GPUFail(`${label}: ${errors[0].lineNum}:${errors[0].linePos} ${errors[0].message}`);
      return m;
    }
    const [vs,fs,dvs,dfs]=await Promise.all([module(wgsl.scene.vertex,"scene vertex"),
      module(economy?wgsl.scene.software:wgsl.scene.fragment,"scene fragment"),
      module(wgsl.scene.depthVertex,"depth vertex"),module(wgsl.scene.depthFragment,"depth fragment")]);
    const buffers=[{arrayStride:48,attributes:[0,1,2,3].map(i=>({shaderLocation:i,offset:12*i,format:"float32x3"}))}];
    const alpha={srcFactor:"src-alpha",dstFactor:"one-minus-src-alpha"};
    const blends={alpha:{color:alpha,alpha},over:{color:alpha,alpha:{srcFactor:"one",dstFactor:"one-minus-src-alpha"}}};
    const stencilOn={compare:"equal",failOp:"keep",depthFailOp:"keep",passOp:"increment-clamp"};
    const stencilOff={compare:"always",failOp:"keep",depthFailOp:"keep",passOp:"keep"};
    const compare=studio?"less":"less-equal";
    const describe=(blend,write,stencil)=>({layout:mainLayout,
      vertex:{module:vs,entryPoint:"main",buffers},
      fragment:{module:fs,entryPoint:"main",targets:[{format:sceneFormat,...(blend&&{blend:blends[blend]})}]},
      primitive:{topology:"triangle-list"},multisample:{count:samples},
      depthStencil:{format:"depth24plus-stencil8",depthWriteEnabled:write,depthCompare:compare,
        stencilFront:stencil?stencilOn:stencilOff,stencilBack:stencil?stencilOn:stencilOff,stencilReadMask:255,stencilWriteMask:255}});
    const pipelines=new Map();
    const pipeline=(blend,write,stencil)=>{
      const key=(blend||"")+(write?1:0)+(stencil?1:0);
      let p=pipelines.get(key);
      if(!p)pipelines.set(key,p=device.createRenderPipeline(describe(blend,write,stencil)));
      return p;
    };
    // Compile the states every frame uses before the first frame, so a
    // driver that cannot build them falls back before the ride starts.
    const warm=studio?[[false,true,false],["over",false,false]]:
      [[false,true,false],["alpha",false,false],["alpha",false,true],["alpha",true,false]];
    await Promise.all(warm.map(async ([b,w,s])=>{
      pipelines.set((b||"")+(w?1:0)+(s?1:0),await device.createRenderPipelineAsync(describe(b,w,s)));
    })).catch(e=>{throw GPUFail("WebGPU pipeline: "+e.message);});
    const depthPipeline=studio?null:await device.createRenderPipelineAsync({layout:depthLayout,
      vertex:{module:dvs,entryPoint:"main",buffers},fragment:{module:dfs,entryPoint:"main",targets:[]},
      primitive:{topology:"triangle-list"},depthStencil:{format:"depth24plus",depthWriteEnabled:true,depthCompare:"less-equal"}})
      .catch(e=>{throw GPUFail("WebGPU shadow pipeline: "+e.message);});
    const post=await makeGpuPost(device,{format,sceneFormat,hdr,samples,studio,post:wgsl.post,module})
      .catch(e=>{throw e.fallback?e:GPUFail("WebGPU post: "+e.message);});
    const linear=device.createSampler({magFilter:"linear",minFilter:"linear",mipmapFilter:"linear",addressModeU:"repeat",addressModeV:"repeat"});
    const tree=device.createSampler({magFilter:"linear",minFilter:"linear",mipmapFilter:"linear",addressModeU:"repeat",addressModeV:"clamp-to-edge"});
    const flatSampler=device.createSampler({magFilter:"linear",minFilter:"linear",addressModeU:"repeat",addressModeV:"repeat"});
    const comparison=device.createSampler({compare:"less-equal",magFilter:"linear",minFilter:"linear"});
    const fault=[device.popErrorScope(),device.popErrorScope()];
    for(const e of await Promise.all(fault))if(e)throw GPUFail("WebGPU: "+e.message);
    if(failure)throw GPUFail(failure);
    // From here the canvas belongs to WebGPU.
    const context=canvas.getContext("webgpu");
    if(!context)throw GPUFail("No WebGPU canvas context.");
    try{context.configure({device,format,alphaMode:studio?"premultiplied":"opaque"});}
    catch(e){throw GPUFail("WebGPU canvas: "+e.message,true);}
    const owned=[];
    const texture=(desc)=>{const t=device.createTexture(desc);owned.push(t);return t;};
    let grain,forest,ridge,shadow,groups={},encoder=null,pass=null,shadowing=false,inFlight=0;
    let state={blend:false,write:true,stencil:false},current=null,bound=[null,null],offsets=[0,0];
    const views={};
    function mainGroup(){
      const samplers=views.flat?{grain:flatSampler,forest:flatSampler,ridge:flatSampler,occlusion:comparison}:
        {grain:linear,forest:tree,ridge:flatSampler,occlusion:comparison};
      groups.main=device.createBindGroup({layout:mainTextures,entries:wgsl.textures.flatMap((n,i)=>[
        {binding:2*i,resource:views[n]},{binding:2*i+1,resource:samplers[n]}])});
    }
    function commands(){return encoder??=device.createCommandEncoder();}
    const dynamic=new Uint32Array(1);
    function uniforms(p){
      for(let k=0;k<(shadowing?1:2);k++){
        const r=rings[k];
        if(dirty[k]||!r.group){r.take(cpu[k].u);dirty[k]=false;}
        if(bound[k]!==r.group||offsets[k]!==r.offset){
          dynamic[0]=r.offset;
          p.setBindGroup(k+1,r.group,dynamic,0,1);
          bound[k]=r.group;offsets[k]=r.offset;
        }
      }
    }
    function startPass(p,textures){
      pass=p;current=null;bound[0]=bound[1]=null;
      p.setBindGroup(0,textures);
      if(!shadowing)p.setBindGroup(3,actorGroup);
    }
    const done=()=>{inFlight--;};
    function submit(){
      for(const r of rings)r.flush();
      store.upload(records);
      device.queue.submit([encoder.finish()]);encoder=null;
      inFlight++;
      device.queue.onSubmittedWorkDone().then(done,done);
    }
    const mips=(size)=>Math.floor(Math.log2(size))+1;
    return {
      kind:"webgpu",economy,hdr,maxWidth:device.limits.maxTextureDimension2D,maxHeight:device.limits.maxTextureDimension2D,set,
      mesh(mesh){
        const data=mesh.data instanceof Float32Array?mesh.data:new Float32Array(mesh.data);
        const obj={count:data.length/12};
        if(!obj.count)return obj;
        obj.buffer=device.createBuffer({size:align(data.byteLength,4),usage:U.VERTEX|U.COPY_DST});
        device.queue.writeBuffer(obj.buffer,0,data);
        if(mesh.index){
          let index=mesh.index instanceof Uint16Array?mesh.index:new Uint16Array(mesh.index);
          if(index.length%2){const padded=new Uint16Array(index.length+1);padded.set(index);index=padded;}
          obj.index=device.createBuffer({size:Math.max(4,index.byteLength),usage:U.INDEX|U.COPY_DST});
          device.queue.writeBuffer(obj.index,0,index);
          obj.indices=mesh.index.length;obj.offset=mesh.gridCount||obj.count;
        }
        return obj;
      },
      drop(o){o.buffer?.destroy();o.index?.destroy();},
      draw(obj,sceneryOnly=false){
        if(!obj.count||!pass)return;
        const p=shadowing?depthPipeline:pipeline(state.blend,state.write,state.stencil);
        if(p!==current){pass.setPipeline(p);current=p;}
        if(!shadowing)record();
        uniforms(pass);
        pass.setVertexBuffer(0,obj.buffer);
        if(obj.index&&!sceneryOnly){pass.setIndexBuffer(obj.index,"uint16");pass.drawIndexed(obj.indices);}
        const start=obj.offset||0;
        if(obj.count>start)pass.draw(obj.count-start,1,start);
      },
      procedural(obj,count,instances){
        if(!pass)return;
        const p=pipeline(state.blend,state.write,state.stencil);
        if(p!==current){pass.setPipeline(p);current=p;}
        record();
        uniforms(pass);
        pass.setVertexBuffer(0,obj.buffer);
        pass.draw(count,instances||1);
      },
      // The peloton: records [0, count) for this frame, packed by the renderer before any rider draw.
      actorRecords(count,extra){
        records=count;dirty[2]=true;
        if(count+extra>store.capacity)wanted=align(count+extra,32);
        return store.data;
      },
      // One instanced draw of a rider mesh: kind 1 bike, 2 body; mode 1 colour, 2 projected shadow.
      instances(obj,kind,first,count,mode){
        if(!obj.count||!pass||!count)return;
        const p=pipeline(state.blend,state.write,state.stencil);
        if(p!==current){pass.setPipeline(p);current=p;}
        const di=cpu[1].i;
        di[0]=kind;di[3]=mode;dirty[1]=true;
        uniforms(pass);
        di[3]=0;dirty[1]=true;
        pass.setVertexBuffer(0,obj.buffer);pass.setIndexBuffer(obj.index,"uint16");
        pass.drawIndexed(obj.indices,count,0,0,first);
      },
      blend(mode){state.blend=mode||false;},
      depthMask(on){state.write=on;},
      stencil(on){state.stencil=on;},
      textures(atlasBytes){
        const {size,pixels,atlas,context:c}=textureData(economy,atlasBytes);
        const usage=T.TEXTURE_BINDING|T.COPY_DST|T.RENDER_ATTACHMENT;
        grain=texture({size:[size,size],format:"rgba8unorm",mipLevelCount:mips(size),usage});
        device.queue.writeTexture({texture:grain},pixels,{bytesPerRow:size*4},[size,size]);
        post.mipmaps(grain);
        forest=texture({size:[1024,1024],format:"rgba8unorm",mipLevelCount:mips(1024),usage});
        device.queue.writeTexture({texture:forest},c.getImageData(0,0,1024,1024).data,{bytesPerRow:4096},[1024,1024]);
        post.mipmaps(forest);
        ridge=texture({size:[256,1],format:"rg8unorm",usage:T.TEXTURE_BINDING|T.COPY_DST});
        Object.assign(views,{grain:grain.createView(),forest:forest.createView(),ridge:ridge.createView()});
        groups.depth=device.createBindGroup({layout:depthTextures,entries:[{binding:0,resource:views.forest},{binding:1,resource:tree}]});
        atlas.width=atlas.height=1;
      },
      ridge(bytes){device.queue.writeTexture({texture:ridge},bytes,{bytesPerRow:512},[256,1]);},
      shadowMap(size){
        shadow=texture({size:[size,size],format:"depth24plus",usage:T.RENDER_ATTACHMENT|T.TEXTURE_BINDING});
        views.occlusion=shadow.createView();
        mainGroup();
        return {available:true,pass(center,matrix,draw){
          set("anchor",center);set("sunView",matrix);
          const p=commands().beginRenderPass({colorAttachments:[],
            depthStencilAttachment:{view:views.occlusion,depthClearValue:1,depthLoadOp:"clear",depthStoreOp:"store"}});
          shadowing=true;startPass(p,groups.depth);
          draw();
          shadowing=false;p.end();pass=null;
        },destroy(){}};
      },
      studioTextures(){
        const flat=texture({size:[1,1],format:"rgba8unorm",usage:T.TEXTURE_BINDING|T.COPY_DST});
        device.queue.writeTexture({texture:flat},new Uint8Array([78,128,128,128]),{bytesPerRow:4},[1,1]);
        const depth=texture({size:[1,1],format:"depth24plus",usage:T.TEXTURE_BINDING|T.RENDER_ATTACHMENT});
        // The garage has no shadow map: an uncleared 1 × 1 depth reads as lit.
        const e=device.createCommandEncoder();
        e.beginRenderPass({colorAttachments:[],depthStencilAttachment:{view:depth.createView(),depthClearValue:1,depthLoadOp:"clear",depthStoreOp:"store"}}).end();
        device.queue.submit([e.finish()]);
        views.flat=flat.createView();
        Object.assign(views,{grain:views.flat,forest:views.flat,ridge:views.flat,occlusion:depth.createView()});
        mainGroup();
      },
      studioBegin(w,h){
        grow();
        const targets=post.begin(w,h);
        const p=commands().beginRenderPass(targets);
        startPass(p,groups.main);
      },
      studioEnd(){
        pass.end();pass=null;
        post.finish(commands(),context.getCurrentTexture(),{});
        submit();
        // Tests only, as in finish().
        if(forced.loseDevice&&--forced.loseDevice===0)device.destroy();
      },
      lost(){return failure;},
      watch(fn){notify=fn;},
      busy(){return inFlight>0;},
      begin(w,h){
        grow();
        const p=commands().beginRenderPass(post.begin(w,h));
        startPass(p,groups.main);
        p.setStencilReference(0);
      },
      finish(options){
        pass.end();pass=null;
        post.finish(commands(),context.getCurrentTexture(),options);
        submit();
        started=true;
        // Tests only: lose the device after this many frames.
        if(forced.loseDevice&&--forced.loseDevice===0)device.destroy();
      },
      get started(){return started;},
      destroy(){
        for(const r of rings)r.destroy();
        store.destroy();post.destroy();for(const t of owned)t.destroy();
        try{context.unconfigure();}catch{/* already gone */}
        device.destroy();
      }
    };
  }catch(e){
    device.destroy();
    throw e.fallback?e:GPUFail(e.message);
  }
}

function renderer(canvas,atlasBytes,studio=false,progressive=false,D=glDevice(canvas,studio)){
  if(!studio)indexRoads();
  const {economy,set}=D;
  const camera=["eye","forward","right","up","lens","time"];
  const guide=new Float32Array(32);
  if(!studio)D.textures(atlasBytes);
  const sun=studio?null:sunlight(D,economy);
  const put=D.mesh,draw=D.draw,drop=D.drop;
  // Two shared, indexed meshes per detail level. The palette is evaluated
  // once per rider, then reused unmodified by the shadow and colour passes.
  let cogProfile,lastRing,lastGear;
  const models=(studio?[false]:[false,true]).map(low=>{
    const frame=bikeGeometry(low,!studio),body=riderGeometry(low,!studio);
    return {bike:put(frame),rider:put(body)};
  });
  const palette=[];
  let actorIndex=0;
  function vehicle(row,shadow){
    const p=at(row);
    const {basis,normal}=bikeFrame(p,{angle:0,rpm:0,stand:0,lean:0},0);
    set("origin",pointAt(p,.09,2.22));
    set("roadNormal",normal);
    set("basis",basis);
    set("actor",3);
    set("opacity",row.fade);
    if(!shadow)D.blend("alpha");
    draw(car);
    if(!shadow)D.blend(false);
    set("opacity",1);
  }
  function actor(person,time,detail,reduced){
    const {r,kit,tuck,depth,fine}=person;
    const {bike,rider}=models[Number(detail===0||depth>0&&!fine)];
    const {angle,stand,spin}=r.pose;
    if(!person.frame)placeBike(person,reduced,studio);
    const {basis,normal,steer}=person.frame;
    const wheel=spin;
    set("origin",person.foot);set("roadNormal",normal);
    set("basis",basis);
    // As a destructuring with defaults reads it, without the iterator.
    const o=r.outfit||noOutfit;
    const skin=o[1]===undefined?kit%complexions.length:o[1],pattern=o[2]===undefined?kit:o[2];
    const frame=o[3]===undefined?0:o[3],tint=o[4]===undefined?kit:o[4],rim=o[5]===undefined?0:o[5];
    const helmet=o[6]===undefined?kit%3:o[6],shoe=o[7]===undefined?0:o[7];
    const style=r.style||noStyle,parts=r.parts??style.parts,ring=parts?.ring??48;
    const width=parts?.width??(frame===4?38:frame===6?32:28);
    const gear=clamp(r.pose.sprocket??(r.pose.gear??6)-1,0,11);
    set("bikeSet",(parts?.crank??172)/172,ring/48,(width-28)*.001,(parts?.size??54)-54);
    const brake=reduced||frame===3||tuck>0?0:r.pose.brace||0;
    set("brakes",brake,Number(tuck<0));
    set("fit",r.pose.load??0,[0,.12,-.065][style.face]||0,
      style.beard===1||style.beard===2?style.beard:0);
    set("groom",style.hair||0,style.ageLook||0);
    set("drive",cos(angle),sin(angle),angle*ring/TAU);
    set("equipment",frame,rim);
    // The silhouette pass uses low meshes without decals, race numbers
    // or a rear gear stack. Skip all the parsing and material uploads.
    if(detail!==0){
      const trim=pigment(style.secondary,null),jersey=pigment(style.primary,kits[kit]||kits[0]);
      const edge=trim||carbon;
      set("trim",edge[0],edge[1],edge[2],Number(!!trim));
      set("bib",Number.isInteger(style.number)?clamp(style.number,0,999):0);
      set("finish",style.finish||0,parts?.material??0);
      // Transfers, tyre sidewalls and bar tape: three-way presets like finish.
      set("accessory",style.decals||0,style.tyres||0,style.tape||0);
      set("hairColor",hairTones[style.hairTint]||hairTones[0]);
      set("shades",visors[style.glasses]||visors[0]);
      set("jersey",jersey);set("kitIndex",pattern);
      set("complexion",complexions[skin]||complexions[0]);
      set("helmet",pigment(style.helmetPaint,helmet===1?carbon:helmet===2?jersey:WHITE));
      set("shoe",shoe===1?carbon:shoe===2?jersey:WHITE);
      set("paint",pigment(style.framePaint,kits[tint]||jersey));
      if(!depth||fine){
        const profile=parts&&cogProfiles.find(t=>t[0]===parts.large&&t[11]===parts.small)||cogProfiles[0];
        if(profile!==cogProfile||gear!==lastGear||ring!==lastRing){
          if(profile!==cogProfile)set("cogs",profile);
          set("chain",chainPath(gear+1,parts,guide));
          cogProfile=profile;lastGear=gear;lastRing=ring;
        }
        const cassette=r.pose.cassette||0;
        set("freehub",cos(cassette),sin(cassette));
      }
    }
    set("spin",cos(wheel),sin(wheel));
    set("steer",cos(steer),sin(steer));
    const look=reduced?0:(r.pose.gaze||0)+.021*(1-smooth(r.speed/10))*sin(time*1.39+kit);
    if(!person.palette){
      const slot=studio?0:actorIndex++;
      const rig=palette[slot]??={bones:new Float32Array(15*16),cockpit:new Float32Array(4)};
      cyclingRig(r.pose,style,frame,{time,kit,tuck:tuck*(1-stand),look,steer,reduced,speed:r.speed,parts,rider:r},rig.bones,rig.cockpit);
      person.palette=rig;
    }
    set("cockpit",person.palette.cockpit);
    set("bones",person.palette.bones);
    set("shifting",r.pose.shift||0);
    set("chassis",suspension(r,frame,reduced));
    const inhale=reduced?0:sin(r.pose.breath||0)*(.19+.81*(r.pose.ventilation||0));
    set("flutter",reduced?0:Math.min(1,r.speed/12),reduced?0:r.pose.greeting||0,inhale);
    set("actor",1);
    draw(bike);
    if(studio&&r.bikeOnly)return;
    set("actor",2);
    draw(rider);
  }
  // WebGPU: every rider is one Actor record, drawn by mesh in instanced batches (pelotonBatches).
  // WebGL keeps actor(): its uniforms, one draw pair per rider.
  const rigs=[];
  function peloton(people,time,reduced,shadeRange){
    for(const a of people)if(!a.frame)placeBike(a,reduced,studio);
    const batches=pelotonBatches(people,{studio,lods:models.length});
    const data=D.actorRecords(batches.count,2*people.length+4);
    batches.order.forEach((k,i)=>{
      const palette=rigs[i]??={bones:new Float32Array(15*16),cockpit:new Float32Array(4)};
      packActor(data,i,actorValues(people[k],{time,reduced,shadeRange,suspension,palette}));
    });
    return batches;
  }
  function drawPeloton(batches,shadow){
    for(const b of shadow?batches.shadow:batches.color){
      if(!shadow)D.blend(b.blend?"alpha":false);
      D.instances(models[b.lod][b.mesh],b.kind,b.firstInstance,b.instanceCount,shadow?2:1);
    }
    if(!shadow)D.blend(false);
  }
  function disposeModels(){
    for(const model of models){drop(model.rider);drop(model.bike);}
    D.destroy();
  }
  // The garage shares the full rider, bike, pose and material shaders but
  // allocates no terrain, worker, weather or animation loop.
  if(studio){
    D.studioTextures();
    set("opacity",1);
    set("sky",.16,.39,.58);set("horizon",.6,.68,.75);
    set("fill",.68,.75,.84);set("beam",.73,.68,.62);
    set("glow",1,.88,.71);
    const p={x:0,y:0,z:0,fx:0,fz:-1,grade:0,bend:0};
    const pose={angle:PI*.25,rpm:0,stand:0,spin:0,tuck:0};
    const floorMesh=new Mesh();
    floorMesh.shadow([0,.04,-.076],[.5,0,0],[0,0,1.08],.51);
    for(const z of [.428,-.582])floorMesh.shadow([0,.04,z],[.132,0,0],[0,0,.24],.85);
    const shadow=put(floorMesh);
    return {backend:D.kind,watch:D.watch,destroy(){drop(shadow);disposeModels();},update(kit,style,degrees=35,focus="all"){
      // Cap both dimensions at the same scale. Independent caps distort
      // tyre and body proportions on a wide Retina display.
      const dpi=min(2,globalThis.devicePixelRatio||1,1600/canvas.clientWidth,960/canvas.clientHeight);
      const w=Math.round(canvas.clientWidth*dpi),h=Math.round(canvas.clientHeight*dpi);
      if(!w||!h||D.lost())return;
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      D.studioBegin(w,h);
      // Orbit the selected part in world space. Keeping the orbit centre
      // independent of yaw lets the user inspect both sides at a fixed scale.
      const bikeOnly=focus==="bike",face=focus==="rider",overhead=focus==="fit";
      const target=face?[0,1.31,-.25]:bikeOnly?[0,.57,-.07]:[0,.87,-.03];
      const a=degrees*PI/180,radius=face?1.72:overhead?1.48:3.3;
      const eye=add(target,[sin(a)*radius,overhead?3.15:face?.12:.47,cos(a)*radius]);
      const forward=unit(sub(target,eye)),right=unit(cross(forward,UP));
      for(const [k,v] of [eye,forward,right,cross(right,forward)].entries())set(camera[k],v);
      const fy=bikeOnly?min(5.1,3.1*w/h):overhead?min(3.14,3.05*w/h):min(2.91,2.93*w/h);
      set(camera[4],fy*h/w,fy);
      set("light",unit([sin(a+.64),1.2,cos(a+.64)]));
      set("actor",0);
      D.blend("over");
      D.depthMask(false);draw(shadow);D.depthMask(true);D.blend(false);
      const person={p,r:{edge:0,speed:0,s:0,outfit:kit,pose,style,bikeOnly},kit:kit[0],tuck:0,lane:0,depth:0};
      if(D.instances)drawPeloton(peloton([person],0,true),false);
      else actor(person,0,1,true);
      D.studioEnd();
    }};
  }
  const car=put(passingVehicle()),spray=put(droplets());
  const sky=new Mesh();sky.quad([-1,-1,0],[-1,1,0],[1,1,0],[1,-1,0],WHITE,UP,1);
  const backdrop=put(sky),tiles=new Map();
  const quality=frameQuality(economy);
  // Give a visible rider priority over an almost-equidistant newcomer.
  // Separate enter/leave thresholds avoid flipping meshes mid-stroke.
  const retained=new Map();
  const contacts=new Float32Array(contactLimit*12);
  let stream;
  function upload(tile,x,z){
    tiles.set(id(x,z),{x,z,cx:(x+.5)*tileSize,cz:(z+.5)*tileSize,
      mesh:put(tile.m),shadow:put(tile.shadow),grass:put(tile.grass)});
  }
  const drawScenery=t=>draw(t.mesh,true);
  const finishing={lens:[0,0],glow:null};
  const clouds=[0,0];
  let hills,origin,markers=[],previous=0,rig,photo,windX=0,windZ=0;
  let frameStart=0,drawn=0,fps=0;
  function render(st,riders,lightMode,now,position,budget,reduced,w=canvas.clientWidth,h=canvas.clientHeight,dpi=globalThis.devicePixelRatio||1){
    const failure=D.lost();
    if(failure)throw D.kind==="webgpu"?GPUFail(failure,true):Error("Graphics interrupted.");
    // Do not queue multiple full scenes when a phone is still drawing the
    // last one. Sensor collection, trainer commands and DOM controls keep running.
    if(D.busy())return markers;
    if(!w || !h)return [];
    const elapsed=previous?now-previous:0;
    // Start on the same conservative budget at every size. On a wide display
    // earn resolution up to QHD in small steps after sustained on-time frames.
    const setting=st.quality||"auto",pixels=w*h;
    const level=setting==="performance"?0:setting==="balanced"?1:setting==="ultra"||setting==="cinematic"?3:2;
    const requested=[1080,1440,2160,2880,3384,4320].includes(st.pixels)?st.pixels:0;
    const target=requested?requested*requested*16/9:setting==="cinematic"?8294400:[720000,1120000,1680000,3686400][level]*(budget<10&&setting==="auto"?.78:1);
    const base=min(dpi*(level===3&&!requested?1.33:1),2,sqrt((economy?level===0?100000:141000:target)/pixels));
    const cap=!requested&&!economy && w>=880 && h>520 && w>h && setting==="auto" ? min(dpi,1.7,sqrt(3686400/pixels)) : base;
    set("opacity",1);
    set("detailLevel",economy?0:level);
    set("season",seasons[st.season]||0);
    set("front",st.conditions?.front||0);
    const storm=st.conditions;
    set("stormBank",storm?.west??-.8,storm?.south??.6,storm?.range??1500,storm?.incoming||0);
    const shelter=portal(st.edge,st.s);
    set("shelter",shelter);
    set("tube",st.edge===VOLCANO?shelter:0);
    set("vent",volcano.x,675,volcano.z);
    let heat=0;
    if(st.edge===VOLCANO){
      heat=.18*shelter+.82*chamber(st.s);
      for(const [a,b] of volcano.flows)heat=max(heat,smooth((st.s-a+40)/70)*smooth((b+40-st.s)/70));
    }
    set("lavaLight",heat,st.dir);
    // No matching tunnel on GPX, Earth or continent terrain.
    set("bore",bore.x,bore.y,bore.z,roads[IMPORTED]?0:halfBore);
    set("boreAxis",bore.fx,bore.grade,bore.fz);
    const seaAir=st.edge===29?smooth(min(st.s,roads[29].length-st.s)/140):0;
    set("seaAir",seaAir);
    // Do not downshift on tab restores. Drop high-cost distance detail
    // first on a busy display and allow the pixel budget to recover gradually.
    const scale=quality.sample(!frameStart?0:elapsed,budget,cap/base,reduced);
    const range=renderRanges(setting,quality.stress,economy);
    const {detail}=range;
    set("ranges",range.grass,range.ground,range.shadows,range.reflections);
    // Respect the actual GPU limits even on wide, high-DPI and tiled displays.
    const ratio=min(base*scale,D.maxWidth/w,D.maxHeight/h);
    // Never an empty target: a canvas a pixel or two high (mid-transition, or
    // zoomed far out) would otherwise ask WebGPU for a texture of no size,
    // which it reports as a failure, and the ride would leave WebGPU for good.
    const cw=max(1,floor(w*ratio)),ch=max(1,floor(h*ratio));
    if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch;}
    previous=now;
    const p=at(st);
    set("snowRise",snowRise(roads[st.edge],p));
    let nearby=0;
    if(!reduced&&!st.chase?.comfort)for(const r of riders){
      if(!r.ghost&&r.edge===st.edge&&r.dir===st.dir&&abs(r.s-st.s)<16&&++nearby===8)break;
    }
    const frame=cameraPose(st,p,rig,elapsed/1000,w<h,reduced,nearby);
    rig=frame.rig;
    const {eye,forward,right,up,fy}=frame,fx=fy*h/w;
    const time=reduced?0:now/1000;
    // Local pedalling follows monotonic frame time. Scenery uses a shared
    // epoch, so a late joiner sees the same vehicles, boats and cable cars.
    const epoch=reduced?0:Date.now()/1000;
    set("transport",epoch%2640);
    if(st.edge!==IMPORTED&&left(st)<500){
      const angles=guideArrows(st);
      set("guideAngles",angles[0],angles[1],angles[2],angles[3]||0);
      // A spectated rider may supply only a position, without a plan.
      const pick=Number.isInteger(st.pick)?st.pick:st.name&&circuits[st.name]?branch(circuits[st.name],wrap(st.edge+st.dir)):-1;
      set("guidePanel",st.dir*(guideRoad(st.edge,st.dir)+1),pick);
    }else set("guidePanel",0,0);
    const lamp=pointAt(p,.92,riderLine(st));
    set("headlamp",lamp[0],lamp[2],p.fx,p.fz);
    set("eye",eye);set("forward",forward);set("right",right);set("up",up);
    const weather=st.conditions||noWeather,wind=windFlow(weather);
    // A windsock stretches out at about 15 knots. Bound the visual load
    // independently of drag so even extreme forecasts cannot distort plants.
    set("weather",weather.wet||0,weather.mist||0,weather.snow?weather.wet:0,min(1,wind.speed/7.72));
    set("roadFilm",weather.damp??weather.wet??0,weather.ice||0,weather.temp??18);
    set("downwind",wind.dx,wind.dz);
    // Advect gusts in metres. A direction change must not rotate the
    // whole field around the world origin, especially on distant passes.
    if(!reduced&&elapsed>0&&elapsed<900){
      if(storm?.west==null)driftClouds(clouds,wind,elapsed*.001);
      const drift=min(wind.speed,16)*elapsed*.001;
      windX=(windX+wind.dx*drift)%(64*TAU);
      windZ=(windZ+wind.dz*drift)%(64*TAU);
    }
    set("windTravel",windX,windZ);
    if(!reduced&&storm?.west!=null)frontDrift(clouds,epoch);
    set("cloudTravel",clouds);
    set(camera[4],fx,fy);set(camera[5],time);
    const moved=origin?hypot(eye[0]-origin[0],eye[2]-origin[2]):0;
    const tx=floor(p.x/tileSize),tz=floor(p.z/tileSize);
    for(const [key,t] of tiles)if(abs(t.x-tx)>2 || abs(t.z-tz)>2){
      drop(t.mesh);drop(t.shadow);drop(t.grass);tiles.delete(key);
    }
    // Nearest first: a tile in front hides most of the ones behind it, so
    // their pixels fail the depth test before the material is evaluated.
    const wanted=tilePatch(p,forward[0],forward[2],right[0],right[2],fx).sort(nearestFirst);
    if(progressive||elapsed){
      stream??=streaming(tiles,economy);
      stream.prime(st,now,origin?moved:Infinity,p,wanted,fx);
    }
    // During initial loading let the worker build the exact surface, then
    // upload at most one tile per callback, even on a worker failure.
    // Keep single-shot exports synchronous and complete.
    const warming=progressive&&!frameStart&&!st.capture;
    if(!origin || moved>620){
      const prepared=stream?.take("hills");
      const valid=prepared && hypot(p.x-prepared.x,p.z-prepared.z)<375;
      if(warming&&stream.active&&!valid)return null;
      origin=valid?[prepared.x,0,prepared.z]:eye;
      if(hills)drop(hills);
      const geometry=valid?prepared.m:distant(p.x,p.z,economy);
      D.ridge(geometry.ridge);
      hills=put(geometry);
    }
    let uploads=0;
    if(warming){
      const tile=stream.active?stream.warm(tx,tz):wanted.find(t=>!tiles.has(t.key));
      if(tile){upload(stream.active?tile:terrainTile(tile.x,tile.z,economy),tile.x,tile.z);uploads++;}
      if(wanted.some(t=>!tiles.has(t.key)))return null;
    }
    const visible=[];
    for(const {key,x,z} of wanted){
      if(!tiles.has(key)){
        const prepared=stream?.take(key);
        // A teleport, worker failure or missed prediction must never leave
        // a hole under a wheel. Preserve the full local fallback.
        upload(prepared||terrainTile(x,z,economy),x,z);
        uploads++;
      }
      visible.push(tiles.get(key));
    }
    if(!uploads&&elapsed>0&&elapsed<=budget*1.1){
      const ahead=stream?.warm(tx,tz);
      if(ahead)upload(ahead,ahead.x,ahead.z);
    }
    sun.update(p,lightMode,visible,drawScenery);
    D.begin(canvas.width,canvas.height);
    for(const t of visible){
      draw(t.mesh);
      // Verge plants may extend beyond the tile owning their road segment.
      const dx=max(0,abs(t.cx-eye[0])-tileSize*.5-10),dz=max(0,abs(t.cz-eye[2])-tileSize*.5-10);
      if(dx*dx+dz*dz<range.grass**2)draw(t.grass);
    }
    draw(hills);
    draw(backdrop);
    actorIndex=0;
    const people=[],labels=[];
    const tuck=position==="drops"?-.115:position==="tops"?.113:0;
    people.push({r:st,p,lane:riderLine(st),kit:st.outfit?.[0]??st.kit??0,tuck,depth:0});
    for(const other of riders){
      const q=at(other),lane=riderLine(other),world=pointAt(q,2.12,lane),v=sub(world,eye);
      const dot=b=>v[0]*b[0]+v[1]*b[1]+v[2]*b[2],depth=dot(forward),side=dot(right);
      // Riders in our line fade before reaching the lens. Let an oncoming
      // cyclist in the other lane ride past the side of a wide display.
      const oncoming=other.ambient&&other.dir!==st.dir;
      const near=frame.rig.rear-1.48;
      const cut=oncoming?mix(near,1.1,smooth((abs(side)-.8)/1.1)):near;
      if(depth<cut || depth>145 || abs(side*fx)>depth+2)continue;
      const opacity=(other.opacity??1)*smooth((depth-cut)/1.15);
      if(opacity<.01)continue;
      const show=!oncoming||depth>frame.rig.rear+max(5,.45*(st.speed+other.speed));
      const label=show&&opacity>.5&&other.label&&depth<62?{x:.5+.5*fx*side/depth,y:.5-.5*fy*dot(up)/depth,text:other.label,joined:other.joined}:null;
      const known=retained.get(other.id);
      if(!known&&depth>range.far)continue;
      const fine=!economy&&depth<(known?.fine?detail+1.8:detail-.6);
      people.push({r:other,p:q,lane,kit:other.kit,tuck:0,depth,label,opacity,fine,prior:known?.coverage,priority:depth-(known?2.8:0)});
    }
    people.sort((a,b)=>(a.priority??-10)-(b.priority??-10));
    people.length=min(people.length,range.capacity);
    retained.clear();
    let count=1;
    for(let i=1;i<people.length;i++){
      const a=people[i];
      const coverage=riderCoverage(range,a.depth,i,a.prior,elapsed,reduced);
      a.opacity*=coverage;
      if(a.opacity<.01)continue;
      people[count++]=a;
      if(a.r.id!=null)retained.set(a.r.id,{fine:a.fine,coverage});
      if(a.label&&a.opacity>.5)labels.push(a.label);
    }
    people.length=count;
    const batches=D.instances?peloton(people,time,reduced,range.shade):null;
    D.blend("alpha");
    D.depthMask(false);
    for(const t of visible)draw(t.shadow);
    const instances=packRoadContacts(contacts,people,range,weather,reduced);
    if(instances){
      set("actor",6);
      set("tyrePlane",contacts.subarray(0,instances*12));
      const damp=(weather.damp??weather.wet??0)>.01&&range.reflections<1;
      D.procedural(spray,damp?12:6,instances);
    }
    D.stencil(true);
    set("castShadow",1);
    const vehicleRow=reduced?null:traffic(st,epoch,riders);
    if(vehicleRow&&vehicleRow.fade>.5)vehicle(vehicleRow,true);
    if(batches)drawPeloton(batches,true);
    else for(const a of people){
      const shade=(a.opacity??1)*smooth((range.shade-a.depth)/5);
      if(shade<.01)continue;
      set("opacity",shade);
      actor(a,time,0,reduced);
    }
    set("opacity",1);
    D.stencil(false);D.depthMask(true);D.blend(false);
    set("castShadow",0);
    if(vehicleRow)vehicle(vehicleRow,false);
    if(batches)drawPeloton(batches,false);
    else for(const a of people){
      if(!(a.opacity<1)){actor(a,time,detail,reduced);continue;}
      D.blend("alpha");
      set("opacity",a.opacity);
      actor(a,time,detail,reduced);
      set("opacity",1);
      D.blend(false);
    }
    if(!reduced&&(weather.damp??weather.wet)>.05&&!weather.snow){
      D.blend("alpha");D.depthMask(false);
      set("actor",4);
      for(const {r,p,lane,depth,frame,opacity=1} of people){
        if(depth>(economy?7:17)||r.speed<2||portal(r.edge,r.s)>.5)continue;
        set("origin",pointAt(p,.12,lane));
        set("basis",frame.basis);
        set("spraySpeed",min(1,r.speed/17));
        set("opacity",opacity);
        draw(spray);
      }
      D.depthMask(true);D.blend(false);
    }
    if(!reduced&&weather.temp<6){
      const cold=smooth((6-weather.temp)/9);
      // Share the spray buffer and already solved head transform. Limit
      // condensation to nearby riders where a breath is still visible.
      D.blend("alpha");D.depthMask(false);
      set("actor",5);
      for(const {r,foot,frame,depth,palette,opacity=1} of people){
        if(depth>(economy?7:12)||!Number.isFinite(r.pose.breath))continue;
        set("origin",foot);
        set("basis",frame.basis);
        set("bones",palette.bones);
        set("breath",r.pose.breath,r.pose.ventilation??r.pose.load??0,min(r.speed,23));
        set("opacity",cold*opacity);
        D.procedural(spray,72,0);
      }
      D.depthMask(true);D.blend(false);
    }
    set("actor",0);
    const lit=lightMode==="cycle"?dayCycle():lighting[lightMode]||lighting.day;
    finishing.lens[0]=fx;finishing.lens[1]=fy;finishing.glow=lit.glow;
    D.finish(finishing);
    // Count submitted 3D frames, excluding callbacks skipped while the GPU
    // was busy. The display compositor may present fewer than this.
    if(!frameStart || elapsed>15000){frameStart=now;drawn=fps=0;}
    else {
      drawn++;
      if(now-frameStart>=1000){
        const rate=drawn*1000/(now-frameStart);
        fps=rate<10?Number(rate.toFixed(1)):Math.round(rate);
        drawn=0;frameStart=now;
      }
    }
    // Capture immediately after submission, before the canvas presents.
    // Only the scene is copied, never the name labels or live HUD.
    if(st.capture){
      try{
        const size=min(1,1440/max(canvas.width,canvas.height));
        const image=typeof OffscreenCanvas==="function"?new OffscreenCanvas(1,1):document.createElement("canvas");
        image.width=Math.round(canvas.width*size);image.height=Math.round(canvas.height*size);
        image.getContext("2d").drawImage(canvas,0,0,image.width,image.height);
        photo=image.transferToImageBitmap?.()??image;
      }catch{/* An unavailable canvas export must never interrupt a ride. */}
    }
    markers=labels;return labels;
  }
  function destroy(){
    photo?.close?.();stream?.close();sun.destroy();
    for(const t of tiles.values()){drop(t.mesh);drop(t.shadow);drop(t.grass);}
    tiles.clear();
    if(hills)drop(hills);
    drop(backdrop);drop(car);drop(spray);
    if(indexed){cells.clear();indexed=null;}
    disposeModels();
  }
  return {backend:D.kind,render,destroy,takePhoto(){const shot=photo;photo=null;return shot;},get fps(){return fps;}};
}

// Which renderer to try first: a ?renderer= query (for tests and support),
// else the rider's choice in Display settings, kept on this device.
export const rendererNames={auto:"Automatic",webgpu:"WebGPU",webgl:"WebGL"};
export function rendererSetting(){
  try{const v=localStorage.getItem("astra:renderer");return Object.hasOwn(rendererNames,v)?v:"auto";}catch{return "auto";}
}
export function rendererChoice(setting=rendererSetting()){
  let v;
  try{v=new URLSearchParams(globalThis.location?.search||"").get("renderer");}catch{/* no location */}
  return Object.hasOwn(rendererNames,v)?v:Object.hasOwn(rendererNames,setting)?setting:"auto";
}
// WebGPU first unless WebGL is chosen; WebGL whenever WebGPU cannot start.
// A failure after the canvas gave WebGPU its context is thrown with `fresh`.
async function startRenderer(canvas,atlasBytes,studio,progressive,choice,forced={}){
  if(choice!=="webgl"&&globalThis.navigator?.gpu){
    let D;
    try{D=await gpuDevice(canvas,studio,forced);}
    catch(e){if(e.fresh)throw e;D=null;console.warn("3D view: WebGPU unavailable, using WebGL.",e.message);}
    if(D){
      try{return renderer(canvas,atlasBytes,studio,progressive,D);}
      catch(e){D.destroy();throw GPUFail(e.message,true);}
    }
  }
  return renderer(canvas,atlasBytes,studio,progressive,glDevice(canvas,studio,forced));
}

export function garageView(canvas,kit,style={},angle=35,focus="all",options={}){
  let studio,observer,closed=false,frame;
  function draw(){
    if(!closed&&studio)try{studio.update(kit,style,angle,focus);}catch{lost();}
  }
  function destroy(){
    if(closed)return;
    closed=true;observer?.disconnect();
    if(frame)cancelAnimationFrame(frame);
    canvas.removeEventListener("webglcontextlost",lost);
    studio?.destroy();
  }
  function lost(){
    canvas.hidden=true;destroy();
  }
  const view={destroy,get backend(){return studio?.backend;},update(next,custom={},yaw=angle,part=focus){
    if(closed)return;
    kit=next;style=custom;angle=yaw;focus=part;
    if(!frame)frame=requestAnimationFrame(()=>{frame=null;draw();});
  }};
  const ready=s=>{
    if(closed){s.destroy();return;}
    studio=s;
    // A lost WebGPU device raises no event on its canvas, and the model would
    // stay as it was, deaf to every change. Close it and tell the page the
    // way a lost WebGL context does, so it shows its flat picture instead.
    s.watch?.(()=>{
      if(closed||studio!==s)return;
      const page=canvas;
      lost();
      page.dispatchEvent(new Event("webglcontextlost"));
    });
    observer=new ResizeObserver(draw);observer.observe(canvas);
    draw();
  };
  const choice=rendererChoice(options.renderer);
  try{
    if(choice==="webgl"||!globalThis.navigator?.gpu){
      ready(renderer(canvas,null,true));
      canvas.addEventListener("webglcontextlost",lost);
      return view;
    }
    // WebGPU starts asynchronously; the first frame follows when it is ready.
    startRenderer(canvas,null,true,false,choice,options.forced).then(s=>{
      if(s.backend==="webgl")canvas.addEventListener("webglcontextlost",lost);
      ready(s);
    },e=>{
      if(closed)return;
      try{
        if(e.fresh){const fresh=canvas.cloneNode(false);canvas.replaceWith(fresh);canvas=fresh;}
        ready(renderer(canvas,null,true));
        canvas.addEventListener("webglcontextlost",lost);
      }catch{lost();}
    });
    return view;
  }catch{destroy();return null;}
}

// Large geometry builds and slow graphics drivers must not hold up the
// recorder, Bluetooth control or live presence. Keep only one frame in flight.
if(typeof WorkerGlobalScope!=="undefined" && self instanceof WorkerGlobalScope){
  let scene,ready;
  self.onmessage=async({data})=>{
    try{
      if(data.key!=null)buildLandscape(data);
      else if(data.canvas||data.course){
        installCourse(data.course);
        if(data.canvas){
          ready=startRenderer(data.canvas,data.atlasBytes,false,data.progressive,data.renderer,data.forced);
          scene=await ready;
          self.postMessage({backend:scene.backend});
        }
      }
      else {
        scene=await ready;
        const labels=scene.render(...data);
        const photo=data[0].capture?scene.takePhoto():null;
        self.postMessage({labels,fps:scene.fps,backend:scene.backend,photo},photo?[photo]:[]);
      }
    }catch(error){self.postMessage({error:error.message,fallback:!!error.fallback});}
  };
}

// The scene on this thread. WebGL starts at once; WebGPU answers null
// (still loading) until it is ready, and rebuilds itself on WebGL in a
// fresh canvas if it fails.
function localScene(canvas,atlasBytes,progressive,choice,replace,forced){
  if(choice==="webgl"||!globalThis.navigator?.gpu)return renderer(canvas,atlasBytes,false,progressive,glDevice(canvas,false,forced));
  let scene=null,problem=null,closed=false,photo;
  function begin(kind){
    startRenderer(canvas,atlasBytes,false,progressive,kind,forced).then(s=>{if(closed)s.destroy();else scene=s;},e=>{
      if(closed)return;
      if(e.fallback&&kind!=="webgl"){console.warn("3D view: WebGPU stopped, rebuilding on WebGL.",e.message);fallback();}else problem=e;
    });
  }
  function fallback(){
    scene?.destroy();scene=null;
    const fresh=canvas.cloneNode(false);canvas.replaceWith(fresh);canvas=fresh;replace?.(fresh);
    begin("webgl");
  }
  begin(choice);
  return {
    get backend(){return scene?.backend;},
    render(...args){
      if(closed)return null;
      if(problem)throw problem;
      if(!scene)return null;
      try{return scene.render(...args);}
      catch(e){if(e.fallback&&scene.backend==="webgpu"){console.warn("3D view: WebGPU stopped, rebuilding on WebGL.",e.message);fallback();return null;}throw e;}
    },
    takePhoto(){return scene?.takePhoto()??photo;},
    get fps(){return scene?.fps||0;},
    destroy(){if(closed)return;closed=true;scene?.destroy();}
  };
}

export function createScene(canvas,atlasBytes,replace,options={}){
  const choice=rendererChoice(options.renderer),forced=options.forced||{};
  if(!canvas.transferControlToOffscreen || typeof Worker==="undefined")return localScene(canvas,atlasBytes,!!replace,choice,replace,forced);
  let worker,local,failed=false,pending=false,labels=null,fps=0,sent=0,closed=false,photo,backend=null;
  // Never build a queue of unpresented frames. A wedged worker must still
  // hand control back to WebGL on the main thread or the course map.
  const waiting=()=>pending&&!failed&&performance.now()-sent<12000;
  const fresh=()=>{
    const next=canvas.cloneNode(false);
    canvas.replaceWith(next);canvas=next;
    replace?.(next);
    return next;
  };
  function spawn(target,kind){
    try{
      worker=new Worker(new URL("./alpine-scene.js",import.meta.url),{type:"module"});
      const offscreen=target.transferControlToOffscreen();
      const self=worker;
      worker.onmessage=({data})=>{
        if(closed||local||self!==worker){data.photo?.close?.();return;}
        if(data.photo){photo?.close?.();photo=data.photo;}
        if(data.backend)backend=data.backend;
        // WebGPU could not start or was lost: the same ride on WebGL 2,
        // in a new canvas and worker, without leaving the 3D view.
        if(data.fallback&&kind!=="webgl"){
          console.warn("3D view: WebGPU stopped, rebuilding on WebGL.",data.error);
          worker.terminate();pending=false;labels=null;
          spawn(fresh(),"webgl");return;
        }
        if(data.error)failed=true;
        else if(data.labels!==undefined){labels=data.labels;fps=data.fps;}
        if(data.error||data.labels!==undefined)pending=false;
      };
      worker.onerror=()=>{if(!closed&&!local&&self===worker)failed=true;};
      worker.onmessageerror=worker.onerror;
      worker.postMessage({canvas:offscreen,atlasBytes,course:roads[IMPORTED]?.source,progressive:!!replace,renderer:kind,forced},[offscreen]);
    }catch{
      worker?.terminate();failed=true;
    }
  }
  spawn(canvas,choice);
  return {
    get waiting(){return waiting();},
    get backend(){return local?local.backend:backend;},
    render(...args){
      if(closed)return null;
      if(failed||pending&&!waiting()){
        pending=false;
        worker?.terminate();worker=null;failed=false;
        // Some engines expose OffscreenCanvas but only support WebGL on
        // the main thread. A transferred canvas cannot be reclaimed.
        local=renderer(fresh(),atlasBytes,false,!!replace);
      }
      if(local)return local.render(...args);
      if(!pending){
        pending=true;sent=performance.now();
        worker.postMessage([...args,canvas.clientWidth,canvas.clientHeight,window.devicePixelRatio||1]);
      }
      return labels;
    },
    takePhoto(){
      if(local)return local.takePhoto();
      const shot=photo;photo=null;return shot;
    },
    get fps(){return local?.fps||fps;},
    destroy(){if(closed)return;closed=true;worker?.terminate();photo?.close?.();local?.destroy();}
  };
}
