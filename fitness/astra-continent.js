// One metre coordinate system shared by every route. Each provincial capital
// connects three roads to the next capital. Plans reference those same roads
// in either direction. Only the selected plan allocates five-metre samples.
import {crossingTowns,earthLabels} from "./astra-earth-data.js";
import {h} from "./ui.js";

const {PI,sin,cos,hypot,round,max,abs}=Math;
const span=PI/8,radius=71000,spacing=5;
const polar=(i,r)=>[r*sin(i*span),r*cos(i*span)];
const sector=i=>(i+16)%16;

// Boundary altitude, road lengths (km), and design elevations (m)
// ordered by shore, crossing and skyline. Villages lie between successive
// named climbs. The sea is inside the ring of connected towns.
const atlas=[
  ["aurelia","Costa Aurelia","coast","Lemon groves and sea cliffs",14,[36,52,78],
    [110,9,164, 495,140,730, 1020,612,1455,860,1120],
    "Capo Alba|Faro Alto|Monte Oro|Costa Lunga|Croce Rosa|Monte Sirena|Cima Verde",
    "Porto Azzurro|Oliveto|Pianello|Rocca"],
  ["vittore","San Vittore","hills","Vineyards and walled villages",27,[38,54,84],
    [165,16,82, 840,210,573, 1740,1380,2355,1640,2080],
    "Punta Bella|San Marco|Rocca Bianca|Poggio Alto|Monte Ulivo|Passo dei Re|Sella Luna",
    "Villa Lago|Castello|San Leone|Fonte"],
  ["dolomira","Dolomira","alpine","Limestone towers and hairpins",43,[37,57,96],
    [130,20,215, 1340,720,1150, 2390,1660,2750,1745,2320],
    "Pietra Blu|Forcella Bassa|San Rocco|Monte Bruna|Passo delle Torri|Alta Guglia|Passo del Vento",
    "Vela|Pian Rosso|Cortina Alta|Cadore"],
  ["val","Val d’Astra","alpine","Glacial valleys and high cols",52,[36,52,94],
    [220,21,148, 1200,590,910, 2120,1570,2620,1830,2325],
    "Côte des Pins|Roc du Port|Col du Bois|Côte Rousse|Col des Lacs|Col d’Astra|Crête d’Or",
    "Belrive|Vallée Haute|Chalets Blancs|Saint-Loup"],
  ["eternel","Mont Éternel","alpine","The 42 km summit road",85,[39,58,98],
    [196,22,275, 1390,645,1210, 3450,2780,3050,2120,2380],
    "Côte du Moulin|Les Roches|Route du Glacier|Col du Faucon|Mont Éternel|Col de Cristal|Dent du Midi",
    "Belleplage|Montclair|Refuge du Ciel|Les Mélèzes"],
  ["argent","Forêt d’Argent","forest","Fir woods and mountain lakes",61,[35,50,90],
    [92,15,110, 714,260,921, 2090,1580,2460,1445,2080],
    "Les Saules|Bellevue|Mont Chêne|Roche Grise|Pas du Loup|Col d’Argent|Col des Sapins",
    "Les Îles|Boisvert|Chantebrume|Rivière"],
  ["verde","Laguna Verde","lakes","Blue tarns and wooded spurs",35,[38,54,88],
    [146,15,91, 906,378,637, 1920,1410,2220,1390,2080],
    "Torre Blu|Costa Alta|Sasso Verde|Monte dei Fiori|Cima Nera|Passo delle Stelle|Bocca di Lago",
    "Riva Nuova|Pratello|Villaggio Alto|Borgo"],
  ["nordfjord","Nordfjord","fjords","Waterfalls and granite walls",17,[36,51,91],
    [103,8,156, 1060,430,825, 2100,1650,2430,1510,2020],
    "Havnås|Fyrberg|Gråfjell|Hesteskar|Snøtind|Nordskaret|Storbre",
    "Vik|Langedal|Høgset|Skogstad"],
  ["skeld","Skeld Sound","fjords","Wind-scoured coastal ridges",10,[39,56,84],
    [88,8,120, 710,152,1045, 1640,1170,2285,1320,1780],
    "Beacon Hill|Seal Point|East Fell|Black Crag|Storm Pike|Icegate Pass|High Skeld",
    "Ness|Bridge End|Tarn Head|Fair Isle"],
  ["downs","The Downs","plains","Chalk escarpments and pasture",12,[35,49,70],
    [51,8,65, 188,55,295, 408,162,583,240,412],
    "Windmill Rise|North Bank|Castle Down|Alder Hill|Old Beacon|High Barrow|Shepherd’s Way",
    "Littlewick|Ashbrook|Broadstone|Harewood"],
  ["lowlands","The Lowlands","plains","Flat canals and tulip fields",6,[36,50,72],
    [9,5,12, 115,32,153, 218,98,387,122,250],
    "Sea Wall|Pier Dike|Oostberg|Rodeberg|Kroonheuvel|Valkenberg|Kapelberg",
    "Zeedorp|Kleinveld|Hoogstad|Molen"],
  ["isles","Wester Isles","coast","Headlands and old stone harbours",9,[37,54,80],
    [115,12,74, 580,128,756, 1100,642,1725,910,1365],
    "Abbey Hill|West Head|Heath Moor|Fox Gap|Slate Ridge|Ben Glas|Crow Pass",
    "Port Carran|Glenmore|Ardbeg|Dunmore"],
  ["roja","Sierra Roja","desert","Canyon roads and red mesas",16,[39,57,92],
    [174,13,88, 1040,325,930, 2180,1640,2610,1690,2230],
    "Cabo Fuego|Risco Bajo|Alto del Sol|Mesa Roja|Puerto del Águila|Cerro del Cielo|Collado Rojo",
    "Playa Norte|Rio Seco|Piedra Alta|Cordón"],
  ["sol","Salinas del Sol","desert","White dunes and salt flats",26,[35,48,74],
    [60,12,75, 465,162,535, 1210,820,1750,950,1300],
    "Punta Sal|La Duna|Peña Clara|Alto Viento|Las Rocas|Sierra Seca|Monte Arena",
    "Bahía Sur|San Miguel|Las Palmas|El Valle"],
  ["nieve","Sierra de Nieve","alpine","Arid foothills and snowfields",39,[38,58,97],
    [126,20,104, 1180,425,1350, 2260,1580,2720,1650,2340],
    "Faro Sur|Costa Brava|Pico del Río|La Muralla|Puerto Blanco|Pico de Nieve|Las Nieves",
    "Costa Azul|Pino Viejo|La Cumbre|Hoya"],
  ["lua","Serra da Lua","hills","Olive terraces and basalt cliffs",22,[36,50,86],
    [134,13,127, 684,217,806, 1750,1200,2110,1450,1880],
    "Ponta do Mar|Farol|Alto da Vila|Pedra Preta|Serra Verde|Passo da Lua|Monte Real",
    "Vila Praia|Ponte|Nova Luz|São Pedro"]
];
export const continentRegions=atlas.map(([id,name,terrain,kind],i)=>({
  id,name,terrain,kind,town:crossingTowns[i],center:polar(i+.5,radius)
}));
const biomes=continentRegions.map(r=>r.terrain);
const corridors=["coast","crossing","skyline"];
const destination=i=>crossingTowns[sector(i)];
const capital=i=>({id:"town-"+sector(i),name:destination(i),y:atlas[sector(i)][4]});
const graph=atlas.map((row,i)=>{
  const {id:region,name,terrain}=continentRegions[i];
  const lengths=row[5],heights=row[6],names=row[7].split("|"),places=row[8].split("|");
  return corridors.map((road,k)=>{
    const id=region+"-"+road,length=lengths[k]*1000;
    let fractions=k===0?[.26,.48,.74]:[.32,.535,.733];
    if(k===2){
      // Allot more distance to steeper sides of the high passes. Leave
      // rolling approaches on each shoulder and an explicit 42 km ascent.
      const levels=[capital(i).y,...heights.slice(6),capital(i+1).y];
      const rise=levels.slice(1).map((y,j)=>abs(y-levels[j]));
      const total=rise.reduce((a,b)=>a+b);
      let climbed=0;
      fractions=region==="eternel"?[42000/length,.51,.565,.655,.71]:
        rise.slice(0,-1).map((v,j)=>.16*(j+1)/6+.84*(climbed+=v)/total);
    }
    const profile=[{...capital(i),s:0},...fractions.map((f,j)=>{
      const summit=j%2===0;
      return {id:id+"-"+j,s:round(f*length/spacing)*spacing,y:heights[3*k+j],summit,
        name:summit?names[2*k+j/2]:places[k+(j-1)/2]};
    }),{...capital(i+1),s:length}];
    let gain=0,peak=0;
    for(let j=1;j<profile.length;j++){
      gain+=max(0,profile[j].y-profile[j-1].y);
      peak=max(peak,profile[j].y);
    }
    return {id,i,region,terrain,road,name:k===2?names[5]:name,from:destination(i),to:destination(i+1),
      length,gain,peak,profile};
  });
});

export const grandCrossing=graph.map(g=>g[1].id);
export const summitsTour=graph.map(g=>g[2].id);
export const continentRoutes=[];
const plans=new Map();
const forkLead=170;
function section(i,k,dir=1){
  const {id,region,name,terrain,road,length,gain,peak,from,to,profile}=graph[sector(i)][k];
  return {id,region,terrain,name,road,dir,length,peak,from:dir===1?from:to,to:dir===1?to:from,
    gain:dir===1?gain:gain+profile[0].y-profile.at(-1).y};
}
// Versioned public catalogue keys in the existing 128-bit course field.
// Change the revision if a road moves. These are room labels, not secrets.
for(const [i,r] of continentRegions.entries()){
  const route=(key,name,kind,sections,loop=false)=>{
    const id=r.id+"-"+key,free=key==="free";
    let length=0,gain=0,peak=0;
    for(const s of sections){
      s.start=length;length+=s.length;s.end=length;
      gain+=s.gain;peak=max(peak,s.peak);
    }
    const turns=sections.map(s=>1+corridors.indexOf(s.road)+(s.dir===-1?3:0)).join("");
    const code="61737472612d763130000001"+i.toString(16)+turns.padEnd(7,"0");
    const plan={id,region:r.id,name,kind,code,loop,free,from:sections[0].from,to:sections.at(-1).to,
      length,gain,peak,sections};
    plans.set(id,plan);continentRoutes.push(plan);
  };
  const run=(...roads)=>roads.map((k,j)=>section(i+j,k));
  const lap=(a,b)=>[section(i,a),section(i,b,-1)];
  route("coast",r.name+" · Shore road","Coast",run(0));
  route("crossing",r.name+" · Crossing","Grand Crossing",run(1));
  route("skyline",r.name+" · High road","High passes",run(2));
  route("bay",r.name+" · Bay circuit","Loop",lap(0,1),true);
  route("ridge",r.name+" · Ridge circuit","Loop",lap(1,2),true);
  route("sea",r.name+" · Summit to sea","Loop",lap(2,0),true);
  route("free",r.town+" · Two bays","Choose at the junction",
    [...lap(0,1),section(i-1,1,-1),section(i-1,0)],true);
  for(const [k,label] of ["Beach","Valley","Alpine"].entries()){
    route("double-"+k,r.town+" · "+label+" traverse","Two regions",run(k,k));
    route("treble-"+k,r.town+" · "+label+" tour","Three regions",run(k,(k+1)%3,(k+2)%3));
    route("quad-"+k,r.town+" · "+label+" endurance","Four regions",run(k,k,k,k));
  }
}

const roads=new Map(graph.flat().map(g=>[g.id,g]));
// The picker only needs relative distance and altitude at each pass and
// valley. Avoid allocating the full 5 m centreline until a rider chooses.
export function continentProfile(route){
  const points=[];
  for(const section of route.sections){
    const {profile}=roads.get(section.id);
    const forward=section.dir===1;
    for(let j=points.length?1:0;j<profile.length;j++){
      const {s,y}=profile[forward?j:profile.length-1-j];
      points.push([(forward?section.start+s:section.end-s)/route.length,y]);
    }
  }
  return points;
}

// Short ramps at both ends ease into and out of the grade. Small changes of
// pitch within each climb leave its altitude, prominence and length intact.
function ease(t){
  if(t>.5)return 1-ease(1-t);
  const w=.095;
  return (t<w?.5*(t-w/PI*sin(PI*t/w)):t-.5*w)/(1-w);
}
function elevation(profile,j,s){
  const a=profile[j-1],b=profile[j],u=ease((s-a.s)/(b.s-a.s));
  return a.y+(b.y-a.y)*(u+.14*sin(14*PI*u)/(14*PI)+.09*sin(6*PI*u)/(6*PI));
}
function heights(road){
  const {length,profile}=road,n=length/spacing,y=new Float64Array(n+1),along=new Float64Array(n+1);
  y[0]=profile[0].y;
  for(let j=1,k=1;j<=n;j++){
    const s=j*spacing;
    if(s>profile[k].s)k++;
    y[j]=elevation(profile,k,s);
    along[j]=along[j-1]+Math.sqrt(spacing**2-(y[j]-y[j-1])**2);
  }
  return {y,along};
}

// Fitted once for the design distances (shore, valley and ridge). Shared
// by the map, coastline and riding line without solving all 48 axes on load.
const amplitudes=[
  [.11096,3678.1,.21608],[.13723,3305.4,.20152],[.10789,3112.9,.20496],[.090551,2364.4,.19508],
  [.11451,4306.3,.19817],[.093781,2928.4,.23613],[.13217,2888.9,.20477],[.090984,2255,.20559],
  [.12812,4082,.18132],[.064892,2840.4,.13051],[.1138,2561.3,.18335],[.11949,2437,.19832],
  [.13234,4187.6,.21478],[.074701,2742.7,.14859],[.10411,3185.2,.17786],[.10982,2146.9,.24001]
];

// The crossing meanders through each valley. High roads switch back on
// their outer flank, shore roads hug the inside of the same radial sector.
function contour(i,k,t){
  const v=PI*t,w=sin(v),phase=i*1.619,sh=v+.04*sin(4*v+phase)*w,a=amplitudes[i][k];
  if(k===0)return [i+t,radius-8350*w*(1+.105*sin(6*sh+phase)+.012*sin(34*sh-phase)+a*sin((11+i%5)*sh-phase))];
  if(k===1)return [i+t,radius+a*w*w*(sin((10+i%4*2)*sh+phase)+.1*sin(23*v)+.024*sin(51*v-phase))];
  const ridge=atlas[i][5][2]*225*w;
  const turn=sin((20+i%5*2)*sh+phase)+.102*sin(37*v+phase)-.037*sin(55*v-phase);
  return [i+t+a*w*cos(v)**2*turn*(1-(1-w)**7),radius+ridge];
}
function centreline(road){
  const {y,along}=heights(road),n=y.length-1;
  const k=corridors.indexOf(road.road),resolution=1536;
  const x=new Float64Array(resolution+1),z=new Float64Array(resolution+1),s=new Float64Array(resolution+1);
  for(let j=0;j<=resolution;j++){
    [x[j],z[j]]=polar(...contour(road.i,k,j/resolution));
    if(j)s[j]=s[j-1]+hypot(x[j]-x[j-1],z[j]-z[j-1]);
  }
  const ratio=s[resolution]/along[n];
  const [ax,az]=polar(road.i,radius),[bx,bz]=polar(sector(road.i+1),radius);
  const line=[[ax,y[0],az]];
  for(let j=1,k=1;j<n;j++){
    const d=along[j]*ratio;
    while(s[k]<d)k++;
    const f=(d-s[k-1])/(s[k]-s[k-1]);
    line.push([x[k-1]+f*(x[k]-x[k-1]),y[j],z[k-1]+f*(z[k]-z[k-1])]);
  }
  line.push([bx,y[n],bz]);
  // Recover the centimetres lost to resampling bends. Scale the deviation
  // from the straight chord so the endpoint in each capital remains exact.
  const mx=(bx-ax)/n,mz=(bz-az)/n;
  let length=0,slope=0;
  for(let j=1;j<=n;j++){
    const dx=line[j][0]-line[j-1][0],dz=line[j][2]-line[j-1][2],ds=hypot(dx,y[j]-y[j-1],dz);
    length+=ds;slope+=(dx*(dx-mx)+dz*(dz-mz))/ds;
  }
  const delta=(road.length-length)/slope;
  for(let j=1;j<n;j++){
    line[j][0]+=delta*(line[j][0]-ax-j*mx);
    line[j][2]+=delta*(line[j][2]-az-j*mz);
  }
  return line;
}

// Round the turns between roads, including a circuit's start seam. The
// quartic term preserves the entry and exit tangents and matches the old
// arc length so stages, replay and passport use the same stationing.
function join(line,index){
  const width=54,n=line.length-1;
  const point=j=>line[(index+j-width+n)%n];
  const a=point(0),b=point(width),c=point(2*width);
  const dx=b[0]-(a[0]+c[0])/2,dz=b[2]-(a[2]+c[2])/2;
  if(hypot(dx,dz)<2)return;
  const shape=Array.from({length:2*width+1},(_,j)=>{
    const t=j/(2*width),w=2*t*(1-t);
    return {p:point(j),x:(1-t)*a[0]+t*c[0],z:(1-t)*a[2]+t*c[2],w};
  });
  function curve(scale){
    let length=0;
    for(let j=1;j<shape.length;j++){
      const {p,x,z,w}=shape[j],q=shape[j-1].p;
      p[0]=x+w*(1+scale*w)*dx;p[2]=z+w*(1+scale*w)*dz;
      length+=hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]);
    }
    return length;
  }
  let length=0,lo=0,hi=6;
  for(let j=1;j<shape.length;j++){
    const {p}=shape[j],q=shape[j-1].p;
    length+=hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]);
  }
  for(let j=0;j<25;j++){
    const mid=(lo+hi)/2;
    if(curve(mid)<length)lo=mid;else hi=mid;
  }
  if(!index)line[n]=line[0];
}

// Only include the stretch of the inland sea visible from this itinerary.
// Neighbouring stages sample exactly the same shoreline in overlapping areas.
function shore(plan){
  const first=roads.get(plan.sections[0].id).i-(plan.free?1:0);
  const count=new Set(plan.sections.map(s=>s.region)).size;
  const water=[],samples=128;
  for(let j=-32;j<=samples*count+32;j++){
    const a=first+j/samples,base=Math.floor(a),t=a-base,i=sector(base);
    const [,r]=contour(i,0,t);
    water.push(polar(a,r-135-2000*(1-sin(PI*t))**2));
  }
  for(let j=count*4+1;j>=-1;j--)water.push(polar(first+j/4,46500));
  return water;
}
const known=new WeakMap();
export function continentCourse(id){
  const plan=plans.get(id);
  if(!plan)throw Error("Choose a route on the continent.");
  const {name,code,kind,loop,region,free}=plan;
  const hub=roads.get(plan.sections[0].id).i;
  const line=[],markers=[];
  let sections=plan.sections.map(s=>({...s}));
  for(const section of sections){
    const road=roads.get(section.id),points=centreline(road);
    if(section.dir<0)points.reverse();
    for(let j=line.length?1:0;j<points.length;j++)line.push(points[j]);
    for(const point of road.profile){
      const s=section.dir===1?section.start+point.s:section.end-point.s;
      if(s===section.start&&s>0||loop&&s===plan.length)continue;
      markers.push({...point,region:section.region,terrain:section.terrain,s});
    }
  }
  for(const s of sections){
    if(!s.start&&!loop||free&&(s===sections[0]||s===sections[2]))continue;
    join(line,s.start/spacing);
  }
  const continent={id,region,terrain:biomes[hub],biomes,towns:[],climbs:[],water:shore(plan),sections};
  const source={line,loop,code,kind,name,continent};
  if(free){
    // A figure of eight has two instances of the same hub. The existing
    // Earth fork protocol steers either way, including on the Companion.
    const n=forkLead/spacing,other=sections[2].start/spacing;
    const tail=line.splice(-n-1,n);
    line[line.length-1]=tail[0];
    line.unshift(...tail);
    const fork={id:20+hub*2,indices:[n,n+other],names:earthLabels(20+hub*2)};
    for(const s of sections){s.start+=forkLead;s.end+=forkLead;}
    const last=sections.at(-1);
    sections.unshift({...last,start:0,end:forkLead,length:forkLead});
    last.end-=forkLead;last.length-=forkLead;
    source.earth={id:region,region:continentRegions[hub].name,terrain:biomes[hub],
      water:continent.water,towns:continent.towns,fork};
  }
  for(const p of markers.sort((a,b)=>a.s-b.s)){
    if(free)p.s+=forkLead;
    const [x,y,z]=line[p.s/spacing];
    (p.summit?continent.climbs:continent.towns).push({...p,x,y,z});
  }
  remember(line,id);
  return source;
}

// A draft may be a structured clone. Check a restored public line against
// its catalogue once, then use the same constant-cost check as a new ride.
// A pasted public ID on a private GPS track must never make its map public.
function remember(line,id){
  for(const point of line)Object.freeze(point);
  known.set(Object.freeze(line),id);
}
export function verifyContinent(track){
  const id=track?.continent?.id,plan=plans.get(id);
  if(!plan||track.code!==plan.code||track.loop!==plan.loop||track.place||track.key||
    !Array.isArray(track.line)||track.line.length!==plan.length/spacing+1)return false;
  if(known.has(track.line))return known.get(track.line)===id;
  const expected=continentCourse(id).line;
  for(let j=0;j<expected.length;j++){
    const p=track.line[j];
    if(!Array.isArray(p)||p.length!==3)return false;
    for(let k=0;k<3;k++)if(!Number.isFinite(p[k])||abs(p[k]-expected[j][k])>=.001)return false;
  }
  remember(track.line,id);
  return true;
}

const km=(m,metric)=>Number((m/(metric?1000:1609.344)).toFixed(1))+(metric?" km":" mi");
const high=(m,metric)=>round(m*(metric?1:3.28084)).toLocaleString()+(metric?" m":" ft");
export function continentPicker({track,prepare,setTrack,metric=true,onExpedition}){
  const initial=plans.get(track?.continent?.id)||continentRoutes[0];
  const regions=h("select",{"aria-label":"Continental region",onchange:choose},
    continentRegions.map((r,i)=>h("option",{value:r.id},(i+1)+" · "+r.name)));
  const routes=h("select",{"aria-label":"Continental route",onchange:draw});
  const map=h("canvas",{width:720,height:600,"aria-hidden":"true",onclick:pick});
  const summary=h("div.ac-summary",{"aria-live":"polite","aria-atomic":"true"});
  const profile=h("canvas.ac-profile",{width:840,height:150,"aria-hidden":"true"});
  const itinerary=h("details",{},h("summary",{},"Climb guide"));
  const list=h("div.ac-list");
  itinerary.append(list);
  const go=h("button.aj-go",{type:"button",onclick:()=>prepare(async()=>{
    const route=continentCourse(routes.value);
    return ()=>setTrack(route);
  })});
  const plan=(id,label)=>h("button.ac-tour",{type:"button",onclick:()=>onExpedition(id)},label);
  const region=h("label",{},h("span",{},"Region"),regions);
  const path=h("label",{},h("span",{},"Route"),routes);
  const box=h("section.ac-picker",{"aria-label":"Explore the continent"},
    map,region,path,summary,profile,go,itinerary,
    onExpedition&&h("div.ac-tours",{},plan("crossing","Grand Crossing"),plan("skyline","High passes")));
  function pick(event){
    const rect=map.getBoundingClientRect();
    const x=((event.clientX-rect.left)/rect.width-.5)*map.width,z=((event.clientY-rect.top)/rect.height-.5)*map.height;
    if(hypot(x,z)<126||hypot(x,z)>298)return;
    regions.selectedIndex=sector(Math.floor(Math.atan2(x,z)/span));
    choose();
  }
  function choose(){
    const options=continentRoutes.filter(r=>r.region===regions.value);
    const index=routes.length?routes.selectedIndex:options.indexOf(initial);
    routes.replaceChildren(...options.map(r=>h("option",{value:r.id},r.name.split(" · ").at(-1)+" · "+km(r.length,metric))));
    routes.selectedIndex=index;
    draw();
  }
  function draw(){
    const r=plans.get(routes.value),region=continentRegions[regions.selectedIndex];
    if(!r||!region)return;
    const stats=(name,value)=>h("span",{},h("small",{},name),h("strong",{},value));
    summary.replaceChildren(h("strong",{},r.from+(r.free?" · Choose at the junction":r.loop?" · Circuit":" → "+r.to)),
      h("small",{},region.id==="eternel"?r.sections.some(s=>s.id==="eternel-skyline")?
        km(42000,metric)+" climb to Mont Éternel":"The glacial foothills":region.kind),
      h("div.ac-metrics",{},stats("Distance",km(r.length,metric)),stats("Ascent",high(r.gain,metric)),stats("Peak",high(r.peak,metric))));
    const climbs=[];
    for(const section of r.sections){
      for(const p of roads.get(section.id).profile){
        if(!p.summit)continue;
        const s=(section.dir===1?section.start+p.s:section.end-p.s)+(r.free?forkLead:0);
        climbs.push({name:p.name,s,y:p.y});
      }
    }
    list.replaceChildren(...climbs.sort((a,b)=>a.s-b.s).map(p=>h("div",{},h("small",{},km(p.s,metric)),p.name,h("b",{},high(p.y,metric)))));
    go.textContent=r.free?"Load free ride":r.loop?"Load circuit":"Load route";
    drawAtlas(map,r);
    drawProfile(profile,r);
  }
  regions.value=initial.region;choose();
  return box;
}

// The map projects the same three alignments and town coordinates as the
// ride. The native region selector is an equivalent keyboard/touch target.
export function drawPassport(canvas,log,year){
  const roads=new Set(log?.roads);
  const sections=continentRoutes.filter(r=>roads.has(r.id)).flatMap(r=>r.sections);
  drawAtlas(canvas,{sections,visited:new Set(log?.regions),year});
}
function drawAtlas(canvas,plan){
  const c=canvas.getContext("2d");
  if(!c)return;
  c.save();c.translate(canvas.width/2,canvas.height/2);c.lineJoin="round";
  const selected=continentRegions.findIndex(r=>r.id===plan.region);
  const water=c.createRadialGradient(0,0,40,0,0,320);
  water.addColorStop(0,"#09263d");water.addColorStop(.5,"#0f5162");water.addColorStop(1,"#041928");
  c.fillStyle=water;c.fillRect(-canvas.width/2,-canvas.height/2,canvas.width,canvas.height);
  const stroke=(color,width)=>{c.strokeStyle=color;c.lineWidth=width;c.stroke();};
  const line=(a,r)=>c.lineTo(...polar(a,r));
  const fill=color=>{c.fillStyle=color;c.fill();};
  const label=(text,x,y,size,color,maxWidth=240)=>{
    c.fillStyle=color;c.textAlign="center";c.textBaseline="middle";
    c.font="650 "+size+"px system-ui,sans-serif";c.fillText(text,x,y,maxWidth);
  };
  // Bathymetry and relief contours, in blue-green to alpine stone.
  for(let band=-4;band<10;band++){
    c.beginPath();
    for(let j=0;j<=16*48;j++){
      const a=j/48,i=Math.floor(a)%16,t=a%1;
      const coast=contour(i,0,t)[1]*.00245-6;
      const outer=240+7*sin(a*3.81)+14*cos(a*7.3)+6*sin(a*26)+3*sin(a*57);
      line(a,coast+(outer-coast)*band/10);
    }
    c.closePath();stroke("#99dde82c",1);
  }
  const inks={alpine:"#8797a3",coast:"#539688",desert:"#b57848",forest:"#368068",
    hills:"#86965c",fjords:"#6991a0",lakes:"#478f95",plains:"#93974d"};
  for(const [i,sector] of continentRegions.entries()){
    c.beginPath();
    for(let j=0;j<=80;j++){
      const a=i+j/80;
      line(a,241+7*sin(a*PI*1.25)+10*cos(a*PI*2.5)+5*sin(a*26)+3*sin(a*57));
    }
    for(let j=80;j>=0;j--)line(i+j/80,contour(i,0,j/80)[1]*.00245-6);
    c.closePath();
    fill(inks[sector.terrain]);stroke("#c4ffeb57",1);
    const shade=c.createRadialGradient(0,0,140,0,0,245);
    shade.addColorStop(0,"#0e302490");shade.addColorStop(.7,"#0a24397d");shade.addColorStop(1,"#061b3390");
    fill(shade);
    if(plan.visited?.has(sector.id)){fill("#78ffdb6b");stroke("#90ffda",3);}
    else if(i===selected){fill("#ffda783d");stroke("#ffdc90",2);}
    for(let k=0;k<3;k++){
      c.beginPath();
      for(let j=0;j<=128;j++){
        const [a,r]=contour(i,k,j/128);
        line(a,r*.00245);
      }
      if(plan.sections.some(s=>s.id===graph[i][k].id)){
        stroke("#162838",12);stroke("#ffcb76",7);
      }else stroke("#e4f9ff70",2.3);
    }
  }
  for(let i=0;i<16;i++){
    const [x,y]=polar(i+.5,269),active=i===selected||plan.visited?.has(continentRegions[i].id);
    c.beginPath();c.arc(...polar(i,radius*.00245),5,0,2*PI);
    fill("#eaf9ff");stroke("#0b2237",2);
    c.beginPath();c.arc(x,y,21,0,2*PI);
    fill(active?"#a6ffe4":"#0d2738");stroke(active?"#ecfffc":"#5996a7",2);
    label(String(i+1),x,y,26,active?"#042732":"#e6f8ff");
  }
  if(plan.visited){
    label(String(plan.year),0,-52,28,"#a6ffe4");
    label(plan.visited.size+" / "+continentRegions.length,0,0,44,"#ffffff");
    label("REGIONS",0,49,22,"#a6ffe4");
  }else{
    const region=continentRegions[selected];
    label("REGION "+String(selected+1).padStart(2,"0"),0,-49,22,"#a6ffe4");
    label(region.name,0,-2,33,"#ffffff",252);
    label(plan.kind,0,44,25,"#ffdc90",225);
  }
  label("↑ N",292,-243,26,"#9cbdcf");
  c.restore();
}

function drawProfile(canvas,plan){
  const c=canvas.getContext("2d");
  if(!c)return;
  const w=canvas.width,bottom=canvas.height;
  c.clearRect(0,0,w,bottom);c.beginPath();
  const plot=(s,y)=>c.lineTo(w*s/plan.length,bottom-12-(bottom-28)*y/max(100,plan.peak));
  const y0=roads.get(plan.sections[0].id).profile[0].y;
  plot(0,y0);
  for(const section of plan.sections){
    const profile=roads.get(section.id).profile,count=round(600*section.length/plan.length);
    for(let j=0;j<=count;j++){
      const s=j*section.length/count,d=section.dir===1?s:section.length-s;
      let k=1;
      while(k<profile.length-1&&d>profile[k].s)k++;
      plot(section.start+s,elevation(profile,k,d));
    }
  }
  c.strokeStyle="#8effde";c.lineWidth=5;c.lineJoin="round";c.stroke();
  const gradient=c.createLinearGradient(0,0,0,bottom);
  gradient.addColorStop(0,"#5de6c4ab");gradient.addColorStop(1,"#49ccb214");
  c.lineTo(w,bottom);c.lineTo(0,bottom);c.closePath();c.fillStyle=gradient;c.fill();
}
