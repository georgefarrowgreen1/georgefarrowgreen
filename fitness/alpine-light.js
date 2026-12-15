// All colours and directions used by the sky, materials and cast shadows
// come from one sun. The preset belongs to the local ride, never to presence.
export const lighting={
  day:{name:"Alpine day",sun:[.48,.84,-.91],sky:[.105,.427,.789],horizon:[.724,.848,.949],
    fill:[.496,.595,.748],beam:[.855,.756,.57],glow:[1,.915,.781],twilight:0},
  gold:{name:"Golden hour",sun:[1,.297,-.233],sky:[.166,.419,.676],horizon:[.956,.673,.485],
    fill:[.492,.489,.614],beam:[1.19,.79,.393],glow:[1,.727,.338],twilight:.34},
  dusk:{name:"Blue hour",sun:[.96,.182,-.47],sky:[.087,.137,.366],horizon:[.669,.508,.679],
    fill:[.339,.412,.626],beam:[.74,.387,.291],glow:[1,.536,.401],twilight:1}
};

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
  if(kind==5 || kind==9 || kind==13 || kind==16)q.z=2.;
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
  let previous,center,matrix;
  function update(p,mode,visible,draw){
    const set=Object.hasOwn(lighting,mode)?lighting[mode]:lighting.day;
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
    // The clear-coated frame, technical fabric and exposed skin scatter light differently.
    kind=actor==1 || rgb.b>0. && rgb.r<0. ? 8 : rgb.r<0. && rgb.g>0. ? 15 : 14;
    if(actor==2 && rgb.r<0. && rgb.g==0. && rgb.b==0.){
      kind=17;uv=pos.xz;
    }
    if(rgb.r<0.) tint=-rgb.r*(rgb.g>0.?complexion:rgb.b>0.?helmet:jersey);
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
    point+=normalize(vec3(right.x,0.,right.z))*(n.x+.13*gust*n.y);
  }
  if(kind==9)point.x+=uv.y*.12*sin(3.*time+.7*p.x+.33*p.z);
  if(kind==13){
    // A small flock glides in a slow circle above the valley.
    float a=time*.086+uv.y;
    point.xz+=vec2(sin(a)*78.,cos(a)*67.);
    point.y+=3.*sin(a*2.)+uv.x*(.18+.38*sin(time*4.+uv.y)*smoothstep(.3,.9,sin(a*5.)));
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
uniform float time,twilight,kitIndex;
out vec4 pixel;

float noise2(vec2 p){return texture(grain,p).r;}
float sq(float x){return x*x;}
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
  return mix(lit,1.,smoothstep(29.,43.,d));
}
vec3 skyColour(vec3 v,float sun,vec3 haze){
  float h=max(0.,v.y);
  vec3 c=mix(haze,sky,1.-exp(-4.6*h));
  c*=1.-.43*smoothstep(.32,1.,h);
  // Sunlit cloud tops and a lower, soft layer moving at a separate speed.
  vec2 k=v.xz/(h+.081)*vec2(.128,.194)+vec2(time*.00034,0.);
  float broad=noise2(k);
  float clouds=broad*.65+.24*noise2(k*2.97)+.11*noise2(k*7.7+time*.00041);
  float mask=smoothstep(.501,.63,clouds)*smoothstep(.0,.16,h);
  float rim=smoothstep(.028,.137,clouds-noise2(k+light.xz*.011));
  vec3 low=mix(vec3(.69,.77,.865),sky*.86+.077,twilight);
  vec3 high=mix(vec3(1.04,1.025,1.01),glow*.98,twilight);
  c=mix(c,mix(low,high,clamp(.46+(clouds-.6)*2.4+rim,0.,1.)),mask*.96);
  c+=glow*(.24*pow(sun,16.)+.56*pow(sun,240.)+2.4*smoothstep(.99965,.99992,sun))*(1.-.77*mask);
  return c;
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
  c=mix(c,vec3(.939,.965,.99),smoothstep(920.,1270.,point.y+615.*(n-.5)-610.*(1.-normal.y)));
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
  float line=y-1090.+(broad.r-.5)*740.+(fracture-.5)*520.-755.*steep;
  c=mix(c,vec3(.943,.965,1.),smoothstep(-68.,68.,line));
  return c*uv.y*(.81+.36*mid.r);
#endif
}

vec3 asphalt(vec3 v,vec3 normal){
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
  float stripe=1.-smoothstep(.062-w,.079+w,abs(x-3.54));
  float center=1.-smoothstep(.047-w,.054+w,abs(x-.105));
  float paint=clamp(.59+.4*stone.g+.22*aggregate.g-.46*smoothstep(.72,.92,aggregate.r),0.,1.);
  c=mix(c,vec3(.925,.926,.87),stripe*paint);
  c=mix(c,vec3(1.,.739,.139),center*paint);
  float gravel=smoothstep(3.91,4.04,x+.23*(aggregate.r-.5));
  c=mix(c,vec3(.553,.509,.437)*(.64+.71*stone.g),gravel);
  return c*tint;
}

void main(){
  vec3 v=point-eye;
  float d=length(v);
  v/=max(.0001,d);
  float sun=max(0.,dot(v,light));
  vec3 haze=mix(horizon,glow,pow(sun,5.)*.64);
  if(kind==1){
    pixel=vec4(film(skyColour(v,sun,haze)),1.);return;
  }
  if(kind==7){
    float alpha=1.-smoothstep(.04,1.,dot(uv,uv));
    // The gallery roof and tree canopies already block direct sunlight.
    // Preserve the soft contact shadow there without doubling the darkness.
    if(tint.g>.5)alpha*=.23+.77*visibility(d,.5);
    pixel=vec4(.026,.043,.082,alpha*tint.r*(1.-.32*twilight));return;
  }
  vec3 c=tint;
  if(kind==2){
    c=lake(v,d,haze);
  }else if(kind==6){
    vec4 leaf=texture(forest,uv,-.53);
    if(leaf.a<.44)discard;
    float scatter=.74+.33*sun+.12*N.y;
    c=leaf.rgb*tint*(fill*.82+beam*scatter)/max(.51,leaf.a);
  }else{
    vec3 n=normalize(N);
    float dotL=dot(n,light);
    float facing=max(0.,dotL);
    float lit=visibility(d,kind==0 || kind==11?.16:facing);
    float fresnel=pow(1.-min(1.,abs(dot(v,n))),3.);
    float spec=max(dot(reflect(v,n),light),0.);
    if(kind==3 || kind==4){
      if(kind==4 && d<299.)discard;
      c=land(n,d);
#ifndef SOFTWARE
      // Broken cloud shadows on the slopes and soft haze in distant valleys.
      float shade=noise2(point.xz*.00037+time*.00021);
      lit*=mix(1.,.61,smoothstep(.46,.736,shade)*smoothstep(45.,295.,d));
#endif
    }else if(kind==5){
      c=asphalt(v,n);
    }else if(kind==16){
      float y=uv.y*4.4;
      vec2 wood=vec2(uv.x*.022,y*.18);
      float grainWidth=max(.01,.5*fwidth(y));
      float joint=mix(smoothstep(.039-grainWidth,.056+grainWidth,abs(fract(y)-.5)),.92,smoothstep(.08,.42,grainWidth));
      c=mix(vec3(.349,.273,.231),vec3(.71,.59,.436),noise2(wood));
      c*=.58+.36*joint+.16*texture(grain,wood).g;
      c*=1.-.35*smoothstep(3.45,4.48,abs(uv.x));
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
    }else if(kind==17){
      // Team panels follow the jersey in local coordinates, including out
      // of the saddle. Keep the wearer's orange and white chevrons distinct.
      float style=mod(kitIndex,4.);
      float diagonal=uv.y+.55*uv.x;
      float chevron=uv.y+.68*abs(uv.x);
      vec3 ink=vec3(.049,.068,.133);
      if(style==1.)c=mix(c,ink,smoothstep(.032,.038,abs(diagonal+.04))*.83);
      if(style==2.)c=mix(c,vec3(.92,.91,.868),1.-smoothstep(.024,.029,abs(chevron-.093)));
      if(style==3.)c=mix(c,ink,.76*smoothstep(.01,.02,sin(diagonal*51.)));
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
    c*=indirect+lit*diffuse*beam;
    if(kind==12){
      vec3 r=reflect(v,n);
      vec3 glass=mix(vec3(.047,.098,.152),sky,.21+.5*smoothstep(.0,.49,r.y));
      c=mix(glass,vec3(1.16,.726,.281),twilight*.96);
    }
    if(kind==8 || kind==14 || kind==15 || kind==17){
      float edge=lit*(.42+.76*sun);
      c+=fresnel*(.098*fill+.184*edge*glow);
      if(kind==8){
        c+=.42*glow*lit*pow(spec,49.)+.048*fill*fresnel;
        if(tint.r>.96 && tint.g<.04)c+=vec3(.75,.062,.01);
      }else{
        c+=.082*glow*lit*pow(spec,11.);
        if(kind==15)c+=vec3(.137,.043,.022)*(1.-facing)*sun;
      }
    }
  }
  // Lower contrast at the valley floor than above the inversion layer.
  float air=.000118+.000226*exp(-max(0.,point.y)/462.)+.000075*twilight;
  float fog=1.-exp(-d*air);
  c=mix(c,haze,clamp(fog,0.,.946));
  c+=glow*(.093*pow(sun,15.)+.308*pow(sun,180.))*smoothstep(2.,140.,d);
  pixel=vec4(film(c),1.);
}`;
