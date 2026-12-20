// InFlite's orb wallpaper (Today's bubbles), copied for the standalone apps so each sits over the same orbs as it does
// inside InFlite (Fitness first, then Markets, Chat, Account and Status: one Liquid Glass). This site's apps share one
// copy, shared/wallpaper/, which each asks for at its own address (/fitness/wallpaper/bubbles.js and so on:
// functions/_min.js); standalone Mail, at another site, has its own (inflite/email/public/wallpaper/), written when that
// repo is beside this one. A copy changed by hand is never written over (.tools/copies.mjs); unit/wallpaper.test.mjs
// checks them. Run after the wallpaper changes in the inflite repo:
//   node .tools/wallpaper.mjs [../inflite/today/public/roof]
import {readFileSync,existsSync} from "node:fs";
import {writeCopy} from "./copies.mjs";
const root=new URL("../",import.meta.url).pathname;
// (the apps whose pages ask for wallpaper/: each is given the one copy)
export const APPS=["fitness","markets","pigeon","account","status"];
export const FILES=["wallpaper.js","bubbles.js","bubble-motion.js","bubble-surface.js","bubble-colours.js"];
export const SHARED="shared/wallpaper/";
// (a standalone app has no #in workspace: its content is always showing, so the orbs are always dimmed under it)
const patches={"wallpaper.js":[["workspace && !workspace.hidden ? .53 : 0","!workspace || !workspace.hidden ? .53 : 0"]]};
export const fromLine=(f)=>`// Copied from InFlite (today/public/roof/${f}) by .tools/wallpaper.mjs: change it there, then run that.`;
// a file as it's copied, from the source folder's
export function body(dir,f){
  let s=readFileSync(dir+f,"utf8");
  for(const [a,b] of patches[f]||[]){ if(!s.includes(a)) throw new Error(`${f}: the patch no longer applies: ${a}`); s=s.replace(a,b); }
  return s;
}
export const MAIL=root+"../inflite/email/public/wallpaper/";
if(process.argv[1]&&import.meta.url.endsWith(process.argv[1].split("/").pop())){
  const from=(process.argv[2]||root+"../inflite/today/public/roof").replace(/\/$/,"")+"/";
  const dirs=[root+SHARED,...(existsSync(MAIL+"..")?[MAIL]:[])],said=[];
  for(const to of dirs) for(const f of FILES) if(writeCopy(to+f,fromLine(f),body(from,f))) said.push((to+f).slice(root.length));
  console.log(said.length?`wallpaper: copied ${said.join(", ")}`:"wallpaper: every copy already the same");
}
