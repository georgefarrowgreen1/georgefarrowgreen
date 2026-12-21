// The ride's finish screen, as its own module. alpine.js gathers the ride
// (replay, records, standings) and passes plain values and callbacks here.
// Nothing in this file reads the live ride: each part renders from what
// it is given, so it can be rendered and tested on its own.
import {h,icon,svg} from "./ui.js";

const btn=(title,action,cls="")=>h("button"+cls,{type:"button",onclick:action},title);

// Times in this ride that beat one already in the record book.
export function personalBests(run,book,duration){
  const bests=[];
  if(!run||run.assisted)return bests;
  const course=run.finish&&book?.records?.[run.key];
  if(course&&run.finish<course.seconds)bests.push("Course PB · "+duration(run.finish));
  for(const [key,effort] of Object.entries(run.climbs||{})){
    const before=book?.climbs?.[key];
    if(before&&effort.seconds<before.seconds)bests.push("Climb PB · "+duration(effort.seconds));
  }
  return bests;
}

// Height along the ride from its replay. Scrub to read it; let go to replay from there.
// Samples are replay rows: [seconds, edge, s, dir, speed, metres, ...].
export function elevationReplay(samples,play,{heightAt,far,high}){
  const points=[];
  for(const p of samples){
    let y;try{y=heightAt(p[1],p[2]);}catch{continue;}
    if(Number.isFinite(y)&&Number.isFinite(p[5]))points.push([p[5],y,p[0]]);
  }
  if(points.length<4)return null;
  const start=points[0][0],end=points.at(-1)[0];
  if(!(end-start>200))return null;
  const step=Math.max(1,Math.floor(points.length/300)),line=points.filter((p,i)=>i%step===0||i===points.length-1);
  const low=Math.min(...line.map(p=>p[1])),top=Math.max(...line.map(p=>p[1])),span=Math.max(8,top-low);
  const W=600,H=150,x=m=>((m-start)/(end-start)*W).toFixed(1),y=v=>(H-6-(v-low)/span*(H-18)).toFixed(1);
  const d=line.map((p,i)=>(i?"L":"M")+x(p[0])+" "+y(p[1])).join("");
  const chart=svg(`<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path class="as-climb-fill" d="${d}L${W} ${H}L0 ${H}Z"/><path class="as-climb-line" d="${d}"/><line class="as-climb-mark" x1="0" x2="0" y1="0" y2="${H}"/></svg>`);
  const mark=chart.querySelector("line");
  const read=h("span",{},far(end-start)+" · "+(top-low<2?"Flat":high(top-low)+" range"));
  const scrub=h("input",{type:"range",min:0,max:line.length-1,step:1,value:0,"aria-label":"Replay from a point on the ride"});
  const figure=h("div.as-climb-chart",{},chart,scrub);
  scrub.addEventListener("input",()=>{
    const p=line[+scrub.value];
    mark.setAttribute("x1",x(p[0]));mark.setAttribute("x2",x(p[0]));figure.classList.add("as-reading");
    read.textContent=far(p[0]-start)+" · "+high(p[1]);
    scrub.setAttribute("aria-valuetext",read.textContent);
  });
  scrub.addEventListener("change",()=>play(line[+scrub.value][2]));
  return h("section.rr-panel.as-climb",{},h("h3",{},icon("mountain",19),"Elevation",read),figure,
    h("small.as-climb-hint",{},"Drag along the profile and let go to replay from there"));
}

// The shareable ride card: a 1200 × 700 picture, downloaded on request.
export function downloadRideCard({backdrop,route,distance,detail,peak,trace}){
  const picture=h("canvas",{width:1200,height:700});
  const c=picture.getContext("2d");
  c.drawImage(backdrop,0,0,1200,480);
  c.fillStyle="#071e2b";c.fillRect(0,480,1200,220);
  const shade=c.createLinearGradient(0,0,800,0);
  shade.addColorStop(0,"#051728e6");shade.addColorStop(1,"#05172800");
  c.fillStyle=shade;c.fillRect(0,0,800,480);
  if(route){
    c.save();
    c.beginPath();c.roundRect(748,45,408,180,26);c.clip();
    c.drawImage(route,748,45,408,180);
    c.restore();
  }
  c.fillStyle="#95ffd4";c.font="bold 32px system-ui";c.fillText("ASTRA   /   VIRTUAL RIDE",60,86);
  c.fillStyle="white";c.font="bold 100px system-ui";c.fillText(distance,60,318);
  c.font="bold 37px system-ui";c.fillText(detail,60,393);
  c.fillStyle="#95ffd4";c.font="bold 30px system-ui";
  c.fillText("PEAK SPEED   "+peak,60,495);
  c.drawImage(trace,60,517,1080,152);
  h("a",{href:picture.toDataURL(),download:"Astra-ride.png"}).click();
}

// A summit photo with its caption, and a button to download it.
export function summitCard({image,name,height,seconds},{high,duration}){
  const picture=h("canvas",{width:image.width,height:image.height});
  const c=picture.getContext("2d");
  c.drawImage(image,0,0);
  const pad=Math.round(picture.width*.047),size=Math.round(Math.min(picture.height,picture.width)*.055);
  const shade=c.createLinearGradient(0,picture.height-5*size,0,picture.height);
  shade.addColorStop(0,"#071e2b00");shade.addColorStop(1,"#071e2bf0");
  c.fillStyle=shade;c.fillRect(0,0,picture.width,picture.height);
  c.fillStyle="#b3ffe2";c.font="bold "+Math.round(size*.52)+"px system-ui";
  c.fillText("ASTRA   /   SUMMIT     "+high(height)+"    ·    "+duration(Math.floor(seconds)),pad,picture.height-size*2,picture.width-pad*2);
  c.fillStyle="white";c.font="bold "+size+"px system-ui";
  c.fillText(name,pad,picture.height-size*.65,picture.width-pad*2);
  const save=()=>h("a",{href:picture.toDataURL(),download:"Astra-summit.png"}).click();
  return h("div.as-summit-shot",{},picture,btn([icon("download",18),"Download summit photo"],save));
}

// The title row: the ride's name with a pencil that edits it in the save
// panel, kept in step as the rider types, and any personal-best badges.
export function finishHeading(head,field,fallback,bests){
  const rename=btn(icon("edit",18),()=>{field.focus();field.select?.();},".as-rename");
  rename.setAttribute("aria-label","Rename ride");
  const heading=head.querySelector("h3");
  const titleRow=h("div.as-title");
  heading.before(titleRow);titleRow.append(heading,rename);
  field.addEventListener("input",()=>{heading.textContent=field.value.trim()||fallback;heading.title=heading.textContent;});
  if(bests.length)head.querySelector(".as-place").append(h("div.as-bests",{},bests.map(b=>h("span.as-best",{},icon("mountain",14),b))));
  return head;
}

// Count a figure such as "12.40", "1,204" or "01:02:03" up from zero, keeping its format, so the totals
// land with a little ceremony. With reduced motion the final figure simply stays.
export function countFigure(el,{duration=1100,reduce=globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches}={}){
  const text=el.textContent.trim();
  const time=/^(\d+):(\d\d)(?::(\d\d))?$/.exec(text),plain=/^\d{1,3}(?:,\d{3})*(?:\.\d+)?$|^\d+(?:\.\d+)?$/.test(text);
  if(reduce||!(time||plain))return null;
  const pad=n=>String(n).padStart(2,"0");
  let total,format;
  if(time){
    const [a,b,c]=[time[1],time[2],time[3]].map(Number),width=time[1].length;
    total=time[3]===undefined?a*60+b:a*3600+b*60+c;
    format=t=>time[3]===undefined?String(Math.floor(t/60)).padStart(width,"0")+":"+pad(t%60):
      String(Math.floor(t/3600)).padStart(width,"0")+":"+pad(Math.floor(t/60)%60)+":"+pad(t%60);
  }else{
    const decimals=(text.split(".")[1]||"").length,grouped=text.includes(",");
    total=Number(text.replace(/,/g,""));
    format=t=>grouped?t.toLocaleString("en-GB",{minimumFractionDigits:decimals,maximumFractionDigits:decimals}):t.toFixed(decimals);
  }
  if(!(total>0))return null;
  const start=performance.now();
  const frame=now=>{
    if(!el.isConnected)return;
    const p=Math.min(1,(now-start)/duration),eased=1-Math.pow(2,-10*p);
    const value=time?Math.round(total*eased):total*eased;
    el.textContent=p<1?format(value):text;
    if(p<1)requestAnimationFrame(frame);
  };
  el.textContent=format(0);
  requestAnimationFrame(frame);
  return text;
}

// The whole screen: the report on the left, saving on the right.
export function finishLayout({head,stats,panels,keep,exports,discard}){
  for(const figure of stats?.querySelectorAll?.("dd b")||[])countFigure(figure);
  return h("div.as-finish",{},
    h("section.rr-panel.as-report",{},head,stats,h("div.as-review-grid",{},...panels)),
    h("div.as-group",{},keep,exports.length>0&&h("div.as-links.as-export",{},exports),discard));
}
