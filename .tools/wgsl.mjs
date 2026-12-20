// Astra's WebGPU shaders, made from the WebGL 2 ones: the GLSL in fitness/alpine-light.js and fitness/alpine-post.js
// stays the only source. Each program is rewritten as Vulkan GLSL (uniform blocks with the layout uniformBlocks gives,
// separate textures and samplers, clip depth 0..1, offscreen y flipped so render targets keep WebGL's orientation),
// translated by naga (cargo install naga-cli; or NAGA=/path/to/naga), compacted, and written to fitness/alpine-wgsl.js
// with a fingerprint of its sources. Run after changing any of those shaders, then node .tools/minify.mjs:
//   node .tools/wgsl.mjs           (.tools/tests/unit/astra-wgsl.test.mjs says when it is out of date)
import {writeFileSync,mkdtempSync,readFileSync,rmSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {tmpdir} from "node:os";
import {join} from "node:path";

const ROOT=new URL("../",import.meta.url).pathname;
const light=await import(ROOT+"fitness/alpine-light.js");
const {postShaders}=await import(ROOT+"fitness/alpine-post.js");
const {vertex,fragment,depthVertex,depthFragment,uniformList,uniformBlocks}=light;
const {actorWGSL,actorStorageWGSL}=await import(ROOT+"fitness/alpine-rider.js");

// The fingerprint covers every input, and this file's own rules.
export function fingerprint(){
  const self=readFileSync(new URL(import.meta.url).pathname,"utf8");
  return createHash("sha256").update([vertex,fragment,depthVertex,depthFragment,...Object.values(postShaders),actorWGSL(),self].join("\0")).digest("hex").slice(0,16);
}
const glslType={float:"float",int:"int",bool:"int",vec2:"vec2",vec3:"vec3",vec4:"vec4",mat3:"mat3",mat4:"mat4"};
function blockText(block,set){
  let t=`layout(std140,set=${set},binding=0) uniform ${block.name}{\n`;
  for(const f of block.fields){
    if(f.type==="float"&&f.len)t+=`  vec4 ${f.name}[${Math.ceil(f.len/4)}];\n`;
    else t+=`  ${glslType[f.type]} ${f.name}${f.len?`[${f.len}]`:""};\n`;
  }
  return t+"};\n";
}
// Rewrite one GLSL ES 3.00 stage as Vulkan GLSL 4.50 for naga.
function vulkan(src,stage,{blocks,textures,defines=[],flip=true,instance=false}){
  src=src.replace("#version 300 es","");
  src=src.replace(/^precision .*;$/gm,"").replace(/\b(highp|mediump|lowp) /g,"");
  src=src.replace(/^\s*uniform\s+(\w+)\s+([^;]+);.*$/gm,"");
  // HDR only changes the film curve: a Scene value rather than another program.
  src=src.replace(/#ifdef HDR\n([^#]*)#endif\n/g,"if(hdr!=0){\n$1}\n");
  let head="#version 450\n"+defines.map(d=>`#define ${d}\n`).join("");
  blocks.forEach(([block,set])=>head+=blockText(block,set));
  textures.forEach((u,i)=>{
    head+=`layout(set=0,binding=${2*i}) uniform texture2D ${u.name}_t;\n`;
    head+=`layout(set=0,binding=${2*i+1}) uniform ${u.type==="sampler2DShadow"?"samplerShadow":"sampler"} ${u.name}_s;\n`;
    src=src.replace(new RegExp(`\\(${u.name}\\s*,`,"g"),`(${u.type}(${u.name}_t,${u.name}_s),`);
  });
  for(const [block] of blocks)for(const f of block.fields){
    if(f.type==="float"&&f.len)src=src.replace(new RegExp(`\\b${f.name}\\[([^\\]]+)\\]`,"g"),`${f.name}[($1)/4][($1)%4]`);
    if(f.type==="bool")src=src.replace(new RegExp(`!${f.name}\\b`,"g"),`(${f.name}==0)`);
  }
  // Varyings in declaration order, one location each.
  let location=0;
  src=src.replace(/^(flat )?(in|out) (\w+) ([\w,]+);$/gm,(m,flat,dir,type,names)=>{
    if(stage==="vertex"&&dir==="in")return m;
    if(stage==="fragment"&&dir==="out")return `layout(location=0) out ${type} ${names};`;
    return names.split(",").map(n=>`layout(location=${location++}) ${flat||""}${dir} ${type} ${n};`).join("\n");
  });
  // Which rider record a draw reads: the instance, carried flat to the fragment.
  if(instance){
    src+=`\nlayout(location=${location}) flat ${stage==="vertex"?"out":"in"} uint actorVarying;\n`;
  }
  if(stage==="vertex"){
    src=src.replace(/gl_VertexID/g,"int(gl_VertexIndex)").replace(/gl_InstanceID/g,"int(gl_InstanceIndex)");
    src=src.replace(/void main\(\)\s*\{/,"void body(){");
    src+=`\nvoid main(){${instance?"actorVarying=uint(gl_InstanceIndex);":""}body();gl_Position.z=(gl_Position.z+gl_Position.w)*.5;${flip?"gl_Position.y=-gl_Position.y;":""}}\n`;
  }
  return head+src;
}
const naga=process.env.NAGA||"naga";
function translate(code,stage){
  const dir=mkdtempSync(join(tmpdir(),"wgsl-")),input=join(dir,"in.glsl"),output=join(dir,"out.wgsl");
  try{
    writeFileSync(input,code);
    execFileSync(naga,["--input-kind","glsl","--shader-stage",stage==="vertex"?"vert":"frag",input,output],{stdio:["ignore","pipe","pipe"]});
    return readFileSync(output,"utf8");
  }catch(e){throw Error(`naga (${stage}): ${e.stderr||e.message}\n`);}
  finally{rmSync(dir,{recursive:true,force:true});}
}
// Per-rider values come from one storage buffer of Actor records (alpine-rider.js owns the layout). Members
// are read as actors[slot].name, which loads only that member; actorData(i) gives a whole record. Instanced
// rider draws read the record of their instance; any other draw that sets actor values gets a record of its
// own (draw.record). The rider kind and the scenery's opacity are per draw.
const drawWGSL="struct Draw{actor:i32,opacity:f32,record:u32,instanced:u32,}\n@group(2) @binding(0) var<uniform> draw: Draw;\n";
function actorAccess(wgsl,stage){
  const m=wgsl.match(/@group\(2\) @binding\(0\)\s*var<uniform> (\w+): Actor;\n/);
  if(!m)return wgsl;
  const name=m[1];
  const slot=wgsl.match(/var<private> (actorVarying\w*): u32;/)?.[1];
  if(!slot)throw Error("no actorVarying in "+stage);
  wgsl=wgsl.replace(/struct Actor \{[^}]*\}\n/,"").replace(m[0],"");
  wgsl=wgsl.replace(new RegExp(`\\b${name}\\.actor\\b`,"g"),"draw.actor")
    .replace(new RegExp(`\\b${name}\\.opacity\\b`,"g"),"actorFade()")
    .replace(new RegExp(`\\b${name}\\.`,"g"),"actors[actorSlot()].");
  const head=actorWGSL()+drawWGSL+actorStorageWGSL(3,0)+
    `fn actorSlot() -> u32 { return select(draw.record, ${slot}, draw.instanced != 0u); }\n`+
    "fn actorFade() -> f32 {\n  if (draw.instanced == 1u) { return actors[actorSlot()].opacity; }\n"+
    "  if (draw.instanced == 2u) { return actors[actorSlot()].shade; }\n  return draw.opacity;\n}\n";
  wgsl=wgsl.replace(/\nstruct /,"\n"+head+"struct ");
  // The projected-shadow pass draws every record: a rider too faint to shade is clipped away.
  if(stage==="vertex")wgsl=wgsl.replace(/(@vertex\s*\nfn main\([^{]*\{[^]*?\n\s*main_1\(\);)/,
    "$1\n    if (draw.instanced == 2u && actors[actorSlot()].shade < 0.01f) { gl_Position = vec4<f32>(0f, 0f, 2f, 1f); }");
  return wgsl;
}
// Spacing, comments and long type names out; nothing renamed.
function compact(wgsl){
  wgsl=wgsl.replace(/\/\/.*$/gm,"");
  for(const n of [2,3,4]){
    wgsl=wgsl.replace(new RegExp(`vec${n}<f32>`,"g"),`vec${n}f`).replace(new RegExp(`vec${n}<i32>`,"g"),`vec${n}i`).replace(new RegExp(`vec${n}<u32>`,"g"),`vec${n}u`);
    for(const k of [2,3,4])wgsl=wgsl.replace(new RegExp(`mat${n}x${k}<f32>`,"g"),`mat${n}x${k}f`);
  }
  const tokens=wgsl.match(/[A-Za-z_]\w*|\d[\w.]*(?:[eE][+-]?\d+)?\w*|\.\d\w*|->|<<=|>>=|<<|>>|[-+*/%<>=!&|^]=|&&|\|\||\+\+|--|\S/g)||[];
  let out="",prev="";
  const word=c=>/\w/.test(c),op=c=>/[-+*/%<>=!&|^]/.test(c);
  for(const t of tokens){
    if(prev&&((word(prev.at(-1))&&word(t[0]))||(op(prev.at(-1))&&op(t[0]))))out+=" ";
    out+=t;prev=t;
    if(t===";"||t==="{"||t==="}")out+="\n",prev="";
  }
  return out.replace(/\n+/g,"\n");
}
function program(src,stage,options){
  let wgsl=translate(vulkan(src,stage,options),stage);
  if(/@size|@align/.test(wgsl))throw Error("naga changed a uniform block's layout");
  wgsl=actorAccess(wgsl,stage);
  return compact("diagnostic(off,derivative_uniformity);\n"+wgsl);
}

export function build(){
  const list=uniformList(vertex,fragment,depthVertex,depthFragment);
  const blocks=uniformBlocks(list,[{name:"hdr",type:"int",len:0}]);
  const both=[[blocks.scene,1],[blocks.actor,2]];
  const textures=list.filter(u=>u.sampler);
  const forest=textures.filter(u=>u.name==="forest");
  const scene={
    vertex:program(vertex,"vertex",{blocks:both,textures:[],instance:true}),
    fragment:program(fragment,"fragment",{blocks:both,textures,instance:true}),
    software:program(fragment,"fragment",{blocks:both,textures,defines:["SOFTWARE"],instance:true}),
    depthVertex:program(depthVertex,"vertex",{blocks:[[blocks.scene,1]],textures:[]}),
    depthFragment:program(depthFragment,"fragment",{blocks:[[blocks.scene,1]],textures:forest}),
  };
  const post={};
  for(const [name,src] of Object.entries(postShaders)){
    if(name==="quad")continue;
    const own=uniformList(src),block=uniformBlocks(own).scene;block.name="Post";
    post[name]={code:program(src,"fragment",{blocks:block.fields.length?[[block,1]]:[],textures:own.filter(u=>u.sampler)}),
      textures:own.filter(u=>u.sampler).map(u=>u.name),uniforms:block};
  }
  return {scene,textures:textures.map(u=>u.name),post};
}

if(process.argv[1]&&import.meta.url.endsWith(process.argv[1].split("/").pop())){
  const {scene,textures,post}=build();
  const text=`// Generated by .tools/wgsl.mjs from the GLSL in alpine-light.js and alpine-post.js. Do not edit: run node .tools/wgsl.mjs.
// WGSL for the WebGPU renderer. Loaded only when WebGPU draws the ride.
export const source=${JSON.stringify(fingerprint())};
export const textures=${JSON.stringify(textures)};
export const scene=${JSON.stringify(scene,null,1)};
export const post=${JSON.stringify(post)};
`;
  writeFileSync(ROOT+"fitness/alpine-wgsl.js",text);
  console.log(`fitness/alpine-wgsl.js: ${Math.round(text.length/1024)} KB`);
}
