// Astra's frame after the scene: the world is drawn once into an offscreen,
// multisampled target, then finished here in a few cheap full-screen passes.
// Ambient occlusion and bloom run at half resolution. Colours stay in the
// display encoding the materials were authored in until the final pass, so
// transparent overlays blend exactly as before; only values above 1 (the sun,
// glints, snow in full light) are new, and they now roll off and glow.
import {makeProgram} from "./alpine-light.js";

const quad=`#version 300 es
out vec2 uv;
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0.,1.);}`;
const head=`#version 300 es
precision highp float;
in vec2 uv;
out vec4 pixel;
`;
// The scene's projection, from the vertex shader: clip z = z*1.000009-.26, w = z.
const depthMaths=`
uniform highp sampler2D depth;
uniform vec2 lens;
float viewZ(vec2 t){float n=texture(depth,t).r*2.-1.;return .26/max(1.000009-n,1e-6);}
vec3 viewPoint(vec2 t){float z=viewZ(t);vec2 n=t*2.-1.;return vec3(n.x/lens.x*z,n.y/lens.y*z,z);}
`;
// Scalable ambient obscurance: twelve taps on a spiral, radius fixed in metres.
const occlusion=head+depthMaths+`
uniform float radius;
void main(){
  float raw=texture(depth,uv).r;
  if(raw>.99999){pixel=vec4(1.);return;}
  vec3 p=viewPoint(uv);
  vec2 texel=1./vec2(textureSize(depth,0));
  vec3 dx=viewPoint(uv+vec2(texel.x,0.))-p,dx2=p-viewPoint(uv-vec2(texel.x,0.));
  vec3 dy=viewPoint(uv+vec2(0.,texel.y))-p,dy2=p-viewPoint(uv-vec2(0.,texel.y));
  vec3 n=normalize(cross(abs(dx.z)<abs(dx2.z)?dx:dx2,abs(dy.z)<abs(dy2.z)?dy:dy2));
  float screen=radius*lens.y*.5/p.z;
  if(screen<1.5*texel.y){pixel=vec4(1.);return;}
  float spin=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831853;
  float sum=0.;
  for(int i=0;i<12;i++){
    float a=(float(i)+.5)/12.;
    float ang=a*6.2831853*3.+spin;
    vec2 t=uv+vec2(cos(ang),sin(ang))*a*screen*vec2(lens.x/lens.y,1.)*vec2(1.,1.);
    vec3 v=viewPoint(t)-p;
    float vv=dot(v,v),vn=dot(v,n);
    sum+=max(0.,vn-.012*p.z)*step(vv,radius*radius*4.)/(vv+.01);
  }
  float ao=max(0.,1.-sum*2.*radius*radius/12.);
  ao=mix(ao,1.,smoothstep(45.,90.,p.z));
  pixel=vec4(ao,0.,0.,1.);
}`;
// Only light brighter than paper white blooms: the sun, glints and lit snow.
const prefilter=head+`
uniform sampler2D colour;
uniform float threshold;
void main(){
  vec2 t=1./vec2(textureSize(colour,0));
  vec3 c=vec3(0.);
  for(int i=0;i<4;i++){vec2 o=vec2(i&1,i>>1)*2.-1.;c+=pow(max(texture(colour,uv+o*t).rgb,0.),vec3(2.2));}
  c*=.25;
  float peak=max(c.r,max(c.g,c.b)),knee=.6;
  float soft=clamp(peak-threshold+knee,0.,2.*knee);soft=soft*soft/(4.*knee+1e-4);
  c*=max(soft,peak-threshold)/max(peak,1e-4);
  pixel=vec4(min(c,vec3(64.)),1.);
}`;
const down=head+`
uniform sampler2D colour;
void main(){
  vec2 t=1./vec2(textureSize(colour,0));
  vec3 c=texture(colour,uv).rgb*.5;
  for(int i=0;i<4;i++){vec2 o=vec2(i&1,i>>1)*2.-1.;c+=texture(colour,uv+o*t).rgb*.125;}
  pixel=vec4(c,1.);
}`;
const up=head+`
uniform sampler2D colour;
void main(){
  vec2 t=1./vec2(textureSize(colour,0));
  vec3 c=texture(colour,uv).rgb*4.;
  c+=2.*(texture(colour,uv+vec2(t.x,0.)).rgb+texture(colour,uv-vec2(t.x,0.)).rgb+texture(colour,uv+vec2(0.,t.y)).rgb+texture(colour,uv-vec2(0.,t.y)).rgb);
  c+=texture(colour,uv+t).rgb+texture(colour,uv-t).rgb+texture(colour,uv+vec2(t.x,-t.y)).rgb+texture(colour,uv+vec2(-t.x,t.y)).rgb;
  pixel=vec4(c/16.,1.);
}`;
const composite=head+depthMaths+`
uniform sampler2D colour,bloom,shade;
uniform vec4 grade; // bloom strength, occlusion strength, sharpening, exposure
uniform vec3 warm;  // highlight tint from the sun's colour
vec3 decode(vec3 c){return pow(max(c,0.),vec3(2.2));}
// Highlight compression that leaves every colour below .76 exactly as authored.
vec3 rolloff(vec3 c){
  float peak=max(c.r,max(c.g,c.b)),start=.76;
  if(peak<start)return c;
  float d=1.-start,top=1.-d*d/(peak+d-start);
  c*=top/peak;
  return mix(c,vec3(top),1.-1./(.15*(peak-top)+1.));
}
void main(){
  vec2 t=1./vec2(textureSize(colour,0));
  vec3 c=texture(colour,uv).rgb;
  // Contrast-adaptive sharpening restores texture lost to dynamic resolution.
  vec3 n=texture(colour,uv+vec2(0.,t.y)).rgb,s=texture(colour,uv-vec2(0.,t.y)).rgb;
  vec3 e=texture(colour,uv+vec2(t.x,0.)).rgb,w=texture(colour,uv-vec2(t.x,0.)).rgb;
  vec3 lo=min(c,min(min(n,s),min(e,w))),hi=max(c,max(max(n,s),max(e,w)));
  vec3 amp=sqrt(clamp(min(lo,2.-hi)/max(hi,1e-4),0.,1.));
  vec3 k=-amp*grade.z*.2;
  c=clamp((c+(n+s+e+w)*k)/(1.+4.*k),0.,64.);
  vec3 lin=decode(c);
  // Depth-aware blur of the half-resolution occlusion.
  float z=viewZ(uv),ao=0.,wsum=0.;
  vec2 h=1./vec2(textureSize(shade,0));
  for(int i=0;i<4;i++){
    vec2 o=(vec2(i&1,i>>1)-.5)*h*1.5;
    float wt=1./(1e-3+abs(viewZ(uv+o)-z)/max(z,.5));
    ao+=texture(shade,uv+o).r*wt;wsum+=wt;
  }
  ao=ao/wsum;
  // Occlusion removes sky and bounce light, not sunlight. Keep it off the
  // brightest, sunlit pixels so midday stays crisp.
  float l=dot(lin,vec3(.2126,.7152,.0722));
  lin*=mix(1.,ao,grade.y*(1.-.55*smoothstep(.25,.8,l)));
  lin+=texture(bloom,uv).rgb*grade.x;
  lin*=grade.w;
  float lum=dot(lin,vec3(.2126,.7152,.0722));
  lin=mix(vec3(lum),lin,1.+.08*(1.-smoothstep(.0,.6,lum)));
  lin=mix(lin,lin*warm,smoothstep(.35,1.2,lum)*.18);
  vec3 o=pow(rolloff(max(lin,0.)),vec3(1./2.2));
  vec2 q=uv-.5;
  o*=mix(.9,1.,smoothstep(.9,.3,length(q*vec2(1.15,1.))));
  o+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;
  pixel=vec4(o,1.);
}`;

export function postProcess(gl,economy){
  const float=!economy&&!!gl.getExtension("EXT_color_buffer_float");
  const hdr=float;
  const colourFormat=hdr?gl.RGBA16F:gl.RGBA8;
  const supported=gl.getInternalformatParameter(gl.RENDERBUFFER,colourFormat,gl.SAMPLES);
  const samples=Math.min(economy?2:4,supported?.[0]??0);
  const programs=hdr?Object.fromEntries(Object.entries({occlusion,prefilter,down,up,composite})
    .map(([k,fs])=>[k,makeProgram(gl,quad,fs)])):{};
  const empty=gl.createVertexArray();
  const loc={};
  const set=(p,name)=>(loc[name+"@"+p.name]??=gl.getUniformLocation(programs[p.name],name));
  for(const name in programs)programs[name].name=name;
  let width=0,height=0,scene,colour,colourTex,depthBuffer,depthTex,resolved,ao,aoFBO,mips=[];
  function texture(w,h,format,type,filter=gl.LINEAR){
    const t=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,t);
    gl.texStorage2D(gl.TEXTURE_2D,1,format,w,h);
    for(const p of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,filter);
    for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE);
    t.w=w;t.h=h;return t;
  }
  function target(...attachments){
    const f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);
    for(const [point,t] of attachments){
      if(t instanceof WebGLRenderbuffer)gl.framebufferRenderbuffer(gl.FRAMEBUFFER,point,gl.RENDERBUFFER,t);
      else gl.framebufferTexture2D(gl.FRAMEBUFFER,point,gl.TEXTURE_2D,t,0);
    }
    return f;
  }
  function release(){
    for(const f of [scene,resolved,aoFBO,...mips.map(m=>m.f)])if(f)gl.deleteFramebuffer(f);
    for(const t of [colourTex,depthTex,ao,...mips.map(m=>m.t)])if(t)gl.deleteTexture(t);
    for(const r of [colour,depthBuffer])if(r)gl.deleteRenderbuffer(r);
    scene=resolved=aoFBO=colourTex=depthTex=ao=colour=depthBuffer=null;mips=[];
  }
  function resize(w,h){
    release();width=w;height=h;
    const storage=(format)=>{const r=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,r);
      if(samples>1)gl.renderbufferStorageMultisample(gl.RENDERBUFFER,samples,format,w,h);
      else gl.renderbufferStorage(gl.RENDERBUFFER,format,w,h);return r;};
    colour=storage(colourFormat);depthBuffer=storage(gl.DEPTH24_STENCIL8);
    scene=target([gl.COLOR_ATTACHMENT0,colour],[gl.DEPTH_STENCIL_ATTACHMENT,depthBuffer]);
    colourTex=texture(w,h,colourFormat);
    if(hdr){
      depthTex=texture(w,h,gl.DEPTH24_STENCIL8,0,gl.NEAREST);
      resolved=target([gl.COLOR_ATTACHMENT0,colourTex],[gl.DEPTH_STENCIL_ATTACHMENT,depthTex]);
      ao=texture(Math.max(1,w>>1),Math.max(1,h>>1),gl.R8);aoFBO=target([gl.COLOR_ATTACHMENT0,ao]);
      for(let i=0,bw=w>>1,bh=h>>1;i<5;i++,bw>>=1,bh>>=1){
        const t=texture(Math.max(1,bw),Math.max(1,bh),gl.RGBA16F);
        mips.push({t,f:target([gl.COLOR_ATTACHMENT0,t])});
      }
    }else resolved=target([gl.COLOR_ATTACHMENT0,colourTex]);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  }
  function pass(name,fbo,w,h,inputs,uniforms){
    gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.viewport(0,0,w,h);
    const p=programs[name];gl.useProgram(p);
    inputs.forEach(([uniform,t],i)=>{
      gl.activeTexture(gl.TEXTURE8+i);gl.bindTexture(gl.TEXTURE_2D,t);
      gl.uniform1i(set(p,uniform),8+i);
    });
    uniforms?.(p);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  return {
    hdr,
    // Start the scene: everything drawn until finish() lands offscreen.
    begin(w,h){
      if(w!==width||h!==height)resize(w,h);
      gl.bindFramebuffer(gl.FRAMEBUFFER,scene);gl.viewport(0,0,w,h);
    },
    finish({lens,program,glow=[1,1,1],exposure=1,bloom=.06,shade=.85,sharpen=.5}){
      const w=width,h=height;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER,scene);
      if(!hdr){
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,null);
        gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.NEAREST);
        gl.bindFramebuffer(gl.FRAMEBUFFER,null);return;
      }
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,resolved);
      gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT,gl.NEAREST);
      const state=[gl.DEPTH_TEST,gl.BLEND,gl.STENCIL_TEST,gl.CULL_FACE].map(c=>[c,gl.isEnabled(c)]);
      for(const [c] of state)gl.disable(c);
      gl.bindVertexArray(empty);
      pass("occlusion",aoFBO,ao.w,ao.h,[["depth",depthTex]],p=>{
        gl.uniform2fv(set(p,"lens"),lens);gl.uniform1f(set(p,"radius"),.55);});
      pass("prefilter",mips[0].f,mips[0].t.w,mips[0].t.h,[["colour",colourTex]],p=>gl.uniform1f(set(p,"threshold"),1.05));
      for(let i=1;i<mips.length;i++)pass("down",mips[i].f,mips[i].t.w,mips[i].t.h,[["colour",mips[i-1].t]]);
      gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
      for(let i=mips.length-2;i>=0;i--)pass("up",mips[i].f,mips[i].t.w,mips[i].t.h,[["colour",mips[i+1].t]]);
      gl.disable(gl.BLEND);
      pass("composite",null,w,h,[["colour",colourTex],["bloom",mips[0].t],["shade",ao],["depth",depthTex]],c=>{
        gl.uniform2fv(set(c,"lens"),lens);
        gl.uniform4f(set(c,"grade"),bloom,shade,sharpen,exposure);
        const m=Math.max(...glow);gl.uniform3f(set(c,"warm"),...glow.map(x=>x/m));});
      for(const [cap,on] of state)if(on)gl.enable(cap);
      gl.bindVertexArray(null);gl.useProgram(program);
    },
    destroy(){release();for(const p of Object.values(programs))gl.deleteProgram(p);gl.deleteVertexArray(empty);}
  };
}
