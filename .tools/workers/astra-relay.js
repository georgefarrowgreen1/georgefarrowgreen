import {validPosition,usesVolcano} from "../../functions/_astra-stream.js";

const allowedOrigins=new Set(["https://fitness.inflite.ai","https://astra.inflite.ai","https://inflite.ai","https://os.inflite.ai"]);
const reject=(status=403)=>new Response(null,{status,headers:{"Cache-Control":"no-store"}});

// A single-use grant travels in the protocol offer, never a URL, cookie or
// selected subprotocol. Pass only the random ticket to the private object.
export async function upgrade(request,env){
  const ns=env.ASTRA_RELAY,headers=request.headers;
  if(!ns||env.ASTRA_RELAY_OFF==="1")return reject(503);
  if(request.method!=="GET"||request.url!=="https://fitness.inflite.ai/api/fitness/ride-stream"||
     headers.get("Upgrade")?.toLowerCase()!=="websocket"||!allowedOrigins.has(headers.get("Origin")))return reject();
  const match=/^astra-v1,\s*a([a-f0-9]{64})([a-f0-9]{32})$/.exec(headers.get("Sec-WebSocket-Protocol")||"");
  if(!match)return reject();
  try{
    if(env.RL40&&!(await env.RL40.limit({key:"astra:upgrade:"+(headers.get("CF-Connecting-IP")||"unknown")})).success)
      return reject(429);
    const stub=ns.get(ns.idFromString(match[1]));
    return await stub.fetch("https://astra/connect",{headers:{
      Upgrade:"websocket","Sec-WebSocket-Protocol":"astra-v1","X-Astra-Ticket":match[2]
    }});
  }catch{return reject();}
}

const leaseMs=3400, limit=512;
const validId=id=>typeof id==="string"&&/^[0-9a-f]{32}$/.test(id);
const ticketId=()=>crypto.randomUUID().replaceAll("-","");
function disconnect(ws){
  try{ws?.close(1008,"Ride link ended");}catch{}
}

// One volatile object per course and event. No persisted positions, schedules,
// profile names, credentials or sensor data. Both riders must still name each
// other in a short-lived roster from the authenticated HTTP handler.
export class AstraRelay {
  constructor(){
    this.members=new Map();
    this.tickets=new Map();
  }
  remove(m){
    this.members.delete(m.id);
    this.tickets.delete(m.ticket);
    clearTimeout(m.timer);
    disconnect(m.ws);
    m.ws=null;
  }
  expire(m){
    const left=m.until-Date.now();
    if(left<=0)this.remove(m);
    else m.timer=setTimeout(()=>this.expire(m),left);
  }
  renew(g,now){
    if(!Number.isFinite(g?.now)||g.now>now+1000||g.now+leaseMs<=now)return reject();
    if(validId(g.leave)){
      for(const m of this.members.values())if(m.session===g.leave)this.remove(m);
      return Response.json({});
    }
    if(!validId(g.id)||!validId(g.session)||!Array.isArray(g.peers)||g.peers.length>32||
       !g.peers.every(validId)||!(g.course===""||validId(g.course)))return reject();
    let m=this.members.get(g.id);
    if(m&&m.at>=g.now)return reject();
    if(m&&m.session!==g.session){this.remove(m);m=null;}
    if(!g.peers.length){if(m)this.remove(m);return Response.json({});}
    if(!m){
      if(!g.ticket||this.members.size>=limit)return reject(503);
      m={id:g.id,session:g.session,course:g.course};
      this.members.set(g.id,m);
    }
    m.volcano=g.volcano===true;
    m.at=g.now;
    m.until=Math.min(now,g.now)+leaseMs;
    m.peers=new Set(g.peers);
    if(!m.timer)this.expire(m);
    if(!g.ticket)return Response.json({});
    this.tickets.delete(m.ticket);
    m.ticket=ticketId();
    m.deadline=Math.min(m.until,now+3000);
    this.tickets.set(m.ticket,m);
    return Response.json({ticket:m.ticket});
  }
  connect(ticket,now){
    const m=this.tickets.get(ticket);
    if(!m||now>=m.deadline||now>=m.until)return reject();
    this.tickets.delete(ticket);
    disconnect(m.ws);
    const [client,server]=Object.values(new WebSocketPair());
    m.ws=server;
    server.accept();
    const drop=()=>{
      if(m.ws===server)m.ws=null;
      disconnect(server);
    };
    server.addEventListener("close",drop);
    server.addEventListener("error",drop);
    let seq=0,last=now,budget=4;
    server.addEventListener("message",({data})=>{
      const time=Date.now();
      // Ten poses per second while manoeuvring, plus clock jitter.
      // Still cap instantaneous bursts at four, even after a long silence.
      budget=Math.min(4,budget+Math.max(0,time-last)*.011);
      last=time;
      if(m.ws!==server||m.until<=time||typeof data!=="string"||data.length>256||budget<1)return drop();
      budget--;
      try{
        const p=JSON.parse(data);
        if(!Number.isSafeInteger(p.seq)||p.seq<=seq||!validPosition(p,m.course,m.volcano)||
           !Number.isFinite(p.lane)||Math.abs(p.lane)>3.45||typeof p.standing!=="boolean"||
           p.coasting!==undefined&&typeof p.coasting!=="boolean"||
           !Number.isInteger(p.sampleMs)||p.sampleMs<0||p.sampleMs>750)return drop();
        seq=p.seq;
        const {edge,s,dir,speed,pick,lane,standing,coasting,sampleMs}=p;
        const island=usesVolcano(edge,dir,pick);
        const frame=JSON.stringify({id:m.id,updated:time,edge,s,dir,speed,pick,lane,standing,coasting,sampleMs});
        server.send(JSON.stringify({ack:seq,now:time}));
        for(const id of m.peers){
          const other=this.members.get(id);
          if(!other?.ws||other===m||other.until<=time||!other.peers.has(m.id))continue;
          // A rider may enter the island between two roster updates.
          if(island&&!other.volcano)continue;
          try{other.ws.send(frame);}catch{disconnect(other.ws);other.ws=null;}
        }
      }catch{drop();}
    });
    return new Response(null,{status:101,webSocket:client,headers:{"Sec-WebSocket-Protocol":"astra-v1"}});
  }
  async fetch(request){
    const path=new URL(request.url).pathname;
    if(request.method==="POST"&&path==="/lease")return this.renew(await request.json(),Date.now());
    if(path==="/connect"&&request.headers.get("Upgrade")==="websocket")
      return this.connect(request.headers.get("X-Astra-Ticket"),Date.now());
    return reject(404);
  }
}
