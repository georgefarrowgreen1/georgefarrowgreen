// Mockup helpers: icons, a stylised route map and an elevation profile, all deterministic.
const I={
  ride:'<circle cx="5.5" cy="17" r="3.5"/><circle cx="18.5" cy="17" r="3.5"/><path d="M5.5 17 9 9h6l3.5 8M9 9 12 17l3-8M13 6h3"/>',
  explore:'<path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14m6-12v14"/>',
  race:'<path d="M5 21V4m0 0h11l-2 4 2 4H5"/>',
  club:'<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M15.5 14.2c3 .2 5.5 2.6 5.5 5.8"/>',
  garage:'<path d="M3 21V9l9-6 9 6v12"/><path d="M7 21v-7h10v7"/>',
  progress:'<path d="M4 19h16M7 16V10m5 6V5m5 11v-4"/>',
  home:'<path d="M4 11 12 4l8 7v9H4z"/><path d="M10 20v-5h4v5"/>',
  power:'<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  heart:'<path d="M12 20s-8-4.7-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15.3 12 20 12 20z"/>',
  trainer:'<rect x="3" y="14" width="18" height="5" rx="2"/><circle cx="12" cy="9" r="4"/><path d="M12 13v1"/>',
  cadence:'<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>',
  arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
  chev:'<path d="m9 6 6 6-6 6"/>', down:'<path d="m6 9 6 6 6-6"/>',
  check:'<path d="m5 12 5 5 9-10"/>', dl:'<path d="M12 4v11m-5-5 5 5 5-5M5 20h14"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-9.5v.5"/>',
  warn:'<path d="M12 3 2 20h20z"/><path d="M12 10v4m0 3v.5"/>',
  mountain:'<path d="m2 20 7-12 4 6 3-4 6 10z"/>', clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  route:'<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h7a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h7"/>',
  cloud:'<path d="M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19 10a4 4 0 0 1-1 8z"/>',
  plus:'<path d="M12 5v14M5 12h14"/>', minus:'<path d="M5 12h14"/>', more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  pause:'<path d="M8 5v14m8-14v14"/>', pen:'<path d="M4 20h4L19 9l-4-4L4 16z"/>', share:'<path d="M12 3v12m-5-7 5-5 5 5M5 14v6h14v-6"/>',
  sound:'<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9a4 4 0 0 1 0 6"/>', users:'<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M16 4.5a3.2 3.2 0 0 1 0 6.2M21 20c0-2.8-1.8-5-4-5.7"/>',
  gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M4.9 4.9 7 7m10 10 2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  phone:'<rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M11 18.5h2"/>', bt:'<path d="m7 7 10 10-5 4V3l5 4L7 17"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>', sidebar:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/>',
};
document.querySelectorAll("[data-i]").forEach(el=>{
  el.outerHTML=`<svg class="i ${el.className||""}" style="${el.getAttribute("style")||""}" viewBox="0 0 24 24" aria-hidden="true">${I[el.dataset.i]}</svg>`;
});

// elevation: base rolling road plus named climbs
function elev(t,seed=1){
  const g=(c,w,h)=>h*Math.exp(-(((t-c)/w)**2));
  return 40+8*Math.sin(t*22*seed)+5*Math.sin(t*61+seed)+g(.14,.05,95)+g(.52,.07,210)+g(.78,.035,70);
}
document.querySelectorAll("svg.profile").forEach(svg=>{
  const W=+svg.dataset.w||800,H=+svg.dataset.h||140,pos=+(svg.dataset.pos||0),seed=+(svg.dataset.seed||1);
  const labels=svg.dataset.labels!=="0",n=220,pts=[];
  for(let k=0;k<=n;k++){const t=k/n;pts.push([t*W,elev(t,seed)]);}
  const lo=30,hi=280,pad=labels?22:6,y=v=>H-pad-(v-lo)/(hi-lo)*(H-pad-10);
  const line=pts.map(([x,v],k)=>(k?"L":"M")+x.toFixed(1)+" "+y(v).toFixed(1)).join("");
  // climbs in sunset colour
  const seg=(a,b)=>pts.filter(([x])=>x>=a*W&&x<=b*W).map(([x,v],k)=>(k?"L":"M")+x.toFixed(1)+" "+y(v).toFixed(1)).join("");
  const done=pts.filter(([x])=>x<=pos*W);
  const doneArea=done.length?`M0 ${H} `+done.map(([x,v])=>"L"+x.toFixed(1)+" "+y(v).toFixed(1)).join("")+` L${(pos*W).toFixed(1)} ${H}Z`:"";
  const px=pos*W,pv=elev(pos,seed);
  svg.setAttribute("viewBox",`0 0 ${W} ${H}`);svg.setAttribute("preserveAspectRatio","none");
  svg.innerHTML=`<defs><linearGradient id="pf${seed}" x2="0" y2="1"><stop stop-color="#8ff7d9" stop-opacity=".28"/><stop offset="1" stop-color="#8ff7d9" stop-opacity="0"/></linearGradient></defs>
  ${labels?[.25,.5,.75].map(f=>`<line x1="${f*W}" x2="${f*W}" y1="8" y2="${H-pad}" stroke="#ffffff10"/>`).join(""):""}
  <path d="${line} L${W} ${H} L0 ${H}Z" fill="url(#pf${seed})" opacity=".55"/>
  ${doneArea?`<path d="${doneArea}" fill="#8ff7d9" opacity=".22"/>`:""}
  <path d="${line}" fill="none" stroke="#8ff7d9" stroke-width="2" vector-effect="non-scaling-stroke"/>
  <path d="${seg(.08,.2)}" fill="none" stroke="#ffb381" stroke-width="3" vector-effect="non-scaling-stroke"/>
  <path d="${seg(.42,.6)}" fill="none" stroke="#ffb381" stroke-width="3" vector-effect="non-scaling-stroke"/>
  ${pos?`<line x1="${px}" x2="${px}" y1="4" y2="${H}" stroke="#fff" stroke-opacity=".7" vector-effect="non-scaling-stroke"/>`:""}
  ${labels?["0","6","12","18","24 km"].map((s,k)=>`<text x="${k*W/4+(k==0?2:k==4?-2:0)}" y="${H-5}" fill="#71839a" font-size="11" text-anchor="${k==0?"start":k==4?"end":"middle"}" font-family="Inter">${s}</text>`).join(""):""}`;
  if(pos){const d=document.createElement("div");}
});

// stylised route map around Lago Alba
document.querySelectorAll("svg.map").forEach(svg=>{
  const W=+svg.dataset.w||600,H=+svg.dataset.h||400,cx=W*(+svg.dataset.cx||.5),cy=H*(+svg.dataset.cy||.5),R=Math.min(W,H)*(+svg.dataset.r||.36);
  const ring=(r,a,b,ph=0)=>{let d="";for(let k=0;k<=120;k++){const t=k/120*Math.PI*2;const rr=r*(1+a*Math.sin(3*t+ph)+b*Math.cos(5*t+ph*2));d+=(k?"L":"M")+(cx+rr*Math.cos(t)*1.18).toFixed(1)+" "+(cy+rr*Math.sin(t)*.86).toFixed(1);}return d+"Z";};
  let contours="";for(let k=1;k<9;k++)contours+=`<path d="${ring(R*(.5+k*.22),.05+k*.008,.03,k*.7)}" fill="none" stroke="#9fe8d0" stroke-opacity="${.07-.004*k}" stroke-width="1"/>`;
  const route=ring(R,.07,.04,.3),lake=ring(R*.78,.05,.03,.9),island=ring(R*.22,.12,.05,2);
  const pt=(t)=>{const rr=R*(1+.07*Math.sin(3*t+.3)+.04*Math.cos(5*t+.6));return [cx+rr*Math.cos(t)*1.18,cy+rr*Math.sin(t)*.86];};const [sx,sy]=pt(1.62);
  const pos=svg.dataset.pos; let rider="";
  if(pos){const [rx,ry]=pt(1.62-(+pos)*Math.PI*2);rider=`<circle cx="${rx}" cy="${ry}" r="9" fill="#8ff7d9" stroke="#03261f" stroke-width="3"/>`;}
  svg.setAttribute("viewBox",`0 0 ${W} ${H}`);svg.setAttribute("preserveAspectRatio","xMidYMid slice");
  svg.innerHTML=`<defs><radialGradient id="land" cx=".5" cy=".5" r=".75"><stop stop-color="#163a3a"/><stop offset="1" stop-color="#0a1a26"/></radialGradient>
  <radialGradient id="lake" cx=".45" cy=".4"><stop stop-color="#1f5d86"/><stop offset="1" stop-color="#123c5c"/></radialGradient></defs>
  <rect width="${W}" height="${H}" fill="url(#land)"/>${contours}
  <path d="${lake}" fill="url(#lake)"/><path d="${island}" fill="#3a3a33"/><path d="${ring(R*.1,.2,.05,1)}" fill="#ff7a45" opacity=".85"/>
  <path d="M${cx} ${cy+R*.2} L${sx} ${sy}" stroke="#cfe3f2" stroke-opacity=".45" stroke-width="3" stroke-dasharray="2 5"/>
  <path d="${route}" fill="none" stroke="#03111d" stroke-width="9" stroke-opacity=".6"/>
  <path d="${route}" fill="none" stroke="#8ff7d9" stroke-width="4.5"/>
  ${svg.dataset.labels==="0"?"":[[.25,"5 km"],[.5,"12 km"],[.75,"18 km"]].map(([f,l])=>{const [x,y]=pt(1.62-f*Math.PI*2);return `<g font-family="Inter" font-size="11.5" font-weight="650"><rect x="${x-26}" y="${y-11}" width="52" height="22" rx="11" fill="#060e1a" stroke="#ffffff30"/><text x="${x}" y="${y+4}" fill="#cfe0ef" text-anchor="middle">${l}</text></g>`}).join("")}<circle cx="${sx}" cy="${sy}" r="8" fill="#03111d" stroke="#fff" stroke-width="3"/>${rider}
  ${svg.dataset.labels==="0"?"":`<text x="${cx}" y="${cy-R*.32}" fill="#cfe7ff" fill-opacity=".7" font-size="13" font-style="italic" text-anchor="middle" font-family="Inter">Lago Alba</text>
  <text x="${cx}" y="${cy+R*.32}" fill="#ffd0b0" font-size="11.5" font-weight="600" text-anchor="middle" font-family="Inter">Monte Fiamma</text>`}`;
});
