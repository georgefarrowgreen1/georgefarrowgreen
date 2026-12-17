// The first regional expansion used the fourth exit everywhere except
// junction zero. Older clients with paths=4 cannot draw this turn or road.
export const supportsVolcano=b=>b?.paths===4&&b.volcano===true;
export const usesVolcano=(edge,dir,pick)=>edge===32||pick===3&&(edge+dir)%8===0;

// Both transports accept only positions on Astra's virtual roads.
export function validPosition({edge,s,dir,speed,pick},course,volcano=false) {
  return Number.isInteger(edge) && (course?edge===24:edge>=0&&edge!==24&&edge<=32) &&
    Number.isFinite(s) && s>=0 && s<=(course?550000:61000) &&
    Number.isFinite(speed) && speed>=0 && speed<=35 && [-1,1].includes(dir) &&
    [0,1,2,3].includes(pick) && !(pick===3&&course) && (volcano||!usesVolcano(edge,dir,pick));
}

// A signed, owner-checked ride-world request is the only source of membership.
// If the relay is missing or unreachable, the normal snapshot still works.
export async function leaseRelay(env,course,room,grant) {
  const ns=env.ASTRA_RELAY;
  if(!ns||env.ASTRA_RELAY_OFF==="1")return;
  let timer;
  try{
    const id=ns.idFromName("astra:v1:"+(room||"")+":"+course);
    const controller=new AbortController();
    const update=async()=>{
      const res=await ns.get(id).fetch("https://astra/lease",{
        method:"POST",body:JSON.stringify(grant),signal:controller.signal
      });
      if(!res.ok)return;
      const {ticket}=await res.json();
      if(typeof ticket==="string"&&/^[a-f0-9]{32}$/.test(ticket))return String(id)+ticket;
    };
    return await Promise.race([update(),new Promise(resolve=>{
      timer=setTimeout(()=>{controller.abort();resolve();},400);
    })]);
  }catch{/* Keep the authoritative response on transient relay errors. */}
  finally{clearTimeout(timer);}
}
