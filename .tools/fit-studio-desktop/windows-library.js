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
    ['follow', 'Follow-ups'],
    ['web', 'Web copies'],
    ['local', 'Windows fits']
  ];
  const filterList = $('.windows-library-filters', body);
  filterList.innerHTML = filterOptions.map(([key, label]) =>
    `<button type="button" class="windows-library-filter" data-filter="${key}" aria-pressed="${key === 'all'}">${label}<span class="windows-library-filter-count" aria-hidden="true"></span></button>`
  ).join('');
  const filters = $$('button', filterList);
  const sort = $('#windows-fit-sort');
  const details = $('.windows-library-details', body);
  const preview = $('.windows-fit-preview', details);
  const openFitButton = $('[data-act="fit-open"]', preview);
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
  let detailKey;
  let detailTimer;
  let detailRequest = 0;

  const displayName = f => [f.v.first, f.v.last].filter(Boolean).join(' ') || 'Rider not named yet';
  const fitType = f => FITS[f.fit]?.name || '—';
  const fitDate = f => Date.parse(`${f.v.date}T12:00:00`);
  const displayDate = f => Number.isFinite(fitDate(f)) ? dayTxt(f.v.date, dateStyle) : '—';
  const source = f => f.desktopArchive ? 'Web copy' : 'Windows fit';
  const badge = state => state ? `<span class="pill ${state.cls}">${esc(state.txt)}</span>` : '<span class="hint">—</span>';
  const isCurrent = f => S?.id === f.id && (!f.desktopArchive || f.desktopStamp === S.desktopStamp);
  const isToday = date => date.toDateString() === new Date().toDateString();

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

  function matchesFilter(entry, key) {
    if (key === 'web') return Boolean(entry.fit.desktopArchive);
    if (key === 'local') return !entry.fit.desktopArchive;
    if (key === 'follow') return Boolean(entry.fit.follow || entry.state?.cls === 'y' || entry.state?.cls === 'r');
    return true;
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
    const key = JSON.stringify([fit.id, fit.updated, fit.desktopStamp, current ? S.step : null]);
    if (key === detailKey) return;
    detailKey = key;
    const request = ++detailRequest;
    clearTimeout(detailTimer);
    lastStep.textContent = '—';
    notesCard.hidden = true;
    noteText.textContent = '';
    if (current) {
      showRecordDetails(S);
      return;
    }
    // Step and rider notes are stored with the full fit, including in older indexes.
    // Wait until selection settles so holding an arrow key doesn't read every fit's photos.
    detailTimer = setTimeout(async () => {
      const record = await dbGet(fit.id).catch(() => null);
      if (detailRequest !== request) return;
      showRecordDetails(record);
    }, 90);
  }

  function renderDetails(entry) {
    if (!entry) {
      details.hidden = true;
      previewID = null;
      detailKey = undefined;
      detailRequest++;
      clearTimeout(detailTimer);
      setMore(false);
      return;
    }
    const {fit, state} = entry;
    details.hidden = false;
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
    $('#windows-fit-rider', preview).textContent = displayName(fit);
    const bike = $('#windows-fit-bike', preview);
    bike.textContent = fit.v.bike || '';
    bike.hidden = !fit.v.bike;
    $('#windows-fit-type', preview).textContent = fitType(fit);
    $('#windows-fit-date', preview).textContent = displayDate(fit);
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
        filter === 'all' ? 'No fits on this device yet.' : 'No fits in this view yet.';
      return `<p class="hint windows-library-empty">${message}</p>`;
    }
    return `<table class="windows-library-table" aria-label="Saved fits">
      <colgroup><col class="windows-library-rider-col"><col class="windows-library-type-col"><col class="windows-library-date-col"><col class="windows-library-source-col"><col class="windows-library-follow-col"></colgroup>
      <thead><tr><th scope="col">Rider and bike</th><th scope="col">Fit type</th><th scope="col">Fit date</th><th scope="col">Source</th><th scope="col">Follow-up</th></tr></thead>
      <tbody>${entries.map(({fit, state}) => {
        const selected = fit.id === selectedID;
        return `<tr data-selected="${selected}">
          <th scope="row"><button class="windows-fit-select" type="button" data-id="${esc(fit.id)}" aria-pressed="${selected}" tabindex="${selected ? 0 : -1}">
            <strong>${esc(displayName(fit))}</strong>
            ${fit.v.bike ? `<small>${esc(fit.v.bike)}</small>` : ''}
            ${isCurrent(fit) ? '<small>Current fit</small>' : ''}
          </button></th>
          <td>${esc(fitType(fit))}</td><td>${esc(displayDate(fit))}</td>
          <td><span class="windows-library-source${fit.desktopArchive ? '' : ' local'}">${source(fit)}</span></td>
          <td>${state ? badge(state) : fit.follow ? '<span class="pill n">Follow-up visit</span>' : badge(null)}</td>
        </tr>`;
      }).join('')}</tbody>
    </table>`;
  }

  function renderLibrary() {
    const active = document.activeElement;
    const rowFocus = list.contains(active) ? active.dataset.id : null;
    const detailFocus = details.contains(active);
    const previousID = selectedID;
    const query = search.value.trim().toLowerCase();
    const followUps = new Map();
    for (const fit of FITLIST) {
      if (!fit.follow) continue;
      const linked = followUps.get(fit.follow.of) || [];
      linked.push(fit);
      followUps.set(fit.follow.of, linked);
    }
    const allEntries = FITLIST.map(fit => ({fit, state:followState(fit, followUps.get(fit.id) || [])}));
    entries = allEntries.filter(entry => {
      const {fit} = entry;
      return matchesFilter(entry, filter) && [displayName(fit), fit.v.bike, fit.v.email, fitType(fit)]
        .join(' ').toLowerCase().includes(query);
    });
    entries.sort(({fit:a}, {fit:b}) => sort.value === 'name'
      ? displayName(a).localeCompare(displayName(b), 'en-GB', {sensitivity:'base'})
      : (fitDate(b) || b.updated || 0) - (fitDate(a) || a.updated || 0) || (b.updated || 0) - (a.updated || 0));

    const entry = entries.find(({fit}) => fit.id === selectedID) || entries[0];
    selectedID = entry?.fit.id || null;
    for (const button of filters) {
      const key = button.dataset.filter;
      button.setAttribute('aria-pressed', String(key === filter));
      $('.windows-library-filter-count', button).textContent = allEntries.filter(row => matchesFilter(row, key)).length;
    }
    const count = $('#windows-fit-count', body);
    const label = `${entries.length} saved ${entries.length === 1 ? 'fit' : 'fits'}`;
    if (count.textContent !== label) count.textContent = label;
    list.innerHTML = rowsHTML();
    renderDetails(entry);

    if (library.hidden) return;
    if (rowFocus || (detailFocus && previousID !== selectedID)) {
      const rows = $$('.windows-fit-select', list);
      const target = rows.find(button => button.dataset.id === rowFocus) ||
        rows.find(button => button.dataset.id === selectedID) || search;
      target.focus({preventScroll:true});
    }
  }

  function selectRow(button, scrollDetails = false) {
    const entry = entries.find(({fit}) => fit.id === button.dataset.id);
    if (!entry) return;
    if (selectedID !== entry.fit.id) {
      selectedID = entry.fit.id;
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
    if (scrollDetails && narrow.matches) details.scrollIntoView({block:'nearest'});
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
    selectRow(target, e.detail > 0);
  });
  list.addEventListener('keydown', e => {
    const button = e.target.closest('.windows-fit-select');
    if (!button || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    const rows = $$('.windows-fit-select', list);
    const index = rows.indexOf(button);
    const next = {
      ArrowDown: Math.min(index + 1, rows.length - 1),
      ArrowUp: Math.max(index - 1, 0),
      Home: 0,
      End: rows.length - 1
    }[e.key];
    e.preventDefault();
    rows[next].focus();
    selectRow(rows[next]);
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

  const studioStatus = $('#windows-library-studio', body);
  const studioTitle = $('#windows-library-studio-title', studioStatus);
  const backupLine = $('#windows-library-backup', studioStatus);
  function showStudioStatus(state) {
    studioStatus.hidden = !state?.role;
    if (!state?.role) return;
    const connected = state.phase === 'idle' && !state.pending && Boolean(toDate(state.lastSynced));
    const message = state.phase === 'offline' || state.phase === 'error' ? 'Studio sync paused' :
      state.phase === 'syncing' ? 'Syncing to studio' :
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
