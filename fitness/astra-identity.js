// Only cosmetic settings cross the live ride boundary. Never serialise
// measurements, training history or the names of a rider's saved builds.
export function visibleStyle(value) {
  if(!value || typeof value!=="object" || Array.isArray(value))return {};
  const result={};
  // Every rider, paint and fit option is a three-way visual preset. Numeric
  // measurements, age in years and raw profile data are never accepted.
  for(const key of ["build","stature","face","ageLook","beard","glasses","hair","hairTint","finish","bars","geometry","saddle","decals","tyres","tape","number"]){
    const n=value[key];
    if(Number.isInteger(n)&&n>0&&n<=(key==="number"?999:2))result[key]=n;
  }
  for(const key of ["primary","secondary","framePaint","helmetPaint"]){
    const colour=value[key];
    if(typeof colour==="string"&&/^#[\da-f]{6}$/i.test(colour))result[key]=colour;
  }
  return result;
}

// Shared by rider setup and local kit storage. Never part of visibleStyle.
export const pressures=Array.from({length:10},(_,i)=>30+i*10);

// Do not initialise the 3D road network in a Worker. The contract tests check
// these limits against the garage's actual component and frame catalogues.
const kitSizes = [10, 6, 8, 7, 10, 6, 3, 3];
const choices = {
  size: [48, 50, 52, 54, 56, 58, 60],
  stem: [80, 90, 100, 110, 120, 130],
  crank: [160, 165, 170, 172.5, 175],
  ring: [38, 40, 42, 46, 48, 50, 52, 54, 56],
  material: [0, 1, 2],
};
const widths = [25, 28, 30, 32, 35, 38, 42];
const cassettes = [[34, 12], [30, 11], [34, 11], [36, 11], [44, 10]];
const record = value => value !== null && typeof value === "object" && !Array.isArray(value);
const only = (value, keys) => record(value) && Object.keys(value).every(key => keys.includes(key));
const partKeys = [...Object.keys(choices), "large", "small", "width"];
function validParts(parts, frame) {
  const maxWidth = frame === 4 ? 42 : frame === 6 ? 35 : 32;
  return only(parts, partKeys)
    && Object.entries(choices).every(([key, options]) => options.includes(parts[key]))
    && cassettes.some(([large, small]) => parts.large === large && parts.small === small)
    && (!Object.hasOwn(parts, "width") || (widths.includes(parts.width) && parts.width <= maxWidth));
}
const slotKeys = ["kit", "style", "psi", "parts"];
const setupKeys = [...slotKeys, "bike", "position", "slots", "preferences"];
function validSlot(value, keys = slotKeys) {
  if (!only(value, keys)) return false;
  const { kit, style, psi, parts } = value;
  return Array.isArray(kit) && kit.length === kitSizes.length
    && kitSizes.every((limit, i) => Number.isInteger(kit[i]) && kit[i] >= 0 && kit[i] < limit)
    && record(style) && Object.keys(style).length === Object.keys(visibleStyle(style)).length
    && (psi === 0 || pressures.includes(psi))
    && (!Object.hasOwn(value, "parts") || validParts(parts, kit[3]));
}
// A null setup explicitly clears the garage. All other payloads must be complete.
export function validSetup(setup) {
  return setup === null || (validSlot(setup, setupKeys)
    && Number.isFinite(setup.bike) && setup.bike >= 4 && setup.bike <= 35
    && ["hoods", "tops", "drops"].includes(setup.position)
    && (!Object.hasOwn(setup, "preferences") || validPreferences(setup.preferences))
    && Array.isArray(setup.slots) && setup.slots.length === 3
    && setup.slots.every(slot => slot === null || validSlot(slot)));
}

// Compact, account-scoped ride defaults. This module is also imported by the
// setup API. Keep the worker independent of the renderer and road geometry.
const keys=(o,allowed)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).every(k=>allowed.includes(k));
const routes=new Set("free volcano coastlands classics grandTour rivieraBay north solara dolomites crystal bays divide riviera skyline moor mesa glacier lake orchard cervo lungo pines serra bianca falcon traverse".split(" "));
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
