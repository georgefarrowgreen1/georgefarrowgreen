// A single 28-day summary for the journal on phones, desktops and workspace panes.
import { U, distNum, dur, h, height, hm, dayShort, timeOf, icon, svg, trainingWeeks, watchFriends, youTabs, dist, sportIcon, dateShort } from "./ui.js";
import { cleanAstraRidden, unpackAstraRidden } from "./routes-geometry.js";
import { addDays } from "./workouts.js";

const dateLabel = day => new Date(day).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

export function activityOverview(activities, today, ready, summaryOf, extended = false) {
  const boundaries = Array.from({ length: 9 }, (_, i) => addDays(today, -55 + 7 * i));
  const current = { time: 0, distance: 0, ascent: 0, stress: 0 };
  const previous = { ...current }, weeks = [0, 0, 0, 0];
  const weekEnds = boundaries.slice(5);
  for (const activity of activities) {
    if (activity.start < boundaries[0] || activity.start >= boundaries[8]) continue;
    const s = summaryOf(activity);
    if (!s) continue;
    const period = activity.start < boundaries[4] ? previous : current;
    period.time += s.moving || 0;
    period.distance += s.dist || 0;
    period.ascent += s.ascent || 0;
    period.stress += s.tss || 0;
    if (period === current) {
      const index = weekEnds.findIndex(end => activity.start < end);
      weeks[index] += s.moving || 0;
    }
  }
  const value = (key, label, [number, unit]) => {
    const change = extended && previous[key] > 0 && ready
      ? Math.round((current[key] / previous[key] - 1) * 100) : null;
    return h("div", {}, h("dt", { text: label }), h("dd", {}, ready ? number : "–", ready && unit && h("small", { text: " " + unit })),
      change != null && h("small.journal-change", { text: (change > 0 ? "+" : "") + change + "% vs prior 4 weeks" }));
  };
  const max = Math.max(1, ...weeks);
  return h("section.card.glass.journal-overview", {},
    h("header.journal-heading", {}, h("h2", { text: "The last four weeks" }),
      h("span", { text: dateLabel(boundaries[4]) + " – " + dateLabel(today) })),
    h("dl.journal-metrics", {}, value("time", "Time", [hm(current.time), current.time >= 3600 && "h"]),
      value("distance", "Distance", distNum(current.distance)), value("ascent", "Climbing", height(current.ascent)),
      extended && value("stress", "Training stress", [Math.round(current.stress), "TSS"])),
    ready ? h("figure.journal-trend", {}, h("figcaption", { text: "Moving time by week" }),
      h("ol", {}, weeks.map((seconds, i) => h("li", {},
        h("span", { text: dateLabel(boundaries[4 + i]) }), h("span.journal-track", { "aria-hidden": "true" },
          h("i", { vars: { width: (seconds / max * 100) + "%" } })), h("b", { text: dur(seconds) })))))
      : h("p.journal-loading", { role: "status", text: "Calculating activity totals…" }));
}

export function emptyActivityResults(message, action, reset) {
  return h("div.card.glass.journal-empty", {}, h("p", { text: message, role: "status" }),
    h("button.pill", { type: "button", onclick: reset }, action));
}

// Shared by Fitness on the web and in the InFlite frame. No persistent copy
// of the social graph, photos, or chart history lives in this module.

const button=(title,run,cls="")=>h("button"+cls,{type:"button",onclick:run},title);
const row=(name,value,glyph,run)=>button([icon(glyph,23),h("span",{},h("b",{text:name}),value&&h("small",{text:value})),icon("chev",18)],run,".fa-row");
const metric=(label,value)=>h("div",{},h("dt",{text:label}),h("dd",{text:value}));
const sum=(list,read)=>list.reduce((out,a)=>{
  const s=read(a)||a.sum;
  if (s) {
    out.distance+=s.dist||0;
    out.time+=s.moving??s.secs??0;
    out.ascent+=s.ascent||0;
  }
  return out;
},{distance:0,time:0,ascent:0});
let plotId=0;
function trend(acts,read) {
  const chart=h("section.fa-chart",{"aria-label":"Weekly progress"});
  const {weeks}=trainingWeeks(acts);
  const select=h("select",{"aria-label":"Sport for weekly progress"},
    [["all","All sports"],["ride","Ride"],["astra","Astra"],["run","Run"],["swim","Swim"],["walk","Walk"],["strength","Strength"],["row","Rowing"]]
      .filter(([k])=>k==="all"||acts.some(a=>kindMatches(a,k))).map(([value,text])=>h("option",{value,text})));
  const title=h("h2",{"aria-live":"polite"}), stats=h("dl.fa-stats"), graph=h("div.fa-graph"), caption=h("div.fa-caption");
  const head=h("header",{},title,select);
  const id="fitness-area-"+(++plotId);
  let selected=11, field="distance";
  const fields={distance:["Distance",dist],ascent:["Elevation",v=>height(v).join(" ")],time:["Time",dur]};
  function draw(){
    const points=weeks.map(w=>sum(w.items.filter(a=>kindMatches(a,select.value)),read));
    const total=points[selected];
    title.textContent=selected===11?"This week":selected===10?"Last week":"From "+dateShort(+weeks[selected].date);
    stats.replaceChildren(...Object.entries(fields).map(([key,[label,format]])=>{
      const item=metric(label,format(total[key])), dt=item.firstChild;
      const pick=button(label,()=>{field=key;draw();stats.querySelector('[aria-pressed="true"]').focus({preventScroll:true});});
      pick.setAttribute("aria-pressed",String(key===field)); dt.replaceChildren(pick);return item;
    }));
    const max=Math.max(1,...points.map(p=>p[field]));
    const xy=points.map((p,i)=>[10+i*28,99-Math.round(85*p[field]/max)]);
    const path=xy.map(p=>p.join(",")).join(" ");
    const plot=svg('<svg aria-hidden="true" viewBox="0 0 328 104" preserveAspectRatio="none"><defs><linearGradient id="'+id+'" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".33"/><stop offset="1" stop-color="currentColor" stop-opacity=".025"/></linearGradient></defs>'+
      '<path stroke="currentColor" opacity=".13" d="M0 14H328 M0 56H328 M0 99H328"/><polygon points="10,99 '+path+' 318,99" fill="url(#'+id+')"/>'+
      '<polyline points="'+path+'" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="2.4" vector-effect="non-scaling-stroke"/>'+
      '<path d="M'+xy[selected][0]+' 4V99" stroke="currentColor" opacity=".44"/></svg>');
    const number=fields[field][1];
    const update=i=>{
      selected=i;draw();graph.querySelectorAll("button")[i]?.focus({preventScroll:true});
    };
    graph.replaceChildren(plot,...xy.map(([x,y],i)=>{
      const label="Week of "+dateShort(+weeks[i].date)+" · "+number(points[i][field]);
      return h("button",{type:"button",title:label,"aria-label":label,"aria-pressed":String(selected===i),
        tabindex:i===selected?0:-1,vars:{"--fa-x":100*x/328+"%","--fa-y":100*y/104+"%"},onclick:()=>update(i),
        onkeydown:e=>{
          if(!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;
          e.preventDefault();
          update(e.key==="Home"?0:e.key==="End"?11:Math.min(11,Math.max(0,i+(e.key==="ArrowRight"?1:-1))));
        }});
    }));
    caption.replaceChildren(h("span",{text:"Past 12 weeks"}),h("span",{text:"Peak · "+number(Math.max(...points.map(p=>p[field])))}));
  }
  select.onchange=draw;
  chart.append(head,stats,caption,graph,h("div.fa-axis",{},[0,5,11].map(i=>h("span",{text:dateShort(+weeks[i].date)}))));
  draw();return chart;
}

function recap(acts,read) {
  const year = new Date().getFullYear();
  const current = acts.filter(a=>new Date(a.start).getFullYear()===year);
  if (!current.length) return null;
  const active = new Set(current.map(a=>new Date(a.start).toDateString())).size;
  const totals = sum(current,read);
  const sports = new Map();
  for(const a of current) sports.set(a.sport,(sports.get(a.sport)||0)+1);
  const count = n=>n+(n===1?" activity":" activities");
  return h("details.fa-recap",{},
    h("summary",{},icon("medal",21),h("b",{text:"Your "+year}),h("span",{text:active+(active===1?" active day":" active days")}),icon("chev",16)),
    h("dl",{},metric("Distance",dist(totals.distance)),metric("Elevation",height(totals.ascent).join(" ")),metric("Time",dur(totals.time))),
    [...sports].sort((a,b)=>b[1]-a[1]).map(([sport,n])=>h("p",{},sportIcon(sport,18),h("span",{text:sport||"Other"}),count(n))));
}

function devices(acts,read) {
  const gear = new Map();
  for(const a of acts) {
    if(!a.device)continue;
    const total = gear.get(a.device)||{n:0,distance:0};
    total.n++;
    total.distance+=(read(a)||a.sum)?.dist||0;
    gear.set(a.device,total);
  }
  if (!gear.size) return null;
  return h("section.fa-list",{},h("h2",{text:"Gear"}),
    [...gear].sort((a,b)=>b[1].distance-a[1].distance).map(([name,{n,distance}])=>
      h("div.fa-device",{},h("b",{text:name}),h("small",{text:n+(n===1?" activity":" activities")+" · "+dist(distance)}))));
}

function more(acts,o){
  const totals=sum(acts,o.read);
  const records=[["Longest distance","dist",dist,"ride"],["Most climbing","ascent",v=>height(v).join(" "),"mountain"],["Longest moving time","moving",dur,"today"]]
    .map(([label,k,format,glyph])=>{
      let best=null,high=0;
      for(const a of acts) {
        const value=(o.read(a)||a.sum)?.[k];
        if(value>high){high=value;best=a;}
      }
      return best&&row(label,format(high)+" · "+best.name,glyph,()=>o.activity(best.id));
    }).filter(Boolean);
  return h("div.fa-more",{},h("section.fa-list",{},
    row("Statistics",dist(totals.distance)+" · "+dur(totals.time),"trend",()=>o.go("progress")),
    row("Routes","Map pins and loops","explore",()=>o.go("routes")),
    row("Saved routes","","pin",()=>o.social({saved:true})),
    row("Training plan","Plans and workout library","plan",()=>o.go("training")),
    row("Devices and settings","","sliders",o.settings)),
    h("section.fa-list",{},h("h2",{text:"Challenges"}),row("Monthly distance","Explore club challenges","team",()=>o.go("groups"))),
    records.length?h("section.fa-list",{},h("h2",{text:"Personal bests"}),records):null,devices(acts,o.read));
}

function find(acts,o){
  const field=h("input",{type:"search",placeholder:"Search your activities","aria-label":"Search your activities"});
  const results=h("div.fa-results"), live=h("span",{"aria-live":"polite"});
  const box=h("div.fa-find",{},h("label",{},icon("lookup",19),field),live,results);
  let limit=20;
  const draw=()=>{
    const q=field.value.trim().toLowerCase();
    results.replaceChildren(); live.textContent="";
    box.closest(".fx-sec[data-sec=you],.t-activities")?.classList.toggle("fa-searching",!!q);
    if(!q)return;
    const found=acts.filter(a=>[a.name,a.sport,a.device,new Date(a.start).toLocaleDateString("en-GB",{dateStyle:"long"})].join(" ").toLowerCase().includes(q));
    live.textContent=found.length===1?"1 activity":found.length+" activities";
    for(const a of found.slice(0,limit)){
      const s=o.read(a)||a.sum;
      results.append(button([sportIcon(rideKind(a)),h("span",{},h("b",{text:a.name}),h("small",{text:dateShort(a.start)+(s?" · "+dist(s.dist||0)+" · "+dur(s.moving??s.secs??0):"")})),icon("chev")],()=>o.activity(a.id),".fa-row"));
    }
    if(found.length>limit)results.append(button("Show more",()=>{
      const firstNew=limit;
      limit+=20;
      draw();
      results.children[firstNew]?.focus();
    },".fa-pill"));
  };
  field.oninput=()=>{limit=20;draw();};
  return box;
}

function athleteState(page,state) {
  return [page,state.me,state.acts,state.acts.length,state.sums.size,state.summed,U.metric,new Date().toDateString()];
}
export function athletePanel(page,o) {
  const stamp = athleteState(page,o.state);
  const {me}=o.state, owner=me.id;
  const acts=(o.state.acts||[]).filter(a=>!a.sample && a.start<=Date.now());
  const name=me.name||"You", handle=me.handle?"@"+me.handle:"";
  const initials=name.split(/\s+/).slice(0,2).map(s=>s.slice(0,1)).join("").toUpperCase();
  const avatar = o.account ? h("button.fa-photo",{type:"button",text:initials,"aria-label":"You and your apps",onclick:e=>o.account(e.currentTarget)}) : h("span.fa-photo",{text:initials});
  if(me.photoAt)avatar.replaceChildren(h("img",{src:o.photo(me.photoAt),alt:"",onerror:()=>avatar.replaceChildren(initials)}));
  const follows=h("div.fa-follow"), message=h("small",{role:"status"});
  const identity=h("div.fa-identity",{},avatar,h("div",{},h("h2",{text:name}),
    h("p",{text:[handle,(o.state.me.more?"At least ":"")+acts.length.toLocaleString("en-GB")+(acts.length===1?" activity":" activities")].filter(Boolean).join(" · ")})));
  let profileUrl;
  const action=h("div.fa-actions",{},button("Edit profile",o.edit,".fa-pill"),button("Share profile",async()=>{
    const text=name+(handle?" · "+handle:"")+" on InFlite Fitness +";
    try {
      if(navigator.share)await navigator.share({title:"Fitness +",text,...(profileUrl ? {url:profileUrl} : {})});
      else {await navigator.clipboard.writeText(profileUrl ? text+" "+profileUrl : text);message.textContent="Profile copied.";}
    } catch(e){if(e.name!=="AbortError")message.textContent=profileUrl || text;}
  },".fa-pill"));
  const panel=h("section.fa-athlete",{},recap(acts,o.read),h("div.fa-head",{},identity,follows,action,message),youTabs(page,o.go));
  if(page==="progress")panel.append(trend(acts,o.read));
  if(page==="activities"&&!o.desktopList)panel.append(find(acts,o));
  if(page==="more")panel.append(more(acts,o));
  const photos=h("div.fa-pictures"), end=h("div.fa-gallery-status",{role:"status",text:"Loading photos…"});
  if(page==="gallery")panel.append(photos,end);
  const scope=new AbortController();
  const live=()=>!scope.signal.aborted&&panel.isConnected&&o.state.me?.id===owner;
  let counts, busy=false, request=0;
  const friends=watchFriends(owner,scope.signal,()=>{
    if(!live())return;
    if(busy)return friends.wake();
    load(undefined,true);
  });
  const load=async (after,quiet=false)=>{
    const id=++request;
    busy=true;
    friends.pause();
    try {
      const res=await fetch("/api/fitness/social",{method:"POST",credentials:"same-origin",cache:"no-store",
        headers:{"Content-Type":"application/json"},body:JSON.stringify({op:"athlete",owner,after,gallery:!quiet&&page==="gallery"}),
        signal:AbortSignal.any([scope.signal,AbortSignal.timeout(12000)])});
      if((res.status===401||res.status===409)&&live()&&id===request) {
        profileUrl=null;
        panel.querySelector("dialog")?.close();
        photos.replaceChildren();
        follows.replaceChildren();
        // A different owner is still signed in on a 409. Drop this rider's
        // visible details and let each host handle local session recovery.
        scope.abort();
        panel.replaceChildren(h("p",{role:"alert",text:"Reopen Fitness to refresh your account."}));
        o.accountChanged?.();
        return;
      }
      if(!res.ok)throw Error();
      const data=await res.json();
      if(!live()||id!==request)return;
      const key=[data.profile,data.followers,data.following].join("|");
      if(key!==counts) {
        counts=key;
        profileUrl=data.member&&/^[a-f0-9]{32}$/.test(data.profile)?new URL("#feed=profile-"+data.profile,location.origin+location.pathname).href:null;
        const i=[...follows.children].indexOf(document.activeElement);
        if(data.member)follows.replaceChildren(button(data.followers+(data.followers===1?" follower":" followers"),()=>o.social({people:true})),button(data.following+" following",()=>o.social({people:true})));
        else follows.replaceChildren(button("Find friends",()=>o.social({search:true})));
        follows.children[i]?.focus({preventScroll:true});
      }
      if(data.member)friends.next(true,30000);
      else {
        panel.querySelector("dialog")?.close();
        photos.replaceChildren();
      }
      if((quiet&&data.member)||page!=="gallery")return;
      for(const item of data.photos||[]) {
        const src="/api/fitness/social/photo?id="+encodeURIComponent(item.id)+"&v="+item.version;
        const tile=button(h("img",{alt:item.title,src,loading:"lazy",decoding:"async"}),()=>{
          const modal=h("dialog.fa-lightbox",{"aria-label":item.title});
          const close=button(icon("x"),()=>modal.close());
          close.setAttribute("aria-label","Close photo");
          modal.append(close,h("img",{src,alt:item.title}),button([item.title,icon("chev")],()=>{modal.close();o.activity(item.activity);}));
          modal.onclose=()=>modal.remove();
          panel.append(modal);modal.showModal();
        });
        photos.append(tile);
      }
      end.replaceChildren();
      if(!photos.childElementCount)end.append(icon("gallery",34),h("h2",{text:"Your activity photos"}),button("Add a photo to an activity",()=>o.social({compose:true}),".fa-pill"));
      else if(data.more)end.append(button("Load more photos",()=>{end.textContent="Loading…";load(data.photos.at(-1).id);},".fa-pill"));
    }catch{
      if (!live()||id!==request) return;
      friends.next(false,30000);
      if(quiet)return;
      if (page==="gallery") end.replaceChildren("Gallery unavailable. ",button("Retry",()=>load(after),".fa-pill"));
      else follows.replaceChildren(button("Retry loading friends",()=>load()));
    } finally { if(id===request)busy=false; }
  };
  load();
  return {
    panel,
    matches:(next,state,desktopList)=>desktopList===o.desktopList && athleteState(next,state).every((v,i)=>v===stamp[i]),
    destroy(){scope.abort();panel.querySelector("dialog")?.close();panel.remove();}
  };
}

// Keep the four-week analysis available without putting it above every recording.
export function journalSummary(list,day,ready,read) {
  return h("details.fa-summary",{},h("summary",{},icon("trend",18),"Four-week summary",icon("chev",16)),
    activityOverview(list,day,ready,read));
}
// The virtual route is a bounded outline in a local box. Never pass it
// to a GPS map, or discard it when the FIT has no position samples.
export const astraActivity = a => a.indoor && a.sport === "ride" &&
  (a.device === "InFlite · Astra" || a.device === "Astra for Mac");
// Rides come in two kinds: Ride (on the road, or a trainer) and Astra (ridden in Astra's world). → "astra" | its sport
export const rideKind = a => (a && astraActivity(a) ? "astra" : a?.sport);
// (a list's sport filter: all, Rides (not Astra's), Astra, Runs, Other)
export const kindMatches = (a, k) => k === "all" || (k === "astra" ? rideKind(a) === "astra" : k === "ride" ? a.sport === "ride" && rideKind(a) !== "astra" :
  k === "other" ? a.sport !== "ride" && a.sport !== "run" : a.sport === k);
const outline = r => Array.isArray(r) && r.length >= 4 && r.length <= 96 && !(r.length % 2) &&
  r.every(v => Number.isFinite(v) && v >= 0 && v <= 100);

export function withActivityRoute(sum, a, formats) {
  if (astraActivity(a) && outline(a.astraRoute)) {
    return { ...sum, route: a.astraRoute, ...(a.astraRidden && { astraRidden:a.astraRidden }), ...(a.astraMap === true && { astraMap: true }) };
  }
  const route = formats.routeShape(a.s);
  return route ? { ...sum, route } : sum;
}

export function astraActivityMap(r, open) {
  if (!outline(r)) return null;
  const xs = r.filter((_, i) => i % 2 === 0), ys = r.filter((_, i) => i % 2);
  const left = Math.min(...xs), top = Math.min(...ys);
  const w = Math.max(...xs) - left, hgt = Math.max(...ys) - top;
  if (!w && !hgt) return null;
  // Fit the travelled section into a landscape card, preserving aspect
  // ratio even on a short, perfectly straight stretch of road.
  const scale = Math.min(304 / w, 140 / hgt);
  const points = xs.map((x, i) => [
    180 + (x - left - w / 2) * scale,
    88 + (ys[i] - top - hgt / 2) * scale
  ]);
  const [x, y] = points[0], [endX, endY] = points.at(-1);
  const loop = Math.hypot(x - endX, y - endY) < 14;
  const props = open ? { type:"button", onclick:open, "aria-label":"Open Astra ride" }
    : { role:"img", "aria-label":"Astra virtual ride route" };
  return h((open ? "button.done-map" : "div") + ".map.fa-astra-map", props,
    h("span.fa-route-key", {}, h("b", {}, "Astra route"), h("span", {}, "Start"), h("span", {}, "Finish")),
    svg(`<svg aria-hidden="true" viewBox="0 0 360 176">
      <polyline points="${points.join(" ")}" fill="none" stroke="#61ffdb" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="${x}" cy="${y}" r="${loop ? 12 : 7}" fill="#61ffdb" stroke="#112e43" stroke-width="2"/>
      <g transform="translate(${endX} ${endY})">
        <circle r="7" fill="white" stroke="#112e43" stroke-width="2"/>
        <path fill="#102b3f" d="M0 0h6a6 6 0 0 1-6 6zM0 0h-6a6 6 0 0 1 6-6z"/>
      </g>
    </svg>`));
}

// Saved activity details use the finish-screen framing and its route key.
export function savedAstraActivityMap(sum, open) {
  const data=cleanAstraRidden(sum?.astraRidden), trail=data&&unpackAstraRidden(data);
  if(open&&!trail)return astraActivityMap(sum?.route,open);
  if(!trail&&!outline(sum?.route))return null;
  const lines=trail?.paths||[Array.from({length:sum.route.length/2},(_,i)=>({x:sum.route[i*2],z:sum.route[i*2+1]}))];
  const raw=lines.flat(), xs=raw.map(p=>p.x), zs=raw.map(p=>p.z);
  const west=Math.min(...xs),east=Math.max(...xs),north=Math.min(...zs),south=Math.max(...zs);
  if(west===east&&north===south)return null;
  const scale=Math.min(848/(east-west),328/(south-north));
  const paths=lines.map(line=>line.map(({x,z})=>[
    480+(x-(east+west)/2)*scale,212+(z-(north+south)/2)*scale
  ]));
  const [x,y]=paths[0][0],[endX,endY]=paths.at(-1).at(-1);
  const loop=Math.hypot(x-endX,y-endY)<32;
  const label=trail?"Route ridden in Astra":"Saved Astra route outline";
  const pathMarkup=paths.map(p=>`<polyline points="${p.join(" ")}"/>`).join("");
  const drawing=svg(`<svg role="img" aria-label="${label}" viewBox="0 0 960 424">
    <g fill="none" stroke="#073042" stroke-width="16" stroke-linecap="round" stroke-linejoin="round">${pathMarkup}</g>
    <g fill="none" stroke="#61ffdb" stroke-width="9" stroke-linecap="round" stroke-linejoin="round">${pathMarkup}</g>
    <circle cx="${x}" cy="${y}" r="${loop?26:16}" fill="#61ffdb" stroke="#112e43" stroke-width="4"/>
    <g transform="translate(${endX} ${endY})">
      <circle r="16" fill="white" stroke="#112e43" stroke-width="4"/>
      <path fill="#102b3f" d="M0 0h14a14 14 0 0 1-14 14zM0 0h-14a14 14 0 0 1 14-14z"/>
    </g></svg>`);
  const figure=h(open?"button.done-map.map.fa-astra-map.fa-astra-ridden":"figure.map.fa-astra-map.fa-astra-ridden",
    open?{type:"button",onclick:open,"aria-label":"Open Astra ride"}:{},drawing,
    h(open?"span.fa-route-key":"figcaption.fa-route-key",{},h("b",{},icon("explore",16),trail?"Route ridden":"Saved route outline"),
      h("span",{},"Start"),h("span",{},"Finish")),
    data?.partial&&h("small.fa-ridden-note",{},"Some short sections weren’t kept in this map."));
  if(data?.native)import("./alpine-land.js").then(({drawSavedAstraMap})=>{
    if(!figure.isConnected)return;
    const canvas=h("canvas",{width:960,height:424,role:"img","aria-label":label});
    if(drawSavedAstraMap(canvas,trail,data.native[3]))drawing.replaceWith(canvas);
  }).catch(()=>{}); // Keep the recorded trace visible if the terrain cannot load.
  return figure;
}

export function journalCard(a,s,source,media,props) {
  const stat = (title,value)=>h("span",{},h("small",{text:title}),h("b",{text:value}));
  const when = dayShort(a.start)+" · "+timeOf(a.start);
  return h("button.row.fa-record", {type:"button",...props},
    h("span.fa-meta",{},h("span.fa-sport",{},sportIcon(rideKind(a),18)),h("span",{text:when+(source?" · "+source:"")})),
    h("b",{text:a.name}),
    s && h("span.fa-record-stats",{},
      stat("Distance",s.dist==null?"–":dist(s.dist)),
      stat("Elevation",s.ascent==null?"–":height(s.ascent).join(" ")),
      stat("Time",dur(s.moving??s.secs??0))),
    media, s?.tss!=null && h("small.fa-stress",{text:"TSS "+Math.round(s.tss)}));
}

// An Astra ride's map as a picture, for a card in a list (Fitness +'s feed): Astra's own land under the route ridden,
// where the ride kept it (drawSavedAstraMap, as the ride's page draws it), else the route's own drawing.
// → Promise of an image URL, or null (no route kept)
export async function astraPicture(sum) {
  const fig = savedAstraActivityMap(sum);
  if (!fig) return null;
  const data = cleanAstraRidden(sum?.astraRidden), trail = data && unpackAstraRidden(data);
  if (data?.native) {
    try {
      const { drawSavedAstraMap } = await import("./alpine-land.js");
      const canvas = document.createElement("canvas"); canvas.width = 960; canvas.height = 424;
      if (drawSavedAstraMap(canvas, trail, data.native[3]))
        return await new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(URL.createObjectURL(b)) : no()), "image/jpeg", 0.88));
    } catch (_) {} // (the drawing below instead)
  }
  const drawing = fig.querySelector("svg");
  if (!drawing) return null;
  drawing.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  // (on the ride page's Astra green)
  const box = drawing.getAttribute("viewBox") || "0 0 960 424", [, , w, hgt] = box.split(/\s+/);
  drawing.insertAdjacentHTML("afterbegin", `<defs><linearGradient id="fa-astra-ground" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#284941"/><stop offset="1" stop-color="#112824"/></linearGradient></defs><rect width="${w}" height="${hgt}" fill="url(#fa-astra-ground)"/>`);
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(drawing.outerHTML);
}

// A list's card (Activities) with its ride's real map: the route's outline in the tile till the card comes near the
// screen, then the picture (picture() → Promise of an image URL, or null: the outline kept). Pictures kept by key, so a
// list drawn again shows each at once, not the outline first.
const listPics = new Map(), listDone = new Map();
let listSeen = null;
const showPic = (tile, url) => {
  const img = h("img.fa-ride-map", { alt: "", src: url });
  const put = () => tile.replaceChildren(img);
  img.decode ? img.decode().then(put, put) : put();
};
export function listMap(tile, key, picture) {
  if (!tile || !key || typeof picture !== "function") return tile;
  if (listDone.has(key)) { tile.replaceChildren(h("img.fa-ride-map", { alt: "", src: listDone.get(key) })); return tile; }
  const ask = () => {
    if (!listPics.has(key)) {
      const p = Promise.resolve().then(picture).then((url) => { if (url) listDone.set(key, url); else listPics.delete(key); return url; }, () => { listPics.delete(key); return null; });
      listPics.set(key, p);
    }
    listPics.get(key).then((url) => url && showPic(tile, url));
  };
  if (!("IntersectionObserver" in globalThis)) { ask(); return tile; }
  listSeen ||= new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) { listSeen.unobserve(e.target); e.target.__ask?.(); delete e.target.__ask; }
  }, { rootMargin: "500px 0px" });
  tile.__ask = ask;
  listSeen.observe(tile);
  return tile;
}
// (signed out: the pictures let go)
export function forgetListMaps() {
  for (const url of listDone.values()) if (url.startsWith("blob:")) URL.revokeObjectURL(url);
  listDone.clear(); listPics.clear();
}
