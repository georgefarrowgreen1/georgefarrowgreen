import {at,roadGap} from "./alpine-course.js";

// Score independent moments, then merge overlaps so a short effort plays once.
export function highlights(samples){
  if(samples.length<2)return [];
  const end=samples.at(-1)[0];
  if(end<=26)return [[0,end]];
  let peak=-Infinity,speed=-1,burst=-Infinity;
  const moments=[0,end];
  for(let i=0;i<samples.length;i++){
    const [t,edge,s,dir,v]=samples[i],height=at({edge,s,dir}).y;
    const accel=v-samples[Math.max(0,i-3)][4];
    if(height>peak){peak=height;moments[2]=t;}
    if(v>speed){speed=v;moments[3]=t;}
    if(accel>burst){burst=accel;moments[4]=t;}
  }
  const windows=[];
  for(const t of moments.sort((a,b)=>a-b)){
    const start=Math.max(0,t-6),finish=Math.min(end,t+5);
    if(windows.length&&windows.at(-1)[1]>=start-1)windows.at(-1)[1]=finish;
    else windows.push([start,finish]);
  }
  return windows;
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
