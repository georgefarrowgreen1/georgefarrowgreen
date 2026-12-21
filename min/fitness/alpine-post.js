import{makeProgram}from"./alpine-light.js";const quad=`#version 300 es
out vec2 uv;
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0.,1.);}`,head=`#version 300 es
precision highp float;
in vec2 uv;
out vec4 pixel;
`,depthMaths=`
uniform highp sampler2D depth;
uniform vec2 lens;
float viewZ(vec2 t){float n=texture(depth,t).r*2.-1.;return .26/max(1.000009-n,1e-6);}
vec3 viewPoint(vec2 t){float z=viewZ(t);vec2 n=t*2.-1.;return vec3(n.x/lens.x*z,n.y/lens.y*z,z);}
`,occlusion=head+depthMaths+`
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
}`,prefilter=head+`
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
}`,down=head+`
uniform sampler2D colour;
void main(){
  vec2 t=1./vec2(textureSize(colour,0));
  vec3 c=texture(colour,uv).rgb*.5;
  for(int i=0;i<4;i++){vec2 o=vec2(i&1,i>>1)*2.-1.;c+=texture(colour,uv+o*t).rgb*.125;}
  pixel=vec4(c,1.);
}`,up=head+`
uniform sampler2D colour;
void main(){
  vec2 t=1./vec2(textureSize(colour,0));
  vec3 c=texture(colour,uv).rgb*4.;
  c+=2.*(texture(colour,uv+vec2(t.x,0.)).rgb+texture(colour,uv-vec2(t.x,0.)).rgb+texture(colour,uv+vec2(0.,t.y)).rgb+texture(colour,uv-vec2(0.,t.y)).rgb);
  c+=texture(colour,uv+t).rgb+texture(colour,uv-t).rgb+texture(colour,uv+vec2(t.x,-t.y)).rgb+texture(colour,uv+vec2(-t.x,t.y)).rgb;
  pixel=vec4(c/16.,1.);
}`,composite=head+depthMaths+`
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
}`;export const postShaders={quad,occlusion,prefilter,down,up,composite};const SCRATCH=8,NEUTRAL=[1,1,1];export function postProcess(gl,economy){const hdr=!economy&&!!gl.getExtension("EXT_color_buffer_float"),colourFormat=hdr?gl.RGBA16F:gl.RGBA8,supported=gl.getInternalformatParameter(gl.RENDERBUFFER,colourFormat,gl.SAMPLES),samples=Math.min(economy?2:4,supported?.[0]??0),inputs={occlusion:["depth"],prefilter:["colour"],down:["colour"],up:["colour"],composite:["colour","bloom","shade","depth"]},values={occlusion:["lens","radius"],prefilter:["threshold"],composite:["lens","grade","warm"]},programs={};if(hdr)for(const[name,fs]of Object.entries({occlusion,prefilter,down,up,composite})){const program=makeProgram(gl,quad,fs),at={};gl.useProgram(program),inputs[name].forEach((uniform,i)=>gl.uniform1i(gl.getUniformLocation(program,uniform),SCRATCH+i));for(const uniform of values[name]||[])at[uniform]=gl.getUniformLocation(program,uniform);programs[name]={program,at,count:inputs[name].length}}hdr&&(gl.useProgram(programs.occlusion.program),gl.uniform1f(programs.occlusion.at.radius,.55),gl.useProgram(programs.prefilter.program),gl.uniform1f(programs.prefilter.at.threshold,1.05));const empty=gl.createVertexArray();let width=0,height=0,scene,colour,colourTex,depthBuffer,depthTex,resolved,ao,aoFBO,mips=[],using=null;function texture(w,h,format,type,filter=gl.LINEAR){const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t),gl.texStorage2D(gl.TEXTURE_2D,1,format,w,h);for(const p of[gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,filter);for(const p of[gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE);return t.w=w,t.h=h,t}function target(...attachments){const f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);for(const[point,t]of attachments)t instanceof WebGLRenderbuffer?gl.framebufferRenderbuffer(gl.FRAMEBUFFER,point,gl.RENDERBUFFER,t):gl.framebufferTexture2D(gl.FRAMEBUFFER,point,gl.TEXTURE_2D,t,0);return f}function release(){for(const f of[scene,resolved,aoFBO,...mips.map(m=>m.f)])f&&gl.deleteFramebuffer(f);for(const t of[colourTex,depthTex,ao,...mips.map(m=>m.t)])t&&gl.deleteTexture(t);for(const r of[colour,depthBuffer])r&&gl.deleteRenderbuffer(r);scene=resolved=aoFBO=colourTex=depthTex=ao=colour=depthBuffer=null,mips=[]}function resize(w,h){release(),width=w,height=h,gl.activeTexture(gl.TEXTURE0+SCRATCH);const storage=format=>{const r=gl.createRenderbuffer();return gl.bindRenderbuffer(gl.RENDERBUFFER,r),samples>1?gl.renderbufferStorageMultisample(gl.RENDERBUFFER,samples,format,w,h):gl.renderbufferStorage(gl.RENDERBUFFER,format,w,h),r};if(colour=storage(colourFormat),depthBuffer=storage(gl.DEPTH24_STENCIL8),scene=target([gl.COLOR_ATTACHMENT0,colour],[gl.DEPTH_STENCIL_ATTACHMENT,depthBuffer]),colourTex=texture(w,h,colourFormat),hdr){depthTex=texture(w,h,gl.DEPTH24_STENCIL8,0,gl.NEAREST),resolved=target([gl.COLOR_ATTACHMENT0,colourTex],[gl.DEPTH_STENCIL_ATTACHMENT,depthTex]),ao=texture(Math.max(1,w>>1),Math.max(1,h>>1),gl.R8),aoFBO=target([gl.COLOR_ATTACHMENT0,ao]);for(let i=0,bw=w>>1,bh=h>>1;i<5;i++,bw>>=1,bh>>=1){const t=texture(Math.max(1,bw),Math.max(1,bh),gl.RGBA16F);mips.push({t,f:target([gl.COLOR_ATTACHMENT0,t])})}}else resolved=target([gl.COLOR_ATTACHMENT0,colourTex]);gl.bindFramebuffer(gl.FRAMEBUFFER,null)}function pass(p,fbo,w,h,a,b,c,d){gl.bindFramebuffer(gl.FRAMEBUFFER,fbo),gl.viewport(0,0,w,h),using!==p&&(gl.useProgram(p.program),using=p),gl.activeTexture(gl.TEXTURE0+SCRATCH),gl.bindTexture(gl.TEXTURE_2D,a),p.count>1&&(gl.activeTexture(gl.TEXTURE1+SCRATCH),gl.bindTexture(gl.TEXTURE_2D,b),gl.activeTexture(gl.TEXTURE2+SCRATCH),gl.bindTexture(gl.TEXTURE_2D,c),gl.activeTexture(gl.TEXTURE3+SCRATCH),gl.bindTexture(gl.TEXTURE_2D,d))}const triangle=()=>gl.drawArrays(gl.TRIANGLES,0,3);return{hdr,begin(w,h){(w!==width||h!==height)&&resize(w,h),gl.bindFramebuffer(gl.FRAMEBUFFER,scene),gl.viewport(0,0,w,h)},finish({lens,glow=NEUTRAL,exposure=1,bloom=.06,shade=.85,sharpen=.5},program){const w=width,h=height;if(gl.bindFramebuffer(gl.READ_FRAMEBUFFER,scene),!hdr){gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,resolved),gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.NEAREST),gl.bindFramebuffer(gl.READ_FRAMEBUFFER,resolved),gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,null),gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.NEAREST),gl.bindFramebuffer(gl.FRAMEBUFFER,null);return}gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,resolved),gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT,gl.NEAREST);const depthTest=gl.isEnabled(gl.DEPTH_TEST),blend=gl.isEnabled(gl.BLEND),stencil=gl.isEnabled(gl.STENCIL_TEST),cull=gl.isEnabled(gl.CULL_FACE);gl.disable(gl.DEPTH_TEST),gl.disable(gl.BLEND),gl.disable(gl.STENCIL_TEST),gl.disable(gl.CULL_FACE),gl.bindVertexArray(empty),using=null;const P=programs;pass(P.occlusion,aoFBO,ao.w,ao.h,depthTex),gl.uniform2f(P.occlusion.at.lens,lens[0],lens[1]),triangle(),pass(P.prefilter,mips[0].f,mips[0].t.w,mips[0].t.h,colourTex),triangle();for(let i=1;i<mips.length;i++)pass(P.down,mips[i].f,mips[i].t.w,mips[i].t.h,mips[i-1].t),triangle();gl.enable(gl.BLEND),gl.blendFunc(gl.ONE,gl.ONE);for(let i=mips.length-2;i>=0;i--)pass(P.up,mips[i].f,mips[i].t.w,mips[i].t.h,mips[i+1].t),triangle();gl.disable(gl.BLEND),pass(P.composite,null,w,h,colourTex,mips[0].t,ao,depthTex),gl.uniform2f(P.composite.at.lens,lens[0],lens[1]),gl.uniform4f(P.composite.at.grade,bloom,shade,sharpen,exposure);const m=Math.max(glow[0],glow[1],glow[2]);gl.uniform3f(P.composite.at.warm,glow[0]/m,glow[1]/m,glow[2]/m),triangle(),depthTest&&gl.enable(gl.DEPTH_TEST),blend&&gl.enable(gl.BLEND),stencil&&gl.enable(gl.STENCIL_TEST),cull&&gl.enable(gl.CULL_FACE),gl.bindVertexArray(null),gl.useProgram(program)},destroy(){release();for(const p of Object.values(programs))gl.deleteProgram(p.program);gl.deleteVertexArray(empty)}}}const quadWGSL=`override flip:f32=1.;
struct Q{@builtin(position)p:vec4f,@location(0)uv:vec2f}
@vertex fn main(@builtin(vertex_index)i:u32)->Q{let p=vec2f(f32((i<<1u)&2u),f32(i&2u));return Q(vec4f((p*2.-1.)*vec2f(1.,flip),0.,1.),p);}`,halveWGSL=`@group(0)@binding(0)var t:texture_2d<f32>;@group(0)@binding(1)var s:sampler;
@fragment fn main(@location(0)uv:vec2f)->@location(0)vec4f{return textureSample(t,s,uv);}`,blitWGSL=`@group(0)@binding(0)var t:texture_2d<f32>;
@fragment fn main(@builtin(position)p:vec4f)->@location(0)vec4f{let s=vec2i(textureDimensions(t));return textureLoad(t,vec2i(i32(p.x),s.y-1-i32(p.y)),0);}`,depthWGSL=`@group(0)@binding(0)var d:texture_depth_multisampled_2d;
@fragment fn main(@builtin(position)p:vec4f)->@location(0)vec4f{return vec4f(textureLoad(d,vec2i(p.xy),0),0.,0.,1.);}`;export async function makeGpuPost(device,{format,sceneFormat,hdr,samples,post,module}){const T=GPUTextureUsage,S=GPUShaderStage.FRAGMENT,quad2=await module(quadWGSL,"quad"),linear=device.createSampler({magFilter:"linear",minFilter:"linear"}),nearest=device.createSampler({magFilter:"nearest",minFilter:"nearest"}),layouts=new Map;function layout(entries){const key=JSON.stringify(entries);return layouts.has(key)||layouts.set(key,device.createBindGroupLayout({entries:entries.map((e,binding)=>({binding,visibility:S,...e}))})),layouts.get(key)}const textureEntry=(sampleType="float",multisampled=!1)=>({texture:{sampleType,multisampled}});async function pipeline(code,label,target,{flip=-1,blend,groups:groups2}){const fs=await module(code,label);return device.createRenderPipelineAsync({label,layout:device.createPipelineLayout({bindGroupLayouts:groups2}),vertex:{module:quad2,entryPoint:"main",constants:{flip}},fragment:{module:fs,entryPoint:"main",targets:[{format:target,...blend&&{blend}}]},primitive:{topology:"triangle-list"}})}const halveLayout=layout([textureEntry(),{sampler:{type:"filtering"}}]),halve=await pipeline(halveWGSL,"mipmap","rgba8unorm",{groups:[halveLayout]}),blitLayout=layout([textureEntry()]),blit=await pipeline(blitWGSL,"blit",format,{flip:1,groups:[blitLayout]}),passes={};let depthCopy;if(hdr){depthCopy=await pipeline(depthWGSL,"depth copy","r32float",{groups:[layout([textureEntry("depth",!0)])]});const targets2={occlusion:"r8unorm",prefilter:"rgba16float",down:"rgba16float",up:"rgba16float",composite:format},add={color:{srcFactor:"one",dstFactor:"one"},alpha:{srcFactor:"one",dstFactor:"one"}};await Promise.all(Object.entries(targets2).map(async([name,target])=>{const{code,textures,uniforms}=post[name],inputs=layout(textures.flatMap(t=>t==="depth"?[textureEntry("unfilterable-float"),{sampler:{type:"non-filtering"}}]:[textureEntry(),{sampler:{type:"filtering"}}])),values=uniforms.fields.length?layout([{buffer:{type:"uniform"}}]):null,buffer=values&&device.createBuffer({size:uniforms.size,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});passes[name]={textures,uniforms,inputs,buffer,data:buffer&&new Float32Array(uniforms.size/4),group:values&&device.createBindGroup({layout:values,entries:[{binding:0,resource:{buffer}}]}),pipeline:await pipeline(code,name,target,{flip:name==="composite"?1:-1,blend:name==="up"?add:null,groups:values?[inputs,values]:[inputs]})}}))}let width=0,height=0,owned=[],views={},groups={},targets={};const make=(w,h,format2,usage,sampleCount=1)=>{const t=device.createTexture({size:[w,h],format:format2,usage,sampleCount});return owned.push(t),t},onto=(view,loadOp="clear")=>({colorAttachments:[{view,loadOp,clearValue:[0,0,0,1],storeOp:"store"}]}),screen=onto(null);function bind(name,inputs){const p=passes[name];return device.createBindGroup({layout:p.inputs,entries:p.textures.flatMap((t,i)=>[{binding:2*i,resource:inputs[t]},{binding:2*i+1,resource:t==="depth"?nearest:linear}])})}function resize(w,h){for(const t of owned)t.destroy();owned=[],width=w,height=h;const target=T.RENDER_ATTACHMENT,sampled=T.RENDER_ATTACHMENT|T.TEXTURE_BINDING;views.ms=make(w,h,sceneFormat,target,samples).createView(),views.colour=make(w,h,sceneFormat,sampled).createView();const depth=make(w,h,"depth24plus-stencil8",hdr?sampled:target,samples);if(views.msDepth=depth.createView(),groups.blit=device.createBindGroup({layout:blitLayout,entries:[{binding:0,resource:views.colour}]}),targets={scene:{colorAttachments:[{view:views.ms,resolveTarget:views.colour,loadOp:"clear",clearValue:[0,0,0,0],storeOp:"discard"}],depthStencilAttachment:{view:views.msDepth,depthClearValue:1,depthLoadOp:"clear",depthStoreOp:hdr?"store":"discard",stencilClearValue:0,stencilLoadOp:"clear",stencilStoreOp:"discard"}}},!!hdr){groups.depthCopy=device.createBindGroup({layout:depthCopy.getBindGroupLayout(0),entries:[{binding:0,resource:depth.createView({aspect:"depth-only"})}]}),views.depth=make(w,h,"r32float",sampled).createView(),views.ao=make(Math.max(1,w>>1),Math.max(1,h>>1),"r8unorm",sampled).createView(),views.mips=[];for(let i=0,bw=w>>1,bh=h>>1;i<5;i++,bw>>=1,bh>>=1)views.mips.push(make(Math.max(1,bw),Math.max(1,bh),"rgba16float",sampled).createView());groups.occlusion=bind("occlusion",{depth:views.depth}),groups.prefilter=bind("prefilter",{colour:views.colour}),groups.down=views.mips.map((m,i)=>i&&bind("down",{colour:views.mips[i-1]})),groups.up=views.mips.map((m,i)=>i<4&&bind("up",{colour:views.mips[i+1]})),groups.composite=bind("composite",{colour:views.colour,bloom:views.mips[0],shade:views.ao,depth:views.depth}),Object.assign(targets,{depth:onto(views.depth),ao:onto(views.ao),prefilter:onto(views.mips[0]),down:views.mips.map(m=>onto(m)),up:views.mips.map(m=>onto(m,"load"))})}}const offsets={};for(const name in passes){offsets[name]={};for(const f of passes[name].uniforms.fields)offsets[name][f.name]=f.offset>>2;passes[name].stale=!0}function value(name,field,a,b=0,c=0,d=0){const p=passes[name],o=offsets[name][field],data=p.data;data[o]!==Math.fround(a)&&(data[o]=a,p.stale=!0),!(arguments.length<4)&&(data[o+1]!==Math.fround(b)&&(data[o+1]=b,p.stale=!0),!(arguments.length<5)&&(data[o+2]!==Math.fround(c)&&(data[o+2]=c,p.stale=!0),!(arguments.length<6)&&data[o+3]!==Math.fround(d)&&(data[o+3]=d,p.stale=!0)))}function upload(name){const p=passes[name];p.stale&&(p.stale=!1,device.queue.writeBuffer(p.buffer,0,p.data))}function run(encoder,target,pipeline2,inputs,uniforms){const pass=encoder.beginRenderPass(target);pass.setPipeline(pipeline2),pass.setBindGroup(0,inputs),uniforms&&pass.setBindGroup(1,uniforms),pass.draw(3),pass.end()}return{begin(w,h){return(w!==width||h!==height)&&resize(w,h),targets.scene},finish(encoder,canvas,{lens,glow=NEUTRAL,exposure=1,bloom=.06,shade=.85,sharpen=.5}){if(screen.colorAttachments[0].view=canvas.createView(),!hdr){run(encoder,screen,blit,groups.blit);return}run(encoder,targets.depth,depthCopy,groups.depthCopy),value("occlusion","lens",lens[0],lens[1]),value("occlusion","radius",.55),upload("occlusion"),run(encoder,targets.ao,passes.occlusion.pipeline,groups.occlusion,passes.occlusion.group),value("prefilter","threshold",1.05),upload("prefilter"),run(encoder,targets.prefilter,passes.prefilter.pipeline,groups.prefilter,passes.prefilter.group);for(let i=1;i<views.mips.length;i++)run(encoder,targets.down[i],passes.down.pipeline,groups.down[i]);for(let i=views.mips.length-2;i>=0;i--)run(encoder,targets.up[i],passes.up.pipeline,groups.up[i]);const m=Math.max(glow[0],glow[1],glow[2]);value("composite","lens",lens[0],lens[1]),value("composite","grade",bloom,shade,sharpen,exposure),value("composite","warm",glow[0]/m,glow[1]/m,glow[2]/m),upload("composite"),run(encoder,screen,passes.composite.pipeline,groups.composite,passes.composite.group)},mipmaps(texture){const encoder=device.createCommandEncoder();for(let level=1;level<texture.mipLevelCount;level++){const group=device.createBindGroup({layout:halveLayout,entries:[{binding:0,resource:texture.createView({baseMipLevel:level-1,mipLevelCount:1})},{binding:1,resource:linear}]});run(encoder,onto(texture.createView({baseMipLevel:level,mipLevelCount:1})),halve,group)}device.queue.submit([encoder.finish()])},destroy(){for(const t of owned)t.destroy();for(const p of Object.values(passes))p.buffer?.destroy()}}}
