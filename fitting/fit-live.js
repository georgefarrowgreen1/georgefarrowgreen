'use strict';

(() => {
  const rooms = new Map(), sourceIDs = new Map(), details = new Map(), journals = new Map();
  const restricted = new Set(), requests = new Map();
  const clientID = crypto.randomUUID();
  let primary = false, desktopOnline = false, booted = false, roomLoad, lastRooms = 0;
  let presenceFit, presenceStep, presenceAt = 0, joinFit, joining = false, flushing = false;

  const profileKey = () => `pr-fit-live-access-${ME}`;
  const sourceOf = id => sourceIDs.get(id) || (!DESKTOP ? id : null);
  const emit = () => document.dispatchEvent(new Event('fit-live-status'));
  const roleCanWrite = role => liveWriters.has(role) || role === 'suggest';
  const canWriteHere = () => !DESKTOP || primary;
  const supported = () => booted && Boolean(ME) && (!DESKTOP || typeof DESKTOP.liveFitRequest === 'function');

  async function request(path, method = 'GET', body){
    let status, value;
    if (DESKTOP){
      const response = await DESKTOP.liveFitRequest(path,{method,...(body === undefined ? {} : {body})});
      status = response.status;
      value = response.body;
    } else {
      const response = await fetch(new URL(`api/fit-live/${path}`,location.href),{method,credentials:'same-origin',cache:'no-store',
        ...(body === undefined ? {} : {headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
      status = response.status;
      value = await response.json().catch(() => null);
    }
    if (status < 200 || status >= 300 || !value){
      const error = new Error(value?.error || 'Fit sharing is temporarily unavailable.');
      error.status = status;
      throw error;
    }
    return value;
  }

  function saveAccess(){
    if (ME) lsSet(profileKey(),JSON.stringify({rooms:[...rooms.values()],restricted:[...restricted]}));
  }

  function rememberRoom(source, room, definitive = false){
    const previous = rooms.get(source), wasRestricted = restricted.has(source);
    if (room){
      rooms.set(source,room);
      restricted.delete(source);
    } else if (definitive && previous){
      rooms.delete(source);
      restricted.add(source);
    }
    if (!sameFitValue(previous,rooms.get(source)) || wasRestricted !== restricted.has(source)){
      saveAccess();
      emit();
    }
  }

  async function linkSource(id){
    if (sourceOf(id)) return sourceOf(id);
    if (!id) return null;
    const source = await bridgeSourceID(id);
    if (source) sourceIDs.set(id,source);
    return source;
  }

  async function roomsNow(force = false){
    if (!supported() || !force && Date.now() - lastRooms < 12000) return;
    roomLoad ||= request('rooms').then(({items}) => {
      const current = new Set(items.map(room => room.id));
      for (const source of rooms.keys()) if (!current.has(source)) rememberRoom(source,null,true);
      for (const room of items) rememberRoom(room.id,room);
      lastRooms = Date.now();
    }).finally(() => { roomLoad = null; });
    return roomLoad;
  }

  async function ensureJournal(id){
    if (!DESKTOP || !primary) return;
    const current = await dbGetMeta(id);
    if (!current?.v || current.liveFit || current.studioDeleted || current.desktopRemoved) return;
    const source = await linkSource(id);
    const stored = await changeStoredFit(id,latest => latest?.v && !latest.liveFit && !latest.studioDeleted && !latest.desktopRemoved
      ? markStudioPending({...latest,desktopArchive:false,liveFit:emptyLiveJournal(),webBridge:{...latest.webBridge,id:source}},latest)
      : null,undefined,{live:true});
    if (stored) bridgeRefresh(stored);
  }

  async function getRoom(id){
    const source = await linkSource(id);
    if (!source) return null;
    if (requests.has(source)) return requests.get(source);
    const work = (async () => {
      try {
        const found = await request(`room/${source}`);
        details.set(source,found);
        rememberRoom(source,found.room,true);
        if (found.room) await ensureJournal(id);
        emit();
        return found.room;
      } catch(error){
        if (error.status === 403 || error.status === 404){
          details.delete(source);
          rememberRoom(source,null,true);
          emit();
        }
        throw error;
      } finally {
        requests.delete(source);
      }
    })();
    requests.set(source,work);
    return work;
  }

  async function share(id, members, revision){
    if (!await flushFitSave()) throw new Error('Save the fitting before sharing it.');
    const source = await linkSource(id);
    if (!source) throw new Error('Choose a saved fit to share.');
    // A desktop edit can have been in flight when the dialog opened. Wait
    // for the main PC's verified exchange before enabling its live room.
    const {room} = await request(`room/${source}`,'PUT',{members,revision:revision ?? null});
    rememberRoom(source,room);
    await ensureJournal(id);
    window.fitMainSync?.retry(id);
    return room;
  }

  function about(id){
    if (!id) return {};
    const source = sourceOf(id), room = rooms.get(source), data = details.get(source);
    const fit = S?.id === id ? S : null;
    const journal = fit?.liveFit ? liveJournalView(fit.liveFit,fit) : fit?.liveView || journals.get(id) || null;
    const receipt = !DESKTOP && window.fitMainSync?.receipt(id);
    return {source,room,journal,restricted:restricted.has(source),
      staff:data?.staff || [],presence:data?.presence || [],head:data?.head || null,
      suggesting:room?.role === 'suggest' || lsGet(`pr-fit-suggest-${ME}-${source}`) === '1',
      pending:Boolean(fit?.liveIntent || fit?.livePending || receipt && ['saved-locally','uploading','waiting','blocked'].includes(receipt.state))};
  }

  function state(id = S?.id){
    const aboutFit = about(id);
    const target = window.fitMainSync?.status();
    const main = DESKTOP ? primary : Boolean(target?.id);
    const connected = navigator.onLine && (DESKTOP ? desktopOnline : target?.online !== false);
    return {...aboutFit,supported:supported(),main,connected,canWriteHere:canWriteHere(),actor:ME};
  }

  function couldEdit(id){
    const {room,journal,restricted:removed} = about(id);
    return !removed && (!room || roleCanWrite(room.role)) && (canWriteHere() || !room && !journal);
  }

  function receipt(record){
    if (record.liveView || record.liveFit) journals.set(record.id,record.liveView || liveJournalView(record.liveFit,record));
    const source = sourceOf(record.id) || record.id;
    if (record.liveRoom && !rooms.has(source) && !restricted.has(source)) rememberRoom(source,record.liveRoom);
    if (record.id === joinFit) void openJoinedFit();
    if (record.id === S?.id) emit();
  }

  function effective(record){
    if (!DESKTOP || !record?.livePending || record.livePending.by !== ME) return record;
    const {base,fit} = record.livePending;
    return liveApply(record,liveChanges(base,fit),fit.v.sessionEdits);
  }

  function nativeChange(current,next,{base} = {}){
    const {room,suggesting} = about(current.id);
    const snapshot = bridgeSnapshot(current);
    const draft = bridgeSnapshot(next);
    const edits = liveChanges(base ? bridgeSnapshot(base) : snapshot,draft);
    if (!edits.length){
      // Navigation saves can carry an earlier editor snapshot or a local
      // draft. They may advance the step but must not materialize its values.
      return base ? {...current,step:next.step} : {...next,liveFit:current.liveFit,livePending:current.livePending};
    }
    if (!primary) throw new Error('Open the shared fit in your browser to edit from this PC.');
    if (room && !roleCanWrite(room.role) || restricted.has(sourceOf(current.id))){
      throw new Error('This fitting is shared with view access.');
    }
    const revision = base?.liveFit?.revision ?? current.liveFit.revision;
    if (primary && desktopOnline && roleCanWrite(room?.role) && !current.livePending){
      const change = liveTransition(snapshot,current.liveFit,{base:base ? bridgeSnapshot(base) : snapshot,
        fit:draft,live:{baseRevision:revision,suggest:suggesting}},{author:ME,role:room.role},crypto.randomUUID());
      const saved = bridgeStoredFit(current,change.fit,current.id);
      return markStudioPending({...saved,step:next.step,updated:next.updated,liveFit:change.journal},current);
    }
    const pending = current.livePending;
    if (pending && pending.by !== ME) throw new Error('Another fitter has a saved draft on this PC.');
    const storedBase = pending?.base || (base ? bridgeSnapshot(base) : snapshot);
    const fit = liveApply(pending?.fit || storedBase,edits,draft.v.sessionEdits);
    const refs = {assets:[...(pending?.assets || [])]};
    liveWatchAssets(refs,liveChanges(storedBase,fit),true);
    return {...current,step:next.step,livePending:{id:pending?.id || crypto.randomUUID(),by:ME,
      base:storedBase,fit,baseRevision:pending?.baseRevision ?? revision,suggest:pending?.suggest || suggesting,
      assets:[...new Set(refs.assets)]}};
  }

  async function flushNativeDrafts(){
    if (!DESKTOP || !primary || !desktopOnline || flushing) return;
    flushing = true;
    try {
      for (const entry of (await index()).values()){
        if (!entry.livePending || studioFitBusy(entry.id)) continue;
        const room = await getRoom(entry.id).catch(() => null);
        if (!roleCanWrite(room?.role)) continue;
        const stored = await changeStoredFit(entry.id,current => {
          const draft = current?.livePending;
          if (!draft || draft.by !== ME || !primary || !desktopOnline || studioFitBusy(entry.id)) return null;
          const result = liveTransition(bridgeSnapshot(current),current.liveFit,
            {...draft,live:{baseRevision:draft.baseRevision,suggest:draft.suggest}},{author:ME,role:room.role},draft.id);
          if (result.blocked) return null;
          const fit = {...bridgeStoredFit(current,result.fit,current.id),liveFit:result.journal,updated:Date.now()};
          delete fit.livePending;
          return markStudioPending(fit,current);
        },undefined,{live:true});
        if (stored) bridgeRefresh(stored);
      }
    } finally {
      flushing = false;
    }
  }

  function copyLink(id){
    const source = sourceOf(id);
    if (!source) throw new Error('Open the fitting before copying its link.');
    const link = new URL('https://fitting.georgefarrowgreen.com/');
    link.searchParams.set('fit',source);
    return link.href;
  }

  function suggesting(id, on){
    const {room,source} = about(id);
    if (!liveWriters.has(room?.role)) return;
    lsSet(`pr-fit-suggest-${ME}-${source}`,on ? '1' : '0');
    emit();
  }

  async function queueIntent(id, intent){
    if (!await flushFitSave()) throw new Error('Save the current edit first.');
    const room = await getRoom(id).catch(error => {
      if ([403,404].includes(error.status)) throw error;
      if (DESKTOP) throw new Error('Reconnect the main PC to review this fitting.');
      return about(id).room;
    });
    if (!liveWriters.has(room?.role)) throw new Error('Only fit editors can review or restore changes.');
    if (DESKTOP){
      if (!primary || !desktopOnline) throw new Error('Reconnect the main PC to review this fitting.');
      return nativeLiveIntent(id,intent,room);
    }
    const stored = await changeStoredFit(id,current => current?.v && !current.liveIntent ? {...current,liveIntent:intent} : null);
    if (!stored) throw new Error('Wait for the pending decision to sync before making another.');
    if (S?.id === id) bridgeRefresh(stored);
    window.fitMainSync?.retry(id);
    emit();
  }

  async function nativeLiveIntent(id, intent, room){
    const current = await dbGetMeta(id);
    if (!current?.v || studioFitBusy(id)) throw new Error('Finish the current edit first.');
    const source = await linkSource(id), prepared = await prepareBridgeRecord(current);
    const fit = await bridgeWindowsSnapshot(prepared.record,source);
    const result = liveTransition(fit,current.liveFit,{fit,base:fit,live:intent},{author:ME,role:room.role},crypto.randomUUID());
    if (result.stale) throw new Error('The fitting changed. Open the latest version and review the value again.');
    const followOf = result.fit.follow && (await bridgeWindowsID(result.fit.follow.of) || result.fit.follow.of);
    const stored = await changeStoredFit(id,latest => latest?._localRevision === current._localRevision
      ? markStudioPending({...bridgeStoredFit(latest,result.fit,id,{followOf,originalImages:prepared.originalImages}),
        liveFit:result.journal,updated:Math.max(Date.now(),latest.updated || 0)},latest)
      : null,prepared.assets,{live:true});
    if (!stored) throw new Error('The fitting changed before the decision could be saved.');
    bridgeRefresh(stored);
  }

  const decide = (id,proposal,choice) => queueIntent(id,{decision:{id:proposal.id,choice,revision:about(id).journal?.revision ?? 0}});
  const restore = (id,entry) => decide(id,entry,'restore');
  const checkpoint = (id,label) => queueIntent(id,{checkpoint:String(label).trim().slice(0,80)});

  function sharedWithMe(id){
    const room = about(id).room;
    return !!room && room.owner !== ME;
  }

  async function openJoinedFit(id = joinFit){
    if (!id || joining || !supported()) return false;
    joining = true;
    try {
      const source = await linkSource(id);
      const known = rooms.get(source);
      if (!known) await getRoom(id);
      if (!rooms.get(source)) return false;
      const found = await dbGetMeta(id);
      if (!found?.v){
        window.fitMainSync?.receive?.(source);
        return false;
      }
      await openFit(found);
      if (S?.id === id && joinFit === id){
        joinFit = null;
        const url = new URL(location.href);
        url.searchParams.delete('fit');
        history.replaceState(history.state,'',url);
        $('#fit-live-join').hidden = true;
      }
      return S?.id === id;
    } catch(error){
      const note = $('#fit-live-join');
      if (joinFit === id && note && (error.status === 403 || error.status === 404)){
        note.textContent = 'This fit is restricted to invited staff.';
        note.hidden = false;
      }
      return false;
    } finally {
      joining = false;
    }
  }

  async function presence(){
    if (!supported() || document.hidden || !S) return;
    const id = S.id, source = await linkSource(id);
    if (!source || S?.id !== id || !rooms.has(source)) return;
    const step = S.step || 0;
    if (presenceFit !== source || presenceStep !== step || Date.now() - presenceAt >= 7500){
      await request(`presence/${source}`,'PUT',{step,deviceId:clientID});
      presenceFit = source;
      presenceStep = step;
      presenceAt = Date.now();
    }
    await getRoom(id);
  }

  function awake(){
    void roomsNow().catch(() => {});
    void presence().catch(() => {});
    void flushNativeDrafts().catch(() => {});
    if (joinFit) void openJoinedFit();
  }

  function loadAccess(){
    if (!ME) return;
    try {
      const saved = JSON.parse(lsGet(profileKey()) || 'null');
      for (const room of saved?.rooms || []) rooms.set(room.id,room);
      for (const id of saved?.restricted || []) restricted.add(id);
    } catch(_){}
  }

  function boot(){
    if (booted || !ME) return;
    booted = true;
    if (!DESKTOP){
      const target = new URL(location.href).searchParams.get('fit');
      if (target && bridgeFitID.test(target)){
        joinFit = target;
        const note = $('#fit-live-join');
        note.textContent = 'Opening the shared fit from the main PC…';
        note.hidden = false;
      }
    }
    awake();
    setInterval(awake,2400);
    addEventListener('online',awake);
    document.addEventListener('visibilitychange',awake);
    emit();
  }

  window.fitLive = {
    state,getRoom,share,copyLink,suggesting,decide,restore,checkpoint,sharedWithMe,openFit:openJoinedFit,
    couldEdit,receipt,loadAccess,boot,about,roomsNow,linkSource,effective,nativeChange,
    isShared(id,record){ return Boolean(about(id).room || about(id).restricted || record?.liveFit || record?.liveView); },
    roomFor(source){ return rooms.get(source); },
    denied(source){ return restricted.has(source); },
    desktopStatus(main,online){
      if (primary === main && desktopOnline === online) return;
      primary = main; desktopOnline = online;
      emit();
      if (main && online && S) void getRoom(S.id).catch(() => {});
    }
  };
})();
