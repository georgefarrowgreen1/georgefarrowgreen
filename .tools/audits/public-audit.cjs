// Read-only public browser/WCAG audit. Install .tools/tests dependencies first.
// AUDIT_OUTPUT=/tmp/inflite-public.json node .tools/audits/public-audit.cjs
const { createRequire } = require('node:module');
const { resolve } = require('node:path');
const { readFileSync, writeFileSync } = require('node:fs');
const req = createRequire(resolve(__dirname, '../tests/package.json'));
const { chromium } = req('playwright');
const hosts = ['inflite.ai', 'auth.inflite.ai', 'account.inflite.ai', 'chat.inflite.ai', 'weather.inflite.ai', 'fitness.inflite.ai', 'finance.inflite.ai', 'email.inflite.ai', 'status.inflite.ai'];
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
    args: ['--no-sandbox'], proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined });
  const axe = readFileSync(req.resolve('axe-core/axe.min.js'), 'utf8'), results = [];
  try {
    for (const width of [320, 390, 768, 1440]) for (const host of hosts) {
      const mobile = width <= 390;
      const context = await browser.newContext({ viewport: { width, height: 900 }, isMobile: mobile, hasTouch: mobile,
        serviceWorkers: 'allow', userAgent: mobile ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' : undefined });
      const page = await context.newPage(), errors = [], failed = [], httpErrors = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('requestfailed', r => failed.push({ url: r.url(), error: r.failure()?.errorText }));
      page.on('response', r => { if (r.status() >= 400) httpErrors.push({ url: r.url(), status: r.status() }); });
      // A stalled worker or scanner must fail its own case and leave the other hosts auditable.
      const deadline = setTimeout(() => page.close().catch(() => {}), 60000);
      try {
        const response = await page.goto(`https://${host}/`, { waitUntil: 'networkidle', timeout: 30000 });
        // Freeze normal-page network evidence before injecting the scanner. Axe's
        // CSS parser can re-request relative @imports against the document URL.
        const pageNetwork = { errors: [...errors], failed: [...failed], httpErrors: [...httpErrors] };
        await page.evaluate(axe);
        const release = host === 'status.inflite.ai' ? null : await page.evaluate(async () => { try { const r = await fetch('/version', { cache: 'no-store', signal: AbortSignal.timeout(12000) }); const data = await r.json(); return r.ok && typeof data.build === 'string' ? data : { error: 'Invalid release response' }; } catch { return { error: 'Release endpoint did not return JSON' }; } });
        const data = await page.evaluate(async () => {
          const audit = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } });
          const nav = performance.getEntriesByType('navigation')[0];
          const viewport = document.querySelector('meta[name="viewport"]')?.content || '';
          const gestureCancellation = ['gesturestart', 'gesturechange', 'gestureend'].map(type => !document.dispatchEvent(new Event(type, { cancelable: true, bubbles: true })));
          const pinch = new Event('touchmove', { cancelable: true, bubbles: true });
          Object.defineProperty(pinch, 'touches', { value: [{}, {}] });
          const pinchCancelled = !document.dispatchEvent(pinch);
          const touch = getComputedStyle(document.documentElement).touchAction;
          const zoomBlocked = /maximum-scale\s*=|user-scalable\s*=\s*(no|0)/i.test(viewport)
            || gestureCancellation.some(Boolean) || pinchCancelled || !/auto|manipulation|pinch-zoom/.test(touch);
          return { title: document.title, overflow: document.documentElement.scrollWidth > innerWidth + 1,
            ttfbMs: Math.round(nav.responseStart), domMs: Math.round(nav.domContentLoadedEventEnd),
            bytes: performance.getEntriesByType('resource').reduce((n, r) => n + r.transferSize, nav.transferSize),

            violations: audit.violations.map(v => ({ id: v.id, impact: v.impact, targets: v.nodes.map(n => n.target) })),
            viewport, gestureCancellation, pinchCancelled, zoomBlocked };
        });
        results.push({ host, width, status: response.status(), finalURL: page.url(), ...pageNetwork, scannerHttpErrors: httpErrors.slice(pageNetwork.httpErrors.length), release, ...data });
      } catch (error) { results.push({ host, width, error: error.message, errors, failed, httpErrors }); }
      clearTimeout(deadline);
      await context.close();
      console.log(JSON.stringify(results.at(-1)));
    }
  } finally { await browser.close(); }
  writeFileSync(process.env.AUDIT_OUTPUT || '/tmp/inflite-public.json', JSON.stringify({ at: new Date().toISOString(), results }, null, 2));
  if (results.some(r => r.error || r.release?.error || r.status !== 200 || r.errors.length || r.failed.length || r.httpErrors.length || r.overflow || r.violations.length || r.zoomBlocked)) process.exitCode = 1;
})().catch(error => { console.error(error); process.exitCode = 1; });
