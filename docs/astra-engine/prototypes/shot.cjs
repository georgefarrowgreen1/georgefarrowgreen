const {chromium}=require("playwright");(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1400,height:900},deviceScaleFactor:1.5});
p.on("pageerror",e=>console.log("ERR",e.message));await p.goto("file://"+__dirname+"/charts.html");await p.waitForFunction(()=>document.title==="done");
for(const id of ["f1","f3","f4"])await p.locator("#"+id).screenshot({path:__dirname+"/"+id+".png"});await b.close();})();
