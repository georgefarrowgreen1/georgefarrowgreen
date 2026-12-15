// A single Core Bluetooth connection may supply several cycling roles.
// Enumerate only the profiles and characteristics allowed by the host.
export function attachBluetooth(native){
  const active=new Map();
  class Device extends EventTarget {
    constructor({id,name},service){
      super();this.id=id;this.name=name;this.chars=new Map();
      const send=(action,extra)=>native({action,id,service,...extra});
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
      this.gatt={
        connected:true,connect:async()=>this.gatt,
        disconnect:()=>{
          if(!this.gatt.connected)return;
          this.gatt.connected=false;active.delete(id);send("disconnect").catch(()=>{});
        },
        getPrimaryService:async(profile=service)=>primary(profile),
        getPrimaryServices:async()=>(await send("profiles")).map(s=>primary(s.uuid,s.characteristics))
      };
    }
  }
  window.astraPeripheral=({id,uuid,bytes})=>{
    const d=active.get(id);if(!d)return;
    if(!bytes){active.delete(id);d.gatt.connected=false;d.dispatchEvent(new Event("gattserverdisconnected"));return;}
    const c=d.chars.get(uuid);if(!c)return;
    c.value=new DataView(new Uint8Array(bytes).buffer);
    c.dispatchEvent(new Event("characteristicvaluechanged"));
  };
  Object.defineProperty(navigator,"bluetooth",{value:{requestDevice:async({filters,remembered})=>{
    const service=filters[0].services[0],info=await native(remembered?{action:"reconnect",service,id:remembered}:{action:"pair",service});
    if(active.has(info.id))return active.get(info.id);
    const device=new Device(info,service);active.set(info.id,device);return device;
  }}});
}
