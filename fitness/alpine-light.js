import {markings,portal} from "./alpine-course.js";
// All colours and directions used by the sky, materials and cast shadows
// come from one sun. Spectators follow the broadcasting rider's preset.
export const lighting={
  day:{name:"Alpine day",sun:[.48,.84,-.91],sky:[.105,.427,.789],horizon:[.724,.848,.949],
    fill:[.496,.595,.748],beam:[.855,.756,.57],glow:[1,.915,.781],twilight:0},
  gold:{name:"Golden hour",sun:[1,.297,-.233],sky:[.166,.419,.676],horizon:[.956,.673,.485],
    fill:[.492,.489,.614],beam:[1.19,.79,.393],glow:[1,.727,.338],twilight:.34},
  dusk:{name:"Blue hour",sun:[.96,.182,-.47],sky:[.087,.137,.366],horizon:[.669,.508,.679],
    fill:[.339,.412,.626],beam:[.74,.387,.291],glow:[1,.536,.401],twilight:1}
};

const night={sun:[-.55,.43,-.76],sky:[.012,.029,.104],horizon:[.126,.208,.356],
  fill:[.24,.32,.51],beam:[.38,.45,.59],glow:[.69,.81,1],twilight:1};
lighting.night={...night,name:"Moonlight"};
lighting.dawn={name:"First light",sun:[-.91,.205,.3],sky:[.19,.344,.655],horizon:[1,.75,.653],
  fill:[.47,.505,.73],beam:[1.05,.646,.403],glow:[1,.665,.46],twilight:.55};
const phases=[lighting.day,lighting.gold,lighting.dusk,night,lighting.dawn,lighting.gold,lighting.day];
// A shared 48-minute solar cycle, quantised to avoid invalidating the
// shadow atlas every frame. Fixed light presets remain available.
export function dayCycle(now=Date.now()){
  const f=now/480000%6,a=phases[Math.floor(f)],b=phases[Math.floor(f)+1];
  const t=.5-.5*Math.cos(Math.PI*(f%1));
  const blend=(a,b)=>a+(b-a)*t;
  const result={twilight:blend(a.twilight,b.twilight)};
  for(const k of ["sun","sky","horizon","fill","beam","glow"])result[k]=a[k].map((x,i)=>blend(x,b[k][i]));
  return result;
}
export function makeProgram(gl,vs,fs){
  const program=gl.createProgram();
  for(const [src,type] of [[vs,gl.VERTEX_SHADER],[fs,gl.FRAGMENT_SHADER]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,src);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  return program;
}

// A stationary, texel-aligned sun camera. Only redraw the static shadow map
// after 20 metres of travel or a lighting change. The riders have their own
// road-plane projection and never invalidate the cached scenery.
const depthVertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 p;
layout(location=1) in vec3 n;
layout(location=3) in vec3 st;
uniform vec3 anchor;
uniform mat3 sunView;
out vec2 uv;
flat out int leaf;
void main(){
  int kind=int(st.z+.5);
  leaf=kind==6 ? 1 : 0;
  uv=st.xy;
  vec3 q=sunView*(p-anchor);
  if(leaf==1)q.x+=n.x/64.;
  if(kind==29 || kind==30 || kind==32 || kind==5 || kind==9 || kind==13 || kind==16 || kind==20 ||
    kind==39 || kind==25 || kind==26)q.z=2.;
  gl_Position=vec4(q,1.);
}`;
const depthFragment=`#version 300 es
precision highp float;
in vec2 uv;
flat in int leaf;
uniform sampler2D forest;
void main(){if(leaf==1 && texture(forest,uv).a<.45)discard;}`;

export function sunlight(gl,program,economy){
  const size=economy?256:1024;
  const shadow=gl.createTexture(),target=gl.createFramebuffer();
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D,shadow);
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,size,size);
  for(const param of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,param,gl.LINEAR);
  for(const param of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,param,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);
  gl.bindFramebuffer(gl.FRAMEBUFFER,target);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,shadow,0);
  gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
  const available=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  const depth=available?makeProgram(gl,depthVertex,depthFragment):null;
  const uniform=name=>gl.getUniformLocation(program,name);
  gl.uniform1i(uniform("occlusion"),2);
  gl.uniform1i(uniform("shadows"),Number(available));
  let previous,center,matrix,stamp,dynamic;
  function update(p,mode,visible,draw){
    const tick=Math.floor(Date.now()/3000);
    if(mode==="cycle"&&stamp!==tick){stamp=tick;dynamic=dayCycle();}
    const set=mode==="cycle"?dynamic:Object.hasOwn(lighting,mode)?lighting[mode]:lighting.day;
    if(previous===set && Math.hypot(p.x-center[0],p.y-center[1],p.z-center[2])<20)return;
    const [x,y,z]=set.sun.map(n=>n/Math.hypot(...set.sun));
    const h=Math.hypot(x,z),side=[z/h,0,-x/h],top=[-x*y/h,h,-z*y/h];
    if(previous!==set){
      const dir=[x,y,z];
      for(const name of ["sky","horizon","fill","beam","glow"])gl.uniform3fv(uniform(name),set[name]);
      gl.uniform1f(uniform("twilight"),set.twilight);
      gl.uniform3fv(uniform("light"),dir);
      matrix=dir.flatMap((n,i)=>[side[i]/64,top[i]/64,-n/180]);
      previous=set;
    }
    center=[p.x,p.y,p.z];
    if(!available)return;
    const texel=128/size;
    for(const axis of [side,top]){
      const a=axis[0]*p.x+axis[1]*p.y+axis[2]*p.z;
      const delta=Math.round(a/texel)*texel-a;
      center=center.map((n,i)=>n+axis[i]*delta);
    }
    gl.useProgram(depth);
    gl.uniform1i(gl.getUniformLocation(depth,"forest"),1);
    gl.uniform3fv(gl.getUniformLocation(depth,"anchor"),center);
    gl.uniformMatrix3fv(gl.getUniformLocation(depth,"sunView"),false,matrix);
    gl.bindFramebuffer(gl.FRAMEBUFFER,target);
    gl.viewport(0,0,size,size);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    for(const tile of visible){
      const dx=tile.cx-p.x,dz=tile.cz-p.z;
      if(Math.abs(dx)<210 && Math.abs(dz)<210)draw(tile);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
    gl.useProgram(program);
    gl.uniform3fv(uniform("anchor"),center);
    gl.uniformMatrix3fv(uniform("sunView"),false,matrix);
  }
  return {update,destroy(){
    if(depth)gl.deleteProgram(depth);
    gl.deleteFramebuffer(target);gl.deleteTexture(shadow);
  }};
}


export const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 p;
layout(location=1) in vec3 n;
layout(location=2) in vec3 rgb;
layout(location=3) in vec3 st;
layout(location=4) in vec3 nextP;
layout(location=5) in vec3 nextN;
layout(location=6) in vec3 nextStand;
uniform vec3 eye,forward,right,up,light;
uniform vec3 origin,jersey,complexion,helmet,shoe,paint,roadNormal;
uniform vec3 fit,shades,drive;
uniform vec4 trim;
uniform highp int bib;
uniform vec2 equipment,downwind;
uniform vec4 weather;
uniform mat3 basis;
uniform float phase,tuck,time,transport;
uniform vec3 action;
uniform float shifting,flutter;
uniform vec2 spin,steer,chassis;
uniform float spraySpeed;
uniform int actor,castShadow;
uniform vec2 lens;
out vec3 point,N,tint;
out vec2 uv;
flat out int kind;
void main(){
  tint=rgb; N=n; kind=int(st.z+.5); uv=st.xy; point=p;
  if(actor==4){
    // Fling droplets off both contact patches. Keep the fan in the bike
    // frame on bends and let the crosswind catch it as it disperses.
    float age=fract(time*(2.1+n.z)+n.x+origin.x*.0002);
    float rise=4.*age*(1.-age)*(.13+.58*n.z)*spraySpeed;
    vec3 spray=vec3((n.y-.5)*age*.67,rise,p.z-.15-age*(.31+1.32*spraySpeed));
    point=origin+basis*spray+(right*uv.x+up*uv.y)*(.014+.018*age);
    point.xz+=downwind*weather.w*age*age*.32;
    tint.r=(1.-age)*spraySpeed;
  }else if(actor>0){
    vec3 pos=p;
    if(actor==2){
      if((rgb.r==-2.&&bib==0)||(rgb.r==-3.&&fit.z==0.)){
        gl_Position=vec4(0.,0.,2.,1.);return;
      }
      // Each pose contains the delta to a second IK solution with the
      // hips forward and clear of the saddle. The cleats stay planted.
      pos=mix(p,nextP,phase)+action.x*mix(st,nextStand,phase);
      N=mix(n,nextN,phase);
      float torso=smoothstep(1.05,1.43,pos.y);
      float head=smoothstep(1.418,1.47,pos.y);
      float yaw=head*action.y;
      // Keep wrist and cleat contact fixed while changing silhouette.
      float upper=smoothstep(.9,1.17,pos.y)*(1.-smoothstep(1.3,1.43,pos.y-action.x*.084));
      float jaw=1.-smoothstep(1.43,1.53,pos.y-action.x*.084);
      pos.x*=1.+fit.x*upper+fit.y*head*jaw;
      if(rgb.r==-3.)pos.y-=fit.z==2.?.019:0.;
      mat2 turn=mat2(cos(yaw),-sin(yaw),sin(yaw),cos(yaw));
      pos.xz=turn*(pos.xz-vec2(0.,.33))+vec2(0.,.33);
      N.xz=turn*N.xz;
      pos.y+=(tuck+action.z)*torso;
      pos.z-=.43*tuck*torso;
      pos.x-=shifting*.017*smoothstep(.13,.20,pos.x)*smoothstep(.28,.52,pos.z);
      // Pose textures carry joint deltas in st. The original fabric is
      // identified by its kit swatch before the material pass below.
      float chest=torso*(1.-head);
      pos.x+=chest*pos.x*action.z*2.7;
      if(rgb.r<0.&&rgb.r>=-1.&&rgb.g==0.&&rgb.b==0.){
        float wave=sin(pos.x*87.+pos.y*51.+time*17.)+.46*sin(pos.z*102.-time*24.);
        pos+=N*(flutter*.0028*wave*chest);
      }
    }else if(kind==35){
      mat2 crank=mat2(drive.x,drive.y,-drive.y,drive.x);
      pos.yz=crank*(p.yz-vec2(.277,0.))+vec2(.277,0.);
      N.yz=crank*N.yz;
    }else if(kind==8){
      // The wheel spins about its hub. The front wheel steers into the bend.
      vec2 axle=vec2(.342,st.x);
      float radius=length(pos.yz-axle);
      if(abs(radius-.294)<.004 && equipment.y>0.)
        pos.yz=axle+(pos.yz-axle)*(equipment.y==2.&&st.x<0.?.02:.84);
      if(equipment.x==4.)pos.x*=1.22;
      mat2 rolling=mat2(spin.x,spin.y,-spin.y,spin.x);
      pos.yz=axle+rolling*(pos.yz-axle);
      N.yz=rolling*N.yz;
      if(st.x>0.){
        mat2 steering=mat2(steer.x,-steer.y,steer.y,steer.x);
        pos.xz=steering*(pos.xz-vec2(0.,st.x))+vec2(0.,st.x);
        N.xz=steering*N.xz;
      }
    }
    if(actor==1 && rgb.r<0.)pos.x*=equipment.x==3.?1.28:equipment.x==1.?1.16:equipment.x==2.?.92:1.;
    if(actor==2||actor==1&&kind!=8){
      float flex=mix(chassis.x,chassis.y,smoothstep(-.428,.582,pos.z));
      pos.y+=flex*smoothstep(.34,.83,pos.y)*(actor==2?1.-.52*smoothstep(1.,1.4,pos.y):1.);
    }
    point=origin+basis*pos;
    N=basis*N;
    // The clear-coated frame, technical fabric and exposed skin scatter light differently.
    kind=actor==1 || actor==3 || rgb.b>0. && rgb.r<0. ? 8 : rgb.r<0. && rgb.g>0. ? 15 : 14;
    if(actor==2 && rgb.r<0. && rgb.g==0. && rgb.b==0.){
      kind=17;uv=pos.xz;
    }
    if(rgb.r<0.) tint=-rgb.r*(rgb.g>0.?complexion:rgb.b>1.?shoe:rgb.b>0.?helmet:actor==1?paint:jersey);
    if(actor==2){
      if(rgb.r==-2.){kind=33;uv=rgb.gb;}
      if(rgb.r==-3.){kind=14;tint=mix(vec3(.118,.065,.045),complexion,fit.z==1.?.36:.08);}
      if(rgb.r==-4.){kind=8;tint=shades;}
      if(trim.a>0.&&rgb.r==1.&&rgb.b==1.&&pos.y>.97)tint=trim.rgb;
    }else if(actor==1&&int(st.z+.5)==36){
      // 48 links advance per crank revolution. The lower run returns
      // towards the rear sprocket and stops with the pedals on descents.
      kind=36;
      uv.x=sign(p.y-.277)*p.z*78.74-drive.z;
    }
    if(actor==1&&equipment.y==3.&&st.x!=0.&&abs(length(p.yz-vec2(.342,st.x))-.294)<.008)
      tint=vec3(.99,.68,.106);
    if(castShadow==1){
      vec3 ray=vec3(-light.x,-max(.222,light.y),-light.z);
      point+=ray*((dot(origin-point,roadNormal)+.009)/min(-.11,dot(ray,roadNormal)));
      kind=7;uv=vec2(0.);tint=vec3(.57);
    }
  }
  if(kind==1){
    point=eye+forward+right*p.x/lens.x+up*p.y/lens.y;
    gl_Position=vec4(p.xy,1.,1.);
    return;
  }
  if(kind==6){
    float gust=sin(.87*time+.08*p.x+.046*p.z)+.32*sin(2.1*time+.22*p.z);
    point.xz+=normalize(right.xz)*n.x+downwind*(.235+.108*gust)*weather.w*n.y;
  }
  if(kind==9)point.xz+=downwind*weather.w*uv.y*(.123+.058*sin(3.*time+.7*p.x+.33*p.z));
  if(kind==28 && uv.x>=0.){
    // The hoop turns on its bridle. Gravity bends the tail more than
    // the mouth, with a travelling ripple that vanishes in still air.
    vec3 along=vec3(downwind.x,0.,downwind.y),side=vec3(-along.z,0.,along.x);
    float t=uv.x,slack=1.-weather.w,angle=slack*(1.24+.156*t);
    float pitch=slack*(1.24+.312*t);
    vec3 radial=side*n.x+(along*sin(pitch)+vec3(0.,cos(pitch),0.))*n.y;
    float wave=7.*time-10.*t+.3*p.x+.17*p.z;
    float ripple=weather.w*t*t;
    point+=along*(.72+2.76*t*cos(angle))+radial*uv.y;
    point.y+=-2.76*t*sin(angle)+.055*ripple*cos(wave);
    point+=side*.112*ripple*sin(wave);
    N=radial;
  }
  if(kind==30){
    float spinAngle=time*weather.w*.83;
    vec2 blade=mat2(cos(spinAngle),-sin(spinAngle),sin(spinAngle),cos(spinAngle))*uv;
    point.xz+=n.xz*blade.x;
    point.y+=blade.y;
    N=vec3(-n.z,0.,n.x);
  }
  if(kind==21){
    point.xz+=vec2(sin(5.*time+uv.x),cos(5.*time+uv.x))*.21*uv.y;
    point.y+=.075*sin(10.*time+uv.x)*uv.y;
  }
  if(kind==22)point.y-=uv.y*.23*(.5+.5*sin(time*1.41+uv.x));
  if(kind==25||kind==26){
    // Exact 80 and 20 second periods divide the shared 2640 s clock.
    float journey=kind==25?90.*sin(.07853981634*transport):mod(13.2*transport+132.,264.)-132.;
    point.xz+=uv*journey;
    if(kind==25)point.y+=.0015*journey*journey+.085*journey;
  }
  if(kind==13){
    // A small flock glides in a slow circle above the valley.
    float a=transport*.07853981634+uv.y;
    point.xz+=vec2(sin(a)*78.,cos(a)*67.);
    point.y+=3.*sin(a*2.)+uv.x*(.18+.38*sin(a*51.+uv.y)*smoothstep(.3,.9,sin(a*5.)));
  }
  if(kind==37||kind==38){
    // Swing around the mooring or steer tangent to a 40 m sailing turn.
    float seed=dot(uv,vec2(.18,.21));
    float swell=seed+transport*1.570796327;
    float a=kind==37?.13*sin(seed+transport*.314159265):seed+transport*.052359878;
    mat2 turn=mat2(cos(a),sin(a),-sin(a),cos(a));
    vec2 center=uv+(kind==38?turn*vec2(0.,-40.):vec2(0.));
    vec2 local=p.xz-uv;
    float roll=(.022+.033*weather.w)*sin(swell);
    point.xz=center+turn*(local+vec2(0.,roll*p.y));
    point.y+=.095*cos(swell)-roll*local.y;
    N.xz=turn*n.xz;
  }
  if(kind==41){
    float drift=transport*.02617993878+uv.x;
    float heat=transport*.314159265+uv.x;
    point.xz+=vec2(28.*sin(drift),23.*cos(drift))+downwind*weather.w*11.;
    point.y+=5.*sin(3.*drift)+1.46*sin(heat);
    uv.x=smoothstep(.77,.95,cos(heat));
  }
  vec3 d=point-eye;
  float z=dot(d,forward);
  gl_Position=vec4(dot(d,right)*lens.x,dot(d,up)*lens.y,z*1.000009-.26,z);
}`;

// Material ids are shared with the terrain meshes. A single opaque pass
// shades the world, with the same height haze on trees, cliffs and riders.
export const fragment=`#version 300 es
precision highp float;
in vec3 point,N,tint;
in vec2 uv;
flat in int kind;
uniform vec3 eye,light,sky,horizon,fill,beam,glow,anchor;
uniform mat3 sunView;
uniform sampler2D grain,forest,ridge;
uniform highp sampler2DShadow occlusion;
uniform bool shadows;
uniform float time,twilight,kitIndex,season,front,detailLevel,opacity,shelter,seaAir;
uniform vec4 trim,headlamp;
uniform highp int bib;
uniform vec2 downwind;
uniform vec4 weather;
out vec4 pixel;

float noise2(vec2 p){return texture(grain,p).r;}
float sq(float x){return x*x;}
// A compact printed race number, readable without a per-rider atlas.
float numberInk(vec2 p){
  int mask[10]=int[10](63,6,91,79,102,109,125,7,127,111);
  int count=bib>=100?3:bib>=10?2:1;
  float x=(p.x-.5)*3.45+.5*float(count);
  int cell=int(floor(x));
  int factor=cell==count-3?100:cell==count-2?10:1;
  int bits=mask[(bib/factor)%10];
  vec2 q=vec2(fract(x)-.5,(p.y-.5)*2.08);
  float y=abs(q.y);
  int vertical=q.x>0.?(q.y>0.?2:4):(q.y>0.?32:16);
  int horizontal=y<.3?64:q.y>0.?1:8;
  float d=2.;
  if((bits&vertical)!=0)d=min(d,max(abs(abs(q.x)-.31),abs(y-.3)-.31));
  if((bits&horizontal)!=0)d=min(d,max(abs(y-(horizontal==64?0.:.6)),abs(q.x)-.34));
  float aa=clamp(length(fwidth(p))*.78,.007,.08);
  return cell>=0&&cell<count?1.-smoothstep(.083-aa,.094+aa,d):0.;
}
vec3 film(vec3 c){
  // A soft shoulder preserves the colour of snow and the sunlit jersey.
  vec3 hi=max(c-.79,0.);
  return min(c,vec3(.79))+hi/(1.+hi*4.2);
}
float visibility(float d,float facing){
  if(!shadows || d>43.)return 1.;
  vec3 q=.5+.5*(sunView*(point-anchor));
  q.z-=(.068+.196*(1.-facing))/360.;
  float lit=texture(occlusion,q);
#ifndef SOFTWARE
  if(d<28. && lit>.001){
    vec2 dxy=.77/vec2(textureSize(occlusion,0));
    lit=(lit*2.+texture(occlusion,q+vec3(dxy,0.))+texture(occlusion,q-vec3(dxy,0.))+
      texture(occlusion,q+vec3(dxy.x,-dxy.y,0.))+texture(occlusion,q+vec3(-dxy.x,dxy.y,0.)))/6.;
  }
#endif
  return mix(lit,1.,smoothstep(29.,43.,d));
}
vec3 skyColour(vec3 v,float sun,vec3 haze){
  float h=max(0.,v.y);
  vec3 c=mix(haze,sky,1.-exp(-4.6*h));
  c*=1.-.43*smoothstep(.32,1.,h);
  // Sunlit cloud tops and a lower, soft layer moving at a separate speed.
  vec2 k=v.xz/(h+.081)*vec2(.128,.194)+vec2(time*.00034,0.)+eye.xz*.000036;
  float broad=noise2(k);
  float clouds=broad*.65+.24*noise2(k*2.97)+.11*noise2(k*7.7+time*.00041);
  // Sample cloud density along the view through a shallow cloud layer.
  if(detailLevel>1.5 && h>.03){
    float density=0.,scatter=0.;
    for(int j=0;j<5;j++){
      float u=float(j)*.25;
      float shell=clamp((noise2(k*(1.+u*.055)+.015*u*light.xz)+.38*noise2(4.*k+u*.035)-.61)*3.,0.,1.);
      float trans=(1.-density)*shell*.48;
      scatter+=trans*(1.-.63*noise2(k+.046*light.xz+u*.024));
      density+=trans;
    }
    clouds=mix(clouds,.39+.29*density,.49);
    c+=glow*scatter*(.07+.21*pow(sun,8.));
  }
  float wall=front*smoothstep(-.37,.85,dot(v.xz,vec2(-.85,.52)))*(1.-smoothstep(.11,.56,h));
  float mask=smoothstep(.501,.63,clouds+.13*weather.x+.15*wall)*smoothstep(.0,.16,h);
  float rim=smoothstep(.028,.137,clouds-noise2(k+light.xz*.011));
  vec3 low=mix(vec3(.69,.77,.865),sky*.86+.077,twilight);
  vec3 high=mix(vec3(1.04,1.025,1.01),glow*.98,twilight);
  c=mix(c,mix(low,high,clamp(.46+(clouds-.6)*2.4+rim,0.,1.)),mask*.96);
  c+=glow*(.24*pow(sun,16.)+.56*pow(sun,240.)+2.4*smoothstep(.99965,.99992,sun))*(1.-.77*mask);
  float night=1.-smoothstep(.03,.19,sky.r+sky.g);
  float moon=max(0.,dot(v,normalize(vec3(.36,.27,-.89))));
  c+=vec3(.71,.84,1.)*(1.-mask)*night*(.32*pow(moon,190.)+1.83*smoothstep(.99956,.99966,moon));
  c=mix(c,vec3(.205,.265,.362),wall*(.27+.39*mask));
  vec2 star=v.xy*480.+v.z*162.;
  float spark=texture(grain,(floor(star)+.5)/512.,-5.).g;
  c+=night*(1.-mask)*smoothstep(.996,1.,spark)*(.85-.82*length(fract(star)-.5));
  return mix(c,vec3(.56,.655,.717)*(.42+fill),weather.x*.65);
}
vec3 lake(vec3 v,float d,vec3 haze){
  // Intersect the reflected ray with the distant terrain's azimuth profile.
  // The profile comes from the same mesh as the visible mountains.
  vec2 wind=point.xz*vec2(.018,.053);
  vec2 a=texture(grain,wind+time*vec2(.006,.009)).ba-.5;
  vec2 b=texture(grain,wind.yx*1.82-time*vec2(.016,.009)).ba-.5;
  vec3 n=normalize(vec3(.33*a.x+.19*b.y,1.,.54*a.y+.31*b.x));
  vec3 r=reflect(v,n);
  vec2 band=texture(ridge,vec2(atan(r.x,r.z)/6.2831853,.5)).rg;
  float line=band.r*1.3;
  float mount=smoothstep(-.036,.036,line-r.y);
  vec3 reflection=mix(mix(haze,sky,smoothstep(.012,.59,r.y)),mix(sky*.62,fill,band.g),mount);
  float f=pow(1.-clamp(dot(-v,n),0.,1.),4.);
  vec3 base=mix(vec3(.046,.625,.63),vec3(.026,.32,.443),smoothstep(16.,115.,d))*(fill+.53*beam);
  vec3 c=mix(base,reflection,.15+.69*f);
  float spec=max(0.,dot(r,light));
  return c+glow*(.14*pow(spec,28.)+2.1*pow(spec,560.))+.055*(a.y+b.x);
}
vec3 land(vec3 normal,float d){
#ifdef SOFTWARE
  vec4 a=texture(grain,point.xz*.0029+point.y*vec2(.00078,.0021));
  vec4 b=texture(grain,point.xz*.042);
  float n=.7*a.r+.3*b.r;
  vec3 c=mix(vec3(.16,.295,.115),vec3(.527,.641,.237),n);
  c=mix(c,vec3(.065,.215,.139),tint.r*smoothstep(30.,150.,d));
  c=mix(c,mix(vec3(.265,.413,.126),vec3(.754,.623,.245),uv.x),tint.g);
  c=mix(c,vec3(.912,.796,.56),tint.b);
  float cliff=smoothstep(.09,.326,1.-normal.y+.00021*point.y+.23*(n-.5));
  c=mix(c,vec3(.411,.396,.389),cliff);
  // Wind scours steep faces even above the snowline. Preserve blue
  // shadows and visible stone seams on the lower resolution path too.
  float snow=smoothstep(1420.,1950.,min(point.y,2290.)+1020.*(n-.5)-3300.*(1.-normal.y));
  c=mix(c,mix(vec3(.48,.593,.74),vec3(.835,.884,.936),smoothstep(.29,.67,n)),snow);
  return c*uv.y*(.46+.86*n+.25*b.g);
#else
  vec2 pos=point.xz;
  float y=point.y;
  // Two sloping projections break up vertical smears on steep rock faces.
  vec2 outcrop=pos+vec2(.38,.75)*y;
  vec2 face=vec2(.88*pos.x-.47*pos.y,y+.18*pos.y+.21*pos.x);
  vec4 broad=texture(grain,outcrop*.00138);
  vec4 mid=texture(grain,outcrop*.0097+vec2(1.,-.23)*broad.r*.22);
  vec4 closeup=texture(grain,pos*.079);
  float speckle=texture(grain,pos*.151).g;
  float mixin=.47*broad.r+.32*mid.r+.21*closeup.r;
  vec3 grass=mix(vec3(.097,.212,.105),vec3(.638,.691,.31),smoothstep(.22,.735,mixin));
  float trees=smoothstep(26.,146.,d)*tint.r;
  grass=mix(grass,vec3(.06,.19,.138)*(.65+mid.r*.73),trees);
  grass=mix(grass,vec3(.526,.485,.274),smoothstep(535.,1220.,y));
  vec2 farm=vec2(dot(pos,vec2(.866,.5)),dot(pos,vec2(-.5,.866)));
  vec2 edge=fract(farm/vec2(132.,88.));
  float row=(.5+.5*cos(farm.x*5.3))*(1.-smoothstep(32.,92.,d));
  vec3 crop=mix(vec3(.196,.395,.103),vec3(.835,.657,.28),uv.x);
  crop*=.59+.4*mid.r+.14*row+.22*closeup.r;
  crop=mix(vec3(.181,.289,.099),crop,smoothstep(.011,.049,min(edge.x,edge.y)));
  grass=mix(grass,crop,tint.g*.87);
  float dune=sin(farm.x*13.+2.*sin(farm.y*1.6)+closeup.r*5.);
  vec3 sand=vec3(.897,.753,.516)*(.84+.31*mid.r+.037*dune*(1.-smoothstep(5.,55.,d)));
  grass=mix(grass,sand,tint.b);
  // Small stems and flowers break up large patches seen at shallow angles.
  vec4 turf=texture(grain,pos*.022,-.51);
  float flecks=smoothstep(.69,.825,turf.g)*smoothstep(.495,.65,closeup.r)*(1.-tint.b);
  grass*=.53+.35*closeup.r+.18*speckle+.46*turf.g;
  grass=mix(grass,vec3(.982,.656,.35),.7*flecks);
  float steep=1.-normal.y;
  float cliff=smoothstep(.055,.3,steep+.27*(mixin-.58)+smoothstep(425.,1310.,y)*.17);
  vec4 strata=texture(grain,face*vec2(.0046,.0021)+.079*mid.r);
  float crease=abs(strata.r-.48);
  float fracture=.68*strata.r+.32*mid.r;
  vec3 stone=mix(vec3(.098,.121,.171),vec3(.658,.597,.534),smoothstep(.22,.76,fracture));
  stone*=.66+.36*smoothstep(.008,.082,crease)+.25*(closeup.r-.39);
  vec3 c=mix(grass,stone,cliff);
  c=mix(vec3(.71,.66,.47),c,smoothstep(1.,6.,y));
  float line=min(y,2290.)-1490.+(broad.r-.5)*1080.+(fracture-.5)*785.-3340.*steep;
  float drift=smoothstep(.19,.67,.6*mid.r+.25*broad.r+.15*closeup.r);
  vec3 ice=mix(vec3(.438,.576,.749),vec3(.842,.889,.945),drift);
  c=mix(c,ice,smoothstep(-104.,215.,line));
  return c*uv.y*(.81+.36*mid.r);
#endif
}

// Coverage rather than a hard step keeps paint and studs stable in motion.
// Once the pixel footprint spans a repeat, show its average coverage.
float band(float pos,float radius,float aa){
  return (1.-smoothstep(radius-aa,radius+aa,abs(pos)))*min(1.,radius/aa);
}
float repeatPaint(float metres,float period,float duty,float aa){
  float t=abs(fract(metres/period)-.5);
  float blur=min(.5,aa/period);
  return mix(1.-smoothstep(.5*duty-blur,.5*duty+blur,t),duty,smoothstep(.12,.48,blur));
}

vec3 asphalt(vec3 v,vec3 normal){
  // Overlapping fork surfaces share one continuous patch of aggregate.
  // Only the exposed verge and the seam between diverging lanes get paint.
  if(kind==39){
    vec4 g=texture(grain,point.xz*.051);
    vec3 sharedRoad=mix(vec3(.132,.151,.184),vec3(.391,.399,.409),g.r*.47+g.g*.53);
    float x=abs(uv.x);
    // Shared seams collapse to x=0. Only exposed shoulders get an edge.
    float line=band(x-3.54,.079,max(.008,fwidth(uv.x)*.58));
    float edge=smoothstep(1.,8.,abs(tint.b));
    // A broken guide follows the common seam on longer, shallow forks.
    // Close to the hub the lanes converge, leaving an open crossing.
    float guide=band(tint.g,.072,max(.008,fwidth(tint.g)*.58));
    guide*=repeatPaint(tint.b,5.5,.41,max(.008,fwidth(tint.b)*.55));
    float ink=max(line*edge,guide*smoothstep(25.,32.,tint.b));
    sharedRoad=mix(sharedRoad,vec3(.942,.94,.883),ink*(.61+.38*g.g));
    return mix(sharedRoad,vec3(.55,.5,.44)*(.64+.71*g.g),edge*smoothstep(3.92,4.04,x+.17*(g.r-.5)));
  }
  float x=abs(uv.x);
  vec4 stone=texture(grain,uv*.051);
  vec4 aggregate=texture(grain,uv*.17);
  float patches=noise2(uv*vec2(.087,.009));
  float coarse=stone.g*.47+stone.r*.27+patches*.26;
  vec3 c=mix(vec3(.132,.151,.184),vec3(.391,.399,.409),coarse);
  // Polished tyre tracks, centre seam, fine aggregate and eroded paint.
  float worn=exp(-7.*sq(abs(x-1.84)-.755));
  c+=.027*worn-.018*exp(-24.*x)+.082*(aggregate.g-.5);
  vec3 micro=normalize(normal+vec3(stone.b-.5,0.,stone.a-.5)*.29);
  c+=vec3(.88,.908,.984)*pow(max(0.,dot(reflect(v,micro),light)),23.)*(.056+.063*worn);
  float w=max(.008,fwidth(uv.x)*.58);
  float along=max(.008,fwidth(uv.y)*.55);
  int style=int(tint.g+.5);
  float dist=abs(tint.b);
  bool village=style==${markings.local};
  bool yellow=style==${markings.doubleYellow};
  bool paired=yellow||style==${markings.doubleWhite};
  float paint=clamp(.61+.4*stone.g+.22*aggregate.g-.46*smoothstep(.72,.92,aggregate.r),0.,1.);
  vec3 ivory=vec3(.942,.94,.883);
  float shoulder=band(x-3.54,village?.056:.079,w);
  if(village)shoulder*=repeatPaint(uv.y,4.,.57,along);
  float centre=band(paired?x-.125:x,paired?.057:.069,w);
  if(village)centre=0.;
  else if(style==${markings.broken}||style==${markings.warning}){
    // Lengthen the broken line on the approach, then go solid.
    float duty=style==${markings.warning}?.66:.33;
    centre*=mix(1.,repeatPaint(uv.y,9.,duty,along),smoothstep(22.,39.,dist));
  }
  // Opposing lanes share the same geometry. The distance sign selects
  // the approaching rider's side even when the road is ridden backwards.
  float warning=0.;
  if(dist<38.){
    float side=uv.x*sign(tint.b);
    float aa=min(along,.35);
    float d=dist-10.;
    float outline=max(abs(side-1.8)-.63+.235*d,abs(d)-1.35);
    float triangle=band(outline,.085,w+.24*aa);
    float giveWay=band(dist-3.,.16,aa)*repeatPaint(side,.82,.65,w);
    float lane=smoothstep(.16,.16+w,side)*(1.-smoothstep(3.4-w,3.4,side));
    warning=max(triangle,giveWay)*lane;
    // A neat break before the mouth keeps lines out of the shared apron.
    centre*=smoothstep(2.4-aa,2.4+aa,dist);
    shoulder*=smoothstep(.8-aa,.8+aa,dist);
  }
  c=mix(c,ivory,max(shoulder,warning)*paint);
  c=mix(c,yellow?vec3(1.,.739,.139):ivory,centre*paint);
#ifndef SOFTWARE
  // Paired reflective road studs, inset from the white edge lines.
  float stud=band(x-3.31,.058,w)*band(mod(uv.y,12.)-6.,.089,along);
  c=mix(c,vec3(1.08,.984,.77),stud*smoothstep(3.,6.,dist)*(.64+.36*twilight));
#endif
  float gravel=smoothstep(3.91,4.04,x+.23*(aggregate.r-.5));
  c=mix(c,vec3(.553,.509,.437)*(.64+.71*stone.g),gravel);
  return c*tint.r;
}

void main(){
  vec3 v=point-eye;
  float d=length(v);
  v/=max(.0001,d);
  float sun=max(0.,dot(v,light));
  vec3 haze=mix(horizon,glow,pow(sun,5.)*.64);
  haze=mix(haze,vec3(.57,.63,.68)*(.43+fill),weather.y*.73);
  // Use the actual sky, including its moving clouds, where the salt marsh
  // recedes into marine haze. A second gradient leaves a mountain silhouette.
  float marine=seaAir*smoothstep(175.,950.,d);
  if(kind==1 || marine>=1.){
    pixel=vec4(film(skyColour(v,sun,haze)),1.);return;
  }
  if(kind==31){
    float alpha=tint.r*weather.x*(1.-smoothstep(.04,1.,dot(uv,uv)));
    pixel=vec4(film(.68*fill+.4*glow),alpha*.48*opacity);return;
  }
  if(kind==7){
    float alpha=1.-smoothstep(.04,1.,dot(uv,uv));
    // The gallery roof and tree canopies already block direct sunlight.
    // Preserve the soft contact shadow there without doubling the darkness.
    if(tint.g>.5)alpha*=.23+.77*visibility(d,.5);
    pixel=vec4(.026,.043,.082,alpha*tint.r*(1.-.32*twilight));return;
  }
  // Project the moving cloud bank down the sun vector. One sample space
  // crosses the road, surrounding slopes, trees and each moving rider.
  vec2 skyUV=(point.xz-light.xz*point.y/max(.28,light.y)-downwind*(2.+weather.w*9.)*time)*.000084;
  float blanket=noise2(skyUV);
#ifndef SOFTWARE
  blanket=.73*blanket+.27*noise2(skyUV*3.17);
#endif
  float sunlight=1.-(.29+.13*front)*smoothstep(.46,.72,blanket+.07*front);
  sunlight*=1.-.8*shelter*(1.-smoothstep(4.,54.,d));
  vec3 c=tint;
  if(kind==2){
    c=lake(v,d,haze);
  }else if(kind==6){
    vec4 leaf=texture(forest,uv,-.53);
    if(leaf.a<.44)discard;
    float scatter=.74+.33*sun+.12*N.y;
    c=leaf.rgb*tint*(fill*.82+beam*scatter*sunlight)/max(.51,leaf.a);
    if(season==1.)c=mix(c,vec3(c.g*1.99,c.g*.84,c.b*.64),.55+.33*sin(point.x*.8));
    if(season==2.)c=mix(c,vec3(.785,.857,.93)*(.27+fill),smoothstep(.23,.6,c.g)*.92);
    if(season==3.)c*=vec3(1.17,1.13,.88);
  }else if(kind==27){
    float foam=texture(grain,vec2(.15*(point.x+point.z),.026*point.y+time*.17)).r;
    c=mix(vec3(.17,.46,.6),vec3(.96,.99,1.),smoothstep(.28,.72,foam))*(fill+.37*beam);
  }else{
    vec3 n=normalize(N);
    float dotL=dot(n,light);
    float facing=max(0.,dotL);
    float lit=sunlight*visibility(d,kind==0 || kind==11?.16:facing);
    float fresnel=pow(1.-min(1.,abs(dot(v,n))),3.);
    float spec=max(dot(reflect(v,n),light),0.);
    if(kind==3 || kind==4){
      if(kind==4 && d<299.)discard;
      c=land(n,d);
      if(season==1.)c*=vec3(1.18,.915,.77);
      if(season==2.)c=mix(c,vec3(.748,.829,.91),smoothstep(.68,.98,n.y)*.94);
      if(season==3.)c*=vec3(.98,1.075,1.05);
    }else if(kind==5||kind==32||kind==39){
      c=asphalt(v,n);
    }else if(kind==29){
      // Staggered granite setts with rounded edges and damp mortar.
      vec2 block=uv*vec2(4.7,6.8);
      float blur=smoothstep(.3,1.,length(fwidth(block)));
      block.x+=.5*mod(floor(block.y),2.);
      vec2 edge=abs(fract(block)*2.-1.);
      float joint=smoothstep(.74,1.02,length(edge*edge*edge));
      float stone=noise2(floor(block)*.019);
      vec3 paving=mix(vec3(.236,.223,.21),vec3(.525,.515,.472),stone);
      c=mix(paving*(1.-.4*joint),vec3(.338,.331,.314),blur);
      c*=.78+.38*noise2(point.xz*.28);
      // Courses of pale border setts instead of painted lanes.
      float border=abs(abs(uv.x)-3.72);
      c=mix(c,c*1.44,band(border,.19,max(.018,fwidth(uv.x))));
    }else if(kind==20){
      vec4 grit=texture(grain,point.xz*.17);
      c=mix(vec3(.288,.212,.159),vec3(.84,.73,.51),.6*grit.r+.4*grit.g);
      // Compact paired wheel ruts into the gravel, loose material at
      // each shoulder. Keep the trail unpainted.
      float track=abs(abs(uv.x)-1.73+.09*(grit.r-.5));
      c*=.78+.22*smoothstep(.08,.45,abs(track-.64));
      c*=1.+.26*smoothstep(3.04,4.37,abs(uv.x))*(grit.r-.26);
    }else if(kind==16){
      float y=uv.y*4.4;
      vec2 wood=vec2(uv.x*.022,y*.18);
      float grainWidth=max(.01,.5*fwidth(y));
      float joint=mix(smoothstep(.039-grainWidth,.056+grainWidth,abs(fract(y)-.5)),.92,smoothstep(.08,.42,grainWidth));
      c=mix(vec3(.349,.273,.231),vec3(.71,.59,.436),noise2(wood));
      c*=.58+.36*joint+.16*texture(grain,wood).g;
      c*=1.-.35*smoothstep(3.45,4.48,abs(uv.x));
      // Recessed anti-slip strips, with a dark gap at each plank joint.
      float strip=band(abs(uv.x)-3.66,.103,max(.01,fwidth(uv.x)));
      c=mix(c,vec3(.852,.737,.451),strip*joint*.81);
    }else if(kind==10){
      vec2 tiles=vec2(dot(point.xz,vec2(n.z,-n.x))*4.3,point.y*6.);
      float lines=smoothstep(.27,1.7,fwidth(tiles.y));
      vec2 tile=fract(tiles);
      c*=mix(.59+.21*smoothstep(.0,.21,tile.x)+.21*smoothstep(.03,.31,tile.y),.94,lines);
    }else if(kind==11){
      c*=.92+.12*noise2(point.xz*.041+vec2(.26,.08)*point.y);
    }else if(kind==19){
      vec4 grainRock=texture(grain,point.xz*.042+.019*point.y);
      float seam=fract(point.y*.63+grainRock.r*.41+point.x*.044);
      c*=.67+.47*grainRock.r+.17*grainRock.g-.17*(1.-smoothstep(.02,.102,seam));
    }else if(kind==33){
      c=mix(vec3(.989,.983,.923),vec3(.045,.069,.103),numberInk(uv));
      if(uv.y>.9)c=vec3(.98,.32,.09);
    }else if(kind==36){
      // Resolve links per fragment and fade the pattern before a link
      // becomes sub-pixel. Sampling only the tube ends strobes at speed.
      float link=.34+.83*smoothstep(.07,.21,abs(fract(uv.x)-.5));
      c*=mix(link,.93,smoothstep(.19,.5,fwidth(uv.x)));
    }else if(kind==17){
      // Team panels follow the jersey in local coordinates, including out
      // of the saddle. Keep the wearer's orange and white chevrons distinct.
      float style=kitIndex;
      float diagonal=uv.y+.55*uv.x;
      float chevron=uv.y+.68*abs(uv.x);
      vec3 ink=mix(vec3(.049,.068,.133),trim.rgb,trim.a);
      if(style==1.)c=mix(c,ink,(1.-smoothstep(.04,.047,abs(uv.y-.065)))*.9);
      if(style==2.)c=mix(c,ink,smoothstep(-.003,.003,uv.x));
      if(style==3.)c=mix(c,ink,.76*smoothstep(.01,.02,sin(diagonal*51.)));
      if(style==4.){
        c=mix(ink,c,smoothstep(.092,.098,chevron));
        c=mix(c,vec3(1.,.66,.17),1.-smoothstep(.009,.013,abs(chevron-.124)));
      }
      if(style==0.)c*=.79+.27*smoothstep(-.14,.12,uv.y);
    }else if(kind==9){
      c*=.59+.55*uv.y;
    }
    vec3 indirect=fill*(.77+.23*n.y)+vec3(.081,.049,.018)*(1.-n.y);
#ifndef SOFTWARE
    if(kind==3 || kind==4){
      vec2 facets=texture(grain,.0023*point.xz+point.y*vec2(.0018,-.0011)).ba-.5;
      facing=clamp(facing+.45*(facets.x-facets.y),0.,1.);
    }
#endif
    float diffuse=facing;
    // Fabric and skin use a wrapped diffuse lobe instead of a plastic sheen.
    if(kind==14 || kind==15 || kind==17)diffuse=max(0.,(dotL+.24)/1.24);
    lit*=1.-weather.x*.69;
    c*=indirect+lit*diffuse*beam;
    bool roadway=kind==5||kind==16||kind==20||kind==29||kind==32||kind==39;
    if(weather.x>.001&&roadway){
      // Fresnel reflection in the damp wheel tracks and puddles.
      vec2 poolUV=(kind==39?point.xz:uv)*vec2(.083,.021);
      float filmWater=smoothstep(.29,.68,noise2(point.xz*.018)+.15*weather.x);
      float pool=smoothstep(.55,.63,noise2(poolUV)+.16*noise2(poolUV*3.8)+.1*weather.x);
      pool*=kind==39?0.:1.-smoothstep(.15,1.8,abs(abs(uv.x)-2.25));
      filmWater=max(pool,filmWater);
      float wet=weather.x*(1.-shelter)*(.35+.45*filmWater+.2*pool);
      vec3 r=reflect(v,n);
      vec3 reflection=mix(haze,sky,smoothstep(.0,.44,r.y));
      if(pool>.02&&d<75.){
        vec2 ripple=.008*(texture(grain,point.xz*.24+vec2(0.,time*.085)).ba-.5);
        vec2 q=r.xz/(max(.0,r.y)+.081)*vec2(.128,.194)+vec2(time*.00034,0.)+eye.xz*.000036;
        vec3 reflected=mix(sky,haze,smoothstep(.34,.58,noise2(q+ripple)+.12*front));
        reflection=mix(reflection,reflected,pool);
      }
      c=mix(c*(1.-wet*.37),reflection,wet*(.04+.61*fresnel+.26*pool));
      // GGX water film. Shallow pools smooth out the asphalt aggregate.
      float alpha=mix(.225,.047,filmWater);
      float nh=clamp(dot(n,normalize(light-v)),0.,1.);
      float nv=max(.06,abs(dot(n,v)));
      float ggx=sq(alpha)/(3.14159*sq(1.-(1.-sq(alpha))*sq(nh)));
      float smith=nv/(alpha+(1.-alpha)*nv)*facing/(alpha+(1.-alpha)*facing);
      c+=glow*lit*wet*min(.94,(.019+.16*fresnel)*ggx*smith/(4.*nv));
    }
    if(weather.z>.01&&(kind==3||kind==4||kind==5||kind==20||kind==29||kind==32)){
      float layer=weather.z*smoothstep(.36,.92,n.y);
      if(kind==5||kind==20||kind==29||kind==32)layer*=smoothstep(2.4,4.6,abs(uv.x));
      c=mix(c,vec3(.82,.88,.95)*(.49+fill*.6),layer);
    }
    if(roadway&&(twilight>.25||shelter>0.)){
      // Aim from the handlebar, independent of camera and direction.
      vec2 delta=point.xz-headlamp.xy;
      float along=dot(delta,headlamp.zw);
      float across=abs(dot(delta,vec2(-headlamp.w,headlamp.z)));
      float night=max(shelter,1.-smoothstep(.09,.44,sky.r+sky.g));
      float cone=(1.-smoothstep(.04,.29,across/max(along,1.)))*smoothstep(.8,4.,along)*(1.-smoothstep(12.,34.,along));
      c+=vec3(.37,.406,.45)*cone*night;
    }
    if(kind==11&&twilight>.35)
      c+=glow*(.16+.21*cos(point.y*1.63))*twilight;
    if(kind==23)c+=tint*(.46+twilight*1.8);
    if(kind==41&&uv.y>2.){
      float flame=uv.x*(1.-smoothstep(4.,25.,uv.y));
      c+=tint*vec3(1.,.646,.3)*(.19+flame*(.57+twilight*1.73));
    }
    if(kind==40){
      // Enamel coffee sign with a warm illuminated cup after dusk.
      float radius=length(uv);
      if(radius>.99)discard;
      float edge=max(.012,fwidth(radius));
      float handle=abs(length(uv-vec2(.358,-.088))-.151)-.047;
      float cup=max(length((uv-vec2(-.05,.066))*vec2(1.,.92))-.419,uv.y-.065);
      float base=max(abs(uv.x)-.529,abs(uv.y+.479)-.047);
      float steam=max(abs(uv.y-.402)-.191,abs(mod(uv.x+.108+.037*sin(uv.y*13.),.219)-.109)-.036);
      steam=max(steam,abs(uv.x)-.321);
      float ink=min(min(handle,cup),min(steam,base));
      float white=1.-smoothstep(-edge,edge,min(ink,abs(radius-.864)-.036));
      c=mix(c+tint*.25,vec3(1.,.937,.812)*(1.2+twilight*.95),white);
    }
    if(kind==28)c+=tint*(.16+.22*twilight);
    if(kind==24){
      vec2 tile=vec2(dot(point.xz,vec2(n.z,-n.x))*.38,point.y*.32);
      vec2 f=abs(fract(tile)-.5);
      float pane=(1.-smoothstep(.33,.38,max(f.x,f.y)));
      float enabled=step(.52,texture(grain,(floor(tile)+.5)/512.).g);
      c=mix(c,mix(sky*.76+.08,vec3(1.,.76,.42),twilight*enabled),pane);
    }
    if(kind==12){
      vec3 r=reflect(v,n);
      vec3 glass=mix(vec3(.047,.098,.152),sky,.21+.5*smoothstep(.0,.49,r.y));
      c=mix(glass,vec3(1.16,.726,.281),twilight*.96);
    }
    if(kind==8 || kind==14 || kind==15 || kind==17){
      float edge=lit*(.42+.76*sun);
      c+=fresnel*(.098*fill+.184*edge*glow);
      if(kind==8){
        // GGX clear coat over the diffuse frame finish.
        float nh=max(dot(n,normalize(light-v)),0.);
        float nv=max(.05,abs(dot(n,v)));
        float ggx=.038/(3.14159*sq(1.-.962*nh*nh));
        float smith=nv/(.18+.82*nv)*facing/(.18+.82*facing);
        c+=glow*lit*min(.83,.074*ggx*smith/nv)+.058*fill*fresnel;
        if(tint.r>.96 && tint.g<.04)c+=vec3(.75,.062,.01);
      }else{
        c+=.082*glow*lit*pow(spec,11.);
        if(kind==15)c+=vec3(.137,.043,.022)*(1.-facing)*sun;
      }
    }
  }
  // Lower contrast at the valley floor than above the inversion layer.
  float air=.000118+.000226*exp(-max(0.,point.y)/462.)+.000075*twilight+.0026*weather.y;
  float valleyMist=clamp(.65-.0011*(point.y-eye.y),0.,1.);
  float fog=1.-exp(-d*(air+.00023*front*valleyMist));
  c=mix(c,haze,clamp(fog,0.,.946));
  // Trace the lower cloud bank only for distant valley pixels below a high pass.
  if(eye.y>1190. && point.y<1250. && d>210. && detailLevel>.5){
    float h=clamp((eye.y-1110.)/max(1.,eye.y-point.y),0.,1.);
    vec2 q=mix(eye.xz,point.xz,h)*.00036+time*vec2(.00019,.0001);
    float top=noise2(q)*.65+.23*noise2(q*3.1)+.12*noise2(q*9.2);
    float density=smoothstep(.28,.62,top+.17*front)*smoothstep(1190.,1510.,eye.y);
    vec3 cap=mix(haze,fill*.88+glow*.44,top);
    c=mix(c,cap,density*(1.-smoothstep(890.,1250.,point.y))*smoothstep(210.,510.,d));
  }
  c+=glow*(.093*pow(sun,15.)+.308*pow(sun,180.))*smoothstep(2.,140.,d);
  if(marine>0.)c=mix(c,skyColour(v,sun,haze),marine);
  pixel=vec4(film(c),opacity);
}`;

// The translucent weather layer has an independent, low-resolution target.
// Draw instanced flakes or streaks in one WebGPU pass. If the device is
// unavailable or lost, fall back without recreating the underlying ride.
const precipitationShader=`
@group(0) @binding(0) var<uniform> storm: vec4f;
struct Particle {
  @builtin(position) p: vec4f,
  @location(0) local: vec2f,
  @location(1) opacity: f32
}
fn seed(n:f32)->f32{return fract(sin(n*73.123)*1471.85);}
@vertex fn vertexMain(@builtin(vertex_index) vertex:u32,@builtin(instance_index) instance:u32)->Particle{
  let offsets=array<vec2f,6>(vec2f(-1,-1),vec2f(1,-1),vec2f(1,1),vec2f(1,1),vec2f(-1,1),vec2f(-1,-1));
  let corner=offsets[vertex];
  let n=f32(instance)+1.;
  let z=.25+.75*seed(n+2.);
  let snow=storm.y;
  let t=storm.x;
  let wind=storm.z;
  let drift=wind*t*.015+snow*.027*sin(t*1.7+n);
  let head=vec2f(seed(n)+drift,seed(n+1.)-t*z*mix(1.57,.215,snow));
  let h=mix(.031,.006,snow)*z;
  let q=vec2f(corner.x*mix(.0017,.006,snow)*z-corner.y*h*wind*.024,h*corner.y);
  var out:Particle;
  out.p=vec4f((fract(head)-.5)*2.08+q*vec2f(storm.w,1.),0.,1.);
  out.local=corner;
  out.opacity=z*mix(.27,.76,snow);
  return out;
}
@fragment fn fragmentMain(in:Particle)->@location(0) vec4f{
  let alpha=in.opacity*(1.-smoothstep(.18,1.,dot(in.local,in.local)));
  return vec4f(.85,.93,1.,1.)*alpha;
}`;
export function weatherLayer(surface){
  let closed=false,device,render,last=-Infinity,pending=false,software=false;
  let sheet;
  const sheetFor=()=>{
    sheet?.remove();
    sheet=document.createElement("canvas");
    sheet.className="al-precipitation";
    sheet.setAttribute("aria-hidden","true");surface.after(sheet);return sheet;
  };
  function fallback(){
    if(closed||software)return;
    software=true;device?.destroy();device=null;render=null;
    const ctx=sheetFor().getContext("2d");
    if(!ctx){sheet?.remove();return;}
    const seed=n=>Math.abs(Math.sin(n*74.198)*807.36)%1;
    render=(t,snow,wind,count)=>{
      const {width:w,height:h}=sheet;
      ctx.clearRect(0,0,w,h);ctx.lineCap="round";
      ctx.strokeStyle=snow?"#ffffff9c":"#c4e8ff55";ctx.lineWidth=snow?2.2:.94;
      ctx.beginPath();
      for(let i=0;i<count/4;i++){
        const z=.24+seed(i+1)*.76;
        const y=(seed(i)+t*z*(snow?.21:1.54))%1*h;
        const x=(seed(i+3)+t*wind*.015+snow*.022*Math.sin(i+t*1.4)+4096)%1*w;
        ctx.moveTo(x,y);ctx.lineTo(x+(snow?0:wind*.28*z),y+(snow?1:11)*z);
      }
      ctx.stroke();
    };
  }
  async function init(){
    if(!navigator.gpu)return fallback();
    try{
      const adapter=await navigator.gpu.requestAdapter();
      if(closed)return;
      if(!adapter)return fallback();
      device=await adapter.requestDevice();
      if(closed){device.destroy();return;}
      const gpu=sheetFor().getContext("webgpu");
      const format=navigator.gpu.getPreferredCanvasFormat();
      gpu.configure({device,format,alphaMode:"premultiplied"});
      const module=device.createShaderModule({code:precipitationShader});
      const blend={srcFactor:"one",dstFactor:"one-minus-src-alpha"};
      const pipeline=await device.createRenderPipelineAsync({layout:"auto",
        vertex:{module,entryPoint:"vertexMain"},fragment:{module,entryPoint:"fragmentMain",targets:[{format,blend:{color:blend,alpha:blend}}]}});
      if(closed)return;
      const buffer=device.createBuffer({size:16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
      const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer}}]});
      const data=new Float32Array(4);
      device.lost.then(fallback);
      render=(t,snow,wind,count)=>{
        data.set([t,snow,wind,sheet.height/sheet.width]);
        device.queue.writeBuffer(buffer,0,data);
        const encoder=device.createCommandEncoder();
        const pass=encoder.beginRenderPass({colorAttachments:[{view:gpu.getCurrentTexture().createView(),loadOp:"clear",clearValue:[0,0,0,0],storeOp:"store"}]});
        pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.draw(6,count);pass.end();
        device.queue.submit([encoder.finish()]);
      };
    }catch{fallback();}
  }
  return {
    draw(now,st,reduced){
      const weather=st.conditions;
      const enabled=!reduced&&weather?.wet>.02&&!surface.hidden&&!portal(st.edge,st.s);
      if(sheet)sheet.hidden=!enabled;
      if(closed||!enabled||now-last<28)return;
      if(!pending){pending=true;init();}
      if(!render)return;
      last=now;
      const w=Math.max(1,Math.min(1400,surface.clientWidth)),h=Math.max(1,Math.min(900,surface.clientHeight));
      if(sheet.width!==w||sheet.height!==h){sheet.width=w;sheet.height=h;}
      try{render(now*.001,Number(weather.snow),-(st.crosswind||0),Math.floor(1800*weather.wet));}
      catch{fallback();}
    },
    destroy(){closed=true;device?.destroy();sheet?.remove();}
  };
}
