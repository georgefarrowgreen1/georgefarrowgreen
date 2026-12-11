'use strict';

(() => {
  const workspace = window.fitStudioWorkspace;
  const settings = document.querySelector('#fit-device-settings');
  if (!window.fitStudioDesktop?.studioInfo || !workspace || !settings) return;

  const group = document.createElement('section');
  group.className = 'windows-settings-group studio-sync';
  group.id = 'studio-sync-settings';
  group.setAttribute('aria-labelledby', 'studio-sync-title');
  group.innerHTML = `
    <h3 id="studio-sync-title">Studio sync</h3>
    <p id="studio-sync-loading">Checking studio sync…</p>
    <div id="studio-sync-home" hidden>
      <div id="studio-sync-setup" hidden>
        <p>Set up a central PC, then use its recovery key to join another PC. Local Windows fits on a joining PC are added to the shared library.</p>
        <p>Central PC setup enables Fit Studio to run in the background after Windows sign-in.</p>
        <div class="windows-settings-actions">
          <button class="btn sm dark" type="button" data-studio-action="create">Set up central PC</button>
          <button class="btn sm" type="button" data-studio-action="join">Join studio</button>
          <button class="btn sm ghost" type="button" data-studio-action="recover">Restore as central PC</button>
        </div>
      </div>
      <form id="studio-sync-key-form" hidden>
        <div class="fld">
          <label class="lab" for="studio-sync-key">Studio recovery key</label>
          <input id="studio-sync-key" name="recovery-key" type="password" autocomplete="off" autocapitalize="none" spellcheck="false" required>
        </div>
        <div class="windows-settings-actions">
          <button class="btn sm dark" type="submit" id="studio-sync-key-submit" data-studio-busy>Join studio</button>
          <button class="btn sm ghost" type="button" data-studio-action="cancel-key">Cancel</button>
        </div>
      </form>
      <div id="studio-sync-configured" hidden>
        <p id="studio-sync-role" class="studio-sync-role"></p>
        <dl class="studio-sync-status" aria-live="polite" aria-atomic="true">
          <div><dt>Saved on this PC</dt><dd>Available offline</dd></div>
          <div><dt>Last synced to studio</dt><dd id="studio-sync-synced">Waiting for first sync</dd></div>
          <div><dt>Backed up</dt><dd id="studio-sync-backed-up">Waiting for first backup</dd></div>
        </dl>
        <p id="studio-sync-phase" role="status" hidden></p>
        <div class="windows-settings-actions">
          <button class="btn sm dark" type="button" data-studio-action="sync">Sync now</button>
          <button class="btn sm" type="button" data-studio-action="review">Review studio fits</button>
        </div>
        <div class="studio-sync-recovery" id="studio-sync-recovery" hidden>
          <h4>Recovery key</h4>
          <p>Use this key to join another PC or restore the central PC. Keep a secure copy away from this PC.</p>
          <div class="windows-settings-actions">
            <button class="btn sm" type="button" data-studio-action="copy-key">Copy recovery key</button>
            <button class="btn sm" type="button" data-studio-action="save-key">Save recovery key…</button>
          </div>
        </div>
        <div class="studio-sync-disconnect">
          <button class="btn sm ghost" type="button" data-studio-action="disconnect" aria-controls="studio-sync-confirm-disconnect" aria-expanded="false">Disconnect from studio</button>
          <div class="studio-sync-confirm" id="studio-sync-confirm-disconnect" hidden>
            <p>This PC will stop sharing fits with the studio. Fits already saved here will remain available.</p>
            <div class="windows-settings-actions">
              <button class="btn sm" type="button" data-studio-action="cancel-disconnect">Keep connected</button>
              <button class="btn sm ghost" type="button" data-studio-action="confirm-disconnect">Disconnect</button>
            </div>
          </div>
        </div>
      </div>
    </div>
    <p id="studio-sync-feedback" class="hint" role="status" aria-atomic="true" hidden></p>
    <div id="studio-sync-review" hidden>
      <div class="windows-settings-actions studio-sync-review-toolbar">
        <button class="btn sm ghost" type="button" data-studio-action="back">Back to studio sync</button>
        <button class="btn sm" type="button" data-studio-action="refresh">Refresh</button>
      </div>
      <h4 id="studio-sync-review-title" tabindex="-1">Review studio fits</h4>
      <div class="windows-settings-actions studio-sync-filters" role="group" aria-label="Filter studio fits">
        <button class="btn sm" type="button" data-studio-filter="fits" aria-pressed="true">Synced fits</button>
        <button class="btn sm" type="button" data-studio-filter="conflicts" aria-pressed="false">Conflicts</button>
        <button class="btn sm" type="button" data-studio-filter="deleted" aria-pressed="false">Deleted fits</button>
      </div>
      <p id="studio-sync-review-status" role="status" hidden></p>
      <ul id="studio-sync-records" class="studio-sync-records" aria-label="Studio fits"></ul>
      <section id="studio-sync-record" aria-labelledby="studio-sync-record-title" hidden>
        <h4 id="studio-sync-record-title" tabindex="-1"></h4>
        <div id="studio-sync-conflicts"></div>
        <h5>Saved versions</h5>
        <p id="studio-sync-history-status" role="status" hidden></p>
        <ul id="studio-sync-history" class="studio-sync-history" aria-label="Saved versions"></ul>
        <button class="btn sm" type="button" data-studio-action="earlier" hidden>Earlier versions</button>
      </section>
    </div>`;
  settings.querySelector('#drive-card').before(group);

  const find = selector => group.querySelector(selector);
  const action = name => find(`[data-studio-action="${name}"]`);
  const keyForm = find('#studio-sync-key-form');
  const keyInput = find('#studio-sync-key');
  const review = find('#studio-sync-review');
  const list = find('#studio-sync-records');
  const details = find('#studio-sync-record');
  const history = find('#studio-sync-history');
  const earlierVersions = action('earlier');
  const historyStatus = find('#studio-sync-history-status');
  const reviewStatus = find('#studio-sync-review-status');
  const fitHeading = find('#studio-sync-record-title');
  const conflicts = find('#studio-sync-conflicts');
  const confirmation = find('#studio-sync-confirm-disconnect');
  const absoluteDate = new Intl.DateTimeFormat('en-GB', {day:'numeric', month:'short', year:'numeric'});
  const absoluteTime = new Intl.DateTimeFormat('en-GB', {day:'numeric', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit'});

  let state;
  let statusVersion = 0;
  let drawerVersion = 0;
  let reviewVersion = 0;
  let historyVersion = 0;
  let busy = false;
  let keyRole = null;
  let filter = 'fits';
  let records = [];
  let selected = null;
  let historyEntries = [];
  let historyLoading = false;
  let restoreRevision;

  function showText(element, text) {
    if (element.textContent !== text) element.textContent = text;
    element.hidden = !text;
  }

  function feedback(message = '', error = false) {
    const line = find('#studio-sync-feedback');
    showText(line, message);
    line.className = error ? 'msg err' : 'hint';
  }

  function formatDate(value, format = absoluteDate) {
    if (!value) return '';
    const date = new Date(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00` : value);
    return Number.isFinite(date.getTime()) ? format.format(date) : '';
  }

  function setDisconnect(open) {
    confirmation.hidden = !open;
    action('disconnect').setAttribute('aria-expanded', String(open));
  }

  function renderHome() {
    const role = state?.role;
    const syncing = state?.phase === 'syncing';
    find('#studio-sync-loading').hidden = Boolean(state);
    find('#studio-sync-home').hidden = !state || !review.hidden;
    find('#studio-sync-configured').hidden = !role;
    find('#studio-sync-setup').hidden = Boolean(role || keyRole);
    keyForm.hidden = Boolean(role || !keyRole);
    find('#studio-sync-recovery').hidden = role !== 'central';
    if (role) {
      const {pending, incoming, lastSynced, lastBackup, phase, message} = state;
      showText(find('#studio-sync-role'), role === 'central' ? 'Central PC' : 'Joined to studio');
      const synced = formatDate(lastSynced, absoluteTime);
      showText(find('#studio-sync-synced'), synced || 'Waiting for first sync');
      showText(find('#studio-sync-backed-up'), formatDate(lastBackup, absoluteTime) ||
        (role === 'central' ? 'Waiting for first backup' : 'Managed by the central PC'));
      const phaseText = message || (syncing ? 'Syncing with the studio…'
        : phase === 'offline' ? 'Studio sync is offline.'
          : phase === 'error' ? 'Studio sync needs attention.' : '');
      const waiting = pending ? `${pending} ${pending === 1 ? 'fit' : 'fits'} waiting to sync.` : '';
      const inbound = incoming ? `${incoming} studio ${incoming === 1 ? 'update' : 'updates'} waiting to load.` : '';
      showText(find('#studio-sync-phase'), [phaseText, waiting, inbound].filter(Boolean).join(' '));
      action('sync').textContent = syncing ? 'Syncing…' : 'Sync now';
      action('review').textContent = state.conflicts
        ? `Review studio fits (${state.conflicts} ${state.conflicts === 1 ? 'conflict' : 'conflicts'})` : 'Review studio fits';
    }
    for (const button of group.querySelectorAll('[data-studio-action], [data-studio-busy]')) {
      button.setAttribute('aria-disabled', String((busy && button.dataset.studioAction !== 'back') ||
        (syncing && button.dataset.studioAction === 'sync') || (historyLoading && button === earlierVersions)));
    }
  }

  function applyState(next) {
    state = next || {role:null};
    if (state.role && keyRole) {
      keyRole = null;
      keyInput.value = '';
    }
    if (!state.role && !review.hidden) leaveReview(false);
    renderHome();
  }

  async function refreshState() {
    const version = statusVersion;
    const next = await workspace.state();
    if (version === statusVersion) applyState(next);
  }

  async function perform(task, success, failure) {
    if (busy || !settings.open) return;
    const version = drawerVersion;
    busy = true;
    feedback();
    renderHome();
    try {
      await task();
      if (success && version === drawerVersion && settings.open) await success();
    } catch (_) {
      if (version === drawerVersion && settings.open) feedback(failure, true);
    } finally {
      busy = false;
      renderHome();
    }
  }

  function setKeyRole(role, focus = true) {
    keyRole = role;
    keyInput.value = '';
    if (role) find('#studio-sync-key-submit').textContent = role === 'central' ? 'Restore as central PC' : 'Join studio';
    renderHome();
    if (role && focus) keyInput.focus();
  }

  function configure(role, key) {
    void perform(async () => {
      await workspace.configure(role, key);
      await refreshState();
    }, () => {
      feedback(role === 'central' ? 'Central PC connected. Keep a copy of your recovery key.' : 'This PC joined the studio.');
      action(role === 'central' ? 'copy-key' : 'sync').focus({preventScroll:true});
    }, key ? 'The studio could not be connected. Check the recovery key and try again.' : 'The central PC could not be set up. Try again.');
  }

  function writeRecoveryKey(copy) {
    if (state?.role !== 'central') return;
    const version = drawerVersion;
    void perform(async () => {
      const key = await workspace.recoveryKey();
      if (!settings.open || version !== drawerVersion || state?.role !== 'central') return;
      if (typeof key !== 'string' || !key) throw new Error('Recovery key unavailable.');
      if (copy) await navigator.clipboard.writeText(key);
      else downloadFile(new Blob([`${key}\n`], {type:'text/plain'}), 'Fit Studio recovery key.txt');
    }, () => feedback(copy ? 'Recovery key copied.' : 'Recovery key download prepared.'),
    copy ? 'The recovery key could not be copied. You can save it as a file.' : 'The recovery key could not be prepared. Try again.');
  }

  function node(tag, text, className) {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (className) element.className = className;
    return element;
  }

  function makeButton(text, click, className = 'btn sm') {
    const button = node('button', text, className);
    button.type = 'button';
    button.addEventListener('click', click);
    return button;
  }

  function openReview() {
    if (!state?.role) return;
    feedback();
    filter = state.conflicts ? 'conflicts' : 'fits';
    review.hidden = false;
    settings.classList.add('studio-sync-reviewing');
    renderHome();
    settings.scrollTop = 0;
    find('#studio-sync-review-title').focus({preventScroll:true});
    void refreshReview();
  }

  function leaveReview(focus = true) {
    reviewVersion++;
    historyVersion++;
    records = [];
    historyEntries = [];
    historyLoading = false;
    selected = null;
    restoreRevision = undefined;
    list.replaceChildren();
    conflicts.replaceChildren();
    history.replaceChildren();
    fitHeading.textContent = '';
    showText(reviewStatus, '');
    showText(historyStatus, '');
    details.hidden = true;
    review.hidden = true;
    settings.classList.remove('studio-sync-reviewing');
    renderHome();
    if (focus) action('review').focus();
  }

  async function refreshReview() {
    if (review.hidden || !settings.open) return;
    const version = ++reviewVersion;
    showText(reviewStatus, 'Loading studio fits…');
    try {
      const next = await workspace.review();
      if (version !== reviewVersion || review.hidden || !settings.open) return;
      records = Array.isArray(next) ? next : [];
      renderRecords();
    } catch (_) {
      if (version === reviewVersion && settings.open) showText(reviewStatus, 'Studio fits could not be loaded. Try refreshing.');
    }
  }

  function recordName(record) {
    return record.name || 'Unnamed fit';
  }

  function renderRecords() {
    const visible = records.filter(record => filter === 'conflicts' ? record.conflicts?.length
      : filter === 'deleted' ? record.deleted : !record.deleted);
    list.replaceChildren();
    for (const button of group.querySelectorAll('[data-studio-filter]')) {
      button.setAttribute('aria-pressed', String(button.dataset.studioFilter === filter));
    }
    for (const record of visible) {
      const row = node('li');
      const select = makeButton('', () => void selectRecord(record, true), 'studio-sync-fit');
      select.dataset.recordId = record.id;
      const count = record.conflicts?.length || 0;
      const meta = [formatDate(record.date), record.deleted ? 'Deleted' : '', count ? `${count} ${count === 1 ? 'conflict' : 'conflicts'}` : ''].filter(Boolean);
      select.append(node('strong', recordName(record)), node('span', meta.join(' · '), 'hint'));
      row.append(select);
      list.append(row);
    }
    showText(reviewStatus, visible.length ? '' : {fits:'No synced fits yet.', conflicts:'No conflicts to review.', deleted:'No deleted fits.'}[filter]);
    void selectRecord(visible.find(record => record.id === selected?.id) || visible[0]);
  }

  function selectRecord(record, focus = false) {
    selected = record || null;
    historyVersion++;
    restoreRevision = undefined;
    historyEntries = [];
    historyLoading = false;
    history.replaceChildren();
    earlierVersions.hidden = true;
    details.hidden = !record;
    conflicts.replaceChildren();
    if (!record) return;
    for (const button of list.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.recordId === record.id));
    }
    fitHeading.textContent = recordName(record);
    if (focus) fitHeading.focus();
    renderConflicts(record);
    void loadHistory(record);
  }

  async function loadHistory(record, parent) {
    if (!record) return;
    const version = ++historyVersion;
    historyLoading = true;
    renderHome();
    showText(historyStatus, parent ? 'Loading earlier versions…' : 'Loading saved versions…');
    try {
      const next = await workspace.history(record.id, parent);
      if (version !== historyVersion || review.hidden || !settings.open) return;
      const page = Array.isArray(next) ? next : [];
      const previousCount = historyEntries.length;
      historyEntries = parent ? [...historyEntries, ...page] : page;
      const hadFocus = document.activeElement === earlierVersions;
      earlierVersions.hidden = !page.length || !historyEntries.at(-1)?.parent;
      showText(historyStatus, historyEntries.length ? '' : 'No saved versions for this fit.');
      renderHistory(record, parent ? page : undefined);
      if (hadFocus && earlierVersions.hidden) {
        const olderEntry = history.children[previousCount];
        if (olderEntry) {
          olderEntry.tabIndex = -1;
          olderEntry.focus();
        } else focusReview();
      }
    } catch (_) {
      if (version === historyVersion && settings.open) showText(historyStatus, 'Saved versions could not be loaded. Try refreshing.');
    } finally {
      if (version === historyVersion) {
        historyLoading = false;
        renderHome();
      }
    }
  }

  function descriptor(conflict) {
    const [, area, field = '', item] = String(conflict.field || '').split('/');
    const part = field.replace(/~1/g, '/').replace(/~0/g, '~');
    if (area === '$deleted') return {label:'Fit deletion'};
    if (area === 'photos') return {label:{tag:'Photo type', cap:'Photo caption', inc:'Include photo in report', marks:'Photo angle marks'}[item] || 'Fit photo'};
    if (area === 'desktopReport' || area === 'report') return {label:'Fit report'};
    if (area === 'pain' && typeof PAIN !== 'undefined') return {label:PAIN[field] || 'Pain assessment'};
    if (area === 'v' && part === 'staffNote') return {label:'Staff fitting notes'};
    if (part.startsWith('staffNote_')) {
      const step = typeof STEPS === 'undefined' ? null : STEPS.find(value => value.id === part.slice(10));
      return {label:step ? `Staff notes · ${step.title}` : 'Staff notes'};
    }
    const suffix = /_(pre|post|ideal|L|R)$/.exec(part)?.[1];
    const base = suffix ? part.slice(0, -suffix.length - 1) : part;
    const measurement = typeof ALLROWS === 'undefined' ? null : ALLROWS.find(value => value.k === base);
    const formField = !measurement && area === 'v' && typeof S !== 'undefined' && S && typeof sectionsFor === 'function' &&
      ['session', 'interview', 'offbike', 'onbike'].flatMap(sectionsFor)
        .flatMap(section => [...(section.fields || []), ...(section.angles || [])]).find(value => value.k === base);
    const known = measurement || formField;
    const title = conflict.label || known?.label || {fit:'Fit type', products:'Recommended products', stretches:'Stretching plan', pain:'Pain assessment'}[area] || 'Fit details';
    const phase = {pre:'Before', post:'After', ideal:'Ideal', L:'Left', R:'Right'}[suffix];
    return {label:phase && !conflict.label ? `${title} · ${phase}` : title, unit:known?.u || known?.unit};
  }

  function describeValue(value, missing, field, unit) {
    if (field === '/$deleted') return value === true ? 'Fit deleted' : 'Fit available';
    if (missing || value == null || value === '') return 'No value';
    const [, area, , item] = String(field || '').split('/');
    if (field === '/fit' && typeof FITS !== 'undefined') return FITS[value]?.name || 'Fit type';
    if (field === '/follow' && typeof value === 'object') {
      return [formatDate(value.date), value.fitter].filter(Boolean).join(' · ') || 'Follow-up';
    }
    if (area === 'photos' && !item && typeof value === 'object') {
      return [value.tag || 'Fit photo', value.cap].filter(Boolean).join(' · ').slice(0, 500);
    }
    if ((area === 'desktopReport' || area === 'report') && typeof value === 'object') {
      return typeof value.name === 'string' ? value.name.slice(0, 180) : 'Saved report';
    }
    if (area === 'pain') return {1:'Niggle', 2:'Painful'}[value] || 'No pain';
    if (typeof value === 'number') return unit ? `${value} ${unit}` : String(value);
    if (typeof value === 'boolean') return value ? 'Yes' : 'No';
    if (typeof value === 'string') return /^data:/i.test(value) ? 'Saved attachment' : value;
    if (Array.isArray(value)) {
      if (!value.length) return 'No value';
      const lines = value.map(item => typeof item === 'string' || typeof item === 'number' ? describeValue(item) : item?.name || item?.label || item?.n);
      return lines.every(Boolean) ? lines.join('\n') : `${value.length} saved ${value.length === 1 ? 'item' : 'items'}`;
    }
    return 'Saved entry';
  }

  function renderConflicts(record) {
    if (!record.conflicts?.length) return;
    conflicts.append(node('h5', 'Conflicts'));
    for (const conflict of record.conflicts) {
      const card = node('article', '', 'studio-sync-conflict');
      const {label, unit} = descriptor(conflict);
      card.append(node('h6', label));
      const columns = node('div', '', 'studio-sync-comparison');
      for (const [side, title, version] of [['local', 'Editing PC', 'edited version'], ['remote', 'Studio', 'studio version']]) {
        const value = node('div', '', 'studio-sync-value');
        const author = conflict[`${side}Author`];
        value.append(node('strong', title));
        if (author) value.append(node('span', author, 'hint'));
        value.append(node('p', describeValue(conflict[side], conflict[`${side}Missing`], conflict.field, unit)));
        const keep = makeButton(`Keep ${version}`, () => void perform(
          () => workspace.resolve(record.id, conflict.id, side),
          async () => { feedback('Version kept.'); await refreshReview(); focusReview(); },
          'This conflict could not be resolved. Try again.'));
        keep.setAttribute('aria-label', `Keep ${version} of ${label}`);
        keep.dataset.studioBusy = '';
        value.append(keep);
        columns.append(value);
      }
      card.append(columns);
      conflicts.append(card);
    }
    renderHome();
  }

  function focusReview() {
    if (!review.hidden && settings.open) (selected ? fitHeading : find('#studio-sync-review-title')).focus({preventScroll:true});
  }

  function renderHistory(record, page) {
    if (!page) history.replaceChildren();
    for (const entry of page || historyEntries) {
      const row = node('li', '', 'studio-sync-history-item');
      const version = node('div');
      version.append(node('strong', formatDate(entry.at, absoluteTime) || 'Saved version'));
      const meta = [entry.author, entry.deleted ? 'Deleted' : ''].filter(Boolean);
      if (meta.length) version.append(node('span', meta.join(' · '), 'hint'));
      row.append(version);
      if (!entry.deleted) {
        if (restoreRevision === entry.revision) {
          const options = node('div', '', 'windows-settings-actions');
          const restore = makeButton('Confirm restore', () => void perform(
            () => workspace.restore(record.id, entry.revision),
            async () => { feedback('Saved version restored.'); await refreshReview(); focusReview(); },
            'The fit could not be restored. Try again.'));
          restore.dataset.studioBusy = '';
          restore.dataset.studioConfirm = '';
          options.append(makeButton('Cancel', () => { restoreRevision = undefined; renderHistory(record); focusReview(); }), restore);
          row.append(options);
        } else {
          const restore = makeButton('Restore', () => {
            if (busy) return;
            restoreRevision = entry.revision;
            renderHistory(record);
            history.querySelector('[data-studio-confirm]')?.focus({preventScroll:true});
          });
          restore.dataset.studioBusy = '';
          restore.setAttribute('aria-label', `Restore version from ${formatDate(entry.at, absoluteTime) || 'history'}`);
          row.append(restore);
        }
      }
      history.append(row);
    }
    renderHome();
  }

  keyForm.addEventListener('submit', event => {
    event.preventDefault();
    if (busy || !keyRole) return;
    const key = keyInput.value.trim();
    if (!key) { keyInput.focus(); return; }
    keyInput.value = '';
    configure(keyRole, key);
  });

  group.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || button.getAttribute('aria-disabled') === 'true') return;
    if (button.dataset.studioFilter) {
      filter = button.dataset.studioFilter;
      renderRecords();
    }
    switch (button.dataset.studioAction) {
      case 'create': configure('central'); break;
      case 'join': feedback(); setKeyRole('workstation'); break;
      case 'recover': feedback(); setKeyRole('central'); break;
      case 'cancel-key': {
        const trigger = action(keyRole === 'central' ? 'recover' : 'join');
        feedback();
        setKeyRole(null);
        trigger.focus({preventScroll:true});
        break;
      }
      case 'sync': void perform(() => workspace.syncNow(), refreshState, 'Studio sync could not be started. Try again.'); break;
      case 'copy-key': writeRecoveryKey(true); break;
      case 'save-key': writeRecoveryKey(false); break;
      case 'disconnect': setDisconnect(true); action('cancel-disconnect').focus(); break;
      case 'cancel-disconnect': setDisconnect(false); action('disconnect').focus({preventScroll:true}); break;
      case 'confirm-disconnect': void perform(async () => {
        await workspace.disconnect();
        await refreshState();
      }, () => {
        setDisconnect(false);
        feedback('This PC disconnected from the studio.');
        action('create').focus({preventScroll:true});
      }, 'This PC could not be disconnected. Try again.'); break;
      case 'review': openReview(); break;
      case 'back': feedback(); leaveReview(); break;
      case 'refresh': void refreshReview(); break;
      case 'earlier': {
        const parent = historyEntries.at(-1)?.parent;
        if (parent) void loadHistory(selected, parent);
        break;
      }
    }
  });

  new MutationObserver(() => {
    if (settings.open) return;
    drawerVersion++;
    setKeyRole(null, false);
    setDisconnect(false);
    leaveReview(false);
    feedback();
  }).observe(settings, {attributes:true, attributeFilter:['open']});

  document.addEventListener('fit-studio-workspace-status', event => {
    statusVersion++;
    applyState(event.detail);
  });
  void refreshState().catch(() => {
    if (!state) showText(find('#studio-sync-loading'), 'Studio sync status could not be loaded.');
  });
})();
