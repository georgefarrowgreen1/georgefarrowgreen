// node astra-shot.cjs "<query>" out.png [w h] [--full]
const {chromium}=require("playwright");
(async()=>{const [query,out,w=1600,h=900]=process.argv.slice(2);const full=process.argv.includes("--full");
const b=await chromium.launch({args:["--enable-unsafe-swiftshader","--use-angle=swiftshader","--ignore-gpu-blocklist"]});
const p=await b.newPage({viewport:{width:+w,height:+h}});
p.on("console",m=>{if(m.type()==="error")console.log("console:",m.text().slice(0,600))});p.on("pageerror",e=>console.log("ERR",e.message.slice(0,2000)));
// SwiftShader makes Astra drop to its software tier; --full hides that so the shots show what a real GPU draws.
if(full)await p.addInitScript(()=>{const g=WebGL2RenderingContext.prototype.getParameter;WebGL2RenderingContext.prototype.getParameter=function(k){const v=g.call(this,k);return typeof v==="string"&&/swiftshader/i.test(v)?"Apple M2":v;};});
await p.goto("http://127.0.0.1:8766/docs/astra-engine-next/harness/index.html?"+query);
try{await p.waitForFunction(()=>document.title==="done",null,{timeout:150000});}catch(e){console.log("timeout")}
console.log(JSON.stringify(await p.evaluate(()=>window.__stats)));
await p.screenshot({path:out});await b.close();})();
