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
export const depthVertex=`#version 300 es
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
    kind==39 || kind==25 || kind==26 || kind==62 || kind==65 || kind==70 || (kind>=48 && kind<=51))q.z=2.;
  gl_Position=vec4(q,1.);
}`;
export const depthFragment=`#version 300 es
precision highp float;
in vec2 uv;
flat in int leaf;
uniform sampler2D forest;
void main(){if(leaf==1 && texture(forest,uv).a<.45)discard;}`;

// One uniform schema for both backends, read from the GLSL declarations.
// WebGL sets each name on the program; WebGPU packs the same names into two
// uniform blocks (WGSL natural layout, which equals std140 for these types).
// Everything one rider or vehicle owns is in Actor, in this order, so a draw
// can swap the whole record at once (and an instanced path can index it).
export const actorFields=["bones","cockpit","bikeSet","brakes","fit","groom","drive","equipment","trim","bib","finish",
  "accessory","hairColor","shades","jersey","kitIndex","complexion","helmet","shoe","paint","freehub","spin","steer",
  "shifting","chassis","flutter","origin","roadNormal","basis","opacity","actor","chain","cogs"];
const samplerTypes=new Set(["sampler2D","sampler2DShadow"]);
export function uniformList(...sources){
  const seen=new Map();
  for(const src of sources)src.replace(/^\s*uniform\s+(?:highp\s+|mediump\s+|lowp\s+)?(\w+)\s+([^;]+);/gm,(m,type,names)=>{
    for(const part of names.split(",")){
      const [,name,len]=part.trim().match(/^(\w+)(?:\[(\d+)\])?$/);
      if(!seen.has(name))seen.set(name,{name,type,len:len?Number(len):0,sampler:samplerTypes.has(type)});
    }
    return m;
  });
  return [...seen.values()];
}
const shapes={float:[4,4],int:[4,4],bool:[4,4],vec2:[8,8],vec3:[12,16],vec4:[16,16],mat3:[48,16],mat4:[64,16]};
// Byte offsets of each block member. A float array is stored as vec4s.
export function uniformBlocks(list,extra=[]){
  const blocks={scene:{name:"Scene",fields:[],size:0},actor:{name:"Actor",fields:[],size:0}};
  const values=[...list,...extra].filter(u=>!u.sampler);
  const order=u=>{const i=actorFields.indexOf(u.name);return i<0?actorFields.length:i;};
  for(const u of values.slice().sort((a,b)=>order(a)-order(b))){
    const block=actorFields.includes(u.name)?blocks.actor:blocks.scene;
    let [size,align]=shapes[u.type];
    if(u.len){size=u.type==="float"?16*Math.ceil(u.len/4):Math.ceil(size/16)*16*u.len;align=16;}
    const offset=Math.ceil(block.size/align)*align;
    block.fields.push({...u,offset});block.size=offset+size;
  }
  for(const b of Object.values(blocks))b.size=Math.max(16,Math.ceil(b.size/16)*16);
  return blocks;
}

export function sunlight(device,economy){
  const size=economy?256:1024;
  const map=device.shadowMap(size);
  const available=map.available,set=device.set;
  set("shadows",Number(available));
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
      for(const name of ["sky","horizon","fill","beam","glow"])device.set(name,set[name]);
      device.set("twilight",set.twilight);
      device.set("light",dir);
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
    map.pass(center,matrix,()=>{
      for(const tile of visible){
        const dx=tile.cx-p.x,dz=tile.cz-p.z;
        if(Math.abs(dx)<210 && Math.abs(dz)<210)draw(tile);
      }
    });
    device.set("anchor",center);
    device.set("sunView",matrix);
  }
  return {update,destroy(){map.destroy();}};
}
// The WebGL 2 shadow map: a depth texture on unit 2 compared by sampler2DShadow.
export function glShadowMap(gl,program,size){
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
  gl.uniform1i(gl.getUniformLocation(program,"occlusion"),2);
  return {available,pass(center,matrix,draw){
    gl.useProgram(depth);
    gl.uniform1i(gl.getUniformLocation(depth,"forest"),1);
    gl.uniform3fv(gl.getUniformLocation(depth,"anchor"),center);
    gl.uniformMatrix3fv(gl.getUniformLocation(depth,"sunView"),false,matrix);
    gl.bindFramebuffer(gl.FRAMEBUFFER,target);
    gl.viewport(0,0,size,size);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    draw();
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
    gl.useProgram(program);
  },destroy(){
    if(depth)gl.deleteProgram(depth);
    gl.deleteFramebuffer(target);gl.deleteTexture(shadow);
  }};
}

// Two intersecting gust fronts move through the field with the air.
// Integral frequencies match the 64 × 2π metre wrap in the renderer.
const breeze=`
uniform vec2 windTravel;
// Grass radius (m), then reductions in terrain, shadows and reflections.
uniform vec4 ranges;
float gust(vec2 pos){
  vec2 q=(pos-windTravel)/64.;
  return .61*sin(dot(q,vec2(17.,8.)))+.39*sin(dot(q,vec2(-9.,29.)));
}`;

// Three vec4s per nearby rider. Even the largest bunch stays within the
// WebGL 2 baseline of 256 vertex uniforms, including the skeleton palette.
export const contactLimit=22;
export const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 p;
layout(location=1) in vec3 n;
layout(location=2) in vec3 rgb;
layout(location=3) in vec3 st;
uniform mat4 bones[15];
uniform vec4 tyrePlane[${3*contactLimit}];
uniform vec4 cockpit;
uniform vec2 guidePanel;
uniform vec4 guideAngles;
uniform vec3 hairColor;
uniform vec2 groom;
uniform vec4 bikeSet; // crank & ring scales, tyre radius delta, frame size delta
uniform vec4 chain[8]; // four signed pitch circles and their tangency arcs
uniform float cogs[12];
uniform vec2 brakes;
uniform vec3 eye,forward,right,up,light;
uniform vec3 origin,jersey,complexion,helmet,shoe,paint,roadNormal;
uniform vec3 fit,shades,drive;
uniform vec4 trim;
uniform highp int bib;
uniform vec2 equipment,downwind;
uniform vec3 accessory; // transfers, tyre sidewalls, bar tape
uniform vec4 weather;
uniform mat3 basis;
uniform float time,transport,season;
uniform float shifting;
uniform vec3 flutter; // air speed, signed greeting, inhalation
uniform vec2 spin,steer,chassis,freehub;
uniform float spraySpeed;
uniform vec3 breath;
uniform int actor,castShadow;
uniform vec2 lens;
out vec3 point,N,tint,localPos;
out vec2 uv;
flat out int kind;
${breeze}
void main(){
  tint=rgb; N=n; kind=int(st.z+.5); uv=st.xy; point=p;localPos=p;
  if(actor==6){
    // Draw two small patches per bike instead of iterating over the
    // whole bunch for every visible road pixel. Local +z is forwards.
    int j=3*gl_InstanceID,corner=gl_VertexID%6;
    vec4 foot=tyrePlane[j],axis=tyrePlane[j+1],plane=tyrePlane[j+2];
    vec3 side=cross(axis.xyz,plane.xyz);
    uv=vec2(corner==1||corner==2||corner==4?1.:-1.,corner==0||corner==1||corner==3?-1.:1.);
    tint.r=foot.w;
    if(gl_VertexID<6){
      kind=60;
      uv*=vec2(.54,1.22);
      point=foot.xyz+side*uv.x+axis.xyz*uv.y;
    }else{
      // Reflect the tilted taillight, then intersect its eye ray with
      // the road plane. A rider approaching us has no visible red streak.
      kind=61;
      float h=.874*sqrt(max(0.,1.-plane.w*plane.w));
      vec3 lamp=foot.xyz-axis.xyz*.233+side*(.874*plane.w)-plane.xyz*h;
      vec3 ray=eye-lamp;
      float rise=dot(ray,plane.xyz);
      vec3 line=ray-plane.xyz*rise;
      line*=inversesqrt(max(.0001,dot(line,line)));
      float seen=axis.w*max(0.,-dot(axis.xyz,line));
      if(seen<.01||rise<=h){gl_Position=vec4(0.,0.,2.,1.);return;}
      point=lamp+ray*(h/rise)+line*uv.y*.97+cross(line,plane.xyz)*uv.x*.16;
      tint.r*=seen;
    }
  }else if(actor==5){
    // Release small clouds at the mouth only while the chest is falling.
    // Advect the older droplets behind the moving rider, rising as they cool.
    float age=fract(time*(2.18+.32*n.y)+n.x);
    float elapsed=age/(2.18+.32*n.y);
    float exhale=smoothstep(-.12,.73,-cos(breath.x-elapsed*(1.61+3.82*breath.y)));
    vec3 mouth=(bones[1]*vec4(.024*(n.z-.5),-.051,.118,1.)).xyz;
    vec3 puff=bones[1][2].xyz*elapsed*(.41+.44*breath.y);
    puff.x+=(n.z-.5)*age*.41;
    puff.y+=elapsed*(.5+.36*n.y);
    puff.z-=elapsed*age*breath.z*.33;
    uv=st.xy*2.17;
    point=origin+basis*(mouth+puff)+(right*uv.x+up*uv.y)*(.038+.15*age);
    point.xz+=downwind*weather.w*elapsed*age*1.13;
    tint.r=exhale*(1.-age)*(.58+.42*breath.y);
    kind=52;
  }else if(actor==4){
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
    uv=vec2(0.);
    if(actor==2){
      int joint=int(st.x+.5);
      if((rgb.r==-2.&&bib==0)||(rgb.r==-3.&&fit.z==0.)||(joint==1&&st.y>0.&&st.y!=groom.x)){
        gl_Position=vec4(0.,0.,2.,1.);return;
      }
      if(joint==1){
        if(rgb.r==-3.&&fit.z==2.){pos.y-=.011*(1.-smoothstep(-.094,-.054,p.y));pos.z+=.004;}
        if(rgb.r==-1.&&rgb.g>0.||rgb.r==-3.){
          pos.x*=1.+fit.y*(1.-smoothstep(-.08,.014,p.y));
          pos.y*=groom.y==2.?.91:groom.y==1.?1.043:1.;
          // Open the jaw on exertion. Both lip edges, chin and beard
          // travel together, leaving the nose and eyewear undisturbed.
          float jaw=fit.x*(.0036-.0014*flutter.z)*smoothstep(.02,.08,p.z);
          pos.y-=jaw*(1.-smoothstep(-.061,-.054,p.y));
        }
        if(st.y==2.)pos.x+=.012*flutter.x*sin(time*5.7)*smoothstep(.01,.13,-p.y);
      }
      bool leg=joint>=5&&joint<=6 || joint>=11&&joint<=12;
      if(leg){
        // Pressure moves from the quadriceps to plantar flexion as the
        // crank passes horizontal. Leave the tendon and the cuffs still.
        bool upper=joint==5||joint==11;
        float side=joint<8?-1.:1.;
        float power=max(0.,side*(upper?drive.x:.46*drive.x+.89*drive.y));
        float recruitment=smoothstep(.02,.082,-p.y)*(1.-smoothstep(.125,upper?.209:.176,-p.y));
        float strain=fit.x*power*recruitment;
        pos.z+=strain*(upper?.0017:-.0013);
        pos.x*=1.+.011*strain;
      }
      if(joint==10)pos.x-=shifting*.009*smoothstep(.01,.035,p.z);
      if((joint==4||joint==10)&&st.y!=0.){
        float release=max(0.,joint==4?-flutter.y:flutter.y);
        pos.xy=mix(pos.xy,st.yz,release);
        // Uncurl the index and middle fingers to cover the blade. The
        // thumb and remaining fingers stay curled around the bar.
        if(brakes.x>0.&&p.z>-.003){
          float reach=smoothstep(.014,.084,abs(st.y));
          float cover=smoothstep(-.003,.006,p.z)*brakes.x*(1.-release);
          pos.z+=cover*reach*(.033+.013*brakes.y);
          pos.y+=cover*reach*(.043*brakes.y-.008);
        }
      }
      if(rgb.r==-1.&&rgb.g==0.&&rgb.b==0.){
        // Keep hems anchored. Wind ripples travel down the back, losing
        // amplitude as the jersey stretches on the inhale and in rain.
        float slack=joint==0?smoothstep(.17,.26,p.y)*(1.-smoothstep(.44,.54,p.y)):
          .37*smoothstep(-.16,-.095,p.y)*(1.-smoothstep(-.082,.03,p.y));
        float ripple=sin(pos.x*87.+pos.y*51.+time*17.+drive.x)+.46*sin(pos.z*102.-time*24.);
        float cloth=slack*(1.-.41*flutter.z)*(1.-.62*weather.x);
        pos+=N*(flutter.x*.00175*cloth*ripple);
        if(joint==0){
          // A shallow diagonal tension line on the weight-bearing side.
          float fold=p.y-.255-.47*abs(p.x)+.008*drive.x*p.x;
          float wrinkle=(1.-smoothstep(.0,.033,abs(fold)))*cloth*smoothstep(.04,.12,abs(p.x));
          pos+=N*wrinkle*.0021;
          N.y+=wrinkle*clamp(fold*123.,-.14,.14);
        }
      }
      mat4 b=bones[joint];
      pos=(b*vec4(pos,1.)).xyz;
      if(castShadow==0){
        mat3 orientation=mat3(b);
        vec3 squares=vec3(dot(b[0].xyz,b[0].xyz),dot(b[1].xyz,b[1].xyz),dot(b[2].xyz,b[2].xyz));
        N=orientation*(N/max(squares,vec3(.001)));
        // Both halves of a flexed joint use the same rounded lighting
        // normal at their overlap. The bone pivots stay exact for IK.
        bool arm=joint==2||joint==3||joint==8||joint==9;
        if((joint==0||joint==2||joint==8)&&rgb.r==-1.&&rgb.g==0.&&rgb.b==0.){
          // Blend sleeve and shoulder normals in the rider's moving
          // clavicle frame. Do not blend across the hollow of the armpit.
          vec3 pivot=bones[pos.x<0.?2:8][3].xyz;
          vec3 q=pos-pivot;
          float t=1.-smoothstep(.065,.128,length(q));
          vec3 cap=q+bones[0][1].xyz*.036;
          cap.x*=.79;
          cap*=inversesqrt(max(.0001,dot(cap,cap)));
          N=mix(N,cap,t*smoothstep(-.15,.68,dot(N,cap)));
        }
        if((leg||arm)&&rgb.r==-1.&&rgb.g>0.){
          int lower=(joint<8?3:9)+(leg?3:0);
          vec3 q=pos-bones[lower][3].xyz;
          float dist=length(q);
          if(dist<.114){
            vec3 a=normalize(bones[lower-1][1].xyz),b=-normalize(bones[lower][1].xyz);
            vec3 u=q-a*max(0.,dot(a,q)),v=q-b*max(0.,dot(b,q));
            vec3 bend=mix(u,v,smoothstep(-.03,.03,length(u)-length(v)));
            float blend=1.-smoothstep(leg?.062:.049,leg?.114:.09,dist);
            N=mix(N,bend*inversesqrt(max(dot(bend,bend),.00001)),blend);
          }
        }
        if((joint==0||joint==5||joint==11)&&rgb.b>.10&&rgb.r<.1&&rgb.r>0.){
          // Smooth the junction only at the sit bones. Retain the flat
          // panel above and each rotating leg's own normals below.
          vec3 hip=pos-bones[0][3].xyz;
          vec3 seat=hip-vec3(clamp(hip.x,-.051,.051),.015,.008);
          vec3 seatNormal=seat*inversesqrt(max(.0001,dot(seat,seat)));
          float blend=joint==0?1.-smoothstep(-.025,.07,p.y):smoothstep(-.118,-.028,p.y);
          N=mix(N,seatNormal,blend*smoothstep(-.45,.14,dot(N,seatNormal)));
        }
        kind=14;
        if(rgb.r==-1.){
          if(rgb.g>0.){
            kind=15;
            tint=complexion*rgb.g*vec3(1.+rgb.b,.98-.31*rgb.b,.97-.21*rgb.b);
            // Skin under a visor, collar, sleeve or bib hem remains in
            // partial shade. Keep these bands in local anatomy coordinates.
            if(joint==1){
              tint*=.65+.35*(1.-smoothstep(-.049,-.013,p.y));
              tint*=1.-.16*smoothstep(.042,.056,p.z)*(1.-smoothstep(-.101,-.08,p.y));
            }else if(joint==0)tint*=.65+.24*smoothstep(.55,.595,p.y);
            else if(joint==2||joint==8)tint*=.72+.28*smoothstep(.18,.213,-p.y);
            else if(joint==5||joint==11)tint*=.74+.26*smoothstep(.219,.249,-p.y);
            else if(joint==6||joint==12)tint*=1.-.18*smoothstep(.155,.18,-p.y);
          }
          else if(rgb.b>1.){kind=44;tint=shoe;}
          else if(rgb.b>0.){kind=47;tint=helmet;}
          else{kind=17;tint=jersey;uv=vec2(p.x,p.y+(joint==0?-.195:.26));}
        }else if(rgb.r==-2.){kind=33;uv=rgb.gb;}
        else if(rgb.r==-3.||rgb.r==-5.){
          tint=mix(hairColor,complexion,rgb.r==-3.&&fit.z==1.?.45:.05);
          uv=vec2(p.x+.39*p.z,p.y);
          kind=64;
        }
        else if(rgb.r==-4.){kind=42;tint=shades;}
        if(trim.a>0.&&rgb.r==1.&&rgb.b==1.&&joint!=1)tint=trim.rgb;
        if((leg||arm)&&pos.x*N.x<0.){
          float occluded=leg?1.-smoothstep(.025,.091,abs(pos.x)):smoothstep(.88,1.23,pos.y);
          tint*=1.-.23*occluded;
        }
        if(kind==17){
          vec3 pit=pos-(bones[0]*vec4(sign(pos.x)*.144,.41,.003,1.)).xyz;
          float underarm=1.-smoothstep(.0006,.012,dot(pit,pit));
          tint*=1.-.29*underarm;
        }
      }
    }else if(actor==1){
      int part=kind;
      kind=rgb.r<0.?46:rgb.r>.55&&rgb.r<.59?43:44;
      if(rgb.r<0.)tint=paint;
      if(part==35){
        mat2 crank=mat2(drive.x,drive.y,-drive.y,drive.x);
        vec2 section=p.yz-vec2(.277,0.);
        if(st.x>0.)section.y*=bikeSet.x;
        else section*=1.+(bikeSet.y-1.)*smoothstep(.019,.044,length(section));
        pos.yz=crank*section+vec2(.277,0.);
        N.yz=crank*N.yz;
      }else if(part==8||part==55){
        // Place the transfers on deep carbon only. Share wheel spin,
        // steering and motion filtering with the rim beneath them.
        if(part==55&&(equipment.y==0.||equipment.y==5.||castShadow==1)){gl_Position=vec4(0.,0.,2.,1.);return;}
        vec2 axle=vec2(.342,st.x);
        float radius=length(pos.yz-axle);
        // Rim depth below the bead seat at 327 mm: shallow 34, deep 60,
        // gold aero 68, mid 45 and a 30 mm alloy box section. Rear disc.
        float inner=equipment.y==4.?.282:equipment.y==3.?.259:equipment.y==5.?.297:.267;
        float sink=equipment.y==2.&&st.x<0.?.94:equipment.y==0.?0.:1.-inner/.293;
        if(st.y>0.)pos.yz=axle+(pos.yz-axle)*(1.-sink*st.y);
        if(st.y>0.&&equipment.y==3.)tint=vec3(.99,.68,.106);
        if(part==55){
          // Letters sit centred in the visible rim band at about 40% of its depth.
          float mid=.5*(inner+.323),tall=.4*(.323-inner);
          pos.yz=axle+(pos.yz-axle)/max(radius,.001)*(mid+(radius-.287)/.041*tall);
          if(accessory.x==1.)tint=vec3(.15,.16,.185);
          if(accessory.x==2.)tint=vec3(.86,.64,.27);
        }else{
          if(equipment.y==5.&&radius>.285&&radius<.328&&rgb.r>.03&&rgb.r<.06){tint=vec3(.69,.71,.74);kind=43;}
          if(rgb.r>.063&&rgb.r<.065&&equipment.y==5.){tint=vec3(.62,.65,.69);kind=43;}
          if(rgb.r>.11&&rgb.r<.116&&accessory.y>0.)tint=accessory.y==1.?vec3(.62,.43,.24):vec3(.84,.77,.6);
        }
        // Grow only the inflated casing, keeping the bead on the rim.
        if(radius>.327){
          pos.x*=1.+bikeSet.z/.028*smoothstep(.327,.333,radius);
          pos.yz+=(pos.yz-axle)*(bikeSet.z*smoothstep(.327,.345,radius)/radius);
        }
        mat2 rolling=mat2(spin.x,spin.y,-spin.y,spin.x);
        pos.yz=axle+rolling*(pos.yz-axle);
        N.yz=rolling*N.yz;
        uv=vec2(radius,radius<.001?0.:atan(p.z-axle.y,p.y-axle.x));
        if(rgb.r<.03){
          kind=45;
          pos.y=max(-bikeSet.z,pos.y);
          pos.x*=1.+.12*(1.-smoothstep(.0,.016,pos.y+bikeSet.z));
        }
        if(st.x>0.){
          mat2 steering=mat2(steer.x,-steer.y,steer.y,steer.x);
          pos.xz=steering*(pos.xz-vec2(0.,st.x))+vec2(0.,st.x);
          N.xz=steering*N.xz;
        }
      }else if(part==36||part==37||part==38){
        if(part==37){
          kind=43;
          int k=int(clamp(floor((p.x-.025)/.0033+.5),0.,11.));
          mat2 cassette=mat2(freehub.x,freehub.y,-freehub.y,freehub.x);
          pos.yz=cassette*(pos.yz-vec2(.342,-.428))*(cogs[k]/(34.-2.*float(k)))+vec2(.342,-.428);
          N.yz=cassette*N.yz;
        }else if(part==36){
          kind=36;
          int k=int(st.x)%4;
          vec4 arc=chain[4+k];
          float angle=arc.x+arc.y*st.y;
          vec2 normal=vec2(cos(angle),sin(angle));
          pos=chain[k].xyz+vec3(p.x,normal*(chain[k].w+p.y));
          N=vec3(n.x,n.y*normal);
          float run=arc.z+arc.y*st.y*chain[k].w;
          if(st.x==4.)run=chain[7].z+chain[7].y*chain[3].w+chain[7].w;
          uv.x=run/.0127-drive.z;
        }else{
          // Rigid cage rotation about the upper pulley, with a short
          // articulated link to the fixed derailleur hanger.
          vec2 axis=chain[1].yz-chain[2].yz;
          vec2 rot=vec2(dot(axis,vec2(-.065,.066)),dot(axis,vec2(-.066,-.065)))/.008581;
          mat2 swing=mat2(rot.x,rot.y,-rot.y,rot.x);
          float weight=1.-smoothstep(.041,.056,p.x);
          pos.x+=(chain[2].x-.025)*weight;
          pos.yz=mix(p.yz,chain[2].yz+swing*(p.yz-vec2(.257,-.465)),weight);
          N.yz=mix(N.yz,swing*N.yz,weight);
        }
      }else if(part==39){
        pos=(bones[14]*vec4(p,1.)).xyz;
        N=mat3(bones[14])*N;
      }else if(part==50||part==58){
        if(part==58){kind=58;uv=p.xz;}
        pos.y+=mix(.006*bikeSet.w,cockpit.x,smoothstep(.78,.894,p.y));
      }else if(part==51||part==52||part==56||part==57||part==59){
        if(part==52&&equipment.x!=3.){gl_Position=vec4(0.,0.,2.,1.);return;}
        if(part!=52&&part!=59)pos.x*=cockpit.z;
        if(part==51&&st.x<0.){
          float angle=.17*brakes.x;
          mat2 squeeze=mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
          pos.yz=squeeze*(p.yz-vec2(.884,.647))+vec2(.884,.647);
          N.yz=squeeze*N.yz;
        }
        if(part==56||part==57){
          kind=part;
          if(part==56&&rgb.r>.1)tint=accessory.z==1.?vec3(.86,.85,.82):accessory.z==2.?paint:tint;
          uv.x=part==57?p.z*246.+p.y*102.:st.x;
        }
        // The entire bar, including the drops, follows stem reach and
        // stack. Only the headset and cable ends stay on the head tube.
        if(part==59){
          pos.y+=mix(.006*bikeSet.w,cockpit.w,clamp((p.y-.815)/.046,0.,1.));
          pos.z+=.003*bikeSet.w;
        }else{
          pos.z+=mix(.003*bikeSet.w,cockpit.y,smoothstep(.416,.493,p.z));
          pos.y+=cockpit.w*max(smoothstep(.43,.49,p.z),smoothstep(.79,.86,p.y));
        }
        mat2 steering=mat2(steer.x,-steer.y,steer.y,steer.x);
        pos.xz=steering*(pos.xz-vec2(0.,.42))+vec2(0.,.42);
        N.xz=steering*N.xz;
      }else if(part==53||part==54){
        if(part==54){
          if(castShadow==1){gl_Position=vec4(0.,0.,2.,1.);return;}
          kind=46;uv.y=1.;
          tint=paint.g>.7&&paint.b>.62&&paint.r<.51?vec3(1.,.073,.52):
            dot(paint,vec3(.25,.65,.1))>.68?vec3(.035,.064,.097):vec3(.97,.99,1.);
          // Stealth: gloss tone-on-tone. Gold leaf for the special editions.
          if(accessory.x==1.)tint=paint*.62+vec3(.055,.058,.066);
          if(accessory.x==2.)tint=vec3(.86,.64,.27);
        }
        float profile=equipment.x==3.?1.51:equipment.x==1.?1.35:equipment.x==2.?.72:equipment.x==6.?1.12:1.;
        pos.yz=st.xy+profile*(p.yz-st.xy);
      }
      // Change stack and reach above the crown. Axles, fork and bottom
      // bracket stay fixed. Carry the seat collar with the top tube.
      if(part==53||part==54||part==0&&p.z<-.11){
        float head=smoothstep(.10,.37,p.z);
        float deck=p.y-.354*(p.z-.449);
        float stack=mix(smoothstep(.51,.767,p.y),smoothstep(.708,.794,deck),head);
        pos.yz+=bikeSet.w*stack*vec2(.006,.003*head);
      }
      if((part==53||part==60)&&bikeSet.z>0.){
        // Widen the fork throat and the stays around bigger casings,
        // carrying the crown and lower head tube together as one surface.
        vec2 radial=pos.yz-vec2(.342,pos.z>0.?.582:-.428);
        float radius=length(radial);
        float arch=smoothstep(.26,.326,radius)*(1.-smoothstep(.351,.416,radius));
        pos.x+=clamp(pos.x/.015,-1.,1.)*arch*bikeSet.z*.5;
        pos.yz+=radial*(arch*bikeSet.z/max(.001,radius));
      }
    }else kind=8;
    if(actor==1||actor==2)pos.y+=bikeSet.z;
    if(actor==2||actor==1&&int(st.z+.5)!=8&&int(st.z+.5)!=55){
      float flex=mix(chassis.x,chassis.y,smoothstep(-.428,.582,pos.z));
      pos.y+=flex*smoothstep(.34,.83,pos.y)*(actor==2?1.-.52*smoothstep(1.,1.4,pos.y):1.);
    }
    localPos=pos;
    point=origin+basis*pos;
    N=basis*N;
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
  if(kind==6||kind==9){
    // Each gust travels downwind through grass and then the canopy.
    // A tree's crown follows with a short delay. Bases remain fixed.
    float ripple=sin(3.*time+.7*p.x+.33*p.z);
    if(kind==6){
      float pressure=.235+.14*gust(p.xz+downwind*1.3)+.033*ripple;
      point.xz+=normalize(right.xz)*n.x+downwind*pressure*weather.w*n.y;
    }else{
      // Tall blades lean further. Flowers ride with the tip, roots stay put.
      // Lower stems and flower heads together into the actual ground
      // before the renderer stops drawing a distant verge section.
      if(ranges.x>0.){
        float fade=smoothstep(ranges.x*.64,ranges.x,distance(p.xz,eye.xz));
        point.y-=fade*(uv.x*uv.y+.19);
      }
      float push=gust(p.xz);
      float bend=weather.w*uv.y*(.134+.095*push+.022*ripple)*clamp(uv.x*2.4,.48,1.32);
      point.xz+=downwind*bend;
      point.y-=.86*bend*bend;
      N.xz-=downwind*bend*1.7;
      tint*=1.+.17*push*weather.w*uv.y;
    }
  }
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
  if(kind==22){
    // Grazing deer and sheep lift their heads near a passing rider.
    float alert=time>0.?1.-smoothstep(15.,37.,distance(eye,p)):0.;
    point.y-=uv.y*mix(.23*(.5+.5*sin(time*1.41+uv.x)),-.076,alert);
  }
  if(kind==62){
    // Phase is in full turns of heading. Move 4.4 m each side of the
    // anchor, matching the road's grade. The stride follows distance so
    // the walker slows at each turn without marching on the spot.
    float phase=floor((uv.x+3.14159)/6.2831853);
    float walk=4.4*sin(.261799388*transport+phase*1.41);
    float gait=walk*4.83;
    float stroke=uv.y*.31*cos(gait);
    point.xz+=vec2(cos(uv.x),sin(uv.x))*(walk+stroke);
    point.y+=(st.z-62.)*(walk+stroke)+.023*sin(gait)*sin(gait)+.116*max(0.,uv.y*sin(gait));
  }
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
  if(kind==48){
    // Hoist edge is pinned to the mast. Tension in the wind lifts
    // the free edge, and the travelling folds turn its normal.
    float t=uv.x,w=clamp(weather.w*(1.+.24*gust(p.xz)),0.,1.);
    float angle=7.4*time-8.*t+.41*uv.y+dot(p.xz,vec2(.11,.28));
    vec2 side=vec2(-downwind.y,downwind.x);
    float lift=.19+1.36*w;
    point.xz+=downwind*(.044+1.6*t*sin(lift))+side*sin(angle)*t*w*.19;
    point.y-=.86*uv.y+.03+t*(1.6*cos(lift)+.06*w*sin(angle*1.27));
    N=normalize(vec3(side.x,.18,side.y)+vec3(downwind.x,0.,downwind.y)*cos(angle)*t*w*1.1);
  }
  if(kind==49){
    // A whole bird shares one shoulder anchor. Use proximity rather
    // than a clock to launch the flock as the rider draws near.
    float lift=time>0.?1.-smoothstep(5.,27.+n.y*2.3,distance(eye,p)):0.;
    float flap=sin(time*32.+n.y*3.);
    vec2 away=n.xz;
    point.xz+=away*(uv.y+lift*(6.+n.y))+vec2(-away.y,away.x)*uv.x*(.34+.66*lift);
    point.y+=lift*(4.41+n.y)+abs(uv.x)*mix(-.11,flap*.88,lift);
    N=vec3(0.,1.,0.);
  }
  if(kind==50){
    // The thermal orbit repeats every 44 seconds, dividing the
    // shared 2640 second period. Bank the wings towards the centre.
    float a=transport*.1427996661+uv.x*.012;
    mat2 orbit=mat2(cos(a),sin(a),-sin(a),cos(a));
    vec2 local=p.xz-uv;
    point.xz=uv+orbit*(local+vec2(138.,0.));
    point.y+=local.x*.28+6.*sin(a*2.);
    N.xz=orbit*n.xz;
  }
  if(kind==51){
    // Tessellated leaves use a single centre and two in-plane axes.
    // Shrink both ends of the cycle so the return is never visible.
    float age=fract(time*(.24+.075*n.z)+n.z),a=time*6.+n.z*15.;
    float size=.112*smoothstep(0.,.12,age)*(1.-smoothstep(.78,1.,age));
    if(time==0.||season==2.)size=0.;
    if(ranges.x>0.)size*=1.-smoothstep(ranges.x*.64,ranges.x,distance(p.xz,eye.xz));
    point.xz+=downwind*weather.w*age*8.4+vec2(sin(a*.47),cos(a*.34))*.46;
    point.xz+=size*mat2(cos(a),sin(a),-sin(a),cos(a))*uv;
    point.y+=3.7*(1.-age)+.35*sin(a)+size*uv.x*cos(a);
    if(season!=1.)tint=vec3(.35,.51,.08);
    N=normalize(vec3(sin(a),1.,cos(a)));
  }
  if(kind==41){
    float drift=transport*.02617993878+uv.x;
    float heat=transport*.314159265+uv.x;
    point.xz+=vec2(28.*sin(drift),23.*cos(drift))+downwind*weather.w*11.;
    point.y+=5.*sin(3.*drift)+1.46*sin(heat);
    uv.x=smoothstep(.77,.95,cos(heat));
  }
  if(kind==70){
    // A parabola in world metres. The carrier contracts continuously to
    // zero at launch and landing. A reduced-motion scene has no embers.
    float a=fract(rgb.r+n.y*time);
    float arc=4.*a*(1.-a);
    if(time<=0.){gl_Position=vec4(0.,0.,2.,1.);return;}
    point+=vec3(n.x*a,rgb.g*arc,n.z*a);
    float radius=rgb.b*min(1.,arc*3.);
    point+=radius*(right*uv.x+up*uv.y*(1.+.85*abs(2.*a-1.)));
    tint=vec3(1.,.22+.49*(1.-a),.027);
  }
  if(kind==66){
    bool here=rgb.r==guidePanel.x;
    int pick=int(abs(rgb.g)-1.);
    tint.r=here&&pick==int(guidePanel.y)?1.:0.;
    if(rgb.g<0.){
      float a=here?guideAngles[pick]:rgb.b;
      // Rotate around the arrow cell. All four corners fit its 32 px row.
      uv=(vec2(272.,976.)+mat2(cos(a),-sin(a),sin(a),cos(a))*uv)/1024.;
    }
  }
  vec3 d=point-eye;
  float z=dot(d,forward);
  gl_Position=vec4(dot(d,right)*lens.x,dot(d,up)*lens.y,z*1.000009-.26,z);
}`;

// Integrate the high wind in texture periods rather than multiplying the
// current bearing by the ride clock. A gust or turn in the weather should
// steer an existing cloud, never teleport the shadows down the road.
const cloudSpan=24576;
export function driftClouds(offset,wind,seconds){
  const advance=(2+.85*Math.min(18,wind.speed))*seconds/cloudSpan;
  offset[0]=(offset[0]+wind.dx*advance)%1;
  offset[1]=(offset[1]+wind.dz*advance)%1;
}

// The elevated cloud deck travels with the 11 m/s ENE front, with a
// slowly veering crosswind. Use absolute time only for live weather so a
// rider joining later sees the same shadows across the same road.
export function frontDrift(offset,utc){
  const sway=172*Math.sin(utc/143)+56*Math.cos(utc/71);
  offset[0]=((8.8*utc+.6*sway)/cloudSpan)%1;
  offset[1]=((-6.6*utc+.8*sway)/cloudSpan)%1;
}

// Material ids are shared with the terrain meshes. A single opaque pass
// shades the world, with the same height haze on trees, cliffs and riders.
export const fragment=`#version 300 es
precision highp float;
in vec3 point,N,tint,localPos;
in vec2 uv;
flat in int kind;
uniform vec3 eye,light,sky,horizon,fill,beam,glow,anchor;
uniform mat3 sunView;
uniform sampler2D grain,forest,ridge;
uniform highp sampler2DShadow occlusion;
uniform bool shadows;
uniform float time,twilight,kitIndex,season,front,detailLevel,opacity,shelter,seaAir,snowRise;
uniform vec3 roadFilm,boreAxis,vent;
uniform float tube;
uniform vec2 lavaLight;
uniform vec4 bore; // tunnel centre and half length, in metres
uniform vec2 cloudTravel;
uniform vec4 stormBank; // upwind normal, incoming range in metres, precipitation
uniform vec2 finish;
uniform vec3 flutter;
uniform vec4 trim,headlamp;
uniform highp int bib;
uniform vec2 downwind;
uniform vec4 weather;
out vec4 pixel;
${breeze}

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
#ifdef HDR
  // Keep light above paper white: alpine-post.js rolls it off and blooms it.
  return max(c,0.);
#endif
  // A soft shoulder preserves the colour of snow and the sunlit jersey.
  vec3 hi=max(c-.79,0.);
  return min(c,vec3(.79))+hi/(1.+hi*4.2);
}
float visibility(float d,float facing){
  float reach=mix(43.,19.,ranges.z);
  if(!shadows || d>reach)return 1.;
  vec3 q=.5+.5*(sunView*(point-anchor));
  q.z-=(.068+.196*(1.-facing))/360.;
  float lit=texture(occlusion,q);
#ifndef SOFTWARE
  float soft=(1.-ranges.z)*(1.-smoothstep(23.,28.,d));
  if(soft>0. && lit>.001){
    vec2 dxy=.77/vec2(textureSize(occlusion,0));
    float taps=texture(occlusion,q+vec3(dxy,0.))+texture(occlusion,q-vec3(dxy,0.))+
      texture(occlusion,q+vec3(dxy.x,-dxy.y,0.))+texture(occlusion,q+vec3(-dxy.x,dxy.y,0.));
    lit=mix(lit,taps*.25,soft*(2./3.));
  }
#endif
  return mix(lit,1.,smoothstep(reach*.67,reach,d));
}
#ifndef SOFTWARE
// Integrate sun visibility between camera and subject for light shafts
// through the trees. Reuse the local atlas and stop at the first surface.
vec3 shafts(vec3 v,float d,float sun){
  if(!shadows || ranges.z>=1. || detailLevel<1.5 || sun<.46 || d<3. || shelter>.94)return vec3(0.);
  float reach=min(29.,d),exposure=0.;
  vec3 start=.5+.5*sunView*(eye-anchor);
  vec3 ray=.5*sunView*(v*reach);
  for(int i=0;i<5;i++){
    float t=(float(i)+.5)*.2;
    exposure+=.2*texture(occlusion,start+ray*t);
  }
  float scatter=(.082+.147*weather.y+.061*front)*(1.-ranges.z);
  return glow*scatter*exposure*pow(sun,6.)*(reach/29.)*(1.-shelter)*(1.-weather.x*.76);
}
#endif
// Intersect sky, reflected and shadow rays with the same moving deck.
// The broadest features are about 3 km across. Keep harmonics integral
// so the periodic texture (and its normal mips) wrap without a jump.
const float span=${cloudSpan}.;
const float thickness=740.;
float cloudBase(){return max(3720.,eye.y+450.);}
vec2 cloudUV(vec3 p,vec3 ray){
  float rise=max(0.,cloudBase()+.5*thickness-p.y);
  return (p.xz+ray.xz*(rise/max(.045,ray.y)))/span-cloudTravel;
}
float cloudCover(vec2 q){
  float bank=noise2(q);
#ifndef SOFTWARE
  bank=.72*bank+.28*noise2(q*3.);
#endif
  return bank+.115*weather.x+.054*front;
}
#ifndef SOFTWARE
// Integrate extinction and in-scattered light along a finite ray through
// the deck. Each sample probes towards the sun for self-shadowing. Skip
// the march on balanced and performance settings, including mobile.
vec4 cloudVolume(vec3 v,float sun,vec2 q,float wall,vec3 low,vec3 high){
  int count=detailLevel>2.5?7:4;
  float stepSize=1./float(count),trans=1.;
  float depth=thickness/span;
  vec2 across=v.xz*(depth/max(v.y,.06));
  // A shallow ray can travel hundreds of metres between samples. Filter
  // over that interval, not just one screen pixel, or a single wisp is
  // repeated in horizontal bands above distant peaks.
  float footprint=max(length(fwidth(q)),length(across)*stepSize*.63);
  float mip=log2(max(1.,footprint*float(textureSize(grain,0).x)));
  float phase=.27+.48*pow(sun,8.);
  vec3 colour=vec3(0.);
  for(int j=0;j<7;j++){
    if(j>=count)break;
    float t=(float(j)+.5)*stepSize;
    float h=t*(.65+.35*t);
    vec2 p=q+(h-.5)*across;
    // Wind shear displaces finer detail with height. Spend more samples
    // at the dense base and account for the longer steps near the crown.
    float broad=textureLod(grain,p,mip).r;
    float billow=textureLod(grain,p*3.+(h-.5)*vec2(.11,-.087),mip+1.35).r;
    float wisp=textureLod(grain,p*9.+h*vec2(-.31,.19),mip+2.54).r;
    float density=.64*broad+.36*billow+.2*(wisp-.5)+.115*weather.x+.054*front+.15*wall;
    density-=.15*sq(h)+.056*(1.-smoothstep(.0,.21,h));
    float water=smoothstep(.47,.6,density);
    float absorb=1.-exp2(-water*stepSize*(.65+.7*t)*min(10.,3.3/max(v.y,.04)));
    vec2 ahead=p+light.xz*(depth*(1.-h)*.58/max(.12,light.y));
    float shadow=smoothstep(.38,.68,textureLod(grain,ahead,mip).r+.11*weather.x+.14*wall);
    float direct=exp2(-shadow*(1.-h)*2.8/max(.3,light.y));
    // Flat grey-blue bases, bright tops, and a silver edge towards the sun.
    vec3 scattering=mix(low*.86,high*1.16,.2+.25*h+.55*direct);
    scattering+=glow*phase*direct*(1.-water*.5)*(1.+1.6*pow(sun,12.)*(1.-water));
    colour+=trans*absorb*scattering;
    trans*=1.-absorb;
  }
  return vec4(colour,1.-trans);
}
#endif
// Sample a column of steam above the lip in world space. Depth keeps the
// plume behind the crater, foreground ridges, bridge cables and riders.
vec3 plume(vec3 c,vec3 v,float depth){
  if(bore.w==0.||tube>.0||depth<230.)return c;
  vec3 centre=vent-eye;
  float t=dot(centre.xz,v.xz)/max(.01,dot(v.xz,v.xz));
  if(t<=0.||t>=depth||t>9800.)return c;
  vec3 q=t*v-centre;
  if(q.y< -115.||q.y>625.||dot(q.xz,q.xz)>540.*540.)return c;
  float h=clamp(q.y/625.,0.,1.);
  vec2 drift=vec2(176.,38.)*h;
  float radius=58.+206.*h;
  float crosswind=dot(q.xz-drift,vec2(-v.z,v.x));
  vec2 p=vec2(crosswind,q.y-4.*time)*.00105;
  float curl=noise2(.56*p+.002*time);
  float haze=.54*curl+.31*noise2(p*1.79+.04*curl)+.15*noise2(p*3.4);
  float r=abs(crosswind+radius*1.51*(curl-.5))/radius;
  float density=(1.-smoothstep(.12,1.44,r+.48-1.23*haze))
    *smoothstep(-115.,-24.,q.y)*(1.-smoothstep(.25,1.,h))
    *(1.-smoothstep(4200.,9800.,t))*smoothstep(.09,.62,haze);
  vec3 steam=(fill+.44*beam)*(.14+.77*haze);
  float fountain=1.-smoothstep(-25.,185.+52.*haze,q.y);
  float flare=fountain*(1.-smoothstep(.25,1.7,r));
  steam+=vec3(1.62,.36,.055)*flare*(.78+.22*sin(.94*time+4.*haze));
  return mix(c,steam,density)+vec3(.31,.072,.012)*flare*max(0.,1.-t/8100.);
}
vec3 skyColour(vec3 v,float sun,vec3 haze){
  float h=max(0.,v.y);
  vec3 c=mix(haze,sky,1.-exp(-4.6*h));
  c*=1.-.43*smoothstep(.32,1.,h);
  float facing=dot(v.xz,stormBank.xy);
  float wall=front*smoothstep(-.33,.82,facing)*(1.-smoothstep(.11,.56,h));
  float fade=smoothstep(.038,.19,h);
  float night=1.-smoothstep(.03,.19,sky.r+sky.g);
  vec3 low=mix(vec3(.54,.6,.69),sky*.79+.055,twilight);
  vec3 high=mix(vec3(1.04,1.025,1.01),glow*(.96-.69*night),twilight);
  vec2 k=cloudUV(eye,v);
  float mask=0.;
#ifndef SOFTWARE
  if(detailLevel>1.5 && h>.038){
    vec4 layer=cloudVolume(v,sun,k,wall,low,high)*fade;
    mask=layer.a;
    c=c*(1.-mask)+layer.rgb;
  }else
#endif
  {
    float clouds=cloudCover(k)+.15*wall;
#ifdef SOFTWARE
    clouds=.72*clouds+.28*noise2(k*3.);
#endif
    float rim=smoothstep(.028,.137,clouds-noise2(k+light.xz*.011));
    mask=.96*fade*smoothstep(.46,.615,clouds);
    c=mix(c,mix(low,high,clamp(.46+(clouds-.6)*2.4+rim,0.,1.)),mask);
  }
  c+=glow*(.24*pow(sun,16.)+.56*pow(sun,240.)+2.4*smoothstep(.99965,.99992,sun))*(1.-.77*mask);
  float moon=max(0.,dot(v,normalize(vec3(.36,.27,-.89))));
  c+=vec3(.71,.84,1.)*(1.-mask)*night*(.32*pow(moon,190.)+1.83*smoothstep(.99956,.99966,moon));
  vec3 squall=mix(vec3(.18,.239,.324),haze*.43,twilight);
  c=mix(c,squall,wall*(.31+.44*mask));
  // Slanting precipitation hangs below the dark bank. Columns use the
  // same ground coordinates as distant mountain faces so the veil moves
  // across a valley as one piece instead of following the camera.
  if(stormBank.w>.01 && facing>.05 && h<.41){
    vec2 axis=vec2(-stormBank.y,stormBank.x);
    vec2 intersection=eye.xz+v.xz*(stormBank.z/facing);
    float col=dot(intersection,axis)*.0021+h*.32;
    float streak=noise2(vec2(col*9.,h*1.7+time*.017));
    float drift=.62*noise2(vec2(col,time*.009))+.38*streak;
    float veil=(1.-smoothstep(.07,.26+.12*drift,h))*smoothstep(.05,.82,facing);
    c=mix(c,mix(haze,squall,.53),stormBank.w*veil*(.15+.58*drift));
#ifndef SOFTWARE
    // A sun shower can produce a primary bow only in the rain curtain
    // opposite a low sun. The three cone angles bracket 40–42 degrees.
    if(light.y>.025&&light.y<.67&&weather.z<.01){
      float ca=-dot(v,light);
      vec3 arc=vec3(.742,.754,.766)-ca;
      vec3 bow=exp(-9000.*arc*arc);
      float shine=(1.-twilight)*(1.-weather.x*.92)*stormBank.w*veil;
      c+=bow*shine*(.057+.15*drift);
    }
#endif
  }
  vec2 star=v.xy*480.+v.z*162.;
  float spark=texture(grain,(floor(star)+.5)/512.,-5.).g;
  c+=night*(1.-mask)*smoothstep(.996,1.,spark)*(.85-.82*length(fract(star)-.5));
  return mix(c,vec3(.56,.655,.717)*(.42+fill),weather.x*.65);
}
// The reflection probe shares the skyline used by the lake and the road.
// Its storage is only a 256 x 1 horizon profile. The Garage has no terrain
// buffers and uses two virtual softboxes to reveal the finish on curved tubes.
vec3 environment(vec3 r,float roughness,vec3 haze){
  float blur=.015+.39*roughness;
  vec3 ground=fill*vec3(.34,.36,.29);
  vec3 above=mix(haze,sky,smoothstep(.0,.67,r.y));
  if(textureSize(grain,0).x==1){
    float strip=abs(dot(r,vec3(.89,.41,-.19)));
    float key=1.-smoothstep(.055,.075+blur,strip);
    float rim=smoothstep(.89-blur,1.,r.y);
    return mix(ground*.55,above,.28+.62*max(0.,r.y))+(1.-roughness)*vec3(1.28*key+1.09*rim);
  }
  float ridgeY=.065;
#ifndef SOFTWARE
  if(detailLevel>.5 && ranges.w<1. && abs(r.y)<.74){
    vec2 band=textureLod(ridge,vec2(atan(r.x,r.z)/6.2831853,.5),0.).rg;
    ridgeY=mix(band.r*1.3,ridgeY,ranges.w);
    ground=mix(ground,mix(.52*sky,.73*fill,band.g),smoothstep(-.08,.15,r.y)*(1.-ranges.w));
  }
#endif
  vec3 reflection=mix(ground,above,smoothstep(ridgeY-blur,ridgeY+blur,r.y));
  return mix(reflection,fill*.13,shelter);
}
vec3 lake(vec3 v,float d,vec3 haze){
  // Four wave octaves crossing at different angles and speeds. Near the
  // camera the surface is choppy; with distance the fine octaves average
  // out and the water turns into a mirror, as it does from a shore.
  vec2 q=point.xz;
  vec2 s=vec2(0.);
  s+=(texture(grain,q*vec2(.011,.016)+time*vec2(.004,.006)).ba-.5)*1.;
  s+=(texture(grain,mat2(.8,.6,-.6,.8)*q*.031-time*vec2(.011,.004)).ba-.5)*.62;
  float calm=1.-smoothstep(40.,900.,d);
  if(ranges.w<1.){
    s+=(texture(grain,mat2(.3,-.95,.95,.3)*q*.083+time*vec2(.019,-.012)).ba-.5)*.42*calm;
#ifndef SOFTWARE
    s+=(texture(grain,q*.21+time*vec2(-.031,.027)).ba-.5)*.26*calm*calm;
#endif
  }
  float chop=mix(.16,.62,calm)*(1.+.8*weather.w);
  vec3 n=normalize(vec3(s.x*chop,1.,s.y*chop));
  vec3 r=reflect(v,n);r.y=abs(r.y);
  // Reflected skyline, sky gradient and the cloud deck.
  vec2 band=texture(ridge,vec2(atan(r.x,r.z)/6.2831853,.5)).rg;
  float line=band.r*1.3;
  float mount=smoothstep(-.03,.03,line-r.y);
  vec3 above=mix(haze,sky*.92,smoothstep(.0,.55,r.y));
#ifndef SOFTWARE
  if(detailLevel>.5&&ranges.w<1.){
    float clouds=smoothstep(.45,.66,cloudCover(cloudUV(point,r)));
    vec3 lit=mix(vec3(.62,.67,.74)*(.5+fill*.6),glow*.95,.35);
    above=mix(above,lit,clouds*(1.-mount)*smoothstep(.04,.3,r.y)*(1.-ranges.w));
  }
#endif
  vec3 reflection=mix(above,mix(sky*.5,fill*.8,band.g)*.85,mount);
  reflection*=1.-.27*front*smoothstep(-.2,.75,dot(r.xz,stormBank.xy));
  // Schlick Fresnel for water (F0 = 0.02).
  float nv=clamp(dot(-v,n),0.,1.);
  float f=.02+.98*pow(1.-nv,5.);
  // Light leaving the water body: deep blue offshore, green-teal where the
  // waves are thin and lit from behind, and darker with depth of view.
  vec3 deep=vec3(.012,.07,.11),shallow=vec3(.04,.2,.19);
  vec3 body=mix(shallow,deep,smoothstep(8.,140.,d))*(fill*.9+beam*.55*max(light.y,0.));
  float crest=max(0.,s.x*light.x+s.y*light.z)*calm;
  body+=vec3(.02,.09,.07)*crest*beam*.6;
  vec3 c=mix(body,reflection,f);
  // Sun glitter: a GGX lobe whose width follows the wave slopes, plus
  // sparkle on the steepest facets close to the camera.
  vec3 h=normalize(light-v);
  float nh=max(dot(n,h),0.),rough=mix(.05,.16,calm)*(1.+.6*weather.w);
  float a2=rough*rough*rough*rough;
  float lobe=a2/(3.14159*sq(nh*nh*(a2-1.)+1.));
  float lit=max(light.y,0.)>0.?1.:0.;
  vec3 glint=glow*lobe*f*.25*(1.-.9*weather.x)*lit;
#ifndef SOFTWARE
  float spark=texture(grain,q*.9+time*vec2(.05,-.03)).g;
  glint+=glow*smoothstep(.93,.99,spark)*pow(nh,300.)*3.*calm*lit;
#endif
  return c+glint;
}
// Roughness and normal-incidence reflectance for dry stone, ice and
// water. Fractures stay wet as the exposed slabs dry in the wind.
vec2 mineral(float ice,float wet,float grit){
  float rough=mix(.56+.28*grit,.76,ice);
  return vec2(mix(rough,.21+.18*grit,wet),mix(mix(.041,.018,ice),.02,wet));
}
vec3 land(inout vec3 normal,float d,out vec2 material){
  material=vec2(.94,.03);
  float fields=tint.g*(1.-smoothstep(960.,1240.,point.y));
  float cropTone=clamp(uv.x,0.,1.);
#ifdef SOFTWARE
  vec4 a=texture(grain,point.xz*.0029+point.y*vec2(.00078,.0021));
  vec4 b=texture(grain,point.xz*.042);
  float n=.7*a.r+.3*b.r;
  vec3 c=mix(vec3(.16,.295,.115),vec3(.527,.641,.237),n);
  c=mix(c,vec3(.065,.215,.139),tint.r*smoothstep(30.,150.,d));
  c=mix(c,mix(vec3(.265,.413,.126),vec3(.754,.623,.245),cropTone),fields);
  c=mix(c,vec3(.912,.796,.56),tint.b);
  float cliff=smoothstep(.09,.326,1.-normal.y+.00021*point.y+.23*(n-.5));
  c=mix(c,vec3(.411,.396,.389),cliff);
  c=mix(c,vec3(.203,.168,.16)*(.76+.53*n),max(-uv.x,0.));
  // Wind scours steep faces even above the snowline. Preserve blue
  // shadows and visible stone seams on the lower resolution path too.
  float snow=smoothstep(1420.,1950.,min(point.y-snowRise,2290.)+1020.*(n-.5)-3300.*(1.-normal.y));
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
  // Retain slope colours, exposed rock and the snowline at every budget.
  // Fade centimetre-scale maps to their mean before skipping the fetches.
  float fine=1.-ranges.y*smoothstep(16.,46.,d);
  vec4 closeup=vec4(.5),turf=vec4(.5);
  float speckle=.5;
  if(fine>0.){
    closeup=mix(closeup,texture(grain,pos*.079),fine);
    turf=mix(turf,texture(grain,pos*.022,-.51),fine);
    speckle=mix(.5,texture(grain,pos*.151).g,fine);
  }
  float mixin=.47*broad.r+.32*mid.r+.21*closeup.r;
  // Meadow colour: lush green in hollows, olive on open ground, and straw
  // where it dries out on knolls. Field-scale patches, never a single lawn.
  vec3 grass=mix(vec3(.075,.168,.055),vec3(.27,.355,.12),smoothstep(.2,.8,mixin));
  // Clover-dark swales and sun-bleached knolls, tens of metres across.
  float dry=smoothstep(.52,.8,.6*mid.g+.4*broad.g)*(1.-tint.g);
  grass=mix(grass,vec3(.4,.38,.22),dry*.6);
  grass=mix(grass,grass*vec3(.84,.98,.9),smoothstep(.55,.25,mid.g)*.6);
  // Tussocks: metre-scale clumps that sit a little darker in their own shade.
  float tussock=smoothstep(.55,.78,turf.r);
  grass*=1.-.22*tussock*fine;
  float trees=smoothstep(26.,146.,d)*tint.r;
  grass=mix(grass,vec3(.06,.19,.138)*(.65+mid.r*.73),trees);
  grass=mix(grass,vec3(.526,.485,.274),smoothstep(535.,1220.,y));
  vec2 farm=vec2(dot(pos,vec2(.866,.5)),dot(pos,vec2(-.5,.866)));
  vec2 edge=fract(farm/vec2(132.,88.));
  // Rotate furrows by parcel and leave a two-metre headland for turns.
  // Suppress crop shimmer once a row projects to less than a pixel.
  float furrow=mix(farm.x,farm.y,step(.5,cropTone))*5.3;
  float head=min(min(edge.x,1.-edge.x)*132.,min(edge.y,1.-edge.y)*88.);
  float row=(.5+.5*cos(furrow))*smoothstep(.7,2.6,head)*(1.-smoothstep(.9,3.,fwidth(furrow)));
  vec3 crop=mix(vec3(.196,.395,.103),vec3(.835,.657,.28),cropTone);
  crop*=.59+.4*mid.r+.14*row+.22*closeup.r;
  crop=mix(vec3(.181,.289,.099),crop,smoothstep(.011,.049,min(edge.x,edge.y)));
  grass=mix(grass,crop,fields*.87);
  // Sun catches the exposed backs of windblown grass beyond the last
  // individual stems. Fade before distant terrain, snow and bare rock.
  float openField=(1.-tint.r)*(1.-smoothstep(60.,205.,d))*(1.-smoothstep(860.,1340.,y));
  grass*=1.+weather.w*gust(pos)*openField*(.11+.08*tint.g);
  float dune=sin(farm.x*13.+2.*sin(farm.y*1.6)+closeup.r*5.);
  vec3 sand=vec3(.897,.753,.516)*(.84+.31*mid.r+.037*dune*(1.-smoothstep(5.,55.,d)));
  grass=mix(grass,sand,tint.b);
  // Small stems and flowers break up large patches seen at shallow angles.
  float flecks=smoothstep(.69,.825,turf.g)*smoothstep(.495,.65,closeup.r)*(1.-tint.b);
  grass*=.53+.35*closeup.r+.18*speckle+.46*turf.g;
  // Blades seen side-on: short streaks along four fixed ground directions,
  // weighted towards whichever runs closest to the line of sight, so they
  // stand up on screen without swimming as the camera turns.
  float meadow=(1.-tint.b)*(1.-trees)*(1.-fields*.6);
  float nearBlades=(1.-smoothstep(6.,38.,d))*meadow*fine;
  if(nearBlades>.01){
    vec3 v=normalize(point-eye);
    vec2 look=normalize(v.xz+1e-4);
    // Four axes 45 degrees apart: the nearest is never far off the line
    // of sight, and blades stay short enough not to read as motion blur.
    const vec2 a0=vec2(1.,0.),a1=vec2(.7071,.7071),a2=vec2(0.,1.),a3=vec2(-.7071,.7071);
    vec4 w=pow(abs(vec4(dot(look,a0),dot(look,a1),dot(look,a2),dot(look,a3))),vec4(10.));
    w/=w.x+w.y+w.z+w.w;
    // One texel of white noise is a blade about 1.5 cm wide, 6 cm long.
    vec2 k=vec2(.032,.13);
    float s0=texture(grain,vec2(dot(pos,a0),dot(pos,vec2(-a0.y,a0.x)))*k).g;
    float s1=texture(grain,vec2(dot(pos,a1),dot(pos,vec2(-a1.y,a1.x)))*k+.37).g;
    float s2=texture(grain,vec2(dot(pos,a2),dot(pos,vec2(-a2.y,a2.x)))*k+.71).g;
    float s3=texture(grain,vec2(dot(pos,a3),dot(pos,vec2(-a3.y,a3.x)))*k+.19).g;
    float blade=dot(w,vec4(s0,s1,s2,s3));
    // Dark gaps between blades, bright tips: skewed, not symmetric noise.
    grass*=1.+nearBlades*(.9*smoothstep(.35,.95,blade)-.42*(1.-smoothstep(.05,.4,blade)));
  }
  // Across a field you see the lit sides of blades; looking down, the dark
  // gaps and soil between them.
  vec3 view=normalize(point-eye);
  float across=1.-smoothstep(.05,.55,abs(view.y));
  grass=mix(grass*vec3(.86,.85,.8),grass*vec3(1.08,1.1,.94),across*meadow+(1.-meadow)*.5);
  // Thin blades glow when the sun is behind them.
  float back=pow(max(dot(view,light),0.),4.)*meadow*(1.-smoothstep(40.,260.,d));
  grass*=1.+.55*back*vec3(.9,1.,.55);
  grass=mix(grass,vec3(.78,.66,.42),.55*flecks);
  float steep=1.-normal.y;
  float cliff=smoothstep(.055,.3,steep+.27*(mixin-.58)+smoothstep(425.,1310.,y)*.17);
  vec4 strata=texture(grain,face*vec2(.0046,.0021)+.079*mid.r);
  float crease=abs(strata.r-.48);
  float fracture=.68*strata.r+.32*mid.r;
  // Bedding dips across the slope and breaks up in glacial troughs.
  // Filter out the thin dark seams before individual strata can shimmer.
  float bed=face.y*.34+2.72*mid.r+6.25*broad.r;
  float seam=(1.-smoothstep(.016,.085,abs(fract(bed)-.5)))*(1.-smoothstep(.13,.56,fwidth(bed)));
  float gully=smoothstep(.02,.32,1.-uv.y);
  vec3 stone=mix(vec3(.098,.121,.171),vec3(.658,.597,.534),smoothstep(.22,.76,fracture));
  stone*=.66+.36*smoothstep(.008,.082,crease)+.25*(closeup.r-.39);
  // Iron-rich strata in sandy basins and dark mineral streaks below
  // converging drainage channels. Reuse the existing geological samples.
  stone=mix(stone,stone*vec3(1.37,.83,.59),tint.b);
  float seep=gully*smoothstep(.18,.62,steep)*(1.-smoothstep(.31,.5,fracture));
  stone*=1.-.31*seam-seep*(.12+.28*roadFilm.x);
  vec3 c=mix(grass,stone,cliff);
  c=mix(c,stone*vec3(.66,.57,.56),max(-uv.x,0.));
  c=mix(vec3(.71,.66,.47),c,smoothstep(1.,6.,y));
  float line=min(y-snowRise,2290.)-1490.+(broad.r-.5)*1080.+(fracture-.5)*785.-3340.*steep;
  // Sheltered gullies and north faces keep snow below the main snowline.
  line+=310.*gully-225.*normal.z;
  float drift=smoothstep(.19,.67,.6*mid.r+.25*broad.r+.15*closeup.r);
  vec3 ice=mix(vec3(.438,.576,.749),vec3(.842,.889,.945),drift);
  // Wind-cut ridges in the crust. Use the signed mip-filtered slopes
  // and grain already sampled for meadow detail, anchored to the ground.
  float nearSnow=1.-smoothstep(24.,112.,d);
  float ridge=dot(closeup.ba-.5,light.xz);
  float crust=.22*(closeup.r-.5)+.19*(turf.g-.5)+.16*(speckle-.5)+.38*ridge;
  ice*=1.+nearSnow*crust;
  if(kind==3){
    // Salt, grit and disturbed snow at the plough line. Let small aprons
    // of broken stone show through on the inside of a switchback.
    float edgeDist=uv.x+1.7*(closeup.r-.5)+.63*(turf.g-.5)+2.7*(mid.r-.5);
    float thaw=(1.-smoothstep(4.2,7.35,edgeDist))*smoothstep(1360.,1510.,y-snowRise);
    vec3 grit=vec3(.34,.309,.281)*(.26+.58*speckle+.91*turf.g+.25*closeup.r);
    ice=mix(ice,grit,thaw*(.28+.62*smoothstep(.29,.69,turf.g+.25*(speckle-.5))));
  }
  float snow=smoothstep(-104.,215.,line);
  c=mix(c,ice,snow);
  // Reuse the mip-filtered slopes of the colour projections. Project
  // their gradients into the tangent plane, even on vertical cut faces.
  vec2 grainSlope=mid.ba-.5;
  vec2 rockSlope=strata.ba-.5;
  vec3 slope=mix(vec3(grainSlope.x,0.,grainSlope.y)*.36,
    vec3(.88,.0,-.47)*rockSlope.x+vec3(.21,1.,.18)*rockSlope.y,cliff);
  slope*=1.-.58*snow;
  normal=normalize(normal-slope+normal*dot(slope,normal));
  float damp=roadFilm.x*(1.-snow)*clamp(.5+.51*gully+.3*seam+.45*(.5-fracture),0.,1.);
  material=mix(material,mineral(snow,damp,fracture),max(cliff,snow));
  return c*uv.y*(.81+.36*mid.r)*(1.-damp*(.12+.22*cliff));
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

vec3 asphalt(vec3 v,vec3 normal,out float worn){
  worn=0.;
  // Overlapping fork surfaces share one continuous patch of aggregate.
  // Only the exposed verge and the seam between diverging lanes get paint.
  if(kind==39){
    vec4 g=texture(grain,point.xz*.051),fine=texture(grain,point.xz*.17);
    float repair=noise2(point.xz*.011);
    vec3 sharedRoad=mix(vec3(.15,.155,.165),vec3(.405,.4,.392),g.r*.4+g.g*.42+repair*.18);
    // Junction aprons carry the same grit and patching as the lanes.
    sharedRoad+=.075*(fine.g-.5);
    sharedRoad*=1.-.12*smoothstep(.55,.62,repair);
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
  // The long axis of a repair follows the road. World-space drift breaks
  // up the repeat on straights and keeps opposite lanes from mirroring.
  float patches=noise2(uv*vec2(.127,.0083)+point.xz*.0019);
  float coarse=stone.g*.47+stone.r*.27+patches*.26;
  // Aged binder greys in the sun; the colour is a neutral, slightly warm grey.
  vec3 c=mix(vec3(.15,.155,.165),vec3(.405,.4,.392),coarse);
  // Polished tyre tracks, centre seam, fine aggregate and eroded paint.
  float rut=abs(x-1.84+.13*(patches-.5))-.755;
  worn=exp(-8.*sq(rut));
#ifndef SOFTWARE
  // Narrow saw-cut repairs and dark sealed edges underneath the paint.
  // Reuse the road textures, tapering the extra detail into junctions.
  float cut=patches+.044*(stone.r-.5)+.014*(aggregate.r-.5)-.59;
  float fade=smoothstep(5.,18.,abs(tint.b))*(1.-smoothstep(.07,.32,fwidth(uv.y)));
  float width=max(.009,.55*fwidth(cut));
  float bitumen=smoothstep(-width,width,cut);
  float seal=band(cut,.008,width);
  c*=1.-fade*(bitumen*(.105+.066*aggregate.r)+.14*seal)*(1.-.45*worn);
#endif
  c+=.027*worn-.018*exp(-24.*x)+.082*(aggregate.g-.5);
  // Engines drip down the middle of each lane, between the wheel paths.
  float drip=exp(-7.*sq(x-1.84))*(.55+.45*noise2(uv*vec2(.9,.06)));
  c*=1.-.15*drip;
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

// Water retained in the surface, standing pools and visible wetness.
// Shared junctions have no stable lane axis. Timber and loose surfaces
// drain through their joints and pores instead of mirroring the sky.
vec3 roadMoisture(vec3 normal,float exposure,float worn){
  float x=abs(uv.x),water=roadFilm.x;
  bool paved=kind==5||kind==32;
  float drainage=kind==20?.39:kind==16?.68:kind==29?.82:1.;
  float edge=paved?smoothstep(2.97,3.72,x):0.;
  float shade=1.-clamp(exposure,0.,1.);
  float wetness=noise2(point.xz*.018)+.15*water;
  // Traffic clears the wheel paths first. Cool shaded verges stay dark
  // during drying. Heavy rain fills the shallow depressions again.
  wetness+=(.14*shade+.12*edge-.17*worn)*(1.-.77*water);
  float film=smoothstep(.29,.69,wetness);
  float pool=0.;
  if(paved){
    vec2 basin=uv*vec2(.132,.032)+point.zx*.0051;
    float depth=noise2(basin)+.16*noise2(basin*3.8)+.1*water;
    float levelRoad=1.-smoothstep(.018,.062,length(normal.xz));
    float low=max(.79*worn,band(x-3.31,.23,.18));
    pool=levelRoad*low*smoothstep(.25,.72,water)*(1.-roadFilm.y)*smoothstep(.588,.71,depth);
    // Thin rivulets run in the gutter on a gradient even where the road
    // is too steep to hold a standing puddle.
    float gutter=band(x-3.64,.084,.16)*(1.-levelRoad)*weather.x;
    film=max(film,max(pool,gutter));
  }
  float wet=max(water,roadFilm.y)*(1.-shelter)*(.35+.45*film+.2*pool);
  return vec3(film*drainage,pool,wet*drainage);
}

// Local cavity occlusion travels with the bike. It adds contact at the
// saddle, bottom bracket, nape and between legs without a screen-space pass.
float cavity(){
  vec3 p=localPos;
  float between=1.-smoothstep(.016,.135,abs(p.x));
  float perch=dot(p.yz-vec2(.94,-.206),p.yz-vec2(.94,-.206));
  float crank=dot(p.yz-vec2(.277,0.),p.yz-vec2(.277,0.));
  float neck=dot(p.yz-vec2(1.4,.297),p.yz-vec2(1.4,.297));
  float seams=.29*(1.-smoothstep(.002,.029,perch))+.19*(1.-smoothstep(.001,.034,crank))
    +.26*(1.-smoothstep(.001,.018,neck));
  float legs=1.-smoothstep(.35,1.2,p.y);
  return (1.-between*(.13*legs+seams))*(.54+.46*smoothstep(.008,.116,p.y));
}

// GGX with correlated Smith visibility, shared by the bike and terrain.
float microfacet(float nh,float nv,float facing,float rough){
  float a2=max(.002,sq(sq(rough)));
  float distribution=a2/(3.141593*sq(1.-(1.-a2)*sq(nh)));
  float smith=.5/(nv*sqrt(a2+(1.-a2)*sq(facing))+facing*sqrt(a2+(1.-a2)*sq(nv)));
  return distribution*smith*facing;
}
#ifndef SOFTWARE
vec3 rockLight(vec3 base,vec3 n,vec3 v,float facing,float lit,vec2 material,vec3 haze){
  vec3 h=light-v;
  h*=inversesqrt(max(1e-6,dot(h,h)));
  float nh=clamp(dot(n,h),0.,1.),nv=clamp(abs(dot(n,v)),.04,1.);
  float rough=min(.98,material.x+.16*length(fwidth(n)));
  float fresnel=mix(material.y,1.,pow(1.-clamp(dot(light,h),0.,1.),5.));
  float direct=fresnel*microfacet(nh,nv,facing,rough);
  // At grazing angles the wet face reflects the sky, while rough
  // surfaces scatter more of that energy back into diffuse light.
  float reflectance=mix(material.y,max(material.y,1.-rough),pow(1.-nv,5.));
  vec3 skyLight=mix(fill,haze,max(0.,reflect(v,n).y));
  return base*(1.-reflectance)+skyLight*reflectance+beam*lit*min(.88,direct);
}
#endif
// Increase the roughness on subpixel normals to stop polished spokes
// and the edge of the helmet sparkling in motion.
vec3 lacquer(vec3 base,vec3 n,vec3 v,float facing,float lit,vec3 haze){
  bool lens=kind==42,metal=kind==43 || kind==36,carbon=kind==44;
  bool frame=kind==46&&uv.y<.5;
  bool flake=frame&&finish.y==1.,laminate=frame&&finish.y==2.;
  float rough=lens?.088:metal?.27:carbon?.33:kind==46?(flake?.195:.14)+.255*finish.x:.22;
  float roughAA=clamp(length(fwidth(n))*.12,0.,.24);
  rough=min(.95,rough+roughAA);
  float nv=clamp(abs(dot(n,v)),.04,1.);
  float coat=kind==46?1.-finish.x*.33:1.;
  float f0=lens?.4:metal?.62:carbon?.052:flake?.36:laminate?.065:.04;
  float edge=pow(1.-nv,5.);
  float fresnel=mix(f0,1.,edge);
  vec3 h=light-v;
  h*=inversesqrt(max(1e-6,dot(h,h)));
  float nh=clamp(dot(n,h),0.,1.);
  float glint=min(1.3,microfacet(nh,nv,facing,rough)*fresnel);
  float polish=(1.-rough*.81)*coat;
  vec3 reflected=environment(reflect(v,n),rough,haze);
  vec3 bounce=reflected*sqrt(fresnel)*polish;
  // Cool spectra at glancing angles on coloured mirrored lenses.
  if(lens)bounce*=mix(tint+.41,vec3(.32,1.16,1.4),edge);
  if(flake){
    // Tint broad reflections, leaving the clearcoat glint neutral.
    bounce*=mix(.24+1.04*tint,vec3(1.),edge);
    base*=1.+.13*(1.-nv);
  }else if(laminate){
    // A diagonal twill with alternating tows under the lacquer. Filter
    // before individual threads become finer than a screen sample.
    vec2 q=localPos.yz+localPos.x*vec2(.77,-.64);
    vec2 twill=vec2(q.x+q.y,q.x-q.y)*94.;
    float resolve=1.-smoothstep(.14,.69,length(fwidth(twill)));
    float warp=sin(twill.x*6.283)+sin(twill.y*6.283);
    float fibres=mix(.73,1.27,smoothstep(-.28,.28,warp));
    base=(vec3(.042,.051,.069)+base*.13)*mix(1.,fibres,resolve);
    bounce*=.79+.21*resolve*warp;
  }else if(carbon){
    vec2 tex=(localPos.xy+vec2(.53,-.71)*localPos.z)*590.;
    float detail=1.-smoothstep(.26,2.74,length(fwidth(tex)));
    base*=1.+.19*detail*sin(tex.x+tex.y)*sin(tex.x-tex.y);
  }
  return base*(1.-fresnel*polish)+bounce+glow*lit*glint*polish;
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
    vec3 air=skyColour(v,sun,haze);
#ifndef SOFTWARE
    air+=shafts(v,29.,sun);
#endif
    pixel=vec4(film(plume(air,v,30000.)),1.);return;
  }
  // Cut only terrain, including tile skirts and the distant mesh. The
  // road and basalt vault conceal this cut at either end of the tunnel.
  if(bore.w>0.&&(kind==3||kind==4||kind==69)&&abs(point.y-bore.y)<60.){
    vec3 q=point-bore.xyz;
    float along=dot(q.xz,boreAxis.xz);
    float crossRoad=abs(dot(q.xz,vec2(-boreAxis.z,boreAxis.x)));
    float reach=bore.w-abs(along);
    float radius=mix(6.,22.,smoothstep(45.,115.,reach));
    float height=q.y-along*boreAxis.y;
    // Match the arched collar rather than cutting a rectangle above it.
    if(kind==69&&d<96.&&crossRoad<32.&&reach> -30.)discard;
    if(reach>0.&&height> -2.&&sq(crossRoad)+sq(max(0.,height-2.4))<sq(radius))discard;
  }
  if(kind==70){
    float radius=dot(uv,uv);
    if(radius>1.)discard;
    pixel=vec4(film(tint*(1.45-.72*radius)),1.);return;
  }
  if(kind==60){
    float axle=min(abs(uv.y+.428),abs(uv.y-.582));
    float tyre=1.-smoothstep(.0,1.,sq(uv.x*9.)+sq(axle*5.3));
    float ambient=1.-smoothstep(.0,1.,sq(uv.x*1.85)+sq(uv.y*.83));
    pixel=vec4(.026,.043,.082,tint.r*(.19*ambient+.49*tyre));return;
  }
  if(kind==61){
    float streak=1.-smoothstep(.0,1.,abs(uv.x)+abs(uv.y));
    float spread=smoothstep(.14,.86,noise2(point.xz*.19));
    pixel=vec4(.95,.12,.031,tint.r*streak*spread*(.24+.44*twilight));return;
  }
  if(kind==52){
    float density=1.-smoothstep(.0,1.,dot(uv,uv));
    pixel=vec4(film(.72*fill+.36*glow),.19*tint.r*density*opacity);return;
  }
  if(kind==31){
    float alpha=tint.r*roadFilm.x*(1.-smoothstep(.04,1.,dot(uv,uv)));
    pixel=vec4(film(.68*fill+.4*glow),alpha*.48*opacity);return;
  }
  if(kind==7){
    float alpha=1.-smoothstep(.04,1.,dot(uv,uv));
    // The gallery roof and tree canopies already block direct sunlight.
    // Preserve the soft contact shadow there without doubling the darkness.
    if(tint.g>.5){
      // Wet skies diffuse the projected silhouette. Contact at each
      // tyre is handled separately in the road shader and stays legible.
      float cloud=max(weather.x,max(front*.72,weather.y*.61));
      alpha*=(.23+.77*visibility(d,.5))*(1.-.87*smoothstep(.06,.97,cloud));
    }
    pixel=vec4(.026,.043,.082,alpha*tint.r*(1.-.32*twilight)*opacity);return;
  }
  // Project the moving cloud bank down the sun vector. One sample space
  // crosses the road, surrounding slopes, trees and each moving rider.
  float blanket=cloudCover(cloudUV(point,light));
  float sunlight=1.-(.36+.14*front)*smoothstep(.45,.66,blanket);
  sunlight*=1.-.8*shelter*(1.-smoothstep(4.,54.,d));
  vec3 c=tint;
  if(kind==2){
    c=lake(v,d,haze);
  }else if(kind==6){
    vec4 leaf=texture(forest,uv,-.53);
    if(leaf.a<.44)discard;
    float scatter=.61+.43*sun+.23*N.y;
    float frost=smoothstep(.3,.92,N.y)*(1.-smoothstep(-1.,3.,roadFilm.z));
    c=leaf.rgb*tint*(fill*.82+beam*scatter*sunlight)/max(.51,leaf.a);
    // The card always faces the camera, so light the half of the crown
    // that faces the sun and let the other half fall into its own shade.
    float across=(fract(uv.x*4.)-.5)*2.,key=dot(light.xz,normalize(vec2(-v.z,v.x)))*(1.-.6*twilight);
    c*=1.+.36*across*key*sunlight-.08*abs(key);
    c+=glow*sunlight*(.071+.13*weather.z)*pow(sun,5.)*smoothstep(.23,.85,leaf.a);
    c=mix(c,vec3(.79,.86,.92)*(.3+fill),weather.z*frost*.8);
    if(season==1.)c=mix(c,vec3(c.g*1.99,c.g*.84,c.b*.64),.55+.33*sin(point.x*.8));
    if(season==2.){
      float frostLine=smoothstep(235.,485.,point.y-snowRise);
      c=mix(c,vec3(.785,.857,.93)*(.27+fill),frostLine*smoothstep(.23,.6,c.g)*.92);
    }
    if(season==3.)c*=vec3(1.17,1.13,.88);
  }else if(kind==67){
    // Meter-scale rock strata, fine fractures and reflected molten light.
    vec2 wall=uv*vec2(.048,.087);
    float macro=noise2(wall*.16);
    float grainy=noise2(wall+.061*macro);
    float fault=smoothstep(.012,.087,abs(grainy-.485));
    float grains=noise2(wall*3.14);
    float ledge=sin(1.5*uv.y+.38*uv.x+12.*macro);
    c=tint*vec3(.65,.8,1.03)*(.14+.31*grainy+.18*macro+.47*grains+.084*ledge)*(.62+.38*fault);
    float bounce=1.-smoothstep(.4,10.,uv.y);
    c+=vec3(.26,.065,.011)*bounce*(.25+.92*grainy);
  }else if(kind==68){
    // Slow shear between incandescent seams and cooler plates of crust.
    vec2 flow=uv*vec2(.036,.083);
    float n=noise2(flow*.33+vec2(-time*.008,0.));
    float magma=noise2(flow+vec2(.18*n-time*.025,n*.12));
    float veins=1.-smoothstep(.012,.125,abs(magma-.48));
    float breakup=noise2(2.8*flow+vec2(-time*.082,magma*.27));
    float heat=smoothstep(.27,.68,n*.41+magma*.42+.17*breakup);
    c=mix(vec3(.105,.035,.032),tint*1.27,heat)+vec3(.9,.55,.11)*veins;
  }else if(kind==66){
    // Retroreflective lettering. The selected road alone gets a bright
    // mint panel and a black arrow, even after a last-second turn change.
    float ink=texture(forest,uv,-.65).a;
    bool selected=tint.r>.5;
    vec3 panel=selected?vec3(.37,.99,.82):vec3(.017,.15,.214);
    vec3 text=selected?vec3(.006,.074,.096):vec3(.93,.97,.98);
    c=mix(panel,text,ink)*(.88+.17*fill+.16*beam*sunlight);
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
    float worn=0.;
    vec2 material=vec2(.94,.03);
    if(kind==3 || kind==4){
      if(kind==4 && d<299.)discard;
      c=land(n,d,material);
      facing=max(0.,dot(n,light));
      if(season==1.)c*=vec3(1.18,.915,.77);
      if(season==2.){
        float drift=noise2(point.xz*.014+point.y*.024);
        // Winter follows the simulated 360 m snow line and its regional
        // anomaly. Do not blanket a dry harbour or desert in December.
        float level=point.y-snowRise+124.*(drift-.5);
        float cover=smoothstep(.68,.99,n.y+.21*(drift-.5))*smoothstep(235.,485.,level);
        c=mix(c,vec3(.748,.829,.91)*(.78+.39*drift),cover*.94);
        material=mix(material,vec2(.79,.018),cover);
      }
      if(season==3.)c*=vec3(.98,1.075,1.05);
    }else if(kind==5||kind==32||kind==39){
      c=asphalt(v,n,worn);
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
    }else if(kind==63){
      // Retaining blocks follow the road's grade. Filter the mortar at
      // distance, and darken the bottom courses where runoff gathers.
      vec2 block=uv*vec2(1.23,2.78);
      float blur=smoothstep(.16,.94,length(fwidth(block)));
      block.x+=.5*mod(floor(block.y),2.);
      float chip=noise2(floor(block)*.074);
      vec2 joint=abs(fract(block)-.5);
      float seam=smoothstep(.437,.49,max(joint.x,joint.y));
      c*=mix(.72+.54*chip-.29*seam,.94,blur)*(.76+.46*noise2(point.xz*.17));
      c*=1.-(.22+.32*roadFilm.x)*(1.-smoothstep(.06,.52,uv.y));
    }else if(kind==19){
      // Project the mineral strata across the vertical faces as well as
      // the caps. Snow stays in the fractures and on the windward ledges.
      vec2 rock=vec2(point.x*.94+point.z*.34,point.y+point.x*.21-point.z*.47);
      vec4 grainRock=texture(grain,rock*.016);
      vec4 grit=texture(grain,rock*.19+grainRock.r*.063);
      float cleft=abs(fract(rock.y*.81+grainRock.r*1.71+.23*grit.r)-.5);
      vec3 bare=c;
      c*=.41+.86*grainRock.g+.57*grit.r-.23*(1.-smoothstep(.01,.11,cleft));
#ifndef SOFTWARE
      // Sandstone: thin sediment beds of varied tone that wander a little
      // across the face, ledges bleached by the sun, and dark desert
      // varnish streaked down the walls below each ledge.
      float sandstone=smoothstep(.12,.26,c.r-c.b);
      if(sandstone>0.){
        float h=point.y+.9*(grainRock.r-.5);
        float bed=noise2(vec2(h*.36,3.7+.004*point.x)),thin=noise2(vec2(h*2.3,7.1+.01*point.z));
        vec3 tone=mix(vec3(1.14,.98,.86),vec3(.8,.56,.46),smoothstep(.3,.7,bed));
        tone*=.92+.16*mix(thin,.5,smoothstep(.15,.6,fwidth(h*2.3)));
        tone*=.66+.62*grit.r*(.6+.8*grainRock.g);
        float wall=1.-smoothstep(.35,.8,n.y);
        float varnish=smoothstep(.5,.78,texture(grain,vec2(dot(point.xz,vec2(.71,.71))*.021,h*.0011)).r);
        tone*=1.-.42*varnish*wall;
        tone=mix(tone,vec3(1.16,1.06,.92),smoothstep(.75,.95,n.y)*.6);
        c=mix(c,bare*tone,sandstone);
      }
#endif
      float adhesion=n.y+.76*(grainRock.r-.5)+.4*(grit.g-.5);
      float cap=smoothstep(.46,.92,adhesion)*smoothstep(1310.,1910.,point.y-snowRise+230.*(grainRock.g-.5));
      c=mix(c,vec3(.717,.797,.895)*(.77+.48*grit.r),cap);
      float damp=roadFilm.x*(1.-cap)*(.76-.38*grainRock.r);
      material=mineral(cap,damp,grit.r);
      c*=1.-.34*damp;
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
      if(style==5.)c=mix(c,ink,.92*(1.-smoothstep(.19,.23,abs(fract(uv.y*7.+.35)-.5))));
      if(style==6.)c=mix(c,ink,.94*smoothstep(.32,-.02,uv.y));
      if(style==7.)c=mix(c,ink,.92*smoothstep(.088,.1,abs(uv.x)));
      if(style==0.)c*=.79+.27*smoothstep(-.14,.12,uv.y);
    }else if(kind==9){
      // Blades are shaded where they meet the turf, paler towards the
      // tips, and glow when the low sun is behind them.
      float tip=uv.y*uv.y;
      c=mix(c*.42,c*vec3(1.12,1.08,.9),tip)*(.9+.2*uv.y);
      c*=1.+.6*tip*pow(max(dot(normalize(point-eye),light),0.),3.);
    }
    vec3 indirect=fill*(.77+.23*n.y)+vec3(.081,.049,.018)*(1.-n.y);
    float diffuse=facing;
    // Fabric and skin use a wrapped diffuse lobe instead of a plastic sheen.
    if(kind==15)diffuse=max(0.,(dotL+.24)/1.24);
    // Lycra hugs the body: a tighter wrap keeps the form of the torso and legs.
    else if(kind==14 || kind==17)diffuse=max(0.,(dotL+.12)/1.12);
    lit*=1.-weather.x*.69;
    c*=indirect+lit*diffuse*beam;
#ifndef SOFTWARE
    if(detailLevel>1.5&&(kind==3||kind==4||kind==19)){
      float gloss=1.-ranges.y*smoothstep(18.,80.,d);
      if(gloss>0.)c=mix(c,rockLight(c,n,v,facing,lit,material,haze),gloss);
    }
#endif
    bool roadway=kind==5||kind==16||kind==20||kind==29||kind==32||kind==39;
    if(roadway && max(roadFilm.x,roadFilm.y)>.001){
      vec3 moisture=roadMoisture(n,lit,worn);
      float filmWater=moisture.x,pool=moisture.y,wet=moisture.z;
      vec3 r=reflect(v,n);
      vec3 reflection=mix(haze,sky,smoothstep(.0,.44,r.y));
      if(pool>.02&&d<75.&&ranges.w<1.){
        // Rain dimples die away on dry, still or frozen patches.
        vec2 ripple=.038*(texture(grain,point.xz*.24+vec2(0.,time*.085)).ba-.5)
          *(weather.x-weather.z)*(1.-roadFilm.y);
        r=reflect(v,normalize(n+vec3(ripple.x,0.,ripple.y)));
        vec2 q=cloudUV(point,r);
        vec3 reflected=environment(r,.073,haze);
        float clouds=smoothstep(.45,.66,cloudCover(q))*smoothstep(.09,.43,r.y);
        reflection=mix(reflection,mix(reflected,haze,clouds),pool*(1.-ranges.w));
      }
      c=mix(c*(1.-wet*.37),reflection,wet*(.04+.61*fresnel+.26*pool));
      if(roadFilm.y>.01){
        // Use two scales and projections to avoid periodic horizontal
        // bands on frozen straights as the nearest texture mip changes.
        vec2 frostUV=mat2(.8,.6,-.6,.8)*point.xz;
        float frost=.68*noise2(frostUV*vec2(.067,.034))+.32*noise2(point.xz*.173);
        float crust=smoothstep(.38,.78,frost+.16*filmWater);
        c=mix(c,vec3(.75,.86,.97)*(fill+.24*lit*beam),roadFilm.y*crust*(1.-shelter)*.42);
      }
      // GGX water film. Shallow pools smooth out the asphalt aggregate.
      float alpha=mix(.24,.12,filmWater);
      alpha=mix(alpha,.047,pool);
      float nh=clamp(dot(n,light-v)*inversesqrt(max(.00001,dot(light-v,light-v))),0.,1.);
      float nv=max(.06,abs(dot(n,v)));
      float ggx=sq(alpha)/(3.14159*sq(1.-(1.-sq(alpha))*sq(nh)));
      float smith=nv/(alpha+(1.-alpha)*nv)*facing/(alpha+(1.-alpha)*facing);
      c+=glow*lit*wet*min(.94,(.019+.16*fresnel)*ggx*smith/(4.*nv));
    }
    if(weather.z>.01&&(kind==3||kind==4||roadway)){
      float layer=weather.z*smoothstep(.36,.92,n.y);
      if(roadway)layer*=smoothstep(2.4,4.6,abs(uv.x));
      if(kind==39)layer*=smoothstep(1.,8.,abs(tint.b));
      float drift=noise2(point.xz*.057+point.y*.029);
      float bank=roadway?smoothstep(.32,.63,drift):.5;
      c=mix(c,vec3(.82,.88,.95)*(.31+lit*beam*.31+fill*.51)*(.74+.44*drift),layer*(.74+.26*bank));
    }
    if(roadway && d<75.){
      // Measure in the rider's road plane, including steep ramps. The
      // contact patches remain attached through a low sun or a tunnel.
      vec2 delta=point.xz-headlamp.xy;
      float along=dot(delta,headlamp.zw)/max(.65,n.y);
      float across=abs(dot(delta,vec2(-headlamp.w,headlamp.z)));
      float axle=min(abs(along+.428),abs(along-.582));
      float contact=1.-smoothstep(.0,1.,sq(across*9.)+sq(axle*5.3));
      float ambient=1.-smoothstep(.0,1.,sq(across*1.85)+sq(along*.83));
      c*=1.-.21*ambient-.54*contact;
      // The seatpost lamp leaves a short broken red reflection behind
      // the bike on wet tarmac. It vanishes under cover and on dry days.
      if(roadFilm.x>.01 && along<-.22 && along>-4.5 && across<2.){
        // Reflect the seatpost lamp through the road plane and intersect
        // the ray to the eye. Keep the glint aligned on bends and slopes.
        vec2 lamp=headlamp.xy-.233*headlamp.zw*n.y-.874*n.xz;
        vec2 ray=eye.xz-lamp;
        float t=.874/(max(.04,dot(eye-point,n))+.874);
        vec2 shift=point.xz-(lamp+t*ray);
        vec2 axis=ray*inversesqrt(max(.001,dot(ray,ray)));
        float behind=max(0.,dot(-headlamp.zw,axis));
        float spread=smoothstep(.14,.86,noise2(point.xz*.19));
        float width=abs(dot(shift,vec2(-axis.y,axis.x)));
        float streak=1.-smoothstep(.0,.21,width+.18*abs(dot(shift,axis)));
        float strength=roadFilm.x*(1.-shelter)*spread*streak*behind;
        c+=vec3(.58,.042,.008)*strength*(.21+.69*twilight+.1*weather.x);
      }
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
      // Curtain wall: one tile per bay (2.6 m) and storey (3.1 m). Thin
      // mullions, an opaque spandrel at each floor slab, and glass that
      // reflects the sky at grazing angles and shows the rooms head on.
      vec2 tile=vec2(dot(point.xz,vec2(n.z,-n.x))*.38,point.y*.32);
      vec2 cell=floor(tile),f=fract(tile);
      vec4 seed=texture(grain,(cell+.5)/512.,-8.);
      vec2 aa=fwidth(tile)+.002;
      float mullion=smoothstep(.035,.035+aa.x,min(f.x,1.-f.x));
      float spandrel=smoothstep(.22,.22+aa.y,f.y)*smoothstep(.02,.02+aa.y,1.-f.y);
      float pane=mullion*spandrel;
      // Real panes are never perfectly coplanar: reflections break per pane.
      vec3 along=normalize(vec3(n.z,0.,-n.x));
      vec3 gn=normalize(n+along*(seed.r-.5)*.05+vec3(0.,1.,0.)*(seed.b-.5)*.03);
      vec3 r=reflect(v,gn);
      float fr=.04+.96*pow(1.-clamp(dot(-v,gn),0.,1.),5.);
      vec3 reflection=environment(r,.04,haze)*vec3(.55,.66,.7);
      reflection+=glow*lit*pow(max(dot(r,light),0.),600.)*6.;
      // Interiors: dark rooms, ceilings near the top, blinds at random heights.
      float blind=1.-seed.g*seed.g*.9;
      vec3 room=vec3(.028,.032,.036)*(.6+.8*seed.a)+fill*.05*smoothstep(.7,1.,f.y);
      room=mix(room,vec3(.36,.35,.33)*(fill*.7+.25),smoothstep(blind,blind+aa.y,f.y)*step(.35,seed.r));
      float enabled=step(.52,seed.g);
      room=mix(room,vec3(1.,.78,.48)*(.6+.5*seed.a),twilight*enabled*.85);
      vec3 glass=mix(room,reflection,clamp(.18+fr*1.3,0.,1.));
      // Frames and spandrels: anodised aluminium and dark glass panels.
      vec3 frame=c*1.35+vec3(.03,.032,.035)+fill*.04;
      frame=mix(frame,mix(frame*.55,reflection*.35,.5),smoothstep(.06,.1,f.y)*(1.-smoothstep(.18,.22,f.y)));
      c=mix(frame,glass,pane);
    }
    if(kind==12){
      vec3 r=reflect(v,n);
      vec3 glass=mix(vec3(.047,.098,.152),environment(r,.19,haze),.49+.45*fresnel);
      c=mix(glass,vec3(1.16,.726,.281),twilight*(.81-.31*fresnel));
    }
    if(kind==58){
      // Offset rows of perforations, filtered away at riding distance.
      vec2 grid=uv*219.;
      float width=max(fwidth(grid.x),fwidth(grid.y));
      grid.x+=.5*mod(floor(grid.y),2.);
      float hole=1.-smoothstep(.13,.29+.38*width,length(fract(grid)-.5));
      float blend=(1.-smoothstep(.42,1.06,width))*smoothstep(.5,.74,n.y);
      c=(c+fill*(.051+.089*fresnel)+.14*glow*lit*pow(spec,14.))*(1.-.83*hole*blend)*cavity();
    }else if(kind==56||kind==57){
      // Filter the tape overlap and moulded hood ribs as they recede.
      float pitch=fwidth(uv.x);
      float ridge=abs(fract(uv.x)-.5);
      float seam=1.-smoothstep(.018,.07+.5*pitch,ridge);
      float contrast=1.-smoothstep(.18,.85,pitch);
      c+=fill*(.086*fresnel+.038*max(n.y,0.))+.084*glow*lit*pow(spec,14.);
      c*=1.+contrast*(.08*cos(6.2831853*uv.x)-.32*seam);
      c*=cavity();
    }else if(kind==8 || kind==36 || (kind>=42 && kind<=47)){
      if(kind==45){
        // Raised tread blends to its average when the tyre is moving
        // faster than the camera can resolve individual grooves.
        float tread=uv.y*141.+abs(localPos.x)*520.;
        float motion=max(flutter.x,smoothstep(.8,3.14,fwidth(tread)));
        c+=fill*(.052+.036*(1.-motion)*cos(tread)+.062*fresnel);
        c+=.21*roadFilm.x*glow*lit*pow(spec,22.);
      }else{
        c=lacquer(c,n,v,facing,lit,haze);
        if(kind==43||kind==44){
          // Integrate the rim decals and direct spoke highlights over a
          // fraction of a revolution to avoid strobing on fast descents.
          float moving=smoothstep(.03,.25,uv.x*flutter.x);
          c=mix(c,fill*(kind==43?.46:.29),moving*(kind==43?.94:.48));
        }
        if((kind==8||kind==44) && tint.r>.96 && tint.g<.04)c+=vec3(.75,.062,.01);
      }
      c*=cavity();
    }else if(kind==64){
      float wisp=(uv.x+.14*uv.y+.003*sin(106.*uv.x+41.*uv.y))*1690.;
      float detail=1.-smoothstep(.57,3.73,fwidth(wisp));
      c*=.88+.19*detail*(sin(wisp)+.52*sin(.617*wisp));
      c+=.037*glow*lit*pow(spec,11.)+.055*fill*fresnel;
      c*=cavity();
    }else if(kind==14 || kind==15 || kind==17 || kind==33){
      float edge=lit*(.42+.76*sun);
      c+=fresnel*(.098*fill+.184*edge*glow);
      if(kind==15){
        // Broad, warm transmission around calves, forearms and ears.
        c+=vec3(.124,.05,.036)*(1.-facing)*sun*lit;
        c+=glow*lit*(.029+.058*weather.x)*pow(spec,17.);
      }else{
        c+=(kind==14?.028:.052)*glow*lit*pow(spec,9.);
        if(kind==17){
          // Knit follows the pattern pieces as the rider moves. Fade
          // yarn, then the larger folds, at their projected pixel sizes.
          float fibre=uv.x*1160.+uv.y*94.;
          float weave=1.-smoothstep(.46,2.73,fwidth(fibre));
          float crease=uv.y-.32*abs(uv.x)+.013*sin(28.*uv.x+13.*uv.y)+.0026*flutter.z;
          float tension=exp(-abs(uv.y-.042)*25.)+.76*exp(-abs(uv.y-.23)*26.);
          tension*=.34+.66*smoothstep(.026,.11,abs(uv.x));
          float fold=sin(crease*183.)+.63*sin(crease*339.+.82);
          float filtered=1.-smoothstep(.003,.011,fwidth(crease));
          c*=.987+.039*weave*cos(fibre)+.094*fold*tension*(1.-.32*flutter.z)*filtered;
          c+=fill*.036*pow(fresnel,.62)*(.68+.32*weave*cos(fibre));
          c*=1.-weather.x*.092;
        }
      }
      c*=cavity();
    }
  }
  // The same eight sinuous channels as the map. Anchor to world metres
  // so a new terrain tile, camera cut or lower detail never moves a flow.
  if((kind==3||kind==4)&&uv.x<0.&&point.y>150.){
    vec2 offset=point.xz-vent.xz;
    float r=length(offset);
    if(r<900.){
      float phase=(r-280.)*.012;
      float bend=.16+.043*sin(phase)+.024*sin(phase*2.7);
      float angle=atan(offset.y,offset.x+.00001)-bend;
      float across=(fract(angle*1.273239545+.5)-.5)*.785398163*r;
      float rock=noise2(.004*offset);
      float channel=abs(across+16.*(rock-.5));
      float width=(9.+17.*rock)*(1.-smoothstep(300.,825.,r));
      float hot=1.-smoothstep(width*.46,width+1.,channel);
      float split=abs(channel-24.-14.*sin(phase*1.73+rock));
      hot=max(hot,(1.-smoothstep(0.,5.,split))*smoothstep(.32,.61,rock));
      float margin=1.-smoothstep(width,width*2.7+12.,channel);
      float rim=1.-smoothstep(257.,368.,r+32.*rock);
      float vein=noise2(vec2(r*.005-time*.014,across*.012+rock*.06));
      float core=smoothstep(.29,.68,vein*.79+rock*.21);
      float heat=max(rim,hot)*(1.-smoothstep(700.,842.,r));
      c*=mix(vec3(1.),vec3(.77,.54,.47),smoothstep(190.,595.,point.y));
      c+=vec3(.45,.076,.009)*(margin+.55*rim)*(1.-smoothstep(480.,864.,r));
      c=mix(c,vec3(1.35,.12,.01)+vec3(.8,.64,.095)*core,heat*(.48+.52*core));
    }
  }
  // Hearth light spills over the road edge, bike and kit. Mist rises on
  // the hot side of the road. Keep headlight and paint contrast intact.
  if(lavaLight.x>0.&&kind!=68&&d<138.){
    float spread=1.-smoothstep(18.,138.,d);
    vec2 delta=point.xz-headlamp.xy;
    float side=dot(delta,vec2(-headlamp.w,headlamp.z))*lavaLight.y;
    float facing=mix(smoothstep(-4.,6.,side),smoothstep(0.,7.,abs(side)),tube);
    float warm=lavaLight.x*spread*(.34+.66*facing);
    c+=vec3(.25,.061,.009)*warm*(.76+.24*sin(.73*time+point.y));
    if(d>5.&&facing>.36){
      float veil=noise2(point.xz*.014+vec2(0.,-.013*time));
      c+=vec3(.183,.1,.053)*warm*smoothstep(.35,.72,veil)*smoothstep(5.,35.,d);
    }
  }
  // The underground air absorbs daylight. Leave the returning light at
  // the exit visible.
  if(tube>0.&&kind!=67&&kind!=68){
    float lit=tube*(1.-smoothstep(54.,225.,d));
    c=mix(c,c*vec3(.93,.72,.68)+vec3(.047,.019,.011),lit);
  }
  // Lower contrast at the valley floor than above the inversion layer.
  float air=.000118+.000226*exp(-max(0.,point.y)/462.)+.000075*twilight+.0026*weather.y;
  float valleyMist=clamp(.65-.0011*(point.y-eye.y),0.,1.);
  float fog=1.-exp(-d*(air+.00023*front*valleyMist));
  if(stormBank.w>.01 && d>180.){
    float into=dot(point.xz-eye.xz,stormBank.xy)-stormBank.z;
    float veil=smoothstep(-170.,720.,into)*stormBank.w;
    fog+=veil*(1.-fog)*.75;
    haze=mix(haze,haze*vec3(.61,.68,.77),veil);
  }
  fog=mix(fog,1.-exp(-.007*d),tube);
  haze=mix(haze,vec3(.094,.057,.062),tube);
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
#ifndef SOFTWARE
  c+=shafts(v,d,sun);
#endif
  if(marine>0.)c=mix(c,skyColour(v,sun,haze),marine);
  pixel=vec4(film(plume(c,v,d)),opacity);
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
        data[0]=t;data[1]=snow;data[2]=wind;data[3]=sheet.height/sheet.width;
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
