'use strict';

(() => {
  const top = document.querySelector('.top');
  const topIn = top?.querySelector('.top-in');
  if (!topIn) return;

  const find = (selector, within = document) => within.querySelector(selector);
  const roleNames = {owner:'Owner', editor:'Can edit', suggest:'Can suggest', viewer:'Can view'};
  const roles = ['editor', 'suggest', 'viewer'];
  const accessLabel = role => roleNames[role] || 'Can view';
  const canReview = ({room,canWriteHere}) => canWriteHere !== false && (room?.role === 'owner' || room?.role === 'editor');
  const stateOf = id => window.fitLive?.state(id) || {};
  const currentId = () => typeof S === 'undefined' ? undefined : S?.id;
  const hide = (element, hidden) => { if (element.hidden !== hidden) element.hidden = hidden; };
  const label = (element, text) => { if (element.textContent !== text) element.textContent = text; };
  const timeFormat = new Intl.DateTimeFormat('en-GB', {day:'numeric', month:'short', hour:'2-digit', minute:'2-digit', hourCycle:'h23'});
  const timeOf = at => at && Number.isFinite(new Date(at).getTime()) ? timeFormat.format(new Date(at)) : '';

  const icons = {
    people:'<path d="M3 20v-2.2a3.8 3.8 0 0 1 3.8-3.8h5.4a3.8 3.8 0 0 1 3.8 3.8V20m5 0v-2a3.8 3.8 0 0 0-3-3.7M16 4a3.5 3.5 0 0 1 0 7"/><circle cx="9.5" cy="7.5" r="3.5"/>',
    history:'<path d="M3 12a9 9 0 1 1 2.3 6M3 6v6h6m3-5v5l3 2"/>',
    check:'<path d="m5 12 4 4 10-10"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 5v2"/>',
    close:'<path d="m6 6 12 12m0-12L6 18"/>',
    link:'<path d="M9 15a4 4 0 0 0 5.7 0l4-4a4 4 0 0 0-5.7-5.7l-2 2m4 1.7a4 4 0 0 0-5.7 0l-4 4a4 4 0 0 0 5.7 5.7l2-2"/>',
    flag:'<path d="M5 21V4m0 1c5-5 9 4 14 0v11c-5 4-9-5-14 0"/>',
    arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>'
  };
  const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
  const buttonContent = (name, label) => `${icon(name)}<span class="fit-live-button-label">${label}</span>`;

  function avatar(name){
    const initials = String(name || 'Fitter').trim().split(/\s+/).slice(0,2).map(part => [...part][0] || '').join('').toLocaleUpperCase();
    const tone = [...String(name)].reduce((sum, char) => sum + char.codePointAt(0), 0) % 4;
    return `<span class="fit-live-avatar" data-tone="${tone}" aria-hidden="true">${esc(initials)}</span>`;
  }

  function slot(name, append){
    const area = find(`[${name}]`) || document.createElement('div');
    area.setAttribute(name, '');
    if (!area.isConnected) append(area);
    return area;
  }

  const tools = slot('data-fit-live-tools', area => topIn.insertBefore(area, find('#btn-fits', topIn)));
  const bar = slot('data-fit-live-status', area => topIn.after(area));
  tools.classList.add('fit-live-tools');
  bar.classList.add('fit-live-bar');
  tools.hidden = bar.hidden = true;
  tools.innerHTML = `<button class="btn sm fit-live-tool" type="button" data-act="fit-live-share" aria-label="Share fit" aria-haspopup="dialog" title="Share fit">${buttonContent('people', 'Share fit')}</button>
    <button class="btn sm fit-live-tool" type="button" data-fit-live-action="history" aria-label="Fit history" aria-haspopup="dialog" title="Fit history">${buttonContent('history', 'History')}</button>`;
  bar.innerHTML = `<div class="fit-live-presence">
      <b class="fit-live-badge" data-fit-live-badge></b><ul class="fit-live-participants" aria-label="Fit collaborators"></ul>
    </div>
    <div class="fit-live-controls">
      <label class="fit-live-mode"><span class="fit-live-sr">Edit mode</span><select><option value="edit">Editing</option><option value="suggest">Suggesting</option></select></label>
      <span class="fit-live-mode-label"></span>
      <button type="button" class="btn sm" data-fit-live-action="open-web" hidden>Open in browser</button>
      <button type="button" class="btn sm fit-live-review" data-fit-live-action="review" aria-haspopup="dialog" hidden></button>
      <span class="fit-live-sync" role="status"></span>
    </div>`;

  const shareButton = find('[data-act="fit-live-share"]', tools);
  const historyButton = find('[data-fit-live-action="history"]', tools);
  const badge = find('[data-fit-live-badge]', bar);
  const participants = find('.fit-live-participants', bar);
  const mode = find('.fit-live-mode', bar);
  const modeSelect = find('select', mode);
  const modeLabel = find('.fit-live-mode-label', bar);
  const webButton = find('[data-fit-live-action="open-web"]', bar);
  const reviewButton = find('.fit-live-review', bar);
  const syncStatus = find('.fit-live-sync', bar);
  let currentDialog;
  let statusMarkup = '';
  let peopleMarkup = '';

  function accessibleTitle(id, origin){
    const named = origin?.dataset.fitName || (id === currentId() ? find('#hd-name')?.textContent : '');
    const row = origin?.closest('.fit-row, .windows-fit-preview');
    return named || row?.querySelector('.fr-main b, .windows-fit-preview h3')?.textContent || 'Saved fit';
  }

  function getRole(room, name){
    return room?.owner === name ? 'owner' : room?.members?.find(member => member.name === name)?.role || null;
  }

  function stepTitle(step){
    if (typeof STEPS === 'undefined') return '';
    return (typeof step === 'number' ? STEPS[step] : STEPS.find(item => item.id === step))?.title || '';
  }

  function syncCopy(state){
    if (typeof fitEdit !== 'undefined' && fitEdit?.failure) return {icon:'clock', copy:'Local save needs attention', tone:'waiting'};
    if (typeof fitHasUnsavedEdits === 'function' && fitHasUnsavedEdits()) return {icon:'clock', copy:'Saving on this device', tone:'waiting'};
    if (state.canWriteHere === false) return state.pending ? {icon:'clock', copy:'Draft saved on this PC', tone:'waiting'} : {icon:'check', copy:'Studio copy', tone:'saved'};
    if (state.pending) return {icon:'clock', copy:'Saved on this device · waiting to sync', tone:'waiting'};
    if (state.connected === false) return {icon:'clock', copy:'Main PC offline', tone:'waiting'};
    if (state.journal) return {icon:'check', copy:'Saved on main PC', tone:'saved'};
    return {icon:'clock', copy:'Connecting to main PC', tone:'waiting'};
  }

  function refresh(){
    const id = currentId();
    const state = id ? stateOf(id) : {};
    const room = state.room;
    const persisted = typeof fitEdit !== 'undefined' && fitEdit?.persisted;
    const canShare = !!(room || id && persisted && state.supported && state.main !== false);
    hide(tools, !canShare);
    hide(shareButton, !canShare);
    if (shareButton.dataset.id !== (id || '')) shareButton.dataset.id = id || '';
    hide(historyButton, !room);
    hide(bar, !room && !state.restricted);
    hide(webButton, !room || state.canWriteHere !== false);
    if (room){
      const online = state.connected !== false;
      if (badge.dataset.online !== String(online)) badge.dataset.online = String(online);
      label(badge, state.canWriteHere === false ? 'Shared fit' : online ? 'Live fit' : 'Offline');
      const people = new Map((state.presence || []).filter(person => person?.name).map(person => [person.name, person]));
      if (ME && !people.has(ME)) people.set(ME, {name:ME, step:S.step});
      const listed = [...people.values()];
      const nextPeople = listed.slice(0,4).map(person => {
        const step = online ? stepTitle(person.step) : '';
        return `<li title="${esc(step ? `${person.name} · ${step}` : person.name)}">${avatar(person.name)}<span><b>${esc(person.name.split(' ')[0])}</b>${step ? `<small>${esc(step)}</small>` : ''}</span></li>`;
      }).join('') + (listed.length > 4 ? `<li class="fit-live-more-people">+${listed.length - 4}</li>` : '');
      if (nextPeople !== peopleMarkup){ participants.innerHTML = nextPeople; peopleMarkup = nextPeople; }
      hide(mode, !canReview(state));
      if (document.activeElement !== modeSelect) modeSelect.value = state.suggesting ? 'suggest' : 'edit';
      hide(modeLabel, canReview(state));
      label(modeLabel, state.canWriteHere === false || room.role === 'viewer' ? 'View only' : 'Suggesting');
      const count = state.journal?.proposals?.length || 0;
      hide(reviewButton, !count);
      label(reviewButton, count === 1 ? 'Review change' : `Review ${count} changes`);
      const status = syncCopy(state);
      if (status.copy !== statusMarkup){
        syncStatus.dataset.tone = status.tone;
        syncStatus.innerHTML = `${icon(status.icon)}<span>${status.copy}</span>`;
        statusMarkup = status.copy;
      }
    } else if (state.restricted){
      if (badge.dataset.online !== 'false') badge.dataset.online = 'false';
      label(badge, 'Access restricted');
      if (peopleMarkup){ participants.replaceChildren(); peopleMarkup = ''; }
      hide(mode, true);
      hide(modeLabel, true);
      hide(reviewButton, true);
      if (statusMarkup !== 'Sharing access changed'){
        syncStatus.dataset.tone = 'waiting';
        syncStatus.innerHTML = `${icon('lock')}<span>Sharing access changed</span>`;
        statusMarkup = 'Sharing access changed';
      }
    }
    if (currentDialog && stateOf(currentDialog.id).restricted && (currentDialog.kind !== 'share' || currentDialog.info?.room)) currentDialog.dialog.close();
    if (currentDialog?.kind === 'review' && !currentDialog.busy) renderReview(currentDialog);
    if (currentDialog?.kind === 'history' && !currentDialog.busy) renderHistory(currentDialog);
  }

  function notice(ctx, message, error = false){
    ctx.notice.textContent = message;
    ctx.notice.dataset.error = String(error);
    ctx.notice.hidden = !message;
  }

  function showDialog(kind, title, id, origin){
    currentDialog?.dialog.close();
    const dialog = document.createElement('dialog');
    dialog.className = `fit-live-dialog fit-live-${kind}`;
    dialog.setAttribute('aria-labelledby', 'fit-live-dialog-title');
    dialog.innerHTML = `<header class="fit-live-dialog-head"><div><h2 id="fit-live-dialog-title">${title}</h2><p data-fit-live-caption></p></div>
      <button type="button" class="btn sm fit-live-close" aria-label="Close" data-fit-live-action="close">${icon('close')}</button></header>
      <div class="fit-live-dialog-content"><p class="fit-live-dialog-notice" role="status" hidden></p><div data-fit-live-body></div></div>
      <footer class="fit-live-dialog-actions"></footer>`;
    const ctx = {
      kind, id, dialog, origin, body:find('[data-fit-live-body]', dialog), notice:find('.fit-live-dialog-notice', dialog),
      actions:find('.fit-live-dialog-actions', dialog), caption:find('[data-fit-live-caption]', dialog), busy:false
    };
    ctx.caption.textContent = accessibleTitle(id, origin);
    dialog.addEventListener('close', () => {
      dialog.remove();
      if (currentDialog !== ctx) return;
      currentDialog = undefined;
      (origin?.isConnected ? origin : document.querySelector('#btn-fits'))?.focus({preventScroll:true});
    });
    document.body.append(dialog);
    currentDialog = ctx;
    dialog.showModal();
    if (id !== currentId() && typeof dbGetMeta === 'function') void dbGetMeta(id).then(record => {
      if (currentDialog !== ctx || !record?.v) return;
      const name = [record.v.first, record.v.last].filter(Boolean).join(' ');
      if (name) ctx.caption.textContent = name;
    }).catch(() => {});
    return ctx;
  }

  const closeAction = '<button type="button" class="btn sm primary" data-fit-live-action="close">Done</button>';
  const roleOptions = current => roles.map(role => `<option value="${role}"${role === current ? ' selected' : ''}>${accessLabel(role)}</option>`).join('');

  function shareBody(ctx, info){
    const room = info.room, owner = room?.owner || ME;
    const members = room?.members || [];
    const manage = !room || room.role === 'owner';
    const available = (info.staff || []).filter(name => name && name !== owner && !members.some(member => member.name === name));
    const people = [{name:owner, role:'owner'}, ...members].filter(person => person.name).map(person => {
      const permissions = manage && person.role !== 'owner' ? `<select data-share-role="${esc(person.name)}" aria-label="Access for ${esc(person.name)}">${roleOptions(person.role)}<option value="remove">Remove access</option></select>` : `<b class="fit-live-role">${accessLabel(person.role)}</b>`;
      return `<li>${avatar(person.name)}<div class="fit-live-person-name"><strong>${esc(person.name)}</strong>${person.name === ME ? '<small>You</small>' : ''}</div>${permissions}</li>`;
    }).join('');
    const invite = manage && available.length ? `<form class="fit-live-invite" data-fit-live-form="invite">
      <label><span>Staff fitter</span><select name="person" required><option value="">Choose a fitter</option>${available.map(name => `<option>${esc(name)}</option>`).join('')}</select></label>
      <label><span>Access</span><select name="role">${roleOptions('editor')}</select></label>
      <button type="submit" class="btn sm dark">Invite</button>
    </form>` : '';
    ctx.info = {room, staff:info.staff || []};
    ctx.body.innerHTML = `${invite}<div data-share-confirm hidden></div>
      <section class="fit-live-share-section" aria-labelledby="fit-live-people-title"><h3 id="fit-live-people-title">People with access</h3><ul class="fit-live-people">${people}</ul></section>
      <section class="fit-live-share-section" aria-labelledby="fit-live-link-title"><h3 id="fit-live-link-title">Link access</h3><div class="fit-live-restricted">${icon('lock')}<div><strong>Invited staff</strong><p>Staff sign-in required to open this fit.</p></div></div></section>
      <label class="fit-live-link-fallback" hidden><span>Copy this fit link</span><input type="text" readonly></label>`;
    ctx.actions.innerHTML = `<button type="button" class="btn sm" data-fit-live-action="copy" ${room ? '' : 'hidden'}>${icon('link')} Copy fit link</button>${closeAction}`;
  }

  async function loadShare(ctx){
    ctx.body.innerHTML = '<p class="fit-live-empty">Loading sharing settings…</p>';
    ctx.actions.innerHTML = closeAction;
    notice(ctx, '');
    try {
      const response = await window.fitLive.getRoom(ctx.id);
      if (currentDialog !== ctx) return;
      const {room, staff} = stateOf(ctx.id);
      shareBody(ctx, {room:response?.room ?? (response?.owner ? response : room), staff:response?.staff ?? staff});
    } catch (error) {
      if (currentDialog !== ctx) return;
      ctx.body.innerHTML = '<button type="button" class="btn sm" data-fit-live-action="reload-share">Retry</button>';
      notice(ctx, error.message || 'Sharing settings are unavailable. Try again.', true);
    }
  }

  async function shareChange(ctx, members, completed, focus){
    if (ctx.busy) return;
    ctx.busy = true;
    ctx.body.inert = true;
    notice(ctx, 'Saving access…');
    try {
      const result = await window.fitLive.share(ctx.id, members, ctx.info.room?.revision ?? null);
      if (currentDialog !== ctx) return;
      const latest = stateOf(ctx.id);
      shareBody(ctx, {room:result?.room ?? (result?.owner ? result : latest.room), staff:latest.staff || ctx.info.staff});
      notice(ctx, completed);
    } catch (error) {
      if (currentDialog !== ctx) return;
      shareBody(ctx, ctx.info);
      notice(ctx, error.message || 'Access could not be updated. Try again.', true);
    } finally {
      ctx.busy = false;
      ctx.body.inert = false;
      if (currentDialog === ctx) (find(focus, ctx.dialog) || find('[data-fit-live-action="close"]', ctx.dialog))?.focus({preventScroll:true});
    }
  }

  function memberChange(ctx, field){
    const {shareRole:name} = field.dataset;
    const role = field.value;
    if (role === 'remove'){
      const box = find('[data-share-confirm]', ctx.body);
      field.value = getRole(ctx.info.room, name);
      box.innerHTML = `<p>Remove access for ${esc(name)}?</p><div class="fit-live-confirm-actions">
        <button class="btn sm" type="button" data-fit-live-action="cancel-remove" data-name="${esc(name)}">Keep access</button>
        <button class="btn sm primary" type="button" data-fit-live-action="remove" data-name="${esc(name)}">Remove access</button></div>`;
      box.hidden = false;
      find('button', box).focus({preventScroll:true});
      return;
    }
    if (!roles.includes(role)) return;
    const members = ctx.info.room.members.map(member => member.name === name ? {...member, role} : member);
    void shareChange(ctx, members, `Access updated for ${name}.`, `[data-share-role="${CSS.escape(name)}"]`);
  }

  async function copyLink(ctx){
    const url = await window.fitLive.copyLink(ctx.id);
    if (currentDialog !== ctx) return;
    if (!url) { notice(ctx, 'Share the fit with a fitter to get its link.', true); return; }
    try {
      await navigator.clipboard.writeText(url);
      if (currentDialog === ctx) notice(ctx, 'Fit link copied.');
    } catch (_) {
      const field = find('.fit-live-link-fallback', ctx.body);
      if (currentDialog !== ctx || !field) return;
      field.hidden = false;
      const input = find('input', field);
      input.value = url;
      input.focus();
      input.select();
      notice(ctx, 'The fit link is selected for copying.');
    }
  }

  function fieldLabel(path){
    return Array.isArray(path) && path.length ? bridgeConflictLabel(path) || 'Fit value' : 'Fit value';
  }

  function fieldValue(path, value){
    if (typeof value === 'string' && !value.startsWith('data:') && !bridgeAssetID.test(value)) return value || 'Empty';
    if (typeof value === 'number' && Array.isArray(path) && path[0] === 'v'){
      const key = (path[1] || '').replace(/_(?:pre|post|ideal)$/, '');
      const unit = ALLROWS.find(row => row.k === key)?.u;
      if (unit) return `${value}${unit === '°' ? '' : ' '}${unit}`;
    }
    return bridgeConflictText(value);
  }

  function valuePair(change, labels, left){
    const {path, after} = change;
    return `<div class="fit-live-change"><h4>${esc(fieldLabel(path))}</h4><div class="fit-live-values">
      <div><small>${labels[0]}</small><p>${esc(fieldValue(path, left))}</p></div>
      <div><small>${labels[1]}</small><p>${esc(fieldValue(path, after))}</p></div>
    </div></div>`;
  }

  function replaceMarkup(host, html){
    if (host.fitLiveMarkup === html) return;
    const active = document.activeElement;
    const action = host.contains(active) && active.dataset.fitLiveAction;
    const summary = host.contains(active) && active.closest('details[data-version]')?.dataset.version;
    const target = action && (active.dataset.proposal || active.dataset.entry);
    host.innerHTML = html;
    host.fitLiveMarkup = html;
    if (target){
      const replacement = [...host.querySelectorAll('button')].find(button => button.dataset.fitLiveAction === action && (button.dataset.proposal || button.dataset.entry) === target);
      replacement?.focus({preventScroll:true});
    } else if (summary) {
      find(`details[data-version="${CSS.escape(summary)}"] summary`, host)?.focus({preventScroll:true});
    }
  }

  function renderReview(ctx){
    const state = stateOf(ctx.id), {journal,pending} = state;
    const proposals = journal?.proposals || [];
    ctx.actions.innerHTML ||= closeAction;
    replaceMarkup(ctx.body, proposals.length ? proposals.map(proposal => {
      const author = proposal.author || 'Fitter';
      const changes = (proposal.changes || []).map(change => valuePair(change, ['Current value','Suggested value'], Object.hasOwn(change, 'current') ? change.current : change.before)).join('');
      const actions = canReview(state) ? `<div class="fit-live-proposal-actions">
        <button type="button" class="btn sm" data-fit-live-action="dismiss" data-proposal="${esc(proposal.id)}" ${pending ? 'disabled' : ''}>Dismiss</button>
        <button type="button" class="btn sm primary" data-fit-live-action="accept" data-proposal="${esc(proposal.id)}" ${pending ? 'disabled' : ''}>Accept change</button>
      </div>` : '';
      return `<article class="fit-live-proposal"><div class="fit-live-proposal-author">${avatar(author)}<div><b>${esc(author)}</b><small>${esc(timeOf(proposal.at) || 'Suggested change')}</small></div></div>${changes}${actions}</article>`;
    }).join('') : '<p class="fit-live-empty">All changes are reviewed.</p>');
  }

  const eventNames = {edit:'Change saved', proposed:'Change sent for review', accepted:'Suggestion accepted', dismissed:'Suggestion dismissed', checkpoint:'Named version', restored:'Previous values restored'};
  const restorable = entry => entry && (entry.kind === 'checkpoint' || liveValueEvents.has(entry.kind) && entry.changes?.length);

  function restoreOptions(ctx, entry, pending){
    const named = entry.kind === 'checkpoint';
    if (ctx.restoreId === entry.id) return `<div class="fit-live-restore-actions">
      <p>${named ? 'Restore the values from this checkpoint as a new change?' : 'Restore the previous values as a new change?'}</p>
      <button type="button" class="btn sm" data-fit-live-action="restore-cancel" data-entry="${esc(entry.id)}">Cancel</button>
      <button type="button" class="btn sm primary" data-fit-live-action="restore-confirm" data-entry="${esc(entry.id)}" ${pending ? 'disabled' : ''}>Confirm restore</button></div>`;
    return `<div class="fit-live-restore-actions"><button type="button" class="btn sm" data-fit-live-action="restore" data-entry="${esc(entry.id)}" ${pending ? 'disabled' : ''}>${named ? 'Restore this version' : 'Restore previous values'}</button></div>`;
  }

  function renderHistory(ctx){
    const state = stateOf(ctx.id), {journal,pending} = state;
    const entries = (journal?.history || []).slice().reverse();
    if (!ctx.history){
      ctx.body.innerHTML = `<form class="fit-live-checkpoint" data-fit-live-form="checkpoint">
        <label><span>Name this version</span><input name="label" type="text" maxlength="80" placeholder="After saddle adjustment" required></label>
        <button type="submit" class="btn sm">${icon('flag')} Save checkpoint</button>
      </form><div data-fit-live-events></div>`;
      ctx.history = find('[data-fit-live-events]', ctx.body);
      ctx.checkpoint = find('[data-fit-live-form="checkpoint"]', ctx.body);
      ctx.actions.innerHTML = closeAction;
    }
    ctx.checkpoint.hidden = !canReview(state);
    find('button', ctx.checkpoint).disabled = ctx.busy || !!pending;
    const open = new Set([...ctx.history.querySelectorAll('details[open]')].map(el => el.dataset.version));
    const markup = entries.map((entry, index) => {
      const key = entry.id || entry.revision || `${entry.at}-${index}`;
      const heading = entry.label || eventNames[entry.kind] || 'Fit activity';
      const meta = [entry.by, timeOf(entry.at)].filter(Boolean).join(' · ');
      const changes = (entry.changes || []).map(change => valuePair(change, ['Before','After'], change.before)).join('');
      const contents = `<div><b>${esc(heading)}</b>${meta ? `<small>${esc(meta)}</small>` : ''}</div>`;
      const restore = canReview(state) && window.fitLive?.restore && restorable(entry) && entry.id ? restoreOptions(ctx, entry, pending) : '';
      return changes || restore ? `<details class="fit-live-event" data-version="${esc(key)}"><summary>${contents}</summary><div class="fit-live-event-values">${changes}${restore}</div></details>` : `<div class="fit-live-event">${contents}</div>`;
    }).join('');
    replaceMarkup(ctx.history, markup || '<p class="fit-live-empty">History appears when the main PC saves shared changes.</p>');
    for (const details of ctx.history.querySelectorAll('details')) if (open.has(details.dataset.version)) details.open = true;
  }

  async function decide(ctx, id, action){
    if (ctx.busy) return;
    const state = stateOf(ctx.id), {journal} = state;
    const proposal = journal?.proposals?.find(item => item.id === id);
    if (!canReview(state) || !proposal) { renderReview(ctx); return; }
    ctx.busy = true;
    ctx.body.inert = true;
    notice(ctx, 'Saving your decision…');
    try {
      await window.fitLive.decide(ctx.id, proposal, action);
      if (currentDialog !== ctx) return;
      notice(ctx, stateOf(ctx.id).pending ? 'Decision saved on this device. The main PC will confirm it.' : 'Decision saved.');
    } catch (error) {
      if (currentDialog === ctx) notice(ctx, error.message || 'The decision could not be saved. Try again.', true);
    } finally {
      ctx.busy = false;
      ctx.body.inert = false;
      if (currentDialog === ctx){ renderReview(ctx); find('button', ctx.actions)?.focus({preventScroll:true}); }
    }
  }

  async function checkpoint(ctx, label){
    if (!label || ctx.busy) return;
    ctx.busy = true;
    find('button', ctx.checkpoint).disabled = true;
    notice(ctx, 'Saving checkpoint…');
    try {
      await window.fitLive.checkpoint(ctx.id, label);
      if (currentDialog !== ctx) return;
      ctx.checkpoint.reset();
      notice(ctx, stateOf(ctx.id).pending ? 'Checkpoint saved on this device. The main PC will confirm it.' : 'Checkpoint saved.');
    } catch (error) {
      if (currentDialog === ctx) notice(ctx, error.message || 'The checkpoint could not be saved. Try again.', true);
    } finally {
      ctx.busy = false;
      if (currentDialog === ctx) renderHistory(ctx);
    }
  }

  async function restoreHistory(ctx, id, action){
    if (ctx.busy) return;
    const state = stateOf(ctx.id), {journal} = state;
    const entry = journal?.history?.find(item => item.id === id);
    if (!restorable(entry) || !canReview(state)) return;
    if (action === 'restore' || action === 'restore-cancel'){
      ctx.restoreId = action === 'restore' ? id : null;
      ctx.restoreRevision = journal.revision;
      renderHistory(ctx);
      const next = ctx.restoreId ? 'restore-cancel' : 'restore';
      find(`[data-entry="${CSS.escape(id)}"][data-fit-live-action="${next}"]`, ctx.body)?.focus({preventScroll:true});
      return;
    }
    if (ctx.restoreId !== id) return;
    ctx.restoreId = null;
    if (ctx.restoreRevision !== journal.revision){
      renderHistory(ctx);
      notice(ctx, 'Fit history changed. Review the latest values before restoring.', true);
      return;
    }
    ctx.busy = true;
    ctx.body.inert = true;
    notice(ctx, 'Restoring previous values…');
    try {
      await window.fitLive.restore(ctx.id, entry);
      if (currentDialog !== ctx) return;
      notice(ctx, stateOf(ctx.id).pending ? 'Restore saved on this device. The main PC will confirm it.' : 'Previous values restored as a new change.');
    } catch (error) {
      if (currentDialog === ctx) notice(ctx, error.message || 'The values could not be restored. Try again.', true);
    } finally {
      ctx.busy = false;
      ctx.body.inert = false;
      if (currentDialog === ctx){ renderHistory(ctx); find('button', ctx.actions)?.focus({preventScroll:true}); }
    }
  }

  modeSelect.addEventListener('change', async () => {
    const id = currentId();
    if (!id) return;
    try { await window.fitLive.suggesting(id, modeSelect.value === 'suggest'); }
    catch (_) { modeSelect.value = stateOf(id).suggesting ? 'suggest' : 'edit'; }
    refresh();
  });

  document.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.act === 'fit-live-share' && button.dataset.id){
      void loadShare(showDialog('share', 'Share fit', button.dataset.id, button));
      return;
    }
    const action = button.dataset.fitLiveAction;
    if (!action) return;
    const ctx = currentDialog;
    const fitId = currentId();
    if (action === 'open-web' && fitId){
      const {source} = stateOf(fitId);
      if (source) void DESKTOP.openWeb(source).catch(() => {
        statusMarkup = '';
        syncStatus.dataset.tone = 'waiting';
        syncStatus.textContent = 'Could not open the browser. Copy the fit link from Share fit.';
      });
      return;
    }
    if (action === 'history' && fitId) renderHistory(showDialog('history', 'Fit history', fitId, button));
    if (action === 'review' && fitId) renderReview(showDialog('review', 'Review changes', fitId, button));
    if (!ctx || !ctx.dialog.contains(button)) return;
    if (action === 'close') ctx.dialog.close();
    if (action === 'reload-share') void loadShare(ctx);
    if (action === 'copy') void copyLink(ctx).catch(error => notice(ctx, error.message || 'The fit link is unavailable.', true));
    if (action === 'cancel-remove'){
      find('[data-share-confirm]', ctx.body).hidden = true;
      find(`[data-share-role="${CSS.escape(button.dataset.name)}"]`, ctx.body)?.focus();
    }
    if (action === 'remove'){
      const members = ctx.info.room.members.filter(member => member.name !== button.dataset.name);
      void shareChange(ctx, members, `Access removed for ${button.dataset.name}.`, '[name="person"]');
    }
    if (action === 'accept' || action === 'dismiss') void decide(ctx, button.dataset.proposal, action);
    if (action === 'restore' || action === 'restore-cancel' || action === 'restore-confirm') void restoreHistory(ctx, button.dataset.entry, action);
  });

  document.addEventListener('change', event => {
    if (currentDialog?.kind === 'share' && currentDialog.body.contains(event.target) && event.target.dataset.shareRole){
      memberChange(currentDialog, event.target);
    }
  });

  document.addEventListener('submit', event => {
    const ctx = currentDialog;
    if (!ctx || !ctx.body.contains(event.target)) return;
    const form = event.target.dataset.fitLiveForm;
    if (!form) return;
    event.preventDefault();
    const data = new FormData(event.target);
    if (form === 'invite'){
      const name = data.get('person'), role = data.get('role');
      if (!name || !roles.includes(role)) return;
      const members = [...ctx.info.room?.members || [], {name, role}];
      void shareChange(ctx, members, `Fit shared with ${name}.`, `[data-share-role="${CSS.escape(name)}"]`);
    }
    if (form === 'checkpoint') void checkpoint(ctx, String(data.get('label') || '').trim());
  });

  window.fitLiveUI = {refresh};
  document.addEventListener('fit-live-status', refresh);
  document.addEventListener('fit-live-fit', refresh);
  document.addEventListener('fit-live-review-stale', event => {
    if (currentDialog?.id === event.detail.id){
      notice(currentDialog, 'The fitting changed. Review the latest values before saving a decision.', true);
    }
  });
  refresh();
})();
