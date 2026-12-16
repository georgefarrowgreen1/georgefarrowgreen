import {stages,teams,standings,category,jerseys} from "./astra-expeditions.js";
import {h,icon} from "./ui.js";
import {circuits,plan,publicRoads} from "./alpine-course.js";
import {summits,tours,challenge,unlocks} from "./astra-expeditions.js";

export const titleOf=key=>summits.find(s=>s.key===key)?.name||circuits[key]?.name;
export const distanceOf=key=>summits.find(s=>s.key===key)?.length||plan(key).length;
export const courseList=()=>[
  ...summits.map(s=>[s.key,s.name]),
  ...Object.entries(circuits).filter(([key])=>key!=="free"&&key!=="imported").map(([key,c])=>[key,c.name])
];
export function duration(t){
  const s=Math.round(t);
  return (s>=3600?Math.floor(s/3600)+"h ":"")+Math.floor(s%3600/60)+"m "+s%60+"s";
}
export function deck({book,offline,launch,btn,far,current,events,board}){
  const week=challenge(),won=book.weeks[week.week],awards=unlocks(book);
  const links=h("div.ax-links"),body=h("div.ax-body");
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
  const tabs=[["Grand Tour",grand],["Climbs",peaks],["Tours",races],["Passport",passport],["Events",events]];
  if(offline)tabs.pop();
  let selected=-1;
  tabs.forEach(([label,render],i)=>{
    const button=btn(label,()=>{
      selected=selected===i?-1:i;
      Array.from(links.children).forEach((b,j)=>b.setAttribute("aria-expanded",String(j===selected)));
      body.replaceChildren();
      if(selected>=0&&current())body.append(render());
    });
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

export function panorama(){
  const panel=h("canvas.as-vista",{width:2000,height:800,"aria-hidden":"true"});
  const c=panel.getContext("2d");
  c.scale(2,2);
  let seed=729;
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  const wash=(a,b,...colours)=>gradient(c,0,a,0,b,...colours);
  c.fillStyle=wash(0,214,"#3e7392","#86c3c6","#ffcb9b","#ff9b69");c.fillRect(0,0,1000,400);
  const light=c.createRadialGradient(776,140,35,776,140,245);
  light.addColorStop(0,"#ffdc8fee");light.addColorStop(1,"#ff976700");
  disc(c,776,140,248,light);
  disc(c,776,140,50,"#fff7d4");
  for(let i=0;i<27;i++){
    const x=rand()*960,y=rand()*133+22,w=30+rand()*142;
    path(c,`M${x} ${y}l${w*.52} -3 12 -2 21 2 ${w*.4} 3Z`,"#fff5db38");
  }
  // Irregular ridgelines and sunlit scree. Keep the right peak in frame
  // even when a portrait window crops both ends of the panorama.
  const ridge=(points,base,jitter,sun)=>{
    const p=new Path2D();p.moveTo(0,400);
    let [x,y]=points[0];
    p.lineTo(x,y);
    const edge=(x,y,u,v,n)=>{
      if(u-x<3){p.lineTo(u,v);return;}
      const mid=(x+u)/2,alt=(y+v)/2+n*(rand()-.5);
      edge(x,y,mid,alt,n*.6);edge(mid,alt,u,v,n*.6);
    };
    for(const [u,v] of points.slice(1)){edge(x,y,u,v,jitter);x=u;y=v;}
    p.lineTo(1000,400);p.closePath();path(c,p,base);
    if(sun){
      c.save();c.clip(p);
      for(const [u,v] of points){
        const sign=u<776?1:-1;
        for(let i=0;i<22;i++){
          const a=rand()*55-14,b=rand()*72+15;
          const tooth=new Path2D();tooth.moveTo(u+sign*a,v-20);
          tooth.lineTo(u+sign*(a+rand()*32-10),v+b*.51);
          tooth.lineTo(u+sign*(a+rand()*42+10),v+b);
          tooth.lineTo(u+sign*(a+rand()*45+27),v+b*.35);
          tooth.lineTo(u+sign*(a+24),v-17);
          path(c,tooth,sun);
        }
      }
      c.restore();
    }
  };
  ridge([[0,95],[260,54],[413,155],[582,38],[693,156],[714,134],[805,185],[913,61],[1000,102]],
    wash(37,210,"#80738b","#e59779"),15,"#ffe1ac55");
  ridge([[0,192],[305,55],[462,126],[515,101],[625,183],[640,165],[718,208],[864,134],[950,76],[1000,110]],
    wash(90,224,"#375271","#b3898a"),14,"#ffd8ae4a");
  ridge([[0,123],[185,72],[319,161],[376,140],[503,198],[538,182],[658,218],[803,190],[872,162],[899,171],[1000,102]],
    wash(110,240,"#18405a","#608599"),11);
  ridge([[0,148],[182,126],[378,210],[450,195],[535,225],[700,241],[813,206],[887,203],[1000,158]],
    wash(160,241,"#133c52","#337484"),6);
  c.fillStyle=wash(232,393,"#ffbf91","#5aa3ac","#145268","#123143");c.fillRect(0,232,1000,168);
  for(let i=0;i<510;i++){
    const y=rand()**2*150,x=rand()*510+490;
    c.fillStyle=Math.abs(x-764)<18+y*.55?"#ffe4a982":"#bcffff38";
    c.fillRect(x,232+y,1+rand()*28,rand()+.35);
  }
  const pine=(x,y,size,col)=>{
    c.save();c.translate(x,y);c.scale(size/100,size/100);
    path(c,"M-2 0V-15H-19L-12 -27L-17 -26L-10 -37L-15 -35L-8 -50L-12 -49L-6 -62H-9L-3 -78H-6L0 -100L6 -79H3L10 -61H6L13 -49L9 -50L16 -33L11 -37L19 -24L13 -26L21 -14L2 -16V0Z",col);
    c.restore();
  };
  path(c,"M1000 146 Q895 203 773 231 L708 242H1000Z","#164355");
  for(let i=0;i<165;i++){
    const x=746+rand()*254;
    pine(x,236-(x-746)*.22,(x-732)*rand()*.18,"#164355");
  }
  path(c,"M0 85L351 162Q452 211 659 256L698 261H446L588 286L629 298H0Z","#123748");
  for(let i=0;i<260;i++){
    const x=rand()*655;
    pine(x,259-(660-x)*.27,5+(668-x)*rand()*.22,"#123748");
  }
  path(c,"M0 247L515 281Q639 290 805 353L1000 381V400H0Z","#092332");
  path(c,"M1000 226Q907 290 807 300Q772 298 731 312L882 323Q784 343 748 400H1000Z","#0a2935");
  for(let i=0;i<125;i++){
    const x=772+rand()*228;
    pine(x,314-(x-772)*.16,6+rand()*(x-769)*.44,"#0a2935");
  }
  for(const [x,y,size] of [[969,330,264],[920,330,174],[884,337,97],[443,340,139],[398,353,233],[532,313,83],[562,326,127],[604,333,62],[688,363,40],[995,406,200]])
    pine(x,y,size,"#071e2b");
  for(const [x,y] of [[669,84],[687,78],[706,97],[739,69],[715,64]]){
    path(c,`M${x} ${y}q6 0 8 5q1 -5 8 -7`,"#183e54",1.6);
  }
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
  const dark="#071220",steel="#aec5d4",frame=colour(tint);
  const line=(shape,colour,width)=>path(c,shape,colour,width);
  const kitShape=new Path2D("M83 28L89 18Q111 26 133 18L139 28L175 39Q186 44 191 62L202 96L166 111L159 89Q154 152 160 197Q111 211 62 197Q68 152 63 89L56 111L20 96L31 62Q36 44 47 39Z");
  c.save();c.clip(kitShape);path(c,kitShape,primary);
  const stripe=style.secondary||(jersey===6?"#49e4d1":"#122136");
  c.fillStyle=stripe;
  if(design===1)c.fillRect(0,76,222,29);
  if(design===2)c.fillRect(111,0,111,210);
  if(design===3){c.save();c.rotate(-.53);for(let i=0;i<310;i+=27)c.fillRect(-140,i,350,10);c.restore();}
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
  const aero=rim===2,depth=[4,10,10,9][rim]||4;
  for(const x of [293,479]){
    c.save();c.translate(x,147);
    const shadow=new Path2D();shadow.ellipse(0,63,75,6,0,0,2*Math.PI);path(c,shadow,"#01101c99");
    if(aero&&x===293)disc(c,0,0,60,gradient(c,-27,-60,28,60,"#405565","#111d2b","#060c17","#41545f"));
    else for(let i=0;i<20;i++){c.rotate(Math.PI/10);line("M3 0L0 59","#b4cdd666",.85);}
    disc(c,0,0,60,dark,model===4?10:7);
    disc(c,0,0,60,model===4?"#be9260":"#526477",2);
    disc(c,0,0,57-depth/2,rim===3?"#e9ad45":"#15212e",depth);
    disc(c,0,0,57-depth,"#819cab",1);
    disc(c,0,0,63.5,"#8a9eae",.7);
    disc(c,0,0,11,"#8d9eaa",3);disc(c,0,0,5,dark);
    c.restore();
  }
  const thick=[8,12,6,13,9,9][model];
  const tube=(shape,w)=>{
    line(shape,"#071321b0",w+2);
    line(shape,frame,w);c.save();c.translate(0,-w*.29);line(shape,"#ffffff5e",w*.19);c.restore();
  };
  line("M354 89L334 38M445 85L436 46H467",dark,7);
  line("M437 48L466 48",steel,1.7);
  path(c,"M313 32Q328 28 362 35Q363 39 352 40H327Q310 39 313 32",dark);
  line("M315 32L358 35","#96a2ae",1.6);
  line("M465 47C496 47 476 83 461 82M465 47L473 41",dark,7);
  line("M473 46Q490 51 477 72","#718595",1.4);
  if(model===3)line("M450 43L490 38L503 30",dark,5);
  tube("M293 147L348 81M293 147L372 157",4);
  tube("M370 157L340 60",thick*.88);tube("M341 66L440 60",thick*.78);
  tube("M371 157L448 81",thick*1.28);tube("M440 60L448 81",thick);
  tube("M448 82Q457 113 479 147",thick*.62);
  c.save();c.translate(399,131);c.rotate(-.78);c.fillStyle="#ffffffdb";c.font="900 8px system-ui";c.fillText("A S T R A",0,1);c.restore();
  line("M294 136L373 140A17 17 0 0 1 373 174L303 174L286 150Z","#abbcca",1.5);
  disc(c,293,147,9,"#65717d");disc(c,293,147,4,dark);
  disc(c,371,157,15,dark,5);disc(c,371,157,12,"#213343",5);
  line("M371 157L393 176H400",dark,6);disc(c,371,157,4,steel);
  // Arrange the accessories beside the jersey, clear of both wheels.
  c.save();c.translate(-65,-13);c.scale(.93,.93);
  path(c,"M277 61Q269 32 305 31Q320 31 332 46L315 54Z",trim(helmet));
  line("M283 48L301 39M291 50L310 40M307 47L317 42",dark,3);
  c.restore();
  c.save();c.translate(-273,15);
  path(c,"M468 173L481 178L493 174L503 182Q507 189 502 190L466 186Z",trim(shoes));
  line("M466 186L502 190",dark,3);line("M484 177L484 180M489 177L489 180","#526477",2);
  c.restore();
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
