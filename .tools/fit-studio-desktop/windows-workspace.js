'use strict';

(() => {
  const main = $('#main');
  if (!DESKTOP || !main) return;

  const root = document.documentElement;
  const header = $('.top');
  const wide = matchMedia('(min-width: 1120px)');
  const contextKey = 'pr-fit-workspace-context';
  let contextOpen = lsGet(contextKey) !== 'closed';
  let fitId;
  let notesOpen;
  let photosOpen;
  let photoIndex;
  let readingKey;

  root.classList.add('windows-fit-studio');
  main.classList.add('windows-fit-workspace');
  const measureHeader = () => root.style.setProperty('--windows-fit-header', `${Math.ceil(header.getBoundingClientRect().height)}px`);
  measureHeader();
  new ResizeObserver(measureHeader).observe(header);

  function setContext(panel, button){
    main.dataset.context = contextOpen ? 'open' : 'closed';
    panel.hidden = !contextOpen;
    button.setAttribute('aria-expanded', String(contextOpen));
  }

  function referenceShots(){
    const available = S.photos.filter(hasPhoto);
    const views = SLOT_ROWS.slice(0, 3).map(([label, , tags]) => ({
      label, shots: tags.map(tag => available.find(photo => photo.tag === tag))
    }));
    return views.find(view => view.shots.every(Boolean)) || views.find(view => view.shots.some(Boolean)) ||
      {label:available[0]?.tag || '', shots:available.slice(0, 1)};
  }

  function showReferencePhoto(reference){
    const {label, shots} = referenceShots();
    const image = $('.windows-reference-image', reference), caption = $('.windows-reference-caption', reference);
    const options = $('.windows-photo-options', reference);
    if (!shots[photoIndex]) photoIndex = shots[1] ? 1 : 0;
    const photo = shots[photoIndex];
    options.hidden = shots.length < 2;
    $$('button', options).forEach((button, i) => {
      button.disabled = !shots[i];
      button.setAttribute('aria-pressed', String(i === photoIndex && !!photo));
    });
    image.hidden = caption.hidden = !photo;
    if (photo){
      if (image.dataset.fitPhoto !== photo.id){
        image.removeAttribute('src'); image.dataset.fitPhoto = photo.id;
        observePhotoThumbnail(image);
      }
      image.alt = photo.tag || 'Fitting photo';
      caption.textContent = label;
    } else { image.removeAttribute('src'); delete image.dataset.fitPhoto; }
    $('.windows-reference-empty', reference).hidden = !!photo;
    $('[data-act="compare"]', reference).hidden = !canCompare();
    $('[data-go]', reference).hidden = !!photo || !applies(STEPS[5]);
  }

  function buildReference(){
    const reference = document.createElement('details');
    reference.className = 'windows-reference-photos';
    reference.innerHTML = `<summary>${ICON_CAM}<span>Fit photos</span></summary>
      <div class="windows-reference-body">
        <div class="windows-photo-options" role="group" aria-label="Fit photo view">
          <button class="btn sm" type="button" data-photo-phase="0">Before</button>
          <button class="btn sm" type="button" data-photo-phase="1">After</button>
        </div>
        <figure><img class="windows-reference-image" alt="" hidden><figcaption class="windows-reference-caption hint" hidden></figcaption></figure>
        <p class="windows-reference-empty hint" hidden>No fitting photos added yet.</p>
        <div class="windows-reference-actions">
          <button class="btn sm" type="button" data-act="compare" hidden>Compare photos</button>
          <button class="btn sm" type="button" data-go="5" hidden>Add photos</button>
        </div>
      </div>`;
    reference.open = photosOpen ?? wide.matches;
    reference.addEventListener('toggle', () => { if (reference.isConnected) photosOpen = reference.open; });
    reference.addEventListener('click', event => {
      const button = event.target.closest('button[data-photo-phase]');
      if (!button || button.disabled) return;
      photoIndex = Number(button.dataset.photoPhase);
      showReferencePhoto(reference);
    });
    showReferencePhoto(reference);
    return reference;
  }

  function highlight(row){
    const current = $('.windows-measurement-active', main);
    if (!row || row === current) return;
    current?.classList.remove('windows-measurement-active');
    row.classList.add('windows-measurement-active');
    readingKey = $('input[data-k]', row).dataset.k;
  }

  function mount(){
    const heading = $(':scope > .step-head', main), notes = $(':scope > .staff-notes', main);
    if (!S || !heading || !notes) return;
    if (fitId !== S.id){
      fitId = S.id;
      notesOpen = photosOpen = photoIndex = readingKey = undefined;
    }

    const stage = STEPS[S.step].id;
    main.dataset.stage = stage;
    const content = document.createElement('div');
    content.className = 'windows-fit-content';
    content.append(...[...main.children].filter(node => node !== heading && node !== notes));

    const panel = document.createElement('aside');
    panel.className = 'windows-fit-context';
    panel.id = 'windows-fit-context';
    panel.setAttribute('aria-label', 'Fitting context');
    notes.open = notesOpen ?? wide.matches;
    notes.addEventListener('toggle', () => { if (notes.isConnected) notesOpen = notes.open; });
    panel.append(notes);
    if (stage !== 'photos' && (applies(STEPS[5]) || S.photos.some(hasPhoto))) panel.append(buildReference());

    const actions = document.createElement('div');
    actions.className = 'windows-fit-tools';
    const copy = $('[data-act="copy-same"]', content);
    if (copy){
      copy.closest('.sec').classList.add('windows-measurement-section');
      copy.setAttribute('aria-label', copy.textContent);
      copy.textContent = 'Copy unchanged';
      actions.append(copy);
    }
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'btn sm windows-context-toggle';
    toggle.textContent = 'Context';
    toggle.setAttribute('aria-controls', panel.id);
    toggle.addEventListener('click', () => {
      contextOpen = !contextOpen;
      lsSet(contextKey, contextOpen ? 'open' : 'closed');
      setContext(panel, toggle);
    });
    actions.append(toggle);
    heading.append(actions);
    main.append(panel, content);
    setContext(panel, toggle);

    const previous = readingKey && $(`#i-${CSS.escape(readingKey)}`, content);
    highlight(previous?.closest('.brow') || $('.btable .brow:not(.hd)', content));
  }

  main.addEventListener('focusin', event => highlight(event.target.closest('.btable .brow:not(.hd)')));
  main.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        !event.target.matches('input[data-k]')) return;
    const cell = event.target.closest('.btable .brow .cell');
    if (!cell) return;
    const row = cell.parentElement, column = $$('.cell', row).indexOf(cell);
    let next = row.nextElementSibling;
    if (next?.classList.contains('bgrp')) next = next.nextElementSibling;
    const target = next && $$('.cell', next)[column]?.querySelector('input');
    if (!target) return;
    event.preventDefault();
    target.focus();
    target.select();
  });
  document.addEventListener('fit-desktop-form-rendered', mount);
  document.addEventListener('fit-desktop-ready', () => {
    const reference = $('.windows-reference-photos', main);
    if (reference) showReferencePhoto(reference);
  }, {once:true});
  mount();
})();
