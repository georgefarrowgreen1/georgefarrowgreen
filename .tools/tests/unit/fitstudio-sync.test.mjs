import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash, randomBytes, webcrypto} from 'node:crypto';
import {fitStudioSync} from '../../../functions/_fitstudio-sync.js';

const host = new URL('https://fitting.georgefarrowgreen.com');
const format = {name: 'RSA-OAEP', modulusLength: 2048, publicExponent: Uint8Array.of(1, 0, 1), hash: 'SHA-256'};
const alice = await webcrypto.subtle.generateKey(format, true, ['encrypt', 'decrypt']);
const bob = await webcrypto.subtle.generateKey(format, true, ['encrypt', 'decrypt']);
const pub = async key => Buffer.from(await webcrypto.subtle.exportKey('spki', key)).toString('base64url');
const aliceKey = await pub(alice.publicKey), bobKey = await pub(bob.publicKey);
const device = () => {
  const secret = randomBytes(32).toString('hex');
  return { secret, id: createHash('sha256').update(secret).digest('hex') };
};

function inMemoryR2(limit = Infinity) {
  const objects = new Map();
  let reads = 0;
  return {
    objects,
    get reads() { return reads; },
    async head(key) { reads++; return objects.get(key) || null; },
    async get(key) {
      const record = await this.head(key);
      return record && {...record, body: new Response(record.bytes).body};
    },
    async put(key, value, {onlyIf, customMetadata} = {}) {
      const previous = objects.get(key);
      if ((onlyIf?.etagDoesNotMatch === '*' && previous) ||
          (onlyIf?.etagMatches && previous?.etag !== onlyIf.etagMatches)) return null;
      const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : new Uint8Array(value);
      const record = {key, bytes, etag: createHash('sha256').update(bytes).digest('hex'), size: bytes.length, customMetadata};
      objects.set(key, record);
      return record;
    },
    async list({prefix, cursor, limit: pageSize}) {
      reads++;
      const matching = [...objects.keys()].filter(key => key.startsWith(prefix) && (!cursor || key > cursor)).sort();
      const keys = matching.slice(0, Math.min(limit, pageSize));
      return {objects: keys.map(key => objects.get(key)), truncated: keys.length < matching.length, cursor: keys.at(-1)};
    },
    async delete(keys) { for (const key of Array.isArray(keys) ? keys : [keys]) objects.delete(key); }
  };
}

const authentication = async req => req.headers.get('Cookie') === '__Host-fit=authorized' ? 'Kate' : null;
const envOf = options => ({FITTING_USERS: 'Kate:local-test-password', FILES_R2: inMemoryR2(), ...options});
function ask(env, subpath, {method = 'GET', signed = false, origin, secret, raw, bytes, noOrigin = false, attempt} = {}) {
  const headers = new Headers();
  if (signed) headers.set('Cookie', '__Host-fit=authorized');
  if (secret) headers.set('Authorization', 'Bearer ' + secret);
  if (origin || (signed && method !== 'GET' && !noOrigin)) headers.set('Origin', origin || host.origin);
  if (raw !== undefined) headers.set('Content-Type', 'application/json');
  if (bytes !== undefined) headers.set('Content-Type', 'application/octet-stream');
  if (attempt) headers.set('X-Fit-Result-Attempt', attempt);
  const request = new Request(new URL('/api/windows-sync/' + subpath, host), {
    method, headers, body: raw === undefined ? bytes : JSON.stringify(raw)
  });
  return fitStudioSync(request, env, subpath.split('?')[0], authentication);
}

const pair = (env, dev, publicKey = aliceKey) => ask(env, 'devices', {method:'POST', signed:true, raw:{id:dev.id, publicKey}});
const pathFor = (dev, fit, revision, transfer) => ['transfer', dev.id, fit, revision, transfer].join('/');
const upload = (env, path, body) => ask(env, path, {method: 'PUT', signed: true, ...body});

test('keeps unauthenticated browser requests, cross-origin registration and bearer-less inbox reads away from R2', async () => {
  const env = envOf(), dev = device();
  const signedOut = await ask(env, 'devices');
  assert.equal(signedOut.status, 401);
  assert.equal(signedOut.headers.get('Cache-Control'), 'no-store');
  assert.equal((await ask(env, 'inbox')).status, 401);
  assert.equal((await ask(env, 'devices', {method:'POST', signed:true, origin:'https://example.com', raw:{id: dev.id, publicKey: aliceKey}})).status, 403);
  assert.equal((await ask(env, 'devices', {method:'POST', signed:true, noOrigin:true, raw:{id: dev.id, publicKey: aliceKey}})).status, 403);
  assert.equal((await ask(env, 'invalid')).status, 404);
  assert.equal((await ask(env, 'inbox', {method:'POST'})).status, 405);
  assert.equal(env.FILES_R2.reads, 0);
  assert.equal(env.FILES_R2.objects.size, 0);
  assert.equal((await ask(env, 'inbox', {secret:dev.secret})).status, 404);
  assert.equal((await ask(envOf({FILES_R2:null}), 'devices', {signed:true})).status, 503);
});

test('accepts a valid public key once, and rotating clinic credentials disconnects the scope', async () => {
  const env = envOf(), dev = device();
  assert.equal((await pair(env, dev, 'YWJj')).status, 400);
  assert.equal((await pair(env, {...dev, id:dev.id.toUpperCase()})).status, 400);
  assert.equal((await pair(env, dev)).status, 200);
  assert.equal((await pair(env, dev)).status, 200);
  assert.equal((await pair(env, dev, bobKey)).status, 409);
  const listing = await ask(env, 'devices', {signed:true});
  assert.deepEqual(await listing.json(), {devices:[{id:dev.id, publicKey:aliceKey}]});
  assert.equal([...env.FILES_R2.objects.keys()].some(key => key.includes(dev.secret)), false);
  assert.deepEqual(await (await ask(env, 'inbox', {secret:dev.secret})).json(), {items:[]});

  const rotated = {...env, FITTING_USERS: 'Kate:a-new-test-password'};
  assert.equal((await ask(rotated, 'inbox', {secret:dev.secret})).status, 404);
  assert.deepEqual(await (await ask(rotated, 'devices', {signed:true})).json(), {devices:[]});
});

test('publishes complete encrypted transfers and deletes their contents only for the receiving device', async () => {
  const env = envOf(), first = device(), second = device();
  const prefix = pathFor(first, 'rdr-loc-34', '1765000990000', 'transaction1');
  const otherPrefix = pathFor(second, 'rdr-loc-34', '1765000990000', 'transaction1');
  assert.equal((await pair(env, first)).status, 200);
  assert.equal((await pair(env, second, bobKey)).status, 200);
  const aes = await webcrypto.subtle.generateKey({ name:'AES-GCM', length:256 }, true, ['encrypt', 'decrypt']);
  const createPart = async text => {
    const iv = randomBytes(12);
    const output = await webcrypto.subtle.encrypt({name:'AES-GCM', iv}, aes, Buffer.from(text));
    return Buffer.concat([iv, Buffer.from(output)]);
  };
  const chunk0 = await createPart('confidential fixture');
  const chunk1 = await createPart('attachment fixture');
  const wrapped = await webcrypto.subtle.encrypt('RSA-OAEP', alice.publicKey, await webcrypto.subtle.exportKey('raw', aes));
  const wrappedKey = Buffer.from(wrapped).toString('base64url');
  const raw = {count:2, wrappedKey};
  assert.equal((await upload(env, prefix+'/manifest', {raw})).status, 409);
  assert.equal((await upload(env, prefix+'/0', {bytes:chunk0})).status, 200);
  assert.equal((await upload(env, prefix+'/0', {bytes:chunk0})).status, 200);
  assert.equal((await upload(env, prefix+'/0', {bytes:chunk1})).status, 409);
  assert.equal((await ask(env, prefix+'/0', {secret:first.secret})).status, 404);
  assert.deepEqual(await (await ask(env, 'inbox', {secret:first.secret})).json(), {items:[]});
  assert.equal((await upload(env, prefix+'/1', {bytes:chunk1})).status, 200);
  assert.equal((await upload(env, prefix+'/manifest', {raw})).status, 200);
  assert.equal((await upload(env, prefix+'/manifest', {raw})).status, 200);
  assert.equal((await upload(env, prefix+'/manifest', {raw:{...raw, count:1}})).status, 409);
  assert.equal((await upload(env, otherPrefix+'/0', {bytes:chunk0})).status, 200);
  assert.equal((await upload(env, otherPrefix+'/manifest', {raw:{...raw, count:1}})).status, 200);

  const queue = await (await ask(env, 'inbox', {secret:first.secret})).json();
  assert.deepEqual(queue, {items:[{fitId:'rdr-loc-34', revision:'1765000990000', transferId:'transaction1', count:2, wrappedKey}]});
  const encrypted = await ask(env, prefix+'/0', {secret:first.secret});
  assert.equal(encrypted.headers.get('Content-Type'), 'application/octet-stream');
  assert.equal(encrypted.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(Buffer.from(await encrypted.arrayBuffer()), chunk0);
  assert.ok([...env.FILES_R2.objects.values()].every(row => !Buffer.from(row.bytes).includes('confidential fixture')));
  assert.equal((await ask(env, prefix+'/1', {secret:second.secret})).status, 404);
  assert.equal((await ask(env, prefix+'/manifest', {method:'DELETE', secret:second.secret})).status, 404);
  assert.equal((await ask(env, prefix+'/1', {signed:true})).status, 401);
  assert.equal((await ask(env, prefix+'/9', {secret:first.secret})).status, 404);
  assert.equal((await ask(env, prefix+'/manifest', {method:'DELETE', secret:first.secret})).status, 200);
  assert.equal((await ask(env, prefix+'/manifest', {method:'DELETE', secret:first.secret})).status, 200);
  assert.equal((await ask(env, prefix+'/0', {secret:first.secret})).status, 404);
  assert.deepEqual(await (await ask(env, 'inbox', {secret:first.secret})).json(), {items:[]});
  assert.equal((await ask(env, otherPrefix+'/0', {secret:second.secret})).status, 200);
  assert.equal([...env.FILES_R2.objects.keys()].filter(key => key.includes(first.id)).length, 1);
});

test('validates uploads, supports pagination and removes pending copies when a device disconnects', async () => {
  const env = envOf({FILES_R2: inMemoryR2(1)}), dev = device();
  const first = pathFor(dev, 'fit_a', '1', 'a'), next = pathFor(dev, 'fit_b', '1', 'a');
  const staging = pathFor(dev, 'fit_c', '1', 'a');
  const bytes = Uint8Array.from({length: 28}, (_, i) => i);
  const raw = {count:1, wrappedKey:Buffer.alloc(256, 42).toString('base64url')};
  assert.equal((await upload(env, first+'/0', {bytes})).status, 404);
  assert.equal((await pair(env, dev)).status, 200);
  assert.equal((await upload(env, first+'/256', {bytes})).status, 404);
  assert.equal((await upload(env, first.replace('/1/', '/01/')+'/0', {bytes})).status, 404);
  assert.equal((await upload(env, first+'/0', {bytes:new Uint8Array(4 * 1024 * 1024 + 29)})).status, 413);
  assert.equal((await upload(env, first+'/0', {bytes:Uint8Array.of(1)})).status, 400);
  assert.equal((await upload(env, first+'/manifest', {raw:{count:0, wrappedKey: 'invalid'}})).status, 400);
  for (const prefix of [first, next, staging]) assert.equal((await upload(env, prefix+'/0', {bytes})).status, 200);
  for (const prefix of [first, next]) assert.equal((await upload(env, prefix+'/manifest', {raw})).status, 200);
  const page = await (await ask(env, 'inbox', {secret:dev.secret})).json();
  assert.equal(page.items[0].fitId, 'fit_a');
  assert.ok(page.cursor);
  const last = await (await ask(env, 'inbox?cursor='+encodeURIComponent(page.cursor), {secret:dev.secret})).json();
  assert.equal(last.items[0].fitId, 'fit_b');
  assert.equal(last.cursor, undefined);

  assert.equal((await ask(env, 'devices', {method:'DELETE', signed:true})).status, 401);
  assert.equal((await ask(env, 'devices', {method:'DELETE', secret:dev.secret})).status, 200);
  assert.equal((await ask(env, 'devices', {method:'DELETE', secret:dev.secret})).status, 200);
  assert.equal((await pair(env, dev)).status, 409);
  assert.equal((await ask(env, 'inbox', {secret:dev.secret})).status, 404);
  assert.deepEqual(await (await ask(env, 'devices', {signed:true})).json(), {devices:[]});
  assert.equal(env.FILES_R2.objects.size, 1);
});

test('selects one authenticated main PC and holds new transfers while it is disconnected', async () => {
  const env = envOf(), old = device(), main = device(), unregistered = device();
  const credentials = secret => ({method:'PUT', secret});
  const devices = async () => (await ask(env, 'devices', {signed:true})).json();
  assert.equal((await ask(env, 'main', {method:'PUT', signed:true})).status, 401);
  assert.equal((await ask(env, 'main', credentials(unregistered.secret))).status, 404);
  assert.equal((await pair(env, old)).status, 200);
  assert.equal((await pair(env, main, bobKey)).status, 200);
  assert.equal((await devices()).devices.length, 2);

  const bytes = new Uint8Array(32).fill(1);
  const oldTransfer = pathFor(old, 'fit-early', '1', 'job');
  assert.equal((await upload(env, oldTransfer + '/0', {bytes})).status, 200);
  assert.equal((await ask(env, 'main', credentials(main.secret))).status, 200);
  const mainList = await devices();
  assert.deepEqual(mainList.devices, [{id:main.id, publicKey:bobKey}]);
  assert.equal(mainList.main.id, main.id);
  assert.ok(Number.isFinite(mainList.main.lastSeen));
  assert.deepEqual(await (await ask(env, 'inbox', {secret:main.secret})).json(), {items:[],main:true});
  assert.deepEqual(await (await ask(env, 'inbox', {secret:old.secret})).json(), {items:[]});
  assert.ok((await devices()).main.lastSeen >= mainList.main.lastSeen);

  assert.equal((await upload(env, pathFor(old, 'fit-new', '1', 'job')+'/0', {bytes})).status, 409);
  assert.equal((await upload(env, oldTransfer + '/1', {bytes})).status, 200);
  assert.equal((await ask(env, 'main', {method:'DELETE', secret:old.secret})).status, 200);
  assert.equal((await devices()).main.id, main.id);
  assert.equal((await ask(env, 'devices', {method:'DELETE', secret:main.secret})).status, 200);
  assert.deepEqual(await devices(), {devices:[],main:null,mainRequired:true});
  assert.equal((await upload(env, pathFor(old, 'fit-newer', '1', 'job')+'/0', {bytes})).status, 409);
  assert.equal((await ask(env, 'main', credentials(old.secret))).status, 200);
  assert.equal((await devices()).main.id, old.id);
});

test('recovers staged parts and publishes a resumable encrypted reply before clearing an upload', async () => {
  const env = envOf({FILES_R2:inMemoryR2(1)}), main = device(), other = device();
  const route = pathFor(main,'fit_1','42','job');
  const reply = route.replace(/^transfer\//,'result/');
  const getStatus = async () => (await ask(env, route+'/status', {signed:true})).json();
  const publish = (path, attempt, fields) => ask(env, reply+path, {method:'PUT',secret:main.secret,attempt,...fields});
  const attempt = 'a'.repeat(32), another = 'b'.repeat(32);
  const bytes = new Uint8Array(32).fill(12), encrypted = new Uint8Array(33).fill(68);
  const original = {count:2,wrappedKey:Buffer.alloc(256,7).toString('base64url')};
  const result = {outcome:'stored',version:'rev-f4',count:1};
  assert.equal((await pair(env, main)).status, 200);
  assert.equal((await pair(env, other)).status, 200);
  assert.equal((await ask(env, 'main', {method:'PUT',secret:main.secret})).status, 200);
  assert.equal((await ask(env, route+'/status')).status, 401);
  assert.equal((await publish('/0', attempt, {bytes:encrypted})).status, 404);
  assert.equal((await upload(env, route+'/1', {bytes})).status, 200);
  assert.deepEqual(await getStatus(), {parts:[1],queued:false,result:null,head:null});
  assert.equal((await upload(env, route+'/0', {bytes})).status, 200);
  assert.equal((await upload(env, route+'/manifest', {raw:original})).status, 200);
  assert.deepEqual(await getStatus(), {parts:[0,1],queued:true,result:null,head:null});
  assert.equal((await ask(env, route+'/status', {signed:true,method:'DELETE'})).status, 409);
  assert.equal((await ask(env, reply+'/0', {method:'PUT',secret:other.secret,attempt,bytes:encrypted})).status, 404);
  assert.equal((await publish('/0', 'invalid', {bytes:encrypted})).status, 400);
  assert.equal((await publish('/manifest', attempt, {raw:result})).status, 409);
  assert.equal((await publish('/0', another, {bytes})).status, 200);
  assert.equal((await publish('/0', attempt, {bytes:encrypted})).status, 200);
  assert.equal((await ask(env, reply+'/0', {signed:true})).status, 404);
  assert.equal((await publish('/manifest', attempt, {raw:result})).status, 200);
  assert.deepEqual(await getStatus(), {parts:[],queued:false,result,head:null});
  assert.deepEqual(await (await ask(env, 'inbox',{secret:main.secret})).json(), {items:[],main:true});
  assert.equal((await ask(env, route+'/0', {secret:main.secret})).status, 404);
  assert.equal((await ask(env, reply+'/0')).status, 401);
  assert.deepEqual(new Uint8Array(await (await ask(env, reply+'/0', {signed:true})).arrayBuffer()), encrypted);
  assert.equal([...env.FILES_R2.objects.keys()].some(key => key.includes('/'+another+'/')), false);
  const duplicate = await publish('/manifest', another, {raw:{outcome:'removed',count:0,version:null}});
  assert.deepEqual((await duplicate.json()).result, result);
  assert.equal((await upload(env, route+'/0', {bytes})).status, 200);
  assert.deepEqual(await getStatus(), {parts:[],queued:false,result,head:null});

  const head = 'head/'+main.id+'/fit_1';
  const headPut = (version,backup,deleted) => ask(env, head, {method:'PUT',secret:main.secret,raw:{version,backup,deleted}});
  assert.equal((await headPut('rev-f4',false)).status, 200);
  assert.equal((await headPut('rev-f4',true)).status, 200);
  assert.equal((await headPut('rev-f4',false)).status, 200);
  assert.equal((await headPut('../bad',false)).status, 400);
  assert.deepEqual((await getStatus()).head, {version:'rev-f4',backup:true});
  assert.deepEqual(await (await ask(env, 'heads/'+main.id, {signed:true})).json(), {
    items:[{fitId:'fit_1',version:'rev-f4',backup:true}]
  });
  assert.equal((await headPut('rev-f5',false,'true')).status, 400);
  assert.equal((await headPut('rev-f5',false,null)).status, 400);
  assert.equal((await headPut('rev-f4',false,true)).status, 200);
  assert.deepEqual((await getStatus()).head, {version:'rev-f4',backup:false,deleted:true});
  assert.equal((await headPut('rev-f5',true,true)).status, 200);
  assert.equal((await headPut('rev-f5',false,true)).status, 200);
  assert.equal((await ask(env, 'heads/'+main.id)).status, 401);
  assert.deepEqual((await getStatus()).head, {version:'rev-f5',backup:true,deleted:true});
  assert.deepEqual(await (await ask(env, 'heads/'+main.id, {signed:true})).json(), {
    items:[{fitId:'fit_1',version:'rev-f5',backup:true,deleted:true}]
  });
  assert.equal((await headPut('rev-f6',false,false)).status, 200);
  assert.deepEqual((await getStatus()).head, {version:'rev-f6',backup:false});

  assert.equal((await ask(env, reply+'/manifest', {method:'DELETE',signed:true,origin:'https://example.com'})).status, 403);
  assert.equal((await ask(env, reply+'/manifest', {method:'DELETE',signed:true})).status, 200);
  assert.equal((await ask(env, reply+'/0', {signed:true})).status, 404);
  assert.deepEqual((await getStatus()).result, {...result,count:0});
  assert.equal((await publish('/manifest', attempt, {raw:result})).status, 200);
  assert.deepEqual((await getStatus()).result, {...result,count:0});
  assert.equal([...env.FILES_R2.objects.keys()].some(key => /\/(inbox|chunks|results)\//.test(key)), false);
});

test('selects one winner during concurrent main PC changes and preserves the old destination’s receipts', async () => {
  const env = envOf(), left = device(), right = device();
  await Promise.all([pair(env,left),pair(env,right)]);
  const promote = dev => ask(env,'main',{method:'PUT',secret:dev.secret});
  const bucket = env.FILES_R2, head = bucket.head.bind(bucket);
  let count = 0, release;
  const simultaneous = new Promise(resolve => { release = resolve; });
  bucket.head = async key => {
    const before = await head(key);
    if (key.endsWith('/main') && count < 2) {
      if (++count === 2) release();
      await simultaneous;
    }
    return before;
  };
  const race = await Promise.all([promote(left),promote(right)]);
  assert.deepEqual(race.map(response => response.status).sort(), [200,409]);
  const [winner,challenger] = race[0].ok ? [left,right] : [right,left];
  const route = pathFor(winner,'fit-old','1','still-queued');
  const reply = route.replace(/^transfer\//,'result/');
  const bytes = new Uint8Array(32).fill(7), attempt = 'c'.repeat(32);
  await upload(env,route+'/0',{bytes});
  await upload(env,route+'/manifest',{raw:{count:1,wrappedKey:Buffer.alloc(256,7).toString('base64url')}});
  const result = {outcome:'retry-full', count:0, version:null};
  assert.equal((await ask(env, reply+'/manifest', {method:'PUT',secret:winner.secret,attempt,raw:result})).status, 200);
  assert.equal((await promote(challenger)).status, 200);
  assert.equal((await ask(env, 'heads/'+winner.id, {signed:true})).status, 404);
  assert.equal((await ask(env, 'heads/'+challenger.id, {signed:true})).status, 200);
  assert.equal((await ask(env, 'head/'+winner.id+'/fit-old', {method:'PUT',secret:winner.secret,raw:{version:'rev-old',backup:true}})).status, 409);
  assert.equal((await ask(env, route+'/status', {method:'DELETE',signed:true})).status, 200);
  assert.deepEqual((await (await ask(env, route+'/status',{signed:true})).json()).result, result);
});
