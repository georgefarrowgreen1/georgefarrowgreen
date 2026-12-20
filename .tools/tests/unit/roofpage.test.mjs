// Today's page (the inflite repo's today/public, where it's checked out beside this one), as One roof builds on it
// (spec §3.1, §3.8, §4.1, §9.4 TD): nothing it draws has an inline style or an inline script, which its CSP refuses;
// its page is InFlite's one page (the hub's marker, the frame's hosts: the header, the screens and the tab bar, the
// day's stylesheet and the framework's, the way in), its sheets InFlite's sheet in the frozen markup (Weather
// Notifications among them), each of the framework's static files asked for ahead (modulepreload); and app.js imports
// only the framework's static files (frame, router, header, tabs, sheet, toast, ui, search, send), the rest when needed.
// Where the inflite repo beside has no roof yet (its live branch, while this repo goes live first: roofSkip), the
// milestone-1 page is checked as it was.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { IFL, roofSkip, hasDayInsights } from './fixtures/roof.mjs';

// (the inflite repo beside, or where ROOF_IFL points: fixtures/roof.mjs)
const PUB = IFL ? new URL('today/public/', IFL) : new URL('file:///nonexistent/');
const skip = !existsSync(new URL('index.html', PUB)) && 'the inflite repo isn’t beside this one';
// (InFlite's page's cases: skipped, not failed, where the inflite repo beside has no hub yet, as its live branch beside
// main while this repo goes live first)
const tfSkip = skip || (!existsSync(new URL('../src/hub.js', PUB)) && 'the inflite repo beside is from before Today First (its live branch, while this repo goes live first)');
// (the milestone-1 page's own case, only where the roof isn't there; the roof's, only where it is)
const oldSkip = tfSkip || (!roofSkip && 'the inflite repo beside has the roof: its page is checked by the case after');
const roofOnly = tfSkip || roofSkip;
const pub = (f) => readFileSync(new URL(f, PUB));
const STATIC = ['frame', 'router', 'header', 'tabs', 'sheet', 'toast', 'ui', 'search', 'send',
  ...['tasks', 'screens', 'preload', 'performance', 'restore'].filter(f => existsSync(new URL(`roof/${f}.js`, PUB)))];
// (app.js after the shared block, which is a copy of MAIN's menu.js, unchanged here)
const own = () => { const js = String(pub('app.js')), end = js.indexOf('// ==== end of InFlite’s menu ===='.replace('’', "'")); return end > 0 ? js.slice(end) : js; };

test('nothing Today draws has an inline style or an inline script, which its CSP refuses', { skip: tfSkip }, () => {
  for (const f of ['index.html', '404.html']) {
    const html = String(pub(f));
    assert.ok(!/\sstyle\s*=/.test(html), `${f} has a style attribute`);
    assert.ok(!/<style\b/.test(html), `${f} has a <style>`);
    for (const [tag] of html.matchAll(/<script\b[^>]*>/g)) assert.match(tag, /\ssrc=/, `${f}: an inline script`);
    assert.ok(!/\son[a-z]+\s*=/.test(html), `${f} has an inline handler`);
  }
  for (const f of ['app.js', 'cards.js', 'day.js', 'apps.js', 'you.js']) {
    // (InFlite's shared menu sets its place with the CSSOM, which the CSP allows: only style="" in markup is refused)
    const js = String(pub(f));
    assert.ok(!/style=\\?["']/.test(js), `${f} writes a style attribute into markup`);
    assert.ok(!/setAttribute\(\s*["']style["']/.test(js), `${f} sets a style attribute`);
    assert.ok(!/\son[a-z]+=\\?["']/.test(js), `${f} writes an inline handler into markup`);
  }
});

test('its page is InFlite’s one page: the hub’s marker, the views and the tab bar, the day’s stylesheet, and the way in', { skip: oldSkip }, () => {
  const html = String(pub('index.html'));
  assert.match(html, /<head>\s*<meta charset="utf-8">\s*<meta name="ifl-hub" content="\/">/, 'the marker that says it’s the hub, first after its charset');
  assert.match(html, /<link rel="stylesheet" href="\/day\.css">/);
  assert.match(html, /<meta name="apple-mobile-web-app-title" content="InFlite">/);
  // (#in: the header, #views (#today, #apps, #you) and the tab bar; #today: its top card, Waiting, Coming Up, the rest)
  const inner = html.slice(html.indexOf('<div class="today-in"'), html.indexOf('<!-- Morning'));
  const ids = [...inner.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids, ['in', 'hd', 'views', 'today', 'kept', 'top', 'waiting', 'coming', 'rest', 'apps', 'you', 'tabs']);
  assert.match(inner, /<nav class="ifl-tabs" id="tabs" aria-label="InFlite"><\/nav>/);
  assert.match(inner, /<main id="apps" class="view" aria-label="Apps" hidden>/);
  assert.match(inner, /<main id="you" class="view" aria-label="You" hidden>/);
  // (Today never has a box to type in)
  const today = inner.slice(inner.indexOf('id="today"'), inner.indexOf('id="apps"'));
  assert.ok(!/<(input|textarea|select)\b/.test(today), 'nothing to type in on Today');
  // (the way in: Sign in, Chats' trip where the hub serves it, and quietly, Today's own)
  assert.ok(!/signinToday|Sign In Without Chats/.test(html), 'one way in: Sign in is Today’s own trip, never through Chats, so no second line');
});

test('under the roof, its page is the framework’s: the marker, the frame’s header and screens without the retired tab bar, roof.css, and the way in', { skip: roofOnly }, () => {
  const html = String(pub('index.html'));
  assert.match(html, /<head>\s*<meta charset="utf-8">\s*<meta name="ifl-hub" content="\/">/, 'the marker that says it’s the hub, first after its charset');
  assert.match(html, /<meta name="apple-mobile-web-app-title" content="InFlite">/);
  // (the stylesheets: Today's own, then the framework's (its tokens and components over app.css's), then the day's)
  const sheets = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map((m) => m[1]);
  assert.deepEqual(sheets, ['/app.css', '/roof/roof.css', '/day.css'], 'app.css, roof.css, day.css, in that order');
  // (#in: the header's host, #views (#today, #apps, #you: screens) and the tab bar's; #today: its top card, Mail's trip, Waiting, Coming
  // Up, the rest. Weather's screen is made in #views by the frame on first open)
  const inner = html.slice(html.indexOf('<div class="today-in"'), html.indexOf('<!-- The page'));
  const ids = [...inner.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids, ['in', 'hd', 'views', 'today', 'kept', ...(hasDayInsights ? ['insights'] : []), 'top', 'side', 'trip', 'waiting', 'coming', 'rest', 'apps', 'you']);
  assert.match(inner, /<div id="hd"><\/div>/, 'the header’s host, empty: the frame builds the header in it');
  assert.doesNotMatch(inner, /id="tabs"|class="ifl-tabs"/, 'the live shell has no retired tab bar host');
  assert.match(inner, /<main id="today" class="view ifl-screen" aria-label="Today">/);
  assert.match(inner, /<main id="apps" class="view ifl-screen" aria-label="Apps" hidden>/);
  assert.match(inner, /<main id="you" class="view ifl-screen" aria-label="Settings" hidden>/);
  const today = inner.slice(inner.indexOf('id="today"'), inner.indexOf('id="apps"'));
  assert.ok(!/<(input|textarea|select)\b/.test(today), 'nothing to type in on Today');
  assert.ok(!/signinToday|Sign In Without Chats/.test(html), 'one way in: Sign in is Today’s own trip, never through Chats, so no second line');
  assert.ok(!/class="bsheet"|class="dimmer"/.test(html), 'none of the page’s old sheets');
});

test('under the roof, its sheets are InFlite’s sheet, in the frozen markup: Morning, Every App’s, Edit Today, Weather Notifications and (stage 4) Mail Notifications', { skip: roofOnly }, () => {
  const html = String(pub('index.html'));
  const dialogs = [...html.matchAll(/<dialog\b[^>]*>[\s\S]*?<\/dialog>/g)].map((m) => m[0]);
  const ids = dialogs.map((d) => /\sid="([^"]+)"/.exec(d)?.[1]);
  // (stage 4's B0-b adds Mail Notifications with Mail's module, s4/spec §3.8; an inflite beside without Mail's module
  // has the four)
  const mail = existsSync(new URL('../../email/public/roof/mail.js', PUB));
  // (Today 1.35: You's folders, one sheet for the three, before Mail's)
  assert.deepEqual(ids, ['morning', 'sh-every', 'sh-edit', 'sh-wxnotify', 'sh-youfolder', ...(mail ? ['sh-mailnotify'] : [])], mail ? 'the six, as dialogs' : 'the five, as dialogs');
  if (mail) {
    assert.match(html, /<h2 id="sh-mailnotify-t" tabindex="-1">Mail Notifications<\/h2>/);
    assert.match(html, /<div class="ifs-body" id="mlnBody"><\/div><\/dialog>/, 'Mail Notifications’ body, drawn by mailnotify.js');
  }
  for (const [i, d] of dialogs.entries()) {
    const id = ids[i];
    const head = new RegExp(`^<dialog class="ifl-sheet" id="${id}" aria-labelledby="${id}-t"><div class="ifs-grab" aria-hidden="true"></div><header class="ifs-head"><h2 id="${id}-t" tabindex="-1">[^<]+</h2><button class="ifs-btn" type="button" data-close aria-label="Close">✕</button></header><div class="ifs-body"[^>]*>`);
    assert.match(d, head, `${id}: the frozen head (grab, h2 named by aria-labelledby, close)`);
    assert.match(d, /<\/div>(<footer class="ifs-acts">[\s\S]*<\/footer>)?<\/dialog>$/, `${id}: its body, then at most the action row, then the end`);
  }
  assert.match(html, /<h2 id="sh-wxnotify-t" tabindex="-1">Weather Notifications<\/h2>/);
  assert.match(html, /<div class="ifs-body" id="wxnBody"><\/div><\/dialog>/, 'Weather Notifications’ body, drawn by you.js');
  // (what Edit Today and Every App's had in their foot is in the sheet's action row)
  assert.match(dialogs[2], /<footer class="ifs-acts"><button class="ifl-btn" id="edReset" type="button">[^<]+<\/button><button class="ifl-btn primary" data-close type="button">Done<\/button><\/footer>/);
  assert.match(dialogs[1], /<footer class="ifs-acts"><button class="ifl-btn primary" type="button" id="evGo">/);
});

test('under the roof, each of the framework’s static files is asked for ahead (modulepreload), and app.js imports only those, the rest when needed', { skip: roofOnly }, () => {
  const html = String(pub('index.html'));
  const pre = [...html.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map((m) => m[1]);
  for (const f of STATIC) assert.ok(pre.includes(`/roof/${f}.js`), `/roof/${f}.js preloaded`);
  for (const f of ['modules', 'connectors']) assert.ok(!pre.includes(`/roof/${f}.js`), `/roof/${f}.js not preloaded: it’s loaded when needed`);
  for (const p of pre) assert.ok(existsSync(new URL(p.slice(1), PUB)), `${p} is there`);
  const js = String(pub('app.js'));
  const statics = [...js.matchAll(/^import\b[^'"]*["']([^"']+)["']/gm)].map((m) => m[1]);
  const roof = statics.filter((s) => s.startsWith('/roof/'));
  assert.deepEqual(statics.filter((s) => !s.startsWith('/roof/')), ['/cards.js'], 'beside the framework, Today’s own cards.js only');
  for (const s of roof) assert.ok(STATIC.map((f) => `/roof/${f}.js`).includes(s), `${s}: one of the framework’s static files`);
  assert.ok(roof.includes('/roof/frame.js'), 'the frame');
  // (modules.js and connectors.js: dynamic only, and no module's own file from the page)
  const dyn = [...js.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)].map((m) => m[1]);
  // (and Chat's own crypto, for the key pair a sign-in on a phone takes along for Chats: chatTrip, unlockChats)
  for (const d of dyn) assert.ok(['/apps.js', '/you.js', '/day.js', '/swipe.js', '/bell.js', '/roof/modules.js', '/roof/connectors.js', '/roof/workspace.js', '/roof/continuity.js', '/roof/offline-prefs.js', '/roof/ride-overview.js', '/chats/crypto.js'].includes(d), `import("${d}")`);
  assert.ok(!/\/weather\/roof\//.test(own()), 'the page never names a module’s file itself: the router’s registry does');
});

test('under the roof, app.js: the hub three ways with roof read as roof === true and kept, Sign in back to the screen, history kept for the frame, Weather’s old worker let go of', { skip: roofOnly }, () => {
  const js = own();
  assert.match(js, /j\?\.roof === true/, 'roof is only ever roof === true (a missing field: off, D14)');
  assert.match(js, /"ifl-hub-ready"/); assert.match(js, /"ifl-roof"/); assert.match(js, /"ifl-roof-bounce"/);
  assert.ok(/"yes"/.test(js) && /"no"/.test(js) && /"unknown"/.test(js), 'three ways: yes, no, unknown (D23)');
  assert.ok(!/then=\/["'`]/.test(js), 'Sign in never comes back to / alone: then= is the screen’s path and hash (RI15)');
  assert.equal((js.match(/\/#signin-today&then=\$\{thenHere\(\)\}/g) || []).length, 1, 'then= in the way in’s href (Today’s own trip)');
  assert.match(js, /signInHere\(location\.pathname \+ location\.hash\)/, 'and in its click: Today’s own trip, back to this screen');
  assert.match(js, /const thenHere = \(\) => encodeURIComponent\(location\.pathname \+ location\.hash\)/, 'its path and hash, never its query');
  assert.ok(!/replaceState\(\s*null/.test(js), 'history.state kept (the frame’s), never wiped by Today’s own code (RI1)');
  assert.ok((js.match(/F\?\.restamp\(\)/g) || []).length >= 2, 'and the frame asked to stamp its entry again after');
  // (stage 1 named /weather/ itself; stages 2–4 each module's own path from REGISTRY, s24-contracts §10)
  assert.ok(/new URL\(r\.scope\)\.pathname === "\/weather\/"/.test(js) || /const p = new URL\(r\.scope\)\.pathname; if \(go\.some\(\(a\) => p === REGISTRY\[a\]\.path\)\)/.test(js), 'Weather’s old worker at /weather/ unregistered (D10)');
  assert.match(js, /createFrame\(/); assert.match(js, /F\.screen\(/);
  for (const k of ['session:', 'lost:', 'checkSession', 'hubAgain:', 'save', 'onMe:', 'me:']) assert.ok(js.includes(k), `createFrame's opts: ${k}`);
  // (sessionStorage written only under the framework's and the hub's own keys, never with words of anyone's)
  for (const [, k] of js.matchAll(/sessionStorage\.setItem\(\s*([^,]+),/g)) assert.match(k.trim(), /^(VERIFIER_KEY|THEN_KEY|CHAT_TRIP|k)$/, `sessionStorage.setItem(${k})`);
});

// ---- stages 2–4 (s24-contracts §2, §10): the switches per module, and sign-out (C10) ----
const s24 = roofOnly || (!/"ifl-roof-apps"/.test(own()) && 'the inflite repo beside is from before stages 2–4 (no ifl-roof-apps)');
test('stages 2–4, app.js: /api/hub’s apps kept as ifl-roof-apps (booleans only), passed to the frame as session().apps and to parse as a map; F.setRoof(roof, apps)', { skip: s24 }, () => {
  const js = own();
  assert.match(js, /APPS_KEY = "ifl-roof-apps"/);
  assert.match(js, /ss\.set\(APPS_KEY, JSON\.stringify\(apps\)\)/, 'kept as JSON');
  assert.match(js, /const appsFrom = \(a, roof\) => \{ const o = \{\}; for \(const k of Object\.keys\(REGISTRY\)\) o\[k\] = a && typeof a === "object" \? a\[k\] === true : k === "weather" && !!roof; return o; \};/, 'names from REGISTRY, each only ever === true; none said: Weather’s roof alone');
  assert.match(js, /session: \(\) => \(\{ view: S\.view, hub: S\.hub, roof: S\.roof, apps: S\.apps, links:/);
  assert.match(js, /parse\(path, \{ roof: S\.hub \? S\.apps : false \}\)/, 'the host’s own parse: the map');
  assert.match(js, /F\?\.setRoof\(on, apps\)/);
  assert.doesNotMatch(js, /roof: S\.hub && S\.roof/, 'never one flag for every app');
});

test('stages 2–4, app.js: a module’s boot trusts a kept answer only with hub yes and that module on; the bounce marker kept for an off module’s path (RI4); its own address by REGISTRY’s link', { skip: s24 }, () => {
  const js = own();
  assert.match(js, /const trusted = BOOT_APP \? v === "1" && a\[BOOT_APP\.app\] === true :/);
  assert.match(js, /if \(state === "yes"\) \{ retireOld\(\); if \(!BOOT_APP \|\| apps\[BOOT_APP\.app\]\) ss\.del\(BOUNCE_KEY\); \}/, 'the marker goes only where this document’s module is on');
  assert.match(js, /if \(state === "yes" && !appsSaid\[BOOT_APP\.app\]\) \{\n    const ln = BOOT_APP\.link \|\| BOOT_APP\.app;/);
  assert.match(js, /DEFAULT_LINKS\[ln\]\) \+ rest\.slice\(BOOT_APP\.path\.length - 1\)/);
});

test('stages 2–4, app.js sign-out (C10): await module flush and warn about work that sign-out would remove; signed out elsewhere: the apps’ copies and the tab’s Mail keys go', { skip: s24 }, () => {
  const js = own();
  const so = js.slice(js.indexOf('async function signOut()'), js.indexOf('// ---------------------------------------------------------------- the two states'));
  const flush = so.indexOf('F?.flush?.()'), logout = so.indexOf('/api/logout'), dev = so.indexOf('currentSub()');
  assert.ok(flush > 0 && flush < dev && flush < logout, 'flushed before the device is let go of and before /api/logout');
  // (the device let go of by the logout itself, its subscription kept: signed in again, it has them again, syncPush)
  assert.match(so, /call\("\/api\/logout",\s*\{\s*method:\s*"POST",\s*body:\s*endpoint \? \{\s*owner,\s*endpoint\s*\} : \{owner\}\s*\}\)/);
  assert.doesNotMatch(so, /unsubscribe\(/);
  if (so.includes('signOutAccount(')) {
    const confirmation = so.indexOf('if (!confirmed) {');
    assert.ok(confirmation > logout && confirmation < so.indexOf('forgetKept()'), 'the shell confirms logout before forgetting account data');
    assert.match(so, /checkSession\(true\) === false/, 'an unconfirmed logout checks the authoritative session');
  }
  if (js.includes('async function hasPurgeableWork(')) {
    const journal = so.indexOf('await hasPurgeableWork(owner)'), warning = so.indexOf('await anyway()');
    assert.ok(flush < journal && journal < warning && warning < dev && warning < logout, 'after flushing, check device-only work and warn before sign-out');
    assert.match(so, /if \(!sameAccount\(\) \|\| \(\(fl\?\.lost > 0 \|\| kept\) && !\(await anyway\(\)\)\)\) return;/, 'either unsaved or retained local work requires confirmation');
    assert.match(so, /Signing out removes drafts, uploads and changes that are only on this device\./);
    assert.ok(so.indexOf('unframe();') > logout && so.indexOf('unframe();') < so.indexOf('forgetKept()'), 'close editors before purging their journal');
  } else {
    assert.match(so, /fl\?\.lost > 0 && !\(await anyway\(\)\)\)+ return;/, 'lost > 0: asked; Cancel signs nobody out');
    assert.match(so, /Something you wrote couldn’t be saved to its app\. Sign Out Anyway\?/);
  }
  assert.match(so, /title: "Sign Out Anyway\?"/);
  assert.match(so, /label: "Cancel"/); assert.match(so, /label: "Sign Out"/);
  const out = js.slice(js.indexOf('function signedOutNow('), js.indexOf('function signedIn('));
  assert.ok(out.length > 0, 'signedOutNow');
  if (out.includes('if (sure !== true)')) {
    assert.match(out, /return checkSession\(true\)/, 'a secondary failure revalidates the authoritative session');
    assert.match(out, /inn === false && scope === requests\.generation\) signedOutNow\(true\)/, 'only a confirmed answer for the same account can sign out');
    assert.ok(out.indexOf('forgetApps({ chat: false })') > out.indexOf('resetRequests();'), 'app data is cleared only after the confirmation guard returns');
  } else {
    assert.match(out, /if \(sure === true\) forgetApps\(\{ chat: false \}\)/);
    assert.match(out, /sessionCheck = null; checkSession\(\)\.then\(\(inn\) => inn === false && forgetApps\(\{ chat: false \}\)\)/);
  }
  // (sure only from the account's own answer, or the frame's lost(), which asks it first)
  assert.match(js, /lost: \(\) => signedOutNow\(true\)/);
  assert.match(js, /if \(e\.status === 401\) return signedOutNow\(true\);/); assert.match(js, /if \((?:!view\?\.signedIn|view\?\.signedIn === false)\) return signedOutNow\(true\);/);
  assert.match(js, /if \(r\.status === 401 && S\.view(?: && path !== "\/api\/logout")?\) signedOutNow\((?:path === "\/api\/session")?\);/, 'only the authoritative session endpoint may confirm a request’s 401');
  assert.match(js, /const APP_SESSION_KEPT = \["mail:signin-verifier"\];/);
  assert.match(js, /for \(const k of APP_SESSION_KEPT\) sessionStorage\.removeItem\(k\)/);
  for (const k of ['mail:replies', 'mail:unsent', 'mail:outbox', 'mail:remote-images', 'mail:lens', 'mail:place']) assert.ok(js.includes(`"${k}"`), `APP_KEPT: ${k}`);
});

test('stages 2–4, app.js: fw.changed() marks Today’s cards, which are asked again as Today is next shown; preload per module where used here', { skip: s24 }, () => {
  const js = own();
  assert.match(js, hasDayInsights
    ? /changed: \(\) => \{ cardsStale = true; dayStore\?\.clear\(\); \}/
    : /changed: \(\) => \{ cardsStale = true; \}/);
  assert.match(js, /onShow\(\) \{ drawLine\(true\); if \(cardsStale\) \{ cardsStale = false; refresh\(\); \} \}/);
  assert.match(js, /const USED = \{ weather: "wx:places", markets: "markets:last", fitness: "fitness:meAt"(?:, chats: "ifl-build:chat")? \};/, "(stage 3 adds Chats, used here once Chat said its build here)");
  assert.doesNotMatch(js, /preloadWeather/);
});

// ---- stage 2 FW (s2 §9.1 roofpage): sign-out elsewhere clears every app's copy, never offline; old workers per module;
// each module's own address by its link (Markets: links.finance) ----
test('stage 2, app.js: a confirmed sign-out found out about (401, the account’s word, the worker’s) clears every APP_KEPT key and the fitness store; no answer at all (offline) clears nothing', { skip: s24 }, () => {
  const js = own();
  const fa = js.slice(js.indexOf('async function forgetApps('), js.indexOf('function keptFor('));
  assert.match(fa, /for \(const k of APP_KEPT\) localStorage\.removeItem\(k\)/, 'every APP_KEPT key');
  assert.match(fa, /inStore\("fitness", "files", \(s\) => s\.clear\(\)\)/, 'the fitness store emptied');
  // (the callers of signedOutNow: a 401, the account saying signed out, the worker's word, the frame's confirmed lost())
  const calls = [...js.matchAll(/^.*signedOutNow\(\).*$/gm)].map((m) => m[0].trim()).filter((l) => !/^\/\/|^function signedOutNow/.test(l));
  for (const l of calls) assert.match(l, /status === 401|!view\?\.signedIn|!view\?\.user\?\.id|d\.ifl === "signedout"/, `signedOutNow callers request authoritative verification: ${l}`);
  assert.match(js, /lost: (?:signedOutNow|\(\) => signedOutNow\(true\)),/, 'and the frame’s lost(), which calls it only on a confirmed “signed out” (D3)');
  // (offline: the load's catch keeps the copy or shows the way in with the message, never signedOutNow)
  const loadAt = js.indexOf('\nasync function load(');
  const ld = js.slice(loadAt, js.indexOf('const save = ', loadAt));
  const offline = ld.slice(ld.indexOf('const ks = e.status === 0'), ld.indexOf('if (view?.links)'));
  assert.ok(offline.length > 0 && !/signedOutNow/.test(offline), 'no answer at all: nothing signed out, nothing cleared');
});

test('stage 2, app.js: each module’s old worker at its own path let go of once its switch is known on (S2-D14); REGISTRY’s link names Markets’ own address (links.finance)', { skip: s24 }, async () => {
  const js = own();
  const ro = js.slice(js.indexOf('function retireOld()'), js.indexOf('const ownLinks'));
  assert.match(ro, /Object\.keys\(appsSaid\)\.filter\(\(a\) => appsSaid\[a\] && !retired\.has\(a\)\)/, 'only modules known on, each once');
  assert.match(ro, /r\.unregister\(\)/);
  const { REGISTRY } = await import(new URL('today/public/roof/router.js', IFL));
  assert.equal(REGISTRY.markets?.link, 'finance', 'Markets on its own: links.finance');
  assert.equal(REGISTRY.fitness?.link, undefined, 'Fitness on its own: links.fitness (its name)');
  assert.match(js, /finance: "markets"/, 'DEFAULT_LINKS has finance');
});

// ---- stage 3 HOST (roof/s3/spec.md §4.2, S3-D6, S3-D8, S3-D12, S3-D14; risk I3, I4, I11; build I5): Today with Chats in
// the page, where the inflite repo beside has Chats in its REGISTRY ----
const s3 = s24 || (!/\bchats: fz\(\{/.test(String(pub('roof/router.js'))) && 'the inflite repo beside has no Chats in REGISTRY (before stage 3’s B0)');
test('stage 3, app.js: the sign-in hop to /chats/in/ is start()’s first line, only at /chats/ and only for the trip’s keys; Sign In’s hrefs unchanged', { skip: s3 }, () => {
  const js = own();
  const st = js.slice(js.indexOf('\nfunction start() {'));
  const first = st.split('\n').slice(2).find((l) => !/^\s*\/\//.test(l) && l.trim() !== 'ensureSessionUI();');
  assert.equal(first.trim(), 'if (/^\\/chats\\/(index\\.html)?$/.test(location.pathname) && /^#(signin|verify=|invite=|reset=)/.test(location.hash)) return location.replace("/chats/in/" + location.hash);');
  const hop = new Function('location', `${first.trim()} return null;`);
  const at = (p, h) => { let to = null; hop({ pathname: p, hash: h, replace: (u) => (to = u) }); return to; };
  assert.equal(at('/chats/', '#signin-start&then=%2F'), '/chats/in/#signin-start&then=%2F');
  assert.equal(at('/chats/index.html', '#signin=abc'), '/chats/in/#signin=abc');
  for (const h of ['#verify=x', '#invite=y', '#reset=z']) assert.equal(at('/chats/', h), '/chats/in/' + h);
  for (const [p, h] of [['/chats/', '#open=pat_1'], ['/chats/', '#share=x'], ['/', '#signin=abc'], ['/weather/', '#signin=1'], ['/chats/', '#verifyx']]) assert.equal(at(p, h), null, `${p}${h} stays`);
  assert.ok(!/#signin-start&then=\$\{thenHere/.test(js), 'Sign In never goes through Chats: Today’s own trip (Chats unlocks itself when opened)');
  assert.ok(!/\/chats\/in\/#signin/.test(js), 'no link of Today’s goes to /chats/in/ itself');
});

test('stage 3, app.js: Chats decided once as the page boots: IFL.hub.chat the frame’s facade before the first render, the engine back if switched off, never on mid-session; a bare ifl-roof asked again', { skip: s3 }, () => {
  const js = own();
  assert.match(js, /const engineChat = IFL\.hub\.chat;/);
  const src = js.slice(js.indexOf('const engineChat = IFL.hub.chat;'), js.indexOf('\n}\n', js.indexOf('function chatsSay(')) + 3);
  const run = new Function('IFL', 'getF', src.replace(/\bF\b/g, 'getF()') + '; return chatsSay;');
  const svc = [], IFL = { hub: { chat: () => 'engine' } }, engine = IFL.hub.chat;
  let F = null;
  const say = run(IFL, () => F);
  const apps = { weather: true, chats: true };
  say(apps);
  assert.notEqual(IFL.hub.chat, engine, 'on: the facade’s way'); assert.equal(apps.chats, true);
  F = { service: (a) => { svc.push(a); return Promise.resolve({ facade: 1 }); } };
  IFL.hub.chat(); assert.deepEqual(svc, ['chats'], 'F.service("chats")');
  F = null; assert.ok(IFL.hub.chat() instanceof Promise, 'no frame (signed out): null, no engine');
  const off = { chats: false }; say(off);
  assert.equal(IFL.hub.chat, engine, 'off later: the engine’s way back'); assert.equal(off.chats, false);
  const again = { chats: true }; say(again);
  assert.equal(IFL.hub.chat, engine, 'never on mid-session'); assert.equal(again.chats, false, 'the frame told it’s off till the next load');
  const run2 = run({ hub: { chat: engine } }, () => null), none = {};
  run2(none); assert.equal(none.chats, false, 'the hub unknown at boot: off for this page');
  // (called where the hub's said, before the frame's made: hubSays, and applyHub before setRoof)
  const hs = js.slice(js.indexOf('function hubSays('), js.indexOf('function signinHref('));
  assert.ok(hs.indexOf('chatsSay(S.apps)') > hs.indexOf('S.apps = '), 'hubSays: on S.apps once it’s set');
  const ah = js.slice(js.indexOf('function applyHub('), js.indexOf('function retireOld('));
  assert.ok(ah.indexOf('chatsSay(apps)') > 0 && ah.indexOf('chatsSay(apps)') < ah.indexOf('F?.setRoof(on, apps)'), 'applyHub: before setRoof');
  assert.match(js, /\(v === "1" \|\| v === "0"\) && \(r === "1" \|\| r === "0"\) && ss\.get\(APPS_KEY\) != null;/, 'a bare ifl-roof (no ifl-roof-apps): asked again');
});

test('stage 3, app.js: the core let go of on every way out (sign-out ends it before Chat’s store is cleared, another account, the frame’s destroy); retireOld’s promise is opts.retired; locked clears Chat’s words from Today; Chat Settings in-page', { skip: s3 }, () => {
  const js = own();
  const so = js.slice(js.indexOf('async function signOut('), js.indexOf('function anyway('));
  const rel = so.indexOf('F?.releaseService("chats", { terminate: true })'), fa = so.indexOf('await forgetApps(');
  assert.ok(so.indexOf('c.signOut()') > 0 && so.indexOf('c.signOut()') < rel && rel < fa, 'the core’s signOut, then ended, then the store cleared');
  if (js.includes('async function forgetNotifications(')) {
    assert.match(so, /const notesCleared = forgetNotifications\(owner, notificationEpoch\)/, 'notification cleanup has a separate lifetime');
    assert.match(so, /await forgetApps\(\{ chat: chatsHere \|\| !chatOut, notesCleared \}\);/, 'notification cleanup leaves the Chat store decision intact');
  } else assert.match(so, /await forgetApps\(\{ chat: chatsHere \|\| !chatOut \}\);/, 'Chat’s store cleared here too with Chats in the page');
  if (existsSync(new URL('roof/tasks.js', PUB))) {
    const adopt = js.slice(js.indexOf('function signedIn('), js.indexOf('const idle ='));
    assert.match(adopt, /if \(was\) \{\s*unframe\(\);\s*letDayGo\(\);\s*you\?\.forgetYou\?\.\(\);/, 'another account disposes every module and the old day');
    assert.ok(adopt.indexOf('unframe();') < adopt.indexOf('S.view = view;'), 'old frame ends before the new account is adopted');
  } else assert.match(js, /if \(was\) \{ you\?\.forgetYou\?\.\(\); F\?\.releaseService\("chats", \{ terminate: true \}\); \}/, 'previous production host releases Chats on account replacement');
  assert.match(js.slice(js.indexOf('function signedOutNow('), js.indexOf('function signedIn(')), /unframe\(\);/, 'signed out: the frame destroyed (which ends its services)');
  assert.match(js, /retired: (retiredSoon\(\)|\{ then: \(ok, no\) => retiredSoon\(\)\.then\(ok, no\) \}), serviceState,/, "opts.retired: retireOld’s promise, read when the frame first asks (a thenable)");
  assert.match(js, /retiring = Promise\.all\(\[retiring, gone\]\);/);
  assert.match(js, /return r\.unregister\(\)\.catch\(\(\) => \{\}\);/);
  const ss = js.slice(js.indexOf('function serviceState('), js.indexOf('function frame('));
  assert.match(ss, /if \(app !== "chats" \|\| state !== "locked"\) return;/);
  assert.match(ss, /#today \.dw-words, #today \.dw-chips, #today \.dt-said/); assert.match(ss, /day\?\.forgetHeard\?\.\(\);/);
  assert.match(String(pub('day.js')), /export function forgetHeard\(\) \{ heard\.clear\(\); wroteHeard\.clear\(\); \}/);
  if (js.includes('function editAppSettings(')) assert.match(js, /if \(!task\.active\(\) \|\| editing\) return;/, 'app settings are scoped to the active visit');
  else if (existsSync(new URL('roof/screens.js', PUB))) assert.match(js, /chatSettings: \(\) => task\.active\(\) && \(chatsHere \? task\.frame\.nav\.go\("\/chats\/#settings"\)/);
  else assert.match(js, /chatSettings: \(\) => \(chatsHere && F \? F\.nav\.go\("\/chats\/#settings"\)/);
  assert.match(js, /if \(S\.hub && !chatsHere\) IFL\.hub\.chat\(\)\.then\(\(c\) => c\?\.refresh\?\.\(\)\)/, 'the push’s sync: the frame relays it with Chats here');
});
