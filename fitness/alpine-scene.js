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
  // Purpose-built summit roads have their own refuges. A random town
  // above the tree line would also intersect the refuge terrace.
  const housing=indexed?.source?.key?0:62;
  const refuge=!housing&&indexed.peak>950?at({edge:IMPORTED,s:indexed.climb-385,dir:1}):null;
  for(let i=0;i<housing;i++){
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
    if(refuge&&hypot(x-refuge.x,z-refuge.z)<25)continue;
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
// -2 carries bib coordinates, -3 is facial hair, -4 is the visor, -5 hair.
const carbon=[.052,.062,.089],alloy=[.566,.612,.655],skin=[-1,1,0],paint=[-1,0,0],helmet=[-1,0,1];
const kits=[[1,.256,.058],[.064,.718,.697],[.52,.32,.92],[.957,.742,.133],[.12,.502,1],[.956,.18,.366],
  [.124,.147,.205],[.84,.96,.14],[.891,.925,.994],[.031,.57,.853]];
const rgb=col=>"rgb("+col.map(v=>Math.round(v*255)).join(",")+")";
const swatches=kits.map(rgb);
export const kitColour=kit=>swatches[kit]||swatches[0];
const complexions=[[.805,.514,.323],[.433,.229,.135],[.858,.618,.472],[.636,.359,.212],[.302,.156,.109],[.73,.473,.264]];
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
function hinge(out,i,a,b,length,lower,pole,build){
  // The elbow or knee lies on the circle where the limb spheres meet.
  // Project its bend direction into that plane before solving both links.
  const span=sub(b,a),l=max(.001,hypot(...span)),axis=mul(span,1/l);
  const plane=unit(cross(axis,pole)),bend=cross(plane,axis);
  const along=(length*length-lower*lower+l*l)/(2*l);
  const joint=add(a,add(mul(axis,along),mul(bend,sqrt(max(0,length*length-along*along)))));
  const link=(k,base,tip,rest)=>{
    const y=mul(sub(base,tip),1/rest),z=unit(cross(across,y));
    bone(out,k,base,mul(unit(cross(y,z)),build),y,mul(z,build));
  };
  link(i,a,joint,.31);
  link(i+1,joint,b,.29);
}
function equipmentFit(style,frame,out){
  const height=style.stature===1?-.043:style.stature===2?.048:0;
  out[0]=height+(style.saddle===1?-.02:style.saddle===2?.02:0);
  out[1]=(style.geometry===1?-.027:style.geometry===2?.026:0)+height*.34;
  out[2]=style.bars===1?.9:style.bars===2?1.1:1;
  out[3]=(frame===6?.043:frame===4?.024:frame===3?-.025:0)+height*.44;
  return height;
}
const eventPhase=(clock,start,rise,hold)=>smooth((clock-start)/rise)*smooth((start+rise*2+hold-clock)/rise);
const bottleOrigin=[0,.555,.085];
// Use the same coordinates for the studio and the moving rider. All arm
// targets live in the bar frame and cleats are always fixed to the crank.
export function cyclingRig(pose,style={},frame=0,{time=0,kit=0,tuck=0,look=0,steer=0,reduced=false,speed=0}={},
  out=new Float32Array(15*16),cockpit=new Float32Array(4)){
  const height=equipmentFit(style,frame,cockpit),[seat,reach,width,rise]=cockpit;
  const size=1+height*.85,build=style.build===1?.91:style.build===2?1.115:1;
  const {angle,stand,rpm,fatigue=0,load=0}=pose,drive=smooth(rpm/40);
  const relax=reduced?0:(1-smooth(stand))*(1-smooth((load-.5)*3))*
    (1-smooth(abs(look)*5))*(1-smooth((speed-10)/3))*smooth(speed/3);
  const clock=(time+kit*37.1)%164,signal=reduced?0:pose.signal||0;
  const idle=relax*(1-smooth(abs(signal)*4));
  const adjust=idle*eventPhase(clock,37,.72,.44),stretch=idle*eventPhase(clock,130,1.3,1.2);
  // Even mid-gesture, only move the bottle once the hand has arrived.
  const collect=smooth(idle*1.6)*eventPhase(clock,79,.94,3.82);
  const drink=smooth((idle-.65)/.28)*eventPhase(clock,80,1.17,1.4);
  const check=idle*eventPhase(clock,15,.7,.69);
  const dip=collect*(1-drink);
  const pulse=reduced?0:sin(pose.breath??time*2.9+kit)*(.003+.007*load);
  const sway=sin(angle)*drive*(.009-.063*stand)*(1+.24*fatigue);
  const lift=cos(angle*2)*drive*(.003+.007*stand)+stand*.083;
  const pelvis=[sway,1.016+seat+lift,-.164+.145*stand];
  const tt=frame===3?(1-stand):0;
  const pitch=.91-1.84*tuck+.095*(pose.tuck||0)*(1-stand)+.17*tt-.066*stretch+
    .115*stand-.05*(frame===6?1:0)+fatigue*.067-pulse+.009*sin(angle*2)*drive;
  const lean=mix(pitch,1.31,dip);
  const sy=[0,cos(lean),sin(lean)],sz=[0,-sy[2],sy[1]];
  const spine=mul(sy,size),post=(y,z)=>add(pelvis,add(mul(spine,y),mul(sz,z)));
  bone(out,0,pelvis,[build,0,0],spine,mul(sz,build+pulse*2));
  const face=add(post(.612,-.046),[0,.074,.055]);
  const heading=look+(reduced?0:.74*(pose.glance||0));
  const nod=.085+check*.32+(fatigue*.14)-drink*.205;
  const x=[cos(heading),0,-sin(heading)],fwd=[-x[2],0,x[0]];
  const up=add(mul(UP,cos(nod)),mul(fwd,sin(nod))),front=cross(x,up);
  bone(out,1,face,x,up,front);
  const cheek=add(face,add(mul(front,.101),mul(up,-.052)));
  const tip=1.95*drink,axis=[-.19*sin(tip),cos(tip),-sin(tip)*.982];
  // Lift the bottle away from its cage before tilting it to the mouth.
  const flask=between(bottleOrigin,sub(cheek,mul(axis,.11)),drink);
  flask[0]+=.182*sin(PI*drink);
  const glassX=unit(cross(axis,[0,sin(tip),cos(tip)]));
  bone(out,14,flask,glassX,axis,cross(glassX,axis));
  for(let i=2,d=-1;i<=8;i+=6,d+=2){
    const shoulder=add(post(.492,-.015),[d*.176*build,d>0?-.03*dip:0,0]);
    const drops=smooth(-tuck/.112)*(1-tt),tops=smooth(tuck/.112)*(1-tt);
    const gripX=d*mix(width*(.201-.078*tops+.01*drops),.058,tt);
    const gripZ=reach+mix(.60-.08*tops-.048*drops,.701,tt);
    let hand=[cos(steer)*gripX+sin(steer)*(gripZ-.42),
      rise+mix(.89-.136*drops,.932,tt),.42+cos(steer)*(gripZ-.42)-sin(steer)*gripX];
    if(d>0){
      hand=between(hand,add(face,add(mul(x,.108),mul(front,.078))),adjust);
      hand=between(hand,add(flask,mul(axis,.061)),collect);
    }
    const wave=max(0,d*signal),hazard=pose.hazard||0;
    hand=between(hand,add(shoulder,[d*(.58-.26*hazard),-.131-.36*hazard,.035]),wave);
    const pole=[d*(.26+.19*stand+.28*wave),-.75,-.82];
    hinge(out,i,shoulder,hand,.315*size,.311*size,pole,build);
    const twist=d*wave*1.46+tops*1.57*d+steer;
    const gripAxis=[cos(twist),0,-sin(twist)];
    bone(out,i+2,hand,gripAxis,UP,cross(gripAxis,UP));
    const hip=add(pelvis,[d*.083*build,0,0]);
    const pedal=[d*.103,.277-.172*d*sin(angle),.172*d*cos(angle)];
    const toe=.06+.072*drive*d*sin(angle)+.27*stand;
    const bootY=[0,cos(toe),sin(toe)],bootZ=[0,-bootY[2],bootY[1]];
    const ankle=add(pedal,add(mul(bootY,.087),mul(bootZ,-.094)));
    const leg=.442+.5*height;
    hinge(out,i+3,hip,ankle,leg,leg,[d*.062,0,1],build);
    bone(out,i+5,pedal,across,bootY,bootZ);
  }
  return out;
}

function bicycle(m) {
  const rear=[0,.342,-.428],front=[0,.342,.582],bb=[0,.277,0],seat=[0,.949,-.206],head=[0,.83,.425],fork=[0,.666,.46];
  const tube=(a,b,r,color=paint)=>m.tube(a,b,r,r,color,6);
  const dark=[.031,.036,.051],rubber=[.026,.027,.038];
  let first=0;
  const group=(kind,x=0,y=0)=>{
    for(let i=first;i<m.data.length;i+=12){m.data[i+9]=x;m.data[i+10]=y;m.data[i+11]=kind;}
    first=m.data.length;
  };
  // Cambered foil cross-section. Bake the tube centre line into st.xy
  // so narrower climbers and deeper aero frames share the same buffers.
  const foil=(a,b,r,s,c=paint)=>{
    const along=unit(sub(b,a)),facing=unit(cross(across,along)),side=cross(along,facing);
    const steps=m.low?4:10;
    for(let i=0;i<=steps;i++){
      const t=TAU*i/steps;
      const q=add(mul(side,.7*cos(t)),mul(facing,sin(t)*(1-.18*cos(t)**2)));
      const n=unit(add(mul(side,cos(t)/.7),mul(facing,sin(t))));
      const k=m.data.length/12;
      for(const [p,w] of [[a,r],[b,s]])m.data.push(...add(p,mul(q,w)),...n,...c,p[1],p[2],53);
      if(i)m.index.push(k-2,k-1,k+1,k-2,k+1,k);
    }
    first=m.data.length;
  };
  for(const [,h,z] of [rear,front]){
    const sides=m.low?20:48;
    const p=(j,r,x=0)=>[x,h+r*cos(j*TAU/sides),z+r*sin(j*TAU/sides)];
    for(let i=0;i<sides;i++){
      if(m.low){
        m.quad(p(i,.344,-.015),p(i+1,.344,-.015),p(i+1,.344,.015),p(i,.344,.015),rubber,
          [0,cos(i*TAU/sides),sin(i*TAU/sides)]);
        m.quad(p(i,.342),p(i+1,.342),p(i+1,.294),p(i,.294),carbon,[1,0,0]);
        continue;
      }
      for(const d of [-1,1]){
        const side=d*.012;
        m.quad(p(i,.335,side),p(i+1,.335,side),p(i+1,.294),p(i,.294),
          i%24<2?[.34,.37,.44]:carbon,unit([d,-.35*cos(i*TAU/sides),-.35*sin(i*TAU/sides)]));
        m.quad(p(i,.336,side),p(i+1,.336,side),p(i+1,.328,side),p(i,.328,side),[.701,.477,.243],[d,0,0]);
      }
      m.tube(p(i,.331),p(i+1,.331),.014,.014,rubber,6);
      if(i%2===0){
        const x=i%4?.03:-.03;
        m.tube(p(i+(i%8<4?6:-6),.019,x),p(i,.314),.0011,.0009,alloy,3);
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
      tube(p(3,.275),p(3,.301),.0023,alloy);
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
    foil(back,[d*.015,.737,-.15],.009,.014);
    foil(back,[d*.057,.303,-.19],.012,.017,carbon);
    foil([d*.057,.303,-.19],bb,.017,.021);
    foil(add(front,[d*.043,0,0]),[d*.022,.662,.46],.013,.025);
  }
  foil(bb,[0,.838,-.172],.032,.022);
  foil(bb,fork,.042,.033);
  foil(fork,head,.03,.028);
  foil([0,.828,-.18],head,.018,.025);
  foil([0,.825,.321],head,.023,.026,WHITE);
  // Seal the mitred tube joints with rounded weld beads.
  if(!m.low)for(const joint of [bb,head,fork,[0,.827,-.173]])m.ball(joint,[.024,.03,.027],paint,8);
  group(0);
  tube([0,.829,-.172],seat,.016,carbon);
  tube([0,.815,-.171],[0,.846,-.178],.021,dark);
  m.ball(seat,[.071,.021,.111],carbon);
  m.ball([0,.946,-.096],[.028,.017,.075],carbon);
  if(!m.low){
    for(const d of [-1,1]){
      tube([d*.021,.895,-.195],[d*.038,.933,-.261],.004,alloy);
      tube([d*.021,.895,-.195],[d*.018,.936,-.093],.004,alloy);
    }
    m.ball([0,.89,-.243],[.046,.037,.071],dark);
    tube([-.034,.894,-.288],[.034,.894,-.288],.007,alloy);
    tube([0,.875,-.284],[0,.875,-.31],.013,carbon);
    m.ball([0,.874,-.311],[.023,.014,.016],[1,.024,.006]);
  }
  group(50);
  tube([0,.812,.429],[0,.865,.42],.02,dark);
  tube([0,.86,.42],[0,.87,.52],.018,carbon);
  for(const d of [-1,1]){
    if(m.low){
      tube([0,.87,.52],[d*.198,.87,.54],.019,carbon);
      tube([d*.198,.87,.54],[d*.2,.91,.625],.022,carbon);
      tube([d*.2,.91,.625],[d*.2,.753,.601],.017,carbon);
      continue;
    }
    const bar=[[0,.87,.52],[.169,.87,.52],[.198,.864,.542],[.202,.867,.605],[.202,.85,.631],
      [.204,.81,.639],[.208,.775,.626],[.211,.75,.586],[.212,.743,.497]];
    let prev;
    for(const [x,y,z] of bar){
      const pt=[x*d,y,z];
      if(prev)tube(prev,pt,.016,carbon);
      prev=pt;
    }
    for(let k=0;k<9;k++){
      const z=.501+.009*k;
      tube([d*.212,.743,z],[d*.212,.743,z+.002],.0166,dark);
    }
    m.tube([.202*d,.85,.606],[.202*d,.934,.633],.021,.014,carbon);
    tube([.202*d,.905,.649],[.202*d,.8,.679],.008,alloy);
    tube([.202*d,.8,.679],[.202*d,.76,.665],.006,carbon);
    for(const [a,b] of [[[.192,.866,.583],[.107,.749,.574]],[[.107,.749,.574],[0,.752,.445]]])
      tube([a[0]*d,a[1],a[2]],[b[0]*d,b[1],b[2]],.0026,dark);
  }
  if(!m.low){
    tube([0,.877,.523],[0,.887,.598],.009,carbon);
    m.ball([0,.89,.593],[.035,.012,.052],carbon,8);
    m.quad([-.025,.901,.557],[-.025,.904,.626],[.025,.904,.626],[.025,.901,.557],[.311,.528,.586],UP);
  }
  group(51);
  if(!m.low)for(const d of [-1,1]){
    tube([.058*d,.874,.52],[.058*d,.9,.686],.015,carbon);
    tube([.058*d,.9,.686],[.058*d,.961,.722],.014,carbon);
    m.ball([.085*d,.889,.493],[.041,.018,.055],carbon,6);
  }
  group(52);
  // The crank axle, pedals and chainring are part of the bike, even in
  // the workshop with the athlete hidden. Both pedals follow the same
  // spindle origins as the rig and stay level under the cleats.
  for(const d of [-1,1]){
    m.tube([d*.071,.277,0],[d*.071,.277,d*.172],.016,.011,carbon);
    tube([d*.071,.277,d*.172],[d*.105,.277,d*.172],.007,alloy);
    m.ball([d*.103,.277,d*.172],[.025,.008,.009],carbon,6);
  }
  if(!m.low)for(let i=0;i<5;i++){
    const a=i*TAU/5;
    tube([.055,.277,0],[.055,.277+.091*sin(a),.091*cos(a)],.01,carbon);
    if(!m.low)m.ball([.062,.277+.08*sin(a),.08*cos(a)],[.005,.005,.005],alloy,6);
  }
  // Rings with actual open centres and a toothed profile.
  const ring=(x,y,z,r,sides,c)=>{
    const p=(i,w)=>[x,y+w*cos(TAU*i/sides),z+w*sin(TAU*i/sides)];
    for(let i=0;i<sides;i++){
      const next=(i+1)%sides;
      m.quad(p(i,r-(i%2)*.0025),p(next,r-(next%2)*.0025),p(next,r*.82),p(i,r*.82),c,across);
    }
  };
  ring(.056,.277,0,.097,m.low?16:96,alloy);
  if(!m.low)ring(.05,.277,0,.068,60,carbon);
  group(35);
  if(m.low){
    tube([.049,.277,0],[.051,.342,-.428],.017,carbon);
    return;
  }
  for(let k=0;k<12;k++)ring(.025+k*.0033,.342,-.428,.068-.004*k,68-4*k,k%2?alloy:[.33,.344,.372]);
  group(37);
  tube([.056,.374,0],[.025,.41,-.428],.004,alloy);
  tube([.056,.18,0],[.025,.172,-.399],.004,alloy);
  tube([.025,.172,-.399],[.025,.271,-.462],.004,alloy);
  group(36);
  tube([.025,.184,-.395],[.025,.278,-.46],.009,carbon);
  tube([.025,.278,-.46],[.057,.342,-.428],.012,carbon);
  for(const p of [[.025,.187,-.399],[.025,.27,-.459]])m.ball(p,[.01,.022,.022],carbon,6);
  group(38);
  // Cage ribs and a removable bottle, animated with the rider's hand.
  for(const d of [-1,1]){
    const a=[d*.032,.467,.08],b=[d*.032,.562,.08];
    tube([0,.425,.115],a,.004,carbon);tube(a,b,.004,carbon);
    tube(b,[0,.485,.169],.003,alloy);
  }
  group(0);
  tube([0,-.091,0],[0,.076,0],.034,WHITE);
  tube([0,-.026,0],[0,.019,0],.035,carbon);
  m.tube([0,.076,0],[0,.094,0],.033,.019,WHITE);
  tube([0,.094,0],[0,.11,0],.013,paint);
  group(39);
}

// Smooth elliptical sections with shared normals across seams, cuffs and
// colour changes. Rows are height, half width, depth and fore/aft offset.
function contour(m,rows,sections=12){
  const count=m.low?5:sections;
  // The group model retains continuous silhouettes, skipping seam rings
  // and muscle accents that fall below a pixel at this level of detail.
  if(m.low)rows=rows.filter((row,j)=>j===0||j===rows.length-1||abs(row[0]-rows[j-1][0])>.018);
  for(let i=1;i<rows.length;i++){
    const point=(j,k)=>{
      const [y,w,r,z]=rows[j],before=rows[max(0,j-1)],after=rows[min(rows.length-1,j+1)];
      const x=cos(k*TAU/count),f=sin(k*TAU/count);
      const slope=(x*x*(after[1]-before[1])/w+f*(f*(after[2]-before[2])+after[3]-before[3])/r)/
        (after[0]-before[0]);
      return [[x*w,y,z+f*r],unit([x/w,-slope,f/r])];
    };
    for(let k=0;k<=count;k++){
      const base=m.data.length/12;
      for(const j of [i-1,i]){
        const [p,n]=point(j,k);
        m.data.push(...p,...n,...rows[i][4],0,0,0);
      }
      if(k)m.index.push(base-2,base-1,base+1,base-2,base+1,base);
    }
  }
}
function athlete(m){
  const shorts=[.067,.077,.111],piping=[.19,.21,.24],sole=[.037,.043,.057];
  const shoe=[-1,0,2],visor=[-4,0,0],hair=[-5,0,0];
  let start=0;
  const attach=(joint,option=0)=>{
    for(let i=start;i<m.data.length;i+=12){m.data[i+9]=joint;m.data[i+10]=option;}
    start=m.data.length;
  };
  const stitch=(a,b,r,col)=>m.tube(a,b,r,r,col,4);
  // A short pelvis, narrower waist and arched back. Each pocket has a
  // folded opening, and the number sits on the fabric above the pockets.
  const torso=[
    [-.061,.106,.053,-.008],[.006,.144,.102,-.018,shorts],
    [.066,.143,.124,-.019,shorts],[.109,.131,.118,-.013,shorts],
    [.12,.128,.117,-.012,piping],[.146,.124,.113,-.013,paint],
    [.159,.125,.115,-.014,WHITE],[.23,.131,.117,-.018,paint],
    [.32,.143,.124,-.025,paint],[.391,.162,.132,-.028,paint],
    [.442,.175,.13,-.024,paint],[.481,.193,.111,-.019,paint],
    [.517,.178,.093,-.018,paint],[.545,.112,.081,-.02,paint],
    [.554,.081,.074,-.023,carbon]
  ];
  contour(m,torso,20);
  if(!m.low){
    // Project details onto the same curved cross sections as the jersey.
    const panel=(j,t,proud=.004)=>{
      const [y,w,r,z]=torso[j];
      return [[(w+proud)*sin(t),y,z-(r+proud)*cos(t)],unit([sin(t),0,-cos(t)])];
    };
    for(let i=0;i<8;i++)for(let j=7;j<9;j++){
      const v=(k,l)=>m.vertex(...panel(l,(k/8-.5)*1.27,.008),[-2,k/8,(l-7)*.5]);
      v(i,j);v(i+1,j);v(i+1,j+1);v(i,j);v(i+1,j+1);v(i,j+1);
    }
    for(let k=-3;k<=3;k+=2)stitch(panel(4,k*.31)[0],panel(7,k*.31,.011)[0],.0027,carbon);
    for(let k=-6;k<6;k++){
      const a=panel(7,k*.155,.011)[0],b=panel(7,(k+1)*.155,.011)[0];
      stitch(a,b,.004,WHITE);
    }
    for(let j=4;j<14;j++)stitch(panel(j,PI)[0],panel(j+1,PI)[0],.0025,carbon);
    for(const d of [-1,1]){
      m.ball(panel(7,.667*d,.004)[0],[.022,.032,.011],d>0?carbon:[.85,.45,.079],6);
      stitch(panel(11,d*.31)[0],panel(12,d*1.19)[0],.005,WHITE);
    }
  }
  m.tube([0,.51,-.024],[0,.655,-.067],.069,.052,skin,10);
  attach(0);
  // Head rotates as a unit, including helmet, eyewear, hair and straps.
  contour(m,[
    [-.108,.029,.037,.033],[-.096,.045,.051,.026,skin],[-.065,.068,.075,.018,skin],
    [-.023,.078,.096,.001,skin],[.008,.08,.101,-.002,skin],[.065,.078,.092,-.009,skin]
  ],16);
  m.ball([0,.007,-.062],[.086,.087,.06],hair,10);
  m.ball([0,.077,-.024],[.107,.084,.144],helmet,18);
  m.ball([0,.039,-.051],[.11,.034,.124],helmet,12);
  if(!m.low){
    m.ball([0,-.027,.094],[.014,.025,.016],skin,8);
    m.ball([0,-.055,.089],[.022,.004,.006],[.37,.155,.117],7);
    m.ball([0,-.073,.026],[.068,.04,.07],[-3,0,0],12);
    for(let k=-8;k<8;k++){
      const lens=(i,top)=>{
        const t=i*.144;
        return [.095*sin(t),top?.028:-.026+.015*(1-smooth(abs(i)/3)),.116*cos(t)];
      };
      m.quad(lens(k,0),lens(k+1,0),lens(k+1,1),lens(k,1),visor,unit([sin((k+.5)*.144),0,cos((k+.5)*.144)]));
      stitch(lens(k,1),lens(k+1,1),.004,carbon);
    }
    for(const d of [-1,1]){
      m.ball([d*.079,-.016,-.008],[.012,.027,.019],skin,8);
      stitch([d*.082,.03,-.064],[d*.066,-.051,.008],.004,carbon);
      stitch([d*.092,.04,.036],[d*.066,-.051,.008],.004,carbon);
      stitch([d*.066,-.051,.008],[0,-.099,.002],.004,carbon);
      stitch([d*.083,.007,-.026],[d*.087,.012,.049],.006,WHITE);
      // Vent channels, retention dial and safety decals.
      for(let k=0;k<3;k++){
        const a=(.16+.28*k)*d;
        m.ball([.103*sin(a),.075+.077*cos(a),-.016],[.009,.009,.073],carbon,7);
        m.ball([.1*sin(a),.062,-.166+.017*k],[.009,.021,.009],carbon,6);
      }
      m.ball([d*.074,.045,-.135],[.012,.005,.012],WHITE,6);
    }
    m.ball([0,.014,-.151],[.015,.015,.014],carbon,6);
  }
  attach(1);
  if(!m.low){
    for(let k=0;k<7;k++)m.ball([.08*sin(k-3),-.011+.008*cos(2*k),-.089+.023*cos(k*3)],[.034,.04,.03],hair,6);
    attach(1,1);
    m.ball([0,-.014,-.127],[.034,.028,.028],carbon,7);
    m.tube([0,-.019,-.137],[.003,-.137,-.18],.028,.016,hair,8);
    m.ball([.004,-.126,-.177],[.018,.036,.021],hair,7);
    attach(1,2);
  }
  for(let i=2,d=-1;i<9;i+=6,d+=2){
    // The rest length is .31 m proximally and .29 m distally. The two
    // solved bones carry their own muscle profile all the way to the joint.
    contour(m,[
      [.063,.012,.011,0],[.043,.054,.057,0,paint],[.006,.067,.071,0,paint],
      [-.065,.06,.065,0,paint],[-.156,.049,.055,.005,paint],
      [-.175,.05,.056,.006,carbon],[-.182,.05,.055,.006,WHITE],
      [-.216,.045,.052,.005,skin],[-.284,.038,.04,0,skin],[-.316,.036,.037,0,skin]
    ]);
    m.ball([0,-.304,0],[.039,.041,.041],skin,8);
    attach(i);
    contour(m,[
      [.007,.035,.035,0],[-.056,.041,.043,.003,skin],[-.11,.036,.041,.005,skin],
      [-.198,.026,.031,.004,skin],[-.223,.025,.028,.002,skin],[-.238,.031,.031,0,carbon],
      [-.243,.031,.032,0,WHITE],[-.292,.03,.035,0,carbon]
    ]);
    attach(i+1);
    m.ball([0,.005,-.006],[.037,.036,.046],carbon,9);
    if(!m.low){
      m.ball([0,.028,-.008],[.03,.016,.033],paint,6);
      stitch([-d*.023,.007,-.02],[-d*.032,-.012,.021],.011,skin);
      for(let finger=0;finger<4;finger++){
        const z=.034-.016*finger;
        const middle=[d*.039,-.014,z];
        stitch([d*.025,.017,z-.006],middle,.009,carbon);
        stitch(middle,[d*.012,-.031,z+.002],.007,skin);
      }
      if(d<0)m.ball([0,.032,-.043],[.022,.011,.019],piping,7);
    }
    attach(i+2);
    contour(m,[
      [.067,.02,.043,.01],[.046,.064,.088,-.007,shorts],[.005,.082,.105,-.01,shorts],
      [-.056,.083,.103,-.007,shorts],[-.119,.078,.093,.003,shorts],
      [-.17,.073,.086,.005,shorts],[-.217,.063,.068,.005,shorts],
      [-.228,.064,.068,.005,piping],[-.237,.063,.066,.005,paint],
      [-.262,.061,.063,.006,skin],[-.294,.053,.054,.002,skin],[-.31,.05,.048,0,skin]
    ],14);
    m.ball([0,-.307,.004],[.052,.043,.052],skin,8);
    attach(i+3);
    contour(m,[
      [.014,.046,.042,0],[-.028,.046,.05,-.007,skin],[-.073,.055,.063,-.016,skin],
      [-.105,.054,.066,-.019,skin],[-.144,.042,.054,-.013,skin],
      [-.166,.039,.047,-.01,skin],[-.174,.04,.048,-.01,WHITE],[-.183,.04,.047,-.01,piping],
      [-.19,.038,.045,-.009,paint],[-.235,.03,.035,-.006,WHITE],[-.294,.034,.035,0,WHITE]
    ]);
    attach(i+4);
    m.ball([0,.028,-.018],[.048,.031,.129],shoe,10);
    m.ball([0,.053,-.091],[.041,.043,.061],shoe,9);
    if(!m.low){
      m.ball([0,.01,-.018],[.047,.012,.128],sole,9);
      m.ball([0,.05,-.042],[.044,.022,.064],shoe,7);
      m.ball([0,.044,-.146],[.026,.012,.009],carbon,6);
      for(let j=0;j<2;j++){
        const z=-.062+j*.037;
        stitch([-.037,.056,z],[.037,.056,z],.006,piping);
        m.ball([d*.036,.056,z],[.01,.009,.01],carbon,6);
      }
    }
    attach(i+5);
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
  if(st.camera==="aerial")Object.assign(rig,{high:15,rear:12,tilt:-.91,fy:1.5,offset:0,bank:0});
  if(st.camera==="wide")Object.assign(rig,{high:3.6,rear:8,tilt:p.grade-.28,fy:1.71,offset:2.1});
  if(st.camera==="heli")Object.assign(rig,{high:21,rear:17,offset:14,fy:1.68,tilt:-.89,bank:0});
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

const hairTones=[[.145,.082,.061],[.608,.427,.222],[.422,.408,.397]];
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
  const controls=Object.fromEntries(["fit","trim","shades","bib","drive","seaAir","chassis","spraySpeed","shelter","opacity","season","front","detailLevel","origin","jersey","shoe","paint","equipment","weather","roadFilm","downwind","kitIndex","complexion","helmet","roadNormal","basis","bones","cockpit","groom","hairColor","finish","sprocket","freehub","shifting","flutter","spin","steer","actor","castShadow"]
    .map(name=>[name,uniform(name)]));
  const models=[false,true].map(low=>{
    const frame=new Mesh(true,low),body=new Mesh(true,low);
    bicycle(frame);athlete(body);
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
    const {r,p,lane,kit,tuck,depth,fine}=person;
    const {bike,rider}=models[Number(detail===0||depth>0&&!fine)];
    const {angle,stand,spin}=r.pose;
    const {basis,normal,steer}=bikeFrame(p,r.pose,r.speed);
    const foot=pointAt(p,roadLift(r.edge)+.006,lane);
    if(!studio)fitJunction(foot);
    const wheel=spin;
    gl.uniform3fv(controls.origin,foot);gl.uniform3fv(controls.roadNormal,normal);
    gl.uniformMatrix3fv(controls.basis,false,basis);
    const [,skin=kit%complexions.length,pattern=kit,frame=0,tint=kit,rim=0,helmet=kit%3,shoe=0]=r.outfit||[];
    const style=r.style||{},trim=pigment(style.secondary,null);
    const jersey=pigment(style.primary,kits[kit]||kits[0]),gear=[WHITE,carbon,jersey];
    gl.uniform4f(controls.trim,...(trim||carbon),Number(!!trim));
    gl.uniform3f(controls.fit,r.pose.load??0,[0,.12,-.065][style.face]||0,
      style.beard===1||style.beard===2?style.beard:0);
    gl.uniform1i(controls.bib,Number.isInteger(style.number)?clamp(style.number,0,999):0);
    gl.uniform1f(controls.finish,style.finish||0);
    gl.uniform2f(controls.groom,style.hair||0,style.ageLook||0);
    gl.uniform3fv(controls.hairColor,hairTones[style.hairTint]||hairTones[0]);
    gl.uniform3fv(controls.shades,visors[style.glasses]||visors[0]);
    gl.uniform3f(controls.drive,cos(angle),sin(angle),angle*48/TAU);
    gl.uniform3fv(controls.jersey,jersey);gl.uniform1f(controls.kitIndex,pattern);
    gl.uniform3fv(controls.complexion,complexions[skin]||complexions[0]);
    gl.uniform3fv(controls.helmet,pigment(style.helmetPaint,gear[helmet]||WHITE));gl.uniform3fv(controls.shoe,gear[shoe]||WHITE);
    gl.uniform3fv(controls.paint,pigment(style.framePaint,kits[tint]||jersey));gl.uniform2f(controls.equipment,frame,rim);
    gl.uniform2f(controls.spin,cos(wheel),sin(wheel));
    gl.uniform2f(controls.steer,cos(steer),sin(steer));
    const look=reduced?0:clamp(p.bend*r.speed*1.8,-.36,.36)+.031*sin(time*1.39+kit);
    if(!person.palette){
      const slot=studio?0:actorIndex++;
      const rig=palette[slot]??={bones:new Float32Array(15*16),cockpit:new Float32Array(4)};
      cyclingRig(r.pose,style,frame,{time,kit,tuck:tuck*(1-stand),look,steer,reduced,speed:r.speed},rig.bones,rig.cockpit);
      person.palette=rig;
    }
    gl.uniform4fv(controls.cockpit,person.palette.cockpit);
    gl.uniformMatrix4fv(controls.bones,false,person.palette.bones);
    gl.uniform1f(controls.sprocket,r.pose.sprocket??clamp((r.pose.gear??6)-1,0,11));
    const cassette=r.pose.cassette||0;
    gl.uniform2f(controls.freehub,cos(cassette),sin(cassette));
    gl.uniform1f(controls.shifting,r.pose.shift||0);
    gl.uniform2fv(controls.chassis,suspension(r,frame,reduced));
    gl.uniform1f(controls.flutter,reduced?0:Math.min(1,r.speed/12));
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
      const dpi=min(2,globalThis.devicePixelRatio||1);
      const w=min(1600,Math.round(canvas.clientWidth*dpi)),h=min(960,Math.round(canvas.clientHeight*dpi));
      if(!w||!h||gl.isContextLost())return;
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      // Orbit the selected part in world space. Keeping the orbit centre
      // independent of yaw lets the user inspect both sides at a fixed scale.
      const bikeOnly=focus==="bike",face=focus==="rider",overhead=focus==="fit";
      const target=face?[0,1.35,-.25]:bikeOnly?[0,.57,-.07]:[0,.87,-.03];
      const a=degrees*PI/180,radius=face?1.62:overhead?1.48:3.3;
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
  let pressure=0;
  let stream;
  let hills,origin,fence,markers=[],previous=0,rig,photo;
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
    gl.uniform1f(controls.shelter,portal(st.edge,st.s));
    const seaAir=st.edge===29?smooth(min(st.s,roads[29].length-st.s)/140):0;
    gl.uniform1f(controls.seaAir,seaAir);
    // Do not downshift on tab restores. Drop high-cost distance detail
    // first on a busy display and allow the pixel budget to recover gradually.
    const scale=quality.sample(elapsed>900?0:elapsed,budget,cap/base);
    const detail=economy||level===0?5:level===1?6:scale<.69?5.5:scale<.88?6.8:setting==='cinematic'?14:9.5;
    // Respect the actual GPU limits even on wide, high-DPI and tiled displays.
    const ratio=min(base*scale,min(maxWidth,maxBuffer)/w,min(maxHeight,maxBuffer)/h);
    if(canvas.width!==floor(w*ratio)||canvas.height!==floor(h*ratio)){
      canvas.width=floor(w*ratio);canvas.height=floor(h*ratio);
    }
    previous=now;
    gl.viewport(0,0,canvas.width,canvas.height);
    const p=at(st);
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
    const lamp=pointAt(p,.92,riderLine(st));
    gl.uniform4f(headlamp,lamp[0],lamp[2],p.fx,p.fz);
    for(const [k,v] of [eye,forward,right,up].entries())gl.uniform3fv(camera[k],v);
    const weather=st.conditions||{},wind=windFlow(weather);
    // A windsock stretches out at about 15 knots. Bound the visual load
    // independently of drag so even extreme forecasts cannot distort plants.
    gl.uniform4f(controls.weather,weather.wet||0,weather.mist||0,weather.snow?weather.wet:0,min(1,wind.speed/7.72));
    gl.uniform3f(controls.roadFilm,weather.damp??weather.wet??0,weather.ice||0,weather.temp??18);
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
    actorIndex=0;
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
    if(!reduced&&(weather.damp??weather.wet)>.05&&!weather.snow){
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
    if(!reduced&&weather.temp<6){
      const cold=smooth((6-weather.temp)/9);
      // Share the spray buffer and already solved head transform. Limit
      // condensation to nearby riders where a breath is still visible.
      gl.enable(gl.BLEND);gl.depthMask(false);
      gl.uniform1i(controls.actor,5);
      gl.bindVertexArray(spray.layout);
      for(const {r,p,lane,depth,palette,opacity=1} of people){
        if(depth>(economy?7:12)||!Number.isFinite(r.pose.breath))continue;
        gl.uniform3fv(controls.origin,pointAt(p,roadLift(r.edge)+.006,lane));
        gl.uniformMatrix3fv(controls.basis,false,bikeFrame(p,r.pose,r.speed).basis);
        gl.uniformMatrix4fv(controls.bones,false,palette.bones);
        gl.uniform3f(breath,r.pose.breath,r.pose.load||0,min(r.speed,23));
        gl.uniform1f(controls.opacity,cold*opacity);
        gl.drawArrays(gl.TRIANGLES,0,72);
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
    photo?.close?.();stream?.close();sun.destroy();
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
      else if(data.canvas||data.course){installCourse(data.course);if(data.canvas)scene=renderer(data.canvas,data.atlasBytes);}
      else {
        const labels=scene.render(...data);
        const photo=data[0].capture?scene.takePhoto():null;
        self.postMessage({labels,fps:scene.fps,photo},photo?[photo]:[]);
      }
    }catch(error){self.postMessage({error:error.message});}
  };
}

export function createScene(canvas,atlasBytes,replace){
  if(!canvas.transferControlToOffscreen || typeof Worker==="undefined")return renderer(canvas,atlasBytes);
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
    takePhoto(){
      if(local)return local.takePhoto();
      const shot=photo;photo=null;return shot;
    },
    get fps(){return local?.fps||fps;},
    destroy(){if(closed)return;closed=true;worker?.terminate();photo?.close?.();local?.destroy();}
  };
}
