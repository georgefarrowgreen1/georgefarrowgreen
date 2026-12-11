// Publish saved browser fits to a paired Windows app through the private Fit Studio API.
// A new one-use key encrypts each fit before the browser uploads it.
'use strict';

(() => {
  const status = $('#fit-windows-sync-status');
  const base = 'api/windows-sync/';
  const ledgerKey = 'pr-fitting-windows-sent';
  const chunkSize = 4 * 1024 * 1024;
  const encode = new TextEncoder();
  const inspected = new Map();
  let clock;
  let running = false;
  let again = false;
  let pendingPair;

  function say(words) {
    if (status.textContent !== words) status.textContent = words;
    status.hidden = !words;
  }

  function sentFits() {
    try { return new Map(JSON.parse(lsGet(ledgerKey) || '[]')); }
    catch (_) { return new Map(); }
  }

  function fromBase64(text) {
    return Uint8Array.from(atob(text.replace(/-/g,'+').replace(/_/g,'/')), char => char.charCodeAt(0));
  }

  function toBase64(bytes) {
    return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  }

  async function request(path, options) {
    const response = await fetch(base + path, {
      credentials:'same-origin',
      cache:'no-store',
      signal:AbortSignal.timeout?.(60000),
      ...options
    });
    if (!response.ok) throw new Error('Fit Studio could not connect to Windows.');
    return response;
  }

  async function sendFit(device, fit) {
    const snapshot = new Blob([JSON.stringify(fit)]);
    const count = Math.ceil(snapshot.size / chunkSize);
    if (count > 256) throw new Error('The fit is too large to sync.');
    const transferId = crypto.randomUUID().replace(/-/g,'');
    const route = `transfer/${device.id}/${fit.id}/${fit.updated}/${transferId}/`;
    const publicKey = await crypto.subtle.importKey('spki', fromBase64(device.publicKey),
      {name:'RSA-OAEP', hash:'SHA-256'}, false, ['wrapKey']);
    const key = await crypto.subtle.generateKey({name:'AES-GCM',length:256}, true, ['encrypt']);
    const wrappedKey = toBase64(await crypto.subtle.wrapKey('raw', key, publicKey, {name:'RSA-OAEP'}));
    for (let part = 0; part < count; part++) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const additionalData = encode.encode(`${fit.id}/${fit.updated}/${transferId}/${part}`);
      const content = await snapshot.slice(part * chunkSize, (part + 1) * chunkSize).arrayBuffer();
      const encrypted = new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM', iv, additionalData}, key, content));
      const body = new Uint8Array(iv.length + encrypted.length);
      body.set(iv);
      body.set(encrypted,iv.length);
      await request(route + part, {
        method:'PUT',
        headers:{'Content-Type':'application/octet-stream'},
        body
      });
    }
    await request(route + 'manifest', {
      method:'PUT',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({count, wrappedKey})
    });
  }

  async function sync() {
    if (running) { again = true; return; }
    running = true;
    try {
      const {devices} = await (await request('devices')).json();
      if (!devices.length) { say(''); return; }
      const ids = await tx('readonly', store => store.getAllKeys());
      const indexed = await index();
      const active = new Set(devices.map(device => device.id));
      const sent = new Map([...sentFits()].filter(([key]) => active.has(key.split('/')[0])));
      let failed = false;
      for (const id of ids) {
        if (id === 'sample') continue;
        const summary = indexed.get(id), recent = inspected.get(id);
        const current = summary && `${summary.updated}:${summary.photoCopies}`;
        const recipients = devices.map(device => ({device, slot:`${device.id}/${id}`}));
        if (recent && current === recent.current && recipients.every(({slot}) => sent.get(slot) === recent.stamp)) continue;
        const fit = await dbGet(id);
        if (!fit?.v || blankFit(fit)) continue;
        const revision = fit.updated || fit.created || 0;
        const stamp = `${revision}:${(fit.photos || []).filter(photo => photo.src).length}`;
        inspected.set(id, {current, stamp});
        for (const {device, slot} of recipients) {
          if (sent.get(slot) === stamp) continue;
          try {
            say('Sending fits to Windows…');
            await sendFit(device, {...portableFit(fit), updated:revision});
            sent.set(slot, stamp);
            lsSet(ledgerKey, JSON.stringify([...sent]));
          } catch (_) { failed = true; }
        }
      }
      say(failed ? 'Some fits are waiting to sync to Windows. Fit Studio will retry automatically.'
        : 'Automatic Windows sync is on.');
    } catch (_) {
      if (!status.hidden) say('Windows sync will resume when Fit Studio can connect.');
    } finally {
      running = false;
      if (again) { again = false; schedule(1000); }
    }
  }

  function schedule(delay = 0) {
    clearTimeout(clock);
    clock = setTimeout(sync, delay);
  }

  const dialog = $('#win-pair'), confirm = $('#win-pair-confirm'), notice = $('#win-pair-status');
  $('#win-pair-cancel').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { if (!dialog.open) pendingPair = null; });
  confirm.addEventListener('click', async () => {
    const pair = pendingPair;
    if (!pair) return;
    confirm.disabled = true;
    notice.hidden = false;
    notice.textContent = 'Connecting…';
    try {
      const [, id, publicKey] = pair;
      await request('devices', {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({id, publicKey})
      });
      schedule();
      if (pendingPair !== pair) return;
      notice.textContent = 'Connected. Your fits will sync automatically.';
      setTimeout(() => { if (pendingPair === pair) dialog.close(); }, 900);
    } catch (_) {
      if (pendingPair !== pair) return;
      notice.textContent = 'The Windows app could not connect. Check the connection and try again.';
      confirm.disabled = false;
    }
  });

  function pairing() {
    const pair = /^#connect-windows=([a-f0-9]{64})\.([A-Za-z0-9_-]{300,512})$/.exec(location.hash);
    if (!pair) return;
    history.replaceState(history.state, '', location.pathname + location.search);
    pendingPair = pair;
    $('#win-pair-code').textContent = pair[1].slice(0, 8).toUpperCase();
    confirm.disabled = false;
    notice.hidden = true;
    if (!dialog.open) dialog.showModal();
  }

  pairing();
  addEventListener('hashchange', pairing);
  document.addEventListener('fit-studio-saved', () => schedule(1200));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) schedule(); });
  addEventListener('online', () => schedule());
  setInterval(() => { if (!document.hidden) schedule(); }, 30000);
  schedule();
})();
