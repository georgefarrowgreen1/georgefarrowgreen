'use strict';

// The Windows workspace presents the shared fit index. The form and desktop
// sync handlers still own opening, saving, follow-ups, and deleting records.
(() => {
  const library = $('#fits');
  if (!DESKTOP || !library) return;

  const search = $('#fits-q');
  const list = $('#fitlist');
  const driveCard = $('#drive-card');
  const storageNote = $('#fits-note');
  const header = $('.ov-bar', library);
  const oldTitle = $('.ttl', header);
  const accountName = $('#who-me');
  const signOut = $('[data-act="signout"]', header);
  const newFit = $('[data-act="new"]', header);
  const close = $('[data-act="fits-close"]', header);
  const brand = $('.top img').cloneNode();
  const headingId = oldTitle.id || 'fit-tool-fits';

  const body = $('.ov-body', library);
  const exportPanel = $('#fit-export');
  const browserSync = $('#fit-windows-sync-status');
  header.classList.add('windows-library-header');
  brand.className = 'windows-library-brand';
  header.innerHTML = `<div class="windows-library-header-actions">
    <button class="btn sm" type="button" id="windows-library-manage" aria-haspopup="dialog">Manage this PC</button>
  </div>`;
  header.prepend(brand);
  close.textContent = 'Back to fitting';
  close.classList.add('sm');
  newFit.classList.add('sm');
  $('.windows-library-header-actions', header).prepend(close);
  $('.windows-library-header-actions', header).append(newFit);

  body.classList.add('windows-library-layout');
  body.innerHTML = `<nav class="windows-library-nav" aria-label="Filter fits">
    <div class="windows-library-nav-label">Library</div>
    <div class="windows-library-filters"></div>
    <div class="windows-library-sync">
      <div id="windows-library-studio" class="windows-library-studio" aria-live="polite" hidden>
        <strong id="windows-library-studio-title"></strong>
        <p id="windows-library-backup" class="hint" hidden></p>
      </div>
      <strong id="windows-library-sync-title">Checking web sync</strong>
      <p id="windows-library-sync-message" class="hint" role="status" hidden></p>
      <button class="btn sm" type="button" data-act="windows-web-sync" hidden>Sync now</button>
    </div>
  </nav>
  <section class="windows-library-main" aria-labelledby="${headingId}">
    <div class="windows-library-heading">
      <h1 class="windows-library-title ttl" id="${headingId}">Fits on this device</h1>
      <p id="windows-fit-count" class="hint" role="status"></p>
    </div>
    <div class="windows-library-toolbar">
      <label class="windows-library-search"><span class="windows-library-search-icon" aria-hidden="true"></span></label>
      <select id="windows-fit-sort" aria-label="Sort fits">
        <option value="date">Newest first</option>
        <option value="name">Rider A–Z</option>
      </select>
    </div>
    <p class="hint" id="windows-library-notice" role="status" hidden></p>
  </section>
  <aside class="windows-library-details" aria-labelledby="windows-fit-details" hidden>
    <h2 class="windows-library-section-title" id="windows-fit-details">Fit details</h2>
    <section class="windows-fit-preview" aria-labelledby="windows-fit-rider">
      <h3 id="windows-fit-rider"></h3>
      <p id="windows-fit-bike" class="hint"></p>
      <div class="windows-fit-actions">
        <button class="btn sm primary" type="button" data-act="fit-open">Resume fit <span aria-hidden="true">→</span></button>
        <button class="btn sm windows-fit-share" type="button" data-act="fit-live-share" aria-haspopup="dialog" hidden>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true">
            <circle cx="9" cy="8" r="3"/><path d="M3 19v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m2-14a3 3 0 0 1 0 6m4 8v-2a4 4 0 0 0-3-4"/>
          </svg> Share fit
        </button>
        <div class="windows-fit-secondary">
          <button class="btn sm" type="button" data-act="fit-follow">Start follow-up</button>
          <button class="btn sm windows-fit-more" type="button" aria-label="More fit actions" aria-controls="windows-fit-more-actions" aria-expanded="false">···</button>
        </div>
      </div>
      <div id="windows-fit-more-actions" class="windows-fit-more-actions" hidden>
        <button class="btn sm ghost" type="button" data-act="windows-report">Save web PDF…</button>
        <button class="btn sm ghost" type="button" data-act="fit-del">Delete</button>
      </div>
      <dl class="windows-fit-meta">
        <div><dt>Last step</dt><dd id="windows-fit-last-step">—</dd></div>
        <div><dt>Last saved</dt><dd><time id="windows-fit-last-saved">—</time></dd></div>
        <div id="windows-fit-follow-up" hidden><dt>Follow-up</dt><dd id="windows-fit-due" class="windows-fit-due"></dd></div>
        <div><dt>Fit type</dt><dd id="windows-fit-type"></dd></div>
        <div><dt>Fit date</dt><dd id="windows-fit-date"></dd></div>
        <div><dt>Fitter</dt><dd id="windows-fit-fitter"></dd></div>
        <div><dt>Source</dt><dd><span class="windows-library-source" id="windows-fit-source"></span></dd></div>
        <div id="windows-fit-report-status" hidden><dt>Report</dt><dd>Saved PDF</dd></div>
      </dl>
    </section>
    <section class="windows-fit-notes" hidden>
      <h3>Rider notes</h3>
      <p id="windows-fit-notes"></p>
    </section>
  </aside>`;
  search.placeholder = 'Search by rider or bike';
  search.setAttribute('aria-label', search.placeholder);
  $('.windows-library-search', body).append(search);
  list.classList.add('windows-library-table-wrap');
  $('.windows-library-main', body).append(list);
  body.append(exportPanel, browserSync);
  library.setAttribute('aria-labelledby', headingId);

  const settings = document.createElement('dialog');
  settings.id = 'fit-device-settings';
  settings.className = 'windows-library-settings';
  settings.setAttribute('aria-labelledby', 'windows-device-title');
  settings.innerHTML = `<div class="windows-library-settings-heading">
    <h2 id="windows-device-title">Manage this PC</h2>
    <button class="btn sm" type="button" id="windows-library-settings-close" aria-label="Close device settings">×</button>
  </div>
  <section class="windows-settings-group windows-library-account" aria-labelledby="windows-account-title">
    <h3 id="windows-account-title">Account</h3>
  </section>`;
  const account = $('.windows-library-account', settings);
  account.before(driveCard);
  signOut.classList.add('sm');
  account.append(accountName, signOut);
  settings.append(storageNote);
  library.append(settings);
  library.classList.add('windows-library');
  const manage = $('#windows-library-manage');
  manage.addEventListener('click', () => settings.showModal());
  $('#windows-library-settings-close').addEventListener('click', () => settings.close());
  settings.addEventListener('close', () => {
    if (!library.hidden) manage.focus({preventScroll:true});
  });
  new MutationObserver(() => {
    if (library.hidden && settings.open) settings.close();
  }).observe(library, {attributes:true, attributeFilter:['hidden']});
  const syncAccount = () => { account.hidden = signOut.hidden; };
  new MutationObserver(syncAccount).observe(signOut, {attributes:true, attributeFilter:['hidden']});
  syncAccount();

  const filterOptions = [
    ['all', 'All fits'],
    ['shared', 'Shared with me'],
    ['follow', 'Follow-ups'],
    ['web', 'Web copies'],
    ['local', 'Windows fits']
  ];
  const filterList = $('.windows-library-filters', body);
  filterList.innerHTML = filterOptions.map(([key, label]) =>
    `<button type="button" class="windows-library-filter" data-filter="${key}" aria-pressed="${key === 'all'}">${label}<span class="windows-library-filter-count" aria-hidden="true"></span></button>`
  ).join('');
  const filters = $$('button', filterList);
  const sharedFilter = $('.windows-library-filter[data-filter="shared"]', filterList);
  sharedFilter.hidden = true;
  const sort = $('#windows-fit-sort');
  const details = $('.windows-library-details', body);
  const preview = $('.windows-fit-preview', details);
  const openFitButton = $('[data-act="fit-open"]', preview);
  const shareButton = $('[data-act="fit-live-share"]', preview);
  const startFollowButton = $('[data-act="fit-follow"]', preview);
  const more = $('.windows-fit-more', preview);
  const actions = $('#windows-fit-more-actions');
  const reportButton = $('[data-act="windows-report"]', actions);
  const lastStep = $('#windows-fit-last-step', preview);
  const lastSaved = $('#windows-fit-last-saved', preview);
  const notesCard = $('.windows-fit-notes', details);
  const noteText = $('#windows-fit-notes', notesCard);
  const narrow = matchMedia('(max-width: 1050px)');
  const dateStyle = {day:'numeric', month:'short', year:'numeric'};
  const dateTime = new Intl.DateTimeFormat('en-GB', {...dateStyle, hour:'2-digit', minute:'2-digit', hourCycle:'h23'});
  let selectedID = null;
  let previewID = null;
  let filter = 'all';
  let entries = [];
  let page = 0;
  let libraryIndex;
  let detailFit;
  let detailStep;
  let detailTimer;
  let detailRequest = 0;
  const shareSources = new Map();
  let linkingSources;

  const nameOrder = new Intl.Collator('en-GB', {sensitivity:'base'});
  const source = f => libraryIndex?.access.has(f.id) || f.webBridge ? 'Shared fit' : f.desktopArchive ? 'Web copy' : 'Windows fit';
  const badge = state => state ? `<span class="pill ${state.cls}">${esc(state.txt)}</span>` : '<span class="hint">—</span>';
  const isCurrent = f => S?.id === f.id && (!f.desktopArchive || f.desktopStamp === S.desktopStamp);
  const isToday = date => date.toDateString() === new Date().toDateString();
  const updatePager = makeFitsPager(list, direction => { selectAt((page + direction) * FITS_PER_PAGE); });

  function toDate(timestamp) {
    if (!Number.isFinite(timestamp) || timestamp <= 0) return null;
    const date = new Date(timestamp);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  function showLastSaved(timestamp) {
    const date = toDate(timestamp);
    if (!date) {
      lastSaved.removeAttribute('datetime');
      lastSaved.textContent = '—';
      return;
    }
    lastSaved.dateTime = date.toISOString();
    lastSaved.textContent = isToday(date) ? `Today at ${hhmm(date)}` : dateTime.format(date);
  }

  function matchesFilter(entry, key, access = libraryIndex?.access) {
    if (key === 'shared') return access?.get(entry.fit.id) === 'invited';
    if (key === 'web') return Boolean(entry.fit.desktopArchive);
    if (key === 'local') return !entry.fit.desktopArchive;
    if (key === 'follow') return Boolean(entry.fit.follow || entry.state?.cls === 'y' || entry.state?.cls === 'r');
    return true;
  }

  const sharingAvailable = () => Boolean(window.fitLive?.state(null).supported);

  function linkSharingSources(all) {
    const live = window.fitLive;
    if (!sharingAvailable() || linkingSources || typeof live?.linkSource !== 'function') return;
    const missing = all.filter(({fit}) => !shareSources.has(fit.id));
    if (!missing.length) return;
    linkingSources = Promise.all(missing.map(async ({fit}) => {
      shareSources.set(fit.id, await live.linkSource(fit.id).catch(() => null));
    })).finally(() => {
      linkingSources = null;
      refreshLiveLibrary();
    });
  }

  function refreshIndex(all, force = false) {
    if (!force && libraryIndex?.source === all) return false;
    linkSharingSources(all);
    const live = window.fitLive;
    const access = new Map();
    for (const {fit} of all) {
      const id = shareSources.get(fit.id);
      if (!id) continue;
      if (live?.denied(id)) access.set(fit.id, 'restricted');
      else if (live?.sharedWithMe(fit.id)) access.set(fit.id, 'invited');
      else if (live?.roomFor?.(id)) access.set(fit.id, 'owner');
    }
    if (libraryIndex?.source === all && access.size === libraryIndex.access.size &&
        [...access].every(([id, value]) => libraryIndex.access.get(id) === value)) return false;
    const visible = all.filter(({fit}) => access.get(fit.id) !== 'restricted');
    const counts = Object.fromEntries(filterOptions.map(([key]) => [key, visible.filter(row => matchesFilter(row, key, access)).length]));
    libraryIndex = {source:all, visible, counts, access};
    return true;
  }

  function sortedEntries() {
    refreshIndex(fitListEntries());
    const {visible} = libraryIndex;
    if (sort.value === 'name') {
      return libraryIndex.byName ||= [...visible].sort((a, b) => nameOrder.compare(a.name, b.name));
    }
    return libraryIndex.byDate ||= [...visible].sort((a, b) =>
      (b.timestamp || b.fit.updated || 0) - (a.timestamp || a.fit.updated || 0) || (b.fit.updated || 0) - (a.fit.updated || 0));
  }

  function refreshSharingControls(fit) {
    const available = sharingAvailable();
    sharedFilter.hidden = !available && filter !== 'shared';
    shareButton.hidden = !available || !fit || fit.desktopArchive && !libraryIndex?.access.has(fit.id);
    if (fit) shareButton.dataset.id = fit.id;
    else delete shareButton.dataset.id;
  }

  function refreshLiveLibrary() {
    if (library.hidden) {
      libraryIndex = undefined;
      return;
    }
    if (refreshIndex(fitListEntries(), true)) renderLibrary();
    else refreshSharingControls(entries.find(({fit}) => fit.id === selectedID)?.fit);
  }

  function setMore(open) {
    if (!open && !actions.hidden) {
      const removal = actions.lastElementChild;
      if (removal.dataset.arm && !removal.disabled && !preview.inert) {
        const button = removal.cloneNode();
        delete button.dataset.arm;
        button.classList.remove('primary');
        button.classList.add('ghost');
        button.textContent = button.dataset.act === 'windows-delete' ? 'Delete copy' : 'Delete';
        removal.replaceWith(button);
      }
    }
    more.setAttribute('aria-expanded', String(open));
    actions.hidden = !open;
  }

  function showRecordDetails(record) {
    if (!record?.v || record.studioDeleted || record.desktopRemoved) return;
    const step = Number.isInteger(record.step) && STEPS[record.step] ? record.step : 0;
    const type = FITS[record.fit]?.code;
    lastStep.textContent = STEPS.findLast((stage, index) => index <= step && (!stage.f || stage.f.includes(type))).title;
    const notes = [...new Set([record.v.goalNote, record.v.problems]
      .filter(value => typeof value === 'string' && value.trim()).map(value => value.trim()))].join('\n');
    noteText.textContent = notes.length > 360 ? notes.slice(0, 357).trimEnd() + '…' : notes;
    notesCard.hidden = !notes;
  }

  function renderRecordDetails(fit) {
    const current = isCurrent(fit);
    const step = current ? S.step : null;
    if (detailFit === fit && detailStep === step) return;
    detailFit = fit;
    detailStep = step;
    const request = ++detailRequest;
    clearTimeout(detailTimer);
    lastStep.textContent = '—';
    notesCard.hidden = true;
    noteText.textContent = '';
    if (current) {
      showRecordDetails(S);
      return;
    }
    // Wait for selection to settle so holding an arrow key doesn't read every fit.
    detailTimer = setTimeout(async () => {
      const record = await dbGetMeta(fit.id).catch(() => null);
      if (detailRequest !== request) return;
      showRecordDetails(record);
    }, 90);
  }

  function renderDetails(entry) {
    if (!entry) {
      refreshSharingControls();
      details.hidden = true;
      previewID = null;
      detailFit = undefined;
      detailRequest++;
      clearTimeout(detailTimer);
      setMore(false);
      return;
    }
    const {fit, name, type, date, state} = entry;
    details.hidden = false;
    refreshSharingControls(fit);
    if (previewID !== fit.id) {
      previewID = fit.id;
      const deleteButton = document.createElement('button');
      deleteButton.type = 'button';
      deleteButton.className = 'btn sm ghost';
      deleteButton.dataset.act = fit.desktopArchive ? 'windows-delete' : 'fit-del';
      deleteButton.dataset.id = fit.id;
      deleteButton.textContent = fit.desktopArchive ? 'Delete copy' : 'Delete';
      actions.lastElementChild.replaceWith(deleteButton);
      setMore(false);
    }
    const sourcePill = $('#windows-fit-source', preview);
    sourcePill.textContent = source(fit);
    sourcePill.classList.toggle('local', !fit.desktopArchive);
    $('#windows-fit-rider', preview).textContent = name;
    const bike = $('#windows-fit-bike', preview);
    bike.textContent = fit.v.bike || '';
    bike.hidden = !fit.v.bike;
    $('#windows-fit-type', preview).textContent = type || '—';
    $('#windows-fit-date', preview).textContent = date || '—';
    $('#windows-fit-fitter', preview).textContent = fit.v.fitter || '—';
    $('#windows-fit-report-status', preview).hidden = !fit.desktopReport;
    showLastSaved(fit.updated);
    const due = $('#windows-fit-due', preview);
    due.innerHTML = state ? badge(state) : '';
    $('#windows-fit-follow-up', preview).hidden = !state;
    openFitButton.dataset.act = isCurrent(fit) ? 'fits-close' : 'fit-open';
    for (const button of [openFitButton, startFollowButton, reportButton]) button.dataset.id = fit.id;
    reportButton.hidden = !fit.desktopReport;
    reportButton.textContent = fit.desktopArchive ? 'Save web PDF…' : 'Save PDF…';
    renderRecordDetails(fit);
  }

  function rowsHTML() {
    if (!entries.length) {
      const message = search.value.trim() ? 'No fits match your search.' :
        filter === 'all' ? 'No fits on this device yet.' : filter === 'shared' ? 'No fits have been shared with you yet.' : 'No fits in this view yet.';
      return `<p class="hint windows-library-empty">${message}</p>`;
    }
    const start = page * FITS_PER_PAGE;
    return `<table class="windows-library-table" aria-label="Saved fits">
      <colgroup><col class="windows-library-rider-col"><col class="windows-library-type-col"><col class="windows-library-date-col"><col class="windows-library-source-col"><col class="windows-library-follow-col"></colgroup>
      <thead><tr><th scope="col">Rider and bike</th><th scope="col">Fit type</th><th scope="col">Fit date</th><th scope="col">Source</th><th scope="col">Follow-up</th></tr></thead>
      <tbody>${entries.slice(start, start + FITS_PER_PAGE).map(({fit, name, type, date, state}) => {
        const selected = fit.id === selectedID;
        return `<tr data-selected="${selected}">
          <th scope="row"><button class="windows-fit-select" type="button" data-id="${esc(fit.id)}" aria-pressed="${selected}" tabindex="${selected ? 0 : -1}">
            <strong>${esc(name)}</strong>
            ${fit.v.bike ? `<small>${esc(fit.v.bike)}</small>` : ''}
            ${isCurrent(fit) ? '<small>Current fit</small>' : ''}
          </button></th>
          <td>${esc(type || '—')}</td><td>${esc(date || '—')}</td>
          <td><span class="windows-library-source${fit.desktopArchive ? '' : ' local'}">${source(fit)}</span></td>
          <td>${state ? badge(state) : fit.follow ? '<span class="pill n">Follow-up visit</span>' : badge(null)}</td>
        </tr>`;
      }).join('')}</tbody>
    </table>`;
  }

  function renderRows(entry, resetScroll) {
    list.innerHTML = rowsHTML();
    if (resetScroll) list.scrollTop = 0;
    updatePager(page, entries.length);
    renderDetails(entry);
  }

  function renderLibrary() {
    const active = document.activeElement;
    const rowFocus = list.contains(active) ? active.dataset.id : null;
    const detailFocus = details.contains(active);
    const previousID = selectedID;
    const previousPage = page;
    const query = search.value.trim().toLowerCase();
    entries = sortedEntries().filter(entry => matchesFilter(entry, filter) && entry.search.includes(query));
    const index = Math.max(0, entries.findIndex(({fit}) => fit.id === selectedID));
    const entry = entries[index];
    selectedID = entry?.fit.id || null;
    page = Math.floor(index / FITS_PER_PAGE);
    for (const button of filters) {
      const key = button.dataset.filter;
      button.setAttribute('aria-pressed', String(key === filter));
      $('.windows-library-filter-count', button).textContent = libraryIndex.counts[key];
    }
    const count = $('#windows-fit-count', body);
    const label = `${entries.length} saved ${entries.length === 1 ? 'fit' : 'fits'}`;
    if (count.textContent !== label) count.textContent = label;
    renderRows(entry, previousPage !== page || previousID !== selectedID);

    if (library.hidden) return;
    if (rowFocus || (detailFocus && previousID !== selectedID)) {
      const rows = $$('.windows-fit-select', list);
      const target = rows.find(button => button.dataset.id === rowFocus) ||
        rows.find(button => button.dataset.id === selectedID) || search;
      target.focus({preventScroll:true});
    }
  }

  function selectAt(index) {
    const entry = entries[index];
    if (!entry) return;
    const changed = selectedID !== entry.fit.id;
    selectedID = entry.fit.id;
    const targetPage = Math.floor(index / FITS_PER_PAGE);
    if (page !== targetPage) {
      page = targetPage;
      renderRows(entry, true);
      return $('.windows-fit-select[aria-pressed="true"]', list);
    }
    const button = $$('.windows-fit-select', list)[index % FITS_PER_PAGE];
    if (changed) {
      const old = $('.windows-fit-select[aria-pressed="true"]', list);
      if (old) {
        old.setAttribute('aria-pressed', 'false');
        old.tabIndex = -1;
        old.closest('tr').dataset.selected = 'false';
      }
      button.setAttribute('aria-pressed', 'true');
      button.tabIndex = 0;
      button.closest('tr').dataset.selected = 'true';
      renderDetails(entry);
    }
    return button;
  }

  filterList.addEventListener('click', e => {
    const button = e.target.closest('[data-filter]');
    if (!button) return;
    filter = button.dataset.filter;
    renderLibrary();
  });
  sort.addEventListener('change', renderLibrary);
  list.addEventListener('click', e => {
    const row = e.target.closest('tr');
    const target = row?.querySelector('.windows-fit-select');
    if (!target) return;
    if (!target.contains(e.target)) target.focus({preventScroll:true});
    selectAt(entries.findIndex(({fit}) => fit.id === target.dataset.id));
    if (e.detail > 0 && narrow.matches) details.scrollIntoView({block:'nearest'});
  });
  list.addEventListener('keydown', e => {
    const button = e.target.closest('.windows-fit-select');
    if (!button || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    const index = entries.findIndex(({fit}) => fit.id === button.dataset.id);
    const next = {
      ArrowDown: Math.min(index + 1, entries.length - 1),
      ArrowUp: Math.max(index - 1, 0),
      Home: 0,
      End: entries.length - 1
    }[e.key];
    e.preventDefault();
    selectAt(next)?.focus();
  });
  more.addEventListener('click', () => setMore(actions.hidden));
  library.addEventListener('click', e => {
    if (!more.contains(e.target) && !actions.contains(e.target)) setMore(false);
  });
  library.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || actions.hidden || settings.open) return;
    e.preventDefault();
    e.stopPropagation();
    setMore(false);
    more.focus({preventScroll:true});
  });
  document.addEventListener('fit-desktop-library-render', renderLibrary);
  document.addEventListener('fit-live-status', refreshLiveLibrary);

  const studioStatus = $('#windows-library-studio', body);
  const studioTitle = $('#windows-library-studio-title', studioStatus);
  const backupLine = $('#windows-library-backup', studioStatus);
  function showStudioStatus(state) {
    studioStatus.hidden = !state?.role;
    if (!state?.role) return;
    const connected = state.phase === 'idle' && !state.pending && !state.incoming && Boolean(toDate(state.lastSynced));
    const message = state.phase === 'offline' || state.phase === 'error' ? 'Studio sync paused' :
      state.phase === 'syncing' ? 'Syncing to studio' :
      state.incoming ? `${state.incoming} studio ${state.incoming === 1 ? 'update' : 'updates'} waiting to load` :
      connected ? 'Synced to studio' : state.pending ? `${state.pending} waiting to sync` : 'Ready to sync';
    studioTitle.dataset.status = connected ? 'connected' : '';
    if (studioTitle.textContent !== message) studioTitle.textContent = message;
    const date = toDate(state.lastBackup);
    backupLine.hidden = !date;
    if (date) {
      const label = `Backup verified ${isToday(date) ? hhmm(date) : dateTime.format(date)}`;
      if (backupLine.textContent !== label) backupLine.textContent = label;
    }
  }
  document.addEventListener('fit-studio-workspace-status', event => showStudioStatus(event.detail));
})();
