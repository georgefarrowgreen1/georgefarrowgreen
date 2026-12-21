import {stages,teams,standings,category,jerseys} from "./astra-expeditions.js";
import {h,icon} from "./ui.js";
import {continentProfile,continentRegions,continentRoutes} from "./astra-continent.js";
import {circuits,plan,publicRoads,VOLCANO,volcano,region,roadHeight} from "./alpine-course.js";
import {summits,tours,challenge,unlocks} from "./astra-expeditions.js";

export const titleOf=key=>summits.find(s=>s.key===key)?.name||circuits[key]?.name;
export const distanceOf=key=>summits.find(s=>s.key===key)?.length||plan(key).length;
export const courseList=()=>[
  ...summits.map(s=>[s.key,s.name]),
  ...Object.entries(circuits).filter(([key])=>key!=="free"&&key!=="imported").map(([key,c])=>[key,c.name])
];
// Landmarks stay attached to the same road metres when a ride reverses.
const islandSites=[
  [volcano.bridges[0],"Harbour bridge"],
  ...volcano.flows.map((span,i)=>[span,volcano.flowNames[i]]),
  [volcano.tunnel,"Lava tunnel"],
  [volcano.bridges[1],"North bridge"]
];
export function islandFeature({edge,s}){
  if(edge!==VOLCANO)return;
  for(const [[a,b],name] of islandSites)if(s>=a&&s<b)return name;
}

// Search includes accents, punctuation variants and the regions a route
// crosses. Only the currently installed private course can appear here.
function routeText(value){
  return value.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/['’]/g,"").replace(/[^\p{L}\d]+/gu," ").trim();
}
export function matchRoutes(routes,query,filter="all"){
  const words=routeText(query).split(" ");
  return routes.filter(row=>(filter==="all"||filter===row.terrain||filter==="favorites"&&row.favorite)
    &&words.every(word=>row.search.includes(word)));
}

// Sample by metres along the actual itinerary. No travel(), rider-state
// changes or new GPX/summit installations while browsing.
function circuitProfile(route,dir){
  let index=0,start=0;
  return Array.from({length:65},(_,j)=>{
    const fraction=j/64,s=fraction*route.length;
    while(index+1<route.list.length&&s>start+route.list[index].length){
      start+=route.list[index++].length;
    }
    const road=route.list[index],offset=s-start;
    return [fraction,roadHeight(road.id,dir===1?offset:road.length-offset)];
  });
}
export function routeChoices(current="free",direction=1,favorites=[]){
  const rows=[];
  function add(id,name,place,keywords,defaultDir,describe){
    const saved=favorites.filter(f=>f.route===id).map(f=>f.dir);
    const dirs=new Set(saved);
    if(id===current)dirs.add(direction);
    if(!dirs.size)dirs.add(defaultDir);
    for(const dir of dirs){
      const {length,gain,profile,steepest=0,grade}=describe(dir);
      const terrain=id==="free"?"free":grade||gain>=length*.015||steepest>=.1&&gain>200?"climb":
        gain<=length*.004&&steepest<=.05?"flat":"rolling";
      const selected=current===id&&dir===direction,favorite=saved.includes(dir);
      rows.push({id,name,place,dir,length,gain,terrain,profile,grade,selected,favorite,
        search:routeText([name,place,keywords,terrain].join(" "))});
    }
  }
  for(const [id,c] of Object.entries(circuits)){
    if(id==="imported"&&current!==id)continue;
    if(id==="free"){
      add(id,c.name,"Lago Alba",c.kind,direction,()=>({length:0,gain:0}));
      continue;
    }
    const place=id==="imported"?"Your route":id==="volcano"?region(VOLCANO):id.startsWith("region")?region(24+c.start):
      c.regional?"Regions":region(plan(id).list[0].id);
    const keywords=id==="volcano"?["Lago Alba island crater flows",c.kind,...islandSites.map(([,name])=>name)].join(" "):
      id!=="imported"&&!c.regional?"Lago Alba "+c.kind:c.kind;
    add(id,c.name,place,keywords,direction,dir=>{
      const route=plan(id,dir);
      return {...route,profile:circuitProfile(route,dir)};
    });
  }
  for(const {key,name,length,grade} of summits){
    // On sustained climbs show average gradient instead of a straight sparkline.
    add(key,name,"Summits","summit mountain pass",1,dir=>({
      length,gain:dir===1?length*grade:0,grade:dir*grade
    }));
  }
  for(const route of continentRoutes){
    const {id,name,length,gain,sections}=route;
    const regions=sections.map(s=>continentRegions.find(r=>r.id===s.region).name);
    const keywords=[route.kind,...regions,...sections.flatMap(s=>[s.name,s.from,s.to])].join(" ");
    add(id,name,regions[0],keywords,1,dir=>{
      const profile=continentProfile(route);
      if(dir===1)return {length,gain,profile};
      return {length,gain:gain+profile[0][1]-profile.at(-1)[1],profile:profile.reverse().map(([x,y])=>[1-x,y])};
    });
  }
  // Offer an easy bay loop, the rolling island and one summit before sorting
  // by distance. The shortest roads in the catalogue are all hard climbs.
  const first=["free","pass0","volcano","summit1","region4"];
  const priority=r=>r.selected?-2:r.favorite?-1:first.includes(r.id)?first.indexOf(r.id):first.length;
  return rows.sort((a,b)=>priority(a)-priority(b)||a.length-b.length||a.gain-b.gain);
}

export function duration(t){
  const s=Math.round(t);
  return (s>=3600?Math.floor(s/3600)+"h ":"")+Math.floor(s%3600/60)+"m "+s%60+"s";
}

// The approach lives in the existing junction heading. Only the distance
// changes on each tick. A separate live region announces route changes.
export function junctionHeading(metric){
  const arrow=icon("level",17,2.6),hint=h("span"),name=h("span.al-exit"),range=h("span.al-remaining");
  const el=h("b.al-junction",{"aria-hidden":"true"},arrow,hint,name,range);
  let previous;
  function update(metres,choice){
    if(previous!==choice){
      previous=choice;
      arrow.style.transform="rotate("+(choice.angle-Math.PI/2)+"rad)";
      hint.textContent=choice.hint;
      name.textContent=choice.name;
    }
    const distance=Math.max(0,metres);
    const label=distance<1?"Now":Math.round(metric?distance:distance/.9144)+(metric?" m":" yd");
    if(range.textContent!==label){
      // (rewritten in place: replacing the text node restyles the whole ride screen, twice a second on the approach)
      if(range.firstChild)range.firstChild.data=label;else range.textContent=label;
      range.classList.toggle("al-close",distance<=40);
      range.style.setProperty("--covered",Math.round(100*Math.max(0,1-distance/220))+"%");
    }
    return label;
  }
  return {el,update};
}
export function deck({book,offline,launch,btn,far,current,events,board}){
  const week=challenge(),won=book.weeks[week.week],awards=unlocks(book);
  const links=h("div.ax-links",{role:"group","aria-label":"Ride challenges and events"});
  const body=h("div.ax-body",{id:"ax-deck-panel"});
  const deck=h("section.ax-deck",{},links,body);
  const score=key=>book.records[key];
  const jump=(key,detail)=>btn([h("strong",{},titleOf(key)),h("small",{},detail||far(distanceOf(key))),
    h("b",{},score(key)?duration(score(key).seconds):"Ride →")],()=>launch(key),".ax-row");
  const races=()=>h("div",{},h("div.ax-poster",{},h("small",{},"THIS WEEK"),h("strong",{},titleOf(week.key)),
    h("span",{},far(distanceOf(week.key))+" · "+(won?"Medal earned":"Community challenge")),
    btn("Select ride",()=>launch(week.key)),!offline&&btn("Leaderboard",()=>board(week.key))),
    h("h4",{},"Stage tours"),tours.map(([name,keys])=>{
      const n=keys.filter(key=>!!score(key)).length;
      return h("details.ax-tour",{},h("summary",{},name,h("span",{},n+" / "+keys.length)),keys.map(k=>jump(k)));
    }));
  const peaks=()=>h("div",{},h("h4",{},"Signature climbs"),summits.map(s=>h("div.ax-mountain",{},
    jump(s.key,far(s.length)+" · "+(s.grade*100).toFixed(1)+"% · "+s.peak.toLocaleString("en-GB")+" m"),
    !offline&&btn("Times",()=>board(s.key)))));
  const grand=()=>{
    const rounds=book.tour||[],next=rounds.length,club=id=>id?teams[id]:book.club?.name||teams[0];
    const {gc,leaders,clubs}=standings(rounds);
    const gap=(n,first)=>n===first?duration(n):"+"+duration(n-first);
    return h("div.ax-grand",{},
      h("div.ax-poster",{},h("small",{},"GRAND TOUR   /   "+next+" OF "+stages.length),
        h("strong",{},next<stages.length?titleOf(stages[next][0]):"Tour complete"),
        h("span",{},category(book.rating)+" · 7 virtual teams · Equal equipment"),
        next<stages.length&&btn("Ride stage "+(next+1),()=>launch(stages[next][0],null,null,next))),
      gc.length>0&&h("div.ax-leaders",{},Object.entries(jerseys).map(([key,[name]])=>
        h("div",{"data-class":key},h("small",{},name+" · "+({gc:"Time",points:"Points",mountain:"KOM"})[key]),
          h("strong",{},leaders[key]?.name||"—")))),
      gc.length>0&&h("details",{},h("summary",{},"Overall · P"+(1+gc.findIndex(r=>!r.id))+" of "+gc.length),
        gc.map((r,i)=>h("div.ax-split",{},h("b",{},(i+1)+"  "+r.name),h("small",{},club(r.team)+" · "+r.points+" pts"),gap(r.seconds,gc[0].seconds))),
        h("h4",{},"Teams · best two times per stage"),
        clubs.map((c,i)=>h("div.ax-split",{},h("b",{},(i+1)+"  "+club(c.id)),gap(c.seconds,clubs[0].seconds)))),
      stages.map(([key,kind],i)=>{
        const place=rounds[i]?.findIndex(q=>!q.id);
        return h("div.ax-leg",{"aria-current":next===i?"step":null},h("b",{},String(i+1).padStart(2,"0")),
          h("div",{},h("strong",{},titleOf(key)),h("small",{},kind+" · "+far(distanceOf(key)))),
          rounds[i]&&h("span",{},"P"+(place+1)));
      }));
  };
  const passport=()=>h("div",{},
    h("div.ax-stats",{},[[far(book.distance),"Distance"],[book.peaks.length,"Summits"],
      [book.roads.length+" / "+publicRoads.length,"Roads"],[Object.keys(book.weeks).length,"Weekly medals"]]
      .map(([value,caption])=>h("div",{},h("b",{},value),h("small",{},caption)))),
    h("div.ax-stats",{},[[Math.round(book.gain).toLocaleString()+" m","Ascent"],[category(book.rating),"Category"],
      [book.rating||1000,"Race rating"],[book.wins||0,"Race wins"]].map(([n,title])=>h("div",{},h("b",{},n),h("small",{},title)))),
    h("h4",{},"Trophy room"),
    (book.honours||[]).map(name=>h("div.ax-award",{"data-earned":"yes"},icon("mountain",18),h("b",{},name))),
    h("small",{},"Saved rides on this device · "+book.rides),
    [["First summit","Summit jersey",awards.jersey],["50 km","Gold aero wheels",awards.wheels],["Three summits","Aurora bike",awards.bike]]
      .map(([need,reward,earned])=>h("div.ax-award",{"data-earned":earned?"yes":"no"},
        icon("mountain",18),h("b",{},reward),h("small",{},earned?"Unlocked":need))),
    book.peaks.length>0&&h("p",{},book.peaks.map(key=>titleOf(key)||key).join(" · ")),
    h("h4",{},"Course medals · "+Object.keys(book.records).length+" / "+courseList().length),
    courseList().sort(([a],[b])=>Number(!!score(b))-Number(!!score(a))).map(([k])=>h("div.ax-mountain",{},jump(k),!offline&&btn("Times",()=>board(k)))));
  const tabs=[["Grand Tour",grand,"medal"],["Climbs",peaks,"mountain"],["Tours",races,"ride"],["Passport",passport,"bookmark"],["Events",events,"calendar"]];
  if(offline)tabs.pop();
  let selected=-1;
  tabs.forEach(([label,render,glyph],i)=>{
    const button=btn([icon(glyph,22,1.75),h("span",{},label)],()=>{
      selected=selected===i?-1:i;
      Array.from(links.children).forEach((b,j)=>b.setAttribute("aria-expanded",String(j===selected)));
      body.replaceChildren();
      if(selected>=0&&current())body.append(render());
    });
    button.setAttribute("aria-controls",body.id);
    button.dataset.astraDeck=label;button.setAttribute("aria-expanded","false");links.append(button);
  });
  return deck;
}

// Artwork for the ride menus. Draw once, without opening a second WebGL
// context while the main renderer is suspended or waiting for a broadcast.

function gradient(c,x,y,u,v,...stops){
  const g=c.createLinearGradient(x,y,u,v);
  stops.forEach((colour,i)=>g.addColorStop(i/(stops.length-1),colour));
  return g;
}
function path(c,shape,colour,width=0){
  const p=typeof shape==="string"?new Path2D(shape):shape;
  if(width){c.strokeStyle=colour;c.lineWidth=width;c.stroke(p);}
  else{c.fillStyle=colour;c.fill(p);}
}
function disc(c,x,y,r,colour,width=0){
  const p=new Path2D();
  p.arc(x,y,r,0,Math.PI*2);
  path(c,p,colour,width);
}

// Use the slopes of a fractured height field to decide which faces catch
// the sun and which retain snow. Calculate only the exposed mountain band.
function paintSnowFace(temp,crest,rand,light){
  const {abs,max,min,floor}=Math;
  const sat=n=>min(1,max(0,n));
  const texture=new Float32Array(65536);
  const index=(x,y)=>(y&255)*256+(x&255);
  for(let step=64;step;step>>=1){
    const s=2*step;
    for(let y=0;y<256;y+=step)for(let x=0;x<256;x+=step){
      if(!(x%s||y%s))continue;
      const dx=x%s,dz=y%s;
      texture[index(x,y)]=.5*(texture[index(x-dx,y-dz)]+texture[index(x+dx,y+dz)])+(rand()-.5)*step;
    }
  }
  function rough(x,y){
    const a=floor(x),b=floor(y),u=x-a,v=y-b;
    return (1-v)*((1-u)*texture[index(a,b)]+u*texture[index(a+1,b)])+
      v*((1-u)*texture[index(a,b+1)]+u*texture[index(a+1,b+1)]);
  }
  temp.width=1600;temp.height=290;
  const stone=temp.getContext("2d"),pixels=stone.createImageData(1600,290);
  const above=new Float32Array(1600),slope=new Float32Array(1601);
  for(let i=0;i<=1600;i++){
    for(let j=-6;j<=6;j++)slope[i]+=crest[min(1600,max(i+j,0))]/13;
  }
  let grain=77179;
  for(let j=0;j<290;j++){
    const y=150+j,t=j/360,haze=sat((t-.26)*1.53);
    const inv=1/(1+t*.72);
    let left=0,horizon=-1e4;
    for(let x=0;x<1600;x++){
      if(y<crest[x]-1){horizon=-1e4;continue;}
      const base=x<325?104:x<897?526:1290;
      const u=base+(x-base)*inv-36*t;
      const f=rough(u*.64+y*.1,y*.38),b=u+.38*f;
      const rock=rough(b*1.18,y*.66+f*.17);
      const ix=floor(u),off=u-ix;
      const z=y-slope[ix]*(1-off)-slope[ix+1]*off+f*.76+rock*.58;
      const dx=horizon< -9e3?1:z-left,dy=above[x]===0?1:z-above[x];
      above[x]=left=z;
      horizon=max(horizon-.36,z);
      const sun=x<325?sat(.24-dx*.98+dy*.23):(.28+.72*sat((z-horizon+11)*.1))*sat(.24+dx*.98+dy*.23);
      const snow=sat(1.29+dy*.62-abs(dx)*.54+f*.027-rock*.033-t*2.18);
      grain=(Math.imul(grain,1664525)+1013904223)|0;
      const shade=grain/429496730+min(18,max(-19,rock*.47));
      const r=(light?55:31)+snow*(light?101:73)+sun*(135-26*snow)+shade;
      const g=(light?79:42)+snow*(light?96:83)+sun*((light?49:36)+snow*25)+shade;
      const b1=(light?126:79)+snow*(light?92:93)+sun*(-31+snow*22)+shade;
      const m=(j*1600+x)*4;
      pixels.data[m]=r*(1-haze)+(light?157:99)*haze;
      pixels.data[m+1]=g*(1-haze)+(light?172:104)*haze;
      pixels.data[m+2]=b1*(1-haze)+(light?190:147)*haze;
      pixels.data[m+3]=255;
    }
  }
  stone.putImageData(pixels,0,0);
}

// A seeded still for the studio. One continuous composition crops to a
// central pass on a phone, leaving quieter ridges behind desktop controls.
let lastBackdrop;
export function alpineBackdrop(light=false,width=innerWidth,height=innerHeight){
  const scale=Math.min(1.6,Math.max(1.25,width/1600,height/800,devicePixelRatio*.81));
  const size=Math.round(scale*200)*8;
  const panel=h("canvas.as-backdrop",{width:size,height:size*5/8,"aria-hidden":"true"});
  const c=panel.getContext("2d",{alpha:false});
  if(!c)return panel;
  const prior=lastBackdrop?.ref.deref();
  if(prior?.width===size&&lastBackdrop.light===light){
    c.drawImage(prior,0,0);
    lastBackdrop.ref=new WeakRef(panel);
    return panel;
  }
  const k=size/1600;
  c.scale(k,k);
  let seed=38103;
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  const {sin}=Math;
  const wash=(a,b,...stops)=>gradient(c,0,a,0,b,...stops);
  const band=(a,b,colour)=>{c.fillStyle=colour;c.fillRect(0,a,1600,b-a);};
  function bloom(x,y,w,h,...colours){
    c.save();c.translate(x,y);c.scale(w,h);
    const g=c.createRadialGradient(0,0,0,0,0,1);
    colours.forEach((s,i)=>g.addColorStop(i/(colours.length-1),s));
    c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
  }
  const X=364,Y=245,waterline=552;
  band(0,waterline,light?wash(0,430,"#488bb5","#91c9db","#f9dbba","#ff9374","#ffd8ad"):
    wash(0,416,"#102040","#2b4671","#96728b","#ff836c","#ffc492"));
  bloom(X,Y,690,290,light?"#fff7d9":"#ffd298","#ff9a6966","#ff9e7200");
  // Stretched cirrus and the last stars above the pass.
  if(!light)for(let i=0;i<550;i++){
    const x=rand()*1600,y=rand()**2*184;
    c.globalAlpha=rand()*.75*(1-y/188);
    disc(c,x,y,.23+.82*rand()**4,"#fff2db");
  }
  seed=38103; // The ridges stay put when the appearance changes.
  c.globalAlpha=1;
  for(let i=0;i<27;i++){
    const x=rand()*1600,y=rand()*256+28,w=42+rand()*173;
    for(let j=0;j<6;j++){
      const offset=(rand()-.5)*w;
      bloom(x+offset,y+offset*.056+rand()*9,w*rand()+31,rand()*9+2,light?"#fff9df31":"#ff9a8d24","#ffead700");
    }
  }
  bloom(X,Y,290,196,"#ffb576","#ff936674","#ff8a6d00");
  bloom(X,Y,105,97,"#fffac2","#ffe59070","#ffbc8000");
  bloom(X,Y,194,6,"#fffbdc9e","#fff2cb00");
  // Reusable serrated ridgelines, in the same reference frame as the water.
  function ridge(keys,roughness,colour){
    const line=new Float32Array(1601);
    function divide(a,b,u,v,jitter){
      if(u-a===1){line[a]=b;line[u]=v;return;}
      const x=(a+u)>>1,y=b+(v-b)*(x-a)/(u-a)+jitter*(rand()-.5);
      divide(a,b,x,y,jitter*.64);divide(x,y,u,v,jitter*.64);
    }
    for(let i=1;i<keys.length;i++)divide(...keys[i-1],...keys[i],roughness);
    const p=new Path2D();p.moveTo(0,waterline);
    for(let x=0;x<=1600;x++)p.lineTo(x,line[x]);
    p.lineTo(1600,waterline);p.closePath();path(c,p,colour);
    return line;
  }
  ridge([[0,235],[174,176],[226,243],[267,227],[375,299],[450,226],[575,212],[707,244],[835,191],[928,269],[1064,216],[1214,251],[1384,185],[1600,235]],
    34,light?wash(182,360,"#b298a3","#dcb3a0","#ffcb95"):wash(182,360,"#956079","#d87972","#ffa57a"));
  ridge([[0,237],[139,219],[230,294],[264,279],[334,338],[376,314],[448,276],[601,304],[818,228],[897,319],[1064,243],[1282,301],[1491,237],[1600,342]],
    25,light?wash(202,376,"#747795","#aa8ca0","#efb193"):wash(202,376,"#644868","#955671","#ea876e"));
  // Elevation controls for the snow massif. Fracture the rock with a
  // seamless height tile, then light its normals and trace a low sun over
  // each row. This needs no WebGL context whilst the garage is visible.
  const crest=ridge([[0,184],[42,198],[119,278],[159,241],[187,249],[234,306],[278,321],[332,396],
    [376,333],[409,313],[452,251],[470,263],[492,232],[506,215],[526,168],[541,180],[556,206],
    [584,237],[605,211],[633,260],[669,276],[721,334],[793,293],[836,272],[913,361],[1000,319],
    [1133,211],[1174,238],[1220,241],[1270,278],[1354,196],[1382,213],[1404,207],[1563,341],[1600,310]],17,"#667ba0");
  const temp=document.createElement("canvas");
  paintSnowFace(temp,crest,rand,light);
  c.drawImage(temp,0,150);
  band(422,445,light?wash(422,440,"#9dacbe00","#9dacbe"):wash(422,440,"#63689300","#636893"));
  bloom(X,281,276,164,"#ffdfa890","#ff9e6544","#ffb27a00");
  bloom(X,322,405,64,"#ffc69d70","#ffc69d00");
  disc(c,X,Y,light?14:13,"#fffef4");
  bloom(864,314,390,66,"#ffd3b265","#ffd3b200");
  ridge([[0,272],[87,301],[148,362],[198,337],[308,410],[387,388],[455,414],[584,360],[653,389],[842,296],[960,392],[1100,363],[1292,328],[1506,363],[1600,304]],
    16,light?wash(284,501,"#426387","#7184a2","#dfb39d"):wash(284,501,"#293557","#655581","#c77b7d"));
  bloom(X,381,326,91,"#ffa47d81","#ff966700");
  ridge([[0,327],[157,397],[250,406],[330,454],[418,433],[502,463],[660,387],[724,401],[873,344],[1012,431],[1154,379],[1265,413],[1456,326],[1600,299]],
    15,light?wash(330,506,"#20496d","#52779a","#aba8b2"):wash(330,506,"#1b2548","#3e446a","#9180a0"));
  function forest(keys,shade,height,step){
    const top=ridge(keys,9,shade);
    c.fillStyle=shade;
    for(let i=0;i<1600;i+=step){
      const s=height*(.41+rand()**2);
      c.beginPath();c.moveTo(i-s*.21,top[i]+4);c.lineTo(i,top[i]-s);
      c.lineTo(i+s*.21,top[i]+4);c.fill();
    }
  }
  forest([[0,379],[125,419],[177,464],[355,502],[522,469],[651,418],[683,436],[928,374],[1014,456],[1278,398],[1447,423],[1600,365]],
    light?wash(386,534,"#1b4060","#6392ae"):wash(386,534,"#151f3b","#505a86"),9,2);
  forest([[0,403],[87,439],[166,490],[333,539],[461,520],[570,482],[680,461],[759,402],[957,447],[1062,471],[1275,428],[1431,393],[1600,322]],
    light?wash(432,550,"#15354e","#387088"):wash(432,550,"#0f1830","#293e5e"),17,2);
  bloom(X,506,424,52,light?"#fff3c495":"#ffc2b555","#ffcbb300");
  // Reflection taken from the actual completed sky and mountains. Narrow
  // horizontal strips carry the small ripples out from the leeward shore.
  band(waterline,1000,light?wash(552,1000,"#9fcbd5","#367f92","#163a52"):wash(552,1000,"#647099","#244f6f","#101e34"));
  temp.width=1200;temp.height=345;
  temp.getContext("2d").drawImage(panel,0,(waterline-460)*k,size,460*k,0,0,1200,345);
  c.save();c.translate(0,waterline);c.scale(1,-1);
  c.drawImage(temp,0,-460,1600,460);
  for(let j=0;j<452;j+=2.1+j*.042){
    const d=rand()-.5,f=1+j*.032,strip=2.1+j*.042;
    c.drawImage(temp,0,(456-j+d*f)*.75,1200,strip,d*f,-j-strip,1600,strip);
  }
  c.restore();
  band(waterline,1000,light?wash(552,1000,"#497f9b4d","#2a778bc4","#12364af9"):wash(552,1000,"#1e426688","#182f55b8","#101931f9"));
  bloom(X,597,174,40,light?"#ffd6b664":"#f892805e","#f7b98300");
  for(let i=0;i<1060;i++){
    const y=rand()**1.83*446,w=(1+rand()*24)*(1+y/295),x=rand()*1600;
    c.fillStyle=rand()<.5?"#ffefff24":"#06162f18";
    c.fillRect(x,waterline+y,w,.2+rand()*.52);
  }
  for(let i=0;i<185;i++){
    const d=rand()**1.95*327;
    c.globalAlpha=(1-d/327)*rand();
    c.fillStyle="#ffe8ad";
    c.fillRect(X+(rand()+rand()-1)*(d*.24+21),waterline+d,1+rand()*13,.33+rand()*.82);
  }
  c.globalAlpha=1;
  // Irregular individual firs silhouetted against the open water.
  const firs=Array.from({length:8},()=>{
    const p=new Path2D();p.moveTo(-.009,0);p.lineTo(.009,0);p.lineTo(.006,-.88);p.lineTo(-.006,-.88);
    for(const d of [-1,1]){
      p.moveTo(0,-1);
      for(let i=1;i<40;i++){
        const y=i/47-1,w=(.013+i*.0051)*(.44+rand()*.7)*d;
        p.lineTo(.11*w,y-.022);
        p.lineTo(.73*w,y+.021);p.lineTo(.63*w,y+.003);
        p.lineTo(w,y+.044);p.lineTo(.56*w,y+.037);
        p.lineTo(.72*w,y+.069);p.lineTo(.4*w,y+.037);p.lineTo(0,y+.021);
      }
      p.closePath();
    }
    return p;
  });
  function bank(keys,colour,height,count){
    const [a,b]=keys[0],[u,v]=keys[1];
    const shape=new Path2D();shape.moveTo(a,b);
    const curve=f=>b+(v-b)*f+sin(5*f)*7+sin(31*f)*3+sin(83*f)*1.9;
    for(let i=1;i<=120;i++)shape.lineTo(a+(u-a)*i/120,curve(i/120));
    const [x,y]=keys[2],[w,z]=keys[3];
    const bottom=y>870;
    if(bottom)shape.bezierCurveTo(u+(x-u)*.37,v+4,x,y,w,z);
    else{
      shape.lineTo(x,y);
      for(let i=1;i<=80;i++)shape.lineTo(x+(w-x)*i/80,y+(z-y)*i/80+rand()*1.7);
    }
    shape.closePath();path(c,shape,colour);
    if(!bottom){
      const halo=wash(y,y+47,light?"#0619286a":"#05142c9f","#081e3000");
      c.fillStyle=halo;
      for(let i=0;i<46;i++){
        const t=i/46,r=rand()*15;
        c.fillRect(x+(w>x?1:-1)*(t*62-r),y+i,w-x,.65+rand());
      }
    }
    c.fillStyle=colour;
    for(let i=0;i<count;i++){
      const f=rand(),x=a+(u-a)*f,s=(height*(1-f)+23)*(.31+rand()**2);
      c.save();c.translate(x,curve(f)+6);c.scale(s,s);
      c.fill(firs[i%8]);c.restore();
    }
  }
  const dusk=light?"#123646":"#101c31",deep=light?"#082638":"#091426";
  bank([[0,418],[289,593],[304,599],[0,622]],dusk,116,98);
  bank([[1600,363],[571,618],[525,624],[1600,674]],dusk,154,365);
  bank([[0,525],[181,652],[240,674],[0,702]],deep,194,86);
  const bankSeed=seed;
  if(!light)for(let i=0;i<47;i++){
    const x=485+rand()**.88*215,y=551-rand()**1.2*16;
    bloom(x,y,6,4,"#ff883530","#ff994400");
    disc(c,x,y,.22+rand()*.85,"#ffd9a9d6");
    c.fillStyle="#ffb27452";c.fillRect(x-1,1105-y,3,1);
  }
  seed=bankSeed;
  bank([[1600,448],[668,697],[630,705],[1600,809]],deep,211,280);
  bank([[0,687],[377,886],[640,977],[0,1090]],deep,283,126);
  bank([[1600,623],[591,858],[62,1004],[1600,1060]],deep,318,295);
  band(896,1000,deep);
  for(const [x,y,s] of [[144,864,321],[220,875,255],[286,897,142],[293,893,113],[568,886,153],[614,887,206],[652,881,261]]){
    c.save();c.translate(x,y);c.scale(s,s);
    c.fillStyle=light?"#071f2a":"#08101f";c.fill(firs[x%8]);c.fillRect(-.008,-.91,.016,.91);c.restore();
  }
  band(784,1000,wash(784,987,light?"#05192500":"#07101f00",light?"#051925cc":"#07101fcc"));
  for(const [x,y,s] of [[279,207,1],[292,191,.76],[314,201,.55],[324,178,.54],[351,188,.42]]){
    c.save();c.translate(x,y);c.rotate(-.25+rand()*.46);c.scale(s,s);
    path(c,"M-9 -3Q-3 -4 0 0Q4 -4 10 -3Q4 -3 0 2Q-4 -2 -9 -3","#292842ca");
    c.restore();
  }
  if(typeof WeakRef==="function")lastBackdrop={light,ref:new WeakRef(panel)};
  return panel;
}

// The studio preview shares the renderer’s kit colours and wheel choices.
export function paintKit(canvas,kit,colour,style={}){
  const c=canvas.getContext("2d");
  c.setTransform(2,0,0,2,0,0);
  c.clearRect(0,0,570,236);
  c.lineJoin=c.lineCap="round";
  const [jersey,,design,model,tint,rim,helmet,shoes]=kit;
  const primary=style.primary||colour(jersey);
  const trim=i=>i===2?primary:i?"#172432":"#eef7ff";
  const dark="#071220",steel="#aec5d4",frame=style.framePaint||colour(tint);
  const line=(shape,colour,width)=>path(c,shape,colour,width);
  const kitShape=new Path2D("M83 28L89 18Q111 26 133 18L139 28L175 39Q186 44 191 62L202 96L166 111L159 89Q154 152 160 197Q111 211 62 197Q68 152 63 89L56 111L20 96L31 62Q36 44 47 39Z");
  c.save();c.clip(kitShape);path(c,kitShape,primary);
  const stripe=style.secondary||(jersey===6?"#49e4d1":"#122136");
  c.fillStyle=stripe;
  if(design===1)c.fillRect(0,76,222,29);
  if(design===2)c.fillRect(111,0,111,210);
  if(design===3){c.save();c.rotate(-.53);for(let i=0;i<310;i+=27)c.fillRect(-140,i,350,10);c.restore();}
  if(design===5)for(let y=60;y<210;y+=34)c.fillRect(0,y,222,15);
  if(design===6){const fade=c.createLinearGradient(0,70,0,200);fade.addColorStop(0,primary);fade.addColorStop(1,stripe);c.fillStyle=fade;c.fillRect(0,70,222,145);c.fillStyle=stripe;}
  if(design===7){c.fillRect(0,0,72,215);c.fillRect(150,0,72,215);}
  if(design===4){
    path(c,"M38 154L111 89L190 152V215H38Z",stripe);
    path(c,"M38 135L111 70L190 133V140L111 77L38 142Z","#ffd576");
  }
  path(c,"M16 81L64 101V120H16ZM206 81L158 101V120H206ZM48 182Q111 199 174 182V215H48Z","#00102255");
  line("M43 33Q69 46 63 94M179 33Q153 46 159 94M84 28Q111 45 138 28","#00121a55",2);
  path(c,kitShape,gradient(c,20,0,202,0,"#ffffff22","#0002","#04102b80","#fff2","#fff0","#fff1","#04102b80","#0002","#ffffff22"));
  path(c,kitShape,gradient(c,0,20,0,200,"#ffffff40","#ffffff00","#0a101c30","#0a101c80"));
  line("M111 30V207","#1420338c",2);line("M113 31V202","#ffffff36",1);
  line("M111 36V42",steel,3);
  path(c,"M126 72L135 56L141 66L145 61L152 72H145L135 64L131 72Z","#fff");
  c.restore();
  line(kitShape,"#ffffff33",1.1);
  if(style.number){
    c.save();c.fillStyle="#f2f6ef";c.fillRect(81,116,60,36);
    c.textAlign="center";c.fillStyle=dark;c.font="bold 27px system-ui";
    c.fillText(String(style.number),111,143);c.restore();
  }
  path(c,"M89 18Q110 13 133 18Q112 36 89 18",dark);
  // Hubs, spokes and rims sit behind the frame.
  const depth=[4,11,11,13,8,3][rim]||4;
  const carbon=gradient(c,0,32,0,58,"#596475","#131a23","#020810","#1e2630");
  const mark=(size,ink)=>{
    c.save();c.transform(1,0,-.22,1,0,0);
    c.textAlign="center";c.font="1000 "+size+"px system-ui";c.fillStyle=ink;
    c.fillText("ASTRA",0,size*.36);c.restore();
  };
  for(const x of [293,479]){
    c.save();c.translate(x,147);
    const shadow=new Path2D();shadow.ellipse(0,63,75,6,0,0,2*Math.PI);path(c,shadow,"#01101c99");
    const weave=gradient(c,-30,-60,29,60,"#34404b","#090d11","#242c34","#070a0d","#292f35");
    if(rim===2&&x===293)disc(c,0,0,60,weave);
    else for(let i=0;i<20;i++){c.rotate(Math.PI/10);line("M3 1L0 59","#0e1622",.85);}
    disc(c,0,0,60,"#070a0f",model===4?10:7);
    disc(c,0,0,60,model===4?"#be9260":"#303742",.9);
    disc(c,0,0,57-depth/2,rim===3?"#e9ad45":rim===5?"#b9c2cb":weave,depth);
    disc(c,0,0,57-depth,"#71828e",.7);
    disc(c,0,0,63.5,"#8a9eae",.6);
    if(rim===1||rim===2||rim===4)for(let i=0;i<3;i++){
      c.rotate(2*Math.PI/3);c.save();c.translate(0,-50);
      mark(7.4,"#fcfeff");c.restore();
    }
    disc(c,0,0,12,"#8d9eaa",2);disc(c,0,0,5,dark);
    for(let i=0;i<6;i++){c.rotate(Math.PI/3);line("M2 3L0 11","#a9b7c1",1.6);}
    c.restore();
  }
  // Normal offsets vary by frame, while the crank and wheel centres stay
  // fixed. The same down tube section and ink thresholds drive the 3D kit.
  const section=[1,1.35,.72,1.51,1.1,1,1.12][model]||1;
  const [r,g,b]=frame.startsWith("#")?frame.slice(1).match(/../g).map(v=>parseInt(v,16)):frame.match(/\d+/g).map(Number);
  const ink=g>255*.7&&b>255*.62&&r<255*.51?"#ff1385":
    r*.25+g*.65+b*.1>255*.68?"#091019":"#f7fcff";
  const glint=["#ffffff5e","#ffffff31","#ffffff13"][style.finish]||"#ffffff5e";
  const mould=(shape,x,y,u,v)=>{
    path(c,shape,frame);
    path(c,shape,gradient(c,x,y,u,v,glint,"#ffffff08","#04162912","#0314215e"));
  };
  path(c,"M329 30H336L347 76H338Z",carbon);
  path(c,"M441 64L439 49L447 45H480L487 36L491 38L487 52H448L450 65Z",carbon);
  line("M441 49L448 46H478","#9eaaba",1);
  path(c,"M313 25Q326 27 356 26Q361 27 357 30L331 31Q311 31 313 25",dark);
  line("M316 26L355 27","#96a2ae",1);
  line("M320 30L333 34L350 30",dark,1.6);
  line("M480 49Q497 67 476 72L460 73",dark,6);
  line("M489 42L496 65L492 71",dark,3);
  line("M482 49Q495 66 477 70","#718595",1.2);
  if(model===3)line("M451 44L499 39L507 30",dark,4);
  // The cage mounts sit behind the painted frame, clear of the lettering.
  line("M364 126L367 126L363 112L359 113M395 120L391 116L402 104L407 108",dark,2.8);
  const d=5*section,f=model===4?7:d;
  // One uninterrupted shell around two counter-wound cutouts. Fillets at
  // the headset, seat stays and crank clear the tyre without visible seams.
  const shell=new Path2D(`M${340-d} 70Q${340-d} 68 338 68L420 60Q430 59 441 57
    Q451 54 454 63L458 74Q458 78 452 80Q447 82 ${438+d} ${79+d}
    L${378+d} ${149+d}Q376 166 367 ${157+d}L293 150Q288 148 292 144
    L${338-d} 96Q${345-d} 89 ${340-d} 70Z
    M${343+d} ${81+d}L${364+d} ${143-d}Q${369+d} ${151-d} ${378+d} ${138-d}
    L${433-d} ${85-d}Q${447-d} 64 424 66L358 ${70+d}Q${341+d} ${73+d} ${343+d} ${81+d}Z
    M${349-d} 100L302 141Q299 144 305 145L351 ${156-d}
    Q${366-d} ${157-d} ${364-d} 141Q${361-d} 113 ${354-d} 101Q${352-d} 98 ${349-d} 100Z`);
  mould(shell,388,64,397,183);
  path(c,shell,gradient(c,396,107,410,119,"#ffffff00","#ffffff15","#03142100","#03142120"));
  line(shell,"#dbffff4d",.75);
  mould(`M${451-f} 80L${451+f} 74Q469 99 482 146Q483 151 476 149Z`,457,112,470,107);
  line(`M${451-f} 81Q451 78 ${451+f} 75`,"#0d253e",.8);
  c.save();c.translate(409,113);c.rotate(-.86);mark(11.4*section,ink);c.restore();
  for(const [x,y,tilt] of [[374,124,-.298],[386,111,.70]]){
    c.save();c.translate(x,y);c.rotate(tilt);
    path(c,"M-6 0H6L7 -24L5 -28L7 -32L6 -36H-6L-7 -32L-5 -28L-7 -24Z",
      gradient(c,-7,0,7,0,"#0c1118","#36414a","#151a20","#03070d"));
    line("M-5 -36H5M0 -39V-41",dark,3);line("M-5 -34H5","#aab5ba",1);
    line("M-6 -22L-1 -16L2 -19L6 -14","#e1eaf1",1.7);
    line("M-7 0H7L6 -10H-6",dark,2.6);c.restore();
  }
  disc(c,479,147,3.8,dark);disc(c,479,147,1.4,steel);
  line("M294 136L373 140A17 17 0 0 1 373 174L303 174L286 150Z","#abbcca",1.5);
  for(let r=11;r>2;r-=2)disc(c,293,147,r,gradient(c,287,138,300,155,"#e6eaef","#65717d","#b9c6d0"),1.4);
  line("M293 147L286 158L303 174",dark,4);disc(c,293,147,3,dark);
  disc(c,371,157,16,gradient(c,356,142,386,172,"#424a50","#060a11","#222932","#080b0f"));
  disc(c,371,157,12,"#525866",.8);
  c.save();c.translate(371,157);
  for(let i=0;i<4;i++){c.rotate(Math.PI/2);disc(c,10,0,1,"#96a5b0");}
  c.restore();
  line("M371 157L395 176",dark,7);line("M390 176H402",steel,2);disc(c,371,157,3,steel);
  // Arrange the accessories beside the jersey, clear of both wheels.
  c.save();c.translate(-65,-13);c.scale(.93,.93);
  path(c,"M277 61Q269 32 305 31Q320 31 332 46L315 54Z",style.helmetPaint||trim(helmet));
  line("M283 48L301 39M291 50L310 40M307 47L317 42",dark,3);
  c.restore();
  c.save();c.translate(-273,15);
  path(c,"M468 173L481 178L493 174L503 182Q507 189 502 190L466 186Z",trim(shoes));
  line("M466 186L502 190",dark,3);line("M484 177L484 180M489 177L489 180","#526477",2);
  c.restore();
}

// A selection pill that slides between a group's pressed buttons on a spring, like a native segmented
// control. It only places a pseudo-element with custom properties: the buttons keep their own semantics.
// It follows the pressed button when the group or any button resizes, and when buttons are added or removed.
// How far a transform has scaled a box: its drawn size over its layout size. Layout sizes are whole pixels,
// so a difference under a pixel is rounding, not a transform.
export const pillScale=(drawn,laid)=>laid>0&&drawn>0&&Math.abs(drawn-laid)>.6?drawn/laid:1;
export function slidingPill(group){
  if(!group||group.dataset.pill!==undefined||typeof ResizeObserver!=="function")return;
  group.dataset.pill="";
  let frame=0;
  const place=()=>{
    cancelAnimationFrame(frame);
    const on=[...group.children].find(b=>b.getAttribute("aria-pressed")==="true");
    if(!on||!on.offsetWidth||!group.offsetWidth){group.classList.remove("as-pilled","as-pill-live");return;}
    // Anchor the pill to a group that is not positioned. Asked afresh each time: the group may first be
    // measured before its styles arrive, or in a short window where it does not stick, and an anchor left
    // on would then hold a sticky group (the settings areas) in the flow for good.
    group.classList.remove("as-anchor");
    if(getComputedStyle(group).position==="static")group.classList.add("as-anchor");
    const outer=group.getBoundingClientRect(),inner=on.getBoundingClientRect();
    // An entrance animation may be scaling the sheet or panel while this is first measured, and nothing
    // reports when it ends: work in the group's own layout pixels, or the pill stays that much too small.
    // (The same ratio takes out CSS zoom: the ride's drawers are zoomed on a very large screen, where a
    // box is measured as drawn but a length set here is zoomed again.)
    const sx=pillScale(outer.width,group.offsetWidth),sy=pillScale(outer.height,group.offsetHeight);
    const set=(k,v)=>group.style.setProperty(k,Math.round(v*10)/10+"px");
    set("--pill-x",(inner.left-outer.left)/sx-group.clientLeft);set("--pill-y",(inner.top-outer.top)/sy-group.clientTop);
    set("--pill-w",inner.width/sx);set("--pill-h",inner.height/sy);
    group.style.setProperty("--pill-r",getComputedStyle(on).borderTopLeftRadius);
    if(!group.classList.contains("as-pilled")){
      group.classList.add("as-pilled");
      // Appear in place first; slide only on later changes.
      frame=requestAnimationFrame(()=>group.classList.add("as-pill-live"));
    }
  };
  const sizes=new ResizeObserver(place);
  const watch=()=>{sizes.disconnect();sizes.observe(group);for(const b of group.children)sizes.observe(b);};
  new MutationObserver(records=>{
    if(records.some(r=>r.type==="childList"))watch();
    place();
  }).observe(group,{childList:true,subtree:true,attributes:true,attributeFilter:["aria-pressed","hidden"]});
  watch();
  place();
}

// Rows that change order glide to their new places (FLIP) instead of jumping. The list is rebuilt in rank
// order as before, so reading order stays true; only a transform plays, from where each row was drawn.
// Rows are matched by data-key. Reduced motion, or no Web Animations, places them at once.
const reducedMotion=()=>typeof matchMedia==="function"&&matchMedia("(prefers-reduced-motion: reduce)").matches;
export function flipRows(list,rows){
  const before=new Map();
  for(const el of list.children)if(el.dataset?.key)before.set(el.dataset.key,{top:el.getBoundingClientRect().top,
    gliding:el.getAnimations?.().find(a=>a.id==="flip"&&a.playState==="running")});
  list.replaceChildren(...rows);
  if(!before.size||reducedMotion()||typeof Element.prototype.animate!=="function")return;
  const tokens=getComputedStyle(list);
  let easing=tokens.getPropertyValue("--ifl-ease-spring").trim()||tokens.getPropertyValue("--spring-snappy").trim()||"cubic-bezier(.2,.9,.3,1)";
  // In a zoomed panel (the ride's drawers on a very large screen) a distance measured on screen is that much
  // longer than one set inside it. Taken as the list's drawn-to-laid ratio, as the pill does, so it holds in
  // engines without currentCSSZoom (Safari before 18, and so Astra for Mac on macOS 14).
  const zoom=pillScale(list.getBoundingClientRect?.().width,list.offsetWidth);
  for(const el of rows){
    const was=el.dataset?.key&&before.get(el.dataset.key);
    if(!was)continue;
    const dy=(was.top-el.getBoundingClientRect().top)/zoom;
    if(Math.abs(dy)<.5)continue;
    // A row already gliding keeps going for what remained of its glide, from where it is now.
    const remaining=was.gliding?Math.max(160,(was.gliding.effect.getTiming().duration||0)-(was.gliding.currentTime||0)):560;
    const keyframes=[{transform:`translateY(${Math.round(dy*10)/10}px)`},{transform:"none"}];
    let animation;
    try{animation=el.animate(keyframes,{duration:remaining,easing});}
    catch{easing="cubic-bezier(.2,.9,.3,1)";animation=el.animate(keyframes,{duration:remaining,easing});}
    animation.id="flip";
  }
}

// On a wide window the route column (preview, summary and route chips) stays in view while the settings
// beside it scroll. Only while the two columns sit side by side and the route column fits in the scroll
// area: a taller column scrolls with the page rather than hiding its own end.
// The map takes the height the column has left over (--as-map-fill), instead of leaving a dead band under the
// route chips on a tall window: mapFill() is what remains once everything else in the column is counted.
export function mapFill(room,column,map,width){
  if(!(room>0)||!(map>0))return 0;
  // No taller than a slightly upright map for its width, so a narrow column on a tall window stays a map.
  return Math.max(0,Math.floor(Math.min(room-8-(column-map),width*.85)));
}
function stickyCourse(root,course,nav){
  if(typeof ResizeObserver!=="function")return;
  let scroller=null,frame=0;
  const check=entries=>{
    // A change to the column's own height can't be answered in the same pass (the observer would report a
    // loop): wait a frame, then measure again.
    if(entries?.length&&entries.every(e=>e.target===course)){
      cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>check());
      return;
    }
    const body=root.closest(".rr-body");
    if(body!==scroller){scroller=body;if(body)sizes.observe(body);}
    let side=false,room=0,fill=0;
    if(body&&course.offsetWidth&&nav.offsetWidth){
      side=nav.getBoundingClientRect().left>=course.getBoundingClientRect().right-1;
      const style=getComputedStyle(body);
      room=body.clientHeight-parseFloat(style.paddingTop||0)-parseFloat(style.paddingBottom||0);
      const map=side&&course.querySelector(".al-atlas");
      if(map)fill=mapFill(room,course.offsetHeight,map.offsetHeight,map.offsetWidth);
    }
    if(fill){
      if(root.style.getPropertyValue("--as-map-fill")!==fill+"px")root.style.setProperty("--as-map-fill",fill+"px");
    }else root.style.removeProperty("--as-map-fill");
    if(!!fill!==root.hasAttribute("data-fill"))root.toggleAttribute("data-fill",!!fill);
    // Measured after the map has its height, so the column is judged as it will be drawn.
    const fits=side&&course.offsetHeight<=room-8;
    if(fits!==root.hasAttribute("data-stick"))root.toggleAttribute("data-stick",fits);
  };
  const sizes=new ResizeObserver(check);
  sizes.observe(root);sizes.observe(course);
}

export function studioNav(course,areas,selected,change){
  const nav=h("div.as-nav",{role:"group","aria-label":"Ride settings"});
  const panels=h("div.al-equipment");
  const root=h("div.al-options",{},nav,course,panels);
  const select=key=>{
    root.dataset.area=key;
    areas.forEach(([id,,panel],i)=>{
      nav.children[i].setAttribute("aria-pressed",String(id===key));
      panel.hidden=id!==key;
    });
    change(key);
    const scroller=root.closest(".rr-body");
    if(scroller){
      scroller.scrollTop=0;
      nav.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
    }
  };
  for(const [key,glyph,panel] of areas){
    panel.id="as-"+key;
    panels.append(panel);
    nav.append(h("button",{type:"button","aria-controls":panel.id,onclick:()=>select(key)},icon(glyph,20),key));
  }
  select(selected);
  slidingPill(nav);
  stickyCourse(root,course,nav);
  // The Garage's own switcher can arrive later; give it the same pill when it does.
  const segmented=()=>{for(const tabs of panels.querySelectorAll(".as-garage-tabs"))slidingPill(tabs);};
  segmented();
  if(typeof MutationObserver==="function")new MutationObserver(segmented).observe(panels,{childList:true,subtree:true});
  return {root,select};
}

// Plot speed samples by ride time. The extrema in each column preserve
// short sprints even if a long recording has many more samples than pixels.
export function speedTrace(points,peak){
  const width=900,height=160,last=points.at(-1)[0];
  const canvas=h("canvas.as-trace",{width,height,"aria-hidden":"true"});
  const c=canvas.getContext("2d"),p=new Path2D();
  const bins=[];
  for(const [t,,,,speed] of points){
    const x=Math.round(t/Math.max(1,last)*(width-12))+6,y=height-10-speed/Math.max(1,peak[4])*(height-30);
    const bin=bins[x]??=[y,y];
    bin[0]=Math.min(bin[0],y);bin[1]=Math.max(bin[1],y);
  }
  bins.forEach(([a,b],x)=>{p.lineTo(x,b);p.lineTo(x,a);});
  c.lineJoin="round";
  path(c,p,"#79f3d1",4);
  p.lineTo(width-6,height);p.lineTo(6,height);p.closePath();
  path(c,p,gradient(c,0,0,0,height,"#64efcc66","#64efcc00"));
  disc(c,peak[0]/Math.max(1,last)*(width-12)+6,height-10-peak[4]/Math.max(1,peak[4])*(height-30),7,"#ffae78");
  return canvas;
}
