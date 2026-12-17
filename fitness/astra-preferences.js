// Compact, account-scoped ride defaults. This module is also imported by the
// setup API. Keep the worker independent of the renderer and road geometry.
const keys=(o,allowed)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).every(k=>allowed.includes(k));
const routes=new Set("free coastlands classics grandTour rivieraBay north solara dolomites crystal bays divide riviera skyline moor mesa glacier lake orchard cervo lungo pines serra bianca falcon traverse".split(" "));
const region=/^(?:aurelia|vittore|dolomira|val|eternel|argent|verde|nordfjord|skeld|downs|lowlands|isles|roja|sol|nieve|lua)-(?:coast|crossing|skyline|bay|ridge|sea|free|(?:double|treble|quad)-[0-2])$/;
const gauges="distance height work gear temp wind average elevation".split(" ");
export const publicRoute=id=>typeof id==="string"&&(routes.has(id)||/^(?:region[1-7]|pass[0-7]|summit[0-8])$/.test(id)||region.test(id));
const validRoute=value=>publicRoute(value?.route)&&[1,-1].includes(value.dir);
export const favoriteLimit=8;

function validDisplay(d){
  return keys(d,["quality","rate","season","lighting","sky","density","fps","distance","height","comfort","hud"])
    &&["auto","cinematic","ultra","high","balanced","performance"].includes(d.quality)
    &&[0,60,90,120,144,165,240].includes(d.rate)
    &&["calendar","winter","spring","summer","autumn"].includes(d.season)
    &&["day","gold","dusk","cycle"].includes(d.lighting)
    &&["live","clear","rain","thunder","snow"].includes(d.sky)
    &&["off","regular","quiet","busy"].includes(d.density)
    &&typeof d.fps==="boolean"&&typeof d.comfort==="boolean"
    &&[-.4,0,1.6].includes(d.distance)&&[-.2,0,.62].includes(d.height)
    &&Array.isArray(d.hud)&&d.hud.length===2&&d.hud[0]!==d.hud[1]&&d.hud.every(k=>gauges.includes(k));
}
function validSensors(s){
  return keys(s,["wheelMM","terrainScale"])&&Number.isInteger(s.wheelMM)&&s.wheelMM>=500&&s.wheelMM<=3000
    &&[0,25,50,75,100].includes(s.terrainScale);
}

// Never upload device grants, identifiers, private course names or geometry.
// Even on restore, only the public catalogue can supply a route label.
export function validPreferences(value){
  return !!(keys(value,["display","sensors","favorites"])&&validDisplay(value.display)&&validSensors(value.sensors)
    &&Array.isArray(value.favorites)&&value.favorites.length<=favoriteLimit
    &&value.favorites.every(f=>keys(f,["route","dir"])&&validRoute(f)));
}

export async function ridePreferences(storage,owner){
  const data=await storage.get(["astra-preferences",owner]).catch(()=>null);
  const named=f=>validRoute(f)&&typeof f.name==="string"&&f.name.length<=100;
  return {
    last:named(data?.last)?data.last:null,
    favorites:Array.isArray(data?.favorites)?data.favorites.filter(named).slice(0,favoriteLimit):[],
    onboarded:data?.onboarded===true,
    display:validDisplay(data?.display)?data.display:null,
    sensors:validSensors(data?.sensors)?data.sensors:null
  };
}

// Quick Ride may launch a recent, ordinary solo ride only while a paired
// power source is reporting actual pedalling. No simulated or stale starts.
export function quickReady(last,devices,now,wall=Date.now()){
  if(!validRoute(last)||last.auto!==true||last.workout||!Number.isFinite(last.at)||
     wall<last.at||wall-last.at>7*86400000)return false;
  const p=devices.get("power")?.values?.pwr??devices.get("trainer")?.values?.pwr;
  return Number.isFinite(p?.n)&&p.n>0&&p.n<=4000&&p.now<=now&&now-p.now<2000;
}
