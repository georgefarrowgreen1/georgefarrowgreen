// Screenshots of every app inside InFlite's framework, over InFlite's orbs, for a design review of the one Liquid Glass
// (Fitness's glass, every app's since Today 8.1): Weather, Markets, Fitness, Chats and Mail on the kit page, phone and
// desktop, dark and light, and each section of each.
//   SHOTS=dir node .tools/tests/glass-review-shots.mjs     (APPS=weather,markets to choose; THEMES=dark; SIZES=phone)
import { chromium } from 'playwright';
import { existsSync, mkdirSync } from 'node:fs';
import { serveKit, KIT } from './roofkit/serve.mjs';
import { routeMarkets } from './mocks/mkroof.mjs';
import { routeFitness, meAnswer } from './mocks/fitnessmock.mjs';
import { routeMail } from './mocks/mailmock.mjs';
import * as WXF from './mocks/wxappdata.mjs';

const out = process.env.SHOTS || '/tmp/glass-shots'; mkdirSync(out, { recursive: true });
const MAIN = new URL('../../', import.meta.url).pathname, IFL = new URL('../../../inflite/', import.meta.url).pathname;
const apps = (process.env.APPS || 'weather,markets,fitness,chats,mail').split(',');
const themes = (process.env.THEMES || 'dark,light').split(',');
const sizes = [['phone', 390, 844], ['desktop', 1360, 900]].filter(([l]) => !process.env.SIZES || process.env.SIZES.split(',').includes(l));
const now = Date.now();
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', `--unsafely-treat-insecure-origin-as-secure=${KIT}`] });
const j = (r, o, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(o), headers: { 'Access-Control-Allow-Origin': '*' } });

async function weather(ctx) {
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('wx:places', JSON.stringify([{ name: 'London', region: 'England, United Kingdom', lat: 51.5072, lon: -0.1276 }])); localStorage.setItem('wx:cur', '0');
      localStorage.setItem('wx:settings', JSON.stringify({ glass: 'clear', temp: 'c' }));
    } catch (_) {}
  });
  await ctx.route(/open-meteo\.com|bigdatacloud|nominatim/, (r) => {
    const u = r.request().url();
    if (u.includes('ensemble-api')) return j(r, WXF.ensemble(now, { rainIn: 90 }));
    if (u.includes('air-quality')) return j(r, WXF.air(now));
    if (u.includes('marine-api')) return j(r, WXF.marine(now, u));
    if (u.includes('archive-api')) return j(r, WXF.archive(now));
    if (u.includes('models=')) return j(r, WXF.models(now, { rainIn: 90 }));
    if (u.includes('previous-runs-api') || u.includes('past_hours') || u.includes('forecast_minutely_15=9') || u.includes('hourly=precipitation%2Csnowfall') || u.includes('hourly=temperature_2m%2Cwind')) return r.fulfill({ status: 503, body: '' });
    return j(r, WXF.forecast(now, { rainIn: 90 }));
  });
  await ctx.route(/api\.rainviewer\.com/, (r) => j(r, { host: 'https://tilecache.rainviewer.com', radar: { past: [], nowcast: [] } }));
  await ctx.route(/tilecache\.rainviewer\.com|tile\.openstreetmap\.org|tiles\.openfreemap\.org/, (r) => r.fulfill({ status: 200, contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' }, body: PNG }));
  await ctx.route(`${KIT}/api/**`, (r) => {
    const p = new URL(r.request().url()).pathname;
    if (p === '/api/session') return j(r, { signedIn: true, user: { id: 'u-kit-0001', name: 'Sam Taylor' } });
    if (p === '/api/weather/warnings') return j(r, { warnings: [] });
    return j(r, {}, 404);
  });
}

const SETUP = {
  weather: { module: '/weather/roof/weather.js', apps: 'weather', path: '/weather/', route: weather },
  markets: { module: '/markets/roof/markets.js', apps: 'weather,markets', path: '/markets/', route: (ctx) => routeMarkets(ctx, KIT, { now }) },
  fitness: { module: '/fitness/roof/fitness.js', apps: 'weather,fitness', path: '/fitness/', route: async (ctx) => {
    await ctx.addInitScript(() => { localStorage.setItem('fitness:welcomed', 'true'); localStorage.setItem('fitness:asked', String(new Date().setHours(0, 0, 0, 0))); });
    await routeFitness(ctx, KIT, { me: { ...meAnswer(), name: 'Sam Taylor' } });
  } },
  chats: { module: '/chats/roof/chats.js', apps: 'weather,chats', path: '/chats/', extra: '&service=stub&state=ready', route: async () => {} },
  mail: { module: '/mail/roof/mail.js', apps: 'weather,mail', path: '/mail/', route: (ctx) => routeMail(ctx, { origin: KIT }) },
};

for (const app of apps) for (const [label, width, height] of sizes) for (const theme of themes) {
  const s = SETUP[app];
  const ctx = await b.newContext({ viewport: { width, height }, colorScheme: theme, locale: 'en-GB', timezoneId: 'Europe/London', isMobile: width < 700, hasTouch: width < 700, deviceScaleFactor: 1 });
  await serveKit(ctx, { main: MAIN, ifl: IFL });
  await s.route(ctx);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log(app, 'pageerror', e.message));
  await p.goto(`${KIT}/?module=${encodeURIComponent(s.module)}&apps=${s.apps}${s.extra || ''}`);
  await p.waitForFunction(() => !!window.kit?.ready, null, { timeout: 15000 }).catch(() => console.log(app, 'kit not ready'));
  // (InFlite's orbs behind it, as on the real page: the kit page has none of its own)
  await p.evaluate(() => { const sky = document.querySelector('.sky'); sky.replaceChildren(document.createElement('canvas')); const sc = document.createElement('script'); sc.type = 'module'; sc.src = '/roof/wallpaper.js'; document.head.append(sc); });
  await p.evaluate((path) => window.kit.F.nav.go(path), s.path);
  await p.waitForTimeout(3000);
  const tag = `${app}-${label}-${theme}`;
  await p.screenshot({ path: `${out}/${tag}-0.png` });
  const secs = await p.locator('.ifl-segs [role=tab]').evaluateAll((ts) => ts.map((t) => t.dataset.sec)).catch(() => []);
  let i = 1;
  for (const sec of secs.slice(1)) {
    await p.locator(`#ifl-sec-${sec}`).click().catch(() => {});
    await p.waitForTimeout(1600);
    await p.screenshot({ path: `${out}/${tag}-${i++}-${sec}.png` });
  }
  if (process.env.FULL) await p.screenshot({ path: `${out}/${tag}-full.png`, fullPage: true });
  await ctx.close();
}
await b.close();
console.log('shots in', out);
