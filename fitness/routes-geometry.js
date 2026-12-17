// Shared calculations for generated routes. No sample catalog, network or account state.
const MAX_POINTS = 12e3;
const MAX_ROUTE_PINS = 8;
const RIDE_TYPES = Object.freeze(["road", "gravel", "mtb"]);
const RIDE_LABELS = Object.freeze({ road: "Road", gravel: "Gravel", mtb: "Mountain bike", mixed: "Mixed surface" });
const routeLabel = (surface) => RIDE_LABELS[surface] || RIDE_LABELS.mixed;
const supportedSurface = (surface) => typeof surface === "string" && Object.hasOwn(RIDE_LABELS, surface);
const pointOK = (p) => Array.isArray(p) && p.length >= 2 && typeof p[0] === "number" && typeof p[1] === "number" && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) < 85;
function metresBetween(a, b) {
  const r = Math.PI / 180, dlat = (b[1] - a[1]) * r, dlon = (b[0] - a[0]) * r;
  const q = Math.sin(dlat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dlon / 2) ** 2;
  return 12742e3 * Math.atan2(Math.sqrt(q), Math.sqrt(Math.max(0, 1 - q)));
}
function destination(p, metres, bearing) {
  const r = Math.PI / 180, a = metres / 6371e3, b = bearing * r, lat = p[1] * r, lon = p[0] * r;
  const y = Math.asin(Math.sin(lat) * Math.cos(a) + Math.cos(lat) * Math.sin(a) * Math.cos(b));
  const x = lon + Math.atan2(Math.sin(b) * Math.sin(a) * Math.cos(lat), Math.cos(a) - Math.sin(lat) * Math.sin(y));
  return [(x / r + 540) % 360 - 180, y / r].map((n) => Number(n.toFixed(6)));
}
function trackStats(coords) {
  let metres = 0, ascent = 0, anchor = coords[0]?.[2], elevation = Number.isFinite(anchor);
  for (let i = 1; i < coords.length; i++) {
    metres += metresBetween(coords[i - 1], coords[i]);
    const z = coords[i][2];
    if (!Number.isFinite(z)) {
      elevation = false;
      continue;
    }
    if (Number.isFinite(anchor) && Math.abs(z - anchor) >= 3) {
      if (z > anchor) ascent += z - anchor;
      anchor = z;
    }
  }
  return { metres: Math.round(metres), ascent: elevation ? Math.round(ascent) : null, elevation };
}
function pinPlan(r, coords) {
  if (typeof r.returnToStart !== "boolean" || !Array.isArray(r.pins) ||
      !r.pins.length || r.pins.length > MAX_ROUTE_PINS ||
      !Array.isArray(r.pinIndices) || r.pinIndices.length !== r.pins.length) return null;
  let previous = 0;
  for (let i = 0; i < r.pins.length; i++) {
    const pin = r.pins[i], index = r.pinIndices[i];
    if (!pointOK(pin) || pin.length !== 2 || !Number.isInteger(index) || index <= previous ||
        index >= coords.length || metresBetween(pin, coords[index]) > 250) return null;
    previous = index;
  }
  // Indices retain the intended visit even when the rider crosses the same road twice.
  if (r.returnToStart ? previous === coords.length - 1 : previous !== coords.length - 1) return null;
  return {
    source: "map-pins",
    pins: r.pins.map(pin => pin.slice()),
    pinIndices: r.pinIndices.slice(),
    returnToStart: r.returnToStart
  };
}
function cleanRoute(r) {
  const imported = r?.source === "imported-gpx";
  const pinned = r?.source === "map-pins";
  const generatedLoop = !imported && !pinned;
  if (!r || typeof r.id !== "string" || !/^r-[a-zA-Z0-9_-]{8,64}$/.test(r.id) || typeof r.name !== "string" || !r.name.trim() || r.name.length > 90 || !supportedSurface(r.surface) || !pointOK(r.start) || !Array.isArray(r.coords) || r.coords.length < (generatedLoop ? 10 : 2) || r.coords.length > MAX_POINTS) return null;
  const coords = [];
  for (const c of r.coords) {
    if (!pointOK(c) || c.length > 3 || c[2] != null && (!Number.isFinite(c[2]) || c[2] < -500 || c[2] > 1e4)) return null;
    coords.push([c[0], c[1], Number.isFinite(c[2]) ? c[2] : null]);
  }
  const stats = trackStats(coords), snap = metresBetween(r.start, coords[0]);
  const closed = generatedLoop || (pinned && r.returnToStart);
  if (stats.metres < (generatedLoop ? 1e3 : 100) || stats.metres > (imported ? 5e5 : 22e4) || closed && metresBetween(coords[0], coords.at(-1)) > 25 || snap > (imported ? 1 : 250)) return null;
  for (let i = 1; i < coords.length; i++) if (metresBetween(coords[i - 1], coords[i]) > 2500) return null;
  const pins = pinned ? pinPlan(r, coords) : null;
  if (pinned && !pins) return null;
  const hasTarget = generatedLoop && Number.isInteger(r.targetMetres) && r.targetMetres >= 5000 &&
    r.targetMetres <= 120000 && Math.abs(stats.metres - r.targetMetres) <= r.targetMetres * .1;
  const preferences = (hasTarget || pinned) ? { roadPreference: r.roadPreference === "quiet" ? "quiet" : "main", avoidUnpaved: r.avoidUnpaved === true } : {};
  const terrain = imported ? null : cleanTerrain(r.terrain);
  const terrainShare = r.surface === "gravel" ? terrain?.gravel : r.surface === "mtb" ? terrain?.trail : null;
  const longest = r.longestTerrainMetres;
  const section = terrainShare > 0 && Number.isInteger(longest) && longest > 0 &&
    longest <= stats.metres * Math.min(1, (terrainShare + 1) / 100) ? { longestTerrainMetres: longest } : {};
  return { ...preferences, ...(hasTarget ? {targetMetres:r.targetMetres} : {}), ...pins, ...section, id: r.id, name: r.name.trim(), surface: r.surface, start: r.start.slice(0, 2), coords, ...stats, snap: Math.round(snap), ...(terrain ? { terrain } : {}), ...(imported ? {source:"imported-gpx"} : {}), provider: imported ? "Imported GPX" : "BRouter / OpenStreetMap", generatedAt: Number.isSafeInteger(r.generatedAt) ? r.generatedAt : 0 };
}
function cleanTerrain(data) {
  if (!data || typeof data !== "object") return null;
  const { paved, gravel, unpaved, unknown, trail } = data;
  if (![paved, gravel, unpaved, unknown, trail].every(n => Number.isInteger(n) && n >= 0 && n <= 100) ||
      paved + gravel + unpaved + unknown !== 100 || trail > 100 - paved) return null;
  return { paved, gravel, unpaved, unknown, trail };
}
const shapes = /* @__PURE__ */ new WeakMap();
function geometry(route) {
  if (shapes.has(route)) return shapes.get(route);
  const coords = route.coords, distances = [0];
  for (let i = 1; i < coords.length; i++) distances.push(distances.at(-1) + metresBetween(coords[i - 1], coords[i]));
  const lat = coords.reduce((s, c) => s + c[1], 0) / coords.length * Math.PI / 180;
  const xs = coords.map((c) => ((c[0] - route.start[0] + 540) % 360 - 180) * Math.cos(lat)), ys = coords.map((c) => -c[1]);
  const minX = Math.min(...xs), minY = Math.min(...ys), dx = Math.max(...xs) - minX, dy = Math.max(...ys) - minY, scale = 264 / Math.max(dx, dy, 1e-9), ox = (300 - dx * scale) / 2, oy = (300 - dy * scale) / 2;
  const positions = xs.map((x, i) => [ox + (x - minX) * scale, oy + (ys[i] - minY) * scale]);
  const out = { coords, distances, positions, path: positions.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`).join(""), metres: distances.at(-1) };
  shapes.set(route, out);
  return out;
}
function estimate(route, speed = 22) {
  const roadSpeed = Math.min(40, Math.max(10, Number(speed) || 22));
  const terrainFactor = { road: 1, mixed: 1.2, gravel: 1.25, mtb: 1.6 }[route.surface] || 1;
  return Math.max(1, Math.round(route.metres / 1000 / roadSpeed * terrainFactor * 60 + (route.ascent || 0) / 30 + 5));
}
function profile(route) {
  const g = geometry(route), z = g.coords.map((c) => c[2] ?? 0), lo = Math.min(...z), hi = Math.max(...z), span = Math.max(20, hi - lo);
  return { lo, hi, path: z.map((v, i) => `${i ? "L" : "M"}${(g.distances[i] / g.metres * 600).toFixed(2)},${(112 - (v - lo) / span * 92).toFixed(2)}`).join("") };
}
const xml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]);
function toGPX(route) {
  let waypoints = "";
  if (route.source === "map-pins") {
    waypoints = [0, ...route.pinIndices].map((index, i) => {
      const [lon, lat] = route.coords[index];
      const role = i === 0 ? (route.returnToStart ? "Start / finish" : "Start") :
        !route.returnToStart && i === route.pins.length ? "Finish" : "Pin " + i;
      return `<wpt lat="${lat}" lon="${lon}"><name>${role}</name></wpt>`;
    }).join("");
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="InFlite Fitness" xmlns="http://www.topografix.com/GPX/1/1"><metadata><name>${xml(route.name)}</name><desc>${route.source === "imported-gpx" ? "Route imported from a GPX file. Road access and suitability have not been checked." : "Cycling route calculated by BRouter using OpenStreetMap contributors (ODbL). Access and conditions can change."}</desc></metadata>${waypoints}<trk><name>${xml(route.name)}</name><trkseg>${route.coords.map(([lon, lat, ele]) => `<trkpt lat="${lat}" lon="${lon}">${ele == null ? "" : `<ele>${ele}</ele>`}</trkpt>`).join("")}</trkseg></trk></gpx>`;
}
export {
  MAX_POINTS,
  MAX_ROUTE_PINS,
  RIDE_TYPES,
  cleanRoute,
  destination,
  estimate,
  geometry,
  metresBetween,
  pointOK,
  profile,
  routeLabel,
  supportedSurface,
  toGPX,
  trackStats
};

// A bounded, private snapshot of the ridden path. Only native Astra roads
// carry world coordinates; imported tracks use a unitless, unfixed frame.
const MAX_RIDDEN_PATHS=12, MAX_RIDDEN_POINTS=128, RIDDEN_FRAME=1000;
const validRiddenInt=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
export function cleanAstraRidden(raw){
  if(raw?.v!==1||!Array.isArray(raw.paths)||!raw.paths.length||raw.paths.length>MAX_RIDDEN_PATHS)return null;
  let total=0;
  for(const p of raw.paths){
    if(!Array.isArray(p)||p.length<4||p.length%2||(total+=p.length/2)>MAX_RIDDEN_POINTS||
       !p.every(n=>validRiddenInt(n,0,RIDDEN_FRAME))||!p.some((n,i)=>n!==p[i%2]))return null;
  }
  const result={v:1,paths:raw.paths,...(raw.partial===true&&{partial:true})};
  // Integers in decimetres in Astra's fictional coordinate system.
  const f=raw.native;
  if(Array.isArray(f)&&f.length===4&&validRiddenInt(f[0],-500000,500000)&&validRiddenInt(f[1],-500000,500000)&&
     validRiddenInt(f[2],1,1200000)&&validRiddenInt(f[3],0,100))result.native=f;
  return result;
}

export function saveAstraRidden(trail,nativeEdge){
  if(!trail?.paths?.length)return null;
  const extent=Math.max(trail.width,trail.height);
  if(!(extent>0))return null;
  // Retain the beginning and end if an unusual ride has many relocations.
  const partial=trail.paths.length>MAX_RIDDEN_PATHS;
  const lines=partial?[...trail.paths.slice(0,MAX_RIDDEN_PATHS/2),...trail.paths.slice(-MAX_RIDDEN_PATHS/2)]:trail.paths;
  const slots=Array.from({length:lines.length},()=>[0]);
  for(const [i,line] of lines.entries())slots[i].push(line.length-1);
  // Spend the shared point budget where it retains the most shape, across
  // every segment, rather than simply picking a sample every N seconds.
  for(let n=2*lines.length;n<MAX_RIDDEN_POINTS;n++){
    let best=extent**2/1e6, cut;
    for(const [i,line] of lines.entries()){
      const keep=slots[i];
      for(let j=1;j<keep.length;j++){
        const a=line[keep[j-1]],b=line[keep[j]],dx=b.x-a.x,dz=b.z-a.z;
        const l=dx*dx+dz*dz||1;
        for(let k=keep[j-1]+1;k<keep[j];k++){
          const x=line[k].x-a.x,z=line[k].z-a.z;
          const t=Math.max(0,Math.min(1,(x*dx+z*dz)/l)),d=(x-t*dx)**2+(z-t*dz)**2;
          if(d>best){best=d;cut=[i,j,k];}
        }
      }
    }
    if(!cut)break;
    slots[cut[0]].splice(cut[1],0,cut[2]);
  }
  const px=n=>Math.round(Math.max(0,Math.min(RIDDEN_FRAME,n*RIDDEN_FRAME/extent+RIDDEN_FRAME/2)));
  const paths=lines.map((line,i)=>slots[i].flatMap(k=>[px(line[k].x-trail.x),px(line[k].z-trail.z)]))
    .filter(p=>p.some((n,i)=>n!==p[i%2]));
  return cleanAstraRidden({v:1,paths,partial:partial||paths.length<lines.length,
    native:Number.isInteger(nativeEdge)?[Math.round(trail.x*10),Math.round(trail.z*10),Math.max(1,Math.round(extent*10)),nativeEdge]:null});
}

export function unpackAstraRidden(data){
  const [x,z,extent]=data.native?.map(n=>n/10)||[0,0,100];
  let west=Infinity,east=-Infinity,north=Infinity,south=-Infinity;
  const paths=data.paths.map(p=>Array.from({length:p.length/2},(_,i)=>{
    const ax=x+(p[2*i]-RIDDEN_FRAME/2)*extent/RIDDEN_FRAME,az=z+(p[2*i+1]-RIDDEN_FRAME/2)*extent/RIDDEN_FRAME;
    west=Math.min(west,ax);east=Math.max(east,ax);north=Math.min(north,az);south=Math.max(south,az);
    return {x:ax,z:az};
  }));
  return {paths,x:(east+west)/2,z:(north+south)/2,width:east-west,height:south-north};
}
