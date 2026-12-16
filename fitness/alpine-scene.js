// Astra renderer. WebGL 2, self-contained geometry and materials.
// Terrain, lanes, buildings, wheels and animated cyclists share metre coordinates.
import {portal,traffic,village,publicRoads,installCourse,IMPORTED,roadSurface,markingProfile,windFlow,at,travel,roads,shore,clamp,smooth,mix,TAU,PI} from "./alpine-course.js";

import {terrain,cover,noise,parcel,cafeAt,earthWater,inWater,earthTown,earthCrossing,roadLift,roadJunctions} from "./alpine-land.js";

import {vertex,fragment,makeProgram,sunlight} from "./alpine-light.js";
import {pointAt,plant,boardwalk,verge,landmarks,waterfront,tuft,boulder} from "./alpine-scenery.js";

const {sin,cos,sqrt,abs,floor,hypot,min,max,exp}=Math;
function random(seed){
  return ()=>{seed=Math.imul(1664525,seed)+1013904223|0;return (seed>>>0)/4294967296;};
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
  for(let k=0;k<4;k++){
    c.save();c.translate(k*256+128,0);c.beginPath();c.rect(-125,3,250,506);c.clip();c.fillStyle="#493927";
    c.fillRect(-3,66,6,446);
    for(let j=0;j<254;j++){
      const t=1-j/254,a=j*2.4;
      const reach=(5+105*t**.78)*(.46+rng()*.54),x=sin(a)*reach,y=12+t*(k===1?397:460);
      const drop=t*(25+rng()*32),l=19+floor(17*rng()+9*sin(a)+12*(1-t));
      for(let m=0;m<30;m+=economy?2:1){
        const f=m/30, xx=x*f, yy=y+drop*(f*.85+sin(f*PI)*.6);
        c.fillStyle=`hsl(${k===2?82:k===1?104:129},${29+floor(20*rng())}%,${l+floor(rng()*13)-13}%)`;
        c.beginPath();c.moveTo(xx-6,yy+4);c.lineTo(xx+7,yy+3);
        c.lineTo(xx+rng()*20-10,yy-(1-f*.7)*(5+18*rng()));c.fill();
      }
    }
    c.restore();
  }
  // Lower half of the atlas. Rounded fruit trees, cypresses and hedgerows
  // share a branching canopy with warm sunward leaves and cool interiors.
  for(let k=4;k<=8;k++){
    c.save();
    c.translate(256*(k%4),k===8?768:512);
    c.beginPath();c.rect(2,2,252,252);c.clip();
    if(k!==8){
      c.fillStyle="#402f26";
      c.beginPath();c.moveTo(120,256);c.lineTo(137,256);c.lineTo(128,56);c.fill();
      c.fillStyle="#896647";c.fillRect(123,121,3,132);
    }
    const broad=k===6,bush=k===8;
    const clusters=[];
    for(let j=0;j<(k===7?142:96);j++){
      const a=j*2.4,t=rng(),v=2*t-1;
      const r=sqrt(rng()*(1-v*v))*(k===7?.66+.4*t:1);
      const x=128+90*cos(a)*r,y=bush?150+84*v:(broad?100+74*v:117+90*v);
      const rad=13+15*rng();
      clusters.push({x,y,z:sin(a)*r,rad});
      if(j<26 && !bush){
        c.beginPath();c.moveTo(128,178+35*rng());c.quadraticCurveTo(.65*x+45,y+68,x,y);
        c.lineWidth=3;c.strokeStyle="#4c3c2e";c.stroke();
      }
    }
    for(const {x,y,z,rad} of clusters.sort((a,b)=>a.z-b.z)){
      const hue=[89,106,79,133,93][k-4]+floor(12*rng());
      const value=(k===7?13:20)+9*z+(130-y)*.076+(136-x)*.056+5*rng();
      c.fillStyle=`hsl(${hue+8},38%,${max(8,value-7)}%)`;
      c.beginPath();c.arc(x,y,rad*.73,0,TAU);c.fill();
      for(let i=0;i<(economy?34:110);i++){
        const a=i*2.4,r=rad*sqrt(rng());
        const dx=cos(a)*r,dy=sin(a)*r,l=max(8,value+15*rng()-.37*dy-.22*dx);
        c.fillStyle=`hsl(${hue},${37+floor(21*rng())}%,${floor(l)}%)`;
        c.beginPath();c.ellipse(x+dx,y+dy,1.22+2.04*rng(),.79+1.34*rng(),a,0,TAU);c.fill();
      }
    }
    c.restore();
  }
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
    this.data.push(...p,...n,...c,u,v,k);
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
        this.data.push(...p,...n,...color,0,0,0,...q,...n,...color,0,0,0);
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
          this.data.push(...vertex[0],...vertex[1],...col,0,0,0);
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
function indexJunctions({faces,skirts}){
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
    cells.get(k).push({a,b,dx,dz,inv:1/(dx*dx+dz*dz),edge:road.id,i,joint:joins.spans.get(road.id)?.get(i)});
  }
}
function nearest(x,z) {
  let best=1600,y=0,arena=false,settled=false,cut=Infinity;
  const cx=floor(x/grid),cz=floor(z/grid);
  for(let i=cx-1;i<=cx+1;i++)for(let j=cz-1;j<=cz+1;j++){
    const segments=cells.get(id(i,j));
    if (!segments) continue;
    for(const {a,b,dx,dz,inv,edge,joint} of segments){
      const vx=x-a.x,vz=z-a.z,t=clamp((vx*dx+vz*dz)*inv);
      const d=(vx-t*dx)**2+(vz-t*dz)**2;
      // Cut below both branches, including the coarser terrain grid.
      // Picking only the higher arm here lets turf poke through the other.
      if(joint?.shared&&d<169)cut=min(cut,mix(a.y,b.y,t)+d*.003-.02);
      if(d<best){settled=!!cafeAt(edge,a.s,24)||edge>24&&(village(edge,a.s)||edge===29||edge===27);best=d;y=mix(a.y,b.y,t);arena=(edge===16||edge===21)&&a.s>610&&a.s<920&&d<470;}
    }
  }
  return {dist:sqrt(best),y:min(y,cut),arena,settled};
}
function ground(x,z) {
  const near=nearest(x,z);
  if(near.dist<7.4)return {...near,y:near.y-.13};
  const v=smooth((near.dist-7.4)/29);
  const raw=terrain(x,z);
  const y=mix(near.y,clamp(raw,near.y-16,near.y+16),v);
  if(near.dist>=36)return {...near,y:raw-.53};
  const blended=mix(y,raw,smooth((near.dist-25)/11));
  return {...near,y:blended-.13-.4*v};
}
function landscape(mesh,xs,zs,local) {
  const n=xs.length, points=[];
  for(const z of zs)for(const x of xs)points.push([x,local?ground(x,z).y:terrain(x,z)-6,z]);
  const weights=points.map(([x,y,z])=>cover(x,z,y));
  const crops=points.map(([x,,z],i)=>weights[i][1]>.01?parcel(x,z).tone:0);
  const normals=points.map((p,i)=>{
    const x=i%n,z=floor(i/n);
    return unit(cross(sub(points[z<n-1?i+n:i],points[z?i-n:i]),sub(points[x<n-1?i+1:i],points[x?i-1:i])));
  });
  // Each grid point is shared by up to six triangles.
  mesh.index=[];mesh.gridCount=points.length;
  for(let i=0;i<points.length;i++){
    const [x,y,z]=points[i];
    // Local concavity approximates the missing skylight in gullies.
    let ao=1;
    if(i%n && i%n!==n-1 && i>=n && i<points.length-n){
      const bowl=(points[i-1][1]+points[i+1][1]-2*y)/(points[i+1][0]-x)
        +(points[i-n][1]+points[i+n][1]-2*y)/(points[i+n][2]-z);
      ao=clamp(1-bowl*.13,.53,1.075);
    }
    mesh.vertex(points[i],normals[i],weights[i],crops[i],ao,local?3:4);
  }
  for(let j=1;j<n;j++)for(let k=1;k<n;k++){
    const i=j*n+k;
    mesh.index.push(i-n-1,i-1,i,i-n-1,i,i-n);
    if(local){
      const skirt=(a,b)=>mesh.quad(a,b,add(b,[0,-75,0]),add(a,[0,-75,0]),[.24,.32,.17],UP);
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
  landscape(mesh,axis(x),axis(z),false);
  mesh.ridge=skyline(mesh,x,z);
  if(roads[IMPORTED]){
    for(const quad of earthWater()?.quads||[])mesh.quad(...quad,WHITE,UP,2);
    return mesh;
  }
  mesh.quad([-25000,0,-25000],[25000,0,-25000],[25000,0,25000],[-25000,0,25000],WHITE,UP,2);
  waterfront(mesh,terrain);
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
function roadway(m,seg){
  const {a,b,edge,i,joint}=seg;
  const road=roads[edge],earth=road.source?.earth;
  const crossing=earth&&(earthCrossing(road,a)||earthCrossing(road,b));
  const lift=roadLift(edge),pier=boardwalk(edge,a.s);
  const surface=roadSurface({edge,s:a.s,surface:roads[edge].source?.surface});
  const kind=pier?16:surface==="Gravel"?20:surface==="Cobbles"?29:earth||edge>IMPORTED?32:5;
  const profile=kind===5||kind===32?markingProfile(road,seg):null;
  const shade=p=>1.045-.085*noise(p.x*.049,p.z*.049);
  for(const [p,d] of [[a,-1],[b,-1],[b,1],[a,-1],[b,1],[a,1]]){
    const c=shade(p);
    const distance=joint?(p===a?joint.start:joint.end):250;
    m.vertex(pointAt(p,lift,4.5*d),[-p.fx*p.grade,1,-p.fz*p.grade],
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
    if(crossing||a.s<160||road.length-b.s<160||cafeAt(edge,a.s,16)?.side===d||earth&&earthTown(road,a))continue;
    const rail=(d===-1 && edge<8 && sin(a.s*.012)>-.45) || (edge>=8 && d===Math.sign(a.grade) && abs(a.grade)>.032);
    if(rail){
      m.quad(edgeAt(a,.69),edgeAt(b,.69),edgeAt(b,.47),edgeAt(a,.47),[.56,.61,.62],UP);
      m.quad(edgeAt(a,.69),edgeAt(b,.69),pointAt(b,.7,d*4.41),pointAt(a,.7,d*4.41),[.83,.87,.87],UP);
      if(i%2===0)m.tube(edgeAt(a,-.56),edgeAt(a,.68),.069,.068,[.45,.48,.5],5);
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
  const water=earthWater();
  const count=economy?22:40;
  const seq=Array.from({length:count+1},(_,i)=>i*tileSize/count);
  landscape(m,seq.map(t=>t+x0),seq.map(t=>t+z0),true);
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
      roadway(m,seg);
      verge(m,grass,seg,ground,surface,random(Math.imul(seg.i,11939)^seg.edge^0x28198),economy);
    }
  const rng=random(id(tx,tz)^0xba2ee);
  const homes=[];
  for(let i=0;i<62;i++){
    const x=x0+9+142*rng(),z=z0+9+142*rng(),g=ground(x,z);
    if(water&&(inWater(x,z,water)||earthTown(indexed,{x,z})||i>6))continue;
    if(g.settled||g.arena||g.dist<15||g.dist>24||!indexed&&Math.atan2(x,z)>PI/4&&Math.atan2(x,z)<PI/2||cover(x,z,g.y)[2]>.38||!indexed&&(g.y<12||g.y>43||hypot(x,z)<shore(Math.atan2(x,z)))||noise(x*.003,z*.003)<.41||homes.some(p=>hypot(p[0]-x,p[1]-z)<21))continue;
    homes.push([x,z]);
    chalet(m,x,g.y,z,-Math.atan2(x,z),rng);
    shadow.shadow([x,g.y+.18,z],[11,0,0],[0,0,9],.67);
  }
  for(let i=0;i<(economy?225:380);i++){
    const x=x0+rng()*tileSize,z=z0+rng()*tileSize;
    const g=ground(x,z);
    if(water&&(inWater(x,z,water)||g.dist<22&&earthTown(indexed,{x,z})))continue;
    if (g.settled&&g.dist<21||g.arena||g.dist<6 || !indexed&&g.y<2 || homes.some(p=>hypot(p[0]-x,p[1]-z)<9)) continue;
    const [density,field,sand]=cover(x,z,g.y);
    g.y=surface(x,z,g.y);
    if(g.y>1150){
      if(i<(economy?15:44)&&g.dist>11)boulder(m,x,g.y-.8,z,.7+rng()**2*min(8,g.dist*.41),false,rng);
      continue;
    }
    if(sand>.6 && !water && g.dist>22 && i<(economy?7:21)){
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
    if (density<.04 || rng()>.05+density*.73 || g.y>820) continue;
    const h=5+rng()**1.7*16;
    const light=.58+rng()*.5;
    const species=g.y<186 && rng()<.42 ? 4+floor(rng()*3) : floor(rng()*4);
    plant(m,x,g.y-.94,z,h,species,[light,light,light],h*(species<4?.54:.84));
    shadow.shadow([x,g.y+.075,z],[h*.24,0,0],[0,0,h*.18],.41);
  }
  for(let i=0;i<(economy?395:870);i++){
    const x=x0+rng()*tileSize,z=z0+rng()*tileSize;
    const g=nearest(x,z);
    if(g.arena||g.dist<5.8||g.dist>29||g.settled&&g.dist<19||water&&inWater(x,z,water))continue;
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
// -2 carries bib coordinates, -3 is facial hair, -4 is the visor.
const carbon=[.052,.062,.089],alloy=[.566,.612,.655],skin=[-1,1,0],paint=[-1,0,0],helmet=[-1,0,1];
const kits=[[1,.256,.058],[.064,.718,.697],[.52,.32,.92],[.957,.742,.133],[.12,.502,1],[.956,.18,.366],
  [.124,.147,.205],[.84,.96,.14],[.891,.925,.994],[.031,.57,.853]];
const rgb=col=>"rgb("+col.map(v=>Math.round(v*255)).join(",")+")";
const swatches=kits.map(rgb);
export const kitColour=kit=>swatches[kit]||swatches[0];
const complexions=[[.805,.514,.323],[.433,.229,.135],[.858,.618,.472],[.636,.359,.212],[.302,.156,.109],[.73,.473,.264]];
export const skinColour=tone=>rgb(complexions[tone]||complexions[0]);
const between=(a,b,t)=>add(mul(a,1-t),mul(b,t));
function bicycle(m) {
  const rear=[0,.342,-.428],front=[0,.342,.582],bb=[0,.277,0],seat=[0,.949,-.206],head=[0,.83,.425],fork=[0,.666,.46];
  const tube=(a,b,r,color=paint)=>m.tube(a,b,r,r,color,6);
  for(const [,h,z] of [rear,front]){
    const first=m.data.length;
    const sides=m.low?20:40;
    for(let i=0;i<sides;i++){
      const p=(j,r,x=0)=>[x,h+r*cos(j*TAU/sides),z+r*sin(j*TAU/sides)];
      if(m.low){
        // Two curved faces retain both the tyre and rim profile at a distance.
        m.quad(p(i,.344,-.015),p(i+1,.344,-.015),p(i+1,.344,.015),p(i,.344,.015),carbon,
          [0,cos(i*TAU/sides),sin(i*TAU/sides)]);
        m.quad(p(i,.342),p(i+1,.342),p(i+1,.296),p(i,.296),carbon,[1,0,0]);
        continue;
      }
      for(const d of [-1,1]){
        const side=d*.012;
        m.quad(p(i,.335,side),p(i+1,.335,side),p(i+1,.294),p(i,.294),
          i%20<3?[.26,.279,.32]:carbon,unit([d,-.35*cos(i*TAU/sides),-.35*sin(i*TAU/sides)]));
        m.quad(p(i,.336,side),p(i+1,.336,side),p(i+1,.328,side),p(i,.328,side),[.701,.477,.243],[d,0,0]);
      }
      m.tube(p(i,.331),p(i+1,.331),.014,.014,[.026,.027,.038],5);
      if(i%2===0)m.tube([i%4?.036:-.036,h,z],p(i,.301),.00125,.00125,alloy,3);
      // Disc brake rotor and six spider arms.
      m.quad(p(i,.079,-.034),p(i+1,.079,-.034),p(i+1,.065,-.034),p(i,.065,-.034),alloy,[-1,0,0]);
      if(i%7===0)m.tube(p(i,0,-.034),p(i+1,.068,-.034),.004,.004,alloy,3);
    }
    m.tube([-.048,h,z],[.048,h,z],.021,.021,alloy);
    for(let i=first;i<m.data.length;i+=12){m.data[i+9]=z;m.data[i+11]=8;}
  }
  for(const d of [-1,1]){
    const back=add(rear,[d*.046,0,0]);
    m.tube(back,[d*.015,.76,-.148],.01,.014,paint);
    m.tube(back,[d*.061,.303,-.19],.011,.016,carbon);
    tube([d*.061,.303,-.19],bb,.016);
    m.tube(add(front,[d*.043,0,0]),fork,.013,.024,paint);
    if(m.low){
      tube([0,.87,.52],[d*.198,.87,.54],.019,carbon);
      tube([d*.198,.87,.54],[d*.2,.91,.625],.022,carbon);
      tube([d*.2,.91,.625],[d*.2,.753,.601],.017,carbon);
      continue;
    }
    // Curved drops, bar tape, brake lever and rubber hood.
    const bar=[[0,.87,.52],[.169,.87,.52],[.198,.864,.542],[.202,.867,.605],[.202,.85,.631],
      [.204,.81,.639],[.208,.775,.626],[.211,.75,.586],[.212,.743,.497]];
    let prev;
    for(const [x,y,z] of bar){
      const pt=[x*d,y,z];
      if(prev)tube(prev,pt,.016,carbon);
      prev=pt;
    }
    m.tube([.202*d,.85,.606],[.202*d,.934,.633],.021,.014,carbon);
    tube([.202*d,.905,.649],[.202*d,.8,.679],.008,alloy);
    tube([.202*d,.8,.679],[.202*d,.76,.665],.006,carbon);
    tube([d*.024,.874,-.193],[d*.053,.932,-.244],.004,alloy);
  }
  m.tube(bb,[0,.838,-.172],.028,.02,paint);
  tube([0,.838,-.172],seat,.016,carbon);
  m.tube(bb,fork,.038,.033,paint);
  tube(fork,head,.029);tube([0,.828,-.18],head,.021);
  tube(head,[0,.87,.52],.022,carbon);
  tube([0,.825,.315],head,.022,WHITE);
  m.ball(seat,[.074,.026,.119],carbon);m.ball([0,.947,-.099],[.031,.022,.077],carbon);
  if(m.low){
    tube([.049,.277,0],[.051,.342,-.428],.019,carbon);
    return;
  }
  // Chainring, cassette, derailleur cage and both runs of the chain.
  const ring=(p,r,metal)=>m.tube(add(p,[-.003,0,0]),add(p,[.003,0,0]),r,r,metal,20);
  const spider=m.data.length;
  for(const r of [.071,.086,.097])ring([.052,.277,0],r,alloy);
  for(let k=0;k<5;k++){
    const a=k*TAU/5;
    tube([.053,.277,0],[.053,.277+.093*sin(a),.093*cos(a)],.011,carbon);
    m.ball([.061,.277+.081*sin(a),.081*cos(a)],[.006,.006,.006],alloy,6);
  }
  for(let i=spider;i<m.data.length;i+=12)m.data[i+11]=35;
  for(let k=0;k<5;k++)ring([.029+k*.005,.342,-.428],.062-k*.006,alloy);
  const chain=m.data.length;
  tube([.058,.277+.097,0],[.05,.381,-.428],.004,alloy);
  tube([.058,.18,0],[.055,.202,-.402],.004,alloy);
  for(let i=chain;i<m.data.length;i+=12)m.data[i+11]=36;
  tube([.055,.202,-.402],[.055,.322,-.466],.009,carbon);
  for(const p of [[.055,.218,-.398],[.053,.305,-.459]])m.ball(p,[.01,.025,.025],carbon,6);
  tube([0,.418,.049],[0,.592,.006],.035,WHITE);
  tube([0,.495,.03],[0,.537,.019],.036,carbon);
  tube([0,.593,.006],[0,.62,-.003],.022,paint);
  m.ball([0,.884,-.227],[.027,.019,.012],[1,.024,.006]);
}
function athlete(m,angle,stand){
  m.pose=true;
  const sway=sin(angle)*(.018-.058*stand);
  // Raise the pelvis above the saddle nose, forward over the cranks.
  // The heel lifts on the downstroke to leave some bend in the knee.
  const bob=.006*cos(angle*2)+stand*(.084+.009*cos(angle*2));
  const reach=stand*.142;
  const shorts=[.065,.076,.117],piping=[.142,.155,.192];
  // Cross sections follow the spine, tapering at the waist and neck.
  function body(v,r,t) {
    const x=cos(t),y=sin(t);
    return [[sway+x*r[0],v[0]+bob+y*.86*r[1],v[1]+reach*clamp((1.36-v[0])/.32)-y*.51*r[1]],
      unit([x/r[0],y*.86/r[1],-y*.51/r[1]])];
  }
  const rings=[
    [[.967,-.196],[.103,.075],shorts],[[1.018,-.184],[.168,.127],shorts],
    [[1.066,-.153],[.17,.156],shorts],[[1.099,-.096],[.146,.152],shorts],
    [[1.114,-.074],[.145,.15],carbon],[[1.165,.009],[.148,.157],[-.82,0,0]],
    [[1.177,.026],[.15,.157],WHITE],[[1.237,.118],[.162,.16],paint],
    [[1.284,.186],[.196,.157],paint],[[1.308,.237],[.22,.147],[-.86,0,0]],
    [[1.349,.292],[.174,.113],paint],[[1.386,.332],[.072,.079],carbon]
  ];
  for(let j=1;j<rings.length;j++){
    const [a,r]=rings[j-1],[b,q,col]=rings[j];
    const step=m.low?2:1;
    for(let k=0;k<20;k+=step){
      const t=k*TAU/20,u=(k+step)*TAU/20;
      const A=body(a,r,t),B=body(a,r,u),C=body(b,q,u),D=body(b,q,t);
      const side=j>=5 && (k===0||k===9||k===10||k===19);
      for(const [p,n] of [A,B,C,A,C,D])m.vertex(p,n,side?carbon:col);
    }
  }
  // A separate curved bib conforms to the back. Its texture coordinates
  // are not derived from world position, so it stays put when standing.
  if(!m.low){
    const pt=(i,j)=>{
      const [p,n]=body(...rings[j].slice(0,2),PI/2+(.5-i/6)*1.07);
      m.vertex(add(p,mul(n,.006)),n,[-2,i/6,(j-5)/3]);
    };
    for(let i=0;i<6;i++)for(let j=5;j<8;j++){
      pt(i,j);pt(i+1,j);pt(i+1,j+1);
      pt(i,j);pt(i+1,j+1);pt(i,j+1);
    }
  }
  // Stitched pockets and a two-chevron reflective panel follow the jersey.
  if(!m.low)for(const k of [2,4,6,8]){
    const a=k*TAU/20;
    m.tube(body(...rings[4].slice(0,2),a)[0],body(...rings[6].slice(0,2),a)[0],.003,.003,carbon,4);
  }
  for(const d of [-1,1])for(const j of [0,1]){
    const pt=(x,y)=>[sway+d*x,1.395+bob+y+j*.029,.041+y*1.46+j*.042];
    m.quad(pt(0,.024),pt(.065,0),pt(.065,.016),pt(0,.04),WHITE,[0,.85,-.53]);
  }
  m.tube([sway,1.32+bob,.255],[sway,1.44+bob,.348],.077,.065,skin);
  m.ball([sway,1.487+bob,.366],[.094,.123,.109],skin,10);
  m.ball([sway,1.532+bob,.329],[.103,.105,.137],carbon);
  m.ball([sway,1.573+bob,.334],[.118,.095,.168],helmet,14);
  if(!m.low){
    m.ball([sway,1.496+bob,.469],[.016,.026,.018],skin,7);
    m.ball([sway,1.457+bob,.451],[.024,.004,.008],[.34,.165,.109],6);
    m.ball([sway,1.418+bob,.39],[.078,.061,.077],[-3,0,0],10);
    m.ball([sway,1.523+bob,.448],[.103,.035,.037],[-4,0,0],12);
  }
  if(!m.low)for(let k=-2;k<=2;k++){
    const x=sway+k*.039,y=1.646+bob-k*k*.0067;
    m.ball([x,y,.317],[.011,.024,.098],carbon,6);
    m.ball([x,1.567+bob,.173+k*k*.011],[.01,.023,.017],carbon,6);
  }
  for (const d of [-1,1]){
    if(!m.low){
      m.ball([sway+d*.091,1.485+bob,.347],[.015,.028,.021],skin,6);
      m.tube([sway+d*.09,1.544+bob,.277],[sway+d*.062,1.385+bob,.39],.006,.005,carbon,4);
      m.tube([sway+d*.096,1.513+bob,.333],[sway+d*.093,1.518+bob,.449],.007,.008,WHITE,4);
    }
    const shoulder=[sway+d*.198,1.318+bob,.238],elbow=[d*(.236-.011*stand),1.041+bob*.6,.354+.03*stand],hand=[d*.199,.89,.597];
    m.ball(shoulder,[.066,.072,.079],paint,8);
    m.tube(shoulder,between(shoulder,elbow,.57),.069,.054,paint);
    m.tube(between(shoulder,elbow,.57),between(shoulder,elbow,.65),.055,.052,carbon);
    m.tube(between(shoulder,elbow,.65),elbow,.05,.038,skin);
    const fore=between(elbow,hand,.27);
    m.tube(elbow,fore,.043,.047,skin);m.tube(fore,hand,.047,.026,skin);
    m.ball(elbow,[.043,.044,.045],skin,7);
    m.tube(between(elbow,hand,.82),hand,.034,.037,carbon);
    m.ball(hand,[.04,.046,.052],carbon,7);
    if(!m.low)m.ball(add(hand,[0,.026,0]),[.034,.022,.034],paint,6);
    const hip=[sway+d*.089,1.011+bob,-.164+reach];
    const pedal=[d*.103,.277-.172*d*sin(angle),.172*d*cos(angle)];
    const down=d*sin(angle);
    const ankle=add(pedal,[0,.08-.008*down+.04*stand*max(0,down),-.078]);
    // Two equal-length links from hip to ankle, bent in the sagittal plane.
    const [,dy,dz]=sub(ankle,hip),l=hypot(dy,dz);
    const out=sqrt(max(0,.444**2-.25*l*l))/l;
    const knee=[d*.109,(hip[1]+ankle[1])*.5+out*dz,(hip[2]+ankle[2])*.5-out*dy];
    m.ball(hip,[.095,.101,.125],shorts,8);
    m.tube(hip,between(hip,knee,.42),.095,.092,shorts,10);
    m.tube(between(hip,knee,.42),between(hip,knee,.7),.092,.074,shorts,10);
    m.tube(between(hip,knee,.7),between(hip,knee,.755),.075,.072,piping,10);
    m.tube(between(hip,knee,.755),between(hip,knee,.78),.072,.071,paint,10);
    m.tube(between(hip,knee,.78),knee,.07,.053,skin,10);
    m.ball(knee,[.054,.06,.061],skin,8);
    // Muscle bellies thicken on the power stroke. Follow the same hip,
    // knee and cleat solution in both stance meshes.
    const calf=between(knee,ankle,.33),sock=between(knee,ankle,.58);
    if(!m.low){
      const flex=.5+.5*cos(angle)*d;
      m.tube(between(hip,knee,.31),between(hip,knee,.56),.092,.089+.009*flex,shorts,9);
      m.tube(between(hip,knee,.56),between(hip,knee,.699),.089+.009*flex,.074,shorts,9);
      m.ball(add(calf,[d*.003,.009,-.012]),[.052+.007*flex,.074,.052+.007*flex],skin,7);
    }
    m.tube(knee,calf,.048,.062,skin);m.tube(calf,sock,.062,.048,skin);
    m.tube(sock,ankle,.049,.033,WHITE);
    m.tube(between(knee,ankle,.61),between(knee,ankle,.66),.049,.047,carbon);
    m.tube([d*.071,.277,0],[d*.071,pedal[1],pedal[2]],.016,.011,carbon);
    if(!m.low)m.ball(pedal,[.044,.012,.039],carbon,6);
    m.ball(add(pedal,[0,.041,-.023]),[.049,.043,.128],[-1,0,2],9);
    if(m.low)continue;
    m.tube(add(pedal,[0,.043,-.038]),ankle,.037,.034,[-1,0,2],6);
    m.ball(ankle,[.042,.038,.055],[-1,0,2],7);
    m.ball(add(pedal,[0,.012,-.023]),[.046,.018,.126],carbon,7);
    m.ball(add(pedal,[0,.067,-.013]),[.044,.012,.022],piping,6);
    m.ball(add(ankle,[0,-.023,-.049]),[.032,.017,.014],carbon,6);
  }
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

// Use the display interval to detect sustained misses. A lower pixel count
// also cuts the distance at which we draw individual spokes and rider shadows.
export function frameQuality(economy=false){
  let size=1,samples=0,load=0,stable=0;
  return {sample(ms,budget,ceiling=1){
    size=min(ceiling,size);
    if(ms<=0)return size;
    load+=clamp(ms/budget,.5,4);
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

const riderLine=r=>r.pose?.line??r.lane??1.41;

// Turn within the road plane before leaning, so both wheels stay on the
// gradient. The shadow pass uses exactly the same frame as the lit rider.
export function bikeFrame({fx,fz,grade,bend},pose,speed){
  const {angle,stand,rpm,yaw=0,bank=0,curvature=0}=pose;
  const rock=(.012+.067*stand)*sin(angle)*smooth(rpm/40);
  const tilt=clamp((pose.lean??Math.atan(bend*speed*speed/9.81))+bank,-.51,.51)+rock;
  const forward=unit([fx,grade,fz]),side=unit([-fz,0,fx]),normal=cross(side,forward);
  const along=yaw?add(mul(forward,cos(yaw)),mul(side,sin(yaw))):forward;
  const right=yaw?add(mul(side,cos(yaw)),mul(forward,-sin(yaw))):side;
  const roll=add(mul(right,cos(tilt)),mul(normal,-sin(tilt)));
  const up=add(mul(normal,cos(tilt)),mul(right,sin(tilt)));
  return {basis:[...roll,...up,...along],normal,steer:Math.atan(1.01*(bend+curvature))};
}

// Third-person chase rig. Follow the rider's line without swinging the
// camera with the handlebars, even on switchbacks.
export function cameraPose(st,p,was,dt,portrait,reduced) {
  const lookahead=clamp(6+st.speed*.44,7,15);
  const look=at(travel({...st},lookahead));
  const slope=(look.y-p.y)/lookahead;
  const bank=clamp(Math.atan(p.bend*st.speed*st.speed/9.81),-.52,.52);
  const vibration=reduced?0:smooth(st.speed/5)*(.004*sin(st.s*1.4)+.002*sin(st.s*3.9));
  const rig={
    rear:portrait?4.95:4.56,high:portrait?1.98:1.92,offset:portrait?.28:.58,
    tilt:slope*.63+p.grade*.37-(portrait?.187:.155),
    bank:reduced?0:bank*.12,
    fy:(portrait?1.56:2.02)*(reduced?1:1-.085*smooth((st.speed-7)/12)),
    dx:mix(p.fx,look.fx,.09),dz:mix(p.fz,look.fz,.09),
    dir:st.dir,x:p.x,z:p.z
  };
  if(st.camera==="aerial")Object.assign(rig,{high:15,rear:12,tilt:-.91,fy:1.5,offset:0,bank:0});
  if(st.camera==="wide")Object.assign(rig,{high:3.6,rear:8,tilt:p.grade-.28,fy:1.71,offset:2.1});
  if(st.camera==="heli")Object.assign(rig,{high:21,rear:17,offset:14,fy:1.68,tilt:-.89,bank:0});
  const snap=!was || was.dir!==st.dir || reduced || dt>.5 || hypot(p.x-was.x,p.z-was.z)>10;
  if(!snap){
    for(const key of ["rear","high","offset","tilt","bank","fy","dx","dz"]){
      const rate=key==="dx"||key==="dz"?16:key==="bank"?10:7;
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

// Generate the next strip of landscape in a separate task. The renderer
// consumes transferable typed arrays, without waiting for tile construction.
function streaming(tiles,economy){
  let worker,last=-Infinity;
  const pending=new Set(),ready=new Map();
  function close(){
    worker?.terminate();worker=null;pending.clear();ready.clear();
  }
  try{
    worker=new Worker(new URL("./alpine-scene.js",import.meta.url),{type:"module",name:"alpine-landscape"});
    worker.onerror=close;
    if(indexed)worker.postMessage({course:indexed.source});
    worker.onmessage=({data})=>{
      if(data.error){close();return;}
      const {key}=data;
      pending.delete(key);
      if(!tiles.has(key)){
        ready.set(key,data);
        if(ready.size>18)ready.delete(ready.keys().next().value);
      }
    };
  }catch{close();}
  function request(key,x,z){
    if(!worker||ready.has(key)||pending.has(key)||tiles.has(key)||pending.size>=12)return;
    pending.add(key);
    worker.postMessage({key,x,z,economy});
  }
  function prime(st,now,distance,p){
    if(!worker||now-last<300)return;
    last=now;
    if(distance>385)request("hills",p.x,p.z);
    const q=at(travel({...st},max(65,st.speed*5)));
    const cx=floor(q.x/tileSize),cz=floor(q.z/tileSize);
    for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
      if(q.fx*i+q.fz*j< -1.35)continue;
      request(id(cx+i,cz+j),cx+i,cz+j);
    }
  }
  return {prime,close,take(key){
    const tile=ready.get(key);ready.delete(key);return tile;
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

const visors=[[.048,.142,.207],[.78,.243,.026],[.074,.082,.104]];
function pigment(hex,fallback){
  if(typeof hex!=="string"||!/^#[a-f0-9]{6}$/i.test(hex))return fallback;
  const n=parseInt(hex.slice(1),16);
  return [(n>>16)/255,((n>>8)&255)/255,(n&255)/255];
}

function renderer(canvas,atlasBytes,studio=false){
  const gl=canvas.getContext("webgl2",{antialias:true,alpha:studio,stencil:true,powerPreference:"high-performance"});
  if(!gl)throw Error("3D needs WebGL 2.");
  if(!studio)indexRoads();
  const [maxWidth,maxHeight]=gl.getParameter(gl.MAX_VIEWPORT_DIMS);
  const maxBuffer=gl.getParameter(gl.MAX_RENDERBUFFER_SIZE);
  // A software rasteriser can block compositing even in a worker. Keep the
  // terrain and physics identical, with a coarser mesh and smaller buffer.
  const info=gl.getExtension("WEBGL_debug_renderer_info");
  const economy=!!info && /swiftshader|llvmpipe|softpipe|software rasterizer/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
  const program=makeProgram(gl,vertex,economy?fragment.replace("#version 300 es","#version 300 es\n#define SOFTWARE"):fragment);
  gl.useProgram(program);
  const uniform=name=>gl.getUniformLocation(program,name);
  const camera=["eye","forward","right","up","lens","time"].map(uniform);
  const transport=uniform("transport"),headlamp=uniform("headlamp");
  gl.uniform1i(uniform("grain"),0);gl.uniform1i(uniform("forest"),1);
  gl.uniform1i(uniform("ridge"),3);
  const tex=studio?[]:textures(gl,economy,atlasBytes);
  const sun=studio?null:sunlight(gl,program,economy);
  const put=mesh=>{
    const obj={buffer:gl.createBuffer()};
    gl.bindBuffer(gl.ARRAY_BUFFER,obj.buffer);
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
  // One bike and a small set of shared poses. The GPU interpolates the
  // joints and applies each rider's kit, steering, lean and road pitch.
  const controls=Object.fromEntries(["fit","trim","shades","bib","drive","seaAir","chassis","spraySpeed","shelter","opacity","season","front","detailLevel","origin","jersey","shoe","paint","equipment","weather","downwind","kitIndex","complexion","helmet","roadNormal","basis","phase","tuck","action","shifting","flutter","spin","steer","actor","castShadow"]
    .map(name=>[name,uniform(name)]));
  const count=16;
  const models=[false,true].map(low=>{
    const frame=new Mesh(true,low);bicycle(frame);
    const bike=put(frame),poses=[];
    function pose(i){
      if(!poses[i]){
        const seated=new Mesh(true,low),raised=new Mesh(true,low);
        athlete(seated,i*TAU/count,0);athlete(raised,i*TAU/count,1);
        for(let k=0;k<seated.data.length;k+=12){
          for(let q=0;q<3;q++)seated.data[k+9+q]=raised.data[k+q]-seated.data[k+q];
        }
        poses[i]=put(seated);
      }
      return poses[i];
    }
    return {bike,poses,pose};
  });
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
  function actor({r,p,lane,kit,tuck,depth,fine},time,detail,reduced){
    const {bike,pose}=models[Number(detail===0||depth>0&&!fine)];
    const {angle,stand,spin}=r.pose;
    const {basis,normal,steer}=bikeFrame(p,r.pose,r.speed);
    const foot=pointAt(p,roadLift(r.edge)+.006,lane);
    if(!studio)fitJunction(foot);
    const wheel=spin;
    const phase=(angle/TAU%1+1)%1*count;
    gl.uniform3fv(controls.origin,foot);gl.uniform3fv(controls.roadNormal,normal);
    gl.uniformMatrix3fv(controls.basis,false,basis);
    const [,skin=kit%complexions.length,pattern=kit,frame=0,tint=kit,rim=0,helmet=kit%3,shoe=0]=r.outfit||[];
    const style=r.style||{},trim=pigment(style.secondary,null);
    const jersey=pigment(style.primary,kits[kit]||kits[0]),gear=[WHITE,carbon,jersey];
    gl.uniform4f(controls.trim,...(trim||carbon),Number(!!trim));
    gl.uniform3f(controls.fit,[0,-.1,.15][style.build]||0,[0,.12,-.065][style.face]||0,
      style.beard===1||style.beard===2?style.beard:0);
    gl.uniform1i(controls.bib,Number.isInteger(style.number)?clamp(style.number,0,999):0);
    gl.uniform3fv(controls.shades,visors[style.glasses]||visors[0]);
    gl.uniform3f(controls.drive,cos(angle),sin(angle),angle*48/TAU);
    gl.uniform3fv(controls.jersey,jersey);gl.uniform1f(controls.kitIndex,pattern);
    gl.uniform3fv(controls.complexion,complexions[skin]||complexions[0]);
    gl.uniform3fv(controls.helmet,gear[helmet]||WHITE);gl.uniform3fv(controls.shoe,gear[shoe]||WHITE);
    gl.uniform3fv(controls.paint,kits[tint]||jersey);gl.uniform2f(controls.equipment,frame,rim);
    gl.uniform2f(controls.spin,cos(wheel),sin(wheel));
    gl.uniform2f(controls.steer,cos(steer),sin(steer));
    const look=clamp(p.bend*r.speed*1.8,-.36,.36)+.031*sin(time*1.39+kit);
    gl.uniform1f(controls.shifting,r.pose.shift||0);
    gl.uniform2fv(controls.chassis,suspension(r,frame,reduced));
    gl.uniform1f(controls.flutter,reduced?0:Math.min(1,r.speed/12));
    const inhale=reduced?0:(.004+.006*(r.pose.load??0))*sin(r.pose.breath??time*2.9+kit);
    gl.uniform3f(controls.action,stand,look,inhale);
    gl.uniform1f(controls.tuck,(tuck-.055*r.pose.tuck)*(1-stand));
    gl.uniform1i(controls.actor,1);
    draw(bike);
    gl.uniform1i(controls.actor,2);
    gl.uniform1f(controls.phase,phase-floor(phase));
    gl.bindBuffer(gl.ARRAY_BUFFER,pose((floor(phase)+1)%count).buffer);
    for(let i=4;i<6;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,48,12*(i-4));}
    gl.enableVertexAttribArray(6);gl.vertexAttribPointer(6,3,gl.FLOAT,false,48,36);
    draw(pose(floor(phase)));
    for(let i=4;i<=6;i++)gl.disableVertexAttribArray(i);
  }
  function draw(obj,sceneryOnly=false) {
    if(!obj.count)return;
    gl.bindBuffer(gl.ARRAY_BUFFER,obj.buffer);
    for(let i=0;i<4;i++){ gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,48,12*i); }
    if(obj.index && !sceneryOnly){
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,obj.index);
      gl.drawElements(gl.TRIANGLES,obj.indices,gl.UNSIGNED_SHORT,0);
    }
    const start=obj.offset||0;
    if(obj.count>start)gl.drawArrays(gl.TRIANGLES,start,obj.count-start);
  }
  const drop=o=>{gl.deleteBuffer(o.buffer);if(o.index)gl.deleteBuffer(o.index);};
  function disposeModels(){
    for(const t of tex)gl.deleteTexture(t);
    for(const model of models)for(const b of [...model.poses,model.bike])if(b)drop(b);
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
    return {destroy(){drop(shadow);disposeModels();},update(kit,style,degrees=35){
      const dpi=min(2,globalThis.devicePixelRatio||1);
      const w=min(1600,Math.round(canvas.clientWidth*dpi)),h=min(960,Math.round(canvas.clientHeight*dpi));
      if(!w||!h||gl.isContextLost())return;
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      const a=degrees*PI/180,eye=[sin(a)*3.3,1.34,cos(a)*3.3];
      const forward=unit(sub([0,.87,-.03],eye)),right=unit(cross(forward,UP));
      for(const [k,v] of [eye,forward,right,cross(right,forward)].entries())gl.uniform3fv(camera[k],v);
      const fy=min(3.14,3.05*w/h);
      gl.uniform2f(camera[4],fy*h/w,fy);
      gl.uniform3fv(uniform("light"),unit([sin(a+.64),1.2,cos(a+.64)]));
      gl.uniform1i(controls.actor,0);
      gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);draw(shadow);gl.depthMask(true);gl.disable(gl.BLEND);
      actor({p,r:{edge:0,speed:0,s:0,outfit:kit,pose,style},kit:kit[0],tuck:0,lane:0,depth:0},0,1,true);
    }};
  }
  const car=put(passingVehicle()),spray=put(droplets());
  const sky=new Mesh();sky.quad([-1,-1,0],[-1,1,0],[1,1,0],[1,-1,0],WHITE,UP,1);
  const backdrop=put(sky),tiles=new Map();
  const quality=frameQuality(economy);
  // Give a visible rider priority over an almost-equidistant newcomer.
  // Separate enter/leave thresholds avoid flipping meshes mid-stroke.
  const retained=new Map();
  let warm=0,pressure=0;
  let stream;
  let hills,origin,fence,markers=[],previous=0,rig;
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
    const level=setting==="performance"?0:setting==="balanced"?1:setting==="ultra"?3:2;
    const requested=[1080,1440,2160,2880,3384,4320].includes(st.pixels)?st.pixels:0;
    const target=requested?requested*requested*16/9:[720000,1120000,1680000,3686400][level]*(budget<10&&setting==="auto"?.78:1);
    const base=min(dpi*(level===3&&!requested?1.33:1),2,sqrt((economy?level===0?100000:141000:target)/pixels));
    const cap=!requested&&!economy && w>=880 && h>520 && w>h && setting==="auto" ? min(dpi,1.7,sqrt(3686400/pixels)) : base;
    gl.uniform1f(controls.opacity,1);
    gl.uniform1f(controls.detailLevel,economy?0:level);
    gl.uniform1f(controls.season,{autumn:1,winter:2,spring:3}[st.season]||0);
    gl.uniform1f(controls.front,st.conditions?.front||0);
    gl.uniform1f(controls.shelter,portal(st.edge,st.s));
    const seaAir=st.edge===29?smooth(min(st.s,roads[29].length-st.s)/140):0;
    gl.uniform1f(controls.seaAir,seaAir);
    const scale=quality.sample(elapsed,budget,cap/base);
    const detail=economy||level===0?5:level===1?6:scale<.69?5.5:scale<.88?6.8:9.5;
    // Respect the actual GPU limits even on wide, high-DPI and tiled displays.
    const ratio=min(base*scale,min(maxWidth,maxBuffer)/w,min(maxHeight,maxBuffer)/h);
    if(canvas.width!==floor(w*ratio)||canvas.height!==floor(h*ratio)){
      canvas.width=floor(w*ratio);canvas.height=floor(h*ratio);
    }
    previous=now;
    gl.viewport(0,0,canvas.width,canvas.height);
    const p=at(st);
    const frame=cameraPose(st,p,rig,elapsed/1000,w<h,reduced);
    rig=frame.rig;
    const {eye,forward,right,up,fy}=frame,fx=fy*h/w;
    const time=reduced?0:now/1000;
    // Local pedalling follows monotonic frame time. Scenery uses a shared
    // epoch, so a late joiner sees the same vehicles, boats and cable cars.
    const epoch=reduced?0:Date.now()/1000;
    gl.uniform1f(transport,epoch%2640);
    const lamp=pointAt(p,.92,riderLine(st));
    gl.uniform4f(headlamp,lamp[0],lamp[2],p.fx,p.fz);
    for(const [k,v] of [eye,forward,right,up].entries())gl.uniform3fv(camera[k],v);
    const weather=st.conditions||{},wind=windFlow(weather);
    // A windsock stretches out at about 15 knots. Bound the visual load
    // independently of drag so even extreme forecasts cannot distort plants.
    gl.uniform4f(controls.weather,weather.wet||0,weather.mist||0,weather.snow?weather.wet:0,min(1,wind.speed/7.72));
    gl.uniform2f(controls.downwind,wind.dx,wind.dz);
    gl.uniform2f(camera[4],fx,fy);gl.uniform1f(camera[5],time);
    const moved=origin?hypot(eye[0]-origin[0],eye[2]-origin[2]):0;
    if(!origin || moved>620){
      const prepared=stream?.take("hills");
      const valid=prepared && hypot(p.x-prepared.x,p.z-prepared.z)<375;
      origin=valid?[prepared.x,0,prepared.z]:eye;
      if(hills)drop(hills);
      const geometry=valid?prepared.m:distant(p.x,p.z,economy);
      gl.activeTexture(gl.TEXTURE3);
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,256,1,gl.RG,gl.UNSIGNED_BYTE,geometry.ridge);
      hills=put(geometry);
    }
    const tx=floor(p.x/tileSize),tz=floor(p.z/tileSize);
    for(const [key,t] of tiles)if(abs(t.x-tx)>2 || abs(t.z-tz)>2){
      drop(t.mesh);drop(t.shadow);drop(t.grass);tiles.delete(key);
    }
    const visible=[];
    for(let x=tx-2;x<=tx+2;x++)for(let z=tz-2;z<=tz+2;z++){
      const dx=(x+.5)*tileSize-p.x,dz=(z+.5)*tileSize-p.z;
      const along=dx*forward[0]+dz*forward[2],across=dx*right[0]+dz*right[2];
      if(along< -126 || abs(across)>max(0,along)/fx+180)continue;
      const key=id(x,z);
      if(!tiles.has(key)){
        const tile=stream?.take(key) || terrainTile(x,z,economy);
        tiles.set(key,{x,z,cx:(x+.5)*tileSize,cz:(z+.5)*tileSize,mesh:put(tile.m),shadow:put(tile.shadow),grass:put(tile.grass)});
      }
      visible.push(tiles.get(key));
    }
    sun.update(p,lightMode,visible,t=>draw(t.mesh,true));
    gl.clear(gl.DEPTH_BUFFER_BIT|gl.STENCIL_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    for(const t of visible){
      draw(t.mesh);
      const dx=max(0,abs(t.cx-p.x)-tileSize*.5),dz=max(0,abs(t.cz-p.z)-tileSize*.5);
      if(dx*dx+dz*dz<(economy?1600:4900))draw(t.grass);
    }
    draw(hills);
    draw(backdrop);
    const people=[],labels=[];
    const tuck=position==="drops"?-.115:position==="tops"?.113:0;
    people.push({r:st,p,lane:riderLine(st),kit:st.outfit?.[0]??st.kit??0,tuck,depth:0});
    for(const other of riders){
      const q=at(other),lane=riderLine(other),world=pointAt(q,2.12,lane),v=sub(world,eye);
      const dot=b=>v[0]*b[0]+v[1]*b[1]+v[2]*b[2],depth=dot(forward);
      // A rider dropping behind must not pass through the chase lens.
      if(depth<frame.rig.rear-1.48 || depth>145 || abs(dot(right)*fx)>depth+2)continue;
      const opacity=(other.opacity??1)*smooth((depth-frame.rig.rear+1.48)/1.15)*smooth((145-depth)/18);
      if(opacity<.01)continue;
      const label=opacity>.5&&other.label && depth<62?{x:.5+.5*fx*dot(right)/depth,y:.5-.5*fy*dot(up)/depth,text:other.label}:null;
      const known=retained.get(other.id);
      const fine=!economy&&depth<(known?.fine?detail+1.8:detail-.6);
      people.push({r:other,p:q,lane,kit:other.kit,tuck:0,depth,label,opacity,fine,priority:depth-(known?2.8:0)});
    }
    pressure=clamp(pressure+(scale<.62?1:scale>.76?-1:0),0,42);
    const limit=economy?8:pressure>=36?13:level===0?16:22;
    people.sort((a,b)=>(a.priority??-10)-(b.priority??-10));
    people.length=min(people.length,limit);
    retained.clear();
    for(const a of people){
      if(a.r.id)retained.set(a.r.id,{fine:a.fine});
      if(a.label)labels.push(a.label);
    }
    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    for(const t of visible)draw(t.shadow);
    gl.enable(gl.STENCIL_TEST);gl.stencilFunc(gl.EQUAL,0,255);gl.stencilOp(gl.KEEP,gl.KEEP,gl.INCR);
    gl.uniform1i(controls.castShadow,1);
    const vehicleRow=reduced?null:traffic(st,epoch);
    if(vehicleRow&&vehicleRow.fade>.5)vehicle(vehicleRow,true);
    for(const a of people)if(a.depth<detail*2.6&&(a.opacity??1)>.5)actor(a,time,0,reduced);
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
    if(!reduced&&weather.wet>.05&&!weather.snow){
      gl.enable(gl.BLEND);gl.depthMask(false);
      gl.uniform1i(controls.actor,4);
      for(const {r,p,lane,depth,opacity=1} of people){
        if(depth>(economy?7:17)||r.speed<2||portal(r.edge,r.s)>.5)continue;
        gl.uniform3fv(controls.origin,pointAt(p,.12,lane));
        gl.uniformMatrix3fv(controls.basis,false,bikeFrame(p,r.pose,r.speed).basis);
        gl.uniform1f(controls.spraySpeed,min(1,r.speed/17));
        gl.uniform1f(controls.opacity,opacity);
        draw(spray);
      }
      gl.depthMask(true);gl.disable(gl.BLEND);
    }
    gl.uniform1i(controls.actor,0);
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
    if(elapsed){
      stream??=streaming(tiles,economy);
      stream.prime(st,now,moved,p);
    }
    // WKWebView uses this renderer directly. Spread spare pose uploads over
    // quiet frames to keep the first cadence changes off the critical path.
    if(!economy&&warm<count*2&&elapsed&&elapsed<budget*1.12){
      models[warm%2].pose(floor(warm/2));warm++;
    }
    markers=labels;return labels;
  }
  function destroy(){
    stream?.close();sun.destroy();
    if(fence)gl.deleteSync(fence);
    for(const t of tiles.values()){drop(t.mesh);drop(t.shadow);drop(t.grass);}
    tiles.clear();
    if(hills)drop(hills);
    drop(backdrop);drop(car);drop(spray);
    if(indexed){cells.clear();indexed=null;}
    disposeModels();
  }
  return {render,destroy,get fps(){return fps;}};
}

export function garageView(canvas,kit,style={},angle=35){
  let studio,observer,closed=false,frame;
  function draw(){
    if(!closed)studio.update(kit,style,angle);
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
    return {destroy,update(next,custom={},yaw=angle){
      if(closed)return;
      kit=next;style=custom;angle=yaw;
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
      else if(data.canvas||data.course){installCourse(data.course);if(data.canvas)scene=renderer(data.canvas,data.atlasBytes);}
      else self.postMessage({labels:scene.render(...data),fps:scene.fps});
    }catch(error){self.postMessage({error:error.message});}
  };
}

export function createScene(canvas,atlasBytes,replace){
  if(!canvas.transferControlToOffscreen || typeof Worker==="undefined")return renderer(canvas,atlasBytes);
  let worker,local,failed=false,pending=false,labels=null,fps=0,sent=0,closed=false;
  // Never build a queue of unpresented frames. A wedged worker must still
  // hand control back to WebGL on the main thread or the course map.
  const waiting=()=>pending&&!failed&&performance.now()-sent<12000;
  try{
    worker=new Worker(new URL("./alpine-scene.js",import.meta.url),{type:"module"});
    const offscreen=canvas.transferControlToOffscreen();
    worker.onmessage=({data})=>{
      if(closed||local)return;
      if(data.error)failed=true;
      else {labels=data.labels;fps=data.fps;}
      pending=false;
    };
    worker.onerror=()=>{if(!closed&&!local)failed=true;};
    worker.onmessageerror=worker.onerror;
    worker.postMessage({canvas:offscreen,atlasBytes,course:roads[IMPORTED]?.source},[offscreen]);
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
        local=renderer(fresh,atlasBytes);
      }
      if(local)return local.render(...args);
      if(!pending){
        pending=true;sent=performance.now();
        worker.postMessage([...args,canvas.clientWidth,canvas.clientHeight,window.devicePixelRatio||1]);
      }
      return labels;
    },
    get fps(){return local?.fps||fps;},
    destroy(){if(closed)return;closed=true;worker?.terminate();local?.destroy();}
  };
}
