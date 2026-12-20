// InFlite's orb wallpaper (Today's bubbles), copied into standalone Fitness so it sits over the same orbs
// as it does inside InFlite. Run after the wallpaper changes in the inflite repo:
//   node .tools/wallpaper.mjs [../inflite/today/public/roof]
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
const root=new URL("../",import.meta.url).pathname;
const from=(process.argv[2]||root+"../inflite/today/public/roof").replace(/\/$/,"")+"/";
const to=root+"fitness/wallpaper/";
export const FILES=["wallpaper.js","bubbles.js","bubble-motion.js","bubble-surface.js","bubble-colours.js"];
// (standalone Fitness has no #in workspace: its content is always showing, so the orbs are always dimmed under it)
const patches={"wallpaper.js":[["workspace && !workspace.hidden ? .53 : 0","!workspace || !workspace.hidden ? .53 : 0"]]};
mkdirSync(to,{recursive:true});
for(const f of FILES){
  let s=readFileSync(from+f,"utf8");
  for(const [a,b] of patches[f]||[]){ if(!s.includes(a)) throw new Error(`${f}: the patch no longer applies: ${a}`); s=s.replace(a,b); }
  writeFileSync(to+f,`// Copied from InFlite (today/public/roof/${f}) by .tools/wallpaper.mjs: change it there, then run that.\n`+s);
}
console.log("wallpaper: copied",FILES.length,"files to fitness/wallpaper/");
