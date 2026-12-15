// Lago Alba renderer. WebGL 2, self-contained geometry and materials.
// Terrain, lanes, buildings, wheels and animated cyclists share metre coordinates.
import {at,travel,roads,shore,clamp,smooth,mix,TAU,PI} from "./alpine-course.js";

import {terrain,cover,noise,parcel} from "./alpine-land.js";

const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 p;
layout(location=1) in vec3 n;
layout(location=2) in vec3 rgb;
layout(location=3) in vec3 st;
layout(location=4) in vec3 nextP;
layout(location=5) in vec3 nextN;
layout(location=6) in vec3 nextStand;
uniform vec3 eye,forward,right,up;
uniform vec3 origin,jersey,complexion,helmet,roadNormal;
uniform mat3 basis;
uniform float phase,tuck,time;
uniform vec3 action;
uniform vec2 spin,steer;
uniform int actor,castShadow;
uniform vec2 lens;
out vec3 point,N,tint;
out vec2 uv;
flat out int kind;
void main(){
  tint=rgb; N=n; kind=int(st.z+.5); uv=st.xy; point=p;
  if(actor>0){
    vec3 pos=p;
    if(actor==2){
      // Each pose contains the delta to a second IK solution with the
      // hips forward and clear of the saddle. The cleats stay planted.
      pos=mix(p,nextP,phase)+action.x*mix(st,nextStand,phase);
      N=mix(n,nextN,phase);
      float torso=smoothstep(1.05,1.43,pos.y);
      float head=smoothstep(1.418,1.47,pos.y);
      float yaw=head*action.y;
      mat2 turn=mat2(cos(yaw),-sin(yaw),sin(yaw),cos(yaw));
      pos.xz=turn*(pos.xz-vec2(0.,.33))+vec2(0.,.33);
      N.xz=turn*N.xz;
      pos.y+=(tuck+action.z)*torso;
      pos.z-=.43*tuck*torso;
    }else if(kind==8){
      // The wheel spins about its hub. The front wheel steers into the bend.
      vec2 axle=vec2(.342,st.x);
      mat2 rolling=mat2(spin.x,spin.y,-spin.y,spin.x);
      pos.yz=axle+rolling*(pos.yz-axle);
      N.yz=rolling*N.yz;
      if(st.x>0.){
        mat2 steering=mat2(steer.x,-steer.y,steer.y,steer.x);
        pos.xz=steering*(pos.xz-vec2(0.,st.x))+vec2(0.,st.x);
        N.xz=steering*N.xz;
      }
    }
    point=origin+basis*pos;
    N=basis*N;
    kind=8;
    if(rgb.r<0.) tint=-rgb.r*(rgb.g>0.?complexion:rgb.b>0.?helmet:jersey);
    if(castShadow==1){
      vec3 ray=vec3(.73,-1.,.49);
      point+=ray*(dot(origin-point,roadNormal)/dot(ray,roadNormal));
      kind=7;uv=vec2(0.);tint=vec3(.54);
    }
  }
  if(kind==1){
    point=eye+forward+right*p.x/lens.x+up*p.y/lens.y;
    gl_Position=vec4(p.xy,1.,1.);
    return;
  }
  if(kind==6){
    float gust=sin(.87*time+.08*p.x+.046*p.z)+.32*sin(2.1*time+.22*p.z);
    point+=normalize(vec3(right.x,0.,right.z))*(n.x+.14*gust*(1.-uv.y));
  }
  if(kind==9)point.x+=uv.y*.12*sin(3.*time+.7*p.x+.33*p.z);
  vec3 d=point-eye;
  float z=dot(d,forward);
  gl_Position=vec4(dot(d,right)*lens.x,dot(d,up)*lens.y,z*1.000009-.26,z);
}`;

const fragment=`#version 300 es
precision highp float;
in vec3 point,N,tint;
in vec2 uv;
flat in int kind;
uniform vec3 eye,light;
uniform sampler2D grain,forest;
uniform float time;
out vec4 pixel;
float noise2(vec2 p){return texture(grain,p).r;}
void main(){
  vec3 v=point-eye;
  float dist=length(v);
  v/=max(.0001,dist);
  float sun=max(0.,dot(v,light));
  vec3 haze=mix(vec3(.69,.805,.882), vec3(1.,.905,.751),pow(sun,6.));
  vec3 c=tint;
  if(kind==1){
    float h=max(0.,v.y);
    c=mix(haze,vec3(.115,.46,.78),1.-exp(-5.*h));
    c=mix(c,vec3(.075,.264,.562),smoothstep(.22,1.,h));
    vec2 cloud=v.xz/(h+.045)*.145+vec2(time*.00029,0.);
    float f=noise2(cloud)*.68+noise2(cloud*2.7)*.22+noise2(cloud*8.)*.1;
    c=mix(c,mix(vec3(.86,.915,.97),vec3(1.,.98,.94),smoothstep(.56,.66,f)),
        smoothstep(.515,.63,f)*smoothstep(.0,.12,h)*.88);
    c+=vec3(.85,.61,.32)*(.4*pow(sun,13.)+.78*pow(sun,450.)+smoothstep(.9997,.99992,sun));
    pixel=vec4(c,1.);return;
  }
  vec2 pos=point.xz;
  if(kind==2){
    vec2 wave=vec2(pos.x*.044,pos.y*.1);
    float w=noise2(wave+vec2(time*.018,.0))+.5*noise2(wave*2.2-vec2(.0,time*.023));
    float fresnel=pow(1.-abs(v.y),7.);
    c=mix(vec3(.045,.57,.61),vec3(.082,.35,.535),smoothstep(15.,230.,dist));
    c=mix(c,vec3(.35,.62,.775),fresnel*.64);
    c+=.32*(w-.75)+pow(max(0.,dot(normalize(vec3(v.x,-v.y+.3*(w-.75),v.z)),light)),75.)*1.64;
  }else if(kind==6){
    vec4 leaf=texture(forest,uv);
    if(leaf.a<.45)discard;
    c=leaf.rgb*tint;
  }else if(kind==7){
    float alpha=1.-smoothstep(.04,1.,dot(uv,uv));
    pixel=vec4(.035,.064,.113,alpha*tint.r);return;
  }else{
    vec3 normal=normalize(N);
    float direct=max(0.,dot(normal,light));
    if(kind==3 || kind==4){
      if(kind==4 && dist<299.) discard;
      vec2 rock=pos+point.y*vec2(.59,.33);
      float broad=noise2(rock*.0022);
      float mid=noise2(rock*.019);
      float detail=noise2(rock*.173);
      float strata=noise2(rock*.008+vec2(.003,.048)*point.y);
      float shade=broad*.42+mid*.26+detail*.14+strata*.18;
      float y=point.y;
      vec3 grass=mix(vec3(.14,.275,.093),vec3(.611,.707,.287),smoothstep(.26,.71,shade));
      float trees=smoothstep(38.,145.,dist)*tint.r;
      grass=mix(grass,vec3(.079,.243,.152)*(.64+mid*.75),trees);
      grass=mix(grass,vec3(.59,.54,.29),smoothstep(485.,1140.,y));
      // Meadow, planted rows, sandy shallows and the dune fields.
      vec2 farm=vec2(dot(pos,vec2(.866,.5)),dot(pos,vec2(-.5,.866)));
      vec2 edge=fract(farm/vec2(132.,88.));
      float row=(.5+.5*cos(farm.x*5.3))*(1.-smoothstep(28.,120.,dist));
      vec3 crop=mix(vec3(.315,.472,.119),vec3(.846,.68,.285),uv.x);
      crop*=.78+.28*mid+.11*row+.095*detail;
      crop=mix(vec3(.22,.335,.094),crop,smoothstep(.017,.048,min(edge.x,edge.y)));
      grass=mix(grass,crop,tint.g);
      float dune=sin(farm.x*13.+2.*sin(farm.y*1.6)+detail*5.);
      vec3 sand=vec3(.905,.779,.535)*(.90+.2*mid+.036*dune*(1.-smoothstep(5.,55.,dist)));
      grass=mix(grass,sand,tint.b);
      float steep=1.-normal.y;
      float cliff=smoothstep(.06,.24,steep+.24*(shade-.55)+smoothstep(480.,1360.,y)*.17);
      vec3 stone=mix(vec3(.144,.176,.219),vec3(.69,.626,.541),smoothstep(.28,.72,shade));
      float fissure=abs(noise2(rock*.005+vec2(0.,y*.023))-.47);
      stone*=.75+.25*smoothstep(.009,.094,fissure)+.23*(strata-.41);
      c=mix(grass,stone,cliff);
      c=mix(vec3(.71,.66,.47),c,smoothstep(1.,6.,y));
      float line=y-1260.+(broad-.5)*810.+(shade-.5)*660.-790.*steep;
      c=mix(c,vec3(.966,.977,1.),smoothstep(-65.,65.,line));
      c*=.71+.29*mid+.275*detail+.165*(texture(grain,rock*.073).g-.5);
    }else if(kind==5){
      float grit=texture(grain,uv*.044).g;
      float n=noise2(uv*.068);
      c=mix(vec3(.195,.215,.247),vec3(.375,.39,.41),.6*n+.4*grit);
      float x=abs(uv.x);
      c+=.029*cos(x*4.3)*smoothstep(0.,.8,n);
      float worn=exp(-6.*pow(abs(abs(x-1.8)-.74),2.));
      c+=.019*worn-.016*exp(-25.*abs(x-3.86));
      c+=vec3(.82,.841,.855)*pow(max(0.,dot(reflect(v,normal),light)),21.)*.12;
      c+=.047*(texture(grain,uv*.15).g-.5);
      float w=max(.012,fwidth(uv.x)*.55);
      float stripe=1.-smoothstep(.058-w,.075+w,abs(x-3.54));
      float center=1.-smoothstep(.046-w,.055+w,abs(x-.105));
      c=mix(c,vec3(.91,.928,.909),stripe*.91);
      c=mix(c,vec3(.995,.751,.205),center);
      c=mix(c,vec3(.54,.51,.44)*(.78+.41*grit),smoothstep(3.88,4.04,x));
      c*=tint;
    }
    vec3 sky=vec3(.49,.567,.71)*(.72+.28*normal.y);
    c*=sky+direct*vec3(.734,.626,.454);
    if(kind==0 || kind==8) c+=.085*pow(max(0.,1.-abs(dot(v,normal))),4.);
    if(kind==8){
      float gloss=pow(max(dot(reflect(v,normal),light),0.),30.)*smoothstep(.08,.35,length(tint));
      c+=vec3(1.,.972,.91)*gloss*.24;
      c+=vec3(.074,.087,.113)*(1.-direct);
    }
  }
  float fog=1.-exp(-dist*(.000128+.000063*(1.-smoothstep(120.,2300.,point.y))));
  c=mix(c,haze,clamp(fog,0.,.935));
  c+=vec3(1.,.804,.543)*(.2*pow(sun,15.)+.57*pow(sun,240.));
  pixel=vec4(c,1.);
}`;

const {sin,cos,sqrt,abs,floor,hypot,min,max,exp}=Math;
function random(seed){
  return ()=>{seed=Math.imul(1664525,seed)+1013904223|0;return (seed>>>0)/4294967296;};
}
function textures(gl){
  function setup(index) {
    const t=gl.createTexture();
    gl.activeTexture(gl.TEXTURE0+index);gl.bindTexture(gl.TEXTURE_2D,t);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    return t;
  }
  const size=512, pixels=new Uint8Array(size*size*4), rng=random(95);
  for(let k=0;k<size*size;k++){
    const x=k%size/size,y=floor(k/size)/size;
    let value=0;
    for(let n=8,g=.49;n<=256;n*=2,g*=.53)value+=g*noise(x*n,y*n,n);
    pixels[k*4]=clamp(value)*255;
    pixels[k*4+1]=rng()*255;
    pixels[k*4+3]=255;
  }
  const grain=setup(0);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  gl.generateMipmap(gl.TEXTURE_2D);
  // Alpha-cut pine and larch crowns. A stable branching pattern at every LOD.
  const atlas=typeof document==="undefined"?new OffscreenCanvas(1024,512):document.createElement("canvas");
  atlas.width=1024;atlas.height=512;
  const c=atlas.getContext("2d");
  for(let k=0;k<4;k++){
    c.save();c.translate(k*256+128,0);c.fillStyle="#493927";
    c.fillRect(-3,66,6,446);
    for(let j=0;j<254;j++){
      const t=1-j/254,a=j*2.4;
      const reach=(5+105*t**.78)*(.46+rng()*.54),x=sin(a)*reach,y=12+t*(k===1?397:460);
      const drop=t*(25+rng()*32),l=19+floor(17*rng()+9*sin(a)+12*(1-t));
      for(let m=0;m<30;m++){
        const f=m/30, xx=x*f, yy=y+drop*(f*.85+sin(f*PI)*.6);
        c.fillStyle=`hsl(${k===2?88:k===1?109:147},${29+floor(20*rng())}%,${l+floor(rng()*13)-13}%)`;
        c.beginPath();c.moveTo(xx-6,yy+4);c.lineTo(xx+7,yy+3);
        c.lineTo(xx+rng()*20-10,yy-(1-f*.7)*(5+18*rng()));c.fill();
      }
    }
    c.restore();
  }
  const tree=setup(1);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,atlas);
  gl.generateMipmap(gl.TEXTURE_2D);
  return [grain,tree];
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
function indexRoads(){
  if(cells.size)return;
  for(const road of roads)for(let i=1;i<road.points.length;i++){
    const a=road.points[i-1],b=road.points[i];
    const dx=b.x-a.x,dz=b.z-a.z,k=id(floor(a.x/grid),floor(a.z/grid));
    if (!cells.has(k)) cells.set(k,[]);
    cells.get(k).push({a,b,dx,dz,inv:1/(dx*dx+dz*dz),edge:road.id,i});
  }
}
function nearest(x,z) {
  let best=1600,y=0;
  const cx=floor(x/grid),cz=floor(z/grid);
  for(let i=cx-1;i<=cx+1;i++)for(let j=cz-1;j<=cz+1;j++){
    const segments=cells.get(id(i,j));
    if (!segments) continue;
    for(const {a,b,dx,dz,inv} of segments){
      const vx=x-a.x,vz=z-a.z,t=clamp((vx*dx+vz*dz)*inv);
      const d=(vx-t*dx)**2+(vz-t*dz)**2;
      if(d<best){best=d;y=mix(a.y,b.y,t);}
    }
  }
  return {dist:sqrt(best),y};
}
function ground(x,z) {
  const near=nearest(x,z);
  if(near.dist<7.4)return {dist:near.dist,y:near.y-.13};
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
  for(let i=0;i<points.length;i++)mesh.vertex(points[i],normals[i],weights[i],crops[i],0,local?3:4);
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
function distant(x,z,economy) {
  const half=economy?46:92;
  const mesh=new Mesh(),offset=Array.from({length:half*2+1},(_,j)=>{
    const i=(j-half)*92/half;
    return i*16+.025*i*i*i;
  });
  landscape(mesh,offset.map(v=>x+v),offset.map(v=>z+v),false);
  mesh.quad([-25000,0,-25000],[25000,0,-25000],[25000,0,25000],[-25000,0,25000],WHITE,UP,2);
  return mesh;
}
const pointAt=(p,rise,offset)=>[p.x-p.fz*offset,p.y+rise,p.z+p.fx*offset];
function roadway(m,seg){
  const {a,b,edge,i}=seg;
  const lift=edge>=8?.085:.036;
  const shade=p=>.97-.31*smooth((noise(p.x*.057,p.z*.057)-.58)*5);
  for(const [p,d] of [[a,-1],[b,-1],[b,1],[a,-1],[b,1],[a,1]]){
    const c=shade(p);
    m.vertex(pointAt(p,lift,4.5*d),[-p.fx*p.grade,1,-p.fz*p.grade],[c,c,c],4.5*d,p.s,5);
  }
  for(const d of [-1,1]){
    const edgeAt=(p,y)=>pointAt(p,y,d*4.5);
    m.quad(edgeAt(a,lift),edgeAt(b,lift),edgeAt(b,-1.4),edgeAt(a,-1.4),[.48,.46,.38],UP);
    if(a.s<160 || roads[edge].length-b.s<160)continue;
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
function pine(m,x,y,z,h,index,tint) {
  for(const [u,v] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]])
    m.vertex([x,y+v*h,z],[(u-.5)*h*.5,0,0],tint,(index+.004+.992*u)*.25,1-v,6);
}
// Chalet geometry, with projecting eaves, recessed windows and shutters.
function chalet(m,x,y,z,angle,rng){
  const X=[cos(angle),0,sin(angle)],Z=[-sin(angle),0,cos(angle)];
  const pt=(a,b,c)=>[x+a*X[0]+c*Z[0],y+b,z+a*X[2]+c*Z[2]];
  const h=6+rng()*2, wall=rng()<.5?[.94,.836,.667]:[.885,.888,.836];
  const roof=rng()<.45?[.39,.165,.091]:[.173,.194,.22],wood=[.254,.132,.079];
  for(const d of [-1,1]){
    const n=mul(Z,d);
    const rect=(a,b,w,H,f,c)=>m.quad(pt(a,b,d*f),pt(a+w,b,d*f),pt(a+w,b+H,d*f),pt(a,b+H,d*f),c,n);
    rect(-6,-4,12,h+4,4,wall);
    rect(-6,h-1,12,1.4,4.02,wood);
    for(let i=-5;i<5;i+=3)for(const floor of [.9,3.7]){
      rect(i,floor,1.65,1.73,4.05,wood);
      rect(i+.13,floor+.15,1.39,1.42,4.1,[.143,.249,.32]);
      rect(i+.77,floor,.08,1.66,4.13,wall);
      rect(i-.36,floor,.33,1.73,4.06,[.096,.272,.183]);
      rect(i+1.68,floor,.33,1.73,4.06,[.096,.272,.183]);
      if(floor>3)rect(i-.18,floor-.16,2.12,.23,4.18,[.812,.122,.163]);
    }
    const side=mul(X,d);
    m.quad(pt(6*d,-4,-4),pt(6*d,-4,4),pt(6*d,h,4),pt(6*d,h,-4),wall,side);
    for(const start of [-2.6,.9])for(const low of [.94,3.7]){
      const x=6.04*d;
      m.quad(pt(x,low,start),pt(x,low,start+1.75),pt(x,low+1.82,start+1.75),pt(x,low+1.82,start),wood,side);
      m.quad(pt(x*1.01,low+.15,start+.13),pt(x*1.01,low+.15,start+1.62),pt(x*1.01,low+1.67,start+1.62),pt(x*1.01,low+1.67,start+.13),[.136,.229,.291],side);
    }
    m.quad(pt(6*d,h,-4),pt(6*d,h,4),pt(6*d,h+2.6,0),pt(6*d,h+2.6,0),wood,side);
    m.quad(pt(-6.7,h,4.9*d),pt(6.7,h,4.9*d),pt(6.7,h+2.7,0),pt(-6.7,h+2.7,0),roof,unit(add(UP,mul(n,.55))));
  }
  m.tube(pt(2,h,.94),pt(2,h+3.56,.94),.49,.49,[.51,.33,.237],4);
}
function terrainTile(tx,tz,economy) {
  const m=new Mesh(),shadow=new Mesh(),x0=tx*tileSize,z0=tz*tileSize;
  const count=economy?24:40;
  const seq=Array.from({length:count+1},(_,i)=>i*tileSize/count);
  landscape(m,seq.map(t=>t+x0),seq.map(t=>t+z0),true);
  for(let x=tx*4;x<tx*4+4;x++)for(let z=tz*4;z<tz*4+4;z++)
    for(const seg of cells.get(id(x,z))||[])roadway(m,seg);
  const rng=random(id(tx,tz)^0xba2ee);
  const homes=[];
  for(let i=0;i<32;i++){
    const x=x0+9+142*rng(),z=z0+9+142*rng(),g=ground(x,z);
    if(g.dist<14||g.dist>24||cover(x,z,g.y)[2]>.38||g.y<12||g.y>43||hypot(x,z)<shore(Math.atan2(x,z))||noise(x*.003,z*.003)<.41||homes.some(p=>hypot(p[0]-x,p[1]-z)<21))continue;
    homes.push([x,z]);
    chalet(m,x,g.y,z,-Math.atan2(x,z),rng);
    shadow.shadow([x,g.y+.18,z],[11,0,0],[0,0,9],.67);
  }
  for(let i=0;i<(economy?225:380);i++){
    const x=x0+rng()*tileSize,z=z0+rng()*tileSize;
    const g=ground(x,z);
    if (g.dist<6 || g.y<2 || homes.some(p=>hypot(p[0]-x,p[1]-z)<9)) continue;
    const [density,field,sand]=cover(x,z,g.y);
    if(i<(economy?6:35) && field<.37 && sand<.23){
      const r=.38+rng()**3*3;
      m.ball([x,g.y-.4,z],[r,r*.79,r*.8],[.45,.426,.381],5);
      continue;
    }
    if (density<.04 || rng()>.05+density*.73 || g.y>820) continue;
    const h=5+rng()**1.7*16;
    const light=.58+rng()*.5;
    pine(m,x,g.y-1.23,z,h,floor(rng()*4),[light,light,light]);
    shadow.shadow([x+h*.19,g.y+.19,z+h*.12],[h*.42,0,h*.25],[-h*.06,0,h*.12],.48);
  }
  for(let i=0;i<(economy?415:1200);i++){
    const x=x0+rng()*tileSize,z=z0+rng()*tileSize;
    if(nearest(x,z).dist>18)continue;
    const g=ground(x,z);
    if(g.dist<4.72||g.dist>18||g.y<2)continue;
    const [,field,sand]=cover(x,z,g.y);
    if(sand>.51)continue;
    const r=.13+.32*rng()+.18*field;
    const color=field>.53?[.72,.636,.224]:rng()<.14?[.984,.786,.24]:[.34,.5,.138];
    for(let j=0;j<3;j++){
      const a=j*2+.2, dx=cos(a)*r,dz=sin(a)*r;
      m.vertex([x,g.y-.14,z],UP,color,0,0,9);
      m.vertex([x+.17,g.y-.14,z],UP,color,0,0,9);
      m.vertex([x+dx,g.y+r,z+dz],UP,color,0,1,9);
    }
  }
  return {m,shadow};
}

// Rider-local coordinates: across the bars, up, forward, in metres.
// Negative red encodes a kit, skin or helmet swatch in the rider shader.
const carbon=[.052,.062,.089],alloy=[.566,.612,.655],skin=[-1,1,0],paint=[-1,0,0],helmet=[-1,0,1];
const kits=[[1,.256,.058],[.064,.718,.697],[.52,.32,.92],[.957,.742,.133],[.12,.502,1],[.956,.18,.366]];
const complexions=[[.805,.514,.323],[.433,.229,.135],[.858,.618,.472],[.636,.359,.212],[.302,.156,.109],[.73,.473,.264]];
const between=(a,b,t)=>add(mul(a,1-t),mul(b,t));
function bicycle(m) {
  const rear=[0,.342,-.428],front=[0,.342,.582],bb=[0,.277,0],seat=[0,.949,-.206],head=[0,.83,.425],fork=[0,.666,.46];
  const tube=(a,b,r,color=paint)=>m.tube(a,b,r,r,color,6);
  for(const [,h,z] of [rear,front]){
    const first=m.data.length;
    const sides=m.low?20:40;
    for(let i=0;i<sides;i++){
      const p=(j,r,x=0)=>[x,h+r*cos(j*TAU/sides),z+r*sin(j*TAU/sides)];
      for(const d of [-1,1]){
        const side=d*.012;
        m.quad(p(i,.335,side),p(i+1,.335,side),p(i+1,.294),p(i,.294),
          i%20<3?[.26,.279,.32]:carbon,unit([d,-.35*cos(i*TAU/sides),-.35*sin(i*TAU/sides)]));
        m.quad(p(i,.336,side),p(i+1,.336,side),p(i+1,.328,side),p(i,.328,side),[.701,.477,.243],[d,0,0]);
      }
      m.tube(p(i,.331),p(i+1,.331),.014,.014,[.026,.027,.038],5);
      if(m.low)continue;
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
  // Chainring, cassette, derailleur cage and both runs of the chain.
  const ring=(p,r,metal)=>m.tube(add(p,[-.003,0,0]),add(p,[.003,0,0]),r,r,metal,20);
  for(const r of [.071,.086,.097])ring([.052,.277,0],r,alloy);
  for(let k=0;k<5;k++){
    const a=k*TAU/5;
    tube([.053,.277,0],[.053,.277+.093*sin(a),.093*cos(a)],.011,carbon);
    ring([.029+k*.005,.342,-.428],.062-k*.006,alloy);
  }
  tube([.058,.277+.097,0],[.05,.381,-.428],.004,alloy);
  tube([.058,.18,0],[.055,.202,-.402],.004,alloy);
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
  const bob=.006*cos(angle*2)+stand*(.052+.013*cos(angle*2));
  const reach=stand*.099;
  const shorts=[.065,.076,.117],piping=[.142,.155,.192];
  // Cross sections follow the spine, tapering at the waist and neck.
  function body(v,r,t) {
    const x=cos(t),y=sin(t);
    return [[sway+x*r[0],v[0]+bob+y*.86*r[1],v[1]+reach*clamp((1.36-v[0])/.32)-y*.51*r[1]],
      unit([x/r[0],y*.86/r[1],-y*.51/r[1]])];
  }
  const rings=[
    [[.967,-.196],[.103,.075],shorts],[[1.018,-.184],[.16,.127],shorts],
    [[1.066,-.153],[.156,.156],shorts],[[1.099,-.096],[.146,.152],shorts],
    [[1.114,-.074],[.145,.15],carbon],[[1.165,.009],[.148,.157],[-.82,0,0]],
    [[1.177,.026],[.15,.157],WHITE],[[1.237,.118],[.162,.16],paint],
    [[1.284,.186],[.187,.157],paint],[[1.308,.237],[.208,.147],[-.86,0,0]],
    [[1.349,.292],[.174,.113],paint],[[1.386,.332],[.072,.079],carbon]
  ];
  for(let j=1;j<rings.length;j++){
    const [a,r]=rings[j-1],[b,q,col]=rings[j];
    for(let k=0;k<20;k++){
      const t=k*TAU/20,u=(k+1)*TAU/20;
      const A=body(a,r,t),B=body(a,r,u),C=body(b,q,u),D=body(b,q,t);
      const side=j>=5 && (k===0||k===9||k===10||k===19);
      for(const [p,n] of [A,B,C,A,C,D])m.vertex(p,n,side?carbon:col);
    }
  }
  // Stitched pockets and a two-chevron reflective panel follow the jersey.
  for(const k of [2,4,6,8]){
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
  m.ball([sway,1.523+bob,.448],[.103,.035,.037],[.048,.142,.207],8);
  for(let k=-2;k<=2;k++){
    const x=sway+k*.039,y=1.646+bob-k*k*.0067;
    m.ball([x,y,.317],[.011,.024,.098],carbon,6);
    m.ball([x,1.567+bob,.173+k*k*.011],[.01,.023,.017],carbon,6);
  }
  for (const d of [-1,1]){
    m.ball([sway+d*.091,1.485+bob,.347],[.015,.028,.021],skin,6);
    m.tube([sway+d*.09,1.544+bob,.277],[sway+d*.062,1.385+bob,.39],.006,.005,carbon,4);
    m.tube([sway+d*.096,1.513+bob,.333],[sway+d*.093,1.518+bob,.449],.007,.008,WHITE,4);
    const shoulder=[sway+d*.185,1.318+bob,.238],elbow=[d*(.236-.011*stand),1.041+bob*.6,.354+.03*stand],hand=[d*.199,.89,.597];
    m.ball(shoulder,[.066,.072,.079],paint,8);
    m.tube(shoulder,between(shoulder,elbow,.57),.069,.054,paint);
    m.tube(between(shoulder,elbow,.57),between(shoulder,elbow,.65),.055,.052,carbon);
    m.tube(between(shoulder,elbow,.65),elbow,.05,.038,skin);
    const arm=m.index.length;
    const fore=between(elbow,hand,.27);
    m.tube(elbow,fore,.043,.047,skin);m.tube(fore,hand,.047,.026,skin);
    m.ball(elbow,[.043,.044,.045],skin,7);
    m.tube(between(elbow,hand,.82),hand,.034,.037,carbon);
    m.ball(hand,[.04,.046,.052],carbon,7);
    m.ball(add(hand,[0,.026,0]),[.034,.022,.034],paint,6);
    (m.arms??=[]).push([arm,m.index.length-arm]);
    const hip=[sway+d*.089,1.011+bob,-.164+reach];
    const pedal=[d*.103,.277-.172*d*sin(angle),.172*d*cos(angle)];
    const down=d*sin(angle);
    const ankle=add(pedal,[0,.08-.008*down+.027*stand*max(0,down),-.078]);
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
    const calf=between(knee,ankle,.33),sock=between(knee,ankle,.58);
    m.tube(knee,calf,.048,.062,skin);m.tube(calf,sock,.062,.048,skin);
    m.tube(sock,ankle,.049,.033,WHITE);
    m.tube(between(knee,ankle,.61),between(knee,ankle,.66),.049,.047,carbon);
    m.tube([d*.071,.277,0],[d*.071,pedal[1],pedal[2]],.016,.011,carbon);
    m.ball(pedal,[.044,.012,.039],carbon,6);
    m.ball(add(pedal,[0,.041,-.023]),[.049,.043,.128],WHITE,9);
    m.tube(add(pedal,[0,.043,-.038]),ankle,.037,.034,WHITE,6);
    m.ball(ankle,[.042,.038,.055],WHITE,7);
    m.ball(add(pedal,[0,.012,-.023]),[.046,.018,.126],carbon,7);
    m.ball(add(pedal,[0,.067,-.013]),[.044,.012,.022],piping,6);
    m.ball(add(ankle,[0,-.023,-.049]),[.032,.017,.014],carbon,6);
  }
}

// Use the display interval to detect sustained misses. A lower pixel count
// also cuts the distance at which we draw individual spokes and rider shadows.
export function frameQuality(economy=false){
  let size=1,samples=0,load=0,stable=0;
  return {sample(ms,budget){
    if(ms<=0)return size;
    load+=clamp(ms/budget,.5,4);
    if(++samples===20){
      const pressure=load/samples;
      if(pressure>1.10){
        size=max(economy?.74:.46,size*(pressure>1.65?.79:.91));
        stable=0;
      }else if(pressure<1.045 && ++stable>=6){
        size=min(1,size+.045);stable=0;
      }
      load=samples=0;
    }
    return size;
  }};
}

// Keep the camera attached to the moving road, smoothing the offsets and
// orientation in real time. No filtering of distance or control inputs.
export function cameraPose(st,p,was,view,dt,portrait,reduced) {
  const first=view===1,wide=view===2,lookahead=wide?24:clamp(6+st.speed*.44,7,15);
  const look=at(travel({...st},lookahead));
  const anticipation=wide||first?.32:.105;
  const slope=(look.y-p.y)/lookahead;
  const bank=clamp(Math.atan(p.bend*st.speed*st.speed/9.81),-.52,.52);
  const lean=reduced?0:bank*(first?.52:wide?.03:.15);
  const vibration=reduced?0:smooth(st.speed/5)*(.004*sin(st.s*1.4)+.002*sin(st.s*3.9));
  const lens=first?1.23:portrait?1.52:2.08;
  const rig={
    rear:first?-.023:wide?9.6:portrait?4.62:4.15,
    high:first?(portrait?1.39:1.465):wide?5.77:1.86,
    offset:first?0:wide?-1.2:1.08,
    tilt:slope*.78+p.grade*.22-(wide?.313:first?(portrait?.298:.263):portrait?.162:.117),
    bank:lean,
    fy:lens*(reduced?1:1-.09*smooth((st.speed-7)/12)),
    dx:mix(p.fx,look.fx,anticipation),dz:mix(p.fz,look.fz,anticipation),
    dir:st.dir
  };
  const snap=!was || was.dir!==st.dir || reduced || dt>.5;
  if(!snap){
    for(const key of ["rear","high","offset","tilt","bank","fy","dx","dz"]){
      const rate=key==="dx"||key==="dz"?16:key==="bank"?10:7;
      rig[key]=mix(was[key],rig[key],1-exp(-dt*rate));
    }
  }
  const {rear,high,offset,tilt,fy,dx,dz}=rig;
  const eye=add(pointAt(p,.1,1.41-offset),[-p.fx*rear,high-p.grade*rear+vibration,-p.fz*rear]);
  const pan=offset/(rear+1.07);
  const forward=unit([dx-p.fz*pan,tilt,dz+p.fx*pan]);
  const level=unit(cross(forward,UP)),vertical=cross(level,forward);
  const right=add(mul(level,cos(rig.bank)),mul(vertical,-sin(rig.bank)));
  return {eye,forward,right,up:cross(right,forward),fy,cockpit:rear<.87,rig};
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

function renderer(canvas){
  const gl=canvas.getContext("webgl2",{antialias:true,alpha:false,stencil:true,powerPreference:"high-performance"});
  if(!gl)throw Error("3D needs WebGL 2.");
  indexRoads();
  // A software rasteriser can block compositing even in a worker. Keep the
  // terrain and physics identical, with a coarser mesh and smaller buffer.
  const info=gl.getExtension("WEBGL_debug_renderer_info");
  const economy=!!info && /swiftshader|llvmpipe|softpipe|software rasterizer/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
  const program=gl.createProgram();
  for(const [src,type] of [[vertex,gl.VERTEX_SHADER],[fragment,gl.FRAGMENT_SHADER]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,src);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const uniform=name=>gl.getUniformLocation(program,name);
  const camera=["eye","forward","right","up","lens","time"].map(uniform);
  gl.uniform3fv(uniform("light"),unit([-.73,1,-.49]));
  gl.uniform1i(uniform("grain"),0);gl.uniform1i(uniform("forest"),1);
  const tex=textures(gl);
  const put=mesh=>{
    const obj={buffer:gl.createBuffer(),arms:mesh.arms};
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
  const controls=Object.fromEntries(["origin","jersey","complexion","helmet","roadNormal","basis","phase","tuck","action","spin","steer","actor","castShadow"]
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
  function actor({r,p,lane,kit,tuck,depth,cockpit},time,detail,shadow=false){
    const {fx,fz,grade,bend}=p;
    const {bike,pose}=models[Number(depth>detail)];
    const {angle,stand,spin,rpm}=r.pose;
    const rock=(.012+.067*stand)*sin(angle)*smooth(rpm/40);
    const tilt=clamp(Math.atan(bend*r.speed*r.speed/9.81),-.51,.51)+rock;
    const along=unit([fx,grade,fz]),side=unit([-fz,0,fx]),normal=cross(side,along);
    const roll=add(mul(side,cos(tilt)),mul(normal,-sin(tilt)));
    const up=add(mul(normal,cos(tilt)),mul(side,sin(tilt)));
    const foot=pointAt(p,r.edge>=8?.091:.042,lane);
    const wheel=spin;
    const phase=(angle/TAU%1+1)%1*count;
    const steer=Math.atan(1.01*bend);
    gl.uniform3fv(controls.origin,foot);gl.uniform3fv(controls.roadNormal,normal);
    gl.uniformMatrix3fv(controls.basis,false,[...roll,...up,...along]);
    gl.uniform3fv(controls.jersey,kits[kit]);gl.uniform3fv(controls.complexion,complexions[kit]);
    gl.uniform3fv(controls.helmet,kit?kits[kit]:WHITE);
    gl.uniform2f(controls.spin,cos(wheel),sin(wheel));
    gl.uniform2f(controls.steer,cos(steer),sin(steer));
    const look=clamp(bend*r.speed*1.8,-.36,.36)+.031*sin(time*1.39+kit);
    gl.uniform3f(controls.action,stand,look,.005*sin(time*3.92+kit));
    gl.uniform1f(controls.tuck,tuck-.055*r.pose.tuck);
    gl.uniform1i(controls.actor,1);
    draw(bike);
    gl.uniform1i(controls.actor,2);
    gl.uniform1f(controls.phase,phase-floor(phase));
    gl.bindBuffer(gl.ARRAY_BUFFER,pose((floor(phase)+1)%count).buffer);
    for(let i=4;i<6;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,48,12*(i-4));}
    gl.enableVertexAttribArray(6);gl.vertexAttribPointer(6,3,gl.FLOAT,false,48,36);
    draw(pose(floor(phase)),cockpit&&!shadow);
    for(let i=4;i<=6;i++)gl.disableVertexAttribArray(i);
  }
  function draw(obj,armsOnly=false) {
    if(!obj.count)return;
    gl.bindBuffer(gl.ARRAY_BUFFER,obj.buffer);
    for(let i=0;i<4;i++){ gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,48,12*i); }
    if(obj.index){
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,obj.index);
      if(armsOnly){
        for(const [offset,n] of obj.arms)gl.drawElements(gl.TRIANGLES,n,gl.UNSIGNED_SHORT,offset*2);
      }else gl.drawElements(gl.TRIANGLES,obj.indices,gl.UNSIGNED_SHORT,0);
    }
    const start=obj.offset||0;
    if(obj.count>start)gl.drawArrays(gl.TRIANGLES,start,obj.count-start);
  }
  const sky=new Mesh();sky.quad([-1,-1,0],[-1,1,0],[1,1,0],[1,-1,0],WHITE,UP,1);
  const backdrop=put(sky),tiles=new Map();
  const drop=o=>{gl.deleteBuffer(o.buffer);if(o.index)gl.deleteBuffer(o.index);};
  const quality=frameQuality(economy);
  let stream;
  let hills,origin,fence,markers=[],previous=0,rig;
  let frameStart=0,drawn=0,fps=0;
  function render(st,riders,view,now,position,budget,reduced,w=canvas.clientWidth,h=canvas.clientHeight,dpi=globalThis.devicePixelRatio||1){
    if (gl.isContextLost()) throw Error("Graphics interrupted.");
    // Do not queue multiple full scenes when a phone is still drawing the
    // last one. Sensor collection, trainer commands and DOM controls keep running.
    if(fence){
      if(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED)return markers;
      gl.deleteSync(fence);fence=null;
    }
    if(!w || !h)return [];
    const elapsed=previous?now-previous:0;
    const scale=quality.sample(elapsed,budget);
    const detail=economy||scale<.69?6:scale<.88?12:21;
    const ratio=min(dpi,1.7,sqrt((economy?152000:1680000)/(w*h)))*scale;
    if(canvas.width!==floor(w*ratio)||canvas.height!==floor(h*ratio)){
      canvas.width=floor(w*ratio);canvas.height=floor(h*ratio);
    }
    previous=now;
    gl.viewport(0,0,canvas.width,canvas.height);
    const p=at(st);
    const frame=cameraPose(st,p,rig,view,elapsed/1000,w<h,reduced);
    rig=frame.rig;
    const {eye,forward,right,up,fy,cockpit}=frame,fx=fy*h/w;
    const time=reduced?0:now/1000;
    for(const [k,v] of [eye,forward,right,up].entries())gl.uniform3fv(camera[k],v);
    gl.uniform2f(camera[4],fx,fy);gl.uniform1f(camera[5],time);
    const moved=origin?hypot(eye[0]-origin[0],eye[2]-origin[2]):0;
    if(!origin || moved>620){
      const prepared=stream?.take("hills");
      const valid=prepared && hypot(p.x-prepared.x,p.z-prepared.z)<375;
      origin=valid?[prepared.x,0,prepared.z]:eye;
      if(hills)drop(hills);
      hills=put(valid?prepared.m:distant(p.x,p.z,economy));
    }
    const tx=floor(p.x/tileSize),tz=floor(p.z/tileSize);
    for(const [key,t] of tiles)if(abs(t.x-tx)>2 || abs(t.z-tz)>2){
      drop(t.mesh);drop(t.shadow);tiles.delete(key);
    }
    const visible=[];
    for(let x=tx-2;x<=tx+2;x++)for(let z=tz-2;z<=tz+2;z++){
      const dx=(x+.5)*tileSize-p.x,dz=(z+.5)*tileSize-p.z;
      const along=dx*forward[0]+dz*forward[2],across=dx*right[0]+dz*right[2];
      if(along< -126 || abs(across)>max(0,along)/fx+180)continue;
      const key=id(x,z);
      if(!tiles.has(key)){
        const tile=stream?.take(key) || terrainTile(x,z,economy);
        tiles.set(key,{x,z,mesh:put(tile.m),shadow:put(tile.shadow)});
      }
      visible.push(tiles.get(key));
    }
    gl.clear(gl.DEPTH_BUFFER_BIT|gl.STENCIL_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);draw(backdrop);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    for(const t of visible)draw(t.mesh);
    draw(hills);
    const people=[],labels=[];
    const tuck=position==="drops"?-.115:position==="tops"?.113:0;
    people.push({r:st,p,lane:1.41,kit:0,tuck,depth:0,cockpit});
    for(const other of riders){
      const q=at(other), world=pointAt(q,2.12,other.lane),v=sub(world,eye);
      const dot=b=>v[0]*b[0]+v[1]*b[1]+v[2]*b[2],depth=dot(forward);
      if(depth<1 || depth>145 || abs(dot(right)*fx)>depth+2)continue;
      people.push({r:other,p:q,lane:other.lane,kit:other.kit,tuck:0,depth});
      if(other.label && depth<62)labels.push({x:.5+.5*fx*dot(right)/depth,y:.5-.5*fy*dot(up)/depth,text:other.label});
    }
    people.sort((a,b)=>a.depth-b.depth);people.length=min(people.length,economy?7:14);
    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    for(const t of visible)draw(t.shadow);
    gl.enable(gl.STENCIL_TEST);gl.stencilFunc(gl.EQUAL,0,255);gl.stencilOp(gl.KEEP,gl.KEEP,gl.INCR);
    gl.uniform1i(controls.castShadow,1);
    for(const a of people)if(a.depth<detail*2.6)actor(a,time,detail,true);
    gl.disable(gl.STENCIL_TEST);gl.depthMask(true);gl.disable(gl.BLEND);
    gl.uniform1i(controls.castShadow,0);
    for(const a of people)actor(a,time,detail);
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
    markers=labels;return labels;
  }
  function destroy(){
    stream?.close();
    if(fence)gl.deleteSync(fence);
    for(const t of tex)gl.deleteTexture(t);
    for(const t of tiles.values()){drop(t.mesh);drop(t.shadow);}
    tiles.clear();
    for(const model of models)for(const b of [...model.poses,model.bike])if(b)drop(b);
    if(hills)drop(hills);
    drop(backdrop);
    gl.deleteProgram(program);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
  return {render,destroy,get fps(){return fps;}};
}

// Large geometry builds and slow graphics drivers must not hold up the
// recorder, Bluetooth control or live presence. Keep only one frame in flight.
if(typeof WorkerGlobalScope!=="undefined" && self instanceof WorkerGlobalScope){
  let scene;
  self.onmessage=({data})=>{
    try{
      if(data.key!=null)buildLandscape(data);
      else if(data.canvas)scene=renderer(data.canvas);
      else self.postMessage({labels:scene.render(...data),fps:scene.fps});
    }catch(error){self.postMessage({error:error.message});}
  };
}

export function createScene(canvas){
  if(!canvas.transferControlToOffscreen || typeof Worker==="undefined")return renderer(canvas);
  let worker,local,failed=false,pending=false,labels=null,fps=0;
  try{
    worker=new Worker(new URL("./alpine-scene.js",import.meta.url),{type:"module"});
    const offscreen=canvas.transferControlToOffscreen();
    worker.onmessage=({data})=>{
      if(data.error)failed=true;
      else {labels=data.labels;fps=data.fps;}
      pending=false;
    };
    worker.onerror=()=>{failed=true;};
    worker.postMessage({canvas:offscreen},[offscreen]);
  }catch{
    worker?.terminate();failed=true;
  }
  return {
    render(...args){
      if(failed){
        worker?.terminate();worker=null;failed=false;
        // Some engines expose OffscreenCanvas but only support WebGL on
        // the main thread. A transferred canvas cannot be reclaimed.
        const fresh=canvas.cloneNode(false);
        canvas.replaceWith(fresh);
        local=renderer(fresh);
      }
      if(local)return local.render(...args);
      if(!pending){
        pending=true;
        worker.postMessage([...args,canvas.clientWidth,canvas.clientHeight,window.devicePixelRatio||1]);
      }
      return labels;
    },
    get fps(){return local?.fps||fps;},
    destroy(){worker?.terminate();local?.destroy();}
  };
}
