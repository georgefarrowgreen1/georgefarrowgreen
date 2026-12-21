// A single Core Bluetooth connection may supply several cycling roles.
// Enumerate only the profiles and characteristics allowed by the host.
export function attachBluetooth(native){
  const active=new Map();
  class Device extends EventTarget {
    constructor({id,name,link},service){
      super();this.id=id;this.name=name;this.link=link;this.chars=new Map();
      // One peripheral UUID can span many connections. Never let a delayed
      // read, control write or heartbeat target the replacement connection.
      const target=link===undefined?{id,service}:{id,service,link};
      const send=(action,extra)=>active.get(id)===this
        ?native({action,...target,...extra}):Promise.reject(Error("Sensor disconnected."));
      this.diagnostics=()=>send("diagnostics");
      this.heartbeat=()=>send("heartbeat",{service:0x1826});
      const characteristic=(profile,uuid,properties)=>{
        let c=this.chars.get(uuid);
        if(!c){
          c=new EventTarget();
          c.uuid=uuid;
          c.readValue=async()=>new DataView(new Uint8Array(await send("read",{uuid,service:profile})).buffer);
          c.writeValueWithResponse=bytes=>send("write",{uuid,service:profile,bytes:Array.from(bytes)});
          c.startNotifications=async()=>{await send("notify",{uuid,service:profile});return c;};
          c.stopNotifications=async()=>{await send("unsubscribe",{uuid,service:profile});return c;};
          this.chars.set(uuid,c);
        }
        if(properties)c.properties=properties;
        return c;
      };
      const primary=(profile,traits)=>({
        uuid:profile,
        getCharacteristic:async uuid=>characteristic(profile,uuid,traits?.find(c=>c.uuid===uuid)),
        getCharacteristics:async()=>{
          const rows=traits||(await send("profiles")).find(s=>s.uuid===profile)?.characteristics||[];
          return rows.map(c=>characteristic(profile,c.uuid,c));
        }
      });
      // A retired connection rejects, as Web Bluetooth does, rather than
      // handing back a server whose every request then fails.
      const live=()=>{if(active.get(id)!==this)throw Error("Sensor disconnected.");};
      this.gatt={
        connected:true,connect:async()=>{live();return this.gatt;},
        disconnect:()=>{
          if(active.get(id)!==this)return;
          this.gatt.connected=false;active.delete(id);native({action:"disconnect",...target}).catch(()=>{});
        },
        getPrimaryService:async(profile=service)=>{live();return primary(profile);},
        getPrimaryServices:async()=>(await send("profiles")).map(s=>primary(s.uuid,s.characteristics))
      };
    }
  }
  function disconnected(d){
    active.delete(d.id);
    d.gatt.connected=false;
    d.dispatchEvent(new Event("gattserverdisconnected"));
  }
  const measurements=new Set([0x2a37,0x2a63,0x2a5b,0x2ad2]);
  window.astraPeripheral=({id,link,uuid,bytes,capturedAtMs})=>{
    const d=active.get(id);if(!d||d.link!==link)return;
    if(!bytes)return disconnected(d);
    const c=d.chars.get(uuid);if(!c)return;
    const event=new Event("characteristicvaluechanged");
    // Older hosts have no timestamp. Never age out a control indication,
    // in particular a trainer stop or revocation of control.
    if(capturedAtMs!==undefined&&measurements.has(uuid)){
      if(!Number.isSafeInteger(capturedAtMs))return;
      const now=performance.now(),age=Date.now()-capturedAtMs;
      // Allow small differences in clock precision. Reject stale packets
      // and clock jumps before they can renew the recorder's freshness gate.
      if(age < -50||age>=4000)return;
      const at=now-Math.max(0,age);
      if(at<0||c.lastCapture!=null&&at<c.lastCapture-2)return;
      c.lastCapture=Math.max(c.lastCapture??0,at);
      event.astraCapturedAt=c.lastCapture;
    }
    c.value=new DataView(new Uint8Array(bytes).buffer);
    c.dispatchEvent(event);
  };
  // The gateway's handshake: what this Mac host accepts. Hosts before
  // contract 1 refuse the request, and the engine keeps contract 1.
  return {describe:()=>native({action:"contract",service:0x1826}),requestDevice:async({filters,remembered})=>{
    const service=filters[0].services[0],info=await native(remembered?{action:"reconnect",service,id:remembered}:{action:"pair",service});
    const prior=active.get(info.id);
    if(prior){
      if(prior.link===info.link)return prior;
      disconnected(prior);
    }
    const device=new Device(info,service);active.set(info.id,device);return device;
  }};
}
