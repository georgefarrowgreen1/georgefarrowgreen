import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const root = new URL('../../../', import.meta.url);
const read = path => readFileSync(new URL(path,root), 'utf8');

for (const [page,early,css] of [
  ...['account','fitness','markets','pigeon'].map(name=>[name+'/index.html',name+'/theme.js',name+'/styles.css']),
  ['weather/index.html','weather/early.js','weather/styles.css'],
  ['status/index.html','status/app.js','status/styles.css'],
  ['pigeon/tracker.html','pigeon/tracker.js','pigeon/tracker.css'],
  ['fitness/routes-demo.html','fitness/routes-preview.js','fitness/routes-preview.css'],
  ...['today/public','email/public','email/public/body'].map(dir=>{
    const base='../inflite/'+dir+'/';
    return [base+'index.html',base+(dir.endsWith('body')?'body.js':'theme.js'),base+(dir.endsWith('body')?'body.css':'app.css')];
  })
]) {
  test(page+' allows browser zoom without a document-wide gesture blocker',
    {skip:page.startsWith('../')&&!existsSync(new URL(page,root))},()=>{
      const viewport=read(page).match(/<meta name="viewport"[^>]*>/i)?.[0];
      assert.match(viewport,/width=device-width/);
      assert.doesNotMatch(viewport,/maximum-scale\s*=|user-scalable\s*=\s*(no|0)/i);
      assert.doesNotMatch(read(early),/__iflZoomBlocked|document\.addEventListener\(["']gesturestart/);
      assert.doesNotMatch(read(css),/\bhtml\s*\{[^}]*touch-action:\s*(?:pan-x pan-y|none)\s*;/);
    });
}
