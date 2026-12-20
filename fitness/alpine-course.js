// Astra. Metres, m/s, radians and fractional gradients.
// Eight linked districts, with shore, hill, expedition and regional roads.
export const PI=Math.PI, TAU=2*PI, span=TAU/8, radius=3410;
export const wrap=(x,m=8)=>((x%m)+m)%m;
export const clamp=(n,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n));
export const mix=(a,b,t)=>a+(b-a)*t;
export const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
export const shore=a=>radius+195*Math.sin(3*a)+85*Math.sin(7*a)+55*Math.cos(4*a);
export const districts=[
  // Shore, summit, setback, mountainside slope, hairpins
  ["Alba Marina","Orchard hills",560,.057,0],
  ["North quay","Passo del Cervo",2650,.133,6],
  ["Heron bay","Monte Lungo",5800,.068,0],
  ["Cypress point","Colle dei Pini",1350,.099,2],
  ["Glass beach","Alta Serra",3900,.158,8],
  ["Bell tower","Meadow ridge",770,.071,0],
  ["Silver cove","Forca Bianca",6700,.082,0],
  ["Old harbour","Falcon crest",2050,.126,4]
];
// Outer roads: name, radial reach, summit, hairpins. Bays head into the
// lake instead. Each pass crosses two ridges separated by a saddle.
export const passes=[
  ["Opal Bay",0,31,0],["Col du Soleil",12300,1284,8],["Ben Torran",10600,995,3],
  ["Crown of Skye",13800,1536,9],["Copper Mesa",9400,834,4],["Sapphire Bay",0,40,0],
  ["Cima Stellare",18500,2278,12],["Passo Aurora",16400,1954,7]
];
// Keep 24 reserved for personal GPX geometry. Each new road is the fourth
// spoke of its district, so the existing edge ids and saved laps stay stable.
export const extensions=[
  null,
  ["Lago di Vela","Italian Lakes","Lakeside villas", -1420,52],
  ["Koppenberg lanes","Flanders","Cobbled classics",13800,156],
  ["Whispering Pines","Black Forest","Forest gravel",16100,883],
  ["Corniche d’Azur","Mediterranean","Coastal climb",-1830,172],
  ["Cley to Blakeney","North Norfolk","Windmills & salt marsh",8780,36],
  ["Col des Neiges","Mont Blanc","Glacier & ski villages",19800,2410],
  ["Valle dei Salti","Lake Garda","Gorges & cascades",-1220,107]
];
// The fourth exit at Harbour belongs to the public island, while edge 24
// remains the private course slot in recordings and on the wire.
export const VOLCANO=32;
export const roadId=(i,pick)=>i===0&&pick===3?VOLCANO:i+8*pick;
export const roadPick=edge=>edge===VOLCANO?3:Math.floor(edge/8);
export const volcano={
  x:-850,z:330,
  pylonOffset:110,
  flows:[[3500,3930],[5920,6420]],
  falls:[3610,3758,3841,6060,6215,6350],
  flowNames:["Lava falls","Ember gorge"],
  bridges:[[225,1910],[11720,14105]],
  tunnel:[7915,9315]
};
export function isLavaPass(s,padding=0){
  return volcano.flows.some(([a,b])=>s>=a-padding&&s<b+padding);
}
// Share the shape of the three underground chambers with the sound mix.
export function chamber(s){
  const [start,end]=volcano.tunnel;
  const f=smooth((Math.min(s-start,end-s)-125)/110),t=(s-start)/(end-start);
  return f*(.626-.374*Math.cos(t*TAU*3))*(.87-.13*Math.cos(t*TAU));
}
export function volcanoBridge(s){
  const [west,east]=volcano.bridges;
  return s>=west[0]&&s<west[1]||s>=east[0]&&s<east[1];
}
export const circuits={
  free:{name:"Free ride",kind:"Choose at junctions",mask:0,start:0},
  ...Object.fromEntries(extensions.slice(1).map(([name,,kind],j)=>["region"+(j+1),
    {name,kind,mask:0,regional:2<<j,start:j+1}])),
  volcano:{name:"Volcano Circuit",kind:"Monte Fiamma · twin bridges & lava tunnel",mask:0,regional:1,start:0},
  coastlands:{name:"Coast to coast",kind:"Lakes, corniche & marshes",mask:0,regional:178,start:5},
  classics:{name:"Stones & pines",kind:"Cobbles to forest gravel",mask:0,regional:12,start:2},
  grandTour:{name:"Seven regions",kind:"Coast to glacier expedition",mask:0,regional:254,start:5},
  ...Object.fromEntries(passes.map(([name,,peak,turns],i)=>["pass"+i,
    {name,kind:turns?peak.toLocaleString("en-GB")+" m summit":"Bay arena",start:i,outer:1<<i,mask:0}])),
  rivieraBay:{name:"Riviera Bay",kind:"Twin harbours · flat sprint",mask:0,outer:33,start:5},
  north:{name:"Northern Highlands",kind:"Mist valleys · two climbs",mask:8,outer:4,start:2},
  solara:{name:"Solara Canyon",kind:"Mesa time trial",mask:32,outer:16,start:4},
  dolomites:{name:"Dolomites",kind:"Limestone towers · technical descent",mask:64,outer:128,start:7},
  crystal:{name:"Crystal Pass",kind:"Glacier traverse",mask:128,outer:64,start:6},
  bays:{name:"Two bays",kind:"Coastal circuit",mask:0,outer:33,start:0},
  divide:{name:"Great Divide",kind:"Four high passes",mask:0,outer:202,start:6},
  riviera:{name:"Riviera coast",kind:"Harbours & orchards",mask:1,start:0},
  skyline:{name:"Neon circuit",kind:"City waterfront",mask:0,start:1},
  moor:{name:"Highland crossing",kind:"Moorland & pine",mask:12,start:2},
  mesa:{name:"Red rock express",kind:"Desert & dunes",mask:32,start:4},
  glacier:{name:"Glacier pass",kind:"Alpine double",mask:192,start:6},
  lake:{name:"Lake Alba",kind:"Flat",mask:0,start:0},
  orchard:{name:"Orchards & meadows",kind:"Rolling",mask:33,start:0},
  cervo:{name:"Passo del Cervo",kind:"Hairpins",mask:2,start:1},
  lungo:{name:"Monte Lungo",kind:"Long climb",mask:4,start:2},
  pines:{name:"Colle dei Pini",kind:"Woodland",mask:8,start:3},
  serra:{name:"Alta Serra",kind:"Steep hairpins",mask:16,start:4},
  bianca:{name:"Forca Bianca",kind:"Endurance",mask:64,start:6},
  falcon:{name:"Falcon crest",kind:"Switchbacks",mask:128,start:7},
  traverse:{name:"Eight summits",kind:"Mountain tour",mask:255,start:0}
};
export function rise(i,d) {
  const [,,height,slope]=districts[i];
  const ramp=Math.min(125,height*.19);
  return d<=0?0:d>=height?slope*(height-ramp):
    slope*(d<ramp?d*d/(2*ramp):d>height-ramp?height-ramp-(height-d)**2/(2*ramp):d-ramp*.5);
}
function highPath(i) {
  const [,,h,,bends]=districts[i], raw=[];
  const add=(u,d)=>{
    const a=(i+u)*span,r=shore(a)+d;
    raw.push([r*Math.sin(a),16+rise(i,d),r*Math.cos(a)]);
  };
  add(0,0);add(.035,9);add(.068,38);
  if (bends) {
    for(let k=0;k<=bends;k++) add(k%2?.437:.105,h*(.1+.75*k/bends));
    add(.33,h*.962);
  } else {
    for(let k=1;k<10;k++) {
      const t=k/10;
      add(.09+.35*t+(.022+.03*t)*Math.sin(t*4*PI),h*t);
    }
  }
  add(.46,h);add(.53,h);
  for(let k=1;k<=7;k++) {
    const t=k/8;
    add(.55+.36*t+.051*Math.sin(t*5*PI),h*(1-t));
  }
  add(.925,38);add(.965,9);add(1,0);
  return roundBends(raw);
}
// A road crew sets out each bend as a spiral, a circular arc and a spiral
// (an Euler spiral or clothoid). Curvature grows in proportion to distance,
// so steering, lean and the chase camera turn in without a jerk, and a
// hairpin holds its tightest radius round the apex. The shape is for a
// unit length and depends only on the deflection, so every client agrees.
const spirals=new Map();
function spiralShape(theta){
  const key=Math.round(theta*1e5);
  if(spirals.has(key))return spirals.get(key);
  // Share of the length held at the minimum radius.
  const f=mix(1,.42,smooth((theta-.6)/2)),plateau=(1-f)/(1+f),ramp=(1-plateau)/2;
  const n=512,xy=[[0,0]];
  let area=0;
  for(let j=0;j<n;j++)area+=Math.min(1,Math.min(j+.5,n-j-.5)/n/ramp)/n;
  let x=0,y=0,h=0;
  for(let j=0;j<n;j++){
    const dh=theta*Math.min(1,Math.min(j+.5,n-j-.5)/n/ramp)/(area*n);
    x+=Math.cos(h+dh/2)/n;y+=Math.sin(h+dh/2)/n;h+=dh;
    xy.push([x,y]);
  }
  // Tangent length per unit length: where the exit tangent meets the entry.
  const g=x-y*Math.cos(theta)/Math.max(Math.sin(theta),.035);
  // Length of the earlier quadratic corner with a unit tangent. Routes keep
  // their surveyed distance: the spiral starts on the leg where needed.
  let quadratic=0;
  for(let j=0,px=0,py=0;j<64;j++){
    const t=(j+1)/64,qx=2*t*(1-t)+t*t*(1+Math.cos(theta)),qy=t*t*Math.sin(theta);
    quadratic+=Math.hypot(qx-px,qy-py);px=qx;py=qy;
  }
  const shape={g,radius:area/theta,xy,theta,quadratic};
  spirals.set(key,shape);
  return shape;
}
// Tangent length and shape for a bend whose legs reach `cut` metres: the
// same distance as the earlier quadratic corner, within the legs' room.
function setOut(theta,cut,room){
  const shape=spiralShape(theta);
  const T=clamp((2-shape.quadratic)*cut/Math.max(1e-6,2-1/shape.g),cut*.25,room),L=T/shape.g;
  return {shape,T,L,radius:L*shape.radius};
}
// The earlier corners: a quadratic from leg to leg. Its length is still the
// surveyed distance of each road (events, records and saved rides use it).
function quadraticBends(raw){
  const pts=[raw[0]], lerp=(a,b,t)=>a.map((v,k)=>mix(v,b[k],t));
  const dist=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
  function line(b) {
    const a=pts.at(-1), n=Math.max(1,Math.ceil(dist(a,b)/5));
    for(let j=1;j<=n;j++) pts.push(lerp(a,b,j/n));
  }
  for (let j=1;j<raw.length-1;j++) {
    const p=raw[j], a=raw[j-1], b=raw[j+1];
    const cut=Math.min(190,dist(p,a)*.42,dist(p,b)*.42);
    const x=lerp(p,a,cut/dist(a,p)), y=lerp(p,b,cut/dist(b,p));
    line(x);
    const count=Math.ceil(cut*.65);
    for(let n=1;n<=count;n++) {
      const t=n/count;
      pts.push(lerp(lerp(x,p,t),lerp(p,y,t),t));
    }
  }
  line(raw.at(-1));
  return pts;
}
function roundBends(raw){
  const pts=[raw[0]], lerp=(a,b,t)=>a.map((v,k)=>mix(v,b[k],t));
  const dist=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
  const bends=[];
  function line(b) {
    const a=pts.at(-1), n=Math.max(1,Math.ceil(dist(a,b)/5));
    for(let j=1;j<=n;j++) pts.push(lerp(a,b,j/n));
  }
  for (let j=1;j<raw.length-1;j++) {
    const p=raw[j], a=raw[j-1], b=raw[j+1];
    const cut=Math.min(190,dist(p,a)*.42,dist(p,b)*.42);
    const ux=(p[0]-a[0])/dist(a,p),uz=(p[2]-a[2])/dist(a,p);
    const vx=(b[0]-p[0])/dist(p,b),vz=(b[2]-p[2])/dist(p,b);
    const theta=Math.abs(Math.atan2(ux*vz-uz*vx,ux*vx+uz*vz));
    if(theta<1e-4||cut<.5){line(p);continue;}
    const side=Math.sign(ux*vz-uz*vx);
    const {shape,T,L,radius}=setOut(theta,cut,Math.min(cut*1.35,dist(p,a)*.48,dist(p,b)*.48));
    const x=lerp(p,a,T/dist(a,p)), y=lerp(p,b,T/dist(b,p));
    line(x);
    // Chords sag no more than about 1.5 cm from the arc.
    const count=Math.max(2,Math.ceil(L/clamp(Math.sqrt(.12*radius),1.5,4))),first=pts.length-1;
    const end=shape.xy.at(-1),n=shape.xy.length-1;
    // Place the exact exit tangent point, spreading any rounding evenly.
    const ex=[x[0]+(ux*end[0]-uz*side*end[1])*L,x[2]+(uz*end[0]+ux*side*end[1])*L];
    const err=[y[0]-ex[0],y[2]-ex[1]];
    for(let k=1;k<=count;k++){
      const t=k/count,f=t*n,i=Math.min(n-1,Math.floor(f)),w=f-i;
      const lx=mix(shape.xy[i][0],shape.xy[i+1][0],w),ly=mix(shape.xy[i][1],shape.xy[i+1][1],w);
      pts.push([x[0]+(ux*lx-uz*side*ly)*L+err[0]*t,mix(x[1],y[1],t),x[2]+(uz*lx+ux*side*ly)*L+err[1]*t]);
    }
    // The earlier corner's height by distance: a quadratic over the same span.
    const xo=lerp(p,a,cut/dist(a,p)),yo=lerp(p,b,cut/dist(b,p)),profile=[[0,xo[1]]];
    for(let k=1,last=xo;k<=64;k++){
      const t=k/64,q=lerp(lerp(xo,p,t),lerp(p,yo,t),t);
      profile.push([profile.at(-1)[0]+dist(last,q),q[1]]);last=q;
    }
    bends.push({first,last:pts.length-1,theta,lead:cut-T,profile,
      ga:(p[1]-a[1])/dist(a,p),gb:(b[1]-p[1])/dist(p,b)});
  }
  line(raw.at(-1));
  easeGrades(pts,bends).reference=quadraticBends(raw);
  return pts;
}
// Each bend has its own window. Within it the height gained is unchanged,
// so a pass keeps its summit and total climb. A hairpin's apex is eased,
// as on a real pass, and the difference is taken up along the approach
// and exit. The grade then blends smoothly into and out of every bend.
function easeGrades(pts,bends){
  const n=pts.length,s=new Float64Array(n);
  for(let j=1;j<n;j++)s[j]=s[j-1]+Math.hypot(pts[j][0]-pts[j-1][0],pts[j][2]-pts[j-1][2]);
  // Heights follow the earlier corners by distance, so climbs, crests and
  // the steepest ramps are unchanged by the new plan shape.
  for(const {first,last,lead,profile,ga,gb} of bends){
    const L=profile.at(-1)[0],start=s[first]-lead,span=s[last]-s[first]+2*lead;
    const k=span>L*.5?L/span:1;
    const height=u=>{
      if(u<=0)return profile[0][1]+u*ga;
      if(u>=L)return profile.at(-1)[1]+(u-L)*gb;
      let i=1;while(profile[i][0]<u)i++;
      const [u0,y0]=profile[i-1],[u1,y1]=profile[i];
      return mix(y0,y1,(u-u0)/Math.max(1e-9,u1-u0));
    };
    let j=first;while(j>0&&s[j-1]>=Math.min(start,s[first]))j--;
    for(;j<n&&s[j]<=Math.max(start+span,s[last]);j++)pts[j][1]=height((s[j]-start)*k);
  }
  bends.forEach((bend,k)=>{
    const s0=s[bend.first],s1=s[bend.last];
    const before=k?s[bends[k-1].last]:0,after=k<bends.length-1?s[bends[k+1].first]:s[n-1];
    const lead=Math.min(70,(s0-before)*.5),trail=Math.min(70,(after-s1)*.5);
    if(s1-s0<1)return;
    let i0=bend.first,i1=bend.last;
    while(i0>0&&s[i0-1]>=s0-lead)i0--;
    while(i1<n-1&&s[i1+1]<=s1+trail)i1++;
    const lo=s[i0],hi=s[i1];
    const hairpin=.42*smooth((bend.theta-1.9)/.6);
    const dy=[],len=[],mid=[];
    for(let j=i0+1;j<=i1;j++){dy.push(pts[j][1]-pts[j-1][1]);len.push(s[j]-s[j-1]);mid.push((s[j]+s[j-1])/2);}
    const total=dy.reduce((a,b)=>a+b,0);
    // Leave crests and dips alone: easing them would lower a summit.
    if(dy.some(d=>d*total<-1e-9)||Math.abs(total)<1e-6)return;
    const core=x=>x<=s0||x>=s1?0:Math.sin(PI*(x-s0)/(s1-s0))**2;
    const approach=x=>x<lo||x>hi?0:x<s0?Math.sin(PI*(x-lo)/Math.max(1e-6,s0-lo))**2:x>s1?Math.sin(PI*(x-s1)/Math.max(1e-6,hi-s1))**2:0;
    // Ease the apex, then smooth the grade over about 16 m.
    let removed=0,room=0;
    const g=dy.map((d,j)=>{const r=d*hairpin*core(mid[j]);removed+=r;room+=approach(mid[j])*len[j];return d-r;});
    if(room>1e-6)g.forEach((_,j)=>{g[j]+=removed*approach(mid[j])*len[j]/room;});
    const grade=g.map((d,j)=>d/len[j]),smoothed=grade.map((_,j)=>{
      let w=0,v=0;
      for(let q=j;q>=0&&mid[j]-mid[q]<16;q--){const c=(1-(mid[j]-mid[q])/16)*len[q];w+=c;v+=c*grade[q];}
      for(let q=j+1;q<grade.length&&mid[q]-mid[j]<16;q++){const c=(1-(mid[q]-mid[j])/16)*len[q];w+=c;v+=c*grade[q];}
      return v/w;
    });
    // Keep the window's ends exactly where they were.
    let sum=0,weight=0;
    smoothed.forEach((v,j)=>{sum+=v*len[j];weight+=len[j]*Math.sin(PI*(mid[j]-lo)/Math.max(1e-6,hi-lo))**2;});
    let y=pts[i0][1];
    for(let j=0;j<dy.length;j++){
      const w=len[j]*Math.sin(PI*(mid[j]-lo)/Math.max(1e-6,hi-lo))**2;
      y+=smoothed[j]*len[j]+(weight>1e-9?(total-sum)*w/weight:0);
      pts[i0+j+1][1]=j===dy.length-1?pts[i1][1]:y;
    }
  });
  return pts;
}
function outerPath(i){
  const [,radius,peak,bends]=passes[i],raw=[];
  function add(u,d,alt){
    const a=(i+u)*span,r=shore(a)+d;
    raw.push([r*Math.sin(a),alt,r*Math.cos(a)]);
  }
  add(0,0,16);
  if(!radius){
    for(let j=1;j<36;j++){
      const t=j/36,arc=Math.sin(t*PI)**2;
      add(t,-arc*(600+150*Math.sin(t*PI*5)),16+arc*(peak-16));
    }
  }else{
    // Stay outside the old switchbacks until clear of the inner summit.
    const h=peak-16,turn=Math.max(.46,(districts[i][2]+540)/radius);
    add(.013,39,17);
    for(let j=1;j<=16;j++){
      const fraction=j/16;
      const d=turn*fraction;
      add(.042+.025*Math.sin(fraction*7*PI),radius*d,16+h*d*.76);
    }
    for(let j=1;j<=bends;j++){
      const f=j/bends;
      add(.09+(j%2?.123:.008)+.07*f,radius*mix(turn,.945,f),16+h*mix(turn*.76,.84,f));
    }
    add(.33,radius*.965,16+h*.86);
    add(.426,radius*.87,16+h*.775);
    add(.545,radius,peak);add(.59,radius*.986,peak-2);
    add(.683,radius*.924,16+h*.89);
    for(let j=1;j<=18;j++){
      const f=j/18,d=.92*(1-f*.985);
      const x=mix(.72,.96,smooth(f/(1-turn)))+.027*Math.sin(f*9*PI);
      add(x,radius*d,16+h*d*.96);
    }
    add(.987,39,17);
  }
  add(1,0,16);
  return roundBends(raw);
}
function regionalPath(i){
  const [,,,reach,peak]=extensions[i],raw=[];
  function add(u,d,y){
    const a=(i+u)*span,r=shore(a)+d;
    raw.push([r*Math.sin(a),y,r*Math.cos(a)]);
  }
  add(0,0,16);
  if(reach<0){
    // Scalloped headlands inside the lake, below the original shore road.
    for(let j=1;j<48;j++){
      const t=j/48,arc=Math.sin(PI*t)**1.35;
      add(t,reach*arc*(.93+.09*Math.cos(8*PI*t)),16+(peak-16)*arc*(.97+.03*Math.cos(6*PI*t)));
    }
  }else if(i===5){
    // A low causeway sweeps past the village, through farmland and along
    // the exposed seaward side of the marsh. No high passes in this sector.
    for(let j=1;j<84;j++){
      const t=j/84,d=Math.sin(t*PI);
      add(t+.009*Math.sin(14*t*PI)*d,reach*d*(.99+.018*Math.cos(t*PI*8)),
        16+(peak-16)*d*(.18+.53*Math.sin(t*PI*8)+.14*Math.sin(t*PI*18)));
    }
  }else{
    // Skirt the two sides of the previous expedition, then traverse the
    // higher ridge. Follow the adjacent contours back to the same lake.
    const arc=(t,wave)=>i===6?.008+.003*wave:.0025+.0007*wave+.006*smooth((t-.44)/.25);
    const contour=(d,alt,back)=>{
      // The two northbound valleys share the low approach before they
      // diverge. Keep the outer slopes below the older descent road.
      const distance=d*reach;
      const low=i===3&&!back || i===2&&back;
      if(i!==6)return mix(16+.077*distance,low?mix(16+distance*.009,alt,smooth((d-.38)/.56)):alt,smooth((distance-940)/1870));
      return mix(16+d*reach*(back?.116:.094),alt,smooth((d-.44)/.46));
    };
    add(.006,18,16.3);
    for(let j=1;j<46;j++){
      const t=j/46,d=t*.978;
      const wave=Math.sin(PI*d);
      const height=(peak-16)*d+wave*(i===2?43:65)*Math.sin(7*PI*d);
      add(arc(t,Math.sin(11*PI*t))+.062*smooth((t-.68)/.31),reach*d,contour(d,16+height,false));
    }
    for(let j=0;j<=32;j++){
      const t=j/32,f=Math.sin(PI*t);
      add(.082+.836*t+.024*Math.sin(12*PI*t)*f,reach*(.98+.018*f+.029*Math.sin(8*PI*t)),
        peak-(1-f)*(peak-16)*.026+Math.sin(6*PI*t)*(i===2?24:36));
    }
    for(let j=45;j>0;j--){
      const t=j/46,d=t*.978;
      add(1-arc(t,Math.cos(13*PI*t))-.062*smooth((t-.68)/.31),reach*d,
        contour(d,16+(peak-16)*d+Math.sin(PI*d)*(i===2?38:52)*Math.sin(10*PI*d),true));
    }
    add(.994,18,16.3);
  }
  add(1,0,16);
  const line=roundBends(raw);
  // Bound the grade after rounding each bend. Shorter inside arcs would
  // otherwise turn a gentle climb into a near-vertical training spike.
  const maxGrade=[0,.06,.095,.105,.135,.04,.155,.095][i];
  for(const pts of [line,line.reference])for(const step of [1,-1]){
    for(let k=step===1?1:pts.length-2;pts[k];k+=step){
      const p=pts[k],q=pts[k-step];
      p[1]=Math.min(p[1],q[1]+maxGrade*Math.hypot(p[0]-q[0],p[2]-q[2]));
    }
  }
  return line;
}
// Metres east, elevation, metres south. The crossing leaves the Harbour
// between the Garda and Opal roads. The north rim climbs to the bore, then
// a sweeping left brings riders back round the south flank to North quay.
function islandPath(){
  const {x,y,z}=roads[0].points.at(-1);
  return roundBends([
    [0,16,shore(0)],[56,17,3432],[62,18,3316],[12,22,3090],[-114,29,2580],[-324,26,1730],
    [-395,29,1550],[-567,35,1460],[-807,47,1438],[-997,53,1500],
    [-1264,61,1420],[-1470,70,1240],[-1690,78,1180],[-1840,87,984],
    [-1878,92,769],[-2025,103,606],[-2062,110,360],[-1984,114,190],
    [-2014,119,-40],[-1855,128,-256],[-1620,137,-359],[-1508,141,-546],
    [-1286,149,-645],[-1112,158,-782],[-880,167,-787],[-675,171,-686],
    [-466,177,-713],[-207,187,-590],[-86,197,-382],[121,205,-238],
    [191,209,-94],[139,212,48],[-55,213,117],
    [-1550,193,518],[-1636,190,568],[-1668,185,692],[-1550,179,849],
    [-1382,172,859],[-1190,160,1027],[-1020,153,1130],[-836,144,1087],
    [-596,133,1143],[-357,119,1065],[-182,110,916],[44,98,882],
    [298,85,961],[513,73,1125],[724,59,1274],[954,45,1416],
    [1246,34,1600],[1960,27,2050],[2185,22,2220],[2335,18,2412],[x,y,z]
  ]);
}
function lakePath(i) {
  return Array.from({length:601},(_,k)=>{
    const t=k/600,a=(i+t)*span;
    const r=shore(a)-Math.sin(t*PI)**2*(24+30*Math.sin(5*PI*t)+10*Math.sin(13*PI*t));
    return [r*Math.sin(a),16,r*Math.cos(a)];
  });
}
export const regions=["Riviera","Metropolis","Highlands","Highlands","Red desert","Riviera","Alps","Alps"];
export const region=edge=>edge===VOLCANO?"Monte Fiamma":edge>24?extensions[edge-24][1]:edge===16||edge===21?"Riviera Bay":edge===18||edge===19?"Northern Highlands":edge===20?"Solara":edge===22?"Crystal Pass":edge===23?"Dolomites":edge===17||edge===IMPORTED?"High Alps":regions[edge%8];
function road(id,raw=id<8?lakePath(id):highPath(id%8),name=districts[id%8][Number(id>=8)]) {
  let length=0,gain=0,peak=-Infinity,climb=0,up=0,down=0;
  const points=raw.map(([x,y,z],k)=>{
    const last=raw[k-1]||raw[k], next=raw[k+1]||raw[k];
    const dy=y-last[1];
    let dx=next[0]-last[0],dz=next[2]-last[2];
    if(Math.hypot(dx,dz)<.001){dx=x-last[0];dz=z-last[2];}
    const l=Math.hypot(dx,dz)||1;
    const grade=clamp((next[1]-last[1])/l,-.35,.35);
    length+=Math.hypot(x-last[0],dy,z-last[2]);
    gain+=Math.max(0,dy);
    if(y>peak){peak=y;climb=length;}
    up=Math.max(up,grade);down=Math.max(down,-grade);
    return {x,y,z,fx:dx/l,fz:dz/l,s:length,grade};
  });
  // Chainage keeps each road's surveyed distance. The spirals differ from
  // it by at most a few metres per kilometre, spread evenly along the road.
  if(raw.reference){
    let surveyed=0;
    raw.reference.forEach((p,k)=>{const q=raw.reference[k-1]||p;surveyed+=Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]);});
    const scale=surveyed/length;
    for(const p of points)p.s*=scale;
    length=surveyed;climb*=scale;
  }
  // Signed curvature in radians per metre. Propagate the cornering limit
  // backwards along each approach so braking starts before a tight switchback.
  for(let j=0;j<points.length;j++){
    const p=points[j],a=points[Math.max(0,j-1)],b=points[Math.min(points.length-1,j+1)];
    p.bend=(a.fx*b.fz-a.fz*b.fx)/(b.s-a.s);
    p.forward=p.reverse=Math.min(32,Math.sqrt(4.3/Math.abs(p.bend)));
  }
  // Superelevation: the outside of a bend is raised, easing in and out
  // over the approach. The ends stay level where roads share a junction.
  let from=0,to=0,sum=0;
  for(const p of points){
    while(to<points.length&&points[to].s<p.s+24)sum+=points[to++].bend;
    while(points[from].s<p.s-24)sum-=points[from++].bend;
    const k=sum/(to-from),tight=Math.abs(k);
    const level=clamp((Math.min(p.s,length-p.s)-300)/90);
    p.bank=-Math.sign(k)*(.07*clamp(tight/.012)+.025*clamp((tight-.02)/.04))*level*level*(3-2*level);
    // Tight bends are widened on the inside, as on a mountain pass, in
    // metres beyond the usual 4.5 m half width. Positive is to the right.
    p.widen=Math.sign(k)*Math.min(1.3,Math.max(0,(tight-.014)*36))*level*level*(3-2*level);
  }
  for(const [key,step] of [["forward",-1],["reverse",1]]){
    for(let j=step>0?1:points.length-2;points[j];j+=step){
      const p=points[j],q=points[j-step];
      p[key]=Math.min(p[key],Math.sqrt(q[key]**2+4.4*Math.abs(q.s-p.s)));
    }
  }
  return {id,name,length,gain,peak,climb,up,down,points};
}
export const roads=Array.from({length:16},(_,i)=>road(i));
passes.forEach(([name],i)=>roads.push(road(16+i,outerPath(i),name)));
// Course geometry is loaded once in the recorder and each rendering worker.
// A frame carries only an edge and chainage, never an entire track.
export const IMPORTED=24;
for(let i=1;i<extensions.length;i++)roads[24+i]=road(24+i,regionalPath(i),extensions[i][0]);
roads[VOLCANO]=road(VOLCANO,islandPath(),"Monte Fiamma");
export const publicRoads=roads.filter(Boolean);
// Earth loops meet at one surveyed road junction. Keep both paths on the
// same imported centreline so the renderer, recovery and replay use the
// same edge and chainage. A branch changes position only at the shared node.
function earthExits(r,source){
  const {indices,id,names}=source.earth.fork;
  const [a,b]=indices,pts=r.points;
  if(!Number.isInteger(a)||!Number.isInteger(b)||!(a>0&&b>a&&b<pts.length-1)||
    pts[a].x!==pts[b].x||pts[a].z!==pts[b].z||pts[a].y!==pts[b].y)
    throw Error("Reopen this region to load its road junction.");
  const loop=(start,end,dir,name)=>{
    let length=0,gain=0,grade=0;
    for(let j=start;j!==end;){
      const p=pts[j];
      j+=dir;
      if(j<0)j=pts.length-2;
      if(j>=pts.length)j=1;
      const q=pts[j];
      length+=Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z);
      gain+=Math.max(0,q.y-p.y);
      grade=Math.max(grade,dir*q.grade);
    }
    if(length<300)throw Error("Choose a longer Earth route.");
    return {name,length,gain,grade,s:pts[start].s};
  };
  function exits([u,v],dir,id){
    const options=[loop(u,v,dir,names[0]),loop(v,u,dir,names[1])];
    // Signed bearings relative to each approach, in east/south axes.
    const angles=[u,v].map(i=>{
      const x=pts[i].x-pts[i-dir].x,z=pts[i].z-pts[i-dir].z;
      return [u,v].map(j=>{
        const dx=pts[j+dir].x-pts[j].x,dz=pts[j+dir].z-pts[j].z;
        return Math.atan2(x*dz-z*dx,x*dx+z*dz);
      });
    });
    return {id,options,angles};
  }
  return [exits([a,b],1,id),exits([b,a],-1,id+1)];
}
export function earthJunction(st){
  const r=st.edge===IMPORTED&&roads[IMPORTED];
  if(!r?.exits)return null;
  const {id,options,angles}=r.exits[st.dir===1?0:1];
  const d=options.map(q=>Math.abs(q.s-st.s)<1e-6?r.length:wrap((q.s-st.s)*st.dir,r.length));
  const i=d[0]<d[1]?0:1;
  return {id,options,distance:d[i],angles:angles[i],pick:st.pick===0||st.pick===1?st.pick:i};
}
const earthChoiceRange=250;
export function applyEarthChoice(st,id,pick){
  const next=earthJunction(st);
  if(!next||next.id!==id||next.distance>earthChoiceRange||(pick!==0&&pick!==1))return false;
  st.pick=pick;
  return true;
}
export function installCourse(source){
  if(!source){delete roads[IMPORTED];delete circuits.imported;return;}
  const r=road(IMPORTED,source.line,source.name);
  r.source=source;
  r.drop=r.gain+r.points[0].y-r.points.at(-1).y;
  if(source.earth?.fork){
    // Arms of the surveyed junction meet level, as the built-in ends do.
    for(const i of source.earth.fork.indices)for(const p of r.points){
      const level=clamp((Math.abs(p.s-r.points[i].s)-300)/90);
      p.bank*=level*level*(3-2*level);
      p.widen*=level*level*(3-2*level);
    }
  }
  if(source.earth?.fork)r.exits=earthExits(r,source);
  roads[IMPORTED]=r;
  circuits.imported={name:source.name,kind:source.flat?"No elevation · flat":source.kind};
  return r;
}
// Integrate local east/north displacements to handle the date line. Strip
// timestamp, place, device and biometric data before building the course.
// Hold just the active track's geometry in memory for the optional extension.
// The private join never enters a draft, offline save, presence or Companion.
const courseCoords=new WeakMap();
export const canExtendCourse=course=>courseCoords.has(course);
const joinRadius=35;
// Return only the public road, rotated to its nearest point. Test segments
// rather than vertices so long straight sections remain easy to join.
export function connectingLoop(course,loop){
  const end=courseCoords.get(course)?.at(-1);
  if(!end||loop.length<3)return null;
  const [lon,lat]=end,dx=111195*Math.cos(lat*PI/180);
  // The bundled loops stay within a few kilometres of their junction.
  if(Math.abs(loop[0][1]-lat)>.5||Math.abs(loop[0][0]-lon)>1)return null;
  let best=null;
  for(let i=1;i<loop.length;i++){
    const a=loop[i-1],b=loop[i];
    const x=(a[0]-lon)*dx,z=(a[1]-lat)*111195;
    const vx=(b[0]-a[0])*dx,vz=(b[1]-a[1])*111195;
    const t=clamp(-(x*vx+z*vz)/(vx*vx+vz*vz||1));
    const d=Math.hypot(x+t*vx,z+t*vz);
    if(d<=joinRadius&&(!best||d<best.d))best={i,d,point:a.map((v,k)=>mix(v,b[k],t))};
  }
  if(!best)return null;
  const {i,point}=best;
  return [point,...loop.slice(i),...loop.slice(1,i),point];
}
export async function extendCourse(course,extra){
  const first=courseCoords.get(course);
  if(!first||!Array.isArray(extra)||extra.length<2)throw Error("Choose two connecting tracks.");
  const [lon,lat]=first.at(-1);
  const distance=([x,y])=>111195*Math.hypot((wrap(x-lon+180,360)-180)*Math.cos(lat*PI/180),y-lat);
  const a=distance(extra[0]),b=distance(extra.at(-1));
  if(!(Math.min(a,b)<=joinRadius))throw Error("Choose a GPX that meets this road within 35 m.");
  let tail=b<a?extra.slice().reverse():extra;
  // GPS and DEM readings can use different altitude references. Preserve
  // the new profile while removing a step where recordings meet.
  const h=first.at(-1)[2],k=tail[0][2];
  if(Number.isFinite(h)&&Number.isFinite(k)&&Math.abs(h-k)>Math.max(2,Math.min(a,b)*.18))
    tail=tail.map(([x,y,v])=>[x,y,Number.isFinite(v)?v+h-k:null]);
  const next=await projectCourse(first.concat(tail),course.name,"Extended ride");
  if(course.surface)next.surface=course.surface;
  return next;
}
export async function projectCourse(coords,name,kind="GPX"){
  if(!Array.isArray(coords)||coords.length<2||coords.length>150000)
    throw Error("Choose an outdoor ride with a continuous GPS track.");
  const way=[];
  let prev,dist=0,x=0,z=0;
  for(const point of coords){
    const [lon,lat,ele]=point;
    if(!Number.isFinite(lon)||!Number.isFinite(lat)||Math.abs(lat)>90||Math.abs(lon)>180)
      throw Error("Invalid GPS coordinates.");
    if(prev){
      const dx=wrap(lon-prev[0]+180,360)-180;
      const east=dx*111195*Math.cos((lat+prev[1])*PI/360),south=(prev[1]-lat)*111195;
      const d=Math.hypot(east,south);
      if(d<1)continue;
      if(d>2501)throw Error("This track has a gap over 2.5 km.");
      x+=east;z+=south;dist+=d;
    }
    prev=point;
    way.push([x,Number.isFinite(ele)&&ele>=-500&&ele<=10000?ele:null,z,dist]);
  }
  if(dist<99.5||dist>500500)throw Error("Choose a route between 100 m and 500 km.");
  // Interpolate missing heights, then resample at about five metres. The
  // symmetric smoothing kernel removes GPS jitter without moving endpoints.
  let last=-1;
  for(let j=0;j<way.length;j++)if(way[j][1]!=null){
    for(let k=last+1;k<j;k++)way[k][1]=last<0?way[j][1]:
      mix(way[last][1],way[j][1],(way[k][3]-way[last][3])/(way[j][3]-way[last][3]));
    last=j;
  }
  for(let j=last+1;j<way.length;j++)way[j][1]=last<0?0:way[last][1];
  const n=Math.ceil(dist/5),samples=[];
  for(let j=0,k=1;j<=n;j++){
    const d=dist*j/n;
    while(k<way.length-1&&way[k][3]<d)k++;
    const a=way[k-1],b=way[k],t=(d-a[3])/(b[3]-a[3]);
    samples.push([0,1,2].map(axis=>mix(a[axis],b[axis],t)));
  }
  const line=[];
  for(let i=0;i<=n;i++){
    const p=samples[i].map((v,k)=>{
      if(!i||i===n)return v;
      const q=k===1?Math.min(i,n-i,2):1;
      return Math.round((v*.5+.25*(samples[i-q][k]+samples[i+q][k]))*100)/100;
    });
    const prior=line.at(-1);
    if(prior && Math.hypot(prior[0]-p[0],prior[2]-p[2])<.2)continue;
    line.push(p);
  }
  if(line.length<2)throw Error("No usable road on this course.");
  if(!globalThis.crypto?.subtle)throw Error("Open Fitness over HTTPS to ride a private course.");
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(line)));
  const code=Array.from(new Uint8Array(digest).slice(0,16),v=>v.toString(16).padStart(2,"0")).join("");
  const result={name:(name||"My route").slice(0,72),kind,line,flat:last<0,code,
    // Only used by the optional start forecast. Never part of presence.
    place:coords[0].slice(0,2).map(v=>Math.round(v*100)/100)};
  courseCoords.set(result,coords.map(point=>point.slice(0,3)));
  return result;
}
export const branch=(c,i)=>c.regional>>i&1?3:c.outer>>i&1?2:c.mask>>i&1;
export function plan(name,dir=1) {
  if(name==="imported"){
    const r=roads[IMPORTED];
    return {list:[r],length:r.length,gain:dir>0?r.gain:r.drop,steepest:dir>0?r.up:r.down,
      climb:dir>0?r.climb:r.length-r.climb,turns:0};
  }
  const c=circuits[name], list=districts.map((_,j)=>{
    const i=wrap(c.start+dir*j);
    return roads[roadId(i,branch(c,i))];
  });
  const summit=list[0];
  return {list,length:list.reduce((s,r)=>s+r.length,0),gain:list.reduce((s,r)=>s+r.gain,0),
    steepest:Math.max(...list.map(r=>dir>0?r.up:r.down)),climb:dir>0?summit.climb:summit.length-summit.climb,turns:districts[c.start][4]};
}
export function spawn(name,dir=1) {
  const c=circuits[name];
  const edge=name==="free"?wrap(c.start-dir):plan(name,dir).list[0].id;
  const inset=name==="free"?125:roads[edge].length;
  return {name,edge,s:dir>0?roads[edge].length-inset:inset,dir,speed:0,ascent:0,pick:null};
}
export const left=state=>state.dir>0?roads[state.edge].length-state.s:state.s;
export function fork(state) {
  if(state.edge===IMPORTED)return {i:IMPORTED,choice:earthJunction(state)?.pick??0,flat:roads[IMPORTED],high:roads[IMPORTED]};
  const i=wrap(state.edge+state.dir);
  const options=[roads[i],roads[i+8],roads[i+16]];
  options.push(roads[roadId(i,3)]);
  const choice=options[state.pick]?state.pick:branch(circuits[state.name],i);
  return {i,choice,flat:options[0],high:options[1],options};
}

// East and south are positive in world space. Sample chords on both sides
// of the stop line, since some exits start on the very same tangent.
// Public bearings are fixed for the lifetime of this road graph. Earth has
// two possible approaches to a single junction, so use its current sample.
const bearings=new Map();
export function turnBearing(st,pick){
  const {edge,dir}=st;
  if(!Number.isInteger(pick)||pick<0||pick>3||(dir!==1&&dir!==-1))return null;
  if(edge===IMPORTED)return earthJunction(st)?.angles[pick]??null;
  const path=roads[edge],next=roadId(wrap(edge+dir),pick);
  if(!path||next===IMPORTED||!roads[next])return null;
  const key=dir*(4*edge+pick+1);
  if(bearings.has(key))return bearings.get(key);
  const a=at({edge,dir,s:dir>0?path.length-35:35}),p=dir>0?path.points.at(-1):path.points[0];
  const b=at({edge:next,dir,s:dir>0?55:roads[next].length-55});
  const x=p.x-a.x,z=p.z-a.z,u=b.x-p.x,v=b.z-p.z;
  const angle=Math.atan2(x*v-z*u,x*u+z*v);
  bearings.set(key,angle);
  return angle;
}
export function turnHint(angle){
  if(!Number.isFinite(angle))return "";
  const side=angle<0?"left":"right",a=Math.abs(angle);
  if(a<.17)return "Straight";
  if(a<.55)return "Bear "+side;
  if(a>2.1)return "Sharp "+side;
  return angle<0?"Left":"Right";
}
// Spread close arrowheads in a small icon without ever sending a rider
// left for a right turn. Only the exit closest to the road axis can be
// straight, and only within 6 degrees of the approach.
export function turnAngles(bearings){
  const result=bearings.slice();
  const order=bearings.map((_,i)=>i).sort((i,j)=>Math.abs(bearings[i])-Math.abs(bearings[j]));
  const left=order.filter(i=>bearings[i]<0),right=order.filter(i=>bearings[i]>=0);
  const straight=Math.abs(bearings[order[0]])<=PI/30?order[0]:-1;
  for(const side of [left,right]){
    let prior=straight<0?0:.20;
    side.forEach((i,k)=>{
      if(i===straight){result[i]=0;return;}
      const a=Math.abs(bearings[i]);
      prior=Math.min(2.86-.39*(side.length-k-1),Math.max(a,prior+.39));
      result[i]=side===left?-prior:prior;
    });
  }
  return result;
}
// Signed metres along a shared road. Riders on separate switchbacks can
// look close across a valley, so only bridge a fork when their paths agree.
export function roadGap(st,other){
  if(st.dir!==other.dir)return null;
  if(st.edge===IMPORTED&&other.edge===IMPORTED&&roads[IMPORTED]?.source.loop){
    const length=roads[IMPORTED].length;
    let gap=wrap((other.s-st.s)*st.dir+length/2,length)-length/2;
    // Use the selected exit as soon as steering opens. Measuring around
    // the whole figure eight until the last 100 m drops friends from
    // Companion and voice even when they are just across the junction.
    for(const [behind,ahead,sign] of [[st,other,1],[other,st,-1]]){
      const j=earthJunction(behind);
      if(!j||j.distance>earthChoiceRange)continue;
      // Match travel's arrival tolerance. Loop wrapping can round the
      // gap just below the fork even when the lead has taken an exit.
      const delta=(ahead.s-j.options[j.pick].s)*st.dir;
      const after=Math.abs(delta)<1e-6?0:wrap(delta,length);
      if(gap*sign+1e-6>=j.distance||j.distance+after<Math.abs(gap))gap=sign*(j.distance+after);
    }
    return gap;
  }
  if(st.edge===other.edge)return (other.s-st.s)*st.dir;
  const nextEdge=r=>{
    const {i,choice}=fork(r);
    return roadId(i,choice);
  };
  const travelled=r=>roads[r.edge].length-left(r);
  if(nextEdge(st)===other.edge)return left(st)+travelled(other);
  if(nextEdge(other)===st.edge)return -left(other)-travelled(st);
  return null;
}

// For display and sound only. Project an approaching cyclist onto our
// direction to measure along the chosen exit, including a loop seam.
// Their own turn choice faces the other way. Never give this gap to drafting.
export function roadViewGap(st,other){
  if(!other.ambient||other.dir===st.dir)return roadGap(st,other);
  if(other.dir!==-st.dir)return null;
  return roadGap(st,{edge:other.edge,s:other.s,dir:st.dir,name:other.name});
}

export function travel(st,metres) {
  if(st.edge===IMPORTED&&roads[IMPORTED].source.loop){
    const r=roads[IMPORTED],next=r.exits&&metres>0&&earthJunction(st);
    // Match earthJunction's arrival tolerance. A rounded-down step must
    // apply the selected turn before the hub is treated as already passed.
    if(next&&next.distance<=metres+1e-6){
      st.s=next.options[next.pick].s;
      st.pick=null;
      metres=Math.max(0,metres-next.distance);
    }
    st.s+=st.dir*metres;
    if(st.s<0||st.s>r.length)st.s=wrap(st.s,r.length);
    return st;
  }
  st.s+=st.dir*metres;
  while(left(st)<0) {
    if(st.edge===IMPORTED){
      const overshoot=-left(st);
      st.dir*=-1;
      st.s=st.dir===1?overshoot:roads[IMPORTED].length-overshoot;
      st.turns=(st.turns||0)+1;
      continue;
    }
    const extra=-left(st), {i,choice}=fork(st);
    st.edge=roadId(i,choice);
    st.s=st.dir>0?extra:roads[st.edge].length-extra;
    st.pick=null;
  }
  return st;
}
export function at(st) {
  const pts=roads[st.edge].points;
  let a=0,b=pts.length-1;
  while(b-a>1){const k=(a+b)>>1;if(pts[k].s<=st.s)a=k;else b=k;}
  const p=pts[a],q=pts[b],t=clamp((st.s-p.s)/(q.s-p.s));
  const v=k=>mix(p[k],q[k],t);
  let limit=v(st.dir>0?"forward":"reverse");
  if(st.edge===IMPORTED){
    const r=roads[IMPORTED];
    if(!r.source.loop)limit=Math.min(limit,Math.sqrt(2+4.4*left(st)));
    else if(r.exits&&st.pick!=null){
      // The precomputed line goes straight through the crossing. Brake for
      // a selected side road using the same grip and deceleration budget.
      const next=earthJunction(st),angle=Math.abs(next.angles[next.pick]);
      if(angle>.56)limit=Math.min(limit,Math.sqrt(4.3*12/angle+4.4*next.distance));
    }
  }
  return {x:v("x"),y:v("y"),z:v("z"),fx:v("fx")*st.dir,fz:v("fz")*st.dir,grade:v("grade")*st.dir,
    bend:v("bend")*st.dir,bank:v("bank")*st.dir,widen:v("widen")*st.dir,limit};
}
// A bounded local-only elevation strip for the Mac dashboard, including the
// selected exit. Two digits per sample and a 25 m minimum range for flats.
export function dashboardProfile(st) {
  const probe={...st},ys=[];
  for(let i=0;i<=32;i++){
    ys.push(at(probe).y);
    if(i<32)travel(probe,25);
  }
  const base=Math.min(...ys),range=Math.max(25,Math.max(...ys)-base);
  return ys.map(y=>String(Math.round((y-base)*99/range)).padStart(2,"0")).join("");
}
// Frame drag offsets in m² relative to a road bike.
export const bikes=[
  {name:"Road",mass:9,drag:0,roll:1},
  {name:"Aero",mass:8.5,drag:-.009,roll:1},
  {name:"Climbing",mass:7,drag:.003,roll:.99},
  {name:"Time trial",mass:10,drag:-.019,roll:1},
  {name:"Gravel",mass:11,drag:.008,roll:1.18},
  {name:"Aurora",mass:7.4,drag:-.006,roll:1},
  {name:"Endurance",mass:9.5,drag:.005,roll:1.025}
];
// Compact fixed palette IDs are the only appearance values sent to friends.
export const kitSizes=[10,6,8,7,10,6,3,3];
export function outfit(value){
  return kitSizes.map((limit,i)=>Number.isInteger(value?.[i])&&value[i]>=0&&value[i]<limit?value[i]:0);
}
// A build is local. Keep it separate from the small public outfit palette.
// Gears run easiest to hardest, in the same order as the virtual shifters.
export const partChoices={
  size:[48,50,52,54,56,58,60], stem:[80,90,100,110,120,130],
  crank:[160,165,170,172.5,175], width:[25,28,30,32,35,38,42],
  ring:[38,40,42,46,48,50,52,54,56], material:[0,1,2],
  cassettes:[
    [34,32,30,28,26,24,22,20,18,16,14,12],
    [30,27,24,21,19,17,16,15,14,13,12,11],
    [34,30,27,24,21,19,17,15,14,13,12,11],
    [36,32,28,24,21,19,17,15,14,13,12,11],
    [44,38,32,28,24,21,19,17,15,13,11,10]
  ]
};
function cassette(parts){
  const stacks=partChoices.cassettes;
  if(parts)for(const row of stacks)if(row[0]===parts.large&&row[11]===parts.small)return row;
  return stacks[0];
}
export const clearance=frame=>frame===4?42:frame===6?35:32;
export function bikeParts(parts,frame=0){
  const read=(key,fallback)=>partChoices[key].includes(parts?.[key])?parts[key]:fallback;
  const width=frame===4?38:frame===6?32:28,teeth=cassette(parts);
  return {size:read("size",54),stem:read("stem",100),crank:read("crank",172.5),
    width:parts?.width<=clearance(frame)?read("width",width):width,
    ring:read("ring",48),large:teeth[0],small:teeth[11],material:read("material",0)};
}
export function rearTeeth(gear,parts){
  // Fractional sprockets are for the chain in transit between two cogs.
  const teeth=cassette(parts),i=clamp(gear-1,0,11),lo=Math.min(10,Math.floor(i));
  return mix(teeth[lo],teeth[lo+1],i-lo);
}
const wheelRadius=parts=>.342+((parts?.width??28)-28)*.001;
const driveRatio=(gear,parts)=>(parts?.ring??48)/rearTeeth(gear,parts);
export const gearRollout=(gear,parts)=>TAU*wheelRadius(parts)*driveRatio(gear,parts);
// Inverse of gearRollout, including real differences in sprocket spacing.
function gearAt(speed,rpm,parts){
  const rear=(parts?.ring??48)*TAU*wheelRadius(parts)*rpm/(60*speed);
  const teeth=cassette(parts);
  if(teeth===partChoices.cassettes[0])return clamp(18-.5*rear,1,12);
  for(let i=1;i<12;i++)if(rear>=teeth[i])return i+clamp((teeth[i-1]-rear)/(teeth[i-1]-teeth[i]));
  return 12;
}
// Estimated moments of inertia (kg m²) for front and rear wheel assemblies.
// Translating mass already includes both wheels. Add only I/r² when accelerating.
const inertia=[[.068,.078],[.075,.086],[.075,.106]];
const wheelbases=[1.005,.994,.985,1.013,1.055,.997,1.034];
const adjustment=value=>value===1?-1:value===2?1:0;
export function riderPhysics(weight, heightCm, position="hoods", bike=9, equipment={}) {
  const kg=clamp(weight,25,250), height=clamp(heightCm,100,235);
  // Scale Du Bois body surface area (cm, kg) by the road riding factor.
  // Only bike choice offsets this estimate. Use the same value for the
  // entire ride, including sprints and descents.
  const roadCdA=.007184*height**.725*kg**.425*.174;
  const index=equipment.equal?0:outfitFrame(equipment.frame);
  const frame=bikes[index];
  const wheel=equipment.equal?0:[0,1,2,1,1,0][equipment.wheel]??0;
  const parts=bikeParts(equipment.equal?null:equipment.parts,index);
  // Approximate the extra casing as 11 grams per mm, at the rim. The rider's
  // entered bike + kit mass is all-inclusive, so don't add it a second time.
  const radius=wheelRadius(parts),casing=.011*(parts.width-28)*radius**2;
  const frontInertia=inertia[wheel][0]+casing,rearInertia=inertia[wheel][1]+casing;
  const mass=kg+(equipment.equal?9:clamp(bike,4,35)),gravel=index===4,endurance=index===6;
  const reach=equipment.equal?0:adjustment(equipment.geometry);
  const saddle=equipment.equal?0:adjustment(equipment.saddle);
  const size=parts.size-54,stem=parts.stem-100;
  const base=wheelbases[index]+.018*reach+.003*size;
  // The separate centres of mass move differently as the rider gets out of
  // the saddle. Model the loaded bike at 40 cm and halfway between axles.
  const share=kg/mass;
  const front=mix(.5,(position==="drops"?.46:position==="tops"?.398:.432)+.012*reach+.00035*stem,share);
  const heightAboveRoad=mix(.40,height*.0054+.02*saddle+.002*size,share);
  // A fixed cold pressure for the whole ride. A wider gravel casing supports
  // the same load at lower pressure. All figures are virtual setup estimates.
  const nominal=clamp((gravel?39:endurance?62:75)*(mass/84)**.7*
    ((gravel?38:endurance?32:28)/parts.width)**1.65,25,120);
  const psi=!equipment.equal&&Number.isFinite(equipment.psi)&&equipment.psi>0?clamp(equipment.psi,25,120):nominal;
  return {kg,height,position,mass,parts,frontInertia,rearInertia,nominal,psi,
    base,front,heightAboveRoad,share,endurance,
    cda:roadCdA+frame.drag,wheel,roll:frame.roll,gravel,cp:equipment.ftp||0};
}
function outfitFrame(n){return Number.isInteger(n)&&n>=0&&n<bikes.length?n:0;}
// Casing flex at low pressure, vibration losses at high pressure. Rough roads
// favour a more compliant tyre. Equal-equipment races ignore pressure overrides.
export function tyreContact(rider,surface,wet=0,ice=0,snow=0){
  const timber=surface==="Timber",cobbles=surface==="Cobbles",loose=cobbles||surface==="Gravel";
  const softness=loose?(rider.gravel?.94:rider.endurance?.84:.72):timber?.88:1;
  const ratio=clamp((rider.psi||75)/((rider.nominal||75)*softness),.4,2.4);
  const loss=ratio<1?.55*(1/ratio-1)**2:(loose?.42:.18)*(ratio-1)**2;
  // A wider contact patch smooths out rough terrain but carries more rubber
  // on good tarmac. Keep frame and casing effects separate.
  const width=(rider.parts?.width??28)-28;
  const rolling=(loose?(rider.gravel?.007:rider.endurance?.009:.011):timber?.006:.0045)*
    (rider.roll||1)*(1+.08*wet)*(1+loss)*(1+width*(loose?-.017:timber?-.005:.004))+
    snow*(rider.gravel?.002:.0035);
  const grip=(loose?(rider.gravel?.89:rider.endurance?.82:.78):1)*(1-wet*(timber||cobbles?.42:.23))*
    (1-Math.min(.24,loss*.55))*(1-.52*ice)*(1-.15*snow)*(1+width*(loose?.008:.002*wet));
  return {rolling,grip,buzz:clamp(ratio*(rider.endurance?.92:1)*(1-.016*width),.65,1.6)};
}
// Asphalt only. The mesh carries this ID once per span in tint.g. Lane
// paint follows the road, even when it is ridden in the other direction.
// These are regional styles, not surveyed markings on the imported roads.
export const markings=Object.freeze({broken:0,doubleYellow:1,solid:2,warning:3,local:4,doubleWhite:5});
export function markingProfile(road,{a,b}){
  const {id,source}=road;
  const district=source?.earth?.id;
  if(id===20||source?.key==="summit8")return markings.doubleYellow;
  if(id===26||id===27||id===29||district==="norfolk")return markings.local;
  if(id===18||id===19||id===12||district==="lakes"||source?.key==="summit6")return markings.doubleWhite;
  if(id===2||id===3||district==="suffolk")return markings.warning;
  // Keep a continuous line through galleries and over the high passes.
  if(id===VOLCANO&&volcanoBridge((a.s+b.s)*.5)||portal(id,(a.s+b.s)*.5)>0||id===30||id===22||id===23||id===14||
    source?.key||district==="alps"||district==="pyrenees")return markings.solid;
  if(id===1||id===4||id===7||id===16||id===21)return markings.doubleYellow;
  return markings.broken;
}
export function boardwalk(edge,s) {
  return (edge===0 && s>315 && s<710) || (edge===1 && s>1480 && s<1710);
}
export function roadSurface(st){
  if(st.edge===26&&st.s>240&&roads[26].length-st.s>180&&st.s%3200<1680)return "Cobbles";
  if(st.edge===27&&st.s>320&&roads[27].length-st.s>320)return "Gravel";
  if(boardwalk(st.edge,st.s))return "Timber";
  if(st.edge===IMPORTED)return st.surface||"Asphalt";
  return st.edge===4 && st.s>820 && st.s<1780 || st.edge===10 && st.s>8000?"Gravel":"Asphalt";
}
const lineRadius=(bend,lane=0)=>clamp(1-bend*lane,.82,1.18);
// Crosswinds use a small part of the cornering and braking reserve. Deep
// rims need more steering correction. Do not add drag or push a rider out
// of their chosen line. Weather and preview use the same lateral velocity.
function handlingGrip(grip,side,rider){
  const exposure=(rider.wheel===2?.06:rider.wheel===1?.045:.018)*clamp(84/(rider.mass||84),.5,1.5);
  return grip*(1-exposure*clamp(side*side/100));
}
function surfaceWeather(conditions){
  const wet=clamp(Math.max(conditions.wet||0,conditions.damp||0));
  const ice=clamp(conditions.ice||0),snow=conditions.snow?clamp(conditions.wet||0):0;
  return {wet,ice,snow};
}
// Find the next apex on the chosen line. Use the recorded samples so the
// distance counts down to a fixed point, even when a frame or two is lost.
// Inspect only the approach, never the whole course on each HUD refresh.
function nextBend(st,range){
  const {dir}=st;
  const probe={edge:st.edge,s:st.s,dir,name:st.name,pick:st.pick,surface:st.surface};
  let covered=0;
  // At most a loop seam, a junction and the road beyond. Bound the work
  // even for a very short imported loop.
  for(let n=0;n<3&&covered<range;n++){
    const r=roads[probe.edge],pts=r.points,exit=earthJunction(probe);
    const end=Math.min(left(probe),exit?.distance??Infinity);
    const junction=exit&&exit.distance<=end;
    // Include the long, sweeping numbered summit bends. Ignore gentle
    // changes of bearing and small GPS wobbles on unnumbered roads.
    const minimum=r.source?.turns ? .004 : .01;
    let lo=0,hi=pts.length-1;
    while(hi-lo>1){
      const mid=(lo+hi)>>1;
      if(pts[mid].s<=probe.s)lo=mid;else hi=mid;
    }
    for(let i=dir>0?hi:lo;i>0&&i<pts.length-1;i+=dir){
      const p=pts[i],ahead=dir*(p.s-probe.s),k=Math.abs(p.bend);
      if(ahead>end||covered+ahead>range)break;
      // At a crossing, the centreline's last samples use the heading of
      // the default exit. Only the selected bearing is relevant here.
      if(junction&&end-ahead<12)break;
      if(ahead<=0||k<minimum||k<Math.abs(pts[i-1].bend)||k<=Math.abs(pts[i+1].bend))continue;
      probe.s=p.s;
      return {probe,distance:covered+ahead,bend:p.bend*dir};
    }
    if(covered+end>range)return null;
    if(probe.edge===IMPORTED&&!r.source.loop)return {probe,distance:covered+end,bend:0};
    // The through road's curvature cannot describe a selected side turn.
    // Use the same 12 m turning arc as the Earth junction speed limit.
    const angle=junction?exit.angles[exit.pick]:probe.edge===IMPORTED?0:turnBearing(probe,fork(probe).choice);
    if(Math.abs(angle)>.56){
      probe.s+=end*dir;
      return {probe,distance:covered+end,bend:angle/12};
    }
    travel(probe,end+.001);
    covered+=end+.001;
  }
  return null;
}
// Advisory only. Matching the integrator's grip, line and 2.2 m/s²
// approach budget leaves a second to react before automatic braking.
export function bendPreview(st,rider={},conditions=st.conditions||{}){
  const v=st.speed;
  if(!(v>2)||v<11&&at(st).grade>=-.01)return null;
  const next=nextBend(st,clamp(v*12,80,320));
  if(!next)return null;
  const {probe,distance,bend}=next;
  const {wet,ice,snow}=surfaceWeather(conditions);
  const tyre=tyreContact(rider,roadSurface(probe),wet,ice,snow);
  const side=conditions.wind?airflow(st,at(probe),conditions).side:0;
  const grip=handlingGrip(tyre.grip,side,rider);
  const limit=bend?Math.min(32,Math.sqrt(4.3/Math.abs(bend))):Math.sqrt(2);
  const speed=limit*Math.sqrt(grip*lineRadius(bend,st.lane));
  const brake=!st.brake&&v>speed+.5&&distance<=v+(v*v-speed*speed)/(4.4*grip);
  return {direction:bend<0?"Left":bend>0?"Right":"Turnaround",distance,speed,brake};
}
// Sound, scenery and the dashboard refer to the same physical sites. Signed
// distance along the road keeps a waterfall on the correct side on a U-turn.
const galleries={10:2300,11:615,12:5810,14:3800,17:13700,19:13200,22:19050,23:15630,28:2210,30:14600,31:2470};
export function portal(edge,s){
  if(edge===VOLCANO){
    const [start,end]=volcano.tunnel;
    return smooth((s-start)/13)*smooth((end-s)/13);
  }
  const start=roads[edge]?.source?.key?1920:galleries[edge];
  if(start==null)return 0;
  const length=edge===30?486:edge===28?248:162;
  return smooth((s-start)/13)*smooth((start+length-s)/13);
}
export function cascades(edge){
  const r=roads[edge];
  if(edge===31)return [415,1430,3080];
  if(edge===27)return [1580,18600,30820];
  return r?.source?.key||[17,18,19,22,23,30].includes(edge)?[740,r.climb-2770]:[];
}
const villages={25:[395,1930],26:[470,9850,19400,31000],28:[520,3660],
  29:[320,4140,9010,15250,18700],30:[420,10560,16100,40060,46800],31:[820,1900]};
export function village(edge,s){
  return villages[edge]?.some(centre=>Math.abs(centre-s)<128)??false;
}
export function crowds(edge,s){
  const r=roads[edge];
  return ((edge===16||edge===21)&&s>630&&s<900)||
    r?.gain>150&&Math.abs(s-r.climb)<55||!!r?.source?.key&&r.length-s<110||
    s>75&&s<115||s>1420&&s<1460;
}
// Stagger oncoming vehicles on the opposite lane. Never put one on a
// personal track, in a closed event, or on a gravel trail.
export function traffic(st,seconds,riders=[]){
  if(![1,6,7,25,26,28,29,30,31].includes(st.edge)||st.tt||st.closedRoad)return null;
  const speed=st.edge===29?10:12,interval=740;
  const offset=wrap(st.s*st.dir+speed*seconds+st.edge*167+interval/2,interval)-interval/2;
  const s=st.s-st.dir*offset;
  let fade=smooth((125-Math.abs(offset))/40)*smooth((Math.min(s,roads[st.edge].length-s)-80)/45);
  // A passing car shares the far lane. Leave clear space for cyclists
  // coming towards us, using the same envelope for the car and its sound.
  if(fade)for(const r of riders){
    if(r.ambient&&r.edge===st.edge&&r.dir===-st.dir)
      fade=Math.min(fade,smooth((Math.abs(r.s-s)-10)/30));
  }
  return fade>0?{edge:st.edge,s,dir:-st.dir,speed,fade,gap:-offset}:null;
}

// The front travels ENE at 11 m/s. Warp its leading edge across the
// direction of travel so opposite valleys can have different conditions.
// The horizontal normal is also the direction of the distant rain curtain.
export function frontAt(x,z,seconds){
  const along=.8*x-.6*z,cross=.6*x+.8*z;
  const warp=540*Math.sin(cross/1750)+168*Math.sin(cross/580);
  const tilt=540/1750*Math.cos(cross/1750)+168/580*Math.cos(cross/580);
  const t=seconds-(along+warp)/11;
  const nx=.8+.6*tilt,nz=-.6+.8*tilt,size=Math.hypot(nx,nz);
  return {t,west:-nx/size,south:-nz/size};
}
export const rainBand=t=>clamp((Math.sin(t/164)+.48*Math.sin(t/63)+.21*Math.cos(t/37)-.45)*1.19);

// Sample the same gust at the front of a virtual group and on the
// player's road. The local weather model then applies shelter and rain.
export function worldWind(x,z,seconds){
  const {t,west,south}=frontAt(x,z,seconds),storm=rainBand(t);
  const dir=(Math.atan2(west,-south)*180/PI+360+13*Math.sin(t/154))%360;
  const gust=1+.13*Math.sin(t/6.7)+.055*Math.cos(t/2.4);
  return {t,west,south,storm,dir,wind:(10+3*Math.cos(t/54)+17*storm)*gust};
}

// Weather reports where wind comes FROM. Scenery and rider forces share
// the downwind unit vector (+x east, +z south) and speed in m/s.
export function windFlow(weather){
  const angle=(weather.dir||0)*PI/180;
  return {dx:-Math.sin(angle),dz:Math.cos(angle),speed:Math.max(0,weather.wind||0)/3.6};
}
// As at(), but without allocating a frame for each potential lead rider.
export function roadHeight(edge,s){
  const points=roads[edge].points;
  let lo=0,hi=points.length-1;
  while(hi-lo>1){
    const m=(lo+hi)>>1;
    if(points[m].s<=s)lo=m;else hi=m;
  }
  const a=points[lo],b=points[hi];
  return mix(a.y,b.y,clamp((s-a.s)/(b.s-a.s)));
}
// The wake moves sideways with crosswind. It misses a rider vertically when
// the leader crests a hill. Project onto the follower's local slope first so
// riding up a constant incline doesn't by itself remove the slipstream.
export function airflow(st,p,weather={},peers=[],elapsed=0){
  const {dx,dz,speed}=windFlow(weather);
  const east=-dx*speed,south=-dz*speed;
  const head=east*p.fx+south*p.fz,side=-east*p.fz+south*p.fx;
  const apparent=st.speed+head,lane=st.lane??1.41;
  let wake=0;
  if(!st.tt&&apparent>1)for(const other of peers){
    if(!Number.isFinite(other.speed)||other.speed<1)continue;
    // Predict virtual leads from the same instant. A lead keeping the
    // default exit can still cross a fork where the follower turns away.
    let offset=other.speed*elapsed,lead=other;
    if(offset>0&&(offset>left(other)||
      other.edge===IMPORTED&&roads[IMPORTED].exits&&(other.pick!=null||st.pick!=null))){
      lead=travel({...other},offset);
      offset=0;
    }
    let gap=roadGap(st,lead);
    if(gap!==null)gap+=offset;
    if(gap==null||gap<.65||gap>17)continue;
    // Body size is available for simulated riders. A friend always has a
    // neutral size: no need to publish measurements or reward cosmetic kits.
    const scale=other.body?.height&&other.body.kg?clamp(other.body.height/175*.6+Math.sqrt(other.body.kg/75)*.4,.78,1.22):1;
    const lateral=lane-(other.lane??1.41)+side*gap/Math.max(3,apparent);
    const width=.56*scale+gap*.041;
    if(Math.abs(lateral)>width*5)continue;
    const roadY=roadHeight(lead.edge,lead.s+offset*lead.dir);
    const projected=p.y+gap*p.grade/Math.sqrt(1+p.grade*p.grade);
    const lifted=other.stand??(other.standing?1:0);
    const vertical=(Number.isFinite(projected)?roadY-projected:0)+.19*(lifted-(st.stand||0))+.37*(scale-1);
    const overlap=(lateral/width)**2+(vertical/(.65+.034*gap))**2;
    const fraction=(.4+.025*lifted-.026*(other.tuck||0))*scale*Math.exp(-Math.max(0,gap-1.5)/5.7-overlap*.5);
    wake+=fraction*(1-wake);
    // Positive contributions cannot change a saturated draft. Skip the
    // remaining road projections in a dense bunch at physics frequency.
    if(wake>=.46)break;
  }
  return {head,side,draft:Math.min(.46,wake)};
}
// A sprint latches briefly between meter samples. On a sustained climb the
// last eighth of each 56–84 s cycle is a standing effort. Stagger the virtual
// bunch by crank phase so they don't all get out of the saddle together.
// Keep these fields scalar: the between-tick preview is a shallow copy.
function posture(st,dt,grade,driving,watts){
  if(!dt)return;
  const sprint=driving&&watts>1000;
  if(!sprint&&driving&&st.sprintHold>0){
    const held=Math.min(dt,st.sprintHold);
    st.sprintHold-=held;
    st.stand=shiftWeight(st.stand,true,held);
    dt-=held;
    if(!dt)return;
  }
  st.sprintHold=sprint?1.25:0;
  if(!driving||sprint||grade<.02)st.climbCycle=null;
  else if(grade>=.03||st.climbCycle!=null){
    const cycle=84-28*smooth((grade-.03)/.07);
    const start=st.climbCycle??.3*Math.abs(Math.sin(st.angle||0));
    const end=start+dt/cycle;
    st.climbCycle=end%1;
    // Split the frame on the precise lift or sit time, even on slow displays.
    if((start<.875&&end>=.875)||end>=1){
      const wasUp=start>=.875;
      const before=(wasUp?1-start:.875-start)*cycle;
      st.stand=shiftWeight(st.stand,wasUp,before);
      dt=Math.max(0,dt-before);
    }
  }
  const up=st.sprintHold>0||st.climbCycle>=.875;
  st.stand=shiftWeight(st.stand,up,dt);
}
function shiftWeight(stand,up,dt){
  return mix(stand||0,up?1:0,-Math.expm1(-(up?5:3.6)*dt));
}

// A rider sits taller to brake or set up a bend. Both the integrator and
// the pose sampler use this blend, including for peers without power data.
function tuckDepth(speed,grade,stand,lateral=0){
  return smooth((speed-9)/6)*smooth(-grade/.046)*(1-stand)*(1-smooth((lateral-1.2)/2.4));
}

const nominalEfficiency=.972;
const manualGear=gear=>Number.isInteger(gear)&&gear>0&&gear<=12;
function driveEfficiency(parts,gear,speed){
  // Approximate extra chain articulation on small sprockets and chainline
  // losses on either end of the cassette. A ratio never multiplies watts.
  // The real cassette on a trainer need not match this build. Pairing a
  // cadence sensor must not change speed at the same measured power.
  if(!manualGear(gear))gear=speed>.25?Math.round(gearAt(speed,crankRPM(speed,null,true),parts)):1;
  const chainline=(gear-6.5)/5.5;
  return nominalEfficiency-.004*chainline**2-.007*(22/rearTeeth(gear,parts)-1)-.004*(48/(parts?.ring??48)-1);
}
const lineRate=1.35;
// Test the swept path, including the time it takes to change lanes. Hold
// back for a fast wheel coming through from behind as well as bikes ahead.
export function lineClear(lane,target,near){
  const duration=clamp(Math.abs(target-lane)/lineRate,.8,3);
  for(const w of near){
    const projection=w.gap-w.closing*duration;
    if(Math.abs(w.gap)>2.1&&Math.abs(projection)>2.1&&w.gap*projection>0)continue;
    // A virtual rider may already be committed to the same opening.
    // Reserve both swept paths, even when neither bike is there yet.
    const end=w.targetLane??w.lane;
    if(Math.max(w.lane,end)<Math.min(target,lane)-.76||
      Math.min(w.lane,end)>Math.max(target,lane)+.76)continue;
    if(Math.abs(w.lane-lane)<.76&&Math.abs(end-target)>=.76&&
      (w.lane-lane)*(target-lane)<=0&&(end-target)*(w.lane-lane)>=0)continue;
    return false;
  }
  return true;
}
// Crank power takes precedence. Wheel-only input is converted to an equivalent
// flat-road effort, so coasting and grade still work. None of the estimates
// become sensor samples. SI units, with altitude in metres above sea level.
// Peers are a start-of-step array or a function of elapsed seconds.
// A 100 ms recorder interval contains six integration steps. Integrate
// partial steps too so wall-clock jitter and the last watts before a pause
// are never rounded away. The preview uses the same integration limit.
export const physicsHz=60;
export function advance(st,dt,values,rider,manual=0,conditions={},peers=[]) {
  if(dt>5)st.draft=st.draftWatts=st.draftSaving=0;
  if (!(dt>0 && dt<=5)) return 0;
  const {mass,cda}=rider;
  const vWheel=values.spd;
  const flat=vWheel!=null?vWheel*(mass*9.81*.0045+.5*1.16*cda*vWheel*vWheel)/nominalEfficiency:null;
  const measured=values.pwr??flat??(values.cad!=null?1.75*values.cad:null);
  const requested=measured??manual;
  const {wet,ice,snow}=surfaceWeather(conditions);
  const capacity=rider.capacity??20000;
  const inertiaMass=((rider.frontInertia??.068)+(rider.rearInertia??.078))/wheelRadius(rider.parts)**2;
  const gear=values.gear??st.virtualGear;
  const duration=dt,live=typeof peers==="function";
  // Integrate constant power once for the whole input window. Only the
  // simulated effort can vary inside it as the rider exhausts their reserve.
  let work=requested*duration,distance=0,p=at(st);
  const startSpeed=st.speed;
  while(dt>1e-6){
    const h=Math.min(1/physicsHz,dt),v=st.speed;
    if(st.targetLane!=null){
      const maxStep=Math.min(lineRate,v*.42)*h*(1-.33*ice);
      st.lane+=clamp(st.targetLane-st.lane,-maxStep,maxStep);
    }
    const altitude=st.edge===IMPORTED?p.y:880+p.y;
    const air=1.225*Math.exp(-altitude/8500)*288.15/(273.15+clamp(conditions.temp??15,-40,52));
    // A live sampler already predicts each rider to the requested instant,
    // including the coast to a stop during a network interruption.
    const elapsed=duration-dt;
    const {draft,head,side}=live?airflow(st,p,conditions,peers(elapsed)):
      airflow(st,p,conditions,peers,elapsed);
    const rel=v+head;
    // Project the relative air velocity along the road. Wind and shelter
    // change the force without changing the rider's drag area.
    const exposedDrag=.5*air*cda*rel*Math.hypot(rel,side);
    const drag=exposedDrag*(1-draft);
    const surface=roadSurface(st);
    const {rolling,grip:contact,buzz}=tyreContact(rider,surface,wet,ice,snow);
    const grip=handlingGrip(contact,side,rider);
    st.tyreBuzz=buzz;
    const normal=mass*9.81/Math.sqrt(1+p.grade*p.grade);
    const resistance=normal*(rolling+p.grade)+drag;
    // W' balance is advisory for real sensor data. Only simulated surges
    // can be capped once the estimated anaerobic reserve is exhausted.
    let watts=requested;
    if(rider.cp){
      const w=st.reserve??capacity;
      if(measured==null){
        watts=Math.min(requested,rider.cp+w/h);
        work-=(requested-watts)*h;
      }
      st.reserve=clamp(w+(watts>rider.cp?(rider.cp-watts)*h:
        (capacity-w)*(1-Math.exp(-h*(1-watts/rider.cp)/280))),0,capacity);
    }
    // High wheel speed alone (for example on a descent) isn't a sprint.
    const driving=watts>0&&values.cad!==0&&!st.brake;
    posture(st,h,p.grade,driving,measured==null?watts:values.pwr);
    st.draft=draft;st.headwind=head;st.crosswind=side;st.air=air;
    // Extra crank watts needed to match this speed in open air. Use the same
    // drag forces as the integrator, including wind and air density.
    // Keep this display estimate separate from power samples and rider work.
    const efficiency=watts>0?driveEfficiency(rider.parts,gear,v):nominalEfficiency;
    // Smooth the readout over roughly one recorder tick before rounding,
    // retaining full precision through substeps. Clear it immediately on exit.
    const saving=driving&&draft>0&&v>=.65?(exposedDrag-drag)*v/efficiency:0;
    st.draftSaving=saving&&st.draftWatts&&st.draftSaving?mix(st.draftSaving,saving,-Math.expm1(-h/.06)):saving;
    st.draftWatts=Math.round(st.draftSaving);
    // Positive signed curvature turns towards a positive lane offset.
    // Taking a wider line trades distance for a larger cornering radius.
    const radius=lineRadius(p.bend,st.lane);
    const vmax=p.limit*Math.sqrt(grip*radius);
    // Braking and cornering share a contact patch. Keep the precomputed bend
    // approach speed, but reduce available longitudinal force in the turn.
    const lateral=v*v*Math.abs(p.bend)/radius;
    const traction=grip*Math.sqrt(1-clamp(lateral/(6.8*grip),0,.985)**2);
    const share=rider.share??.89;
    const height=(rider.heightAboveRoad??.9)+share*(.095*st.stand-.045*(st.tuck||0));
    const transfer=height/(rider.base||1);
    const gravity=normal/mass;
    const balance=(rider.front??.44)+.051*share*st.stand;
    // Rear-wheel drive and braking at both wheels. Acceleration transfers
    // weight rearward, braking shifts it forwards. Limit by the friction
    // circle and axle lift before one wheel loses contact.
    const mu=.74*traction;
    const rearLimit=gravity*(1-balance)*mu/Math.max(.15,1-mu*transfer);
    const driveLimit=Math.min(rearLimit,gravity*balance/transfer);
    const brakeLimit=Math.min(4.8*traction,gravity*(1-balance)/transfer);
    const drive=st.brake?0:Math.min(driveLimit*mass,efficiency*watts/Math.max(v,.65));
    const accel=(drive-resistance)/(mass+inertiaMass);
    const braking=typeof st.brake==="number"?clamp(st.brake):1;
    const commanded=st.brake?Math.min(0,accel-brakeLimit*braking):clamp(accel,-3,2.7*traction);
    const speed=clamp(v+h*commanded,0,Math.max(vmax,v-Math.min(brakeLimit,3*traction)*h));
    // Keep a short squeeze visible across substeps as the available
    // braking force drops near the apex. Never feed it back into drive.
    st.brakeHold=!st.brake&&speed+1e-6<v+h*commanded?.1:Math.max(0,(st.brakeHold||0)-h);
    st.autoBraking=!st.brake&&st.brakeHold>1e-6;
    st.frontLoad=clamp(balance-transfer*(p.grade+(speed-v)/h/gravity));
    const tuck=st.brake||st.autoBraking?0:tuckDepth(v,p.grade,st.stand,lateral);
    st.tuck=mix(st.tuck||0,tuck,-Math.expm1(-2*h));
    const ds=(v+speed)*.5*h;
    travel(st,ds/radius);st.speed=speed;
    const next=at(st);
    st.ascent+=Math.max(0,next.y-p.y);
    distance+=ds/radius;p=next;dt-=h;
  }
  // Smoothed acceleration over about half a second, for the trainer's sense of momentum.
  st.accel=mix(st.accel||0,(st.speed-startSpeed)/duration,-Math.expm1(-duration/.5));
  st.joules=(st.joules||0)+work;
  st.fatigue=rider.cp?clamp(.64*(1-st.reserve/capacity)+.36*st.joules/(rider.cp*7200)):0;
  return distance;
}

// Sound, chain travel and the rider's legs use the same estimate. A paired
// cadence sensor, including a genuine zero, always wins over virtual gearing.
export function crankRPM(speed,rpm,pedalling,gear,parts){
  if(rpm!=null)return rpm;
  if(!pedalling||speed<=.25)return 0;
  return manualGear(gear)?clamp(60*speed/gearRollout(gear,parts),30,145):clamp(44+speed*4.7,51,102);
}

// Visual motion is evaluated at display refresh, independently of the
// recorder's half-second samples. No animation state enters the saved ride.
export function pedalStroke(pose,dt,speed,grade,rpm,pedalling=true,watts,stance,lateral=0,gear=0,tuck,parts) {
  const target=crankRPM(speed,rpm,pedalling,gear,parts);
  // Ease corrections from the half-second recorder tick over several
  // display frames. Friends and replays only need a seated/standing bit.
  if(typeof stance==="number")pose.stand=mix(pose.stand,stance,-Math.expm1(-dt*10));
  else if(typeof stance==="boolean")pose.stand=shiftWeight(pose.stand,stance&&target>0,dt);
  else posture(pose,dt,grade,pedalling&&target>0&&watts!==0,watts);
  const initial=pose.rpm,startAngle=pose.angle,decay=7,coast=12;
  pose.rpm=mix(initial,target,-Math.expm1(-dt*decay));
  // Visual gear estimate from wheel rollout per revolution. Hysteresis
  // avoids a constant shuffle around the threshold between two sprockets.
  pose.shift=(pose.shift||0)*Math.exp(-9*dt);
  if(manualGear(gear)){
    if(dt>0&&pose.gear!=null&&pose.gear!==gear)pose.shift=1;
    pose.gear=gear;
  }else if(dt>0&&target>24&&speed>1){
    const selected=gearAt(speed,target,parts);
    if(pose.gear==null)pose.gear=Math.round(selected);
    else if(Math.abs(selected-pose.gear)>.7){
      pose.gear=Math.round(selected);pose.shift=1;
    }
  }
  if(target || pose.rpm>coast){
    // Integrate the exponential cadence response over the whole frame.
    // Using only its final RPM makes acceleration depend on refresh rate.
    pose.angle+=TAU/60*(target*dt+(initial-pose.rpm)/decay);
    pose.levelTime=pose.inside=0;
  }else{
    // Split the frame where cadence reaches the coasting threshold. Even
    // a long frame must finish the same half-turn before levelling the feet.
    let settle=dt;
    if(initial>coast){
      pose.angle+=TAU/60*(initial-coast)/decay;
      settle=Math.max(0,dt-Math.log(initial/coast)/decay);
    }
    // Lift the inside pedal on a bend and wait for a clear exit to level
    // it again. Small curvature changes must not pump the pedals up and down.
    const inside=Math.abs(lateral)>1.2?Math.sign(lateral):
      lateral*pose.inside>.75?pose.inside:0;
    const raised=inside>0?1.5*PI:.5*PI;
    const stop=inside?raised+TAU*Math.round((pose.angle-raised)/TAU):
      Math.ceil((pose.angle-.001)/PI)*PI;
    // A critically damped settle avoids an abrupt kick as cadence drops
    // through 12 rpm. Integrate its remaining fraction across this frame.
    const prior=pose.inside===inside?pose.levelTime||0:0;
    pose.levelTime=prior+settle;
    pose.inside=inside;
    pose.angle=mix(pose.angle,stop,1-(1+8*settle/(1+8*prior))*Math.exp(-8*settle));
  }
  // Chain travel is tied to crank rotation before angle wrapping. The rear
  // sprockets stop with the cranks even as the freewheel continues spinning.
  const sprocket=(pose.gear??6)-1;
  pose.sprocket=mix(pose.sprocket??sprocket,sprocket,-Math.expm1(-dt*12));
  pose.cassette=wrap((pose.cassette||0)+(pose.angle-startAngle)*driveRatio(1+pose.sprocket,parts),TAU);
  pose.angle=wrap(pose.angle,TAU);
  pose.spin=wrap(pose.spin+speed*dt/wheelRadius(parts),TAU);
  pose.tuck=mix(pose.tuck,tuck??tuckDepth(speed,grade,pose.stand,Math.abs(lateral)),-Math.expm1(-(tuck==null?2:10)*dt));
  return pose;
}

// A virtual rider points at a rough approach, or signals a turn. Get both
// hands back on the bars before the actual transition or turn.
function roughAhead(r){
  if(r.edge!==0&&r.edge!==1&&r.edge!==4&&r.edge!==10&&r.edge!==26&&r.edge!==27)return false;
  const d=clamp(4*r.speed,18,52);
  if(left(r)<d)return false;
  return roadSurface({edge:r.edge,s:r.s+r.dir*d})!=="Asphalt"&&
    roadSurface({edge:r.edge,s:r.s+r.dir*8})==="Asphalt";
}
function turnSignal(r){
  const junction=r.edge===IMPORTED?earthJunction(r):null;
  if(r.edge===IMPORTED&&!junction)return 0;
  const distance=junction?.distance??left(r);
  if(distance<8||distance>clamp(4*r.speed,18,52))return 0;
  const turn=turnBearing(r,junction?.pick??fork(r).choice);
  return Math.abs(turn)>.17?Math.sign(turn):0;
}

// Render-only, independent of route choice and how quickly the server
// acknowledges a signal. Repeated packets never restart an arm movement.
export function showHandSignal(pose,kind){
  if(!pose||!["left","right","hazard","slow"].includes(kind))return;
  pose.handKind=kind;
  pose.handTime=0;
}

// Look through the bend before the bicycle turns. Follow the chosen
// fork, but never sample the return leg past a summit turnaround.
function sightLine(pose,dt,r,p,reduced){
  if(reduced||pose.dir!==r.dir||r.opacity===0)pose.gaze=pose.sight=pose.brace=0;
  if(reduced||!dt)return;
  const moving=smooth(r.speed/4);
  let yaw=0,pitch=0;
  if(moving){
    const {edge,s,dir,pick,name}=r;
    const end=edge===IMPORTED&&!roads[edge].source.loop?left(r):Infinity;
    const ahead=at(travel({edge,s,dir,pick,name:name||"free"},Math.min(end,r.speed*1.35,24)));
    const delta=Math.atan2(p.fx*ahead.fz-p.fz*ahead.fx,p.fx*ahead.fx+p.fz*ahead.fz);
    yaw=clamp(delta*.72,-.34,.34)*moving;
    pitch=clamp((p.grade-ahead.grade)*.55,-.08,.08)*moving;
  }
  const ease=-Math.expm1(-dt*6);
  pose.gaze=mix(pose.gaze||0,yaw,ease);
  pose.sight=mix(pose.sight||0,pitch,ease);
  pose.brace=mix(pose.brace||0,r.brake||r.autoBraking?moving:0,ease);
}

// Advance from riding time, never the display clock. Two riders in the
// same team kit shouldn't reach for a bottle on the same pedal stroke.
function riderRoutine(pose,dt,r,reduced,grade,turn,hand,watts,cue){
  if(pose.routine==null){
    const id=String(r.id??"");
    let seed=0;
    for(let i=0;i<id.length;i++)seed=Math.imul(seed^id.charCodeAt(i),16777619);
    pose.routine=(seed>>>0)%16400/100;
  }
  if(reduced||r.opacity===0||pose.dir!=null&&r.dir!==pose.dir){
    pose.ease=pose.bottle=0;
    pose.greeting=pose.salute=pose.checkShoulder=pose.regrip=0;
    pose.drinking=pose.roadSip=false;
    return;
  }
  const before=pose.routine;
  pose.routine=(before+(r.speed>1?dt:0))%164;
  const clear=r.speed>=3&&r.speed<=11.5&&Math.abs(grade)<.045&&Math.abs(turn)<.6&&
    !hand&&!r.brake&&!r.autoBraking&&!r.glance&&!r.standing&&!(r.stand>.1)&&r.outfit?.[3]!==3&&
    pose.stand<.1&&pose.tuck<.15&&pose.load<.64&&!(watts>350)&&
    Math.abs(pose.gaze||0)<.095&&Math.abs(pose.sideSpeed||0)<.25&&
    left(r)>r.speed*3&&roadSurface(r)==="Asphalt";
  // A road encounter owns the upper body until the wrist has returned.
  // Use the rider's phase, not wall time, so a pause freezes the gesture.
  if(r.ambient){
    const phase=cue?r.gesturePhase:0;
    const side=r.gestureSide===1||!r.gestureSide&&cue==="shift"&&r.angle>PI?1:-1;
    const amount=smooth(Math.min(phase,1-phase)*3.3),ease=-Math.expm1(-dt*14);
    const free=!hand&&!r.brake&&!r.autoBraking&&!pose.bottle&&Math.abs(pose.signal||0)<.03;
    const greet=free&&cue==="wave"&&Math.abs(pose.regrip||0)<.01;
    const change=free&&clear&&cue==="shift"&&Math.abs(pose.greeting||0)<.01;
    // The wave is a lifted bent elbow with a small two-beat wrist movement.
    // A wheel check turns just the shoulders and head, both hands on the bars.
    pose.greeting=mix(pose.greeting||0,greet?side*amount:0,ease);
    pose.salute=mix(pose.salute||0,greet?amount*Math.sin(phase*2*TAU):0,ease);
    pose.regrip=mix(pose.regrip||0,change?side*amount:0,ease);
    const check=cue==="look"?side*amount:r.club&&!cue?clamp(r.glance||0,-1,1):0;
    pose.checkShoulder=mix(pose.checkShoulder||0,free?check:0,ease);
  }
  // Timetabled cyclists have a shared routine. Do not run a second idle
  // animation on a local clock when the same club passes two friends.
  const scheduled=r.ambient&&Number.isFinite(r.gesturePhase);
  pose.ease=clamp((pose.ease||0)+dt*(clear&&!scheduled?1.2:-3));
  // Probe the whole approach only once per drink. If interrupted, retrace
  // the reach and re-seat the bottle before signalling with either hand.
  const t=scheduled?(cue==="drink"?5.8*r.gesturePhase:-1):pose.routine-79;
  const begin=scheduled?!pose.roadSip&&t>=0&&(t<.9||pose.dir==null)&&Math.abs(pose.signal||0)<.01:
    before<79&&t>=0&&pose.ease===1;
  if(clear&&begin){
    const d=r.speed*(7-t);
    if(left(r)>d&&(earthJunction(r)?.distance??Infinity)>d&&
      roadSurface({edge:r.edge,s:r.s+r.dir*d})==="Asphalt"&&!nextBend(r,d))pose.drinking=true;
  }
  pose.roadSip=scheduled&&t>=0;
  if(!clear||t<0||t>=5.8)pose.drinking=false;
  const target=pose.drinking?clamp(Math.min(t,5.8-t)/2.1):0;
  const prior=pose.bottle||0;
  pose.bottle=pose.dir==null?target:prior+clamp(target-prior,-dt,dt);
}

// A rider can move a whole line between recorder samples. Ease the drawn
// path only, leaving the lane used by drafting and the replay file intact.
export function riderPose(pose,dt,r,reduced,rpm,pedalling,watts) {
  const p=at(r),{grade,bend}=p,{speed,lane=1.41,dir}=r;
  const turn=bend*speed*speed;
  // Use a friend's explicit freehub state before estimating from slope.
  // A real cadence (including zero) still takes precedence.
  if(rpm==null&&typeof r.coasting==="boolean")pedalling=!r.coasting;
  else if(rpm==null&&watts==null&&!r.standing&&!(r.stand>.2)&&
     (r.brake||r.autoBraking||grade<-.045&&speed>9))pedalling=false;
  pedalStroke(pose,dt,speed,grade,rpm,pedalling,watts,r.stand??r.standing,turn,r.virtualGear,r.tuck,r.parts);
  sightLine(pose,dt,r,p,reduced);
  if(r.gesture&&Number.isFinite(r.sent)&&r.sent>(pose.handSent??-1)){
    pose.handSent=r.sent;
    showHandSignal(pose,r.gesture);
  }
  if(pose.handKind){
    pose.handTime+=dt;
    if(pose.handTime>=3||reduced||pose.dir!=null&&pose.dir!==dir)pose.handKind=null;
  }
  const safe=Math.abs(turn)<1&&!reduced&&speed>=2&&!r.brake&&!r.autoBraking&&!r.standing&&pose.stand<.2;
  const cue=safe&&r.ambient&&r.gesturePhase>0&&r.gesturePhase<1?r.gesture:null;
  const manual=safe&&pose.handKind;
  const signal=safe&&!manual&&(r.role!=null||r.pacer||r.ambient);
  const hazard=manual==="hazard"||signal&&(cue==="hazard"||roughAhead(r));
  const slow=manual==="slow";
  const turnKind=manual||cue;
  const hand=hazard||slow?(lane<0?-1:1):turnKind==="left"?-1:turnKind==="right"?1:signal?turnSignal(r):0;
  pose.fatigue=mix(pose.fatigue||0,r.fatigue||0,-Math.expm1(-dt*2));
  const load=pedalling!==false?clamp((watts??pose.rpm*2.3)/530):0;
  pose.load=mix(pose.load??load,load,-Math.expm1(-dt*2));
  // Use the local rider's CP-relative breathing demand when available.
  // Estimate it for the bunch, with slower recovery than onset. Integrate
  // the response exactly so breaths don't drift between display rates.
  const demand=clamp((r.breath??load)+.17*pose.fatigue),was=pose.ventilation??0;
  const tau=r.breath!=null?.45:demand>was?4:13;
  pose.ventilation=mix(was,demand,-Math.expm1(-dt/tau));
  const initial=r.ambient&&Number.isFinite(r.angle)?r.angle:0;
  pose.breath=wrap((pose.breath??initial)+dt*1.61+3.82*(demand*dt+(was-pose.ventilation)*tau),TAU);
  riderRoutine(pose,dt,r,reduced,grade,turn,hand,watts,cue);
  pose.hazard=reduced?0:mix(pose.hazard||0,hazard?1:0,-Math.expm1(-dt*7));
  // Two deliberate downward sweeps for slowing. A hazard stays pointed at
  // the road, while a turn holds the arm extended and checks that shoulder.
  pose.slow=reduced?0:mix(pose.slow||0,slow?.42-.34*Math.cos(TAU*pose.handTime/1.25):0,-Math.expm1(-dt*12));
  const handsBusy=pose.bottle||pose.ease||Math.abs(pose.greeting||0)>.03||Math.abs(pose.regrip||0)>.03;
  pose.signal=reduced?0:mix(pose.signal||0,handsBusy?0:hand,-Math.expm1(-dt*7));
  pose.glance=reduced?0:mix(pose.glance||0,hazard||slow?0:hand||r.glance||0,-Math.expm1(-dt*4));
  const lean=Math.atan(turn/9.81),k=16;
  if(pose.lineTarget==null||pose.dir!==dir||r.opacity===0||dt>=.25||Math.abs(lane-pose.lineTarget)>1.25){
    pose.dir=dir;
    pose.line=pose.lineTarget=lane;
    pose.v1=pose.v2=pose.sideSpeed=pose.bodySpeed=0;
    pose.lean=lean;
  }else if(dt>0){
    // Three cascaded velocity filters, solved over the entire frame.
    // Their integrated displacement and acceleration give the frame,
    // front wheel and rider one continuous path at any refresh rate.
    const h=k*dt,decay=Math.exp(-h);
    const rate=clamp((lane-pose.lineTarget)/dt,-1.8,1.8);
    pose.lineTarget+=rate*dt;
    const a=pose.v1-rate,b=pose.v2-rate,c=pose.sideSpeed-rate;
    // One extra stage for the rider's weight transfer. A quick reversal
    // at the bars shouldn't throw the torso from one side to the other.
    pose.bodySpeed=rate+(pose.bodySpeed-rate+h*(c+h*(.5*b+h*a/6)))*decay;
    pose.sideSpeed=rate+(c+h*(b+.5*h*a))*decay;
    pose.v2=rate+(b+h*a)*decay;
    pose.v1=rate+a*decay;
    pose.line=pose.lineTarget-(pose.v1+pose.v2+pose.sideSpeed)/k;
    pose.lean=mix(pose.lean,lean,-Math.expm1(-dt*8));
  }
  const lateral=k*(pose.v2-pose.sideSpeed),moving=smooth(speed/4);
  const speed2=speed*speed+pose.sideSpeed**2;
  pose.yaw=moving*clamp(Math.atan2(pose.sideSpeed,speed),-.24,.24);
  pose.curvature=moving*clamp(lateral*speed/Math.max(1,speed2*Math.sqrt(speed2)),-.16,.16);
  pose.bank=reduced?0:moving*.155*Math.tanh(k*(pose.sideSpeed-pose.bodySpeed)/7);
  return pose;
}

// Two rotating pacelines leave a clear channel at 1.41 m. Each virtual
// rider takes a turn, peels off on a tangent arc and rejoins at the back.
// Use ride time, slowing the rotation to a stop on the start line.
// A crosswind shears both lines downwind behind their leaders. Let a gust
// build through the group over several pedal strokes, not one recorder tick.
// Keep the transient steering state out of the rider's saved position.
const packMotion=new WeakMap();
export function paceGroup(anchor,seconds,weather){
  const last=packMotion.get(anchor),dt=seconds-last?.seconds;
  const roll=smooth(anchor.speed/5);
  const clock=dt>=0?last.clock+dt*roll:seconds*roll;
  let lean=0,stretch=.2*(anchor.speed-8);
  if(weather){
    const {side,head}=airflow(anchor,at(anchor),weather);
    lean=clamp(side/Math.max(3,anchor.speed+head)/.32,-1,1)*smooth((anchor.speed-1)/4);
    const {wet,ice}=surfaceWeather(weather);
    stretch+=1.2*wet+2*ice;
  }
  // Open up on fast or slippery roads. Ease the line back together
  // under braking without moving any wheel abruptly down the road.
  let run=12+clamp(stretch,0,3);
  if(dt>=0){
    const ease=-Math.expm1(-dt/2)*roll;
    lean=last.lean+clamp((lean-last.lean)*ease,-.2*dt,.2*dt);
    run=last.run+clamp((run-last.run)*ease,-.35*dt,.35*dt);
  }
  packMotion.set(anchor,{lean,seconds,clock,run});
  const bunch=[];
  for(let i=0;i<15;i++){
    const right=i>=8,count=right?7:8,arc=right?.56:.79;
    const half=run+PI*arc;
    const phase=wrap((i%8)*2/count+clock*(right?.039:.035),2);
    const d=(phase%1)*half,theta=Math.max(0,d-run)/arc;
    const offset=phase<1?Math.min(d,run)+arc*Math.sin(theta):Math.max(run-d,0)-arc*Math.sin(theta);
    // The windward line leads. The larger left-hand group can fan out
    // further, while the right line must clear both the player and verge.
    const gap=1+offset+4*Math.max(0,right?lean:-lean);
    const centre=right?2.67:-.26-1.07*Math.abs(lean);
    const sweep=lean*(offset-run/2)/(run/2+arc);
    const lane=centre+(right?.05:1.22)*sweep+(phase<1?1:-1)*arc*Math.cos(theta);
    const {name,edge,s,dir,pick,speed}=anchor;
    const rider=travel({name,edge,s,dir,pick,speed},gap);
    bunch.push({...rider,id:"pace"+i,label:"Pacer "+(i+1),pacer:true,lane,kit:1+i%9,angle:i*2.399,gap});
  }
  return bunch.sort((a,b)=>a.gap-b.gap);
}


// Sample time on the server clock, independent of our polling and draw rates.
const acquired=row=>row.updated-(row.sampleMs||0);
// A repeated HTTP poll must retain the velocity baseline as well as the
// observation. Keep just one anonymous pose, never a chain of old rosters.
const priorPoll=new WeakMap();
function observation({edge,s,dir,speed,pick,lane,standing,sampleMs,updated,received}){
  return {name:edge===IMPORTED?"imported":"free",edge,s,dir,speed,pick,lane,standing,sampleMs,updated,received};
}

// Translate a shared clock once, when the server sample changes. A duplicate
// response must not move the same measurement forwards in time.
export function packetRiders(rows,previous,serverNow,now,roundTrip) {
  const known=new Map(previous.map(p=>[p.id,p]));
  return rows.map(row=>{
    const old=known.get(row.id);
    if(old && old.updated>row.updated)return old;
    const slot=parseInt(row.id.slice(-5),16)||0;
    const received=now-clamp(serverNow-row.updated,0,12000)-clamp(roundTrip/2,0,850);
    const next={...row,received,label:row.name||row.handle,
      name:row.edge===IMPORTED?"imported":"free",kit:row.outfit?.[0]??(1+slot%5),lane:row.lane??(slot%2?.66:2.45)};
    if(old){
      const duplicate=acquired(row)<=acquired(old);
      const prior=duplicate?priorPoll.get(old):observation(old);
      if(prior)priorPoll.set(next,prior);
      // Keep new social metadata without refreshing an old observation.
      if(duplicate)Object.assign(next,observation(old));
    }
    return next;
  });
}

// Coast to rest when a packet is late, rather than freezing at full cadence.
export function forecast(row,now,prior){
  const age=clamp((now-row.received)/1000,0,5);
  // A peer's recorded position predates the server receipt. Apply the
  // bounded offset once, without advancing freshness, race or ride totals.
  // Two out-of-phase 1.6 s polls can span 3.2 s even on a healthy link.
  const timed=Number.isInteger(row.sampleMs)&&row.sampleMs>=0&&row.sampleMs<=750;
  const offset=timed?row.sampleMs*.001:0,coast=timed?1.5:2;
  const slow=clamp((age-(5-coast))/coast);
  const elapsed=offset+age-.5*coast*slow*slow;
  let speed=row.speed,distance=speed*elapsed,lane=row.lane;
  // Only infer motion from independent, recent physics ticks on a connected
  // stretch of road. U-turns, relocations and unclocked clients start afresh.
  if(prior&&timed&&Number.isInteger(prior.sampleMs)&&speed>0){
    const dt=(acquired(row)-acquired(prior))*.001;
    const gap=dt>=.07&&dt<=1.8?roadGap(prior,row):null;
    const expected=.5*(prior.speed+speed)*dt;
    if(gap!==null&&gap>=0&&Math.abs(gap-expected)<=.4+.25*expected){
      // Continue the measured effort for at most 350 ms, then hold speed
      // until the usual dropout coast. Integrate only up to a full stop.
      const a=clamp((speed-prior.speed)/dt,-4.8,2.7);
      const horizon=Math.min(elapsed,.35,a<0?-speed/a:a>0?(35-speed)/a:Infinity);
      distance+=a*horizon*(elapsed-.5*horizon);
      speed=clamp(speed+a*horizon,0,35);
      if(Number.isFinite(lane)&&Number.isFinite(prior.lane)){
        const rate=Math.min(lineRate,.42*speed);
        lane=clamp(lane+clamp((lane-prior.lane)/dt,-rate,rate)*Math.min(elapsed,.35),-3.45,3.45);
      }
    }
  }
  return travel({...row,lane,speed:speed*(1-slow)},distance);
}

// A packet can land between recorder ticks. Earlier substeps may use the
// previous sample of a still-visible rider, never a measurement from the
// future. Do not keep anyone who disappeared from the latest response.
export function riderTimeline(riders,previous=[],poses){
  const byId=new Map(previous.map(r=>[r.id,r]));
  const polls=riders.map(r=>[byId.get(r.id),r]);
  return now=>{
    const result=[];
    for(const pair of polls){
      const row=pair[1].received<=now?pair[1]:pair[0];
      if(!row||row.received>now)continue;
      // Compare the acquisition time of each pose. A slow poll may arrive
      // after a faster frame. Keep the roster, outfit and gestures from HTTP.
      const history=poses?.get(row.id);
      let latest=row,prior=priorPoll.get(row);
      if(prior&&(prior.received>now||acquired(row)-acquired(prior)<70))prior=undefined;
      if(history)for(let k=history.length-1;k>=0;k--){
        const pose=history[k];
        if(pose.received>now)continue;
        if(acquired(pose)>=acquired(latest))latest=pose;
        else if(acquired(latest)-acquired(pose)>=70){
          if(!prior||acquired(pose)>acquired(prior))prior=pose;
          break;
        }
      }
      if(now-latest.received>=12000)continue;
      // The poll and relay can report one tick a few milliseconds apart.
      // Use the closest distinct baseline, never the interval between uploads.
      for(const poll of pair)if(poll&&poll.received<=now&&acquired(latest)-acquired(poll)>=70&&
        (!prior||acquired(poll)>acquired(prior)))prior=poll;
      result.push(forecast(latest===row?row:{...row,...latest},now,prior));
    }
    return result;
  };
}

// Render-only pursuit in road metres. A new sample changes the target, never
// the previous rendered pose. The recorder, race clock and trainer use raw data.
export function riderMotion(){
  const tracks=new Map();
  let started=false;
  return (targets,now,local)=>{
    const first=!started,seen=new Set(),occupied=local?[local]:[];
    if(targets.length)started=true;
    // Real riders keep their lines before local traffic moves aside. Resolve
    // ties independently of network arrival order. Only the drawing moves.
    const order=targets.slice().sort((a,b)=>Number(!!a.ambient)-Number(!!b.ambient)||(a.id<b.id?-1:a.id>b.id?1:0));
    const result=order.map(t=>{
      const id=t.id;
      seen.add(id);
      const prev=tracks.get(id);
      const dt=prev?(now-prev.time)/1000:Infinity;
      const live=Number.isFinite(t.received);
      // A stale wheel coasts out of view over the final 1.5 s. The drawing
      // can then reappear at its new location without a synthetic sprint.
      // Never change membership, drafting, timing or a recorded position.
      const visibility=live?1-smooth((now-t.received-3500)/1500):1;
      const rejoining=live&&prev&&t.received>prev.pose.received&&now-prev.pose.received>=5000;
      let pose={...t},continuous=false;
      const close=[];
      for(const r of occupied){
        if(t.ambient&&t.dir!==r.dir){
          // Both lanes are rider-relative. An approaching rider looks
          // across briefly and leaves room if we cross the centre line.
          if(r!==local&&r.lane>=0)continue;
          const d=roadViewGap(r,t);
          if(d==null)continue;
          const closing=t.speed+r.speed;
          if(r===local&&d>0&&d<closing*.9&&closing>2)
            pose.glance=.36*Math.sign(-(r.lane??1.41)-t.lane)*smooth((.9-d/closing)/.4)*smooth(d/2);
          if(d>=-2.25&&d<2.25+closing*.9)close.push(-r.lane);
          continue;
        }
        const d=roadGap(t,r);
        if(d==null)continue;
        if(r===local&&(t.role!=null||t.pacer||t.ambient)&&Math.abs(d)<3&&Math.abs(t.lane-r.lane)>.65)
          pose.glance=Math.sign(r.lane-t.lane)*smooth((3-Math.abs(d))/2);
        const projected=d+(r.speed-t.speed)*.65;
        if(Math.abs(d)<2.25||Math.abs(projected)<2.25||d*projected<0)close.push(r.lane);
      }
      let line=t.lane;
      if(close.some(x=>Math.abs(line-x)<.77)){
        const side=prev?.pose.lane<line?-1:1;
        for(let n=1;n<=16;n++){
          const x=line+(n%2?side:-side)*Math.ceil(n/2)*.84;
          if(Math.abs(x)<=3.25&&(!t.ambient||x>=.5)&&close.every(v=>Math.abs(x-v)>=.77)){line=x;break;}
        }
      }
      if(visibility>0)occupied.push({...t,lane:line});
      pose.lane=line;
      if(prev && !rejoining && dt>=0 && dt<1 && prev.pose.dir===t.dir){
        const p={...prev.pose};
        // Honour late fork choices before extrapolating across the seam.
        if(p.edge===t.edge){
          p.name=t.name;p.pick=t.pick;
          // Both Earth branches share a single edge. Once the target has
          // crossed, its pick is for the *next* junction. Follow its actual
          // exit until the trailing rendered wheel has crossed as well.
          const j=earthJunction(p);
          if(j&&j.distance<95)for(let i=0;i<j.options.length;i++){
            const after=wrap((t.s-j.options[i].s)*p.dir,roads[IMPORTED].length);
            if(j.distance+after<95)p.pick=i;
          }
        }
        else if(p.edge!==IMPORTED&&t.edge!==IMPORTED&&fork(p).i===t.edge%8)p.pick=roadPick(t.edge);
        const gap=roadGap(p,t);
        // A late hard stop can land behind an already stationary drawing.
        // Rejoin there under the same fade as a discontinuous route change
        // instead of rolling backwards or permanently parking ahead.
        const overrun=live&&t.speed===0&&p.speed<.08&&gap<-.08;
        if(gap!==null&&Math.abs(gap)<95&&!overrun){
          continuous=true;
          // Track smooth changes in the forecast directly. Only the residual
          // error after a packet correction needs spring-like pursuit.
          const dv=live?clamp(t.speed-prev.speed,-4.8*dt,2.7*dt):0;
          const dl=live?clamp(line-prev.line,-lineRate*dt,lineRate*dt):0;
          const desired=clamp(t.speed+clamp((gap-(t.speed-.5*dv)*dt)*1.5,-7,7),0,40);
          const speed=Math.max(0,p.speed+clamp(dv+(desired-p.speed-dv)*(-Math.expm1(-dt*6)),-9*dt,8*dt));
          const step=(speed+p.speed)*.5*dt;
          const pos=travel(p,step);
          const side=line-p.lane;
          const lateral=clamp(dl+(side-dl)*(-Math.expm1(-dt*9)),-1.65*dt,1.65*dt);
          const lane=p.lane+clamp(lateral,Math.min(0,side),Math.max(0,side));
          pose={...pose,edge:pos.edge,s:pos.s,dir:pos.dir,pick:pos.edge===t.edge?pos.pick??t.pick:pos.pick,lane,speed};
        }
      }
      // A long render stall invalidates interpolation, but a wheel that
      // kept moving on the same road must still be visible. Repeated slow
      // frames would otherwise keep restarting the fade at zero opacity.
      if(prev&&dt>=1&&!rejoining&&prev.pose.dir===t.dir){
        const gap=roadGap(prev.pose,t);
        continuous=gap!=null&&gap>=-.08&&gap<=Math.min(95,40*dt+2);
      }
      // A genuine U-turn, a replaced ride or a long outage has no
      // continuous path. Fade into its new position without crossing terrain.
      pose.opacity=Math.min(visibility,first?1:continuous?prev.pose.opacity+dt*3.2:0);
      tracks.set(id,{time:now,pose,speed:t.speed,line});
      return {...pose};
    });
    for(const id of tracks.keys())if(!seen.has(id))tracks.delete(id);
    return result;
  };
}
