const {chromium}=require("playwright");(async()=>{
const [dir,...jobs]=process.argv.slice(2); // name:w:h:scale
const b=await chromium.launch();
for(const j of jobs){const [n,w,h,s]=j.split(":");
  const p=await b.newPage({viewport:{width:+w,height:+h},deviceScaleFactor:+(s||1)});
  const errs=[];p.on("pageerror",e=>errs.push(e.message));
  await p.goto(`file://${dir}/${n}.html`);await p.waitForTimeout(300);
  await p.screenshot({path:`${dir}/out/${n}.png`});if(errs.length)console.log(n,errs);await p.close();}
await b.close();})();
