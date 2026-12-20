// Astra renderer. WebGL 2, self-contained geometry and materials.
// Terrain, lanes, buildings, wheels and animated cyclists share metre coordinates.
import {VOLCANO,volcano,volcanoBridge,isLavaPass,chamber,branch,circuits,wrap,fork,earthJunction,left,portal,traffic,village,publicRoads,installCourse,IMPORTED,roadSurface,markingProfile,windFlow,at,travel,roads,shore,clamp,smooth,mix,TAU,PI,partChoices,rearTeeth} from "./alpine-course.js";

import {basalt,terrain,cover,noise,snowRise,parcel,cafeAt,earthWater,inWater,earthTown,earthCrossing,roadLift,roadJunctions} from "./alpine-land.js";

import {vertex,fragment,makeProgram,sunlight,driftClouds,frontDrift,contactLimit,lighting,dayCycle} from "./alpine-light.js";
import {postProcess} from "./alpine-post.js";
import {pointAt,plant,destinationAtlas,guideRoad,guideArrows,guideAdvance,boardwalk,guardRail,verge,landmarks,waterfront,tuft,boulder,scree} from "./alpine-scenery.js";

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
function textures(gl,economy,atlasBytes){
  function setup(index) {
    const t=gl.createTexture();
    gl.activeTexture(gl.TEXTURE0+index);gl.bindTexture(gl.TEXTURE_2D,t);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    return t;
  }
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
  const grain=setup(0);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  gl.generateMipmap(gl.TEXTURE_2D);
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
  const tree=setup(1);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,atlas);
  gl.generateMipmap(gl.TEXTURE_2D);
  const ridge=setup(3);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.RG8,256,1);
  return [grain,tree,ridge];
}

const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mul=(a,f)=>[a[0]*f,a[1]*f,a[2]*f];
const unit=a=>mul(a,1/(hypot(...a)||1));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const UP=[0,1,0],WHITE=[1,1,1];
class Mesh {
  data=[];
  constructor(indexed=false,low=false){
    this.low=low;
    if(indexed)this.index=[];
  }
  vertex(p,n,c,u=0,v=0,k=0){
    if(this.index && !this.gridCount)this.index.push(this.data.length/12);
    this.pack(p,n,c,u,v,k);
  }
  // Match the four vec3 attributes in the VAO. Write a fixed stride
  // without expanding three iterators per vertex. Indexed strips and
  // rings build their own triangles, so packing never adds an index.
  pack(p,n,c,u=0,v=0,k=0){
    this.data.push(p[0],p[1],p[2],n[0],n[1],n[2],c[0],c[1],c[2],u,v,k);
  }
  quad(a,b,c,d,col,n,kind=0) {
    n=n||unit(cross(sub(b,a),sub(c,a)));
    for(const p of [a,b,c,a,c,d])this.vertex(p,n,col,0,0,kind);
  }
  shadow(center,axis,side,alpha) {
    for (const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]])
      this.vertex(add(center,add(mul(axis,x),mul(side,y))),UP,[alpha,0,0],x,y,7);
  }
  // A tapered tube between two joints with per-vertex normals.
  tube(a,b,r,s,color,sides=7) {
    if(this.low)sides=min(sides,4);
    const axis=unit(sub(b,a)), u=unit(cross(axis,this.pose||abs(axis[1])>.94?[1,0,0]:UP)),v=cross(axis,u);
    let A,B,N;
    for(let j=0;j<=sides;j++){
      const t=j*TAU/sides,n=add(mul(u,cos(t)),mul(v,sin(t))),p=add(a,mul(n,r)),q=add(b,mul(n,s));
      if(this.index && !this.gridCount){
        const k=this.data.length/12;
        this.pack(p,n,color);
        this.pack(q,n,color);
        if(j)this.index.push(k-2,k-1,k+1,k-2,k+1,k);
      }else if(j){
        this.vertex(A,N,color);this.vertex(B,N,color);this.vertex(q,n,color);
        this.vertex(A,N,color);this.vertex(q,n,color);this.vertex(p,n,color);
      }
      A=p;B=q;N=n;
    }
  }
  ball(center,radii,col,sides=9){
    if(this.low)sides=min(sides,5);
    const [x,y,z]=center,[rx,ry,rz]=radii;
    const layers=max(4,floor(sides*.65));
    let prev;
    for(let j=0;j<=layers;j++){
      const a=PI*(j/layers-.5),row=[];
      for(let i=0;i<=sides;i++){
        const b=TAU*i/sides, X=cos(a)*cos(b),Y=sin(a),Z=cos(a)*sin(b);
        const vertex=[[x+X*rx,y+Y*ry,z+Z*rz],unit([X/rx,Y/ry,Z/rz]),col];
        if(this.index && !this.gridCount){
          const k=this.data.length/12,l=k-sides-1;
          this.pack(vertex[0],vertex[1],col);
          if(j && i)this.index.push(l-1,l,k,l-1,k,k-1);
          continue;
        }
        row.push(vertex);
        if(j && i)for(const v of [prev[i-1],prev[i],vertex,prev[i-1],vertex,row[i-1]])this.vertex(...v);
      }
      prev=row;
    }
  }
}

// Road index for cutting the lanes into the surface. Computed once, queried
// only when a tile enters range. No distance-to-network scan in a frame.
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
      const r=.38+rng()**3*3;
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

// Rider-local coordinates: across the bars, up, forward, in metres.
// Negative red encodes a kit, skin or helmet swatch in the rider shader.
// -2 carries bib coordinates, -3 is facial hair, -4 is the visor, -5 hair.
const carbon=[.052,.062,.089],alloy=[.566,.612,.655],skin=[-1,1,0],paint=[-1,0,0],helmet=[-1,0,1];
const kits=[[1,.256,.058],[.064,.718,.697],[.52,.32,.92],[.957,.742,.133],[.12,.502,1],[.956,.18,.366],
  [.124,.147,.205],[.84,.96,.14],[.891,.925,.994],[.031,.57,.853]];
const rgb=col=>"rgb("+col.map(v=>Math.round(v*255)).join(",")+")";
const swatches=kits.map(rgb);
export const kitColour=kit=>swatches[kit]||swatches[0];
// Measured skin is less saturated than paint: keep a little rose in the
// lighter tones so studio and low sun don't turn them orange.
const complexions=[[.772,.527,.386],[.414,.239,.176],[.833,.629,.524],[.606,.372,.267],[.293,.164,.138],[.701,.484,.329]];
export const skinColour=tone=>rgb(complexions[tone]||complexions[0]);
const between=(a,b,t)=>add(mul(a,1-t),mul(b,t));
// Metres. Matrices 0 and 1 are the spine and head, then six bones per
// side (upper arm, forearm, hand, thigh, shin, shoe), then the bidon.
// Reuse the same small palette for the cyclist, bike and their shadows.
const across=[1,0,0];
function bone(out,i,p,x,y,z){
  const j=16*i;
  out[j]=x[0];out[j+1]=x[1];out[j+2]=x[2];
  out[j+4]=y[0];out[j+5]=y[1];out[j+6]=y[2];
  out[j+8]=z[0];out[j+9]=z[1];out[j+10]=z[2];
  out[j+12]=p[0];out[j+13]=p[1];out[j+14]=p[2];out[j+15]=1;
}
// Eight segments per visible rider. Write the axes directly into the
// palette to avoid temporary vectors. Y retains the stretch of the fitted
// limb, while X and Z scale with the rider's build.
function limb(out,i,base,tip,invRest,build){
  const j=i*16;
  const x=(base[0]-tip[0])*invRest,y=(base[1]-tip[1])*invRest,z=(base[2]-tip[2])*invRest;
  // Z is perpendicular to the bike's lateral axis and the segment.
  const nx=across[1]*z-across[2]*y,ny=across[2]*x-across[0]*z,nz=across[0]*y-across[1]*x;
  const inv=1/(hypot(nx,ny,nz)||1),zx=nx*inv,zy=ny*inv,zz=nz*inv;
  const xx=y*zz-z*zy,xy=z*zx-x*zz,xz=x*zy-y*zx;
  const scale=1/(hypot(xx,xy,xz)||1);
  out[j]=xx*scale*build;out[j+1]=xy*scale*build;out[j+2]=xz*scale*build;
  out[j+4]=x;out[j+5]=y;out[j+6]=z;
  out[j+8]=zx*build;out[j+9]=zy*build;out[j+10]=zz*build;
  out[j+12]=base[0];out[j+13]=base[1];out[j+14]=base[2];out[j+15]=1;
}
function hinge(out,i,a,b,length,lower,pole,build){
  // The elbow or knee lies on the circle where the limb spheres meet.
  // Project its bend direction into that plane before solving both links.
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
  const l=max(.001,hypot(dx,dy,dz)),inv=1/l;
  const x=dx*inv,y=dy*inv,z=dz*inv;
  const nx=y*pole[2]-z*pole[1],ny=z*pole[0]-x*pole[2],nz=x*pole[1]-y*pole[0];
  const scale=1/(hypot(nx,ny,nz)||1),px=nx*scale,py=ny*scale,pz=nz*scale;
  const along=(length*length-lower*lower+l*l)/(2*l);
  const radius=sqrt(max(0,length*length-along*along));
  const joint=[
    a[0]+(x*along+(py*z-pz*y)*radius),
    a[1]+(y*along+(pz*x-px*z)*radius),
    a[2]+(z*along+(px*y-py*x)*radius)
  ];
  limb(out,i,a,joint,1/.31,build);
  limb(out,i+1,joint,b,1/.29,build);
}
// Only five cassette stacks exist. Upload each profile once on change, not
// twelve separate uniforms for every rider and every pass through the pack.
const cogProfiles=partChoices.cassettes.map(teeth=>new Float32Array(teeth));
// Trace a closed chain over the front ring, tension pulley, guide pulley
// and selected sprocket, in that order. Every pair of neighbouring arcs
// shares a tangent, including the reverse bend around the guide. Pack each
// centre and signed radius, then angle, sweep, start distance and span.
function wrapChain(out,radius,lateral,swing){
  const y=.325-radius;
  out[4]=out[8]=out[12]=lateral;
  out[5]=y-.065*cos(swing)-.066*sin(swing);
  out[6]=-.465+.066*cos(swing)-.065*sin(swing);
  out[7]=.021;out[9]=y;out[10]=-.465;out[11]=-.021;
  out[13]=.342;out[14]=-.428;out[15]=radius;
  for(let i=0;i<16;i+=4){
    const j=(i+4)%16;
    const dy=out[j+1]-out[i+1],dz=out[j+2]-out[i+2],dr=out[i+3]-out[j+3];
    const d2=dy*dy+dz*dz,dx=out[j]-out[i];
    out[16+j]=Math.atan2(dz,dy)-Math.acos(clamp(dr/sqrt(d2),-1,1));
    out[19+i]=sqrt(max(0,d2-dr*dr)+dx*dx);
  }
  let length=0;
  for(let i=0;i<16;i+=4){
    const sweep=(out[16+(i+4)%16]-out[16+i]+2*TAU)%TAU-(i===8?TAU:0);
    out[17+i]=sweep;out[18+i]=length;
    length+=out[i+3]*sweep+out[19+i];
  }
  return length;
}
export function chainPath(gear,parts,out=new Float32Array(32)){
  gear=clamp(gear,1,12);
  const big=rearTeeth(1,parts),teeth=rearTeeth(gear,parts);
  const lateral=.025+(gear-1)*.0033,base=big>36?-.26:-.13;
  out[0]=.056;out[1]=.277;out[2]=0;out[3]=(parts?.ring??48)*.0127/TAU;
  const target=wrapChain(out,big*.002,.025,base);
  if(gear===1)return out;
  // The sprung cage takes up slack. Two bounded Newton steps keep the
  // chain length constant even during a fractional shift across the stack.
  const drop=big-teeth;
  let swing=base+drop*(.062-.00037*drop);
  for(let pass=0;pass<2;pass++){
    const error=target-wrapChain(out,teeth*.002,lateral,swing);
    const slope=(sin(out[24])-sin(out[20]))*(out[10]-out[6])+
      (cos(out[20])-cos(out[24]))*(out[5]-out[9]);
    swing=clamp(swing+error/max(.03,slope),base,1.58);
  }
  wrapChain(out,teeth*.002,lateral,swing);
  return out;
}
// The trunk is not a straight tube. Measured from riders on the hoods: the
// pelvis sits steeply on the saddle, the thoracic spine rounds forward over
// 36 cm, then the neck extends back to lift the eyes to the road. Each entry
// is the arc length where a section ends and the angle it turns through.
// The mesh and the rig share this curve, so the shoulders, collar and head
// always sit on the same back.
const spine=[[.158,0],[.24,.5],[.56,-.15],[.66,-.5]];
export function spinePoint(s,offset=0){
  let y=min(s,0),z=0,a=0,from=0;
  for(const [end,turn] of spine){
    const length=min(s,end)-from;
    if(length<=0)break;
    const k=turn/(end-from);
    if(k){y+=(sin(a+k*length)-sin(a))/k;z+=(cos(a)-cos(a+k*length))/k;a+=k*length;}
    else{y+=length;}
    from=end;
  }
  if(s>from){y+=(s-from)*cos(a);z+=(s-from)*sin(a);}
  return [y-offset*sin(a),z+offset*cos(a),a];
}
// Rolled forward around the rib cage, as they are with weight on the hands.
const shoulderSet=.02;
function equipmentFit(style,frame,out,parts){
  const height=style.stature===1?-.043:style.stature===2?.048:0;
  const delta=(parts?.size??54)-54;
  out[0]=height+(style.saddle===1?-.02:style.saddle===2?.02:0);
  out[1]=(style.geometry===1?-.027:style.geometry===2?.026:0)+height*.34+delta*.003+((parts?.stem??100)-100)*.001;
  out[2]=style.bars===1?.9:style.bars===2?1.1:1;
  out[3]=(frame===6?.043:frame===4?.024:frame===3?-.025:0)+height*.44+delta*.006;
  return height;
}
const eventPhase=(clock,start,rise,hold)=>smooth((clock-start)/rise)*smooth((start+rise*2+hold-clock)/rise);
// Signal the end of a pull with two quick flicks on the requested side.
export function elbowCue(rider,frame=0,reduced=false){
  const phase=rider.gesturePhase;
  return !reduced&&rider.gesture==="peel"&&phase>0&&phase<1&&frame!==3?
    (rider.gestureSide===1?1:-1)*(eventPhase(phase,.06,.166,.032)+.78*eventPhase(phase,.47,.18,.045)):0;
}
const bottleOrigin=[0,.552,.12];
// Use the same coordinates for the studio and the moving rider. All arm
// targets live in the bar frame and cleats are always fixed to the crank.
export function cyclingRig(pose,style={},frame=0,{time=0,kit=0,tuck=0,look=pose.gaze||0,steer=0,reduced=false,speed=0,parts=style.parts,rider=pose}={},
  out=new Float32Array(15*16),cockpit=new Float32Array(4)){
  const height=equipmentFit(style,frame,cockpit,parts),[seat,reach,width,rise]=cockpit;
  const crank=(parts?.crank??172)*.001;
  const size=1+height*.85,build=style.build===1?.91:style.build===2?1.115:1;
  const {angle,stand,rpm,load=0,ventilation=load}=pose,drive=smooth(rpm/40);
  const fatigue=reduced?0:pose.fatigue||0;
  const clock=pose.routine??(time+kit*37.1)%164,signal=reduced?0:pose.signal||0;
  const brace=reduced?0:pose.brace||0;
  const idle=reduced||frame===3?0:pose.ease!=null?smooth(pose.ease):
    Number(speed>=3&&speed<=11.5&&!signal&&!brace&&!stand&&load<.64&&abs(look)<.095);
  const adjust=idle*eventPhase(clock,37,.72,.44),stretch=idle*eventPhase(clock,130,1.3,1.2);
  const greeting=reduced||frame===3?0:pose.greeting||0;
  // Rotate the bend plane without sliding the hand or stretching the arm.
  const peel=elbowCue(rider,frame,reduced);
  const turnBack=reduced?0:pose.checkShoulder||0;
  const shoulderCheck=mix(idle*(eventPhase(clock,54,.62,.32)-eventPhase(clock,111,.58,.38)),Math.sign(turnBack),abs(turnBack));
  const shift=(1-smooth(abs(tuck)/.06))*(reduced?0:clamp((pose.regrip||0)+idle*(eventPhase(clock,24,.54,.9)-eventPhase(clock,27,.54,.9)),-1,1));
  // Retrace exactly the same path on return. Fully grasp the grip recess
  // before lifting the bottle, including when a drink is cut short.
  const reachForBottle=reduced||frame===3?0:pose.bottle??idle*clamp(min(clock-79,84.8-clock)/2.1);
  const collect=smooth(reachForBottle/.42),drink=smooth((reachForBottle-.42)/.58);
  const check=idle*eventPhase(clock,15,.7,.69);
  const dip=collect*(1-drink);
  // Inhale a little faster than the release. Lift and expand the chest
  // together, keeping the same breathing phase as cold-air condensation.
  const breath=pose.breath??time*2.9+kit;
  const pulse=reduced?0:(sin(breath)+.13*sin(2*breath))*(.003+.011*ventilation)*(1-drink);
  // Keep the upper body quiet over the contact line. The frame rocks
  // under a standing rider, so the pelvis moves slightly against it.
  const sway=reduced?0:sin(angle)*drive*(.001-.023*stand)*(1+.08*fatigue);
  // On the way down, move back over the saddle before taking weight.
  // Bracing on the hoods opens the elbows and moves the hips back 12 mm.
  const riseFromSeat=smooth(stand);
  const lift=cos(angle*2)*drive*(.003+.007*stand)+.083*smooth(stand*1.14);
  const pelvis=[sway,1.016+seat+lift,-.164+.145*riseFromSeat-.012*brace];
  const tt=frame===3?(1-stand):0;
  const pitch=.51-1.84*tuck+.095*(pose.tuck||0)*(1-stand)+.17*tt-.066*stretch-.059*abs(shift)-.048*abs(greeting)+
    .115*stand-.05*(frame===6?1:0)+fatigue*.067-pulse+.009*sin(angle*2)*drive-.056*brace;
  const lean=mix(pitch,.87,dip);
  // The shoulders counter the loaded hip. Rotate the entire rib cage
  // and solve both arms again so the rider never loses the grips.
  const roll=reduced?0:drive*sin(angle)*(.002+.005*stand+.002*load);
  const yaw=reduced?0:drive*cos(angle)*(.006+.009*stand);
  const sideways=[cos(yaw),0,-sin(yaw)],ahead=[sin(yaw),0,cos(yaw)];
  const sy=add(mul(UP,cos(lean)),mul(ahead,sin(lean)));
  const sz=add(mul(UP,-sin(lean)),mul(ahead,cos(lean)));
  // Turn around the spine to look back. Rotating at the hips would pull
  // the rider off the contact line and stretch the opposite arm.
  const crossBody=add(mul(sideways,cos(roll)),mul(sy,-sin(roll)));
  let shoulderLine=crossBody,chest=sz;
  if(shoulderCheck){
    const c=cos(.21*shoulderCheck),s=sin(.21*shoulderCheck);
    shoulderLine=add(mul(crossBody,c),mul(sz,-s));
    chest=add(mul(sz,c),mul(crossBody,s));
  }
  shoulderLine=mul(shoulderLine,build);
  const trunk=mul(add(mul(sy,cos(roll)),mul(sideways,sin(roll))),size);
  const post=(y,z)=>{
    const [along,ahead]=spinePoint(y,z);
    return add(pelvis,add(mul(trunk,along),mul(chest,ahead*size)));
  };
  bone(out,0,pelvis,shoulderLine,trunk,mul(chest,build+pulse*2));
  const face=add(post(.715,.022),[.045*shoulderCheck,0,-.027*abs(shoulderCheck)]);
  const glance=mix(.74*(pose.glance||0),Math.sign(greeting)*.5,abs(greeting));
  const heading=reduced?0:clamp(look+glance*(1-abs(shoulderCheck))+1.43*shoulderCheck,-1.48,1.48);
  const nod=.085+check*.32+fatigue*(.125-pulse*2.5)-drink*.205-.08*abs(shoulderCheck)+(reduced?0:pose.sight||0);
  const right=[cos(heading),0,-sin(heading)],fwd=[-right[2],0,right[0]];
  const vertical=add(mul(UP,cos(nod)),mul(fwd,sin(nod))),front=cross(right,vertical);
  // Keep the eyes closer to the horizon while the bike banks underneath.
  const level=reduced?0:clamp(.38*(pose.lean||0),-.15,.15);
  const x=add(mul(right,cos(level)),mul(vertical,sin(level)));
  const up=add(mul(vertical,cos(level)),mul(right,-sin(level)));
  bone(out,1,face,x,up,front);
  const cheek=add(face,add(mul(front,.101),mul(up,-.052)));
  const tip=mix(-.71,1.95,smooth((drink-.16)/.84)),cant=.19*drink;
  const axis=[-sin(cant)*sin(tip),cos(tip),-sin(tip)*cos(cant)];
  // Lift the bottle away from its cage before tilting it to the mouth.
  const flask=between(bottleOrigin,sub(cheek,mul(axis,.11)),drink);
  const arc=sin(PI*drink);
  flask[0]+=.21*arc;
  flask[2]+=.08*arc;
  const glassX=unit(cross(axis,[0,sin(tip),cos(tip)]));
  bone(out,14,flask,glassX,axis,cross(glassX,axis));
  for(let i=2,d=-1;i<=8;i+=6,d+=2){
    const shoulder=add(post(.5,shoulderSet),mul(shoulderLine,d*.158));
    // Unweight one wrist at a time, tracing the taped bend onto the
    // tops. Keep the selected drops and aero extensions undisturbed.
    const slide=max(0,d*shift),liftHand=4*slide*(1-slide);
    shoulder[1]-=.011*slide+(d>0?.03*dip:0);
    const drops=smooth(-tuck/.112)*(1-tt),tops=max(slide,smooth(tuck/.112))*(1-tt);
    const gripX=d*mix(width*(.201-.078*tops+.01*drops),.058,tt);
    // Keep the heel of the hand on the flat; let the drop grip travel
    // forward to cover the brake blade before it pivots under pressure.
    const gripZ=reach+mix(.60-.08*tops-(.048-.042*brace)*drops-.023*liftHand,.701,tt);
    let hand=[cos(steer)*gripX+sin(steer)*(gripZ-.42),
      rise+mix(.89-.136*drops,.932,tt)+.016*liftHand,.42+cos(steer)*(gripZ-.42)-sin(steer)*gripX];
    if(d>0){
      if(adjust)hand=between(hand,add(face,add(mul(x,.108),mul(front,.078))),adjust);
      if(collect){
        hand=between(hand,add(flask,mul(axis,.061)),collect);
        hand[0]+=.115*sin(PI*collect);
      }
    }
    const wave=max(0,d*signal),lower=min(1,(pose.hazard||0)+(pose.slow||0));
    if(wave)hand=between(hand,add(shoulder,[d*(.58-.26*lower),-.131-.42*lower,.035]),wave);
    // A friendly raised palm is deliberately distinct from a turn signal.
    // Keep the elbow bent and face the approaching cyclist with the wrist.
    const hello=max(0,d*greeting),beat=pose.salute||0;
    if(hello)hand=between(hand,add(shoulder,[d*(.251+.05*beat),.118+.024*beat,.29]),hello);
    // As a hand rises above the shoulder, bend that elbow out and down
    // instead of folding the forearm across the chest.
    const raised=max(hello,d>0?max(adjust,drink):0);
    const flick=max(0,d*peel)*(1-max(raised,wave,slide,brace,stand));
    const pole=[d*(.14+.23*stand+.28*wave+.5*raised+2.6*flick),-.75+.14*flick,-.82+.83*raised];
    hinge(out,i,shoulder,hand,.315*size,.311*size,pole,build);
    const twist=d*wave*1.46+tops*1.57*d+steer+d*hello*(.3+.2*beat);
    const wrist=hello*d*(1.48-.26*beat);
    const gripAxis=[cos(twist)*cos(wrist),sin(wrist),-sin(twist)*cos(wrist)];
    let palm=UP;
    if(d>0&&collect||hello){
      const pitch=hello?-hello*1.3:collect*(.82-.48*(tip+.71));
      const lift=sin(wrist)*cos(pitch);
      palm=[sin(twist)*sin(pitch)-cos(twist)*lift,cos(wrist)*cos(pitch),cos(twist)*sin(pitch)+sin(twist)*lift];
    }
    bone(out,i+2,hand,gripAxis,palm,cross(gripAxis,palm));
    const hip=add(pelvis,[d*.083*build,0,0]);
    const pedal=[d*.103,.277-crank*d*sin(angle),crank*d*cos(angle)];
    const toe=.3-.15*d*cos(angle)+.05*drive*d*sin(angle)+.1*stand;
    const bootY=[0,cos(toe),sin(toe)],bootZ=[0,-bootY[2],bootY[1]];
    const ankle=add(pedal,add(mul(bootY,.087),mul(bootZ,-.094)));
    const leg=.442+.5*height;
    hinge(out,i+3,hip,ankle,leg,leg,[d*.062,0,1],build);
    bone(out,i+5,pedal,across,bootY,bootZ);
  }
  return out;
}

// A single set of slanted strokes in bike space. The same lettering follows
// the carbon layup around each rim and the flat faces of the down tube.
// Share vertex/index buffers across the pack and skip the distant model.
function bikeDecals(m){
  if(m.low)return;
  const strokes=[
    // Each cross-section is left x, right x, height in cap units.
    [[0,.29,0],[.34,.59,1]],[[.68,.97,0],[.4,.63,1]],[[.19,.76,.18],[.22,.72,.4]],
    [[1,1.61,0],[1,1.61,.23]],
    [[1.58,1.74,.02],[1.55,1.87,.2],[1.55,1.87,.34],[1.26,1.71,.56],[1.26,1.26,.63]],
    [[1.16,1.64,.45],[1,1.3,.63],[1,1.3,.82],[1.16,1.33,1]],
    [[1.23,1.84,.77],[1.23,1.84,1]],
    [[1.93,2.81,.76],[1.93,2.81,1]],[[2.22,2.52,0],[2.22,2.52,.79]],
    [[2.9,3.19,0],[2.9,3.19,1]],[[3.15,3.63,.77],[3.15,3.63,1]],
    [[3.5,3.67,.38],[3.51,3.81,.55],[3.51,3.81,.83],[3.5,3.63,1]],
    [[3.14,3.6,.37],[3.14,3.6,.59]],[[3.53,3.86,0],[3.24,3.56,.45]]
  ];
  for(const leg of strokes.slice(0,3))strokes.push(leg.map(([a,b,y])=>[a+3.91,b+3.91,y]));
  function stamp(side,part,point){
    for(const stroke of strokes){
      let i=0;
      for(const [a,b,y] of stroke){
        const k=m.data.length/12;
        for(const x of [a,b]){
          const [h,z,u,v]=point(side*(x-2.44+.19*(y-.5)),y-.5);
          m.data.push(side*(part===54?.0337:.0151),h,z,side,0,0,.97,.99,1,u,v,part);
        }
        if(i++)m.index.push(k-2,k-1,k,k,k-1,k+1);
      }
    }
  }
  for(const d of [-1,1]){
    stamp(d,54,(x,y)=>{
      const t=.501+x*.095,h=.277+t*.467,z=t*.401;
      return [h+y*.03,z-y*.035,h,z];
    });
    for(const axle of [-.428,.582])for(let i=0;i<3;i++){
      stamp(d,55,(x,y)=>{
        const a=i*TAU/3+x*.082,r=.287+y*.041;
        return [.342+r*cos(a),axle+r*sin(a),axle,0];
      });
    }
  }
}

// Uniform cubic B-spline through the control cage. Clamp the end knots
// on open sweeps so the bar ends, bearings and axles stay put.
function loft(rows,steps,closed=false){
  if(steps===1)return rows;
  const out=[],n=rows.length;
  const at=i=>rows[closed?(i+n)%n:clamp(i,0,n-1)];
  for(let i=closed?0:-1;i<n;i++){
    const a=at(i-1),b=at(i),c=at(i+1),d=at(i+2);
    for(let j=0;j<steps;j++){
      const t=j/steps,u=1-t;
      out.push(a.map((x,k)=>(x*u*u*u+b[k]*(4-6*t*t+3*t*t*t)
        +c[k]*(4-6*u*u+3*u*u*u)+d[k]*t*t*t)/6));
    }
  }
  if(!closed)out.push(rows[n-1]);
  return out;
}

// The front triangle is one closed skin, including its inner return.
// Each row pairs the outside and inside silhouettes (forward, height in
// mm), half-width and profile adjustment. The junctions keep their bearing
// widths while the straights get shallower on light frames.
function frameShell(m){
  const loop=loft([
    // Bottom bracket and down tube
    [-39,263, 20,401,39,0],[-18,235, 26,393,40,0],[22,235, 33,391,39,0],
    [60,277, 42,394,36,.09],[111,336, 58,415,33,.48],
    [162,395, 92,455,33,.72],[238,484, 168,544,33,.72],
    [314,573, 244,633,33,.72],[365,632, 295,692,33,.72],
    // Fork crown, head tube and headset
    [401,674, 333,739,34,.28],[415,685, 340,747,34,0],
    [448,697, 347,756,34,0],[480,708, 351,763,34,0],
    [483,710, 352,766,34,0],[481,717, 351,769,34,0],
    [469,751, 350,773,32,0],[444,822, 347,774,28,0],
    [438,830, 338,775,26,0],
    [390,822, 323,775,24,.14],[345,813, 301,775,20,.32],
    // Taper into the seat cluster, then turn down inside the rear tyre
    [228,801, 225,770,17,.68],[48,787, 48,755,16,.72],
    [-83,777, -69,746,17,.58],[-132,775, -97,738,18,.12],
    [-177,779, -111,723,19,0],[-188,772, -108,707,19,0],
    [-169,687, -88,658,19,.54],[-139,582, -50,568,20,.64],
    [-86,464, -2,464,23,.62],[-67,380, 9,430,30,.25],
    [-52,300, 15,410,35,0]
  ],m.low?1:m.ride?2:4,true);
  // Rounded shoulders carry the highlight around the blade. The centre
  // band is nearly flat so transfers stay flush across the paint finishes.
  const half=m.low?[[0,1],[1,.66],[1,-.66],[0,-1]]:
    m.ride?[[0,1],[.76,.927],[1,.54],[1,0],[1,-.54],[.76,-.927],[0,-1]]:
    [[0,1],[.45,.985],[.76,.927],[.94,.792],[1,.54],[1,0],
      [1,-.54],[.94,-.792],[.76,-.927],[.45,-.985],[0,-1]];
  const ring=half.concat(half.slice(1,-1).reverse().map(([x,t])=>[-x,t]));
  const rows=loop.map(([z,h,u,v,w])=>ring.map(([x,t])=>{
    // Reduce the bevel over the headset seat so the fork can meet it
    // squarely across its full width, including the outboard faces.
    const seat=smooth((z-380)/45)*smooth((744-h)/42)*(1.-.76*smooth((z-449)/33))*smooth(t/.45);
    const f=mix(t,1-(1-t)*.24,seat);
    return [x*w*.001,(h+v+f*(h-v))*.0005,(z+u+f*(z-u))*.0005];
  }));
  const base=m.data.length/12,count=ring.length,n=rows.length;
  for(let i=0;i<n;i++){
    const [z,h,u,v,,scale]=loop[i];
    for(let j=0;j<count;j++){
      const p=rows[i][j],a=(i+1)%n,b=(j+1)%count;
      const along=sub(rows[a][j],rows[(i+n-1)%n][j]);
      const around=sub(rows[i][b],rows[i][(j+count-1)%count]);
      const normal=unit(cross(around,along));
      const dy=(p[1]-(h+v)*.0005)*scale,dz=(p[2]-(z+u)*.0005)*scale;
      m.data.push(p[0],p[1]-.35*dy,p[2]-.35*dz,...normal,...paint,p[1]-1.35*dy,p[2]-1.35*dz,53);
      const k=base+i*count,l=base+a*count;
      m.index.push(k+j,k+b,l+j,k+b,l+b,l+j);
    }
  }
}

// Revolve the tyre and rim around their axle in one strip. The shoulder
// and tread share vertices all the way around, including the last span.
function wheelShell(m,z,dark,rubber){
  const sidewall=[.113,.102,.091];
  const half=m.low?[[0,345,0,1,rubber],[14,329,1,0,dark],[12,294,.72,-.68,carbon,1]]:
    [[0,345,0,1,rubber],[8,343,.58,.82,rubber],[13,338,.92,.38,rubber],
      [14,333,1,0,sidewall],[14,329,1,0,sidewall],[14.3,327,1,.09,dark],
      [14.6,316,1,.015,dark],[14.2,302,.995,-.095,dark,1],
      [12.5,297,.8,-.6,carbon,1],[8,294,.36,-.93,carbon,1],[0,293,0,-1,carbon,1]];
  const section=half.concat(half.slice(1,m.low?undefined:-1).reverse().map(([x,r,n,v,c,f])=>[-x,r,-n,v,c,f]));
  const count=section.length,n=m.low?24:m.ride?64:96,start=m.data.length/12;
  for(let i=0;i<n;i++){
    const h=cos(TAU*i/n),l=sin(TAU*i/n),base=start+i*count,next=start+((i+1)%n)*count;
    for(let j=0;j<count;j++){
      const [x,r,nx,ny,c,edge=0]=section[j];
      m.data.push(x*.001,.342+r*.001*h,z+r*.001*l,nx,ny*h,ny*l,...c,z,edge,8);
      const k=(j+1)%count;
      m.index.push(base+j,next+j,next+k,base+j,next+k,base+k);
    }
  }
}

// In the chase camera the small radii of fillets, fasteners and saddle
// rails project to a few pixels. Budget fewer intermediate rings there
// without switching off the drivetrain, decals or bar contact surfaces.
export function bikeGeometry(low=false,ride=false){
  const m=new Mesh(true,low);
  m.ride=ride;
  bicycle(m);
  bikeDecals(m);
  return m;
}

// Both blades flare around the tyre, then meet on a common plane normal
// to the steerer. Near the crown, hold the outer profile steady as the
// inner faces converge, rather than pushing the legs through the headset.
function forkBlades(m){
  // Centre height, inside and outside half-widths, chord half-length,
  // fore/aft offset. All dimensions in mm, measured in fork space.
  const stations=loft([
    [342,33,56,14,6],[361,31,55,15,4],[421,29,52,18,-1],
    [558,25,46,25,-2],[635,22,40,30,-1],[656,20,37,32,0],
    [670,14,35,33,0],[677,7,34.5,34,0],[680,0,34.2,34.5,0],
    [686,0,34,34.6,0],[695,0,33.9,34.9,0],[709,0,32,34.4,-.5]
  ],m.low?1:2);
  const count=m.low?8:m.ride?12:24,angle=TAU/count;
  for(const d of [-1,1]){
    const strips=stations.map(([height,inside,outside,depth,offset])=>{
      const z=450+(697-height)*.354+offset;
      const join=smooth((height-641)/42);
      return Array.from({length:count},(_,j)=>{
        const a=j*angle;
        const chord=Math.sign(sin(a))*abs(sin(a))**(.8-.34*join);
        const x=mix((1+cos(a))*.5,max(0,cos(a)),join);
        const width=mix(inside,outside,x**(.75-.28*join));
        return [d*width*.001,(height+chord*depth*.334)*.001,(z+chord*depth*.943)*.001];
      });
    });
    for(let i=0;i<strips.length;i++){
      const base=m.data.length/12,last=strips.length-1;
      for(let j=0;j<count;j++){
        const next=(j+1)%count;
        const around=sub(strips[i][next],strips[i][(j+count-1)%count]);
        const axis=sub(strips[min(i+1,last)][j],strips[max(0,i-1)][j]);
        const n=unit(mul(cross(axis,around),d));
        m.pack(strips[i][j],n,paint,0,0,60);
        const k=base+j,l=base+next;
        if(i)m.index.push(k-count,l-count,l,k-count,l,k);
        if(!i&&j>=2)m.index.push(base,k-1,k);
      }
    }
  }
}

function bicycle(m) {
  const rear=[0,.342,-.428],front=[0,.342,.582],bb=[0,.277,0];
  const tube=(a,b,r,color=paint)=>m.tube(a,b,r,r,color,6);
  const dark=[.031,.036,.051],rubber=[.026,.027,.038],spoke=[.064,.067,.076];
  let first=0;
  const group=(kind,x=0,y=0)=>{
    for(let i=first;i<m.data.length;i+=12){m.data[i+9]=x;m.data[i+10]=y;m.data[i+11]=kind;}
    first=m.data.length;
  };
  // Flat aero faces meet on radiused shoulders. Tangents follow the
  // centreline through each section. The shader varies the depth of the
  // frame profile without changing bearing, axle or lettering positions.
  const corners=m.low?[[1,1],[-1,1],[-1,-1],[1,-1]]:
    [[1,.69],[.93,.91],[.58,1],[-.58,1],[-.93,.91],[-1,.69],
      [-1,-.69],[-.93,-.91],[-.58,-1],[.58,-1],[.93,-.91],[1,-.69]];
  const foil=(path,c=paint,part=53,side=across)=>{
    if(!m.low&&path.length>2){
      path=loft(path.map(([p,w,r])=>[...p,w,r]),m.ride?2:3).map(([x,y,z,w,r])=>[[x,y,z],w,r]);
    }
    const count=corners.length;
    for(let i=0;i<path.length;i++){
      const [p,w,r]=path[i],before=path[max(0,i-1)],after=path[min(path.length-1,i+1)];
      const delta=sub(after[0],before[0]),axis=unit(delta);
      const normal=unit(cross(side,axis)),span=cross(axis,normal);
      const k=m.data.length/12;
      for(let j=0;j<count;j++){
        const [x,y]=corners[j],u=add(p,add(mul(span,x*w),mul(normal,y*r)));
        const dx=abs(y)===1&&!m.low?0:x,dy=abs(x)===1&&!m.low?0:y;
        const slope=(dx*x*(after[1]-before[1])+dy*y*(after[2]-before[2]))/hypot(...delta);
        const n=unit(sub(add(mul(span,dx),mul(normal,dy)),mul(axis,slope)));
        m.pack(u,n,c,p[1],p[2],part);
        if(i){
          const a=k+j,b=k+(j+1)%count;
          m.index.push(a-count,b-count,b,a-count,b,a);
        }
      }
      if(i===0||i===path.length-1){
        for(let j=2;j<count;j++)m.index.push(k,k+j-1,k+j);
      }
    }
    first=m.data.length;
  };
  for(const [,h,z] of [rear,front]){
    wheelShell(m,z,dark,rubber);
    first=m.data.length;
    const sides=48;
    const p=(j,r,x=0)=>[x,h+r*cos(j*TAU/sides),z+r*sin(j*TAU/sides)];
    if(!m.low)for(let i=0;i<sides;i++){
      if(i%2===0){
        const x=i%4?.03:-.03;
        m.tube(p(i+(i%8<4?6:-6),.019,x),p(i,.314),.0012,.001,spoke,3);
      }
      m.quad(p(i,.079,-.037),p(i+1,.079,-.037),p(i+1,.065,-.037),p(i,.065,-.037),alloy,[-1,0,0]);
      if(i%8===0)m.tube(p(i,0,-.037),p(i+2,.068,-.037),.004,.004,alloy,3);
    }
    tube([-.049,h,z],[.049,h,z],.014,alloy);
    if(!m.low){
      for(const d of [-1,1]){
        tube([.024*d,h,z],[.031*d,h,z],.024,carbon);
        m.tube([.031*d,h,z],[.035*d,h,z],.024,.011,alloy,10);
      }
      tube(p(3,.269),p(3,.298),.0023,alloy);
    }
    group(8,z);
    if(!m.low){
      m.ball([-.043,h+.062,z-.036],[.019,.031,.021],carbon,7);
      tube([-.044,h+.044,z-.043],[-.044,h+.082,z-.027],.008,alloy);
      group(0);
    }
  }
  for(const d of [-1,1]){
    const back=add(rear,[d*.046,0,0]);
    // The through-axle seats in a rounded dropout on each blade.
    for(const [,h,z] of [rear,front]){
      m.ball([d*.045,h,z],[.013,.018,.017],paint,10);
      m.ball([d*.056,h,z],[.004,.011,.011],dark,9);
      m.ball([d*.06,h,z],[.002,.004,.004],alloy,6);
    }
    group(0);
    foil([[back,.008,.011],[[d*.038,.53,-.261],.007,.012],
      [[d*.034,.586,-.209],.008,.012],[[d*.025,.613,-.174],.009,.014],
      [[d*.007,.646,-.134],.01,.017],[[d*.004,.684,-.137],.009,.013]]);
    foil([[back,.009,.013],[[d*.054,.309,-.21],.011,.014],[[d*.032,.289,-.062],.012,.019],[[d*.014,.277,0],.019,.025]]);
  }
  forkBlades(m);
  frameShell(m);
  first=m.data.length;
  tube([-.044,.277,0],[.044,.277,0],.037);
  group(0);
  // Exposed D-shaped carbon post and a thin, short-nose race saddle.
  // The tapered seal stays with the frame when the rider raises the post.
  foil([[[0,.751,-.15],.013,.019],[[0,.786,-.16],.014,.021],
    [[0,.889,-.192],.013,.019],[[0,.906,-.197],.015,.02],
    [[0,.913,-.2],.019,.023],[[0,.922,-.202],.02,.021]],dark,50);
  foil([[[0,.77,-.157],.016,.023],[[0,.775,-.158],.019,.027],
    [[0,.779,-.159],.019,.026],[[0,.784,-.16],.015,.023],
    [[0,.786,-.161],.014,.021]],carbon,0);
  // A continuous shell with a flared tail, shallow scoop, flat nose and
  // recessed centre. Dimensions in mm are fore/aft position, top height,
  // half-width, cushion thickness and channel depth. The recess fades out
  // at both ends, so there is no seam between the two supporting pads.
  const seat=loft([
    [-305,956,6,3,0],[-303,957,34,10,1],[-296,961,58,16,5],
    [-279,962,71,23,10],[-252,957,73,26,14],[-222,952,64,23,14],
    [-199,951,46,20,12],[-177,952,31,18,9],[-148,954,23,17,6],
    [-108,954,21,16,4],[-89,954,20,16,1],[-78,953,16,13,0],
    [-73,950,9,8,0],[-72,947,3,2,0]
  ],m.low||m.ride?1:2);
  const shape=m.low?[[0,1,0],[1,.78,0],[1,.16,0],[0,0,0]]:
    [[0,1,1],[.16,1,1],[.31,1,.29],[.46,1,0],[.73,.95,0],
      [.95,.77,0],[1,.54,0],[1,.34,0],[.86,.16,0],[.56,.02,0],[0,0,0]];
  const profile=loft(shape.concat(shape.slice(1,-1).reverse().map(([x,y,v])=>[-x,y,v])),m.low||m.ride?1:2,true);
  const shell=seat.map(([z,h,w,r,depth])=>profile.map(([x,y,v])=>
    [x*w*.001,(h-r*(1-y)-v*depth)*.001,z*.001]));
  const start=m.data.length/12,around=profile.length;
  for(let i=0;i<shell.length;i++)for(let j=0;j<around;j++){
    const prev=(j+around-1)%around,next=(j+1)%around;
    const length=sub(shell[min(i+1,shell.length-1)][j],shell[max(0,i-1)][j]);
    const breadth=sub(shell[i][next],shell[i][prev]);
    const n=unit(cross(length,breadth));
    m.pack(shell[i][j],n,dark,0,0,58);
    const k=start+i*around+j,l=start+i*around+next;
    if(i)m.index.push(k-around,k,l,l,l-around,k-around);
    if((!i||i===shell.length-1)&&j>=2)m.index.push(k-j,k-1,k);
  }
  first=m.data.length;
  if(!m.low){
    for(const d of [-1,1]){
      foil([[[d*.041,.943,-.276],.003,.003],[[d*.037,.926,-.264],.003,.003],
        [[d*.024,.917,-.246],.003,.003],[[d*.015,.917,-.226],.003,.003],
        [[d*.014,.917,-.163],.003,.003],[[d*.013,.922,-.133],.003,.003],
        [[d*.012,.945,-.119],.003,.003]],carbon,50);
      m.ball([d*.02,.915,-.2],[.002,.004,.004],[.19,.204,.226],7);
      group(50);
    }
  }
  tube([0,.874,-.19],[0,.874,-.228],.011,carbon);
  m.ball([0,.874,-.233],[.022,.012,.009],[1,.024,.006]);
  group(50);
  // One-piece stem and bar. Each station describes the leading and
  // trailing edges of the wing, flowing around the steerer in plan view.
  const halfWing=[[0,.391,.546,.015],[.011,.393,.546,.015],
    [.016,.4,.546,.014],[.018,.433,.546,.013],[.02,.472,.546,.012],
    [.026,.489,.545,.011],[.05,.495,.545,.01],[.105,.498,.543,.009],
    [.136,.499,.542,.01],[.145,.502,.54,.012]];
  const wing=loft(halfWing.slice(1).reverse().map(([x,...p])=>[-x,...p]).concat(halfWing),m.low?1:m.ride?2:3);
  const section=m.low?6:m.ride?10:16,base=m.data.length/12;
  const foilPoint=(i,j)=>{
    const [x,tail,nose,r]=wing[i],a=j*TAU/section;
    return [x,.869+r*sin(a)*(1+.31*cos(a)**2),mix(tail,nose,.5-.5*cos(a))];
  };
  const graphite=[.085,.092,.108];
  for(let i=0;i<wing.length;i++)for(let j=0;j<section;j++){
    const across=sub(foilPoint(min(i+1,wing.length-1),j),foilPoint(max(0,i-1),j));
    const depth=sub(foilPoint(i,j+1),foilPoint(i,j-1));
    m.pack(foilPoint(i,j),unit(cross(depth,across)),graphite,0,0,51);
    if(i){
      const k=base+i*section+j,l=base+i*section+(j+1)%section;
      m.index.push(k-section,l-section,l,k-section,l,k);
    }
  }
  first=m.data.length;
  // The top cap and its recessed hex bolt sit flush with the stem.
  m.tube([0,.809,.42],[0,.866,.414],.023,.018,dark,m.ride?12:24);
  if(!m.low){
    m.tube([0,.819,.419],[0,.833,.418],.024,.023,graphite,24);
    m.tube([0,.833,.418],[0,.837,.417],.023,.02,carbon,24);
    m.tube([0,.841,.417],[0,.88,.414],.021,.019,graphite,24);
    m.tube([0,.88,.414],[0,.882,.414],.019,.018,carbon,24);
    m.ball([0,.881,.414],[.018,.002,.018],graphite,m.ride?8:20);
    m.ball([0,.883,.414],[.004,.001,.004],dark,6);
    for(const y of [.853,.868]){
      const z=.395-(y-.853)*.09;
      m.ball([0,y,z],[.006,.006,.004],carbon,10);
      m.ball([0,y,z-.004],[.003,.003,.001],dark,6);
    }
  }
  group(59);
  for(const d of [-1,1]){
    // Transport an oval section around the taped shoulder, then a round
    // section through the hook. Unwrap the tape along actual arc length.
    const count=m.low?6:m.ride?10:14;
    const path=loft([[.131,.869,.52,.012,.023],[.149,.868,.52,.013,.022],
      [.176,.865,.52,.015,.016],[.196,.862,.533,.015,.015],
      [.201,.863,.557,.015,.015],[.201,.867,.586,.015,.015],
      [.202,.861,.613,.015,.015],[.203,.843,.631,.015,.015],
      [.205,.814,.636,.015,.015],[.208,.789,.631,.015,.015],
      [.21,.768,.612,.015,.015],[.212,.755,.581,.015,.015],
      [.213,.75,.54,.015,.015],[.214,.746,.499,.015,.015],
      [.214,.746,.494,.014,.014],[.214,.746,.492,.011,.011]],m.low?1:m.ride?2:3);
    let length=0,up=UP;
    for(let i=0;i<path.length;i++){
      const p=path[i],prev=path[max(0,i-1)],next=path[min(i+1,path.length-1)];
      const axis=unit(sub(next,prev)),out=unit(cross(axis,up));
      up=cross(out,axis);
      const k=m.data.length/12;
      length+=hypot(...sub(p,prev));
      for(let j=0;j<=count;j++){
        const a=j*TAU/count;
        const pos=add(p,add(mul(up,p[3]*cos(a)),mul(out,p[4]*sin(a))));
        const n=unit(add(mul(up,cos(a)/p[3]),mul(out,sin(a)/p[4])));
        const colour=i>=path.length-2?dark:[.128,.124,.142];
        m.data.push(d*pos[0],pos[1],pos[2],d*n[0],n[1],n[2],...colour,length/.015+j/count,0,56);
        if(i&&j){
          const t=k+j,s=t-count-1;
          m.index.push(s-1,s,t,s-1,t,t-1);
        }
      }
      if(i===path.length-1)for(let j=2;j<count;j++)m.index.push(k,k+j-1,k+j);
    }
    first=m.data.length;
    // Textured rubber ramps into the palm, with an inward-canted hood,
    // a separate recessed shift paddle and a curved carbon brake blade.
    foil([[[d*.201,.864,.543],.012,.012],[[d*.201,.865,.566],.017,.017],
      [[d*.201,.873,.602],.02,.02],[[d*.199,.884,.626],.02,.021],
      [[d*.195,.902,.638],.019,.02],[[d*.192,.913,.64],.017,.017],
      [[d*.191,.92,.64],.009,.01],[[d*.191,.921,.64],.004,.005]],[.123,.121,.136],57);
    const leverStart=first;
    foil([[[d*.198,.897,.647],.012,.008],[[d*.2,.876,.655],.011,.008],
      [[d*.201,.854,.665],.009,.006],[[d*.204,.827,.673],.008,.005],
      [[d*.207,.794,.676],.008,.005],[[d*.209,.773,.678],.008,.005],
      [[d*.21,.759,.687],.007,.004],[[d*.21,.757,.686],.004,.003]],carbon,51);
    if(!m.low){
      foil([[[d*.2,.844,.666],.006,.004],[[d*.201,.823,.664],.006,.005],
        [[d*.202,.813,.654],.009,.005],[[d*.205,.797,.657],.011,.007],
        [[d*.206,.776,.666],.009,.005],[[d*.206,.773,.667],.006,.003]],graphite,51);
    }
    // The hinge stays put. Only the blade and shift paddle rotate.
    for(let j=leverStart+9;j<first;j+=12)m.data[j]=-1;
    if(!m.low){
      m.ball([d*.203,.884,.647],[.013,.012,.01],carbon,8);
      tube([d*.212,.884,.647],[d*.216,.884,.647],.003,alloy);
    }
    group(51);
  }
  if(!m.low){
    // Out-front computer on a short mount, pitched back towards the eyes.
    foil([[[0,.863,.521],.012,.006],[[0,.865,.554],.008,.005],
      [[0,.87,.584],.014,.006]],dark,51);
    foil([[[0,.877,.548],.019,.005],[[0,.879,.553],.027,.008],
      [[0,.889,.615],.027,.008],[[0,.89,.62],.019,.005]],graphite,51);
    const stripe=(x1,z1,x2,z2,c)=>{
      const p=(x,z)=>[x,.888+(z-.553)*.16,z];
      m.quad(p(x1,z1),p(x1,z2),p(x2,z2),p(x2,z1),c,UP);
    };
    stripe(-.021,.556,.021,.612,[.039,.109,.132]);
    for(const x of [-.017,-.005,.007]){
      const p=[x,.89+(x+.017)*.12,.562+(x+.017)*.7];
      tube(p,add(p,[.009,.001,.006]),.0017,[.29,.85,.77]);
    }
    tube([-.015,.897,.599],[.015,.897,.599],.001,alloy);
  }
  group(51);
  if(!m.low)for(const d of [-1,1]){
    foil([[[.058*d,.875,.514],.015,.015],[[.058*d,.89,.539],.013,.014],
      [[.058*d,.898,.669],.013,.013],[[.058*d,.909,.691],.013,.014],
      [[.058*d,.953,.719],.014,.014],[[.058*d,.961,.722],.012,.012]],carbon,52);
    m.ball([.085*d,.889,.493],[.041,.018,.055],carbon,8);
    group(52);
  }
  // The crank axle, pedals and chainring are part of the bike, even in
  // the workshop with the athlete hidden. Both pedals follow the same
  // spindle origins as the rig and stay level under the cleats.
  for(const d of [-1,1]){
    if(m.low)m.tube([d*.071,.277,0],[d*.071,.277,d*.172],.016,.011,carbon);
    else foil([[[d*.071,.277,0],.009,.018],[[d*.072,.277,d*.026],.009,.017],
      [[d*.074,.277,d*.125],.007,.011],[[d*.074,.277,d*.166],.007,.013],
      [[d*.074,.277,d*.177],.005,.01]],dark,35);
    tube([d*.071,.277,d*.172],[d*.105,.277,d*.172],.007,alloy);
    m.ball([d*.103,.277,d*.172],[.025,.008,.009],carbon,6);
    group(35,.277);
  }
  // Revolve a section about a spindle. Reuse centreline vertices across
  // adjacent faces, including the root of each tooth on the cassette.
  const revolve=(y,z,sides,profile)=>{
    const base=m.data.length/12,n=profile.length;
    for(let i=0;i<sides;i++){
      const a=TAU*i/sides,h=cos(a),l=sin(a);
      for(let j=0;j<n;j++){
        const [x,r,nx,nr,c,teeth=0]=profile[j],radius=r-(i%2)*teeth;
        m.data.push(x,y+radius*h,z+radius*l,nx,nr*h,nr*l,...c,0,0,0);
        if(j){
          const k=base+i*n+j,b=base+((i+1)%sides)*n+j;
          m.index.push(k-1,b-1,b,k-1,b,k);
        }
      }
    }
  };
  tube([-.071,.277,0],[.071,.277,0],.018,carbon);
  for(const d of [-1,1])m.ball([d*.071,.277,0],[.009,.019,.019],dark,7);
  if(!m.low){
    // The carbon shell sits just proud of the spider. Two shallow steps
    // catch side light without turning the whole disc into polished metal.
    revolve(.277,0,m.ride?24:48,[[.05,.014,-1,0,dark],[.05,.09,-1,0,dark],
      [.052,.093,0,1,rubber],[.059,.093,0,1,alloy],[.061,.092,.8,.6,alloy],
      [.061,.09,1,0,alloy],[.061,.089,1,0,dark],[.061,.083,1,0,dark],[.062,.081,.8,.6,carbon],
      [.062,.079,1,0,dark],[.062,.028,1,0,dark],[.061,.026,.8,-.6,carbon],
      [.061,.017,1,0,dark]]);
    for(let i=0;i<4;i++){
      const a=(i+.5)*TAU/4;
      m.ball([.062,.277+.064*sin(a),.064*cos(a)],[.001,.003,.003],[.22,.24,.27],6);
    }
    m.ball([.08,.277,0],[.002,.007,.007],carbon,7);
    m.ball([.081,.277,0],[.002,.004,.004],alloy,6);
  }
  revolve(.277,0,m.low?16:m.ride?32:96,[[.056,.097,1,0,alloy,m.ride?0:.0025],[.056,m.low?.014:.088,1,0,dark]]);
  group(35);
  if(m.low){
    tube([.049,.277,0],[.051,.342,-.428],.017,carbon);
    return;
  }
  // The conical carrier under the twelve sprockets closes the gaps when
  // viewed from behind. Their 3.3 mm spacing follows the shift shader.
  m.tube([.025,.342,-.428],[.062,.342,-.428],.06,.016,carbon,20);
  for(let k=0;k<12;k++){
    const x=.025+k*.0033,r=.068-.004*k;
    revolve(.342,-.428,m.ride?20:68-4*k,[[x-.001,r-.002,0,1,carbon],
      [x,r,.8,.6,alloy,m.ride?0:.0025],[x+.001,r-.009,1,0,k%2?alloy:[.28,.31,.35]]]);
  }
  group(37);
  // Indexed chain strip. Arc parameters replace independent cylinders
  // whose gaps and texture discontinuities used to show during shifts.
  for(const [i,count] of [26,12,7,22,0].entries()){
    for(let j=0;j<=count;j++){
      const k=m.data.length/12;
      for(let side=0;side<6;side++){
        const a=side*TAU/6;
        m.data.push(.0032*cos(a),.0036*sin(a),0,cos(a),sin(a),0,.76,.79,.81,i,j/(count||1),36);
        const u=k+side,v=k+(side+1)%6;
        if(i||j)m.index.push(u-6,v-6,u,u,v-6,v);
      }
    }
  }
  first=m.data.length;
  // A fixed hanger and chainstay guard, with a separate sprung cage.
  foil([[[.05,.333,-.378],.011,.015],[[.053,.322,-.30],.012,.018],
    [[.054,.31,-.219],.013,.018],[[.049,.303,-.165],.013,.018]],rubber,0);
  tube([.062,.342,-.428],[.064,.309,-.453],.011,dark);
  m.ball([.065,.309,-.453],[.015,.016,.017],dark,7);
  group(0);
  m.tube([.065,.309,-.453],[.034,.257,-.465],.013,.018,carbon,8);
  m.ball([.031,.266,-.464],[.015,.024,.028],dark,8);
  for(const x of [.018,.032])m.tube([x,.192,-.399],[x,.257,-.465],.008,.011,dark,6);
  for(const [y,z] of [[.192,-.399],[.257,-.465]]){
    m.tube([.02,y,z],[.03,y,z],.021,.021,dark,16);
    revolve(y,z,16,[[.031,.021,1,0,carbon],[.031,.005,1,0,rubber]]);
    m.ball([.035,y,z],[.005,.005,.005],alloy,6);
  }
  group(38);
  // Twin aero bidons. The seat tube bottle remains on the frame and
  // the forward one pivots with the rider's hand at the same cap height.
  for(const d of [-1,1]){
    const a=[d*.032,.506,.092],b=[d*.032,.568,.145];
    tube([0,.438,.136],a,.005,dark);tube(a,b,.005,carbon);
    tube(b,[0,.536,.219],.005,dark);
    tube([0,.523,-.073],[d*.032,.544,-.007],.005,dark);
    tube([d*.032,.544,-.007],[d*.032,.606,-.023],.005,carbon);
  }
  tube([0,.574,-.074],[0,.574,-.037],.013,dark);
  group(0);
  const bottle=(position,part)=>{
    // An oval bidon with a grip recess and a low push cap. The centre of
    // its base and the drinking contact are the original hand targets.
    const outline=[[-.092,.022,.026],[-.089,.027,.031],[-.08,.03,.035],
      [.034,.031,.04],[.046,.029,.037],[.054,.026,.033],[.063,.026,.033],
      [.068,.029,.036],[.079,.029,.035],[.08,.027,.034],[.083,.027,.034],
      [.085,.029,.035],[.092,.029,.035],[.097,.026,.032],[.101,.011,.013],
      [.106,.01,.011],[.11,.009,.01]];
    const sides=16,axis=unit(sub(position(.11),position(-.092))),depth=cross(across,axis);
    for(let i=0;i<outline.length;i++){
      const [t,w,r]=outline[i],p=position(t),k=m.data.length/12;
      const before=outline[max(0,i-1)],after=outline[min(outline.length-1,i+1)];
      const slope=(after[1]-before[1])/(after[0]-before[0]);
      const col=i<9?dark:i<=10?rubber:i<15?carbon:dark;
      for(let j=0;j<sides;j++){
        const h=cos(TAU*j/sides),l=sin(TAU*j/sides);
        const n=unit(sub(add(mul(across,h),mul(depth,l*w/r)),mul(axis,slope)));
        m.pack(add(p,add(mul(across,h*w),mul(depth,l*r))),n,col);
        if(i){
          const a=k+j,b=k+(j+1)%sides;
          m.index.push(a-sides,b-sides,b,a-sides,b,a);
        }
      }
      if(!i||i===outline.length-1)for(let j=2;j<sides;j++)m.index.push(k,k+j-1,k+j);
    }
    group(part);
  };
  bottle(t=>[0,.58+t,-.018-.246*t],0);
  bottle(t=>[0,t,0],39);
}

// Fit smooth elliptical sections through the anatomical landmarks. Preserve
// cuffs and seams by interpolating dimensions, never palette identifiers.
// A monotone tangent prevents overshoot at narrow wrists and ankles.
function contour(m,rows,sections=12,shape){
  const count=m.low?7:max(16,sections);
  if(m.low)rows=rows.filter((row,j)=>j===0||j===rows.length-1||abs(row[0]-rows[j-1][0])>.018);
  const tangent=(j,k)=>{
    const slope=i=>(rows[i][k]-rows[i-1][k])/(rows[i][0]-rows[i-1][0]);
    if(j===0)return slope(1);
    if(j===rows.length-1)return slope(j);
    const a=slope(j),b=slope(j+1);
    return a*b<=0?0:2*a*b/(a+b);
  };
  const rings=[];
  for(let i=0;i<rows.length;i++){
    const b=rows[i],a=rows[i-1];
    if(!m.low&&i&&abs(b[0]-a[0])>.019){
      const mid=[1,2,3].map(k=>(a[k]+b[k])*.5+(b[0]-a[0])*(tangent(i-1,k)-tangent(i,k))*.125);
      rings.push([.5*(a[0]+b[0]),...mid,b[4]]);
    }
    rings.push(b);
  }
  // Sculpt before computing normals, so a grazing highlight crosses a
  // tendon or a panel without showing a join to an overlapping mesh.
  const points=rings.map(([y,w,r,z])=>Array.from({length:count},(_,k)=>{
    const x=cos(k*TAU/count),f=sin(k*TAU/count),p=[x*w,y,z+f*r];
    if(shape)shape(p,x,f,-y);
    return p;
  }));
  function section(i,col){
    const base=m.data.length/12;
    const before=max(0,i-1),after=min(i+1,rings.length-1);
    for(let k=0;k<count;k++){
      const around=sub(points[i][(k+1)%count],points[i][(k+count-1)%count]);
      const along=sub(points[after][k],points[before][k]);
      const n=unit(cross(along,around));
      m.pack(points[i][k],mul(n,Math.sign(along[1])),col);
    }
    return base;
  }
  let prev;
  for(let i=1;i<rings.length;i++){
    const colour=rings[i][4];
    if(prev===undefined||colour!==rings[i-1][4])prev=section(i-1,colour);
    const next=section(i,colour);
    for(let k=0;k<count;k++){
      const l=(k+1)%count;
      m.index.push(prev+k,next+k,next+l,prev+k,next+l,prev+l);
    }
    prev=next;
  }
}
export function riderGeometry(low=false,ride=false){
  const m=new Mesh(true,low);
  const shorts=[.067,.077,.111],piping=[.19,.21,.24],sole=[.037,.043,.057];
  const shoe=[-1,0,2],visor=[-4,0,0],hair=[-5,0,0];
  let start=0;
  const attach=(joint,option=0)=>{
    for(let i=start;i<m.data.length;i+=12){
      m.data[i+9]=joint;
      if(option)m.data[i+10]=option;
    }
    start=m.data.length;
  };
  const stitch=(a,b,r,col)=>m.tube(a,b,r,r,col,4);
  // The chamois sits on the nose of the saddle. The lumbar curve eases
  // into a wider rib cage, then rounds into the two shoulder sockets.
  const torso=[
    // The rear panel runs under tension from the hem to the saddle.
    // Its depth follows a straight bias until it wraps under the sit bones.
    [-.093,.033,.035,.004],[-.073,.103,.067,-.004,shorts],
    [-.037,.135,.091,-.002,shorts],[.016,.146,.101,-.001,shorts],
    [.072,.147,.109,-.003,shorts],[.116,.143,.114,-.006,shorts],
    [.158,.138,.119,-.009,shorts],[.165,.138,.12,-.009,carbon],
    [.172,.141,.121,-.01,paint],[.185,.141,.12,-.011,paint],
    [.199,.14,.119,-.012,paint],[.242,.135,.114,-.017,paint],
    [.29,.139,.115,-.025,paint],[.34,.15,.12,-.033,paint],
    [.394,.167,.126,-.035,paint],[.441,.183,.12,-.028,paint],
    [.481,.193,.111,-.018,paint],[.51,.19,.101,-.017,paint],
    [.534,.169,.087,-.021,paint],[.551,.127,.073,-.027,paint],
    [.562,.083,.066,-.033,paint],[.571,.076,.063,-.036,carbon]
  ];
  // Bend the whole trunk along the shared spine. The bib panel below the
  // first arc stays flat and taut. Around the shoulder sockets the sides of
  // the rib cage roll forward, leaving the upper back broad and round.
  const roll=(y,side)=>shoulderSet*smooth((y-.34)/.1)*smooth((.565-y)/.035)*abs(side)**1.6;
  const curl=p=>{
    const [y,z]=spinePoint(p[1],p[2]);
    p[1]=y;p[2]=z;
    return p;
  };
  contour(m,torso,28,(p,x)=>{p[2]+=roll(p[1],x);curl(p);});
  if(!m.low){
    // Lay the pockets and race number directly on the curved back.
    const panel=(j,t,proud=.003)=>{
      const [y,w,r,z]=torso[j];
      const a=spinePoint(y)[2],c=cos(a),e=sin(a),n=[sin(t),0,-cos(t)];
      return [curl([(w+proud)*sin(t),y,z-(r+proud)*cos(t)+roll(y,sin(t))]),unit([n[0],-n[2]*e,n[2]*c])];
    };
    for(let i=0;i<14;i++)for(let j=12;j<15;j++){
      const v=(k,l)=>m.vertex(...panel(l,(k/14-.5)*1.18,.005),[-2,k/14,(torso[l][0]-.29)/.151]);
      v(i,j);v(i+1,j);v(i+1,j+1);v(i,j);v(i+1,j+1);v(i,j+1);
    }
    const seam=(a,b,width,colour)=>stitch(a[0],b[0],width,colour);
    // Three darted pockets, reflective pull tab, raglan panels and zipper.
    for(const k of [-3,-1,1,3])for(let j=9;j<12;j++)
      seam(panel(j,k*.318),panel(j+1,k*.318),.0014,piping);
    for(let j=9;j<12;j++)seam(panel(j,0,.004),panel(j+1,0,.004),.003,[.41,.46,.5]);
    for(let k=-12;k<12;k++){
      seam(panel(12,k*.08,.004),panel(12,(k+1)*.08,.004),.0024,carbon);
    }
    for(let j=8;j<21;j++)seam(panel(j,PI),panel(j+1,PI),.0019,carbon);
    for(const d of [-1,1]){
      for(let j=14;j<20;j++){
        const angle=l=>d*(1.46-.176*(l-14));
        seam(panel(j,angle(j)),panel(j+1,angle(j+1)),.0017,piping);
      }
    }
  }
  contour(m,[[.527,.077,.065,-.026],[.569,.07,.064,-.03,skin],
    [.617,.057,.059,-.022,skin],[.665,.055,.056,-.016,skin],[.71,.054,.053,-.012,skin]],16,curl);
  attach(0);

  // Head rotates as a unit, including helmet, eyewear, hair and straps.
  // Profiles in millimetres. Shared normals follow each section in both
  // directions, including across the wrap seam behind the head.
  const patch=(rows,cols,sample,wrap=false,reverse=false)=>{
    const grid=Array.from({length:rows+1},(_,i)=>Array.from({length:cols+1},(_,j)=>sample(i,j)));
    const first=m.data.length/12,stride=cols+1;
    for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
      const [p,col]=grid[i][j];
      const u=sub(grid[i][j<cols?j+1:wrap?1:cols][0],grid[i][j?j-1:wrap?cols-1:0][0]);
      const v=sub(grid[min(rows,i+1)][j][0],grid[max(0,i-1)][j][0]);
      m.pack(mul(p,.001),unit(reverse?cross(v,u):cross(u,v)),col);
      if(i&&j){
        const b=first+stride*i+j,a=b-stride;
        if(reverse)m.index.push(a-1,b-1,a,a,b-1,b);
        else m.index.push(a-1,a,b-1,a,b,b-1);
      }
    }
  };
  // Chin, jaw, lips, nose, cheekbones and temple share one continuous skin.
  const face=[
    [-106,8,55,35],[-103,27,74,10],[-95,43,83,-18],[-84,52,85,-29],
    [-72,58,85,-41],[-61,63,89,-53],[-52,66,92,-60],[-43,69,91,-67,6],
    [-37,71,91,-71,19],[-31,73,91,-77,24],[-24,75,91,-84,19],
    [-12,77,92,-93,13],[2,78,92,-99,7],[28,78,94,-99],[69,67,72,-90]
  ];
  const headSteps=m.low?12:ride?24:48;
  const cheek=([y,w,front,back,nose=0],a)=>{
    const x=w*sin(a),z=mix(back,front,.5+.5*cos(a));
    const side=abs(x);
    // Narrow nasal bridge, wider alae, malar plane and a slight hollow
    // below the cheekbone. Keep the jaw and chin in a single surface.
    const rise=nose*exp(-.5*(x/(y< -30?9.8:7.5))**2)+
      5*exp(-((side-37)**2+(y+26)**2)/620)-3.1*exp(-((side-38)**2+(y+57)**2)/430)+
      3.9*exp(-((side-12)**2+(y+39)**2)/44)-2.5*exp(-(x*x+(y+68)**2)/130);
    const jaw=1-.068*smooth((-y-51)/44)*(1-abs(cos(a)));
    return [x*jaw,y,z+max(0,cos(a))*rise];
  };
  const rings=m.low?[0,2,5,9,11,13,14]:face.map((_,i)=>i);
  patch(rings.length-1,headSteps,(i,j)=>{
    const t=2*j/headSteps-1;
    const p=cheek(face[rings[i]],PI*t*abs(t)**.55);
    const [x,y,z]=p;
    if(m.low||z<35)return [p,skin];
    const shade=.4*exp(-((abs(x)-9)**2+(y+43)**2)/16)+.24*exp(-((abs(x)-20)**2+(y+55)**2)/30);
    const flush=.069*exp(-((abs(x)-37)**2+(y+31)**2)/400);
    return [p,[-1,1-shade,flush]];
  },true);
  if(!m.low){
    patch(4,12,(i,j)=>{
      const u=j/6-1,v=1-.93*u*u;
      return [[u*21,-55-u*u+v*[5+2*sin(6*u)**2,2,0,-3,-6][i],90-4*u*u+[0,6,4,6,0][i]*v],
        [-1,[.93,.84,.39,.93,.84][i],.17]];
    },false,true);
    // Drape facial hair over the chin and up the sides of the jaw.
    patch(7,28,(i,j)=>{
      const a=(j/14-1)*1.64;
      const line=4.2+3.4*smooth((abs(a)-.26)/1.13);
      const row=i/7*line,k=floor(row);
      const point=between(cheek(face[k],a),cheek(face[k+1],a),row-k);
      point[1]-=3*(1-i/7);point[2]+=3*cos(a);point[0]+=4*sin(a);
      return [point,[-3,0,0]];
    });
  }
  // The hairline follows the occiput and tapers under the retention band.
  const locks=(curly,n)=>patch(5,n,(i,j)=>{
    const t=(2*j/n-1)*1.48,f=i/5;
    const ripple=sin(23*t+4*f)+.5*cos(11*t-8*f);
    const r=1-.10*(1-f)**3+(curly?.099:.022)*ripple*(1-f);
    return [[(curly?86:81)*r*sin(t),-67+38*t*t/2+113*f+(curly?8:3)*ripple,-8-(curly?113:103)*r*cos(t)],hair];
  },false,true);
  locks(false,m.low?9:28);
  // A continuous swept shell. Cut the air channels into the crown and
  // taper them into solid bridges at the forehead and the trailing edge.
  const length=m.low?9:ride?18:22,panels=m.low?5:7,pitch=m.low?4:ride?6:8;
  patch(length,panels*pitch,(i,j)=>{
    const s=PI*(i/length-.5)*.992,t=sin(s),r=cos(s);
    const side=abs(2*j/(panels*pitch)-1);
    const bridge=smooth((abs(t+.56-side*.46)-.11)/.16);
    const open=bridge*smooth((t+.981-.082*side)/.092)*smooth((.99-side*.41-t)/.19)*smooth((1-side)*8);
    const centre=j/pitch;
    const edge=abs(centre-Math.round(centre));
    const cut=(edge<=1/pitch+.001?1:0)*open;
    const spread=centre-Math.round(centre);
    const u=j/(pitch*panels)-.5-spread*.45*(1-edge*2)/panels;
    const a=u*(3.13+.12*t);
    const w=(102-8*t-5*cut)*r;
    return [[w*sin(a),25+12*t+(119-6*cut)*r*cos(a),-22+139*t-4*t*cut],
      cut>.45?sole:helmet];
  },false,true);
  // Low rim, foam liner and rear adjuster.
  patch(3,m.low?14:48,(i,j)=>{
    const a=TAU*j/(m.low?14:48),r=[.72,.92,1,.96][i];
    return [[(102-8*cos(a))*r*sin(a),[5,11,23,38][i]+12*cos(a),-22+139*r*cos(a)],i<2?carbon:helmet];
  },true);
  const lens=(t,v)=>[93*sin(t),mix(-26+19*smooth(1-abs(t)*4)+22*(abs(t)/1.27)**4,23-6*t*t,v),114*cos(t)+v*2];
  const slices=m.low?8:20;
  patch(2,slices,(i,j)=>[lens((2*j/slices-1)*1.27,i/2),visor]);
  if(!m.low){
    for(let j=-10;j<10;j++)stitch(mul(lens(j*.127,1),.001),mul(lens((j+1)*.127,1),.001),.0026,carbon);
    for(const d of [-1,1]){
      patch(4,12,(i,j)=>{
        const a=j*TAU/12,r=[.05,.54,.75,1,.86][i];
        return [[d*[80,84,90,86,71][i],-14+26*r*cos(a),-9+15*r*sin(a)-5*r*cos(a)],[-1,i<2?.77:1,.066]];
      },true,d>0);
      const strap=[d*.072,-.054,.004];
      stitch([d*.086,.032,-.061],strap,.0039,carbon);
      stitch([d*.089,.022,.039],strap,.0039,carbon);
      stitch(strap,[d*.059,-.081,.002],.0038,carbon);
      stitch([d*.059,-.081,.002],[d*.024,-.099,.006],.0038,carbon);
      stitch([d*.024,-.099,.006],[0,-.099,.006],.0038,carbon);
      stitch([d*.081,.010,-.032],[d*.089,.010,.04],.0046,carbon);
    }
    m.tube([0,-.004,-.113],[0,-.004,-.151],.015,.013,carbon,10);
    m.ball([0,-.004,-.15],[.013,.013,.004],carbon,8);
  }
  attach(1);
  if(!m.low){
    locks(true,39);
    attach(1,1);
    const tail=[[-8,-95,28],[-18,-113,21],[-24,-126,20],[-36,-142,27],[-67,-158,25],[-82,-201,18],[-98,-230,7],[-105,-245,2]];
    patch(tail.length-1,15,(i,j)=>{
      const [y,z,w]=tail[i],a=j*TAU/15,r=w*(1+.08*cos(6*a+i));
      return [[r*sin(a),y,z+r*.71*cos(a)],i===2?carbon:hair];
    },true,true);
    attach(1,2);
  }
  for(let i=2,d=-1;i<9;i+=6,d+=2){
    // Each pair of profiles overlaps around the solved pivot. Extend
    // the triceps past the back of the elbow into the forearm taper.
    contour(m,[
      [.062,.006,.007,0],[.05,.033,.037,0,paint],[.03,.05,.055,0,paint],
      [.003,.057,.063,0,paint],[-.039,.056,.061,-.001,paint],
      [-.088,.052,.058,-.002,paint],[-.123,.049,.055,.001,paint],
      [-.164,.046,.052,.003,paint],[-.175,.046,.051,.004,carbon],
      [-.181,.045,.05,.004,WHITE],[-.201,.043,.048,.004,skin],
      [-.229,.04,.044,.003,skin],[-.261,.036,.039,.001,skin],
      [-.288,.033,.035,-.001,skin],[-.307,.032,.033,-.003,skin],
      [-.323,.029,.029,-.004,skin],[-.336,.021,.02,-.004,skin],
      [-.342,.008,.009,-.004,skin]
    ],16,(p,x,f,t)=>{
      // The triceps falls away into the olecranon. Flatten the inner
      // sleeve where it meets the rib cage and retain a narrow elbow.
      const inner=max(0,-d*x),taper=smooth((t-.016)/.11)*smooth((.307-t)/.1);
      p[0]+=d*(.0046*inner*inner*(1-smooth(t/.17))-.002*max(0,d*x)*taper);
      p[2]-=.0035*taper*inner-.002*max(0,f)*taper;
    });
    attach(i);
    contour(m,[
      [.026,.015,.015,0],[.012,.029,.029,-.002,skin],[-.008,.032,.033,-.002,skin],
      [-.039,.035,.036,.001,skin],[-.069,.036,.038,.003,skin],
      [-.099,.035,.037,.004,skin],[-.132,.032,.035,.003,skin],
      [-.177,.028,.031,.002,skin],[-.214,.025,.028,.002,skin],
      [-.224,.025,.027,.002,skin],[-.229,.028,.03,.002,carbon],
      [-.235,.029,.031,.001,WHITE],[-.249,.029,.03,.001,carbon],
      [-.268,.031,.031,.002,carbon],[-.286,.027,.025,.005,carbon]
    ],16,(p,x,f,t)=>{
      // The radius crosses the ulna in a pronated forearm. Carry its
      // flatter face around the wrist as the grip turns in.
      const w=smooth(t/.074)*smooth((.24-t)/.08);
      p[0]+=d*.0041*w*(.27+f);
      p[2]+=w*(.0041*d*x-.003*max(0,f));
    });
    attach(i+1);
    // The glove bridges the cuff and knuckles. Wrap the fingers around
    // the outer face of the hood and oppose them with an inboard thumb.
    contour(m,m.low?[
      [.036,.018,.027,-.01],[.01,.038,.044,-.005,carbon],[-.021,.027,.033,-.004,carbon]
    ]:[
      [.038,.006,.008,-.01],[.034,.021,.028,-.01,carbon],
      [.029,.029,.038,-.008,paint],[.019,.036,.045,-.006,carbon],
      [.007,.037,.045,-.007,carbon],[-.005,.031,.04,-.009,carbon],
      [-.013,.024,.032,-.012,carbon],[-.017,.009,.021,-.014,carbon]
    ]);
    if(!m.low){
      // Run a tapered, round section over the knuckles to the fingertip.
      const digit=(rows,z,offset,openLength=0)=>{
        const path=loft(rows,ride?1:2),sides=ride?5:7;
        for(let t=0;t<path.length;t++){
          const [x,y,r]=path[t],prev=path[max(0,t-1)],next=path[min(path.length-1,t+1)];
          const normal=unit([d*(next[1]-prev[1]),prev[0]-next[0],0]);
          const k=m.data.length/12,centre=[d*x,y,z+offset*t/(path.length-1)];
          for(let j=0;j<sides;j++){
            const a=j*TAU/sides,n=mul(normal,cos(a));
            n[2]=sin(a);
            const colour=t<7?carbon:skin;
            // An open glove shares the mesh and wrist bone with the curled
            // grip. Store the extended finger profile in the spare UV pair.
            const u=t/(path.length-1);
            const openX=openLength?d*(.013+openLength*u):0;
            const openY=openLength?.017-.011*u-cos(a)*r:0;
            m.pack(add(centre,mul(n,r)),n,colour,0,openX,openY);
            if(t){
              const a=k+j,b=k+(j+1)%sides;
              m.index.push(a-sides,b-sides,b,a-sides,b,a);
            }
          }
          if(t===path.length-1)for(let j=2;j<sides;j++)m.index.push(k,k+j-1,k+j);
        }
      };
      for(let j=0;j<4;j++){
        const y=-.04+.003*j;
        digit([[.013,.017,.011],[.029,.013,.011],[.036,-.003,.01],
          [.034,y+.011,.009],[.02,y,.008],[.008,y+.002,.007],[.006,y+.003,.003]],
          .024-j*.018,.007-.003*j,[.073,.08,.074,.062][j]);
      }
      digit([[-.018,.012,.015],[-.03,.003,.014],[-.036,-.013,.012],
        [-.029,-.027,.01],[-.018,-.03,.009],[-.014,-.028,.004]],-.023,.033);
      if(d<0){
        m.ball([0,.032,-.032],[.018,.008,.017],piping,8);
        m.ball([0,.036,-.032],[.015,.005,.014],carbon,8);
      }
    }
    attach(i+2);
    // A continuous taper from the bib to the knee. The
    // patella projects ahead of the shin as the knee bends.
    const thigh=[
      [.052,.016,.024,.008],[.043,.043,.048,.005,shorts],
      [.024,.06,.072,.003,shorts],[.002,.068,.088,.001,shorts],
      [-.026,.073,.094,0,shorts],[-.062,.074,.093,.001,shorts],[-.104,.071,.089,.003,shorts],
      [-.145,.067,.082,.006,shorts],[-.179,.063,.075,.008,shorts],
      [-.206,.06,.07,.009,shorts],[-.21,.06,.069,.009,piping],
      [-.22,.059,.067,.009,shorts],[-.238,.057,.063,.009,skin],
      [-.255,.054,.059,.009,skin],[-.274,.051,.054,.008,skin],
      [-.29,.048,.05,.006,skin],[-.308,.047,.047,.006,skin],
      [-.323,.046,.043,.007,skin],[-.336,.037,.033,.008,skin],
      [-.344,.022,.022,.008,skin],[-.348,.006,.007,.008,skin]
    ];
    contour(m,thigh,20,(p,x,f,t)=>{
      const lower=smooth((t-.136)/.1)*smooth((.308-t)/.053);
      const inner=max(0,-d*x);
      // The medial quadriceps comes down a little closer to the knee
      // than its lateral counterpart. Ease both into the patellar plane.
      p[2]+=lower*(.005*inner-.003*x*x)-.004*max(0,-f)*smooth((t-.24)/.046)*smooth((.326-t)/.038);
      p[0]+=d*lower*(.002*inner*f-.0026*f*f);
    });
    if(!m.low)for(let j=3;j<=8;j++){
      const seam=([y,w,r,z])=>[d*(w*.954),y,z-r*.324];
      stitch(seam(thigh[j]),seam(thigh[j+1]),.0018,piping);
    }
    attach(i+3);
    const sock=[.948,.958,.975];
    contour(m,[
      [.026,.022,.023,0],[.016,.038,.04,.001,skin],[.001,.047,.048,.003,skin],
      [-.019,.044,.046,.001,skin],[-.039,.043,.046,-.003,skin],
      [-.059,.045,.049,-.008,skin],[-.081,.047,.053,-.012,skin],
      [-.106,.047,.054,-.014,skin],[-.125,.045,.053,-.014,skin],
      [-.151,.041,.049,-.013,skin],[-.176,.037,.045,-.012,skin],
      [-.182,.038,.046,-.012,sock],[-.185,.037,.045,-.011,piping],
      [-.194,.036,.044,-.01,sock],[-.219,.031,.038,-.008,sock],
      [-.25,.026,.033,-.006,sock],[-.27,.027,.032,-.004,sock],
      [-.285,.032,.034,-.001,sock],[-.298,.029,.034,.003,sock],
      [-.31,.022,.029,.006,sock]
    ],20,(p,x,f,t)=>{
      // Flatten the shin on either side of the tibial ridge, offset the
      // two calf heads, then taper to a slim Achilles above the ankle.
      const shin=smooth((t-.024)/.04)*smooth((.235-t)/.067);
      const front=max(0,f),back=max(0,-f),inside=-d*x;
      p[2]+=shin*(.0044*front**8-.005*front+.0034*back*x*x);
      p[2]-=.0041*back*inside*shin*smooth((t-.05)/.066);
      p[0]-=d*.0029*shin*front;
      p[0]-=.0086*x*back*smooth((t-.15)/.065)*smooth((.29-t)/.052);
    });
    attach(i+4);
    // Stations run from heel to toe. Keep the cleat flat on the spindle,
    // lift the toe box and roll the upper around the instep and heel cup.
    const last=loft([[-.15,.003,.032,.072],[-.147,.026,.018,.086],
      [-.131,.039,.007,.095],[-.1,.041,.006,.091],[-.071,.041,.009,.093],
      [-.048,.039,.012,.084],[-.027,.043,.006,.068],[.003,.049,.003,.058],
      [.037,.05,.003,.054],[.068,.046,.006,.049],[.099,.035,.013,.044],
      [.114,.019,.018,.039],[.117,.002,.024,.033]],m.low?1:2);
    const shape=m.low?[[-.92,0],[.92,0],[1,.48],[0,1],[-1,.48]]:
      [[-.76,0],[.76,0],[.94,.045],[.99,.14],[1,.32],[.91,.58],[.7,.82],
        [.39,.96],[0,1],[-.39,.96],[-.7,.82],[-.91,.58],[-1,.32],[-.99,.14],[-.94,.045]];
    const n=shape.length;
    const surface=(t,j)=>{
      const [z,w,b,h]=last[t],[x,y]=shape[(j+n)%n];
      return [x*w,b+(h-b)*y,z];
    };
    for(let t=0;t<last.length;t++){
      const k=m.data.length/12;
      for(let j=0;j<n;j++){
        const along=sub(surface(min(t+1,last.length-1),j),surface(max(0,t-1),j));
        const side=sub(surface(t,j+1),surface(t,j-1));
        const normal=unit(cross(side,along));
        m.pack(surface(t,j),normal,shape[j][1]<.15?sole:shoe);
        if(t){
          const a=k+j,b=k+(j+1)%n;
          m.index.push(a-n,b-n,b,a-n,b,a);
        }
      }
      if(!t||t===last.length-1)for(let j=2;j<n;j++)m.index.push(k,k+j-1,k+j);
    }
    if(!m.low){
      for(const t of [12,15]){
        for(let j=5;j<11;j++)stitch(surface(t,j),surface(t,j+1),.0025,piping);
        const p=surface(t,d>0?5:11);
        m.ball(p,[.009,.008,.01],carbon,8);
        m.ball(add(p,[d*.006,.004,0]),[.004,.004,.007],piping,7);
      }
      stitch([-.021,.052,-.149],[.021,.052,-.149],.004,carbon);
      stitch([-.014,.061,-.149],[.014,.061,-.149],.003,paint);
    }
    attach(i+5);
  }
  return m;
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
  return {get stress(){return stress;},sample(ms,budget,ceiling=1,reduced=false){
    size=min(ceiling,size);
    // Preserve the current image through a tab restore or monitor change.
    // Neutralise samples already counted against the old frame cap.
    const valid=ms>0&&ms<=900&&budget>0;
    if(!valid||abs(budget-lastBudget)>lastBudget*.16){
      actual=expected=slow=clear=stable=0;
      lastBudget=budget;
      if(!valid){load=samples=0;return size;}
      load=samples;
    }
    const ratio=clamp(ms/budget,.5,4);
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
    load+=ratio;
    if(++samples===20){
      const pressure=load/samples;
      if(pressure>1.10){
        size=max(economy?.74:.46,size*(pressure>1.65?.79:.91));
        stable=0;
      }else if(pressure<1.045 && ++stable>=6){
        size=min(ceiling,size+.045);stable=0;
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
function pigment(hex,fallback){
  if(typeof hex!=="string"||!/^#[a-f0-9]{6}$/i.test(hex))return fallback;
  const n=parseInt(hex.slice(1),16);
  return [(n>>16)/255,((n>>8)&255)/255,(n&255)/255];
}

function renderer(canvas,atlasBytes,studio=false,progressive=false){
  // The ride draws into its own multisampled target (alpine-post.js), so the
  // canvas itself needs no antialiasing buffer. The garage draws directly.
  const gl=canvas.getContext("webgl2",{antialias:studio,alpha:studio,stencil:true,powerPreference:"high-performance"});
  if(!gl)throw Error("3D needs WebGL 2.");
  if(!studio)indexRoads();
  const [maxWidth,maxHeight]=gl.getParameter(gl.MAX_VIEWPORT_DIMS);
  const maxBuffer=gl.getParameter(gl.MAX_RENDERBUFFER_SIZE);
  // A software rasteriser can block compositing even in a worker. Keep the
  // terrain and physics identical, with a coarser mesh and smaller buffer.
  const info=gl.getExtension("WEBGL_debug_renderer_info");
  const economy=!!info && /swiftshader|llvmpipe|softpipe|software rasterizer/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
  const post=studio?null:postProcess(gl,economy);
  const program=makeProgram(gl,vertex,economy?fragment.replace("#version 300 es","#version 300 es\n#define SOFTWARE"):post?.hdr?fragment.replace("#version 300 es","#version 300 es\n#define HDR"):fragment);
  gl.useProgram(program);
  const uniform=name=>gl.getUniformLocation(program,name);
  const camera=["eye","forward","right","up","lens","time"].map(uniform);
  const guidePanel=uniform("guidePanel"),guideAngles=uniform("guideAngles");
  const transport=uniform("transport"),headlamp=uniform("headlamp");
  gl.uniform1i(uniform("grain"),0);gl.uniform1i(uniform("forest"),1);
  gl.uniform1i(uniform("ridge"),3);
  const tex=studio?[]:textures(gl,economy,atlasBytes);
  const sun=studio?null:sunlight(gl,program,economy);
  const put=mesh=>{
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
  };
  // Two shared, indexed meshes per detail level. The palette is evaluated
  // once per rider, then reused unmodified by the shadow and colour passes.
  const controls=Object.fromEntries(["fit","trim","shades","bib","drive","seaAir","chassis","spraySpeed","bore","boreAxis","vent","tube","lavaLight","shelter","opacity","season","snowRise","front","stormBank","detailLevel","ranges","origin","jersey","shoe","paint","equipment","weather","roadFilm","downwind","windTravel","cloudTravel","kitIndex","complexion","helmet","roadNormal","basis","bones","cockpit","groom","hairColor","finish","accessory","freehub","shifting","flutter","spin","steer","actor","castShadow"]
    .map(name=>[name,uniform(name)]));
  const bikeSet=uniform("bikeSet"),cogs=uniform("cogs[0]"),brakes=uniform("brakes");
  const chain=uniform("chain[0]"),guide=new Float32Array(32);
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
    gl.uniform3fv(controls.origin,pointAt(p,.09,2.22));
    gl.uniform3fv(controls.roadNormal,normal);
    gl.uniformMatrix3fv(controls.basis,false,basis);
    gl.uniform1i(controls.actor,3);
    gl.uniform1f(controls.opacity,row.fade);
    if(!shadow)gl.enable(gl.BLEND);
    draw(car);
    if(!shadow)gl.disable(gl.BLEND);
    gl.uniform1f(controls.opacity,1);
  }
  function actor(person,time,detail,reduced){
    const {r,kit,tuck,depth,fine}=person;
    const {bike,rider}=models[Number(detail===0||depth>0&&!fine)];
    const {angle,stand,spin}=r.pose;
    if(!person.frame)placeBike(person,reduced,studio);
    const {basis,normal,steer}=person.frame;
    const wheel=spin;
    gl.uniform3fv(controls.origin,person.foot);gl.uniform3fv(controls.roadNormal,normal);
    gl.uniformMatrix3fv(controls.basis,false,basis);
    const [,skin=kit%complexions.length,pattern=kit,frame=0,tint=kit,rim=0,helmet=kit%3,shoe=0]=r.outfit||[];
    const style=r.style||{},parts=r.parts??style.parts,ring=parts?.ring??48;
    const width=parts?.width??(frame===4?38:frame===6?32:28);
    const gear=clamp(r.pose.sprocket??(r.pose.gear??6)-1,0,11);
    gl.uniform4f(bikeSet,(parts?.crank??172)/172,ring/48,(width-28)*.001,(parts?.size??54)-54);
    const brake=reduced||frame===3||tuck>0?0:r.pose.brace||0;
    gl.uniform2f(brakes,brake,Number(tuck<0));
    gl.uniform3f(controls.fit,r.pose.load??0,[0,.12,-.065][style.face]||0,
      style.beard===1||style.beard===2?style.beard:0);
    gl.uniform2f(controls.groom,style.hair||0,style.ageLook||0);
    gl.uniform3f(controls.drive,cos(angle),sin(angle),angle*ring/TAU);
    gl.uniform2f(controls.equipment,frame,rim);
    // The silhouette pass uses low meshes without decals, race numbers
    // or a rear gear stack. Skip all the parsing and material uploads.
    if(detail!==0){
      const trim=pigment(style.secondary,null),jersey=pigment(style.primary,kits[kit]||kits[0]);
      const accents=[WHITE,carbon,jersey];
      gl.uniform4f(controls.trim,...(trim||carbon),Number(!!trim));
      gl.uniform1i(controls.bib,Number.isInteger(style.number)?clamp(style.number,0,999):0);
      gl.uniform2f(controls.finish,style.finish||0,parts?.material??0);
      // Transfers, tyre sidewalls and bar tape: three-way presets like finish.
      gl.uniform3f(controls.accessory,style.decals||0,style.tyres||0,style.tape||0);
      gl.uniform3fv(controls.hairColor,hairTones[style.hairTint]||hairTones[0]);
      gl.uniform3fv(controls.shades,visors[style.glasses]||visors[0]);
      gl.uniform3fv(controls.jersey,jersey);gl.uniform1f(controls.kitIndex,pattern);
      gl.uniform3fv(controls.complexion,complexions[skin]||complexions[0]);
      gl.uniform3fv(controls.helmet,pigment(style.helmetPaint,accents[helmet]||WHITE));
      gl.uniform3fv(controls.shoe,accents[shoe]||WHITE);
      gl.uniform3fv(controls.paint,pigment(style.framePaint,kits[tint]||jersey));
      if(!depth||fine){
        const profile=parts&&cogProfiles.find(t=>t[0]===parts.large&&t[11]===parts.small)||cogProfiles[0];
        if(profile!==cogProfile||gear!==lastGear||ring!==lastRing){
          if(profile!==cogProfile)gl.uniform1fv(cogs,profile);
          gl.uniform4fv(chain,chainPath(gear+1,parts,guide));
          cogProfile=profile;lastGear=gear;lastRing=ring;
        }
        const cassette=r.pose.cassette||0;
        gl.uniform2f(controls.freehub,cos(cassette),sin(cassette));
      }
    }
    gl.uniform2f(controls.spin,cos(wheel),sin(wheel));
    gl.uniform2f(controls.steer,cos(steer),sin(steer));
    const look=reduced?0:(r.pose.gaze||0)+.021*(1-smooth(r.speed/10))*sin(time*1.39+kit);
    if(!person.palette){
      const slot=studio?0:actorIndex++;
      const rig=palette[slot]??={bones:new Float32Array(15*16),cockpit:new Float32Array(4)};
      cyclingRig(r.pose,style,frame,{time,kit,tuck:tuck*(1-stand),look,steer,reduced,speed:r.speed,parts,rider:r},rig.bones,rig.cockpit);
      person.palette=rig;
    }
    gl.uniform4fv(controls.cockpit,person.palette.cockpit);
    gl.uniformMatrix4fv(controls.bones,false,person.palette.bones);
    gl.uniform1f(controls.shifting,r.pose.shift||0);
    gl.uniform2fv(controls.chassis,suspension(r,frame,reduced));
    const inhale=reduced?0:sin(r.pose.breath||0)*(.19+.81*(r.pose.ventilation||0));
    gl.uniform3f(controls.flutter,reduced?0:Math.min(1,r.speed/12),reduced?0:r.pose.greeting||0,inhale);
    gl.uniform1i(controls.actor,1);
    draw(bike);
    if(studio&&r.bikeOnly)return;
    gl.uniform1i(controls.actor,2);
    draw(rider);
  }
  function draw(obj,sceneryOnly=false) {
    if(!obj.count)return;
    gl.bindVertexArray(obj.layout);
    if(obj.index && !sceneryOnly){
      gl.drawElements(gl.TRIANGLES,obj.indices,gl.UNSIGNED_SHORT,0);
    }
    const start=obj.offset||0;
    if(obj.count>start)gl.drawArrays(gl.TRIANGLES,start,obj.count-start);
  }
  const drop=o=>{gl.deleteVertexArray(o.layout);gl.deleteBuffer(o.buffer);if(o.index)gl.deleteBuffer(o.index);};
  function disposeModels(){
    for(const t of tex)gl.deleteTexture(t);
    for(const model of models){drop(model.rider);drop(model.bike);}
    gl.deleteProgram(program);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
  // The garage shares the full rider, bike, pose and material shaders but
  // allocates no terrain, worker, weather or animation loop. A neutral
  // single texel replaces the road atlas for studio lighting.
  if(studio){
    gl.uniform1i(uniform("occlusion"),2);
    const flat=gl.createTexture(),depth=gl.createTexture();tex.push(flat,depth);
    for(const slot of [0,1,3]){
      gl.activeTexture(gl.TEXTURE0+slot);gl.bindTexture(gl.TEXTURE_2D,flat);
    }
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([78,128,128,128]));
    gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,depth);
    gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT16,1,1);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
    gl.uniform1f(controls.opacity,1);
    gl.uniform3f(uniform("sky"),.16,.39,.58);gl.uniform3f(uniform("horizon"),.6,.68,.75);
    gl.uniform3f(uniform("fill"),.68,.75,.84);gl.uniform3f(uniform("beam"),.73,.68,.62);
    gl.uniform3f(uniform("glow"),1,.88,.71);
    gl.enable(gl.DEPTH_TEST);
    const p={x:0,y:0,z:0,fx:0,fz:-1,grade:0,bend:0};
    const pose={angle:PI*.25,rpm:0,stand:0,spin:0,tuck:0};
    const floorMesh=new Mesh();
    floorMesh.shadow([0,.04,-.076],[.5,0,0],[0,0,1.08],.51);
    for(const z of [.428,-.582])floorMesh.shadow([0,.04,z],[.132,0,0],[0,0,.24],.85);
    const shadow=put(floorMesh);
    return {destroy(){drop(shadow);disposeModels();},update(kit,style,degrees=35,focus="all"){
      // Cap both dimensions at the same scale. Independent caps distort
      // tyre and body proportions on a wide Retina display.
      const dpi=min(2,globalThis.devicePixelRatio||1,1600/canvas.clientWidth,960/canvas.clientHeight);
      const w=Math.round(canvas.clientWidth*dpi),h=Math.round(canvas.clientHeight*dpi);
      if(!w||!h||gl.isContextLost())return;
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      // Orbit the selected part in world space. Keeping the orbit centre
      // independent of yaw lets the user inspect both sides at a fixed scale.
      const bikeOnly=focus==="bike",face=focus==="rider",overhead=focus==="fit";
      const target=face?[0,1.31,-.25]:bikeOnly?[0,.57,-.07]:[0,.87,-.03];
      const a=degrees*PI/180,radius=face?1.72:overhead?1.48:3.3;
      const eye=add(target,[sin(a)*radius,overhead?3.15:face?.12:.47,cos(a)*radius]);
      const forward=unit(sub(target,eye)),right=unit(cross(forward,UP));
      for(const [k,v] of [eye,forward,right,cross(right,forward)].entries())gl.uniform3fv(camera[k],v);
      const fy=bikeOnly?min(5.1,3.1*w/h):overhead?min(3.14,3.05*w/h):min(2.91,2.93*w/h);
      gl.uniform2f(camera[4],fy*h/w,fy);
      gl.uniform3fv(uniform("light"),unit([sin(a+.64),1.2,cos(a+.64)]));
      gl.uniform1i(controls.actor,0);
      gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);draw(shadow);gl.depthMask(true);gl.disable(gl.BLEND);
      actor({p,r:{edge:0,speed:0,s:0,outfit:kit,pose,style,bikeOnly},kit:kit[0],tuck:0,lane:0,depth:0},0,1,true);
    }};
  }
  const car=put(passingVehicle()),spray=put(droplets()),breath=uniform("breath");
  const sky=new Mesh();sky.quad([-1,-1,0],[-1,1,0],[1,1,0],[1,-1,0],WHITE,UP,1);
  const backdrop=put(sky),tiles=new Map();
  const quality=frameQuality(economy);
  // Give a visible rider priority over an almost-equidistant newcomer.
  // Separate enter/leave thresholds avoid flipping meshes mid-stroke.
  const retained=new Map();
  const tyrePlane=uniform("tyrePlane[0]"),contacts=new Float32Array(contactLimit*12);
  let stream;
  function upload(tile,x,z){
    tiles.set(id(x,z),{x,z,cx:(x+.5)*tileSize,cz:(z+.5)*tileSize,
      mesh:put(tile.m),shadow:put(tile.shadow),grass:put(tile.grass)});
  }
  const clouds=[0,0];
  let hills,origin,fence,markers=[],previous=0,rig,photo,windX=0,windZ=0;
  let frameStart=0,drawn=0,fps=0;
  function render(st,riders,lightMode,now,position,budget,reduced,w=canvas.clientWidth,h=canvas.clientHeight,dpi=globalThis.devicePixelRatio||1){
    if (gl.isContextLost()) throw Error("Graphics interrupted.");
    // Do not queue multiple full scenes when a phone is still drawing the
    // last one. Sensor collection, trainer commands and DOM controls keep running.
    if(fence){
      if(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED)return markers;
      gl.deleteSync(fence);fence=null;
    }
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
    gl.uniform1f(controls.opacity,1);
    gl.uniform1f(controls.detailLevel,economy?0:level);
    gl.uniform1f(controls.season,{autumn:1,winter:2,spring:3}[st.season]||0);
    gl.uniform1f(controls.front,st.conditions?.front||0);
    const storm=st.conditions;
    gl.uniform4f(controls.stormBank,storm?.west??-.8,storm?.south??.6,storm?.range??1500,storm?.incoming||0);
    const shelter=portal(st.edge,st.s);
    gl.uniform1f(controls.shelter,shelter);
    gl.uniform1f(controls.tube,st.edge===VOLCANO?shelter:0);
    gl.uniform3f(controls.vent,volcano.x,675,volcano.z);
    let heat=0;
    if(st.edge===VOLCANO){
      heat=.18*shelter+.82*chamber(st.s);
      for(const [a,b] of volcano.flows)heat=max(heat,smooth((st.s-a+40)/70)*smooth((b+40-st.s)/70));
    }
    gl.uniform2f(controls.lavaLight,heat,st.dir);
    // No matching tunnel on GPX, Earth or continent terrain.
    gl.uniform4f(controls.bore,bore.x,bore.y,bore.z,roads[IMPORTED]?0:halfBore);
    gl.uniform3f(controls.boreAxis,bore.fx,bore.grade,bore.fz);
    const seaAir=st.edge===29?smooth(min(st.s,roads[29].length-st.s)/140):0;
    gl.uniform1f(controls.seaAir,seaAir);
    // Do not downshift on tab restores. Drop high-cost distance detail
    // first on a busy display and allow the pixel budget to recover gradually.
    const scale=quality.sample(!frameStart?0:elapsed,budget,cap/base,reduced);
    const range=renderRanges(setting,quality.stress,economy);
    const {detail}=range;
    gl.uniform4f(controls.ranges,range.grass,range.ground,range.shadows,range.reflections);
    // Respect the actual GPU limits even on wide, high-DPI and tiled displays.
    const ratio=min(base*scale,min(maxWidth,maxBuffer)/w,min(maxHeight,maxBuffer)/h);
    if(canvas.width!==floor(w*ratio)||canvas.height!==floor(h*ratio)){
      canvas.width=floor(w*ratio);canvas.height=floor(h*ratio);
    }
    previous=now;
    gl.viewport(0,0,canvas.width,canvas.height);
    const p=at(st);
    gl.uniform1f(controls.snowRise,snowRise(roads[st.edge],p));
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
    gl.uniform1f(transport,epoch%2640);
    if(st.edge!==IMPORTED&&left(st)<500){
      const angles=guideArrows(st);
      gl.uniform4f(guideAngles,angles[0],angles[1],angles[2],angles[3]||0);
      // A spectated rider may supply only a position, without a plan.
      const pick=Number.isInteger(st.pick)?st.pick:st.name&&circuits[st.name]?branch(circuits[st.name],wrap(st.edge+st.dir)):-1;
      gl.uniform2f(guidePanel,st.dir*(guideRoad(st.edge,st.dir)+1),pick);
    }else gl.uniform2f(guidePanel,0,0);
    const lamp=pointAt(p,.92,riderLine(st));
    gl.uniform4f(headlamp,lamp[0],lamp[2],p.fx,p.fz);
    for(const [k,v] of [eye,forward,right,up].entries())gl.uniform3fv(camera[k],v);
    const weather=st.conditions||{},wind=windFlow(weather);
    // A windsock stretches out at about 15 knots. Bound the visual load
    // independently of drag so even extreme forecasts cannot distort plants.
    gl.uniform4f(controls.weather,weather.wet||0,weather.mist||0,weather.snow?weather.wet:0,min(1,wind.speed/7.72));
    gl.uniform3f(controls.roadFilm,weather.damp??weather.wet??0,weather.ice||0,weather.temp??18);
    gl.uniform2f(controls.downwind,wind.dx,wind.dz);
    // Advect gusts in metres. A direction change must not rotate the
    // whole field around the world origin, especially on distant passes.
    if(!reduced&&elapsed>0&&elapsed<900){
      if(storm?.west==null)driftClouds(clouds,wind,elapsed*.001);
      const drift=min(wind.speed,16)*elapsed*.001;
      windX=(windX+wind.dx*drift)%(64*TAU);
      windZ=(windZ+wind.dz*drift)%(64*TAU);
    }
    gl.uniform2f(controls.windTravel,windX,windZ);
    if(!reduced&&storm?.west!=null)frontDrift(clouds,epoch);
    gl.uniform2fv(controls.cloudTravel,clouds);
    gl.uniform2f(camera[4],fx,fy);gl.uniform1f(camera[5],time);
    const moved=origin?hypot(eye[0]-origin[0],eye[2]-origin[2]):0;
    const tx=floor(p.x/tileSize),tz=floor(p.z/tileSize);
    for(const [key,t] of tiles)if(abs(t.x-tx)>2 || abs(t.z-tz)>2){
      drop(t.mesh);drop(t.shadow);drop(t.grass);tiles.delete(key);
    }
    const wanted=tilePatch(p,forward[0],forward[2],right[0],right[2],fx);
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
      gl.activeTexture(gl.TEXTURE3);
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,256,1,gl.RG,gl.UNSIGNED_BYTE,geometry.ridge);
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
    sun.update(p,lightMode,visible,t=>draw(t.mesh,true));
    post.begin(canvas.width,canvas.height);
    gl.clear(gl.DEPTH_BUFFER_BIT|gl.STENCIL_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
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
    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    for(const t of visible)draw(t.shadow);
    const instances=packRoadContacts(contacts,people,range,weather,reduced);
    if(instances){
      gl.uniform1i(controls.actor,6);
      gl.uniform4fv(tyrePlane,contacts,0,instances*12);
      // Procedural corners. Reuse a bound effect layout so WebGL has
      // a divisor-zero attribute even though only gl_VertexID is needed.
      gl.bindVertexArray(spray.layout);
      const damp=(weather.damp??weather.wet??0)>.01&&range.reflections<1;
      gl.drawArraysInstanced(gl.TRIANGLES,0,damp?12:6,instances);
    }
    gl.enable(gl.STENCIL_TEST);gl.stencilFunc(gl.EQUAL,0,255);gl.stencilOp(gl.KEEP,gl.KEEP,gl.INCR);
    gl.uniform1i(controls.castShadow,1);
    const vehicleRow=reduced?null:traffic(st,epoch,riders);
    if(vehicleRow&&vehicleRow.fade>.5)vehicle(vehicleRow,true);
    for(const a of people){
      const shade=(a.opacity??1)*smooth((range.shade-a.depth)/5);
      if(shade<.01)continue;
      gl.uniform1f(controls.opacity,shade);
      actor(a,time,0,reduced);
    }
    gl.uniform1f(controls.opacity,1);
    gl.disable(gl.STENCIL_TEST);gl.depthMask(true);gl.disable(gl.BLEND);
    gl.uniform1i(controls.castShadow,0);
    if(vehicleRow)vehicle(vehicleRow,false);
    for(const a of people){
      if(!(a.opacity<1)){actor(a,time,detail,reduced);continue;}
      gl.enable(gl.BLEND);
      gl.uniform1f(controls.opacity,a.opacity);
      actor(a,time,detail,reduced);
      gl.uniform1f(controls.opacity,1);
      gl.disable(gl.BLEND);
    }
    if(!reduced&&(weather.damp??weather.wet)>.05&&!weather.snow){
      gl.enable(gl.BLEND);gl.depthMask(false);
      gl.uniform1i(controls.actor,4);
      for(const {r,p,lane,depth,frame,opacity=1} of people){
        if(depth>(economy?7:17)||r.speed<2||portal(r.edge,r.s)>.5)continue;
        gl.uniform3fv(controls.origin,pointAt(p,.12,lane));
        gl.uniformMatrix3fv(controls.basis,false,frame.basis);
        gl.uniform1f(controls.spraySpeed,min(1,r.speed/17));
        gl.uniform1f(controls.opacity,opacity);
        draw(spray);
      }
      gl.depthMask(true);gl.disable(gl.BLEND);
    }
    if(!reduced&&weather.temp<6){
      const cold=smooth((6-weather.temp)/9);
      // Share the spray buffer and already solved head transform. Limit
      // condensation to nearby riders where a breath is still visible.
      gl.enable(gl.BLEND);gl.depthMask(false);
      gl.uniform1i(controls.actor,5);
      gl.bindVertexArray(spray.layout);
      for(const {r,foot,frame,depth,palette,opacity=1} of people){
        if(depth>(economy?7:12)||!Number.isFinite(r.pose.breath))continue;
        gl.uniform3fv(controls.origin,foot);
        gl.uniformMatrix3fv(controls.basis,false,frame.basis);
        gl.uniformMatrix4fv(controls.bones,false,palette.bones);
        gl.uniform3f(breath,r.pose.breath,r.pose.ventilation??r.pose.load??0,min(r.speed,23));
        gl.uniform1f(controls.opacity,cold*opacity);
        gl.drawArrays(gl.TRIANGLES,0,72);
      }
      gl.depthMask(true);gl.disable(gl.BLEND);
    }
    gl.uniform1i(controls.actor,0);
    const set=lightMode==="cycle"?dayCycle():lighting[lightMode]||lighting.day;
    post.finish({lens:[fx,fy],program,glow:set.glow});
    fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
    gl.flush();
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
    // Capture immediately after submission, before WebGL discards the
    // buffer. Only the scene is copied, never the name labels or live HUD.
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
    photo?.close?.();stream?.close();sun.destroy();post?.destroy();
    if(fence)gl.deleteSync(fence);
    for(const t of tiles.values()){drop(t.mesh);drop(t.shadow);drop(t.grass);}
    tiles.clear();
    if(hills)drop(hills);
    drop(backdrop);drop(car);drop(spray);
    if(indexed){cells.clear();indexed=null;}
    disposeModels();
  }
  return {render,destroy,takePhoto(){const shot=photo;photo=null;return shot;},get fps(){return fps;}};
}

export function garageView(canvas,kit,style={},angle=35,focus="all"){
  let studio,observer,closed=false,frame;
  function draw(){
    if(!closed)studio.update(kit,style,angle,focus);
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
  try{
    studio=renderer(canvas,null,true);
    canvas.addEventListener("webglcontextlost",lost);
    observer=new ResizeObserver(draw);observer.observe(canvas);
    draw();
    return {destroy,update(next,custom={},yaw=angle,part=focus){
      if(closed)return;
      kit=next;style=custom;angle=yaw;focus=part;
      if(!frame)frame=requestAnimationFrame(()=>{frame=null;draw();});
    }};
  }catch{destroy();return null;}
}

// Large geometry builds and slow graphics drivers must not hold up the
// recorder, Bluetooth control or live presence. Keep only one frame in flight.
if(typeof WorkerGlobalScope!=="undefined" && self instanceof WorkerGlobalScope){
  let scene;
  self.onmessage=({data})=>{
    try{
      if(data.key!=null)buildLandscape(data);
      else if(data.canvas||data.course){installCourse(data.course);if(data.canvas)scene=renderer(data.canvas,data.atlasBytes,false,data.progressive);}
      else {
        const labels=scene.render(...data);
        const photo=data[0].capture?scene.takePhoto():null;
        self.postMessage({labels,fps:scene.fps,photo},photo?[photo]:[]);
      }
    }catch(error){self.postMessage({error:error.message});}
  };
}

export function createScene(canvas,atlasBytes,replace){
  if(!canvas.transferControlToOffscreen || typeof Worker==="undefined")return renderer(canvas,atlasBytes,false,!!replace);
  let worker,local,failed=false,pending=false,labels=null,fps=0,sent=0,closed=false,photo;
  // Never build a queue of unpresented frames. A wedged worker must still
  // hand control back to WebGL on the main thread or the course map.
  const waiting=()=>pending&&!failed&&performance.now()-sent<12000;
  try{
    worker=new Worker(new URL("./alpine-scene.js",import.meta.url),{type:"module"});
    const offscreen=canvas.transferControlToOffscreen();
    worker.onmessage=({data})=>{
      if(closed||local){data.photo?.close?.();return;}
      if(data.photo){photo?.close?.();photo=data.photo;}
      if(data.error)failed=true;
      else {labels=data.labels;fps=data.fps;}
      pending=false;
    };
    worker.onerror=()=>{if(!closed&&!local)failed=true;};
    worker.onmessageerror=worker.onerror;
    worker.postMessage({canvas:offscreen,atlasBytes,course:roads[IMPORTED]?.source,progressive:!!replace},[offscreen]);
  }catch{
    worker?.terminate();failed=true;
  }
  return {
    get waiting(){return waiting();},
    render(...args){
      if(closed)return null;
      if(failed||pending&&!waiting()){
        pending=false;
        worker?.terminate();worker=null;failed=false;
        // Some engines expose OffscreenCanvas but only support WebGL on
        // the main thread. A transferred canvas cannot be reclaimed.
        const fresh=canvas.cloneNode(false);
        canvas.replaceWith(fresh);
        replace?.(fresh);
        local=renderer(fresh,atlasBytes,false,!!replace);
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
