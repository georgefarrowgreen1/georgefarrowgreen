// Persist before sending. A retry after an interrupted upload is only
// acknowledged when Fitness has exactly the same file under this ID.
export function rideQueue({storage,account,send,read,report}){
  let chain=Promise.resolve();
  const run=(owner,add)=> {
    const current=()=>owner&&account()?.id===owner;
    const work=async()=>{
      if(!current())throw Error("Sign in again.");
      const key=["pending",owner];
      let rows=await storage.get(key)||[];
      if(!current())throw Error("Rider changed.");
      if(add){
        const old=rows.find(r=>r.meta.id===add.meta.id);
        if(old&&old.body!==add.body)throw Error("A different ride is waiting at this start time.");
        if(!old){rows.push(add);await storage.put(key,rows);}
      }
      let conflict=false;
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
        }catch{break;}
      }
      if(current())report(rows.length,conflict,rows[0]);
      return !!add&&rows.some(r=>r.meta.id===add.meta.id);
    };
    const task=chain.then(work);
    chain=task.catch(()=>{});
    return task;
  };
  return run;
}
