// Persist before sending. A retry after an interrupted upload is only
// acknowledged when Fitness has exactly the same file under this ID.
export function rideQueue({storage,account,send,read,report}){
  let chain=Promise.resolve();
  const run=(owner,add)=> {
    const current=()=>owner&&account()?.id===owner;
    const work=async()=>{
      if(!current())throw Error("Sign in again.");
      const key=["pending",owner],rows=await storage.get(key)||[];
      if(!current())throw Error("Rider changed.");
      if(add){
        const old=rows.find(r=>r.meta.id===add.meta.id);
        if(old&&old.body!==add.body)throw Error("A different ride is waiting at this start time.");
        if(!old){rows.push(add);await storage.put(key,rows);}
      }
      let conflict=false;
      for(const row of [...rows]){
        if(!current()||account().offline)break;
        const bytes=Uint8Array.from(atob(row.body),c=>c.charCodeAt(0));
        try{
          const result=await send(row.meta,bytes,owner);
          if(!result.kept){
            if(!result.already||!current())break;
            const remote=await read(row.meta.id,owner);
            if(remote.length!==bytes.length||!bytes.every((v,i)=>v===remote[i])){conflict=true;continue;}
          }
          if(!current())break;
          rows.splice(rows.indexOf(row),1);
          await storage.put(key,rows);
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
