// Persist before sending. A retry after an interrupted upload is only
// acknowledged when Fitness has exactly the same file under this ID.
const decodes=body=>{try{atob(body);return true;}catch{return false;}};
const readable=r=>!!r&&typeof r==="object"&&!!r.meta&&typeof r.meta==="object"&&
  typeof r.meta.id==="string"&&typeof r.body==="string"&&decodes(r.body);
export const unreadableFile="astra-unreadable-sync-queue.json";
// Fitness answered that it will not keep this file itself (not an activity
// file, too big, no room left). Sending it again changes nothing, so it must
// not hold back the rides behind it. Sign-in, rate, server and network
// failures are not refusals: they stop the pass and everything is retried.
const refusal=e=>[400,413,415,422].includes(e?.status);
// The recorder's recovery copy of a ride. Once that ride is in the sync queue
// the copy is spare: left behind (the session ended, or Astra quit, during the
// upload) it would be offered again as an unfinished ride although it is
// already saved. Only this ride's copy is removed, never another ride's.
export async function forgetDraft(storage,owner,start){
  const key=["ride-in-progress",owner],draft=await storage.get(key);
  if(draft?.ride?.start!==start)return false;
  await storage.del(key);
  return true;
}
export function rideQueue({storage,account,send,read,report,warn=()=>{}}){
  let chain=Promise.resolve();
  const serial=work=>{
    const task=chain.then(work);
    chain=task.catch(()=>{});
    return task;
  };
  // Unreadable entries are kept under their own key, never overwritten, until
  // the rider has exported them. Older engines never read that key.
  const keptKey=owner=>["pending-unreadable",owner];
  const kept=async owner=>{
    const value=await storage.get(keptKey(owner));
    if(value==null)return [];
    return Array.isArray(value)?value:[{at:null,text:JSON.stringify(value)}];
  };
  const keptCount=owner=>kept(owner).then(rows=>rows.length,()=>0);
  // A damaged queue must not make every sync and every ride save throw. Move
  // the part that cannot be read aside first, then start again from what can.
  const load=async(key,owner)=>{
    let value,text;
    try{value=await storage.get(key);}
    catch(e){
      if(!(e instanceof SyntaxError)||!storage.text)throw e;
      text=String(await storage.text(key));
    }
    if(text===undefined){
      if(value==null)return [];
      if(Array.isArray(value)&&value.every(readable))return value;
    }
    const good=Array.isArray(value)?value.filter(readable):[];
    const bad=text??JSON.stringify(Array.isArray(value)?value.filter(r=>!readable(r)):value);
    const held=await kept(owner);
    await storage.put(keptKey(owner),[...held,{at:Date.now(),text:bad}]);
    await storage.put(key,good);
    warn("Saved sync queue was unreadable. "+good.length+" ride(s) kept; the rest was set aside for export.");
    return good;
  };
  // queued: called once `add` is stored here, before any upload is tried.
  const run=(owner,add,queued)=>{
    const current=()=>owner&&account()?.id===owner;
    return serial(async()=>{
      if(!current())throw Error("Sign in again.");
      const key=["pending",owner];
      let rows=await load(key,owner);
      if(!current())throw Error("Rider changed.");
      if(add){
        const old=rows.find(r=>r.meta.id===add.meta.id);
        if(old&&old.body!==add.body)throw Error("A different ride is waiting at this start time.");
        if(!old){rows=[...rows,add];await storage.put(key,rows);}
        await queued?.();
      }
      let conflict=false,refused="";
      for(const row of rows){
        if(!current()||account().offline)break;
        const bytes=Uint8Array.from(atob(row.body),c=>c.charCodeAt(0));
        try{
          const result=await send(row.meta,bytes,owner);
          if(!result.kept){
            if(!result.already||!current())break;
            // Fitness also flags another device's ride starting within a minute.
            // Keep the unmatched FIT for review without blocking later rides.
            let remote;
            try{remote=await read(row.meta.id,owner);}
            catch(e){
              if(e?.status!==404)break;
              conflict=true;
              continue;
            }
            if(remote.length!==bytes.length||!bytes.every((v,i)=>v===remote[i])){conflict=true;continue;}
          }
          if(!current())break;
          // Report only the last committed queue, even if local cleanup fails.
          const remaining=rows.filter(r=>r!==row);
          await storage.put(key,remaining);
          rows=remaining;
        }catch(e){
          if(!refusal(e)||!current())break;
          // Kept for export, and reported with what Fitness said.
          refused||=String(e.message||"Fitness couldn’t accept a ride.").slice(0,160);
        }
      }
      // The refusal is a fifth argument only when there is one.
      if(current())report(rows.length,conflict,rows[0],await keptCount(owner),...(refused?[refused]:[]));
      return !!add&&rows.some(r=>r.meta.id===add.meta.id);
    });
  };
  // What was set aside, as one file to save. Forget only what was saved.
  run.unreadable=owner=>serial(async()=>{
    const rows=await kept(owner);
    if(!rows.length)return null;
    return {name:unreadableFile,count:rows.length,
      text:JSON.stringify({kind:"astra-unreadable-sync-queue",owner,entries:rows},null,1)};
  });
  run.forgetUnreadable=(owner,count)=>serial(async()=>{
    const rows=await kept(owner);
    const rest=rows.slice(count);
    if(rest.length)await storage.put(keptKey(owner),rest);
    else await storage.del(keptKey(owner));
  });
  return run;
}

// Background retries back off while the queue stays blocked, from one
// minute up to the cap. A success or the network returning starts again
// at one minute. Syncs a rider starts never wait for this timer.
export function retrySchedule(attempt,{base=60000,cap=900000,timers=globalThis}={}){
  let failures=0,timer=null,stopped=false;
  const delay=()=>Math.min(cap,base*2**Math.min(failures,16));
  const arm=()=>{
    timers.clearTimeout(timer);
    if(stopped)return;
    timer=timers.setTimeout(async()=>{
      timer=null;
      try{await attempt();}catch{failures++;}
      if(timer===null)arm();
    },delay());
  };
  return {
    start(){stopped=false;arm();},
    stop(){stopped=true;timers.clearTimeout(timer);timer=null;},
    // Called with the outcome of every sync, whoever started it.
    settled(ok){
      const before=delay();
      failures=ok?0:failures+1;
      if(ok&&before!==delay())arm();
    },
    online(){failures=0;arm();},
    get delay(){return delay();}
  };
}
