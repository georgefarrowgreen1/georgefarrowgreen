'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {tmpdir} = require('node:os');
const {join} = require('node:path');
const {scanLibrary, readLibraryFit, validateBackupFit} = require('./library.cjs');

const webFit = {
  id: 'webfit123', fit: 'full', created: 1765000900000, updated: 1765000990000, step: 4,
  v: {first: 'Ada', last: 'Rider', bike: 'Cervélo R5', date: '2025-12-06', sadH_pre: 757, sadH_post: 755,
    sadH_ideal: 758, barReach_pre: 488, hoods_post: 522, stretchText: 'Plank — 2 × 30 s', shoeSet: [true, null, false]},
  pain: {neck: 2},
  products: [{n: 'Cleats', p: '35'}],
  follow: {of: 'pastfit56', date: '2025-11-10', fitter: 'Kate'},
  djson: 'cloud-file-id', dphotos: 'cloud-folder-id'
};
const points = [[0.15, 0.15], [0.4, 0.5], [0.73, 0.9]];
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xdb, 0x00, 0x10, 0xff, 0xd9]);
const JPEG_TWO = Buffer.from([0xff, 0xd8, 0xff, 0xee, 0x00, 0x15, 0xff, 0xd9]);
const jpeg = buffer => 'data:image/jpeg;base64,' + buffer.toString('base64');
const PDF = Buffer.from('%PDF-1.4\n% Test fit report\n%%EOF');

async function driveFixture(t, raw) {
  const temp = await fs.mkdtemp(join(tmpdir(), 'fit-studio-library-'));
  t.after(() => fs.rm(temp, {recursive: true, force: true}));
  const root = join(temp, 'Pedal Revolution – Fits');
  const fit = '2025-12-06 · Ada Rider · Full Precision Fit follow-up';
  const folder = join(root, fit);
  const photos = join(folder, 'photos');
  await fs.mkdir(photos, {recursive: true});
  await fs.writeFile(join(folder, 'fit.json'), JSON.stringify(raw));
  return {temp, root, fit, folder, photos};
}

test('loads the web fit, legacy photo, renamed ID photo and PDF without Drive file IDs', async t => {
  const legacy = {id: 'photo1', tag: 'Before · right side', cap: 'Starting angle', w: 1100, h: 1600, marks: [{p: points}], drive: 'old-id'};
  const recent = {id: 'photo2', tag: 'Posture', cap: 'After drills', w: 1000, h: 710, inc: false, marks: [], drive: 'new-id'};
  const {root, fit, folder, photos} = await driveFixture(t, {...webFit, photos: [legacy, recent]});
  const reportName = 'Pedal Revolution Precision Fit - Ada Rider.pdf';
  await Promise.all([
    fs.writeFile(join(photos, 'Before · side.jpg'), JPEG),
    fs.writeFile(join(photos, 'Other [photo2].jpg'), JPEG_TWO),
    fs.writeFile(join(folder, reportName), PDF)
  ]);
  const scanned = await scanLibrary(root);
  assert.equal(scanned.skipped, 0);
  assert.equal(scanned.entries[0].key, fit);
  const local = await readLibraryFit(root, fit, scanned.entries[0].stamp);
  assert.equal(local.missing, 0);
  assert.equal(local.fit.id, webFit.id);
  assert.deepEqual(local.fit.v, webFit.v);
  assert.deepEqual(local.fit.follow, webFit.follow);
  assert.deepEqual(local.fit.products, webFit.products);
  assert.deepEqual(local.fit.photos[0].marks, [{p: points}]);
  assert.equal(local.fit.photos[0].src, jpeg(JPEG));
  assert.equal(local.fit.photos[1].src, jpeg(JPEG_TWO));
  assert.equal(local.fit.photos[1].inc, false);
  assert.equal(local.fit.djson, undefined);
  assert.equal(local.fit.photos[0].drive, undefined);
  assert.equal(local.report.name, reportName);
  assert.deepEqual(Buffer.from(local.report.bytes), PDF);
  assert.deepEqual(await scanLibrary(root), scanned);
});

test('waits for late mirror files and rejects a stale stamp after a folder is renamed', async t => {
  const {root, fit, folder, photos} = await driveFixture(t, {...webFit, photos: [{id: 'late', tag: 'Other'}]});
  const [draft] = (await scanLibrary(root)).entries;
  const first = await readLibraryFit(root, fit, draft.stamp);
  assert.equal(first.missing, 1);
  assert.equal(first.fit.photos[0].src, '');
  assert.equal(first.report, null);

  await fs.writeFile(join(photos, 'Other [late].jpg'), JPEG);
  await fs.writeFile(join(folder, 'report.pdf'), PDF);
  const [complete] = (await scanLibrary(root)).entries;
  assert.notEqual(draft.stamp, complete.stamp);
  await assert.rejects(readLibraryFit(root, fit, draft.stamp), /changed during the scan/);
  assert.equal((await readLibraryFit(root, fit, complete.stamp)).missing, 0);

  const renamed = '2025-12-06 · Ada Smith · Full Precision Fit follow-up';
  await fs.rename(folder, join(root, renamed));
  const [entry] = (await scanLibrary(root)).entries;
  assert.equal(entry.key, renamed);
  assert.equal((await readLibraryFit(root, renamed, entry.stamp)).fit.id, webFit.id);
  await assert.rejects(readLibraryFit(root, fit, entry.stamp));
});

test('keeps duplicate legacy photos without pairing their angle measurements', async t => {
  const photos = [
    {id: 'side1', tag: 'Before · right side', marks: [{p: points}]},
    {id: 'side2', tag: 'Before · right side', marks: [{p: points}]}
  ];
  const fixture = await driveFixture(t, {...webFit, photos});
  await fs.writeFile(join(fixture.photos, 'Before · right side.jpg'), JPEG);
  await fs.writeFile(join(fixture.photos, 'Before · right side (1).jpg'), JPEG_TWO);
  const [entry] = (await scanLibrary(fixture.root)).entries;
  const local = await readLibraryFit(fixture.root, entry.key, entry.stamp);
  assert.equal(local.missing, 2);
  assert.deepEqual(local.fit.photos.map(photo => photo.src), ['', '', jpeg(JPEG_TWO), jpeg(JPEG)]);
  assert.ok(local.fit.photos.slice(2).every(photo => photo.tag === 'Other' && photo.inc === false && !photo.marks.length));
});

test('rejects traversal and skips through-directory links and linked attachments', async t => {
  const fixture = await driveFixture(t, {...webFit, photos: [{id: 'photo1', tag: 'Other'}]});
  let gotLinks = true;
  const external = join(fixture.temp, 'off-library');
  await fs.mkdir(external);
  await fs.writeFile(join(external, 'fit.json'), JSON.stringify(webFit));
  await fs.writeFile(join(external, 'private.jpg'), JPEG);
  try {
    await fs.symlink(external, join(fixture.root, 'external-fit'), 'junction');
    await fs.symlink(join(external, 'private.jpg'), join(fixture.photos, 'Other [photo1].jpg'), 'file');
  } catch (error) {
    if (!['EPERM', 'EACCES'].includes(error.code)) throw error;
    gotLinks = false;
  }
  const entries = (await scanLibrary(fixture.root)).entries;
  assert.deepEqual(entries.map(entry => entry.key), [fixture.fit]);
  const [{stamp}] = entries;
  for (const invalid of ['../off-library', '..\\off-library', '/tmp', 'external-fit', 'fit:entry']) {
    await assert.rejects(readLibraryFit(fixture.root, invalid, stamp));
  }
  if (gotLinks) assert.equal((await readLibraryFit(fixture.root, fixture.fit, stamp)).missing, 1);
});

test('validates backups without losing local data or permitting active photo payloads', () => {
  const local = validateBackupFit({...webFit, v: {...webFit.v, summary: 'Bike length < 100 mm'},
    photos: [
      {id: 'safe', tag: 'Before · side', src: jpeg(JPEG), marks: [{p: points}]},
      {id: 'malformed', tag: 'Other', src: 'data:image/jpeg;base64,ZXZpbA=='},
      {id: 'active', tag: 'Other', src: 'data:image/svg+xml;base64,PHN2Zy8+'},
      {id: '"/><img src=a>', src: jpeg(JPEG)}
    ]});
  assert.equal(local.v.summary, 'Bike length < 100 mm');
  assert.equal(local.v.sadH_ideal, 758);
  assert.deepEqual(local.fit, 'full');
  assert.deepEqual(local.photos.map(photo => photo.src), [jpeg(JPEG), '', '']);
  assert.deepEqual(local.photos[0].marks, [{p: points}]);
  assert.throws(() => validateBackupFit({id: 'abc', fit: 'bad', v: {}}), /invalid format/);
});
