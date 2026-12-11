const assert = require('node:assert/strict');
const {existsSync, readFileSync} = require('node:fs');
const {resolve} = require('node:path');
const {test} = require('node:test');
const {chromium, webkit} = require('playwright');

const storageScript = readFileSync(resolve(__dirname, '../../fitting/fit-storage.js'), 'utf8');

test('fit attachments migrate atomically, stay available to shared records, and skip field-only writes', async () => {
  const chromiumPath = process.env.CHROMIUM || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
  const browser = process.env.FITTING_BROWSER === 'webkit' ? await webkit.launch()
    : await chromium.launch({executablePath:chromiumPath, args:['--no-sandbox']});
  try {
    const page = await browser.newPage();
    await page.route('https://fit-storage.test/**', route => route.request().url().endsWith('/fit-storage.js')
      ? route.fulfill({contentType:'text/javascript', body:storageScript})
      : route.fulfill({contentType:'text/html', body:'<!doctype html><script src="/fit-storage.js"></script>'}));
    await page.goto('https://fit-storage.test/');
    const result = await page.evaluate(async () => {
      const value = request => new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const settled = transaction => new Promise((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onabort = () => reject(transaction.error);
      });
      const legacy = {
        id:'original', v:{first:'Demo', saddleHeight:716},
        photos:[{id:'side', src:`data:image/jpeg;base64,${btoa('test image')}`, _comp:'temporary'}],
        desktopReport:{name:'Fit.pdf', bytes:new TextEncoder().encode('%PDF-test')}
      };
      const opening = indexedDB.open('pr-fitting', 1);
      opening.onupgradeneeded = () => opening.result.createObjectStore('fits', {keyPath:'id'});
      const oldDB = await value(opening);
      const seeding = oldDB.transaction('fits', 'readwrite');
      seeding.objectStore('fits').put(legacy);
      await settled(seeding);

      let blocked = false;
      const store = createFitStore({strict:true, onBlocked:() => { blocked = true; oldDB.close(); }});
      const database = await store.db();
      const inspect = id => value(database.transaction('fits').objectStore('fits').get(id));
      const old = await store.read(legacy.id);
      const {record, assets} = await store.prepare(await inspect(legacy.id));
      await store.update(record.id, () => record, assets);
      const migrated = await inspect(record.id);
      const metadata = !Object.hasOwn(migrated.photos[0], 'src') && !Object.hasOwn(migrated.photos[0], '_comp') &&
        !Object.hasOwn(migrated.desktopReport, 'bytes') && Boolean(migrated.photos[0].assetId && migrated.desktopReport.assetId);
      const before = await store.read(record.id);

      // A failed media lookup rolls back both the field change and removal of
      // the old attachment. Observe the value from another open connection.
      const second = createFitStore();
      await second.db();
      let rejected = false;
      try {
        await store.update(record.id, fit => ({...fit, v:{...fit.v, saddleHeight:801}, photos:[{id:'side', assetId:'missing'}]}));
      } catch (error){ rejected = /missing attachment/.test(error.message); }
      const afterFailure = await second.read(record.id);

      const operations = {get:IDBObjectStore.prototype.get, put:IDBObjectStore.prototype.put};
      let attachmentOperations = 0;
      for (const method of Object.keys(operations)) IDBObjectStore.prototype[method] = function(...args){
        if (this.name === 'attachments') attachmentOperations++;
        return operations[method].apply(this, args);
      };
      try {
        await Promise.all([
          store.update(record.id, fit => ({...fit, v:{...fit.v, saddleHeight:719}})),
          second.update(record.id, fit => ({...fit, v:{...fit.v, first:'Rider'}}))
        ]);
      } finally { Object.assign(IDBObjectStore.prototype, operations); }
      const fields = (await inspect(record.id)).v;

      await store.update('follow-up', () => ({...migrated, id:'follow-up'}));
      const earlyRead = store.read(record.id);
      await second.remove(record.id);
      const fromSnapshot = await earlyRead;
      const shared = await store.read('follow-up');
      await second.remove('follow-up');
      const reclaimed = (await store.asset(migrated.photos[0].assetId)) === null &&
        (await store.asset(migrated.desktopReport.assetId)) === null;

      const portable = fresh => fresh.photos[0].src === legacy.photos[0].src &&
        new TextDecoder().decode(fresh.desktopReport.bytes) === '%PDF-test' && !fresh.photos[0].assetId && !fresh.desktopReport.assetId;
      return {blocked, metadata, rejected, attachmentOperations, fields, reclaimed,
        compatible:portable(old) && portable(before) && portable(shared),
        preserved:afterFailure.v.saddleHeight === legacy.v.saddleHeight && portable(afterFailure),
        consistentRead:portable(fromSnapshot) && fromSnapshot.v.saddleHeight === 719};
    });
    assert.deepEqual(result, {
      blocked:true, metadata:true, rejected:true, attachmentOperations:0,
      fields:{saddleHeight:719, first:'Rider'}, reclaimed:true, compatible:true, preserved:true, consistentRead:true
    });
  } finally {
    await browser.close();
  }
});

test('live history retains removed attachments, while unsent draft bytes stay on their PC', async () => {
  const chromiumPath = process.env.CHROMIUM || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
  const browser = process.env.FITTING_BROWSER === 'webkit' ? await webkit.launch()
    : await chromium.launch({executablePath:chromiumPath, args:['--no-sandbox']});
  try {
    const page = await browser.newPage();
    await page.route('https://fit-storage.test/**', route => route.request().url().endsWith('/fit-storage.js')
      ? route.fulfill({contentType:'text/javascript', body:storageScript})
      : route.fulfill({contentType:'text/html', body:'<!doctype html><script src="/fit-storage.js"></script>'}));
    await page.goto('https://fit-storage.test/');
    const result = await page.evaluate(async () => {
      const store = createFitStore({strict:true});
      const image = label => `data:image/jpeg;base64,${btoa(label)}`;
      const originalSrc = image('original photo'), pendingSrc = image('pending photo');
      const original = await store.prepare({id:'shared-fit', photos:[{id:'original', src:originalSrc}],
        desktopReport:{name:'Fit.pdf', bytes:new TextEncoder().encode('%PDF-history')}});
      const pending = await store.prepare({photos:[{id:'pending', src:pendingSrc}]});
      const photoID = original.record.photos[0].assetId, reportID = original.record.desktopReport.assetId;
      const pendingID = pending.record.photos[0].assetId;
      await store.update(original.record.id, () => original.record, original.assets);
      await store.update(original.record.id, stored => ({
        ...stored, photos:[], desktopReport:null,
        liveFit:{revision:1,last:{},history:[],proposals:[],assets:[photoID,reportID]},
        livePending:{assets:[pendingID]}
      }), pending.assets);
      const exported = await store.read(original.record.id);
      const localOnly = await store.hasAsset(pendingID) && !Object.hasOwn(exported.liveAssets, pendingID);
      const restored = await store.prepare({...exported,id:'restored',livePending:null});
      let corruptRejected = false;
      try {
        await store.prepare({...exported,liveAssets:{...exported.liveAssets,[photoID]:pendingSrc}});
      } catch (error){ corruptRejected = /invalid history attachment/.test(error.message); }

      await store.remove(original.record.id);
      await store.update(restored.record.id, () => restored.record, restored.assets);
      const backup = await store.read(restored.record.id);
      const reclaimed = !await store.hasAsset(pendingID);
      return {
        localOnly, corruptRejected, reclaimed,
        retained:backup.liveAssets[photoID] === originalSrc && atob(backup.liveAssets[reportID].split(',')[1]) === '%PDF-history',
        confirmed:!restored.record.liveAssets && !restored.record.livePending
      };
    });
    assert.deepEqual(result, {localOnly:true, corruptRejected:true, reclaimed:true, retained:true, confirmed:true});
  } finally {
    await browser.close();
  }
});
