// node .tools/tests/astra-stream.mjs
// Real WebSocket upgrades through workerd. All URLs stay inside Miniflare.
// Only this fixture can bypass the signed HTTP roster to issue test leases.
import {test} from "node:test";
import assert from "node:assert/strict";
import {setTimeout as wait} from "node:timers/promises";
import {build} from "esbuild";
import {Miniflare,convertV4MiniflareOptions} from "miniflare";
import {leaseRelay} from "../../functions/_astra-stream.js";

const host="https://fitness.inflite.ai",endpoint=host+"/api/fitness/ride-stream";
const a="a".repeat(32),b="b".repeat(32),c="c".repeat(32);
const pose={edge:0,s:100,dir:1,speed:12,pick:0,lane:0,standing:false,sampleMs:50};

test("Astra relay delivers only current mutual riders' poses over real sockets",{timeout:20000},async t=>{
  const bundle=await build({
    stdin:{resolveDir:import.meta.dirname,contents:`
      import {upgrade} from "../workers/astra-relay.js";
      export {AstraRelay} from "../workers/astra-relay.js";
      export default {fetch:upgrade};
    `},bundle:true,write:false,format:"esm",target:"es2022"
  });
  const mf=new Miniflare(convertV4MiniflareOptions({
    modules:true,script:bundle.outputFiles[0].text,compatibilityDate:"2026-06-17",
    durableObjects:{ASTRA_RELAY:{className:"AstraRelay",useSQLite:true}}
  }));
  const sockets=[];
  t.after(async()=>{
    for(const socket of sockets)socket.close();
    await mf.dispose();
  });
  const env={ASTRA_RELAY:await mf.getDurableObjectNamespace("ASTRA_RELAY")};
  const lease=(id,peers,session,ticket=true,room=null,volcano=false)=>
    leaseRelay(env,"",room,{id,peers,session,ticket,course:"",now:Date.now(),volcano});
  const upgrade=(token,origin)=>mf.dispatchFetch(endpoint,{headers:{
    Origin:origin,Upgrade:"websocket","Sec-WebSocket-Protocol":"astra-v1, a"+token
  }});
  async function connect(token,origin){
    assert.match(token,/^[0-9a-f]{96}$/);
    const res=await upgrade(token,origin);
    assert.equal(res.status,101);
    assert.equal(res.headers.get("Sec-WebSocket-Protocol"),"astra-v1");
    const socket=res.webSocket,closed=Promise.withResolvers();
    sockets.push(socket);
    const messages=new ReadableStream({
      start(stream){
        socket.addEventListener("message",e=>stream.enqueue(e.data));
        socket.addEventListener("close",e=>{stream.close();closed.resolve(e);});
      }
    }).getReader();
    socket.accept();
    return {
      closed:closed.promise,
      async read(){
        const {value,done}=await messages.read();
        assert.ok(!done,"socket closed before the expected frame");
        return JSON.parse(value);
      },
      async send(seq,extra={}){
        socket.send(JSON.stringify({seq,...pose,...extra}));
        const ack=await this.read();
        assert.equal(ack.ack,seq);
        assert.ok(Number.isSafeInteger(ack.now));
        return ack.now;
      }
    };
  }
  const sa="1".repeat(32),sb="2".repeat(32),sc="3".repeat(32);
  const token=await lease(a,[b,c],sa);
  assert.equal((await upgrade(token,"https://example.invalid")).status,403);
  const first=await connect(token,"https://inflite.ai");
  assert.equal((await upgrade(token,host)).status,403,"tickets are single use");
  const second=await connect(await lease(b,[a],sb),host);
  const third=await connect(await lease(c,[b],sc),"https://os.inflite.ai");

  // Same public ID, separate event. This must neither replace B nor see A.
  const event=await connect(await lease(b,[a],sb,true,c),host);

  // Only A and B are mutual. No sender-chosen identity or raw sensor fields.
  const updated=await first.send(1,{id:c,pwr:1000,hr:160,session:sb});
  assert.deepEqual(await second.read(),{id:a,updated,...pose});

  // A full second at the attacking cadence must not trip the room budget.
  // The optional animation flag crosses the relay without raw telemetry.
  for(let seq=2;seq<=11;seq++){
    await wait(100);
    const step={s:100+seq,coasting:seq>=8};
    const time=await first.send(seq,{...step,cad:88,pwr:365});
    assert.deepEqual(await second.read(),{id:a,updated:time,...pose,...step});
  }

  // Change the signed rosters while connected. The first frame on C must be
  // the *new* position. B must receive only the acknowledgement of its send.
  await lease(a,[c],sa,false);
  await lease(c,[a],sc,false);
  const stamp=await first.send(12,{s:106});
  assert.deepEqual(await third.read(),{id:a,updated:stamp,...pose,s:106});
  await second.send(1);
  await event.send(1);

  // Between roster refreshes a current rider may turn towards the island.
  // An older peer should next receive the return to a familiar shore road.
  await wait(250);
  await lease(a,[b,c],sa,false,null,true);
  await lease(b,[a],sb,false,null,true);
  await first.send(13,{edge:7,pick:3});
  assert.equal((await second.read()).pick,3);
  await first.send(14,{edge:32});
  assert.equal((await second.read()).edge,32);
  const back=await first.send(15,{edge:1});
  assert.deepEqual(await third.read(),{id:a,updated:back,...pose,edge:1});
  await leaseRelay(env,"",null,{leave:sa,now:Date.now()});
  assert.equal((await first.closed).code,1008,"leave must revoke the open socket");
  assert.equal((await third.closed).code,1008,"unrefreshed leases expire even without another message");
});
