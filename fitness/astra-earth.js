// Offline real roads. Public region packs contain no account or ride data.
import {regions} from "./astra-earth-data.js";
import {applyEarthChoice,earthJunction,turnAngles,turnHint,canExtendCourse,connectingLoop,extendCourse,clamp,mix} from "./alpine-course.js";
import {readPacingCourse} from "./roof/route-files.js";
import {h,icon} from "./ui.js";
import {junctionHeading} from "./astra-deck.js";

const digest=async line=>{
  const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(line)));
  return Array.from(new Uint8Array(hash).slice(0,16),x=>x.toString(16).padStart(2,"0")).join("");
};
const distance=(m,metric)=> (m/(metric?1000:1609.344)).toFixed(1)+(metric?" km":" mi");

// Resample each road independently. Both halves share a real junction.
// Smooth the elevation profile across a window of ~40 m so single DEM
// steps don't become kicks from the trainer. Anchor the common junction.
function samples(deltas){
  let x=0,y=0,z=0,length=0;
  const raw=[];
  for(let i=0;i<deltas.length;i+=3){
    x+=deltas[i];z+=deltas[i+1];y+=deltas[i+2];
    if(i)length+=Math.hypot(deltas[i],deltas[i+1])*.1;
    raw.push([x/10,y/4,z/10,length]);
  }
  const n=Math.ceil(length/5),points=[];
  for(let i=0,j=1;i<=n;i++){
    const d=length*i/n;
    while(j<raw.length-1&&raw[j][3]<d)j++;
    const a=raw[j-1],b=raw[j],t=clamp((d-a[3])/(b[3]-a[3]));
    points.push([0,1,2].map(k=>mix(a[k],b[k],t)));
  }
  const line=points.map((p,i)=>p.map((v,k)=>{
    if(!i||i===n)return raw[0][k];
    const w=Math.min(i,n-i,k===1?4:1);
    let total=0;
    for(let j=-w;j<=w;j++)total+=points[i+j][k]*(w+1-Math.abs(j));
    return Math.round(total*100/(w+1)**2)/100;
  }));
  // Bound grades where intersecting paths have different height samples.
  for(const step of [1,-1]){
    for(let j=step===1?1:n-1;line[j];j+=step){
      const p=line[j],q=line[j-step];
      p[1]=Math.min(p[1],q[1]+.23*Math.hypot(p[0]-q[0],p[2]-q[2]));
    }
  }
  return line;
}

export async function earthCourse(id){
  const pack=regions.find(r=>r.id===id);
  if(!pack)throw Error("Choose an Earth region.");
  const [out,back]=pack.ways.map(samples);
  // Close every loop at exactly the same height, including rough DEM seams.
  const y=Math.min(out[0][1],out.at(-1)[1],back[0][1],back.at(-1)[1]);
  for(const line of [out,back]){
    line[0][1]=line.at(-1)[1]=y;
    for(const step of [1,-1]){
      for(let i=step===1?1:line.length-2;line[i];i+=step){
        const p=line[i],q=line[i-step];
        p[1]=Math.round(100*Math.min(p[1],q[1]+.23*Math.hypot(p[0]-q[0],p[2]-q[2])))/100;
      }
    }
  }
  // The start is 170 m from the fork. Continuing follows the other half
  // of the figure of eight, or the rider can repeat the loop just ridden.
  const n=34;
  const line=[...back.slice(-n-1,-1),...out,...back.slice(1,-n)];
  const {region,names,terrain,water,lakes,towns}=pack;
  const fork={id:pack.fork,indices:[n,n+out.length-1],names};
  return {name:region,kind:"Astra Earth",loop:true,line,code:await digest(line),place:pack.origin.slice(),
    earth:{id,region,terrain,water,lakes,towns,fork}};
}

// A separate opt-in personal road per account. Keep the projected line and
// label only. No GPS origin, activity ID, file, timestamp or device metadata.
export function offlineRoad(source){
  if(!source||source.earth||source.key||source.loop||!Array.isArray(source.line)||
    source.line.length<2||source.line.length>100102||!/^[0-9a-f]{32}$/.test(source.code)||
    !source.line.every(p=>Array.isArray(p)&&p.length===3&&p.every(x=>Number.isFinite(x)&&Math.abs(x)<=501000)))
    throw Error("Choose a personal GPS route first.");
  return {name:String(source.name||"My road").slice(0,72),line:source.line,flat:!!source.flat,code:source.code,
    surface:source.surface==="Gravel"?"Gravel":"Asphalt",kind:"Saved on this device"};
}

// Joining a pack creates a private extension. The shared Earth loop and
// its public course hash stay unchanged for other riders.
export function earthConnections(track){
  if(!canExtendCourse(track))return [];
  const matches=[];
  for(const pack of regions){
    const [lon,lat]=pack.origin,dx=1111950*Math.cos(lat*Math.PI/180);
    pack.ways.forEach((steps,index)=>{
      let x=0,z=0,y=0;
      const loop=[];
      for(let i=0;i<steps.length;i+=3){
        x+=steps[i];z+=steps[i+1];y+=steps[i+2];
        loop.push([lon+x/dx,lat-z/1111950,y/4]);
      }
      const coords=connectingLoop(track,loop);
      if(coords)matches.push({name:pack.names[index],coords});
    });
  }
  return matches;
}

const button=(name,action)=>h("button",{type:"button",onclick:action},name);
export function earthPicker({track,prepare,setTrack,metric,storage,owner,current}){
  const selector=h("select",{"aria-label":"Earth region"},
    h("option",{value:"",disabled:true},"Explore offline roads"),
    regions.map(r=>h("option",{value:r.id},r.region+" · "+distance(r.metres,metric))));
  selector.value=track?.earth?.id||"";
  selector.onchange=()=>prepare(async()=>{
    const next=await earthCourse(selector.value);
    return ()=>{
      setTrack(next);
      requestAnimationFrame(()=>{if(current())document.querySelector("dialog.rr[open] .ae-region select")?.focus({preventScroll:true});});
    };
  });
  const box=h("section.ae-region",{"aria-label":"Astra Earth"},
    h("label.rr-field",{},h("span",{},"Astra Earth · offline"),selector));
  if(track?.earth){
    box.append(h("small",{},track.earth.fork.names.join(" · ")+" · Choose a loop at the junction"));
  }
  box.append(h("small.ae-credit",{},"© OpenStreetMap contributors · openstreetmap.org/copyright · ODbL · BRouter · OpenFreeMap · © OpenMapTiles"));
  const personal=track&&!track.earth&&!track.key&&!track.loop;
  if(canExtendCourse(track)){
    const extra=h("input",{type:"file",hidden:true,accept:".gpx,application/gpx+xml","aria-label":"Connecting GPX"});
    extra.onchange=()=>{
      const file=extra.files?.[0];
      if(file)prepare(async()=>{
        const route=await readPacingCourse(file);
        const next=await extendCourse(track,route.coords);
        return ()=>setTrack(next);
      });
    };
    box.append(extra,button("Extend with GPX",()=>extra.click()));
    for(const {name,coords} of earthConnections(track)){
      box.append(button("Add "+name+" loop",()=>prepare(async()=>{
        const next=await extendCourse(track,coords);
        return ()=>setTrack(next);
      })));
    }
  }
  if(!storage||!owner)return box;
  const key=["earth",owner],list=h("div.ae-library"),note=h("small",{role:"status"});
  box.append(list,note);
  const live=()=>current()&&box.isConnected;
  const show=saved=>{
    list.replaceChildren();
    if(saved){
      const load=button("Ride saved road",()=>prepare(async()=>{
        const data=offlineRoad(saved);
        if(await digest(data.line)!==data.code)throw Error("Saved road changed. Save the route again.");
        return ()=>setTrack(data);
      }));
      const remove=button("Remove",async()=>{
        remove.disabled=true;
        try{
          await storage.del(key);
          if(live()){show(null);note.textContent="Road removed from this device";}
        }catch{remove.disabled=false;note.textContent="Couldn’t remove the saved road.";}
      });
      list.append(h("small",{},"On this device · "+saved.name),load,remove);
    }
    if(personal&&track.code!==saved?.code){
      const save=button(saved?"Replace saved road":"Save road offline",async()=>{
        save.disabled=true;
        try{
          const data=offlineRoad(track);
          await storage.put(key,data,{commit:true});
          if(live()){show(data);note.textContent="Saved on this device";}
        }catch{save.disabled=false;note.textContent="Couldn’t save the road. Check device storage.";}
      });
      list.append(save);
    }
  };
  storage.get(key).then(data=>{
    if(live()&&(data||personal))show(data);
  }).catch(()=>{if(live())note.textContent="Couldn’t open saved roads.";});
  return box;
}

export function earthTurnPanel(panel,st,metric,announce,changed){
  const heading=junctionHeading(metric),buttons=h("div",{role:"group","aria-label":"Choose an Earth loop"});
  const root=h("div.al-turn.ae-turn",{hidden:true},heading.el,buttons);
  let approach,order,key,exits,last,straight;
  panel.insertBefore(root,panel.querySelector(".al-tip"));
  function choose(pick){
    if(root.hidden||!applyEarthChoice(st,key,pick))return false;
    if(changed)changed();else refresh();
    return true;
  }
  function refresh(){
    const next=earthJunction(st);
    root.hidden=!next||next.distance>220;
    if(root.hidden){
      if(last&&announce)announce.textContent="";
      last=null;
      return;
    }
    if(next.angles!==approach){
      approach=next.angles;
      key=next.id;
      order=approach[0]<approach[1]?[0,1]:[1,0];
      straight=Number(Math.abs(approach[0])>Math.abs(approach[1]));
      const angles=turnAngles(approach);
      exits=next.options.map(({name},i)=>({name,angle:angles[i],hint:turnHint(angles[i])}));
      buttons.replaceChildren(...order.map((i,index)=>{
        const opt=next.options[i],arrow=icon("level",18,2.6);
        arrow.style.transform="rotate("+(angles[i]-Math.PI/2)+"rad)";
        const length=distance(opt.length,metric),gain=Math.round(opt.gain*(metric?1:3.28084))+(metric?" m":" ft");
        const el=button([h("strong",{},arrow,opt.name),h("span",{},length+" · ↑ "+gain)],()=>choose(i));
        el.className="ac-road";
        el.setAttribute("aria-label",[exits[i].hint,opt.name,length,gain+" ascent"].join(", "));
        el.setAttribute("aria-keyshortcuts",[index+1,index?"ArrowRight":"ArrowLeft",i===straight?"ArrowUp":""].join(" ").trim());
        el.title="Press "+(index+1);
        return el;
      }));
    }
    const selected=exits[next.pick],range=heading.update(next.distance,selected);
    if(last!==selected){
      Array.from(buttons.children).forEach((b,i)=>b.setAttribute("aria-pressed",String(next.pick===order[i])));
      if(announce)announce.textContent="Junction in "+range+". Selected "+selected.hint+", "+selected.name+".";
      last=selected;
    }
    return selected;
  }
  refresh.choose=direction=>{
    if(root.hidden)return false;
    return choose(direction===null?straight:order[Number(direction)]);
  };
  return refresh;
}
