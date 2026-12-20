// InFlite's orb wallpaper (Today's bubbles), copied into each standalone app so it sits over the same orbs as it does
// inside InFlite (Fitness first, then Markets, Chat and Account: one Liquid Glass). Run after the wallpaper changes in
// the inflite repo (it also copies them into standalone Mail there, inflite/email/public/wallpaper/, when that's beside it):
//   node .tools/wallpaper.mjs [../inflite/today/public/roof]
import {readFileSync,writeFileSync,mkdirSync,existsSync} from "node:fs";
const root=new URL("../",import.meta.url).pathname;
const from=(process.argv[2]||root+"../inflite/today/public/roof").replace(/\/$/,"")+"/";
export const APPS=["fitness","markets","pigeon","account","status"];
export const FILES=["wallpaper.js","bubbles.js","bubble-motion.js","bubble-surface.js","bubble-colours.js"];
// (a standalone app has no #in workspace: its content is always showing, so the orbs are always dimmed under it)
const patches={"wallpaper.js":[["workspace && !workspace.hidden ? .53 : 0","!workspace || !workspace.hidden ? .53 : 0"]]};
const mail=root+"../inflite/email/public/";
const dirs=[...APPS.map(a=>`${root}${a}/wallpaper/`),...(existsSync(mail)?[mail+"wallpaper/"]:[])];
for(const to of dirs){
  mkdirSync(to,{recursive:true});
  for(const f of FILES){
    let s=readFileSync(from+f,"utf8");
    for(const [a,b] of patches[f]||[]){ if(!s.includes(a)) throw new Error(`${f}: the patch no longer applies: ${a}`); s=s.replace(a,b); }
    writeFileSync(to+f,`// Copied from InFlite (today/public/roof/${f}) by .tools/wallpaper.mjs: change it there, then run that.\n`+s);
  }
}
console.log("wallpaper: copied",FILES.length,"files to",dirs.map(d=>d.slice(root.length)).join(", "));
