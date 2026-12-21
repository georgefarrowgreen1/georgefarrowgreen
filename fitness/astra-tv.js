import {at,roadGap,travel,mix,clamp,fork,earthJunction,IMPORTED,VOLCANO,volcano,roads,wrap} from "./alpine-course.js";

// Chapters come from the route samples alone. Never infer a power record or
// a race result from speed. Stance and finish-line shots are optional fields.
export function rideMoments(samples){
  if(samples.length<2)return [];
  const end=samples.at(-1)[0];
  const start={time:0,label:"Start",camera:"chase"},finish={time:end,label:"Finish",camera:"roadside"};
  if(end<=12)return [start,finish];
  const best=new Map();
  function take(time,label,camera,score,threshold){
    if(score>threshold&&score>(best.get(label)?.score??-Infinity))best.set(label,{time,label,camera,score});
  }
  let low=Infinity;
  for(let i=0;i<samples.length;i++){
    const [time,edge,s,dir,v,metres,,,field,standing]=samples[i],prev=samples[i-1];
    const {y,grade,bend}=at({edge,s,dir});
    low=Math.min(y,low);
    take(time,"High point","heli",y,-Infinity);
    take(time,"Top speed","roadside",v,1);
    if(v<1||!prev)continue;
    if(edge===VOLCANO){
      for(const [start,end] of volcano.bridges)if(s>=start&&s<end)
        take(time,"Island crossing","wide",Math.min(s-start,end-s)/(end-start),0);
      for(const [start,end] of volcano.flows)if(s>=start&&s<end)
        take(time,"Lava flows","wide",Math.min(s-start,end-s)/(end-start),0);
      const [a,b]=volcano.tunnel;
      if(s>=a&&s<b)take(time,"Lava tunnel","chase",Math.min(s-a,b-s),0);
    }
    take(time,"Steepest climb","wide",grade,.04);
    take(time,"Cornering","aerial",v*v*Math.abs(bend),1.4);
    if(standing&&!prev[9])take(time,"Out of the saddle","chase",v,1);
    const dt=time-prev[0];
    if(dt>0&&dt<=4)take(time,"Acceleration","wide",(v-prev[4])/Math.max(.8,dt),.45);
    if(field&&prev[8]&&dt>0&&dt<=2){
      for(const rival of field){
        const before=prev[8].find(r=>r[0]===rival[0]);
        if(before&&before[6]>prev[5]&&rival[6]<=metres)take(time,"Overtake","wide",v,1);
      }
    }
  }
  // Keep each caption on screen long enough to read. Prioritise a pass or
  // a summit over minor acceleration when several events coincide.
  const moments=[start,finish];
  for(const label of ["Overtake","Lava tunnel","Lava flows","High point","Top speed","Island crossing","Out of the saddle","Steepest climb","Cornering","Acceleration"]){
    const m=best.get(label);
    if(!m||label==="High point"&&m.score-low<10||moments.some(c=>Math.abs(c.time-m.time)<5))continue;
    moments.push(m);
  }
  return moments.sort((a,b)=>a.time-b.time);
}

// Score independent moments, then merge overlaps so a short effort plays once.
export function highlights(samples,moments=rideMoments(samples)){
  if(samples.length<2)return [];
  const end=samples.at(-1)[0];
  if(end<=26)return [[0,end]];
  const windows=[];
  for(const {time:t} of moments){
    const start=Math.max(0,t-6),finish=Math.min(end,t+5);
    if(windows.length&&windows.at(-1)[1]>=start-1)windows.at(-1)[1]=finish;
    else windows.push([start,finish]);
  }
  return windows;
}

// A planned turn may have no explicit pick, and a rider can change exits
// between samples. Use the road actually reached, never the next fork's pick.
function recordedExit(row,edge,s,range){
  if(row.edge!==IMPORTED){
    if(row.edge!==edge){
      const pick=fork(row).options.findIndex(r=>r.id===edge);
      if(pick>=0)row.pick=pick;
    }
    return;
  }
  // Both Earth exits share one edge. Only a reachable forward offset from
  // the crossing identifies the exit, including an exact junction sample.
  const j=earthJunction(row);
  if(!j||j.distance>range+1e-6)return;
  for(const [i,q] of j.options.entries()){
    const after=wrap((s-q.s)*row.dir,roads[IMPORTED].length);
    if(j.distance+after<=range+1e-6){row.pick=i;return;}
  }
}

// Both rider and photo-finish samples store edge and position in columns
// 1–2. A manual turnaround records the new direction at the end of this
// interval, so follow the arrival road in the original direction.
export function replayTravel(row,next,metres,portion){
  if(next)recordedExit(row,next[1],next[2],metres);
  return travel(row,metres*portion);
}

// The viewer keeps at most ten seconds of numeric road poses at 10 Hz,
// matching the server's 32-rider limit. Never cache names, kit, weather,
// sensor data, profile fields or pixels. Identity comes from the current
// authorised roster on every frame. This buffer has no export or save path.
export function instantReplay(){
  let ids=[],frames=[],start=null,index=0;
  function clear(){
    ids=[];frames=[];start=null;index=0;
  }
  function sample(live,now){
    if(!live.length||live.length>32||live.some(r=>!r.broadcast)){
      clear();return live;
    }
    // riderMotion supplies stable id order. Even one withdrawal, a new
    // session, a suspended tab or an expired poll invalidates the whole cut.
    const last=frames.at(-1);
    if(last&&(live.length!==ids.length||now-last.time>1000&&start===null||
      live.some((r,i)=>r.id!==ids[i]||r.broadcast.seconds<last.rows[i].seconds)))clear();
    if(start===null){
      if(!frames.length)ids=live.map(r=>r.id);
      if(!frames.length||now-last.time>=100){
        const rows=live.map(r=>({edge:r.edge,s:r.s,dir:r.dir,pick:r.pick,lane:r.lane,speed:r.speed,
          standing:r.standing,opacity:r.opacity,metres:r.broadcast.metres,seconds:r.broadcast.seconds}));
        frames.push({time:now,rows});
        while(now-frames[0].time>10000)frames.shift();
      }
      return live;
    }
    const cursor=frames[0].time+now-start;
    if(cursor>=last.time){clear();return live;}
    while(frames[index+1].time<=cursor)index++;
    const a=frames[index],b=frames[index+1],t=clamp((cursor-a.time)/(b.time-a.time));
    return live.map((current,i)=>{
      const x=a.rows[i],y=b.rows[i],row={...current,...x};
      // Interpolate along the road, never straight across a switchback or a
      // U-turn. Hold one sample for a relocation without inventing speed.
      const range=(b.time-a.time)*.04+1;
      if(x.dir===y.dir)recordedExit(row,y.edge,y.s,range);
      const gap=roadGap(row,x.edge===y.edge?y:{...y,name:current.name});
      if(gap!=null&&gap>=0&&gap<=range){
        travel(row,gap*t);
        row.lane=mix(x.lane,y.lane,t);row.speed=mix(x.speed,y.speed,t);
      }
      row.broadcast={metres:mix(x.metres,y.metres,t),seconds:mix(x.seconds,y.seconds,t)};
      return row;
    });
  }
  return {sample,clear,
    get playing(){return start!==null;},
    get seconds(){return frames.length?Math.round((frames.at(-1).time-frames[0].time)/1000):0;},
    rewind(now){
      if(start===null&&this.seconds>=2){start=now;index=0;return true;}
      return false;
    }
  };
}
export function director(focus,others,seconds){
  const p=at(focus),group=[focus,...others]
    .map(r=>({r,gap:roadGap(focus,r)})).filter(o=>o.gap!=null&&Math.abs(o.gap)<500)
    .sort((a,b)=>b.gap-a.gap);
  const gap=group.length>1?group[0].gap-group[1].gap:0;
  const leader=gap>18&&group[0].r.speed>2?group[0].r:null;
  const segment=Math.floor(seconds/8)%5;
  const camera=["chase",leader?"heli":"wide",Math.abs(p.bend)>.007?"aerial":"roadside","chase",p.grade>.05?"heli":"aerial"][segment];
  const caption=leader?leader.label+" · breakaway · "+Math.round(gap)+" m":
    p.grade>.05?"Climbing · "+Math.round(p.grade*100)+"%":p.grade<-.045?"Descent · "+Math.round(-p.grade*100)+"%":
    group.length>2?"Bunch · "+group.length+" riders":"";
  return {camera,caption,leader};
}

// Split a broadcast field into road groups, front first: a gap of more than `split` metres between
// consecutive riders starts a new group. Each group's gap is to the leader, in metres and estimated
// seconds at the group's own speed (as the standings estimate it). Names: Front, Chase, Bunch.
export function raceGroups(riders,split=25){
  const sorted=riders.filter(r=>Number.isFinite(r.metres)).sort((a,b)=>b.metres-a.metres);
  const groups=[];
  for(const r of sorted){
    const last=groups.at(-1);
    if(!last||last.riders.at(-1).metres-r.metres>split)groups.push({riders:[r]});
    else last.riders.push(r);
  }
  const lead=sorted[0]?.metres;
  return groups.map((g,i)=>{
    const head=g.riders[0],gap=lead-head.metres;
    const name=groups.length===1?"Bunch":!i?"Front":i===groups.length-1&&groups.length>2?"Bunch":
      groups.length>3?"Chase "+i:"Chase";
    return {name,riders:g.riders,gap,seconds:i?Math.round(gap/Math.max(1,head.speed||0)):0};
  });
}

// Replay-only capture. Composite from the actual moving camera, never the
// screen, microphone, participant list or private file metadata.
export function clipWriter(){
  const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
  canvas.width=1280;canvas.height=720;
  const stream=canvas.captureStream(30);
  const mimeType=["video/webm;codecs=vp9","video/webm;codecs=vp8","video/mp4"].find(t=>MediaRecorder.isTypeSupported(t));
  const release=()=>stream.getTracks().forEach(t=>t.stop());
  let recorder;
  try{recorder=new MediaRecorder(stream,mimeType?{mimeType,videoBitsPerSecond:5500000}:undefined);}
  catch(e){release();throw e;}
  const chunks=[];
  let prev=-Infinity,discard=false,output;
  recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
  recorder.onstop=()=>{
    release();
    const done=output;output=null;
    if(!discard)done?.(chunks.length?new Blob(chunks,{type:recorder.mimeType}):null);
  };
  try{recorder.start(1000);}catch(e){release();throw e;}
  return {
    draw(source,now,subtitle,progress){
      if(!source.dataset.ready||!source.width||!source.height||now-prev<30)return;
      prev=now;
      const scale=Math.max(1280/source.width,720/source.height);
      const w=source.width*scale,h=source.height*scale;
      ctx.drawImage(source,(1280-w)/2,(720-h)/2,w,h);
      const fade=ctx.createLinearGradient(0,580,0,720);
      fade.addColorStop(0,"#05183000");fade.addColorStop(1,"#03152dec");
      ctx.fillStyle=fade;ctx.fillRect(0,580,1280,140);
      ctx.fillStyle="#95ffdc";ctx.font="bold 25px system-ui";ctx.fillText("ASTRA  /  TV",40,673);
      ctx.fillStyle="white";ctx.fillText(subtitle,247,673,985);
      ctx.fillStyle="#7dffd0";ctx.fillRect(0,714,1280*progress,6);
    },
    finish(fn){
      discard=!fn;output=fn;
      if(recorder.state!=="inactive")recorder.stop();
      else recorder.onstop();
    }
  };
}
