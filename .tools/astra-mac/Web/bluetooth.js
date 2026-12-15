// Minimal Web Bluetooth surface used by the shared SIG decoder and FTMS controller.
export function attachBluetooth(native){
  const active=new Map();
  class Device extends EventTarget {
    constructor({id,name},service){
      super();this.id=id;this.name=name;this.chars=new Map();
      const send=(action,extra)=>native({action,id,service,...extra});
      this.diagnostics=()=>send("diagnostics");
      this.gatt={
        connected:true,connect:async()=>this.gatt,
        disconnect:()=>{this.gatt.connected=false;active.delete(id);send("disconnect").catch(()=>{});},
        getPrimaryService:async(profile=service)=>({getCharacteristic:async uuid=>{
          if(this.chars.has(uuid))return this.chars.get(uuid);
          const c=new EventTarget();
          c.readValue=async()=>new DataView(new Uint8Array(await send("read",{uuid,service:profile})).buffer);
          c.writeValueWithResponse=bytes=>send("write",{uuid,service:profile,bytes:Array.from(bytes)});
          c.startNotifications=async()=>{await send("notify",{uuid,service:profile});return c;};
          c.stopNotifications=async()=>{await send("unsubscribe",{uuid,service:profile});return c;};
          this.chars.set(uuid,c);return c;
        }})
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
    const device=new Device(info,service);active.set(info.id,device);return device;
  }}});
}
