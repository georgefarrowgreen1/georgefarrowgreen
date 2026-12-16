// Only the native host can open a connection. The World gets a socket for
// its current ride, never a choice of destination, headers or credentials.
export function installRelay(native,current,target=window){
  const bytes=new TextEncoder();
  let live;
  target.astraRelayEvent=event=>!!live&&event?.id===live.id&&live.receive(event);
  target.astraRelay=(owner,token)=>{
    if(!current(owner)||typeof token!=="string"||!/^[0-9a-f]{96}$/.test(token))
      throw Error("Cannot open a ride connection.");
    live?.socket.close();
    const id=Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16).padStart(8,"0")).join("");
    const post=async(op,fields)=>native("relay",{op,owner,id,...fields});
    function finish(failed,notify=true){
      if(live?.id!==id)return;
      live=null;
      socket.readyState=2;
      socket.bufferedAmount=0;
      if(notify)post("close").catch(()=>{});
      queueMicrotask(()=>{
        socket.readyState=3;
        try{if(failed)socket.onerror?.();}finally{socket.onclose?.();}
      });
    }
    const socket={
      readyState:0,protocol:"",bufferedAmount:0,
      onopen:null,onmessage:null,onerror:null,onclose:null,
      close(){finish(false);},
      send(data){
        if(socket.readyState!==1)throw Error("Ride connection is closed.");
        if(!current(owner))return finish(false);
        if(socket.bufferedAmount)return;
        const size=typeof data==="string"&&data.length<=256&&bytes.encode(data).length;
        if(!size||size>256)throw Error("Invalid ride message.");
        socket.bufferedAmount=size;
        post("send",{data}).then(ok=>{
          socket.bufferedAmount=0;
          if(ok!==true)finish(true);
        },()=>finish(true));
      }
    };
    live={id,socket,receive({type,data}){
      if(!current(owner)){finish(false);return false;}
      if(type==="open"&&socket.readyState===0){
        socket.protocol="astra-v1";
        socket.readyState=1;
        socket.onopen?.();
      }else if(type==="message"&&socket.readyState===1&&typeof data==="string"&&
        data.length&&data.length<=512&&bytes.encode(data).length<=512){
        socket.onmessage?.({data});
      }else{
        finish(type!=="close"||socket.readyState===0,type!=="close");
        return false;
      }
      return live?.id===id;
    }};
    post("open",{token}).then(ok=>{if(ok!==true)finish(true);},()=>finish(true));
    return socket;
  };
  return ()=>live?.socket.close();
}
