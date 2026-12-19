const {chromium}=require("playwright");(async()=>{
const b=await chromium.launch({args:["--enable-unsafe-swiftshader","--use-angle=swiftshader","--enable-webgl"]});
const p=await b.newPage({viewport:{width:1600,height:760}});p.on("console",m=>console.log(m.text()));p.on("pageerror",e=>console.log("ERR",e.message));
await p.goto("file://"+__dirname+"/"+process.argv[2]+".html");await p.waitForFunction(()=>document.title==="done",null,{timeout:240000});
await p.screenshot({path:__dirname+"/"+process.argv[2]+".png"});await b.close();})();
