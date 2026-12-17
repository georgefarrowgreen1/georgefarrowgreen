import {test} from 'node:test';import assert from 'node:assert/strict';import {webcrypto} from 'node:crypto';import {connect} from '../../../pigeon/roof/draft-cloud350.js';import {E2E} from '../../../pigeon/crypto.js';
globalThis.crypto??=webcrypto;
async function setup(){const pair=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']),base=await E2E.pair(pair.privateKey,await crypto.subtle.exportKey('jwk',pair.publicKey)),meta={type:'draft',id:'drafts',from:'owner_a',to:'owner_a'},db=new Map(),remote=new Map(),calls=[],local=[['friend','A private unsent draft']],owner='owner_a';let alive=true,lose=false;const original=globalThis.fetch;
 globalThis.fetch=async(url,init={})=>{calls.push({url,init});assert.equal(init.headers['X-Inflite-Owner'],owner);if(!alive)return Response.json({error:'Account changed'},{status:409});const path=url.slice('/api/system/'.length);if(path==='drafts')return Response.json({backups:[...remote].map(([id,v])=>({id,revision:v.revision,updatedAt:v.updatedAt}))});if(path.startsWith('draft?device=')){const v=remote.get(path.slice(13));return v?Response.json(v):Response.json({error:'Gone'},{status:404})}assert.equal(path,'draft');const b=JSON.parse(init.body),had=remote.get(b.id);if(had?.operationId===b.operationId&&had.cipher===b.cipher)return Response.json(had);if((had?.revision||0)!==b.revision)return Response.json({error:'Newer copy'},{status:409});const result={...b,revision:b.revision+1,updatedAt:Date.now()};remote.set(b.id,result);if(lose){lose=false;throw Error('lost acknowledgement')}return Response.json(result)};
 const client=connect({owner,idb:{get:async k=>db.get(k),set:async(k,v)=>{db.set(k,v);return k},del:async k=>db.delete(k)},locked:async(k,fn)=>fn(),live:()=>alive,seal:values=>E2E.seal(base,meta,{d:values}),open:async ct=>(await E2E.open(base,meta,ct)).d,read:async()=>local});return{client,db,remote,calls,local,seal:values=>E2E.seal(base,meta,{d:values}),lock:()=>alive=false,lose:()=>lose=true,done:()=>{globalThis.fetch=original}}}
test('only encrypted envelopes leave the worker; recovery remains an explicit own-key read',async()=>{const e=await setup();try{const device='a'.repeat(32),other='b'.repeat(32);await e.client.save(device);assert.equal(e.remote.get(device).revision,1);assert.doesNotMatch(JSON.stringify(e.calls),/A private unsent draft/);assert.equal(e.db.size,0);e.remote.set(other,{revision:1,updatedAt:Date.now(),cipher:await e.seal([['friend','From another device']])});const copies=await e.client.copies('friend',device);assert.equal(copies[0].preview,'From another device');assert.deepEqual(e.local,[['friend','A private unsent draft']]);assert.equal(await e.client.restore(other,'friend',copies[0].revision,copies[0].updatedAt),'From another device');e.lock();await assert.rejects(()=>e.client.restore(other,'friend',copies[0].revision,copies[0].updatedAt));}finally{e.done()}});
test('lost acknowledgements retry the exact encrypted operation before saving newer local text',async()=>{const e=await setup();try{e.lose();await e.client.save('a'.repeat(32));assert.equal(e.db.size,1);const pending=[...e.db.values()][0];e.local[0][1]='New local draft';await e.client.save('a'.repeat(32));const writes=e.calls.filter(c=>c.init.method==='PUT').map(c=>JSON.parse(c.init.body));assert.equal(writes[1].operationId,pending.operationId);assert.equal(writes[1].cipher,pending.cipher);assert.equal(e.remote.get('a'.repeat(32)).revision,2);assert.equal(e.db.size,0);assert.doesNotMatch(JSON.stringify(e.calls),/New local draft/);}finally{e.done()}});

test('recovery lists only other devices even when this device has a different saved copy', async () => {
 const e=await setup(), device='a'.repeat(32);
 try {
  await e.client.save(device);
  e.local[0][1]='Newer local draft';
  assert.deepEqual(await e.client.copies('friend',device),[]);
  assert.ok(!e.calls.some(c=>c.url.endsWith('draft?device='+device)));
 } finally {e.done()}
});

test('recovery only restores the reviewed version, including after removal and recreation', async () => {
 const e=await setup(), device='a'.repeat(32), other='b'.repeat(32);
 try {
  e.remote.set(other,{revision:1,updatedAt:1000,cipher:await e.seal([['friend','Reviewed draft']])});
  const [reviewed]=await e.client.copies('friend',device);
  const restore=copy=>e.client.restore(copy.device,'friend',copy.revision,copy.updatedAt);
  e.remote.set(other,{revision:2,updatedAt:1000,cipher:await e.seal([['friend','Newer draft']])});
  await assert.rejects(()=>restore(reviewed));
  e.remote.set(other,{revision:1,updatedAt:2000,cipher:await e.seal([['friend','Recreated draft']])});
  await assert.rejects(()=>restore(reviewed));
  assert.equal(e.local[0][1],'A private unsent draft');
  const [fresh]=await e.client.copies('friend',device);
  assert.equal(await restore(fresh),'Recreated draft');
 } finally { e.done() }
});
