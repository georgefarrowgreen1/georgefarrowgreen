// Load the paired registry and each actual module descriptor, including modules
// whose public assets are versioned when built. No account or network required.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';

const site = new URL('../../../', import.meta.url);
const shell = new URL('../inflite/today/public/', site);
const router = new URL('roof/router.js', shell);

function source(url) {
  const roots = { mail: '../inflite/email/public/', chats: 'pigeon/', fitness: 'fitness/', weather: 'weather/', markets: 'markets/' };
  assert.match(url, /^\/[a-z]+\/[A-Za-z0-9_./-]+$/);
  const [, name, ...parts] = url.split('/');
  const dir = Object.hasOwn(roots, name) ? new URL(roots[name], site) : new URL(name + '/', shell);
  const file = new URL(parts.join('/').replace(/^roof\/releases\/[\d.]+\//, 'roof/'), dir);
  assert.ok(file.href.startsWith(dir.href), url);
  return file;
}

test('Every installed connector opens its own app and has all of its startup and lazy assets', { skip: !existsSync(router) }, async t => {
  const { REGISTRY, parse } = await import(router);
  for (const [app, route] of Object.entries(REGISTRY)) await t.test(app, async () => {
    const { connector } = await import(source(route.connector));
    assert.equal(connector.app, app);
    assert.equal(parse(connector.href || route.path, { roof: true })?.app, app);
    assert.ok(connector.sections.length > 0);
    for (const [key, label, link] of connector.sections) {
      assert.ok(label.trim());
      const path = link || route.path + '#' + key;
      assert.equal(parse(path, { roof: true })?.app, app, path);
    }
    const assets = new Set([route.entry, ...route.css, ...connector.files, ...connector.lazy || []]);
    for (const url of assets) {
      const file = statSync(source(url));
      assert.ok(file.isFile() && file.size, url);
    }
  });
});
