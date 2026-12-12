// Precision Fit Studio: Pedal Revolution's bike-fit form (fitting.georgefarrowgreen.com, functions/_fitstudio.js).
// One page for the fitter on an iPad: the session, the rider interview, the off- and on-bike assessments, the bike's
// measurements before and after, photos with angles marked on them, then the client's report as a PDF to share or
// download. The web and Windows versions each keep fits and photos in their own IndexedDB library.
'use strict';
const DESKTOP = window.fitStudioDesktop;
const LOGO = document.querySelector('.top img').src;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Math.random().toString(36).slice(2, 9);
const isNum = x => typeof x === 'number' && isFinite(x);
const ICON_TICK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

/* ---------------- fit types (from pedalrevolution.co.uk/bike-fit) ---------------- */
const FITS = {
  std: {code:'S', name:'Standard Fit', price:'£150', time:'1.5–2 hrs', who:'Injury-free riders: new to cycling, first road bike, or just switched to cleats.',
        incl:['Rider interview','Partial physical & postural assessment','Saddle, cleat & cockpit set-up','Motion capture','Fit report','Follow-up appointment £25']},
  full:{code:'F', name:'Full Precision Fit', price:'£300', time:'3–5 hrs', who:'Comfort and performance gains, on-bike discomfort, or past and current injuries.',
        incl:['Full assessment: symmetry, alignment, mobility, stability','Foot mapping & cleat alignment','Crank length recommendation','Motion capture','Pre- & post-fit photos','Electronic fit report','Free 30-min follow-up at 8 weeks']},
  tt:  {code:'T', name:'TT & Triathlon Fit', price:'POA', time:'4–5 hrs', who:'Time trial and triathlon bikes: an aero position the rider can hold and still pedal well.',
        incl:['Everything in the Full Precision Fit','Aero pad stack, reach & width','Extension length & angle','Aero sustainability check','UCI position check','Free 30-min follow-up at 8 weeks']}
};
const FITTERS = ['Kate', 'Matt'];
/* Guide ranges are studio defaults: change them here to match how you fit. */
const TARGETS = {
  legExt:{road:[138,148], tt:[138,148]}, hipTop:{road:[45,60], tt:[40,50]}, torso:{road:[35,50], tt:[5,20]},
  shoulder:{road:[80,95], tt:[80,100]}, elbow:{road:[150,165], tt:[85,105]}, kops:{road:[-1,1], tt:[-1,3]}
};
const CL = {
  ham:  {txt:{r:'<45°', y:'45–70°', g:'>70°'}, fn:v => v < 45 ? 'r' : v <= 70 ? 'y' : 'g'},
  hip:  {txt:{r:'>80°', y:'60–80°', g:'<60°'}, fn:v => v > 80 ? 'r' : v >= 60 ? 'y' : 'g'},
  back: {txt:{r:'<30°', y:'30–60°', g:'>60°'}, fn:v => v < 30 ? 'r' : v <= 60 ? 'y' : 'g'},
  plank:{txt:{r:'<30 s', y:'30–90 s', g:'>90 s'}, fn:v => v < 30 ? 'r' : v <= 90 ? 'y' : 'g'},
};
const CNAME = {r:'Red', y:'Yellow', g:'Green', b:'Blue'};

/* ---------------- field helpers ---------------- */
const T  = (k, label, o = {}) => ({t:'text', k, label, ...o});
const N  = (k, label, unit, o = {}) => ({t:'num', k, label, unit, ...o});
const SG = (k, label, opts, o = {}) => ({t:'seg', k, label, opts, ...o});
const CH = (k, label, opts, o = {}) => ({t:'chips', k, label, opts, ...o});
const TA = (k, label, o = {}) => ({t:'area', k, label, wide:true, ...o});
const LT = (k, label, unit, cl, o = {}) => ({t:'light', k, label, unit, cl, ...o});
const AN = (k, label, unit, o = {}) => ({t:'angle', k, label, unit, ...o});
const CK = (k, items, o = {}) => ({t:'check', k, items, wide:true, ...o});

const PAIN = {neck:'Neck', shoulder_L:'Left shoulder', shoulder_R:'Right shoulder', back:'Upper back', lowback:'Lower back', arm_L:'Left arm', arm_R:'Right arm',
  hand_L:'Left hand', hand_R:'Right hand', hip_L:'Left hip', hip_R:'Right hip', saddle:'Saddle contact', leg_L:'Left leg', leg_R:'Right leg',
  knee_L:'Left knee', knee_R:'Right knee', foot_L:'Left foot', foot_R:'Right foot'};

// (S Standard, F Full: a road bike's; T: a TT or triathlon bike's, as Precision Fit's triathlon form lists them)
const BIKE = [
  // (the road form's order and names: saddle 1–6, reach and drop 7–9, cockpit 10–13, crank 14, coordinates 15–18)
  {g:'Saddle', k:'sadH', label:'Saddle height', u:'mm', hint:'BB centre to top of saddle'},
  {g:'Saddle', k:'sadModel', label:'Saddle model', t:'text'},
  {g:'Saddle', k:'sadW', label:'Saddle size', u:'mm', step:5, hint:'Width'},
  {g:'Saddle', k:'tilt', label:'Saddle tilt', u:'°', step:0.5},
  {g:'Saddle', k:'setback', label:'Saddle setback', u:'mm', hint:'Saddle tip behind BB'},
  {g:'Saddle', k:'postOff', label:'Seat post offset', u:'mm', step:5, f:'F'},
  {g:'Reach & drop', k:'tipBar', label:'Saddle tip to bar', u:'mm', step:5, f:'F'},
  {g:'Reach & drop', k:'tipShifter', label:'Saddle tip to shifter', u:'mm', step:5, f:'F'},
  {g:'Reach & drop', k:'drop', label:'Saddle to bar drop', u:'mm', step:5, f:'SF'},
  {g:'Reach & drop', k:'frontH', label:'Front end height', u:'mm', step:5, hint:'Front axle to centre of bar', f:'SF'},
  {g:'Cockpit', k:'stemL', label:'Stem length', u:'mm', step:10},
  {g:'Cockpit', k:'stemA', label:'Stem angle', u:'°'},
  {g:'Cockpit', k:'barW', label:'Handlebar width', u:'mm', step:20, f:'SF'},
  {g:'Cockpit', k:'barModel', label:'Handlebar model', t:'text', f:'F'},
  {g:'Cockpit', k:'spacers', label:'Headset spacer height', u:'mm', step:5, f:'SF'},
  {g:'Drivetrain', k:'crank', label:'Crank arm length', u:'mm', step:2.5, f:'FT'},
  {g:'Aero bars', k:'aeroModel', label:'Aero bar model', t:'text', f:'T'},
  {g:'Aero bars', k:'padStack', label:'Arm pad stack', u:'mm', step:5, hint:'BB to top of arm pad', f:'T'},
  {g:'Aero bars', k:'padReach', label:'Arm pad reach', u:'mm', step:5, hint:'BB to back of arm pad', f:'T'},
  {g:'Aero bars', k:'padDrop', label:'Saddle to arm pad drop', u:'mm', step:5, f:'T'},
  {g:'Aero bars', k:'noseToPad', label:'Saddle nose to arm pad', u:'mm', step:5, f:'T'},
  {g:'Aero bars', k:'noseToShifter', label:'Saddle nose to shifter', u:'mm', step:5, f:'T'},
  {g:'Aero bars', k:'padW', label:'Arm pad width', u:'mm', step:5, hint:'Centre to centre', f:'T'},
  {g:'Aero bars', k:'baseW', label:'Base bar width', u:'mm', step:10, f:'T'},
  {g:'Aero bars', k:'extLen', label:'Extension length', u:'mm', step:10, f:'T'},
  {g:'Aero bars', k:'extA', label:'Extension angle', u:'°', step:1, f:'T'},
  {g:'Coordinates', k:'hx', label:'Handlebar X coordinate', u:'mm', step:5, f:'F'}, {g:'Coordinates', k:'hy', label:'Handlebar Y coordinate', u:'mm', step:5, f:'F'},
  {g:'Coordinates', k:'sx', label:'Saddle X coordinate', u:'mm', step:5, f:'FT'}, {g:'Coordinates', k:'sy', label:'Saddle Y coordinate', u:'mm', step:5, f:'FT'},
  {g:'UCI position', k:'nose', label:'Saddle nose behind BB', u:'mm', step:5, f:'T'},
  {g:'UCI position', k:'extFront', label:'Extension tip ahead of BB', u:'mm', step:5, f:'T'},
];
const TTROWS = [];   // (a TT fit's rows are in BIKE now, marked T)
const ALLROWS = [...BIKE, ...TTROWS];

// injuries and special notes, an area at a time, as the interview form has them ("Other" is the notes field from before)
const INJ = [['inj_foot','Foot'],['inj_knee','Knee'],['inj_legs','Legs'],['inj_hip','Hip'],['inj_saddle','Saddle'],['inj_lowback','Lower back'],
  ['inj_back','Back'],['inj_shoulder','Shoulder'],['inj_neck','Neck'],['inj_arm','Arm'],['inj_hand','Hand'],['injuries','Other']];
const INJOPEN = new Set();   // areas tapped open this session, still to be written in
const STRETCH = [
  {k:'ham', name:'Hamstring stretch', dose:'3 × 30 s each leg, daily'},
  {k:'hipflex', name:'Kneeling hip-flexor stretch', dose:'3 × 30 s each side, daily'},
  {k:'catcow', name:'Cat–cow & thoracic rotations', dose:'10 slow reps before each ride'},
  {k:'plank', name:'Plank progression', dose:'Build to 3 × 60 s, three times a week'},
  {k:'pec', name:'Doorway chest stretch', dose:'3 × 30 s, daily'},
  {k:'glute', name:'Glute bridges & clamshells', dose:'3 × 12, three times a week'},
  {k:'calf', name:'Calf & plantar fascia release', dose:'2 min each foot, after rides'},
  {k:'neck', name:'Chin tucks', dose:'10 reps, twice a day'},
];

const STEPS = [
  {id:'session', title:'Session', lede:'Choose a fit to tailor the assessment, then add the rider and bike.'},
  {id:'interview', title:'Rider interview', lede:'How they ride, what they want from the fit, and where it hurts.'},
  {id:'offbike', title:'Off-bike assessment', lede:'Measure and observe standing. Results drop straight into traffic lights for the report.'},
  {id:'onbike', title:'On-bike assessment', lede:'Record angles before and after. Each one is checked against the studio guide range as you type.'},
  {id:'bike', title:'Bike measurements', lede:'Record the starting position and final set-up. Changes appear in the rider’s report.'},
  {id:'photos', f:'FT', title:'Photos', lede:'Take photos on the iPad or add them from the library. Mark angles on them; they go into the PDF.'},
  {id:'report', title:'Report & send', lede:'Check the summary and send the client their report.'},
];
const STAFF_NOTE = 'staffNote';
const LEGACY_STAFF_NOTES = STEPS.map(({id, title}) => ({key:`staffNote_${id}`, title}));

function sectionsFor(step){
  switch(step){
  case 'session': return [
    {custom:'fits', title:'Fit type'},
    {title:'Session', fields:[SG('fitter','Fitter',FITTERS), T('date','Date',{type:'date'})]},
    {title:'Rider', fields:[T('first','First name'), T('last','Last name'), T('email','Email',{type:'email', ph:'For sending the report'}), T('phone','Phone',{type:'tel'}),
      T('address','Address',{span2:true}), T('city','Town / city'), T('postcode','Postcode')]},
    {title:'Bike', fields:[T('bike','Brand & model',{ph:'e.g. Trek Domane SL 6', span2:true}), T('frame','Frame size',{ph:'e.g. 56 cm'}),
      SG('bikeType','Bike type',['Road','Gravel','TT / Tri','Other']), T('pedals','Pedals & cleat float',{span2:true}), T('shoes','Shoe brand & size',{span2:true})]},
  ];
  case 'interview': return [
    ...(S.follow ? [{title:'Since the fit', fields:[SG('since','How the bike has felt',['Better','About the same','Worse'],{wide:true}),
      TA('sinceNote','What they’ve noticed',{ph:'Rides done, what feels better, any niggles back'})]}] : []),
    {title:'About the rider', fields:[SG('sex','Sex',['Male','Female'],{hint:'Sets the side of the saddle sizer'}), SG('style','Riding style',['Recreational','Serious recreational','Racer','Triathlete'],{wide:true}),
      N('age','Age','yrs'), N('height','Height','cm'), N('weight','Weight','kg'), T('build','Build',{ph:'e.g. slim, athletic, stocky'}), T('job','Occupation')]},
    {title:'Riding', fields:[N('rideTime','Average ride','hrs'), N('speed','Average speed','mph'), N('cadence','Cadence','rpm'), N('years','Years cycling','yrs'),
      N('daysS','Days a week (summer)','days'), N('daysW','Days a week (winter)','days'),
      CH('miles','How they get their yearly miles',['Club rides','Sportives','Solo','Commuting','Racing','Gravel','Indoor / Zwift','Triathlon'],{wide:true})]},
    {title:'Goals for today', fields:[CH('goals','Goals',['Comfort','Longer rides','Performance','Fix pain or discomfort','New bike set-up','Aero speed','Event prep'],{wide:true}), TA('goalNote','In their words')]},
    {title:'On-bike problems', custom:'body', ownFields:true, fields:[TA('problems','Describe the problems',{ph:'When it starts, which side, what helps'})]},
    {title:'Health & activity', fields:[TA('activities','Current physical activities (weekly or more)'), {t:'injgrid', k:'injgrid', label:'Injuries & special notes', hint:'broken bones, surgeries, chronic issues', wide:true},
      SG('treated','Treated by a medical professional or therapist?',['No','Yes'],{f:'FT', wide:true})]},
  ];
  case 'offbike': return [
    {title:'Feet', fields:[{t:'feetdraw', k:'footAng', label:'Foot angle standing', f:'FT', wide:true}, {t:'feet', k:'feet', label:'Size, length, width and arch', f:'FT'},
      SG('footbed','Footbed',['Stock','Trimmed','Custom']), {t:'bio', k:'bio', label:'BioDynamic 3D arch profile', f:'FT'}, T('insole','Innersole size',{f:'FT'})]},
    {title:'Lower leg', f:'FT', note:'Laser line, standing', fields:[SG('lowerLeg','Lower leg analysis',['Supination','Neutral','Pronation'],{lr:true, wide:true})]},
    {title:'Knees', f:'FT', fields:[SG('knee','Alignment standing',['Bends in','Neutral','Bows out'],{lr:true, wide:true})]},
    {title:'Hips & pelvis', fields:[SG('pelvis','Pelvis height',['Left higher','Level','Right higher'],{f:'FT'}), SG('legLen','Leg length',['Equal','Left shorter','Right shorter'],{f:'FT'}),
      N('legLenMm','Difference','mm',{f:'FT', when:() => /shorter/.test(val('legLen') || '')}), SG('ischialW','Ischial (sit-bone) width',['Narrow','Medium','Wide'],{hint:'saddle sizer, set to the rider’s side'}),
      LT('backFlex','Sacrum angle','°','back',{f:'S', hint:'back flexibility'})]},
    {title:'Selle Italia idmatch', f:'FT', note:'Saddle selection', fields:[N('hipW','Hip width','cm'), N('thigh','Thigh diameter','cm',{lr:true}),
      LT('backFlex','Back flexibility (sacrum angle)','°','back'), T('idSaddle','Selle Italia saddle selection',{ph:'Model and size from idmatch', span2:true})]},
    {title:'Posture & shoulders', fields:[SG('shFwd','Shoulders drawn forward?',['Yes','No'],{f:'FT'}), SG('shLevel','Shoulders level?',['Left higher','Level','Right higher'],{f:'FT'}),
      N('shWidth','Shoulder width','cm'), SG('elbows','At 90°, elbows touching?',['Yes','No'],{f:'FT'})]},
    {title:'Body dimensions', fields:[{t:'inseam', k:'inseam', label:'Inseam (no shoes)'}]},
    {title:'Stability', f:'FT', note:'Plank test, up to 90 seconds', fields:[{t:'timer', k:'plank', label:'Plank hold', wide:true}]},
    {title:'Range of motion', f:'FT', fields:[LT('ham','Hamstring flexibility','°','ham',{lr:true}), LT('hipR','Hip restriction','°','hip',{lr:true})]},
    {title:'Stretching & strengthening', custom:'stretch'},
  ];
  case 'onbike': return [
    // (the body measurements here are the off-bike assessment's own: the same fields, so they count once a fit)
    {title:'Starting position', custom:'start', ownFields:true,
      fields:[N('height','Height','cm'), N('inseam','Inseam','cm'), N('shWidth','Shoulder width','cm'), N('footAng','Foot angle','°',{lr:true, f:'FT'}),
        SG('ability','Ability',['Novice','Finisher','Competitor'],{f:'T'}), SG('distance','Race distance',['Ironman','Long','Sprint'],{f:'T'})]},
    {title:'Shoe set-up', fields:[CK('shoeSet',['Cleats at least 1 cm behind M1','Cleat rotation matches the off-bike foot assessment','Cleat rotation checked with the rider on the bike','Stance width adjusted for the rider'])]},
    {title:'Lower body', angles:[AN('legExt','Leg extension','°'), AN('hipTop','Hip angle, top of stroke','°'), AN('sacral','Sacral angle','°',{f:'FT'}), AN('kops','Knee over pedal spindle','cm'), AN('bmr','Body mass representation','cm')],
      fields:[SG('heel','Heel lift & pedal technique',['Even','Heel drops','Toes down']), SG('kneeTrack','Knee tracking',['Tracks in','Straight','Tracks out'],{lr:true, f:'FT'}),
        SG('latFoot','Lateral foot alignment',['Aligned','Wedge added','Spacer added'],{f:'FT'})]},
    {title:'Upper body', angles:[AN('torso','Torso angle','°'), AN('shoulder','Shoulder angle','°'), AN('elbow','Elbow angle','°')]},
    {title:'Aero position', f:'T', fields:[N('aeroHold','Holds the aero position for','min'), SG('head','Head position',['Low & tucked','Neutral','High']),
      SG('aeroFeel','How it feels',['Comfortable','Manageable','Struggling'])]},
    {title:'Other fit comments', fields:[TA('fitNotes','Notes for the rider report',{ph:'Anything the numbers don’t show'})]},
  ];
  case 'bike': return [{custom:'bike'}];
  case 'photos': return [{custom:'photos'}];
  case 'report': return [{custom:'report'}];
  }
  return [];
}

/* ---------------- state ---------------- */
let S = null;
let STUDIO_WORKSPACE = null;
const newId = () => Date.now().toString(36) + uid();
// (who's signed in: api/me, functions/_fitstudio.js; a new fit's fitter, where they're one of FITTERS)
let ME = '';
const blank = () => ({id:newId(), created:Date.now(), fit:'full', step:0, v:{date:new Date().toISOString().slice(0,10), fitter:FITTERS.find(f => f.toLowerCase() === ME.toLowerCase()) || ''}, pain:{}, photos:[], products:[], stretches:null});

/* storage: every fit kept in this browser (IndexedDB, one record a fit, photos and all); the one that's open remembered
   (localStorage). Where the browser won't keep anything (some private windows), the fit lives only as long as the page. */
const CUR = 'pr-fitting-open';
const fitStore = createFitStore({strict:!!DESKTOP, onBlocked:() => {
  $('#storage-waiting').hidden = false;
}});
const db = fitStore.db;
async function tx(mode, fn){
  const d = await db();
  // On Windows, wait for the disk write before showing Saved or acknowledging a web transfer.
  const options = DESKTOP && mode === 'readwrite' ? {durability:'strict'} : undefined;
  return new Promise((res, rej) => {
    const t = d.transaction('fits', mode, options), q = fn(t.objectStore('fits'));
    t.oncomplete = () => res(q ? q.result : undefined);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  });
}
const lsGet = k => { try { return localStorage.getItem(k); } catch(_){ return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch(_){} };
// Keep an in-memory index of fitting metadata. The storage event invalidates it across browser tabs.
const IDX = 'pr-fitting-index';
const SUMMARY_GUIDANCE = 'Add before and after measurements first, then tap again.';
const SESSION_DEFAULTS = new Set(['date', 'fitter']);
const entered = value => typeof value === 'string' ? Boolean(value.trim()) : filled(value);
const sessionEdits = values => Array.isArray(values.sessionEdits) ? values.sessionEdits : [];
function enterField(key, value){
  S.v[key] = value;
  if (SESSION_DEFAULTS.has(key) && !sessionEdits(S.v).includes(key)) S.v.sessionEdits = [...sessionEdits(S.v), key];
}
// Session defaults and navigation can change before there is a fit to save.
const blankFit = r => !r.follow && !r.dfolder && !r.djson && !r.desktopReport && !(r.photos || []).length &&
  !(r.stretches || []).length && !Object.values(r.pain || {}).some(Boolean) &&
  !(r.products || []).some(p => entered(p?.n) || entered(p?.p)) &&
  !Object.entries(r.v).some(([key, value]) => key !== 'sessionEdits' && (!SESSION_DEFAULTS.has(key) || sessionEdits(r.v).includes(key)) &&
    !(key === 'summary' && value === SUMMARY_GUIDANCE) && entered(value));
const hasPhoto = p => Boolean(p.src || p.assetId);
const summary = r => ({id:r.id, updated:r.updated || 0, fit:r.fit, follow:r.follow || null,
  _localRevision:r._localRevision, webBridge:!!r.webBridge,
  live:!!(r.liveFit || r.liveView), livePending:!!r.livePending, liveIntent:!!r.liveIntent,
  desktopArchive:!!r.desktopArchive, desktopReport:!!r.desktopReport, desktopStamp:r.desktopStamp,
  photoCopies:(r.photos || []).filter(hasPhoto).length,
  dfolder:r.dfolder || null, djson:r.djson || null, dsynced:r.dsynced || 0, pend:(r.photos || []).some(p => hasPhoto(p) && !p.drive), b:blankFit(r),
  m:Object.keys(r.v).some(k => k.endsWith('_post') && filled(r.v[k])), v:Object.fromEntries(['first','last','email','bike','date','fitter'].map(k => [k, r.v[k] || '']))});
let INDEX = null;
let indexLoad = null, indexVersion = 0;
async function scanFits(visit){
  await tx('readonly', st => {
    const request = st.openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      visit(cursor.value);
      cursor.continue();
    };
  });
}
function indexRecord(index, rec){
  if (rec.v && !rec.studioDeleted && !rec.desktopRemoved) index.set(rec.id, summary(rec));
  else index.delete(rec.id);
}
async function index(){
  if (INDEX) return INDEX;
  if (!indexLoad){
    const version = indexVersion, entries = new Map();
    const pending = scanFits(rec => indexRecord(entries,rec)).then(() => {
      if (version === indexVersion) INDEX = entries;
      return entries;
    }, () => entries).finally(() => { indexLoad = null; });
    indexLoad = {version,pending};
  }
  const {version,pending} = indexLoad, entries = await pending;
  return INDEX || (version === indexVersion ? entries : index());
}
const dbGetMeta = id => tx('readonly', st => st.get(id));
const dbGet = id => fitStore.read(id);
function indexChanged(){
  indexVersion++;
  if (!DESKTOP) lsSet(IDX, crypto.randomUUID());
}
function cacheFit(rec){
  if (INDEX) indexRecord(INDEX,rec);
  indexChanged();
  if (DESKTOP) document.dispatchEvent(new CustomEvent('fit-studio-workspace-write', {detail:studioFitSummary(rec)}));
  window.fitLive?.receipt(rec);
  return rec;
}
// Assign the fit, its attachments and its sync revision in one transaction.
async function changeStoredFit(id, change, assets, options = {}){
  const result = await fitStore.update(id, current => {
    let next = change(current);
    if (next && !options.live && current?.v){
      if (DESKTOP && current.liveFit) next = window.fitLive.nativeChange(current,next,options);
      if (!DESKTOP && window.fitLive?.isShared(id,current) && next.v &&
          liveChanges(bridgeSnapshot(current),bridgeSnapshot(next)).length){
        if (!window.fitLive.couldEdit(id)) throw new Error('This fitting is shared with view access.');
        if (window.fitLive.about(id).suggesting) next.liveSuggest = true;
      }
    }
    return next ? {...next, _localRevision:crypto.randomUUID()} : null;
  }, assets);
  return result ? cacheFit(result) : null;
}
function markStudioPending(record, current){
  const previous = current?.studioSync || record.studioSync;
  const workspace = previous?.workspace || STUDIO_WORKSPACE;
  if (!DESKTOP || !workspace || record.id === 'sample') return record;
  if (record.desktopRemoved) return {...record, studioSync:previous};
  return {...record, studioSync:{...previous, workspace, revision:previous?.revision || null, pending:true, stamp:crypto.randomUUID()}};
}
async function dbPut(rec){
  const {record, assets} = await fitStore.prepare(rec);
  return changeStoredFit(record.id, current => markStudioPending(record,current), assets);
}
const dbDel = id => fitStore.remove(id).then(r => {
  INDEX?.delete(id); indexChanged();
  if (DESKTOP) document.dispatchEvent(new CustomEvent('fit-studio-workspace-write', {detail:{id, removed:true}}));
  return r;
});

function studioFitSummary(rec){
  const v = rec.v || {};
  return {id:rec.id, sync:rec.studioSync, webFit:rec.webBridge?.id, hidden:!!rec.desktopRemoved, deleted:!!rec.studioDeleted,
    eligible:rec.id !== 'sample' && !!(rec.studioDeleted || rec.studioSync?.revision || rec.v && !blankFit(rec)),
    name:[v.first, v.last].filter(Boolean).join(' ') || 'Rider not named yet', date:v.date || ''};
}
async function studioFitEntries(){
  const entries = [], summaries = new Map(), version = indexVersion;
  await scanFits(fit => {
    entries.push(studioFitSummary(fit));
    indexRecord(summaries,fit);
  });
  if (version === indexVersion) INDEX = summaries;
  return entries;
}
function studioFitBusy(id){
  return [...photoImports].some(job => (job.editor.fork || job.editor).fit.id === id) ||
    S?.id === id && (fitHasUnsavedEdits() || timer !== null || !$('#mz').hidden || !$('#ov').hidden ||
      document.activeElement?.matches('#main :is(input, textarea, select)'));
}
async function applyStudioFit(result, expected, workspace){
  const id = result.fit.id;
  const {record, assets} = await fitStore.prepare(result.fit);
  const stored = await changeStoredFit(id, current => {
    if (workspace !== STUDIO_WORKSPACE || studioFitBusy(id) || current?.desktopRemoved ||
        current?._localRevision !== expected?._localRevision ||
        current?.studioSync?.stamp !== expected?.studioSync?.stamp || current?.updated !== expected?.updated ||
        Boolean(current) !== Boolean(expected)) return null;
    if (current?.studioSync?.workspace && current.studioSync.workspace !== workspace) return null;
    const fit = record.v ? record : current || record;
    if (current?.liveFit && (!fit.liveFit || fit.liveFit.revision < current.liveFit.revision)) return null;
    const webBridge = (fit.webBridge?.id || current?.webBridge?.id) && {...current?.webBridge,...fit.webBridge};
    return {...fit, ...(current?.livePending ? {livePending:current.livePending} : {}), ...(webBridge ? {webBridge,desktopArchive:false} : {}),
      updated:Math.max(current?.updated || 0, result.at), step:current?.step ?? 0,
      ...(fit.desktopArchive && !webBridge ? {desktopStamp:crypto.randomUUID()} : {}),
      studioDeleted:result.deleted, studioSync:{workspace, revision:result.revision, pending:false,
        at:result.at, conflicts:result.conflicts, stamp:crypto.randomUUID()}};
  }, assets,{live:true});
  if (stored && S?.id === id && !studioFitBusy(id)){
    const step = S.step;
    activateFit(stored.studioDeleted ? blankDraft() : Object.assign(blank(), upgrade(window.fitLive?.effective(stored) ?? stored), {step}), !stored.studioDeleted);
    if (!stored.studioDeleted) lsSet(CUR, id);
    renderMain(); showSaved();
  }
  return stored;
}
function blankDraft(){
  try { localStorage.removeItem(CUR); } catch(_){}
  SAVED_AT = '';
  return {...blank(), fit:'std'};
}
// The legacy example rider, saved as 'sample', is removed from this device.
async function load(){
  try { if (await dbGetMeta('sample')) await dbDel('sample'); } catch(_){}
  const id = lsGet(CUR);
  if (id && id !== 'sample'){
    try {
      const r = await dbGetMeta(id);
      if (r?.v && !r.studioDeleted && !r.desktopRemoved && !blankFit(r)){
        await window.fitLive?.linkSource(id);
        if (!window.fitLive?.about(id).restricted) return Object.assign(blank(),upgrade(window.fitLive?.effective(r) ?? r));
      }
    } catch(_){}
  }
  return blankDraft();
}
const photoRecord = ({_comp, _preview, _thumb, ...photo}) => photo;
const fitSnapshot = fit => structuredClone({...fit, photos:(fit.photos || []).map(photoRecord)});
const fitFieldsManagedByStorage = new Set(['id','created','updated','step','_localRevision','studioSync',
  'desktopArchive','desktopReport','desktopStamp','desktopMissing','desktopSourceUpdated','desktopRemoved','studioDeleted','webBridge','bridgeDecision',
  'liveFit','liveView','liveIntent','liveBaseRevision','liveRoom','livePending','liveAssets','liveSuggest',
  'dfolder','dname','dphotos','dfiles','djson','dpdf','dsynced','v','pain','photos']);
const sessionMetadata = new Set(['sessionEdits']);
function sameFitValue(a,b){
  return Object.is(a,b) || (a && b && typeof a === 'object' && typeof b === 'object' && JSON.stringify(a) === JSON.stringify(b));
}
class FitEditConflict extends Error {
  constructor(deleted = false){
    super(deleted ? 'This fit was removed on another device or tab. Export your draft to keep these changes.' :
      'Some of these fields changed in another copy of this fit. Review your edits before saving them.');
    this.deleted = deleted;
  }
}
// Apply only what changed in this editor. An overlapping change requires an explicit choice.
function mergeFitEdits(base, local, stored, useOwnEdits, onConflict){
  function value(old, edited, latest, path){
    if (sameFitValue(old,edited)) return latest;
    if (!useOwnEdits && !sameFitValue(old,latest) && !sameFitValue(edited,latest)){
      if (!onConflict) throw new FitEditConflict();
      onConflict(path,edited,latest);
      return latest;
    }
    return edited;
  }
  function fields(old, edited, latest, excluded, path = []){
    const next = {...latest};
    for (const key of new Set([...Object.keys(old), ...Object.keys(edited)])){
      if (excluded?.has(key)) continue;
      const part = value(old[key],edited[key],latest?.[key],[...path,key]);
      if (part === undefined) delete next[key];
      else next[key] = part;
    }
    return next;
  }
  const toPhotoMap = photos => new Map((photos || []).map(photo => [photo.id,photo]));
  const beforePhotos = toPhotoMap(base.photos), editedPhotos = toPhotoMap(local.photos), latestPhotos = toPhotoMap(stored.photos);
  for (const id of new Set([...beforePhotos.keys(), ...editedPhotos.keys()])){
    const old = beforePhotos.get(id), edited = editedPhotos.get(id), latest = latestPhotos.get(id);
    const path = ['photos',id];
    const next = old && edited && latest ? fields(old,edited,latest,null,path) : value(old,edited,latest,path);
    if (next) latestPhotos.set(id,next);
    else latestPhotos.delete(id);
  }
  const v = fields(base.v,local.v,stored.v,sessionMetadata,['v']);
  const touched = [...new Set([...sessionEdits(stored.v),...sessionEdits(local.v)])];
  if (touched.length) v.sessionEdits = touched;
  return {...fields(base,local,stored,fitFieldsManagedByStorage), step:local.step,
    v, pain:fields(base.pain || {},local.pain || {},stored.pain || {},null,['pain']),
    photos:[...latestPhotos.values()]};
}

let saveT = null, saving = Promise.resolve(true);
let fitEdit = null;
const fitHasUnsavedEdits = () => fitEdit && fitEdit.version !== fitEdit.saved;
function activateFit(fit, persisted){
  clearTimeout(saveT); saveT = null;
  S = fit;
  fitEdit = {fit, base:fitSnapshot(fit), persisted, version:0, saved:0, failure:null};
  SAVED_AT = persisted && fit.updated ? hhmm(new Date(fit.updated)) : '';
  syncUnloadGuard();
}
function visibleEditsChanged(before, after){
  return before.fit !== after.fit || !sameFitValue(before.v,after.v) || !sameFitValue(before.pain,after.pain) ||
    !sameFitValue(before.products,after.products) || !sameFitValue(before.stretches,after.stretches) ||
    !sameFitValue(before.photos.map(({assetId,src,...photo}) => photo),after.photos.map(({assetId,src,...photo}) => photo));
}
function refreshMergedFit(){
  const focused = document.activeElement;
  const selector = focused?.matches('[data-staff-note]') ? '[data-staff-note]' : focused?.id ? `#${CSS.escape(focused.id)}` : '';
  const selection = focused?.selectionStart != null ? [focused.selectionStart,focused.selectionEnd] : null;
  renderMain();
  const replacement = selector && $(selector,$('#main'));
  if (replacement){
    replacement.focus({preventScroll:true});
    if (selection && replacement.selectionStart != null) replacement.setSelectionRange(...selection);
  }
}
function writeNow(useOwnEdits = false){
  clearTimeout(saveT); saveT = null;
  const edit = fitEdit;
  if (!edit) return Promise.resolve(true);
  saving = saving.then(async () => {
    const local = fitSnapshot(edit.fit), version = edit.version;
    if (edit.saved === version && !edit.failure) return true;
    try {
      if (blankFit(local) && !edit.persisted){
        edit.saved = version; edit.failure = null;
        return true;
      }
      const {record, assets} = await fitStore.prepare(local);
      const {record:base} = await fitStore.prepare(edit.base);
      const stored = await changeStoredFit(local.id, current => {
        if (current?.studioDeleted || current?.desktopRemoved || current?.browserRemoved || !current && edit.persisted) throw new FitEditConflict(true);
        const next = current && !(DESKTOP && current.liveFit) && current._localRevision !== base._localRevision
          ? mergeFitEdits(base,record,current,useOwnEdits) : record;
        return markStudioPending({...next, updated:Math.max(Date.now(),(current?.updated || 0) + 1)},current);
      },assets,{base});
      const working = window.fitLive?.effective(stored) ?? stored;
      const latest = fitSnapshot(edit.fit), rebased = mergeFitEdits(local,latest,working,true);
      Object.assign(edit.fit,rebased);
      for (const key of Object.keys(edit.fit)) if (!(key in rebased)) delete edit.fit[key];
      edit.base = fitSnapshot(working);
      edit.persisted = true; edit.saved = version; edit.failure = null;
      if (fitEdit === edit){
        if (MZ) MZ.p = S.photos.find(photo => photo.id === MZ.p.id) || MZ.p;
        lsSet(CUR, local.id);
        SAVED_AT = hhmm(new Date(stored.updated));
        if (visibleEditsChanged(latest,rebased)) refreshMergedFit();
        driveSoon(local.id);
        if (!DESKTOP) document.dispatchEvent(new Event('fit-studio-saved'));
        window.fitLiveUI?.refresh();
      }
      return true;
    } catch(error){
      edit.failure = error;
      return false;
    } finally {
      if (fitEdit === edit) showSaved();
      syncUnloadGuard();
    }
  });
  return saving;
}
async function flushFitSave(useOwnEdits = false){
  const edit = fitEdit;
  while (fitEdit === edit && fitHasUnsavedEdits()){
    if (!await writeNow(useOwnEdits)) return false;
    useOwnEdits = false;
  }
  return !fitEdit?.failure;
}
async function flushWorkspaceSave(){
  do {
    await Promise.all([...photoImports].map(job => job.running));
    if (!await flushFitSave() || failedPhotoImport()) return false;
  } while (photoImports.size);
  return true;
}
function forkWebCopy(fit){
  const {desktopArchive, desktopReport, desktopStamp, desktopMissing, desktopSourceUpdated, studioSync, _localRevision, ...copy} = fit;
  return {...copy,id:newId()};
}
function save(){
  if (DESKTOP && S.desktopArchive){
    const origin = fitEdit;
    activateFit(forkWebCopy(S),false);
    origin.fork = fitEdit;
  }
  fitEdit.version++;
  clearTimeout(saveT); saveT = setTimeout(writeNow, 350);
  syncUnloadGuard();
}
function preventUnsavedClose(event){ event.preventDefault(); event.returnValue = ''; }
function syncUnloadGuard(){
  if (DESKTOP) return;
  if (fitHasUnsavedEdits() || photoImports.size) window.addEventListener('beforeunload',preventUnsavedClose);
  else window.removeEventListener('beforeunload',preventUnsavedClose);
}
document.addEventListener('visibilitychange',() => {
  if (!DESKTOP && document.hidden && fitHasUnsavedEdits()) void flushFitSave();
});
const hhmm = t => `${String(t.getHours()).padStart(2,'0')}:${String(t.getMinutes()).padStart(2,'0')}`;
let SAVED_AT = '';
// the line in the header: saved here, and where it stands with the shop's Drive (signed out there: a tap to sign in again)
function showSaved(){
  const el = $('#saved'); if (!el || !S) return;
  refreshBridgeStatus();
  const upload = failedPhotoImport(), error = fitEdit?.failure, notice = $('#fit-save-notice');
  const conflict = error instanceof FitEditConflict;
  const message = conflict ? error.message : error?.name === 'QuotaExceededError' ?
    'Storage is full. Your changes are still on this screen.' : 'The fit couldn’t be saved to this device.';
  notice.hidden = !error && !upload;
  if (error || upload){
    const rider = upload?.editor.fit.v;
    $('#fit-save-message').textContent = error ? message : `Photos for ${[rider?.first,rider?.last].filter(Boolean).join(' ') || 'a previous fit'} are waiting to save.`;
    $('[data-act="keep-fit-edits"]',notice).hidden = !conflict || error.deleted;
    el.textContent = message;
    return;
  }
  let st = '';
  if (DRIVE.on){
    if (!tokenOk()) st = ' · <button type="button" class="linkbtn" data-act="drive-connect">Reconnect Google Drive</button>';
    else if (DNET === 'off') st = ' · Drive waits for a connection';
    else if (dSyncT || DSYNC) st = ' · saving to Drive…';
    else if (DNET === 'ok') st = ' · in Drive';
    else if (DNET === 'err') st = ' · not in Drive yet';
  }
  const savedAt = SAVED_AT || (DESKTOP && Number.isFinite(S.updated) && S.updated > 0 ? hhmm(new Date(S.updated)) : '');
  el.innerHTML = DESKTOP && S.desktopArchive ? 'Web copy' : savedAt ? `Saved ${savedAt}${st}` : st.replace(/^ · /, '');
  const fb = $('#btn-fits'); if (fb) fb.classList.toggle('warn', !!(DRIVE.on && !tokenOk()));
}
async function deleteFit(id){
  const rec = await dbGetMeta(id);
  const shared = !DESKTOP && !!rec?.webBridge;
  const main = !DESKTOP && window.fitMainSync?.status();
  if (DESKTOP && rec?.liveFit){
    const access = await window.fitLive.getRoom(id);
    const state = window.fitLive.state(id);
    if (rec.livePending || !state.main || !state.connected || access?.role !== 'owner'){
      throw new Error('The fit owner can remove this fit on the connected main PC after its changes sync.');
    }
    const removed = await changeStoredFit(id,current => {
      if (current?._localRevision !== rec._localRevision) return null;
      const {journal} = liveTransition(bridgeSnapshot(current),current.liveFit,{live:{checkpoint:'Fit archived'}},
        {author:ME,role:access.role},crypto.randomUUID());
      return markStudioPending({...current,liveFit:journal,studioDeleted:true},current);
    },undefined,{live:true});
    if (!removed) throw new Error('The fitting changed. Review it before removing it.');
  } else if (DESKTOP && rec?.v && (STUDIO_WORKSPACE || rec.studioSync || rec.webBridge?.id || lsGet(bridgeMainCatalog))){
    await changeStoredFit(id,current => current?.v ? markStudioPending({...current,studioDeleted:true},current) : null);
  } else if (!DESKTOP && id !== 'sample' && (shared || rec?.browserRemoved || main?.id || main?.needsMain)){
    await changeStoredFit(id,() => ({id,browserRemoved:true}));
  } else await dbDel(id);
  // (in the Drive: its folder to the Drive's bin, now or once there's a connection)
  if (!DESKTOP && !shared && rec?.dfolder){ dDelsSet([...new Set([...dDelsGet(), rec.dfolder])]); driveSyncAll(); }
}

function downloadFile(file, name){
  const url = URL.createObjectURL(file), link = document.createElement('a');
  link.href = url; link.download = name; document.body.appendChild(link);
  link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
}
async function exportFits(button){
  const status = $('#fit-export-status');
  button.disabled = true;
  try {
    if (!await flushFitSave()) throw new Error('The latest fit is still unsaved.');
    const fits = [];
    for (const id of await tx('readonly', st => st.getAllKeys())){
      if (id === 'sample') continue;
      const fit = await dbGet(id);
      if (fit?.v && !fit.studioDeleted && !fit.desktopRemoved && !blankFit(fit)) fits.push(portableFit(fit));
    }
    if (!fits.length){ status.textContent = 'There are no saved fits to export on this device.'; return; }
    const backup = JSON.stringify({format:'pedal-revolution-fits', version:1, fits});
    downloadFile(new Blob([backup], {type:'application/json'}), `Precision Fit Studio - ${new Date().toISOString().slice(0, 10)}.json`);
    status.textContent = 'The backup includes the fits and photos stored on this device.';
  } catch(e){
    status.textContent = e.message || 'The backup couldn’t be prepared.';
  } finally { button.disabled = false; }
}
const portableFit = ({_localRevision, ...fit}) => fit;
async function exportFitDraft(button){
  const upload = fitEdit.failure ? null : failedPhotoImport();
  const snapshot = fitSnapshot(upload ? (upload.editor.fork || upload.editor).fit : S);
  if (upload) snapshot.photos = taggedPhotos(snapshot,upload.photos,upload.slotTag);
  button.disabled = true;
  try {
    const fit = portableFit(await fitStore.materialize(snapshot));
    fit.updated = Date.now();
    const json = JSON.stringify({format:'pedal-revolution-fits',version:1,fits:[fit]});
    downloadFile(new Blob([json],{type:'application/json'}),`Precision Fit Studio - draft ${snapshot.id}.json`);
  } catch(error){
    $('#fit-save-message').textContent = error.message || 'The draft could not be exported.';
  } finally { button.disabled = false; }
}

async function saveReportToFit(id, report, expectedUpdated){
  const {record, assets} = await fitStore.prepare({desktopReport:report});
  const stored = await changeStoredFit(id,current => {
    if (!current?.v || current.studioDeleted || current.desktopRemoved || current.desktopArchive ||
        expectedUpdated !== undefined && (current.updated || 0) !== expectedUpdated) return null;
    return markStudioPending({...current, desktopReport:record.desktopReport},current);
  },assets);
  if (!stored) return false;
  if (S?.id === id){ S.desktopReport = stored.desktopReport; fitEdit.base.desktopReport = stored.desktopReport; }
  if (!DESKTOP) document.dispatchEvent(new Event('fit-studio-saved'));
  return true;
}
async function downloadFitReport(){
  const report = S.desktopReport;
  if (!report) return;
  const file = report.assetId ? await fitStore.asset(report.assetId) : report.bytes && new Blob([report.bytes],{type:'application/pdf'});
  if (file) downloadFile(file,report.name);
}

/* ---------------- the shop's Google Drive ----------------
   Connected (Fits: Connect Google Drive, signed in with the shop's Google account in Google's own window), each fit is
   kept in the shop's Drive as well as here: a folder "Pedal Revolution – Fits", in it a folder for each fit (date · rider
   · fit) holding fit.json (what the app reopens), a photos folder, and the client's report as a PDF once it's made. Sent
   straight from this device to Google: nothing passes through georgefarrowgreen.com. The app can only see the files it
   made itself (Google's drive.file permission). Every device signed in to the same Google account has every fit; the
   newer copy of a fit wins; a fit deleted goes to the Drive's bin. Google's sign-in lasts an hour; after that a tap signs
   in again (no password, as a rule). The app's Google client ID comes from api/me (FITTING_GOOGLE_CLIENT_ID). */
const GDAPI = 'https://www.googleapis.com/', GSCOPE = 'https://www.googleapis.com/auth/drive.file', GSI = 'https://accounts.google.com/gsi/client';
const ROOT_NAME = 'Pedal Revolution – Fits', FOLDER = 'application/vnd.google-apps.folder';
const DKEY = 'pr-fitting-drive', DDELS = 'pr-fitting-drive-bin', TKEY = 'pr-fitting-gtoken';
let GCLIENT = '', GFIXED = false, GEDIT = false;   // the shop's Google client ID (none: Drive isn't set up); set on the server; being changed
let DRIVE = (() => { try { return JSON.parse(lsGet(DKEY) || 'null') || {}; } catch(_){ return {}; } })();   // {on, email, root}
const keepDrive = () => lsSet(DKEY, JSON.stringify(DRIVE));
let TOKEN = (() => { try { const t = JSON.parse(sessionStorage.getItem(TKEY) || 'null'); return t && t.exp > Date.now() ? t : null; } catch(_){ return null; } })();
const tokenOk = () => !!(TOKEN && TOKEN.exp > Date.now());
let DNET = '', TC = null, dSyncT = null, DSYNC = null, DLAST = '';   // DNET: how the last call to the Drive went (ok, off, err)
const dDelsGet = () => { try { return JSON.parse(lsGet(DDELS) || '[]'); } catch(_){ return []; } };
const dDelsSet = a => lsSet(DDELS, JSON.stringify(a));
const gsiReady = () => !!(window.google && google.accounts && google.accounts.oauth2);
const loadGsi = () => GCLIENT ? loadScript(GSI).catch(() => {}) : Promise.resolve();
// (Google's window opens only from a tap, as browsers allow: its script is loaded beforehand)
function driveConnect(){
  if (!GCLIENT) return;
  if (!gsiReady()){ DNET = 'loading'; renderDriveCard(); loadGsi().then(() => { DNET = ''; renderDriveCard(); }); return; }
  if (!TC) TC = google.accounts.oauth2.initTokenClient({client_id:GCLIENT, scope:GSCOPE, callback:onToken,
    error_callback:() => { renderDriveCard(); showSaved(); }});
  TC.requestAccessToken(DRIVE.on ? {prompt:'', login_hint:DRIVE.email || undefined} : {prompt:'consent'});
}
async function onToken(r){
  const granted = r && r.access_token && (!google.accounts.oauth2.hasGrantedAllScopes || google.accounts.oauth2.hasGrantedAllScopes(r, GSCOPE));
  if (!granted){ DNET = r && r.access_token ? 'scope' : 'err'; renderDriveCard(); showSaved(); return; }
  TOKEN = {t:r.access_token, exp:Date.now() + (Number(r.expires_in) || 3600) * 1000 - 120000};
  try { sessionStorage.setItem(TKEY, JSON.stringify(TOKEN)); } catch(_){}
  try {
    const a = await (await gd('drive/v3/about?fields=user(emailAddress)')).json(), email = (a.user && a.user.emailAddress) || '';
    if (DRIVE.email && email && email !== DRIVE.email) DRIVE = {};   // (another Google account: its own folder)
    DRIVE.on = true; DRIVE.email = email; keepDrive();
    await ensureRoot();
  } catch(_){ DRIVE.on = true; keepDrive(); }
  renderDriveCard(); showSaved();
  await driveSyncAll(); if (!$('#fits').hidden){ await listFits(); renderFits(); }
  if (S && STEPS[S.step].id === 'photos') loadFitPhotos();
}
function driveOff(){
  try { if (TOKEN && gsiReady()) google.accounts.oauth2.revoke(TOKEN.t, () => {}); } catch(_){}
  TOKEN = null; DRIVE = {}; keepDrive(); DNET = ''; try { sessionStorage.removeItem(TKEY); } catch(_){}
  renderDriveCard(); showSaved(); listFits().then(renderFits);
}
async function gd(path, o = {}){
  if (!tokenOk()) throw new Error('Google Drive: sign in again');
  let r;
  try { r = await fetch(path.startsWith('https:') ? path : GDAPI + path, {...o, cache:'no-store', headers:{...(o.headers || {}), Authorization:'Bearer ' + TOKEN.t}}); }
  catch(e){ DNET = 'off'; throw e; }
  if (r.status === 401){ TOKEN = null; throw new Error('Google Drive: sign in again'); }
  if (r.status === 404){ const e = new Error('Google Drive: not there'); e.gone = true; throw e; }
  if (!r.ok){ DNET = r.status >= 500 || r.status === 429 || r.status === 403 ? 'off' : 'err'; throw new Error('Google Drive ' + r.status); }
  DNET = 'ok'; return r;
}
const gjson = (path, method, body) => gd(path, {method, headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)}).then(r => r.json());
async function gup(meta, blob, id){
  const fd = new FormData();
  fd.append('metadata', new Blob([JSON.stringify(meta)], {type:'application/json'})); fd.append('file', blob);
  return (await gd(`upload/drive/v3/files${id ? '/' + id : ''}?uploadType=multipart&fields=id`, {method:id ? 'PATCH' : 'POST', body:fd})).json();
}
async function gfind(query){
  const out = []; let page = '';
  do {
    const j = await (await gd(`drive/v3/files?q=${encodeURIComponent(query)}&fields=nextPageToken,files(id,appProperties)&pageSize=1000&spaces=drive${page ? '&pageToken=' + page : ''}`)).json();
    out.push(...(j.files || [])); page = j.nextPageToken || '';
  } while (page);
  return out;
}
async function ensureRoot(){
  if (DRIVE.root) return DRIVE.root;
  const f = await gfind(`appProperties has { key='pfKind' and value='root' } and trashed = false`);
  DRIVE.root = f.length ? f[0].id : (await gjson('drive/v3/files?fields=id', 'POST', {name:ROOT_NAME, mimeType:FOLDER, appProperties:{pfKind:'root'}})).id;
  keepDrive(); return DRIVE.root;
}
const fitFolderName = r => [r.v.date || 'No date', [r.v.first, r.v.last].filter(Boolean).join(' ') || 'Rider not named',
  ((FITS[r.fit] || {}).name || 'Fit') + (r.follow ? ' follow-up' : '')].join(' · ');
const dataToBlob = src => { const i = src.indexOf(','), type = (/^data:([^;,]+)/.exec(src) || [])[1] || 'image/jpeg', bin = atob(src.slice(i + 1)), u = new Uint8Array(bin.length);
  for (let j = 0; j < bin.length; j++) u[j] = bin.charCodeAt(j); return new Blob([u], {type}); };
const blobToData = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(b); });
// what goes in fit.json: the fit, its photos without their pictures (those are files of their own)
const cloudCopy = rec => {
  const {dsynced,_localRevision,liveFit,liveView,liveIntent,liveBaseRevision,liveRoom,liveAssets,livePending,...copy} = rec;
  copy.photos = (rec.photos || []).map(({src, assetId, ...photo}) => photoRecord(photo));
  return copy;
};
const DIDS = ['dfolder', 'dname', 'dphotos', 'djson', 'dfiles', 'dpdf'];
const unDrive = r => { for (const k of DIDS) r[k] = null; r.dfiles = {}; r.dsynced = 0; for (const p of r.photos || []) p.drive = null; };
// (the Drive's file ids, noted on the copy here and on the open fit, so nothing is sent twice; `synced`: sent as it stood then)
async function keepDriveIds(rec, synced){
  const ids = Object.fromEntries(DIDS.map(k => [k, rec[k]])), pd = new Map((rec.photos || []).map(p => [p.id, p.drive]));
  const mark = r => {
    Object.assign(r,ids);
    for (const p of r.photos || []) if (pd.has(p.id)) p.drive = pd.get(p.id);
    if (synced && r.updated === synced) r.dsynced = synced;
    return r;
  };
  try {
    const saved = await changeStoredFit(rec.id,current => current?.v && !current.studioDeleted && !current.desktopRemoved ? mark(current) : null);
    if (saved && S?.id === rec.id){ mark(S); mark(fitEdit.base); }
  } catch(_){}
}
// one fit to the Drive: its folder (named again if the rider's name changed), each photo it hasn't got, then fit.json
async function drivePush(rec, again){
  if (window.fitLive?.isShared(rec.id,rec)) return;
  try {
    const root = await ensureRoot(), name = fitFolderName(rec);
    if (!rec.dfolder){ rec.dfolder = (await gjson('drive/v3/files?fields=id', 'POST', {name, mimeType:FOLDER, parents:[root], appProperties:{pfKind:'fitdir', pfFit:rec.id}})).id; rec.dname = name; }
    else if (rec.dname !== name){ await gjson(`drive/v3/files/${rec.dfolder}?fields=id`, 'PATCH', {name}); rec.dname = name; }
    rec.dfiles = rec.dfiles || {};
    for (const p of rec.photos || []) if (hasPhoto(p) && !p.drive){
      const source = await photoBody(p);
      if (!source) throw new Error('The photo could not be read from this device.');
      if (!rec.dphotos) rec.dphotos = (await gjson('drive/v3/files?fields=id', 'POST', {name:'photos', mimeType:FOLDER, parents:[rec.dfolder], appProperties:{pfKind:'photodir', pfFit:rec.id}})).id;
      p.drive = (await gup({name:`${p.tag} [${p.id}].jpg`, parents:[rec.dphotos], appProperties:{pfKind:'photo', pfFit:rec.id, pfPhoto:p.id}},
        source instanceof Blob ? source : dataToBlob(source))).id;
      rec.dfiles[p.id] = p.drive;
    }
    // (a photo taken out of the fit: its file to the bin)
    for (const [pid, fid] of Object.entries(rec.dfiles)) if (!(rec.photos || []).some(p => p.id === pid)){
      await gjson(`drive/v3/files/${fid}?fields=id`, 'PATCH', {trashed:true}).catch(() => {}); delete rec.dfiles[pid]; }
    const meta = {name:'fit.json', appProperties:{pfKind:'fit', pfFit:rec.id, pfUpd:String(rec.updated || 0)}};
    rec.djson = (await gup(rec.djson ? meta : {...meta, parents:[rec.dfolder]}, new Blob([JSON.stringify(cloudCopy(rec))], {type:'application/json'}), rec.djson)).id;
  } catch(e){
    // (its folder or file gone from the Drive, or another account's: made afresh, once)
    if (e.gone && !again){ unDrive(rec); return drivePush(rec, true); }
    await keepDriveIds(rec); throw e;
  }
  await keepDriveIds(rec, rec.updated);
}
// one fit from the Drive: kept here, with any of its photos already here
async function drivePull(fileId,id){
  const expected = await dbGetMeta(id);
  if (window.fitLive?.isShared(id,expected)) return null;
  const fit = await (await gd(`drive/v3/files/${fileId}?alt=media`)).json();
  if (fit?.id !== id || !fit.v) return null;
  return changeStoredFit(id,current => {
    if (busyHere(id) || current?._localRevision !== expected?._localRevision || Boolean(current) !== Boolean(expected) ||
        current?.studioDeleted || current?.desktopRemoved || current?.browserRemoved || current?.updated >= fit.updated ||
        window.fitLive?.isShared(id,current)) return null;
    const had = new Map((current?.photos || []).map(photo => [photo.id,photo]));
    const photos = (fit.photos || []).map(({src,assetId,...photo}) => {
      const cached = had.get(photo.id);
      return cached?.assetId ? {...photo,assetId:cached.assetId} : {...photo,src:cached?.src || ''};
    });
    return {...fit, photos, djson:fileId, dsynced:fit.updated};
  });
}
// a fit's photos that are in the Drive but not on this device yet, brought down (and kept here)
async function hydrate(rec){
  const want = (rec.photos || []).filter(p => !hasPhoto(p) && p.drive);
  if (!want.length || !DRIVE.on || !tokenOk()) return 0;
  const photos = [];
  for (const p of want){
    try { photos.push({...p,src:await (await gd(`drive/v3/files/${p.drive}?alt=media`)).blob()}); }
    catch(_) { break; }
  }
  if (!photos.length) return 0;
  const {record, assets} = await fitStore.prepare({photos});
  const downloaded = new Map(record.photos.map(p => [p.id,p]));
  try {
    const stored = await changeStoredFit(rec.id,current => {
      if (!current?.v || current.studioDeleted || current.desktopRemoved) return null;
      const photos = (current.photos || []).map(photo => {
        const local = downloaded.get(photo.id);
        return local && local.drive === photo.drive && !hasPhoto(photo) ? {...photo,assetId:local.assetId} : photo;
      });
      return {...current,photos};
    },assets);
    if (!stored) return 0;
    const saved = new Map(stored.photos.map(photo => [photo.id,photo]));
    const fill = fit => {
      for (const p of fit.photos || []){
        const existing = saved.get(p.id);
        if (!hasPhoto(p) && existing?.assetId && p.drive === existing.drive) p.assetId = existing.assetId;
      }
    };
    fill(rec);
    if (S?.id === rec.id){ fill(S); fill(fitEdit.base); }
    return photos.length;
  } catch(_) { return 0; }
}
const loadingPhotos = new WeakSet();
function loadFitPhotos(){
  const fit = S;
  if (!fit || loadingPhotos.has(fit) || !DRIVE.on || !tokenOk() || !fit.photos.some(p => p.drive && !hasPhoto(p))) return;
  loadingPhotos.add(fit);
  void hydrate(fit).then(count => {
    if (count && S === fit && STEPS[S.step].id === 'photos') renderMain();
  }).catch(() => {}).finally(() => loadingPhotos.delete(fit));
}
// (gone from the Drive: its fit.json in the bin, or not there at all)
async function goneFromDrive(l){
  if (!l.djson) return false;
  try { return !!(await (await gd(`drive/v3/files/${l.djson}?fields=trashed`)).json()).trashed; } catch(e){ return !!e.gone; }
}
const busyHere = id => studioFitBusy(id);
const drivePending = new Set();
function driveSoon(id = S?.id){
  if (!DRIVE.on || !id) return;
  drivePending.add(id);
  clearTimeout(dSyncT);
  dSyncT = setTimeout(async () => {
    dSyncT = null;
    const ids = [...drivePending]; drivePending.clear();
    for (const fitId of ids) await driveSyncOne(fitId);
  },2500);
}
async function driveRun(fn){
  while (DSYNC) await DSYNC.catch(() => {});
  DSYNC = fn(); showSaved();
  try { return await DSYNC; } catch(_){ return 0; } finally { DSYNC = null; showSaved(); renderDriveCard(); }
}
const driveSyncOne = id => (!DRIVE.on || !tokenOk()) ? showSaved() : driveRun(async () => {
  const rec = await dbGetMeta(id);
  if (rec && rec.v && !blankFit(rec) && (!(rec.dsynced >= rec.updated) || (rec.photos || []).some(p => hasPhoto(p) && !p.drive))) await drivePush(rec);
  DLAST = hhmm(new Date());
});
// everything: fits deleted here to the bin, each fit the Drive has newer brought here, each one here it hasn't got sent
const driveSyncAll = () => (!DRIVE.on || !tokenOk()) ? (showSaved(), renderDriveCard(), Promise.resolve(0)) : driveRun(async () => {
  let got = 0;
  for (const fid of dDelsGet()){
    try { await gjson(`drive/v3/files/${fid}?fields=id`, 'PATCH', {trashed:true}); } catch(e){ if (!e.gone) throw e; }
    dDelsSet(dDelsGet().filter(x => x !== fid));
  }
  await ensureRoot();
  const remote = new Map();
  for (const f of await gfind(`appProperties has { key='pfKind' and value='fit' } and trashed = false`)){
    const a = f.appProperties || {}, upd = Number(a.pfUpd) || 0, was = remote.get(a.pfFit);
    if (a.pfFit && (!was || was.upd < upd)) remote.set(a.pfFit, {file:f.id, upd});
  }
  const IX = await index();
  for (const [id, x] of remote){
    const l = IX.get(id);
    if ((l && l.updated >= x.upd) || busyHere(id)) continue;
    const fit = await drivePull(x.file,id); if (!fit) continue; got++;
    if (S?.id === id && !busyHere(id)){
      activateFit(Object.assign(blank(),upgrade(fit),{step:S.step}),true);
      renderMain(); showSaved();
    }
  }
  for (const l of [...IX.values()]){
    if (l.live || window.fitLive?.isShared(l.id)) continue;
    const x = remote.get(l.id), changed = !(l.dsynced >= l.updated);
    if (!x && l.dfolder){
      // in the Drive before, not now: deleted on another device (or in the Drive). Changed here since: kept, and sent again
      if (!await goneFromDrive(l)) { if (changed || l.pend){ const rec = await dbGetMeta(l.id); if (rec && rec.v) await drivePush(rec); } continue; }
      if (changed){ const rec = await dbGetMeta(l.id); if (rec && rec.v){ unDrive(rec); await drivePush(rec); } }
      else if (!(S && S.id === l.id)){ await dbDel(l.id).catch(() => {}); got++; }
      continue;
    }
    if ((changed || l.pend) && !l.b){ const rec = await dbGetMeta(l.id); if (rec && rec.v && !blankFit(rec)) await drivePush(rec); }
  }
  DLAST = hhmm(new Date());
  return got;
});
// the client's report, kept in the fit's folder (the same file again each time it's made)
async function drivePDF(file, fitId, expectedUpdated){
  const account = DRIVE;
  if (!account.on || !tokenOk()) return false;
  return driveRun(async () => {
    if (account !== DRIVE || !tokenOk()) return false;
    let rec = await dbGetMeta(fitId);
    if (!rec?.v || rec.studioDeleted || rec.desktopRemoved || (rec.updated || 0) !== expectedUpdated) return false;
    if (!rec.dfolder || !(rec.dsynced >= rec.updated)) { await drivePush(rec); rec = await dbGetMeta(fitId); }
    if (account !== DRIVE || !rec?.dfolder || rec.studioDeleted || rec.desktopRemoved || (rec.updated || 0) !== expectedUpdated) return false;
    const meta = {name:file.name, appProperties:{pfKind:'report', pfFit:rec.id}};
    try { rec.dpdf = (await gup(rec.dpdf ? meta : {...meta, parents:[rec.dfolder]}, file, rec.dpdf)).id; }
    catch(e){ if (!e.gone) throw e; rec.dpdf = (await gup({...meta, parents:[rec.dfolder]}, file)).id; }
    const saved = await changeStoredFit(fitId, current => {
      if (account !== DRIVE || !current || current.dfolder !== rec.dfolder || current.studioDeleted || current.desktopRemoved ||
          (current.updated || 0) !== expectedUpdated) return null;
      return {...current, dpdf:rec.dpdf};
    });
    if (saved && S?.id === fitId && S.dfolder === rec.dfolder) S.dpdf = rec.dpdf;
    DLAST = hhmm(new Date());
    return Boolean(saved);
  });
}
const ICON_CLOUD = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 8a4 4 0 0 1 0 8"/><path d="M12 12v8"/><path d="m9 15 3-3 3 3"/></svg>';
function driveCardHTML(){
  const card = (cls, title, sub, btns, foot = '') => `<div class="gd${cls}"><span class="ic">${ICON_CLOUD}</span><span class="tx"><b>${title}</b><span>${sub}</span></span>${btns}${foot}</div>`;
  if (!GCLIENT || GEDIT) return `<details class="drive-setup"${GEDIT ? ' open' : ''}>
      <summary>${ICON_CLOUD}${GCLIENT ? 'Change the Google Client ID' : 'Set up Google Drive'}</summary>
      <div class="gd"><span class="tx"><span>Enter the shop’s Google Client ID once to enable Google Drive on all devices.</span></span>
      <div class="gd-id"><input type="text" id="gd-id" value="${esc(GCLIENT)}" placeholder="123456789012-abc….apps.googleusercontent.com" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Google Client ID">
        <button type="button" class="btn dark" data-act="gd-id-save">Save</button>${GEDIT ? '<button type="button" class="btn ghost" data-act="gd-id-cancel">Cancel</button>' : ''}</div>
      <div id="gd-id-msg"></div>
      <details class="gd-how"><summary>Where to get a Client ID</summary><ol>
        <li>Signed in as the shop’s Google account, go to console.cloud.google.com and create a project, e.g. “Pedal Revolution Fit Studio”.</li>
        <li>APIs &amp; Services → Library → Google Drive API → Enable.</li>
        <li>Google Auth Platform (OAuth consent screen) → Get started: app name, the shop’s email, audience External. Then Audience → Test users → add the shop’s Google address.</li>
        <li>Clients → Create client → Web application. Authorised JavaScript origins: <b>${esc(location.origin)}</b>. Create, and copy the Client ID.</li></ol></details></div></details>`;
  if (!DRIVE.on) return card('', 'Google Drive: not connected',
    DNET === 'scope' ? 'Google wasn’t given leave to keep the app’s files. Connect again and allow it.' : 'Keep every fit in the shop’s Google Drive, photos and reports too, on every iPad and the Mac. Sign in once with the shop’s Google account.',
    `<button type="button" class="btn dark" data-act="drive-connect"${DNET === 'loading' ? ' disabled' : ''}>${DNET === 'loading' ? 'One moment…' : 'Connect Google Drive'}</button>`,
    GFIXED ? '' : `<p class="gd-cid">Google Client ID …${esc(GCLIENT.split('.')[0].slice(-6))} · <button type="button" class="linkbtn" data-act="gd-id-edit">Change</button></p>`);
  const live = tokenOk(), where = `${esc(DRIVE.email || 'The shop’s Google account')} · folder “${ROOT_NAME}”`;
  return card(live ? ' on' : ' warn', live ? 'Google Drive: connected' : 'Google Drive: signed out',
    live ? `${where}${DSYNC ? ' · saving…' : DNET === 'off' ? ' · waiting for a connection' : DLAST ? ' · up to date ' + DLAST : ''}` : `${where} · Google’s sign-in lasts an hour: reconnect to carry on saving there.`,
    `${live && DRIVE.root ? `<a class="btn" href="https://drive.google.com/drive/folders/${encodeURIComponent(DRIVE.root)}" target="_blank" rel="noopener">Open folder</a>` : ''}${live ? '' : '<button type="button" class="btn dark" data-act="drive-connect">Reconnect</button>'}<button type="button" class="btn ghost" data-act="drive-off">Disconnect</button>`);
}
function refreshFitStorageNote(){
  const main = window.fitMainSync?.status()?.id;
  const title = DRIVE.on || main ? 'Fits' : 'Fits on this device';
  const note = main ? 'Saved fits sync with the main PC. Remove a shared fit to hide it in this browser.'
    : DRIVE.on ? 'Fits are saved here and in the shop’s Google Drive. Deleted Drive fits stay in the bin for 30 days.'
      : 'Fits are saved in this browser.';
  const heading = $('#fits .ttl'), storage = $('#fits-note');
  if (heading.textContent !== title) heading.textContent = title;
  if (storage.textContent !== note) storage.textContent = note;
}
function renderDriveCard(){
  if (DESKTOP) return document.dispatchEvent(new Event('fit-desktop-library'));
  const c = $('#drive-card'); if (c) c.innerHTML = driveCardHTML();
  refreshFitStorageNote();
}
let fitNavigation = 0;
async function canLeaveFit(){
  if (await flushFitSave()) return true;
  $('#fits').hidden = true;
  requestAnimationFrame(() => $('[data-act="retry-fit-save"]')?.focus({preventScroll:true}));
  return false;
}
async function openFit(rec){
  const request = ++fitNavigation;
  if (!rec?.v || rec.studioDeleted || rec.desktopRemoved || window.fitLive?.about(rec.id).restricted || !await canLeaveFit()) return;
  const latest = await dbGetMeta(rec.id);
  if (!latest?.v || latest.studioDeleted || latest.desktopRemoved || request !== fitNavigation) return;
  if (fitHasUnsavedEdits() && !await canLeaveFit()) return;
  if (request !== fitNavigation) return;
  activateFit(Object.assign(blank(),upgrade(window.fitLive?.effective(latest) ?? latest)),true);
  void window.fitLive?.linkSource(latest.id).then(() => window.fitLiveUI?.refresh()).catch(() => {});
  lsSet(CUR, S.id); $('#fits').hidden = true; renderMain(); window.scrollTo(0, 0); showSaved();
}
async function newFit(){
  const request = ++fitNavigation;
  if (!await canLeaveFit() || request !== fitNavigation) return;
  activateFit(blankDraft(),false);
  $('#fits').hidden = true; renderMain(); showSaved(); window.scrollTo(0, 0);
}

/* a follow-up: a new fit for the same rider and bike, starting where the last one finished. Everything the rider
   told us and every body measurement comes across to update; the bike's and the angles' After values become this
   visit's Before; the After photos become its Before photos; the plan carries on. Its own date, notes and summary. */
const FRESH = new Set(['date', 'sessionEdits', 'summary', 'fitNotes', 'since', 'sinceNote',
  STAFF_NOTE, ...LEGACY_STAFF_NOTES.map(({key}) => key)]);
async function startFollowUp(prev){
  const request = ++fitNavigation;
  if (!prev || window.fitLive && !window.fitLive.couldEdit(prev.id) || !await canLeaveFit()) return;
  prev = await dbGetMeta(prev.id);
  if (!prev?.v || prev.studioDeleted || prev.desktopRemoved) return;
  await hydrate(prev);
  if (request !== fitNavigation || !await canLeaveFit()) return;
  const S2 = blank(), v = {};
  for (const [k, x] of Object.entries(prev.v || {})){
    if (FRESH.has(k) || k.endsWith('_pre') || k === 'fitter') continue;
    if (k.endsWith('_post')){ v[k.slice(0, -5) + '_pre'] = x; continue; }
    v[k] = x;
  }
  for (const [k, x] of Object.entries(prev.v || {})) if (k.endsWith('_pre') && !filled(v[k])) v[k] = x;   // (where nothing was changed)
  S2.fit = prev.fit; S2.v = Object.assign(S2.v, v); S2.pain = {...(prev.pain || {})}; S2.step = 1;
  S2.follow = {of:prev.id, date:prev.v.date || '', fitter:prev.v.fitter || ''};
  S2.photos = (upgrade(prev).photos || []).filter(p => hasPhoto(p) && /^After · (right side|left side|front)$/.test(p.tag))
    .map(p => ({...p, id:uid(), tag:p.tag.replace('After', 'Before'), cap:p.cap ? `At the last fit: ${p.cap}` : 'At the last fit', _comp:undefined, drive:null}));
  activateFit(S2,false); save();
  $('#fits').hidden = true; renderMain(); window.scrollTo(0, 0);
  await flushFitSave();
}
const dayTxt = (d, o = {day:'numeric', month:'short'}) => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-GB', o) : '';
/* the fits on this device */
let FITLIST = [];
const listFits = async () => { FITLIST = [...(await index()).values()].filter(f => !f.b).sort((a, b) => (b.updated || 0) - (a.updated || 0)); };
const FITS_PER_PAGE = 24;
const lastFitsPage = count => Math.max(0, Math.ceil(count / FITS_PER_PAGE) - 1);
const fitListDate = new Intl.DateTimeFormat('en-GB', {day:'numeric', month:'short', year:'numeric'});
const followUpDate = new Intl.DateTimeFormat('en-GB', {day:'numeric', month:'short'});
let fitLibraryIndex;
function fitListEntries(){
  const now = Date.now();
  if (fitLibraryIndex?.source === FITLIST && now < fitLibraryIndex.nextDue) return fitLibraryIndex.entries;
  const followed = new Map();
  for (const fit of FITLIST){
    if (!fit.follow) continue;
    const {of} = fit.follow, date = fit.v.date || '';
    if (!followed.has(of) || date > followed.get(of)) followed.set(of, date);
  }
  let nextDue = Infinity;
  const entries = FITLIST.map(fit => {
    const {v} = fit;
    const name = [v.first, v.last].filter(Boolean).join(' ') || 'Rider not named yet';
    const type = FITS[fit.fit]?.name || '';
    const timestamp = Date.parse(`${v.date}T12:00:00`);
    const date = Number.isFinite(timestamp) ? fitListDate.format(timestamp) : '';
    const search = [name, v.bike, v.email, type, v.fitter, date].filter(Boolean).join(' ').toLowerCase();
    let state = null;
    if (followed.has(fit.id)){
      const done = Date.parse(`${followed.get(fit.id)}T12:00:00`);
      state = {cls:'g', txt:Number.isFinite(done) ? `Followed up ${followUpDate.format(done)}` : 'Followed up'};
    } else if (!fit.follow && fit.fit !== 'std' && Number.isFinite(timestamp)){
      // Full and TT fits are due eight weeks after the visit, including across DST.
      const due = new Date(timestamp);
      due.setDate(due.getDate() + 56);
      const over = due.getTime() <= now;
      if (!over) nextDue = Math.min(nextDue, due.getTime());
      state = {cls:over ? 'r' : 'y', txt:`${over ? 'Follow-up overdue since' : 'Follow-up due'} ${followUpDate.format(due)}`};
    }
    return {fit, name, type, date, timestamp, search, state};
  });
  fitLibraryIndex = {source:FITLIST, nextDue, entries};
  return entries;
}
function makeFitsPager(list, move){
  const pager = document.createElement('nav');
  pager.className = 'fits-pages';
  pager.setAttribute('aria-label', 'Fits pages');
  pager.innerHTML = `<button class="btn sm" type="button" data-page-step="-1" aria-controls="fitlist">Previous</button>
    <span role="status"></span>
    <button class="btn sm" type="button" data-page-step="1" aria-controls="fitlist">Next</button>`;
  list.after(pager);
  const [previous, next] = $$('button', pager), range = $('[role="status"]', pager);
  pager.addEventListener('click', e => {
    const button = e.target.closest('[data-page-step]');
    if (!button || button.disabled) return;
    move(Number(button.dataset.pageStep));
  });
  return (page, count) => {
    const active = document.activeElement;
    const lastPage = lastFitsPage(count);
    if (!lastPage && pager.contains(active)) $('#fits-q').focus({preventScroll:true});
    pager.hidden = lastPage === 0;
    if (pager.hidden) return;
    previous.disabled = page === 0;
    next.disabled = page === lastPage;
    if (active === previous && previous.disabled) next.focus({preventScroll:true});
    if (active === next && next.disabled) previous.focus({preventScroll:true});
    const start = page * FITS_PER_PAGE;
    const label = `${start + 1}–${Math.min(count, start + FITS_PER_PAGE)} of ${count}`;
    if (range.textContent !== label) range.textContent = label;
  };
}
async function openFits(){
  if (!await canLeaveFit()) return;
  await listFits(); $('#fits-q').value = ''; renderFits(); renderDriveCard(); $('#fits').hidden = false;
  loadGsi().then(renderDriveCard);
  if (DRIVE.on && tokenOk()){ await driveSyncAll(); await listFits(); if (!$('#fits').hidden) renderFits(); }
}
/* a rider fitted here before (by their email, or their first and last name): their fits, newest first. Offered on a new
   fit's Rider section: start it as a follow-up to the last one, or bring across what doesn't change between visits. */
function pastFits(){
  if (!INDEX || !S || S.follow) return [];
  const lc = x => String(x || '').trim().toLowerCase(), f = lc(S.v.first), l = lc(S.v.last), e = lc(S.v.email);
  if (!e.includes('@') && !(f && l)) return [];
  return [...INDEX.values()].filter(x => x.id !== S.id && ((e.includes('@') && lc(x.v.email) === e) || (f && l && lc(x.v.first) === f && lc(x.v.last) === l)))
    .sort((a, b) => (b.m ? 1 : 0) - (a.m ? 1 : 0) || (b.v.date || '').localeCompare(a.v.date || '') || (b.updated || 0) - (a.updated || 0));
}
// (a fit with nothing measured yet can become a follow-up; one with work in it can only take the rider's details)
const fresh = () => !Object.keys(S.v).some(k => /_(pre|post)$/.test(k) && filled(S.v[k])) && !S.photos.length;
function historyHTML(){
  const past = pastFits(); if (!past.length || S.histNo === past[0].id) return '';
  const p = past[0], name = [p.v.first, p.v.last].filter(Boolean).join(' ') || 'This rider';
  const used = S.histUsed === p.id;
  return `<div class="hist"><div class="hist-t"><b>${esc(name)} has been fitted here before</b>
    <span>${esc([FITS[p.fit] ? FITS[p.fit].name : '', dayTxt(p.v.date, {day:'numeric', month:'short', year:'numeric'}), p.v.bike, p.v.fitter && 'with ' + p.v.fitter].filter(Boolean).join(' · '))}${past.length > 1 ? ` · and ${past.length - 1} more` : ''}</span>
    ${used ? '<span class="hist-ok">Their details are filled in. Check them with the rider.</span>' : ''}</div>
    <div class="hist-a">${fresh() ? `<button type="button" class="btn sm dark" data-act="hist-follow" data-id="${esc(p.id)}">Start as a follow-up</button>` : ''}
      ${used ? '' : `<button type="button" class="btn sm" data-act="hist-use" data-id="${esc(p.id)}">Use their details</button>`}
      <button type="button" class="btn sm ghost" data-act="hist-no" data-id="${esc(p.id)}">${used ? 'Done' : 'Not them'}</button></div></div>`;
}
// what doesn't change between visits: contact details, the rider, how they ride, their health and injuries
function riderKeys(){
  const ks = [];
  const add = f => { if (!f.k || f.t === 'feetdraw') return; if (f.t === 'injgrid') ks.push(...INJ.map(x => x[0])); else if (f.lr) ks.push(f.k + '_L', f.k + '_R'); else ks.push(f.k); };
  sectionsFor('session').filter(x => x.title === 'Rider').forEach(x => x.fields.forEach(add));
  sectionsFor('interview').filter(x => ['About the rider', 'Riding', 'Health & activity'].includes(x.title)).forEach(x => x.fields.forEach(add));
  return ks;
}
async function useDetails(id){
  const prev = await dbGetMeta(id); if (!prev) return;
  for (const k of riderKeys()) if (!filled(S.v[k]) && filled(prev.v[k])) S.v[k] = Array.isArray(prev.v[k]) ? [...prev.v[k]] : prev.v[k];
  S.histUsed = id; save(); const y = scrollY; renderMain(); scrollTo(0, y);
}
async function followFromHistory(id){
  const prev = upgrade(await dbGetMeta(id)); if (!prev) return;
  const draft = S.desktopArchive ? null : S.id;
  await startFollowUp(prev);
  if (draft) await deleteFit(draft);
}
let webFitsPage = 0, webFitsQuery, updateWebFitsPager, webFitFilter = 'all';
function renderFits(){
  if (DESKTOP && $('#fits').classList.contains('windows-library')){
    document.dispatchEvent(new Event('fit-desktop-library-render'));
    return;
  }
  const search = $('#fits-q'), list = $('#fitlist');
  const active = list.contains(document.activeElement) ? document.activeElement : null;
  const query = search.value.trim().toLowerCase();
  if (query !== webFitsQuery) webFitsPage = 0;
  webFitsQuery = query;
  const visible = fitListEntries().filter(({fit}) => !window.fitLive?.about(fit.id).restricted);
  const entries = visible.filter(({fit, state}) => {
    if (webFitFilter === 'shared') return window.fitLive?.sharedWithMe(fit.id);
    if (webFitFilter === 'follow') return fit.follow || state?.cls === 'y' || state?.cls === 'r';
    return true;
  });
  const filters = $('#fit-live-library-filters');
  filters.hidden = !visible.length && webFitFilter === 'all' && !window.fitLive?.state().supported;
  $('[data-fit-live-filter="shared"]', filters).hidden = webFitFilter !== 'shared' && !window.fitLive?.state().supported;
  const rows = query ? entries.filter(entry => entry.search.includes(query)) : entries;
  const focusedRow = active ? rows.findIndex(({fit}) => fit.id === active.dataset.id) : -1;
  webFitsPage = focusedRow >= 0 ? Math.floor(focusedRow / FITS_PER_PAGE) : Math.min(webFitsPage, lastFitsPage(rows.length));
  const start = webFitsPage * FITS_PER_PAGE;
  updateWebFitsPager ||= makeFitsPager(list, direction => {
    webFitsPage += direction;
    renderFits();
    list.scrollIntoView({block:'start'});
  });
  updateWebFitsPager(webFitsPage, rows.length);
  list.innerHTML = rows.length ? rows.slice(start, start + FITS_PER_PAGE).map(({fit:f, name, type, date, state}) => {
    const open = S && f.id === S.id && (!f.desktopArchive || f.desktopStamp === S.desktopStamp);
    const localCopy = !DESKTOP && f.webBridge;
    return `<div class="fit-row${open ? ' open' : ''}"><div class="fr-main"><b>${esc(name)}${f.follow ? ' <span class="pill n">Follow-up</span>' : ''}${DESKTOP && f.desktopArchive ? ' <span class="pill n">Web copy</span>' : ''}</b>
      <span>${esc([type, f.v.bike, date].filter(Boolean).join(' · '))}</span>
      ${!DESKTOP ? `<span class="hint" data-fit-main-id="${esc(f.id)}" hidden></span>` : ''}
      ${state || (DRIVE.on && !f.b) ? `<span class="fr-state">${state ? `<span class="pill ${state.cls}">${esc(state.txt)}</span>` : ''}${DRIVE.on && !f.b ? (f.dsynced >= f.updated && !f.pend ? '<span class="pill g">In Drive</span>' : '<span class="pill n">Not in Drive yet</span>') : ''}</span>` : ''}</div>
      <div class="fit-actions"><button type="button" class="btn sm" data-act="fit-follow" data-id="${esc(f.id)}">Start follow-up</button>
      ${!DESKTOP && window.fitLive?.state(f.id).main ? `<button type="button" class="btn sm" data-act="fit-live-share" data-id="${esc(f.id)}">Share fit</button>` : ''}
      ${open ? '<span class="pill g">Open</span>' : `<button type="button" class="btn sm dark" data-act="fit-open" data-id="${esc(f.id)}">Open</button>`}
      ${DESKTOP && f.desktopArchive
        ? `<div class="fit-copy-actions">${f.desktopReport ? `<button type="button" class="btn sm" data-act="windows-report" data-id="${esc(f.id)}">Save web PDF…</button>` : ''}
          <button type="button" class="btn sm ghost" data-act="windows-delete" data-id="${esc(f.id)}">Delete copy</button></div>`
        : `<button type="button" class="btn sm ghost" data-act="fit-del" data-id="${esc(f.id)}"${localCopy ? ' data-local-copy title="Remove from this browser"' : ''}>${localCopy ? 'Remove' : 'Delete'}</button>`}</div></div>`;
  }).join('') : `<p class="hint">${entries.length ? `No fits match “${esc(query)}”.` : webFitFilter === 'shared' ? 'No fits have been shared with you yet.' : webFitFilter === 'follow' ? 'No follow-ups yet.' : 'No fits on this device yet.'}</p>`;
  refreshBridgeStatus();
  if (active){
    const replacement = $$('button', list).find(button => button.dataset.id === active.dataset.id && button.dataset.act === active.dataset.act);
    (replacement || search).focus({preventScroll:true});
  }
}

const fitCode = () => FITS[S.fit].code;
const applies = o => (o.f || 'SFT').includes(fitCode());
const val = k => S.v[k];
const num = k => { const x = S.v[k]; return isNum(x) ? x : null; };
const filled = x => Array.isArray(x) ? x.some(Boolean) : (x !== undefined && x !== null && x !== '');
const range = k => TARGETS[k] ? TARGETS[k][S.fit === 'tt' ? 'tt' : 'road'] : null;
const fmt = (x, d = 1) => x == null ? '–' : (Math.round(x * 10 ** d) / 10 ** d).toString().replace('-', '−');
const signed = (x, u) => (x > 0 ? '+' : x < 0 ? '−' : '±') + fmt(Math.abs(x)) + (u === '°' ? '°' : ' ' + u);
const lightOf = (k, cl) => { const n = num(k); if (n != null) return CL[cl].fn(n); return S.v[k + '_c'] || null; };
const fullName = () => [val('first'), val('last')].filter(Boolean).join(' ');

/* ---------------- field rendering ---------------- */
function inputHTML(k, f){
  const v = S.v[k];
  if (f.t === 'num' || f.t === 'light') return `<div class="num"><input type="text" inputmode="decimal" id="i-${k}" data-k="${k}" data-num value="${v ?? ''}" autocomplete="off" aria-label="${esc(f.label)}"><span class="u">${esc(f.unit)}</span></div>`;
  if (f.t === 'seg' || f.t === 'chips'){
    const multi = f.t === 'chips';
    return `<div class="seg${multi ? ' chips' : ''}" role="group" aria-label="${esc(f.label)}">${f.opts.map(o => {
      const on = multi ? (Array.isArray(v) && v.includes(o)) : v === o;
      return `<button type="button" id="b-${k}-${esc(o).replace(/\W+/g,'')}" data-seg="${k}" data-val="${esc(o)}"${multi ? ' data-multi' : ''} aria-pressed="${on}">${esc(o)}</button>`;
    }).join('')}</div>`;
  }
  return '';
}
function tlHTML(k, cl){
  const c = lightOf(k, cl);
  return `<div class="tl" data-x="tl" data-k="${k}" data-cl="${cl}">${['r','y','g'].map(x => `<button type="button" data-tlset="${k}" data-c="${x}" aria-pressed="${c === x}"><b>${CNAME[x]}</b><span>${CL[cl].txt[x]}</span></button>`).join('')}</div>`;
}
// (a row of option buttons: about how wide, so it never wraps in a cell too narrow for it; a cell is at least 210px)
function segRoom(f){
  if (!f.opts) return '';
  const w = f.opts.reduce((a, o) => a + o.length * 8.6 + 36, 0) + 8 * (f.opts.length - 1);
  return w > 440 ? ' wide' : w > 214 ? ' span2' : '';
}
// (a field shown only when another answer calls for it: f.when, checked again as answers change, refresh())
const WHEN = {};
function fieldHTML(f){
  if (!applies(f)) return '';
  if (f.when){ WHEN[f.k] = f.when; return `<div class="when" data-when="${f.k}"${f.when() ? '' : ' hidden'}>${fieldInner(f)}</div>`; }
  return fieldInner(f);
}
function fieldInner(f){
  const wide = f.wide ? ' wide' : f.span2 ? ' span2' : '';
  const lab = `<span class="lab">${esc(f.label)}${f.hint ? ` <small>· ${esc(f.hint)}</small>` : ''}</span>`;
  switch (f.t){
  case 'text': {
    const v = S.v[f.k] ?? '';
    return `<div class="fld${wide}"><label class="lab" for="i-${f.k}">${esc(f.label)}</label><input type="${f.type || 'text'}" id="i-${f.k}" data-k="${f.k}" value="${esc(v)}"${f.ph ? ` placeholder="${esc(f.ph)}"` : ''} autocomplete="off"></div>`;
  }
  case 'area':
    return `<div class="fld wide"><label class="lab" for="i-${f.k}">${esc(f.label)}</label><textarea id="i-${f.k}" data-k="${f.k}"${f.ph ? ` placeholder="${esc(f.ph)}"` : ''}>${esc(S.v[f.k] ?? '')}</textarea></div>`;
  case 'num': case 'seg': case 'chips':
    if (f.lr && f.t === 'num') return `<div class="fld span2">${lab}<div class="lr inline"><span class="side">L</span>${inputHTML(f.k + '_L', f)}<span class="side">R</span>${inputHTML(f.k + '_R', f)}</div></div>`;
    if (f.lr) return `<div class="fld${f.t === 'seg' ? ' wide' : wide}">${lab}<div class="lr"><span class="side">L</span>${inputHTML(f.k + '_L', f)}<span class="side">R</span>${inputHTML(f.k + '_R', f)}</div></div>`;
    // (a row of buttons that wouldn't fit beside another field takes the whole row, so it never wraps in a narrow cell)
    return `<div class="fld${wide || segRoom(f)}">${lab}${inputHTML(f.k, f)}</div>`;
  case 'light': {
    const one = k => `<div class="light">${inputHTML(k, f)}${tlHTML(k, f.cl)}</div>`;
    if (f.lr) return `<div class="fld wide">${lab}<div class="lr"><span class="side">L</span>${one(f.k + '_L')}<span class="side">R</span>${one(f.k + '_R')}</div></div>`;
    return `<div class="fld wide">${lab}${one(f.k)}</div>`;
  }
  case 'feet': {
    const cols = [['L', 'u', 'Left', 'unweighted'], ['L', 'w', 'Left', 'weighted'], ['R', 'u', 'Right', 'unweighted'], ['R', 'w', 'Right', 'weighted']];
    const key = (b, side, w) => `${b}_${side}${w === 'u' ? '_u' : ''}`;
    const numCell = (b, unit) => cols.map(([sd, w]) => `<div class="num"><input type="text" inputmode="decimal" id="i-${key(b, sd, w)}" data-k="${key(b, sd, w)}" data-num value="${esc(S.v[key(b, sd, w)] ?? '')}" aria-label="${b} ${sd} ${w}"><span class="u">${unit}</span></div>`);
    const archCell = cols.map(([sd, w]) => { const k2 = key('arch', sd, w);
      return `<div class="seg sm" role="group" aria-label="Arch ${sd} ${w === 'u' ? 'unweighted' : 'weighted'}">${[['Low','Low'],['Medium','Med'],['High','High']].map(([o, l]) => `<button type="button" id="b-${k2}-${o}" data-seg="${k2}" data-val="${o}" aria-pressed="${S.v[k2] === o}">${l}</button>`).join('')}</div>`; });
    const sizeCell = cols.map(([sd, w]) => { const k2 = key('footSize', sd, w); return `<input type="text" id="i-${k2}" data-k="${k2}" value="${esc(S.v[k2] ?? '')}" placeholder="e.g. 43" aria-label="Size ${sd} ${w}">`; });
    // (a row: its name, the left foot's two cells, a line, the right foot's two)
    const row = (name, c) => `<span class="fr">${name}</span>${c[0]}${c[1]}<i class="fsep"></i>${c[2]}${c[3]}`;
    return `<div class="fld wide"><span class="lab">${esc(f.label)}</span><div class="ftab-wrap"><div class="ftab">
      <span></span><span class="fside">Left foot</span><i class="fsep"></i><span class="fside">Right foot</span>
      <span></span><span class="fh">Unweighted</span><span class="fh">Weighted</span><i class="fsep"></i><span class="fh">Unweighted</span><span class="fh">Weighted</span>
      ${row('Size', sizeCell)}${row('Length', numCell('footLen', 'mm'))}${row('Width', numCell('footWid', 'mm'))}${row('Arch height', archCell)}
    </div></div></div>`;
  }
  case 'feetdraw': return feetHTML();
  case 'injgrid': {
    const open = k => filled(S.v[k]) || INJOPEN.has(k);
    return `<div class="fld wide">${lab}<div class="seg chips inj-areas" role="group" aria-label="${esc(f.label)}">${INJ.map(([k, l]) =>
        `<button type="button" data-injarea="${k}" aria-pressed="${open(k)}">${l}</button>`).join('')}</div>
      <div class="inj">${INJ.filter(([k]) => open(k)).map(([k, l]) => `<div class="inj-row"><label for="i-${k}">${l}</label><input type="text" id="i-${k}" data-k="${k}" value="${esc(S.v[k] ?? '')}" autocomplete="off" placeholder="What happened, when, and how it is now">
        <button type="button" class="inj-x" data-injclear="${k}" aria-label="Remove ${l}">×</button></div>`).join('')}</div>
      ${INJ.some(([k]) => open(k)) ? '' : '<p class="inj-none">Tap an area to add a note. Leave them all off if there is nothing to record.</p>'}</div>`;
  }
  case 'bio': {
    const c = S.v.bio;
    const t = {r:'Low arch', y:'Medium arch', b:'High arch'};
    return `<div class="fld span2">${lab}<div class="tl">${['r','y','b'].map(x => `<button type="button" data-bio="${x}" data-c="${x}" aria-pressed="${c === x}"><b>${CNAME[x]}</b><span>${t[x]}</span></button>`).join('')}</div></div>`;
  }
  case 'inseam':
    return `<div class="fld span2"><span class="lab">${esc(f.label)}</span><div class="inseam">${inputHTML('inseam', {t:'num', unit:'cm', label:f.label})}<div class="calc" data-x="inseam"></div></div></div>`;
  case 'timer':
    return `<div class="fld wide"><div class="timer"><div class="clock" id="clock">${fmtClock((S.v.plank || 0) * 1000)}</div>
      <button type="button" class="btn dark" id="tm-go" data-act="timer">Start plank</button>
      <div class="num" style="width:150px"><input type="text" inputmode="decimal" id="i-plank" data-k="plank" data-num value="${esc(S.v.plank ?? '')}" aria-label="Plank seconds"><span class="u">sec</span></div></div>
      ${tlHTML('plank', 'plank')}</div>`;
  case 'check': {
    const a = S.v[f.k] || [];
    return `<div class="checks wide">${f.items.map((it, i) => `<button type="button" class="chk" id="c-${f.k}-${i}" data-chk="${f.k}" data-i="${i}" aria-pressed="${!!a[i]}"><span class="box">${ICON_TICK}</span><span>${esc(it)}</span></button>`).join('')}</div>`;
  }
  }
  return '';
}
function angleHTML(f){
  if (!applies(f)) return '';
  const r = range(f.k);
  return `<div class="ang"><div><div class="nm">${esc(f.label)}</div><div class="angle-guide">${r ? guideTxt(r, f.unit) : 'Recorded only'}</div></div>
    <div class="pp">
      <div class="fld"><label class="lab" for="i-${f.k}_pre">Before</label><div class="num"><input type="text" inputmode="decimal" id="i-${f.k}_pre" data-k="${f.k}_pre" data-num value="${esc(S.v[f.k + '_pre'] ?? '')}"><span class="u">${f.unit}</span></div></div>
      <div class="fld"><label class="lab" for="i-${f.k}_post">After</label><div class="num"><input type="text" inputmode="decimal" id="i-${f.k}_post" data-k="${f.k}_post" data-num value="${esc(S.v[f.k + '_post'] ?? '')}"><span class="u">${f.unit}</span></div></div>
    </div>
    <div class="gauge-wrap" data-x="gauge" data-k="${f.k}" data-u="${f.unit}"></div></div>`;
}
// "Guide 138–148°"; a range across nothing "Guide −1 to +1 cm"
function guideTxt(r, unit){
  const u = unit === '°' ? '°' : ' ' + unit;
  return r[0] < 0 ? `Guide ${fmt(r[0])} to ${r[1] > 0 ? '+' : ''}${fmt(r[1])}${u}` : `Guide ${fmt(r[0])}–${fmt(r[1])}${u}`;
}
function gaugeHTML(k, unit){
  const pre = num(k + '_pre'), post = num(k + '_post'), r = range(k);
  const vals = [pre, post].filter(x => x != null);
  if (!vals.length && !r) return '<div class="gread"><span class="hint">Not measured</span></div>';
  const lo0 = Math.min(...vals, ...(r || [])), hi0 = Math.max(...vals, ...(r || []));
  const pad = Math.max((hi0 - lo0) * 0.25, r ? (r[1] - r[0]) * 0.4 : 1, 1);
  const lo = lo0 - pad, hi = hi0 + pad, P = x => ((x - lo) / (hi - lo) * 100).toFixed(2);
  const st = x => !r || x == null ? null : x < r[0] ? 'below' : x > r[1] ? 'above' : 'in';
  const u = unit === '°' ? '°' : ' ' + unit;
  const s = st(post ?? pre);
  const chip = s ? `<span class="pill ${s === 'in' ? 'g' : 'r'}">${s === 'in' ? 'In range' : s === 'above' ? 'Above range' : 'Below range'}</span>` : '';
  const read = pre != null && post != null ? `${fmt(pre)}${u} → <b>${fmt(post)}${u}</b>` : vals.length ? `${fmt(vals[0])}${u}` : '<span class="hint">Not measured</span>';
  let g = `<div class="gauge"><div class="g-track"></div>`;
  if (r) g += `<div class="g-band" style="left:${P(r[0])}%;width:${(P(r[1]) - P(r[0])).toFixed(2)}%"></div><div class="g-lab" style="left:${P(r[0])}%">${fmt(r[0])}</div><div class="g-lab" style="left:${P(r[1])}%">${fmt(r[1])}</div>`;
  if (pre != null && post != null) g += `<div class="g-move" style="left:${P(Math.min(pre, post))}%;width:${Math.abs(P(post) - P(pre)).toFixed(2)}%"></div>`;
  if (pre != null) g += `<div class="g-pre" style="left:${P(pre)}%" title="Before"></div>`;
  if (post != null) g += `<div class="g-post${st(post) && st(post) !== 'in' ? ' out' : ''}" style="left:${P(post)}%" title="After"></div>`;
  g += '</div>';
  return `<div class="gread"><span class="num-t">${read}</span>${chip}</div>${g}`;
}

/* ---------------- custom blocks ---------------- */
function fitsHTML(){
  return `<div class="sec" id="sec-0"><div class="sec-h"><h2>Fit type</h2><span class="sec-note">Select a package for this session</span><button type="button" class="compare-fits btn sm" aria-expanded="false" aria-controls="fit-options">Compare details</button></div><div class="fits" id="fit-options">${Object.entries(FITS).map(([id, f]) => `
    <button type="button" class="fitc" id="fit-${id}" data-fit="${id}" aria-pressed="${S.fit === id}"><span class="tick">${ICON_TICK}</span>
      <span class="fname">${f.name}</span><span class="fmeta"><b>${f.price}</b><span>${f.time}</span></span><span class="fwho">${f.who}</span>
      <span class="fl">${f.incl.map(i => `<span class="fi">${i}</span>`).join('')}</span></button>`).join('')}</div></div>`;
}
function bodyHTML(){
  const s = k => S.pain[k] || 0;
  const R = (k, shape) => shape.replace('/>', ` class="bm-r" data-bm="${k}" data-s="${s(k)}"><title>${PAIN[k]}</title></${shape.match(/^<(\w+)/)[1]}>`);
  const svg = `<svg viewBox="0 0 200 372" role="group" aria-label="Body map, viewed from behind">
    <circle class="bm-base" cx="100" cy="26" r="19"/>
    ${R('back', '<rect x="71" y="58" width="58" height="56" rx="12"/>')}
    ${R('lowback', '<rect x="73" y="116" width="54" height="34" rx="10"/>')}
    ${R('neck', '<rect x="90" y="44" width="20" height="15" rx="5"/>')}
    ${R('arm_L', '<rect x="37" y="80" width="19" height="92" rx="9.5"/>')}${R('arm_R', '<rect x="144" y="80" width="19" height="92" rx="9.5"/>')}
    ${R('shoulder_L', '<circle cx="62" cy="71" r="14"/>')}${R('shoulder_R', '<circle cx="138" cy="71" r="14"/>')}
    ${R('hand_L', '<circle cx="46" cy="185" r="11"/>')}${R('hand_R', '<circle cx="154" cy="185" r="11"/>')}
    ${R('leg_L', '<rect x="70" y="176" width="27" height="76" rx="13"/>')}${R('leg_R', '<rect x="103" y="176" width="27" height="76" rx="13"/>')}
    ${R('hip_L', '<circle cx="81" cy="161" r="15"/>')}${R('hip_R', '<circle cx="119" cy="161" r="15"/>')}
    ${R('saddle', '<ellipse cx="100" cy="180" rx="12" ry="9"/>')}
    <rect class="bm-base" x="74" y="272" width="19" height="58" rx="9.5"/><rect class="bm-base" x="107" y="272" width="19" height="58" rx="9.5"/>
    ${R('knee_L', '<circle cx="83" cy="262" r="13"/>')}${R('knee_R', '<circle cx="117" cy="262" r="13"/>')}
    ${R('foot_L', '<ellipse cx="81" cy="346" rx="16" ry="10"/>')}${R('foot_R', '<ellipse cx="119" cy="346" rx="16" ry="10"/>')}
    <text class="bm-txt" x="12" y="236">L</text><text class="bm-txt" x="180" y="236">R</text></svg>`;
  return `<div class="bodymap"><div class="bm">${svg}</div><div>
    <div class="bm-legend"><span>Tap an area: once for <span class="pill y">Niggle</span>, twice for <span class="pill r">Painful</span>, again to clear. Viewed from behind.</span></div>
    <div class="bm-list" data-x="painlist"></div>
    <div class="grid bm-note">${(sectionsFor('interview').find(x => x.custom === 'body') || {fields:[]}).fields.map(fieldHTML).join('')}</div></div></div>`;
}
function painListHTML(){
  const e = Object.entries(S.pain).filter(([, v]) => v);
  if (!e.length) return '<span class="hint">No areas flagged yet.</span>';
  return e.sort((a, b) => b[1] - a[1]).map(([k, v]) => `<button type="button" data-bm="${k}" aria-label="${PAIN[k]}: tap to change"><span class="pill ${v === 2 ? 'r' : 'y'}">${PAIN[k]} · ${v === 2 ? 'Painful' : 'Niggle'}</span></button>`).join('');
}
function stepper(k, row, phase){
  const v = S.v[k];
  const label = esc(`${row.label}, ${phase}`);
  if (row.t === 'text') return `<input type="text" id="i-${k}" data-k="${k}" value="${esc(v ?? '')}" aria-label="${label}">`;
  const field = `<div class="num"><input type="text" inputmode="decimal" id="i-${k}" data-k="${k}" data-num value="${esc(v ?? '')}" aria-label="${label}"><span class="u">${row.u}</span></div>`;
  if (phase === 'Ideal') return field;
  return `<div class="step"><button type="button" data-stepk="${k}" data-dir="-1" data-by="${row.step || 1}" aria-label="Decrease ${label}">−</button>
    ${field}
    <button type="button" data-stepk="${k}" data-dir="1" data-by="${row.step || 1}" aria-label="Increase ${label}">+</button></div>`;
}
function rowsHTML(rows){
  let g = null;
  const phases = [['pre','Pre-fit'], ['post','Post-fit'], ['ideal','Ideal']];
  return `<div class="btable"><div class="brow hd" aria-hidden="true"><span>Measurement</span>${phases.map(([, label]) => `<span>${label}</span>`).join('')}<span style="text-align:right">Change</span></div>
    ${rows.filter(applies).map(r => { const head = r.g && r.g !== g ? `<div class="bgrp" id="group-${r.k}" tabindex="-1">${esc(r.g)}</div>` : ''; g = r.g;
      return head + `<div class="brow"><div class="nm">${esc(r.label)}${r.hint ? `<small>${esc(r.hint)}</small>` : ''}</div>
      ${phases.map(([key, label]) => `<div class="cell" data-phase="${key}" data-l="${label}">${stepper(r.k + '_' + key, r, label)}</div>`).join('')}
      <div class="delta" data-x="delta" data-k="${r.k}"></div></div>`; }).join('')}</div>`;
}
function deltaOf(r){
  const a = S.v[r.k + '_pre'], b = S.v[r.k + '_post'];
  if (r.t === 'text') return filled(a) && filled(b) && a !== b ? {txt:'Changed', ch:true} : {txt:filled(a) && filled(b) ? 'Same' : '–', ch:false};
  if (!isNum(a) || !isNum(b)) return {txt:'–', ch:false};
  const d = Math.round((b - a) * 10) / 10;
  return {txt:d === 0 ? 'Same' : signed(d, r.u), ch:d !== 0, d};
}
function bikeHTML(){
  const groups = BIKE.filter(applies).filter((r, i, rows) => r.g && r.g !== rows[i - 1]?.g);
  const shortcuts = `<nav class="bike-groups" aria-label="Jump to a measurement group">${groups.map(r => `<button type="button" data-group="${r.k}">${esc(r.g)}</button>`).join('')}</nav>`;
  let h = `<div class="sec"><div class="sec-h"><h2>Bike set-up</h2><button type="button" class="btn sm" data-act="copy-same">Copy unchanged to Post-fit</button></div><p class="hint bike-target-hint">Ideal is the longer-term target as the rider adapts.<span class="bike-keys">Enter moves down a column. Shift + Enter moves up.</span></p><div id="copy-msg" role="status"></div>${shortcuts}${rowsHTML(BIKE)}</div>
  <div class="sec"><div class="sec-h"><h2>Cleats</h2></div><div class="grid">
    ${fieldHTML(T('cleatL','Left cleat',{ph:'e.g. 1.2 cm behind M1, neutral', span2:true}))}${fieldHTML(T('cleatR','Right cleat',{span2:true}))}</div></div>`;
  if (S.fit === 'tt') h += `<div class="sec"><div class="sec-h"><h2>UCI position check</h2><span class="tag-fit">TT &amp; Tri</span></div><div class="uci" data-x="uci"></div></div>`;
  return h;
}
function uciHTML(){
  const ht = num('height'), nose = num('nose_post') ?? num('nose_pre'), ext = num('extFront_post') ?? num('extFront_pre');
  const lim = ht == null ? 750 : ht >= 190 ? 850 : ht >= 180 ? 800 : 750;
  const card = (t, ok, body) => `<div class="u-c"><b>${t}</b>${ok == null ? '<span class="pill n">Not measured</span>' : `<span class="pill ${ok ? 'g' : 'r'}">${ok ? 'Within UCI limit' : 'Outside UCI limit'}</span>`}<span class="hint">${body}</span></div>`;
  return card('Saddle setback', nose == null ? null : nose >= 50, `Nose at least 50 mm behind the BB${nose != null ? ` · now ${fmt(nose)} mm` : ''}`) +
         card('Extension reach', ext == null ? null : ext <= lim, `Up to ${lim} mm ${ht ? `for a ${ht} cm rider` : 'by default'}${ext != null ? ` · now ${fmt(ext)} mm` : ''}. Check the current UCI rules before a race.`) +
         `<div class="u-c"><b>Triathlon</b><span class="hint">Non-drafting triathlon does not use these limits. Record the event the rider is fitting for in the notes.</span></div>`;
}

/* ---------------- photos ---------------- */
const TAGS = ['Before · right side','After · right side','Before · left side','After · left side','Before · front','After · front','Aero · front','Cleats & feet','Saddle pressure map','Posture','Other'];
const SIDES = ['Before · right side','After · right side','Before · left side','After · left side'];
const SLOTS = {std:[...SIDES], full:[...SIDES,'Before · front','After · front','Cleats & feet'],
  tt:[...SIDES,'Before · front','After · front','Aero · front','Cleats & feet']};
// (the shot list in rows: each view's before and after side by side)
const SLOT_ROWS = [['Right side', 'drive side', ['Before · right side','After · right side']], ['Left side', 'non-drive side', ['Before · left side','After · left side']],
  ['Front', '', ['Before · front','After · front']], ['Also', '', ['Aero · front','Cleats & feet']]];
const SLOT_HINT = {'Before · right side':'Drive side, cranks level, before any changes','After · right side':'Same spot and height as the before photo',
  'Before · left side':'Non-drive side, cranks level, before any changes','After · left side':'Same spot and height as the before photo',
  'Before · front':'Square on, from in front of the bike','After · front':'Same spot as the before photo','Aero · front':'Rider on the extensions, square on','Cleats & feet':'Sole view of both shoes'};
// (a fit from before there were two sides: its side photos were the drive side's)
const OLDTAG = {'Before · side':'Before · right side', 'After · side':'After · right side'};
const upgrade = r => { for (const p of (r && r.photos) || []) if (OLDTAG[p.tag]) p.tag = OLDTAG[p.tag]; return r; };
// the before and after side photos to compare: the drive side's, else the other side's
const sidePair = (ph = S.photos.filter(hasPhoto)) => [['Before · right side','After · right side'], ['Before · left side','After · left side']]
  .map(([a, b]) => [ph.find(p => p.tag === a), ph.find(p => p.tag === b)]).filter(([a, b]) => a && b);
const ICON_CAM = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
const canCompare = () => S.fit !== 'std' && sidePair().length > 0;
function photoCard(p){
  const done = p.marks.filter(m => m.p.length === 3);
  return `<div class="ph"><button type="button" class="img" data-ph="${p.id}" data-act="measure" aria-label="Measure angles on this photo">
      ${hasPhoto(p) ? `<img data-fit-photo="${esc(p.id)}" alt="${esc(p.tag)}" decoding="async">` : ''}<span class="badge">${done.length ? done.map(m => fmt(angleOf(p, m), 0) + '°').join(' · ') : 'Tap to measure'}</span></button>
    <div class="body">
      <select id="pt-${p.id}" data-pk="${p.id}" data-f="tag" aria-label="Photo type">${TAGS.map(t => `<option${t === p.tag ? ' selected' : ''}>${t}</option>`).join('')}</select>
      <input type="text" id="pc-${p.id}" data-pk="${p.id}" data-f="cap" value="${esc(p.cap)}" placeholder="Caption for the client" aria-label="Caption">
      <div class="acts"><button type="button" class="btn sm" data-ph="${p.id}" data-act="measure">Measure angle</button>
        <button type="button" class="btn sm inc" data-ph="${p.id}" data-act="inc" aria-pressed="${p.inc}">${p.inc ? '✓ In report' : 'Not in report'}</button>
        <button type="button" class="btn sm ghost" data-ph="${p.id}" data-act="del">Remove</button></div>
    </div></div>`;
}
function photosHTML(){
  const used = new Set();
  const slot = tag => {
    const i = SLOTS[S.fit].indexOf(tag), p = S.photos.find(x => hasPhoto(x) && x.tag === tag && !used.has(x.id));
    if (p){ used.add(p.id); return photoCard(p); }
    return `<label class="slot" for="slot-${i}">${ICON_CAM}<b>${esc(tag)}</b><span>${esc(SLOT_HINT[tag] || '')}</span><span class="go">Tap to take or choose</span>
      <input type="file" id="slot-${i}" accept="image/*" data-slot="${esc(tag)}"></label>`;
  };
  const slots = SLOT_ROWS.map(([name, note, tags]) => { const ts = tags.filter(t => SLOTS[S.fit].includes(t)); if (!ts.length) return '';
    return `<div class="slot-row"><h3 class="slot-g">${esc(name)}${note ? ` <small>${esc(note)}</small>` : ''}</h3><div class="slots pair">${ts.map(slot).join('')}</div></div>`; }).join('');
  const got = SLOTS[S.fit].filter(t => S.photos.some(p => hasPhoto(p) && p.tag === t)).length, all = SLOTS[S.fit].length;
  const extra = S.photos.filter(p => hasPhoto(p) && !used.has(p.id));
  const away = S.photos.filter(p => !hasPhoto(p) && (DESKTOP ? S.desktopArchive : p.drive)).length;
  const photoHelp = DESKTOP ? 'Check the synced Drive folder or import a backup that includes the photos.'
    : `<button type="button" class="linkbtn" data-act="drive-connect">${tokenOk() ? 'Bring them here' : 'Reconnect Google Drive'}</button>`;
  return `${away ? `<div class="msg" style="margin-bottom:14px">${away} photo${away > 1 ? 's are' : ' is'} still missing from this copy. ${photoHelp}</div>` : ''}<div class="sec"><div class="sec-h"><h2>Shot list</h2><div class="right">${canCompare() ? '<button type="button" class="btn sm dark" data-act="compare">Compare before &amp; after</button>' : ''}<span class="sec-count${got === all ? ' ok' : ''}">${got === all ? '✓ ' : ''}${got} of ${all}${S.fit === 'std' ? ' · optional' : ''}</span></div></div>
    ${slots}</div>
  <div class="sec"><div class="sec-h"><h2>More photos</h2><span class="sec-note">Pressure maps, posture, anything else worth showing</span></div>
    <label class="drop" id="drop">${ICON_CAM}<b>Add more photos</b><span class="hint">Take a photo or choose several from the library. You can also drag photos here.</span>
      <input type="file" id="file" accept="image/*" multiple></label>
    <div id="ph-msg"></div>
    ${extra.length ? `<div class="photos">${extra.map(photoCard).join('')}</div>` : ''}</div>`;
}
async function openedImage(source){
  const objectURL = source instanceof Blob ? URL.createObjectURL(source) : null;
  try {
    return await new Promise((resolve,reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('The photo could not be opened.'));
      image.src = objectURL || source;
    });
  } finally { if (objectURL) URL.revokeObjectURL(objectURL); }
}
function photoCanvas(img,max){
  const scale = Math.min(1,max / Math.max(img.naturalWidth,img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1,Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1,Math.round(img.naturalHeight * scale));
  canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
  return canvas;
}
async function downscale(file,max){
  try {
    const image = await openedImage(file), canvas = photoCanvas(image,max);
    const src = await new Promise(resolve => canvas.toBlob(resolve,'image/jpeg',.85));
    if (src) return {src,w:canvas.width,h:canvas.height};
  } catch(_){}
  throw new Error(`${file.name} could not be opened. Use a JPEG or PNG photo.`);
}
function photoBody(photo){
  if (photo.src) return Promise.resolve(photo.src);
  return photo.assetId ? fitStore.asset(photo.assetId) : Promise.resolve(null);
}
async function resolvePhotoSource(photo){
  let source = await photoBody(photo);
  if (!source && photo.drive && DRIVE.on && tokenOk()){
    source = await (await gd(`drive/v3/files/${photo.drive}?alt=media`)).blob();
  }
  return source instanceof Blob ? blobToData(source) : source;
}

const photoImports = new Set();
const failedPhotoImport = () => [...photoImports].find(job => job.failure);
function taggedPhotos(fit, additions, slotTag){
  const used = new Set(fit.photos.filter(hasPhoto).map(photo => photo.tag));
  return additions.map((photo,i) => {
    const tag = i === 0 && slotTag && !used.has(slotTag) ? slotTag : SLOTS[fit.fit].find(name => !used.has(name)) || 'Other';
    used.add(tag);
    return {...photo,tag};
  });
}
async function storePhotoImport(job){
  job.failure = null;
  const editor = job.editor.fork || job.editor;
  if (S.id === editor.fit.id){
    S.photos.push(...taggedPhotos(S,job.photos,job.slotTag));
    save(); renderMain();
    return;
  }
  const origin = editor.fit.desktopArchive ? (editor.photoCopy ||= forkWebCopy(editor.fit)) : editor.fit;
  const seed = fitSnapshot(origin), {record,assets} = await fitStore.prepare({photos:job.photos});
  const initial = await fitStore.prepare(seed);
  for (const [id,body] of initial.assets) assets.set(id,body);
  const stored = await changeStoredFit(seed.id,current => {
    if (current?.studioDeleted || current?.desktopRemoved || current?.browserRemoved || !current && editor.persisted && origin === editor.fit){
      throw new FitEditConflict(true);
    }
    const fit = current || initial.record;
    return markStudioPending({...fit, updated:Math.max(Date.now(),(fit.updated || 0) + 1),
      photos:[...fit.photos,...taggedPhotos(fit,record.photos,job.slotTag)]},current);
  },assets);
  if (S.id === stored.id){
    // The fitter returned to this rider while the attachment transaction was running.
    const known = new Set(S.photos.map(photo => photo.id));
    const added = stored.photos.filter(photo => job.photos.some(p => p.id === photo.id) && !known.has(photo.id));
    S.photos.push(...added);
    fitEdit.base.photos.push(...added);
    renderMain();
  }
  if (!$('#fits').hidden){ await listFits(); renderFits(); }
  driveSoon(stored.id);
  if (!DESKTOP) document.dispatchEvent(new Event('fit-studio-saved'));
}
function runPhotoImport(job, operation){
  if (job.running) return job.running;
  job.running = (async () => {
    try {
      await operation();
      photoImports.delete(job);
    } catch(error){ job.failure = error; }
    finally { job.running = null; showSaved(); syncUnloadGuard(); }
  })();
  return job.running;
}
function addFiles(files, slotTag){
  const job = {editor:fitEdit, slotTag, photos:[]};
  photoImports.add(job); syncUnloadGuard();
  return runPhotoImport(job,async () => {
    const errors = [];
    for (const file of files){
      if (!file.type.startsWith('image/')){ errors.push(`${file.name} is not an image.`); continue; }
      try { job.photos.push({id:uid(),...await downscale(file,1600),cap:'',marks:[],inc:true}); }
      catch(error){ errors.push(error.message); }
    }
    if (job.photos.length) await storePhotoImport(job);
    const message = S.id === (job.editor.fork || job.editor).fit.id && $('#ph-msg');
    if (message && errors.length) message.innerHTML = `<div class="msg err" style="margin-top:12px">${errors.map(esc).join('<br>')}</div>`;
  });
}
function angleOf(p, m){
  const [a, b, c] = m.p.map(([x, y]) => [x * p.w, y * p.h]);
  const v1 = [a[0] - b[0], a[1] - b[1]], v2 = [c[0] - b[0], c[1] - b[1]];
  const cos = (v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(...v1) * Math.hypot(...v2) || 1);
  return Math.acos(Math.max(-1, Math.min(1, cos))) * 180 / Math.PI;
}
function drawMarks(g, p, W, H, unit){
  p.marks.forEach(m => {
    const pts = m.p.map(([x, y]) => [x * W, y * H]);
    g.lineCap = 'round'; g.lineJoin = 'round';
    const line = (a, b) => { g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = unit * 2.2; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke();
      g.strokeStyle = '#ffd400'; g.lineWidth = unit * 1.1; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); };
    if (pts.length >= 2) line(pts[1], pts[0]);
    if (pts.length === 3){
      line(pts[1], pts[2]);
      const [a, b, c] = pts, a1 = Math.atan2(a[1] - b[1], a[0] - b[0]), a2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
      let d = a2 - a1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      const r = unit * 16;
      g.strokeStyle = '#ffd400'; g.lineWidth = unit * 0.9; g.beginPath(); g.arc(b[0], b[1], r, a1, a1 + d, d < 0); g.stroke();
      const mid = a1 + d / 2, lx = b[0] + Math.cos(mid) * r * 2.1, ly = b[1] + Math.sin(mid) * r * 2.1;
      const txt = Math.round(angleOf(p, m)) + '°';
      g.font = `700 ${unit * 9}px 'Barlow Condensed', 'Barlow', sans-serif`;
      const tw = g.measureText(txt).width, ph = unit * 12, pw = tw + unit * 8;
      g.fillStyle = 'rgba(15,17,20,.86)'; roundRect(g, lx - pw / 2, ly - ph / 2, pw, ph, ph / 2); g.fill();
      g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, lx, ly + unit * 0.5);
    }
    pts.forEach((q, i) => { g.beginPath(); g.arc(q[0], q[1], unit * (i === 1 ? 4.2 : 3.4), 0, 7); g.fillStyle = '#ffffff'; g.fill(); g.lineWidth = unit * 1.3; g.strokeStyle = '#14161a'; g.stroke(); });
  });
}
function roundRect(g, x, y, w, h, r){ g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
async function composite(photo){
  const source = await resolvePhotoSource(photo);
  if (!source || !photo.marks.some(mark => mark.p.length)) return source;
  const image = await openedImage(source), canvas = photoCanvas(image,1600);
  drawMarks(canvas.getContext('2d'),photo,canvas.width,canvas.height,Math.max(canvas.width,canvas.height) / 400);
  photo._comp = canvas.toDataURL('image/jpeg',.88);
  return photo._comp;
}
const thumbnails = new Map(), inlineThumbnails = new WeakMap();
function photoThumbnail(photo){
  const marks = JSON.stringify(photo.marks), key = photo.assetId && `${photo.assetId}/${marks}`;
  const cached = key ? thumbnails.get(key) : inlineThumbnails.get(photo)?.marks === marks ? inlineThumbnails.get(photo).image : null;
  if (cached) return cached;
  const image = (async () => {
    const source = await photoBody(photo);
    if (!source) return null;
    const canvas = photoCanvas(await openedImage(source),480);
    drawMarks(canvas.getContext('2d'),photo,canvas.width,canvas.height,Math.max(canvas.width,canvas.height) / 400);
    return canvas.toDataURL('image/jpeg',.8);
  })().catch(() => null);
  if (key){
    thumbnails.set(key,image);
    if (thumbnails.size > 30) thumbnails.delete(thumbnails.keys().next().value);
  } else inlineThumbnails.set(photo,{marks,image});
  return image;
}
function showPhotoThumbnail(element){
  const photo = S.photos.find(p => p.id === element.dataset.fitPhoto);
  if (!photo) return;
  void photoThumbnail(photo).then(src => {
    if (src && element.isConnected && element.dataset.fitPhoto === photo.id) element.src = src;
  });
}
const photoVisibility = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => {
  for (const entry of entries) if (entry.isIntersecting){
    photoVisibility.unobserve(entry.target);
    showPhotoThumbnail(entry.target);
  }
}, {rootMargin:'140px'}) : null;
function observePhotoThumbnail(image){
  if (photoVisibility){ photoVisibility.unobserve(image); photoVisibility.observe(image); }
  else showPhotoThumbnail(image);
}
function showFitThumbnails(){
  photoVisibility?.disconnect();
  for (const image of $$('img[data-fit-photo]',$('#main'))) observePhotoThumbnail(image);
}

/* measuring overlay */
let MZ = null;
async function openMeasure(id){
  const origin = S, p = S.photos.find(x => x.id === id);
  if (!p || !hasPhoto(p)) return;
  try {
    const image = await openedImage(await photoBody(p));
    if (S !== origin) return;
    // A save may have replaced the photo metadata while the bytes were loading.
    const active = S.photos.find(photo => photo.id === id);
    if (!active) return;
    active.w = image.naturalWidth; active.h = image.naturalHeight;
    MZ = {p:active,img:image,drag:null,cur:null};
    $('#mz').hidden = false; layoutMZ();
  } catch(_){}
}
function layoutMZ(){
  if (!MZ) return;
  const st = $('#mz-stage'), c = $('#mz-c'), p = MZ.p;
  const s = Math.min((st.clientWidth - 24) / p.w, (st.clientHeight - 24) / p.h);
  const w = Math.max(50, p.w * s), h = Math.max(50, p.h * s), dpr = window.devicePixelRatio || 1;
  c.style.width = w + 'px'; c.style.height = h + 'px'; c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
  MZ.cw = w; MZ.ch = h; MZ.dpr = dpr; drawMZ();
}
function drawMZ(){
  const c = $('#mz-c'), g = c.getContext('2d'), p = MZ.p;
  g.setTransform(MZ.dpr, 0, 0, MZ.dpr, 0, 0); g.clearRect(0, 0, MZ.cw, MZ.ch); g.drawImage(MZ.img, 0, 0, MZ.cw, MZ.ch);
  drawMarks(g, p, MZ.cw, MZ.ch, Math.max(MZ.cw, MZ.ch) / 400 * 1.15);
  const done = p.marks.filter(m => m.p.length === 3);
  $('#mz-list').innerHTML = done.map((m, i) => `<span class="pill n" style="font-size:14px;padding:6px 12px">Angle ${i + 1}: ${Math.round(angleOf(p, m))}°</span>`).join('');
  const last = p.marks[p.marks.length - 1];
  const need = !last || last.p.length === 3 ? 3 : 3 - last.p.length;
  $('#mz-hint').textContent = last && last.p.length < 3 ? `Tap ${need} more point${need > 1 ? 's' : ''}. The second point is the joint.` : 'Tap three points: the start, the joint, then the end (for knee extension: hip, knee, ankle). Drag any point to adjust it.';
}
function mzPos(e){ const r = $('#mz-c').getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; }
function mzDown(e){
  if (!MZ) return; e.preventDefault();
  const [x, y] = mzPos(e), p = MZ.p;
  let best = null, bd = 30;
  p.marks.forEach((m, mi) => m.p.forEach(([px, py], pi) => { const d = Math.hypot((px - x) * MZ.cw, (py - y) * MZ.ch); if (d < bd){ bd = d; best = [mi, pi]; } }));
  if (best){ MZ.drag = best; $('#mz-c').setPointerCapture(e.pointerId); return; }
  let last = p.marks[p.marks.length - 1];
  if (!last || last.p.length === 3){ last = {p:[]}; p.marks.push(last); }
  last.p.push([x, y]); MZ.drag = [p.marks.length - 1, last.p.length - 1]; $('#mz-c').setPointerCapture(e.pointerId); drawMZ();
}
function mzMove(e){
  if (!MZ || !MZ.drag) return;
  const measure = MZ, [x,y] = mzPos(e);
  measure.p.marks[measure.drag[0]].p[measure.drag[1]] = [Math.max(0,Math.min(1,x)),Math.max(0,Math.min(1,y))];
  if (!measure.frame) measure.frame = requestAnimationFrame(() => {
    measure.frame = 0;
    if (MZ === measure) drawMZ();
  });
}
function mzUp(){ if (MZ) MZ.drag = null; }
function closeMZ(){
  if (!MZ) return; const p = MZ.p;
  cancelAnimationFrame(MZ.frame || 0);
  p.marks = p.marks.filter(m => m.p.length === 3);
  MZ = null; $('#mz').hidden = true; save(); renderMain();
}

/* ---------------- insights ---------------- */
function changes(){
  const order = ['sadH','setback','drop','frontH','padDrop','padStack','padReach','stemL','spacers','stemA','barW','crank','tilt','sadW','padW','baseW','extLen','extA','noseToPad','noseToShifter','tipBar','tipShifter','postOff','hx','hy','sx','sy','nose','extFront'];
  return order.map(k => ALLROWS.find(r => r.k === k)).filter(r => r && applies(r) && (S.fit === 'tt' || !TTROWS.includes(r)))
    .map(r => ({r, ...deltaOf(r)})).filter(x => x.ch && isNum(x.d));
}
function lights(){
  const out = [];
  const add = (label, k, cl, show) => { const c = lightOf(k, cl); if (c) out.push({label, c, v:num(k) != null ? fmt(num(k)) + (cl === 'plank' ? ' s' : '°') : CNAME[c]}); };
  add('Sacrum angle (back flexibility)', 'backFlex', 'back');
  if (S.fit !== 'std'){
    add('Core stability (plank)', 'plank', 'plank');
    add('Hamstring, left', 'ham_L', 'ham'); add('Hamstring, right', 'ham_R', 'ham');
    add('Hip restriction, left', 'hipR_L', 'hip'); add('Hip restriction, right', 'hipR_R', 'hip');
    if (S.v.bio) out.push({label:'BioDynamic arch profile', c:S.v.bio, v:{r:'Low arch', y:'Medium arch', b:'High arch'}[S.v.bio]});
  }
  return out;
}
function anglesList(){
  const all = [['legExt','Leg extension','°'],['hipTop','Hip angle, top of stroke','°'],['sacral','Sacral angle','°','FT'],['kops','Knee over pedal spindle','cm'],['bmr','Body mass representation','cm'],['torso','Torso angle','°'],['shoulder','Shoulder angle','°'],['elbow','Elbow angle','°']];
  return all.filter(a => (a[3] || 'SFT').includes(fitCode())).map(([k, label, u]) => ({k, label, u, pre:num(k + '_pre'), post:num(k + '_post'), r:range(k)})).filter(a => a.pre != null || a.post != null);
}
function suggested(){
  const s = new Set(), L = (k, cl) => lightOf(k, cl), bad = c => c === 'r' || c === 'y';
  if (bad(L('ham_L','ham')) || bad(L('ham_R','ham'))) s.add('ham');
  if (bad(L('hipR_L','hip')) || bad(L('hipR_R','hip'))) s.add('hipflex');
  if (bad(L('backFlex','back')) || S.pain.lowback) s.add('catcow');
  if (bad(L('plank','plank'))) s.add('plank');
  if (val('shFwd') === 'Yes') s.add('pec');
  if ([val('knee_L'), val('knee_R'), val('kneeTrack_L'), val('kneeTrack_R')].some(x => x === 'Bends in' || x === 'Tracks in')) s.add('glute');
  if ((S.fit !== 'std' && (val('arch_L') === 'Low' || val('arch_R') === 'Low')) || S.pain.foot_L || S.pain.foot_R) s.add('calf');
  if (S.pain.neck) s.add('neck');
  return s;
}
// Stretching & strengthening, as the fitter writes it: one a line, "name — how much". "Suggest from the assessment"
// writes the ones the assessment calls for (suggested()) into it, to edit. A fit from before, with buttons ticked,
// starts from those.
const stretchLine = x => `${x.name} — ${x.dose}`;
function stretchText(){
  if (typeof S.v.stretchText === 'string') return S.v.stretchText;
  return Array.isArray(S.stretches) ? S.stretches.map(k => STRETCH.find(x => x.k === k)).filter(Boolean).map(stretchLine).join('\n') : '';
}
function draftStretches(){ return [...suggested()].map(k => STRETCH.find(x => x.k === k)).filter(Boolean).map(stretchLine).join('\n'); }
function draftSummary(){
  const c = Object.fromEntries(changes().map(x => [x.r.k, x])), v = S.v, out = [];
  const mm = x => fmt(Math.abs(x.d)) + ' mm';
  if (c.sadH) out.push(`${c.sadH.d > 0 ? 'Raised' : 'Lowered'} your saddle by ${mm(c.sadH)}${c.setback ? ` and moved it ${mm(c.setback)} ${c.setback.d < 0 ? 'forward' : 'back'}` : ''}.`);
  else if (c.setback) out.push(`Moved your saddle ${mm(c.setback)} ${c.setback.d < 0 ? 'forward' : 'back'}.`);
  if (filled(v.sadModel_post) && v.sadModel_post !== v.sadModel_pre) out.push(`Changed your saddle to a ${v.sadModel_post}${v.ischialW ? ` to suit your ${v.ischialW.toLowerCase()} sit-bone width` : ''}.`);
  if (c.tilt) out.push(`Adjusted saddle tilt from ${fmt(v.tilt_pre)}° to ${fmt(v.tilt_post)}°.`);
  if (c.frontH || c.drop || c.spacers || c.stemA){
    const details = [], heightRecorded = isNum(v.frontH_pre) || isNum(v.frontH_post);
    if (c.frontH) details.push(`front end height is now ${fmt(v.frontH_post)} mm (was ${fmt(v.frontH_pre)} mm)`);
    if (c.drop) details.push(`drop from saddle to bars is now ${fmt(v.drop_post)} mm (was ${fmt(v.drop_pre)} mm)`);
    out.push(`${!heightRecorded && c.drop && c.drop.d < 0 ? 'Raised the front end' : 'Adjusted the front end'}${details.length ? `, so the ${details.join(' and the ')}` : ''}.`);
  }
  if (c.hoods || c.stemL) out.push(`${c.hoods && c.hoods.d < 0 ? 'Shortened' : 'Changed'} your reach${c.stemL ? ` with a ${fmt(v.stemL_post)} mm stem` : ''}${c.hoods ? ` (saddle to hoods ${fmt(v.hoods_pre)} → ${fmt(v.hoods_post)} mm)` : ''}.`);
  if (c.barW) out.push(`Fitted ${fmt(v.barW_post)} mm handlebars${isNum(v.shWidth) ? ` to match your ${fmt(v.shWidth)} cm shoulders` : ''}.`);
  if (c.crank) out.push(`Changed cranks from ${fmt(v.crank_pre)} to ${fmt(v.crank_post)} mm to open your hip angle at the top of the stroke.`);
  if (filled(v.cleatR) || filled(v.cleatL)) out.push(`Cleats: left ${v.cleatL || 'unchanged'}; right ${v.cleatR || 'unchanged'}.`);
  const moved = anglesList().filter(a => a.r && a.pre != null && a.post != null && (a.pre < a.r[0] || a.pre > a.r[1]) && a.post >= a.r[0] && a.post <= a.r[1]);
  const PR = {legExt:'knee extension', hipTop:'hip angle at the top of the stroke', kops:'knee position over the pedal', torso:'torso angle', shoulder:'shoulder angle', elbow:'elbow angle'};
  if (moved.length) out.push('\nOn the bike, ' + moved.map(a => `your ${PR[a.k] || a.label.toLowerCase()} went from ${fmt(a.pre)}${a.u === '°' ? '°' : ' ' + a.u} to ${fmt(a.post)}${a.u === '°' ? '°' : ' ' + a.u}`).join(', ') + ', now inside the guide range.');
  return out.join(' ').replace(/ \n/g, '\n\n');
}
function followUp(){
  if (S.follow) return {title:'Keep in touch', body:'If anything changes, or a niggle comes back, call us on 01603 614400 and we’ll book you in.'};
  if (S.fit === 'std') return {title:'Follow-up appointment', body:'Book a follow-up for £25 if anything needs a tweak once you’ve done a few longer rides.'};
  const d = val('date') ? new Date(val('date') + 'T12:00:00') : new Date(); d.setDate(d.getDate() + 56);
  return {title:'Free follow-up', date:d, body:`Your complimentary 30-minute follow-up is due around ${d.toLocaleDateString('en-GB', {weekday:'long', day:'numeric', month:'long'})}. We’ll check how the changes feel after eight weeks of riding.`};
}

function stretchHTML(sec, i){
  return `<section class="sec" id="sec-${i}"><div class="sec-h"><h2>${esc(sec.title)}</h2><button type="button" class="btn sm" data-act="stretch-draft">Suggest from the assessment</button></div>
    <div class="fld"><label class="lab" for="i-stretchText">The rider’s plan · one exercise per line</label><textarea id="i-stretchText" data-k="stretchText" style="min-height:140px" placeholder="Hamstring stretch — 3 × 30 s each leg, daily">${esc(stretchText())}</textarea></div>
    <div id="stretch-msg"></div></section>`;
}

function reportStepHTML(){
  const ch = changes().slice(0, 4), L = lights(), A = anglesList(), fu = followUp();
  const pains = Object.entries(S.pain).filter(([, v]) => v);
  const into = A.filter(a => a.r && a.post != null && a.post >= a.r[0] && a.post <= a.r[1]).length, measured = A.filter(a => a.r && a.post != null).length;
  return `<div class="sec"><div class="sec-h"><h2>Ready to send?</h2><span class="sec-count" data-x="readycount"></span></div><div class="ready" data-x="ready"></div></div>
  <div class="sec"><div class="sec-h"><h2>At a glance</h2><div class="right"><span class="sec-note">Worked out from what you entered</span>${canCompare() ? '<button type="button" class="btn sm dark" data-act="compare">Show the rider before &amp; after</button>' : ''}</div></div>
    <div class="ins">
      <div class="kc"><span class="k">Angles in range after</span><span class="v">${measured ? `${into} of ${measured}` : '–'}</span><span class="d">${A.filter(a => a.r && a.pre != null).length ? `${A.filter(a => a.r && a.pre != null && a.pre >= a.r[0] && a.pre <= a.r[1]).length} were in range before` : 'Add angles in On-bike'}</span></div>
      <div class="kc"><span class="k">Set-up changes</span><span class="v">${changes().length}</span><span class="d">${ch.length ? ch.slice(0, 2).map(x => esc(x.r.label) + ' ' + x.txt).join(', ') : 'Add before and after values'}</span></div>
      <div class="kc"><span class="k">Body flags</span><span class="v">${L.filter(x => x.c === 'r').length} red · ${L.filter(x => x.c === 'y').length} yellow</span><span class="d">${pains.length} discomfort area${pains.length === 1 ? '' : 's'} reported</span></div>
    </div>
    ${L.length ? `<ul class="list" style="margin-top:16px">${L.filter(x => x.c !== 'g').map(x => `<li><span class="pill ${x.c}">${CNAME[x.c]}</span><span>${esc(x.label)}: ${esc(x.v)}</span></li>`).join('')}</ul>` : ''}
  </div>
  <div class="sec"><div class="sec-h"><h2>Overview of set-up changes</h2><button type="button" class="btn sm" data-act="draft">Write it for me</button></div>
    <div class="fld"><label class="lab" for="i-summary">What we changed and why · this opens the client report</label><textarea id="i-summary" data-k="summary" style="min-height:160px" placeholder="Tap “Write it for me” to draft this from your measurements, then edit.">${esc(val('summary') || '')}</textarea></div>
    <div id="summary-msg" class="hint" role="status"></div></div>
  <div class="sec"><div class="sec-h"><h2>Recommended products</h2></div>
    <div id="prods">${S.products.map((p, i) => `<div class="prow"><input type="text" id="pn-${i}" data-prod="${i}" data-f="n" value="${esc(p.n)}" placeholder="Product" aria-label="Product"><div class="num"><input type="text" inputmode="decimal" id="pp-${i}" data-prod="${i}" data-f="p" value="${esc(p.p)}" aria-label="Price"><span class="u">£</span></div><button type="button" class="x" data-act="prod-del" data-i="${i}" aria-label="Remove product">×</button></div>`).join('')}</div>
    <button type="button" class="btn sm" data-act="prod-add">+ Add product</button></div>
  <div class="sec"><div class="sec-h"><h2>Send to ${esc(val('first') || 'the client')}</h2><span class="sec-note">${esc(fu.title)}${fu.date ? ' · ' + fu.date.toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric'}) : ''}</span></div>
    <div class="send"><div style="display:flex;flex-direction:column;gap:12px">
      <div class="fld"><label class="lab" for="i-email2">Client email</label><input type="email" id="i-email2" data-k="email" value="${esc(val('email') || '')}"></div>
      <div class="row-btns"><button type="button" class="btn primary" data-act="pdf"${pdfJobs.has(S.id) ? ' disabled' : ''}>Make PDF</button><button type="button" class="btn" data-act="preview">Preview report</button>
      ${!DESKTOP && S.desktopReport ? '<button type="button" class="btn" data-act="download-fit-report">Download saved PDF</button>' : ''}</div>
      <div class="row-btns"><a class="btn" id="mailto" href="${esc(mailtoHref())}">Open in Mail</a><button type="button" class="btn" data-act="copy-mail">Copy email</button></div>
      <div id="send-msg"></div>
      <div class="hint">On iPad, Make PDF then Share or email opens the share sheet: choose Mail and the report goes as an attachment.</div></div>
      <div><span class="lab">Email message</span><div class="mail" id="mail" role="region" tabindex="0" aria-label="Email message" style="margin-top:7px">${esc(mailText())}</div></div></div></div>`;
}
function mailtoHref(){
  const [subj, ...rest] = mailText().split('\n\n');
  return `mailto:${encodeURIComponent((val('email') || '').trim())}?subject=${encodeURIComponent(subj.replace(/^Subject: /, ''))}&body=${encodeURIComponent(rest.join('\n\n'))}`;
}
function mailText(){
  const fu = followUp(), first = val('first') || 'there';
  if (S.follow) return `Subject: Your Precision Fit follow-up report\n\nHi ${first},\n\nThanks for coming back in for your follow-up with ${val('fitter') || 'us'}. Your updated report is attached: it shows what we changed today, from where your fit on ${dayTxt(S.follow.date, {day:'numeric', month:'long'}) || 'your last visit'} left you, and your plan from here.\n\n${fu.body}\n\n${val('fitter') || 'The fit team'}\nPrecision Fit Studio, Pedal Revolution\n63–67 Bethel Street, Norwich NR2 1NR · 01603 614400\nprecisionfit@pedalrevolution.co.uk`;
  return `Subject: Your Precision Fit report, ${FITS[S.fit].name}\n\nHi ${first},\n\nThanks for coming in for your ${FITS[S.fit].name} with ${val('fitter') || 'us'}. Your report is attached: it has your new bike measurements, before and after photos, and the stretches we talked about.\n\n${fu.body}\n\nRide it for a couple of weeks and let us know how it feels.\n\n${val('fitter') || 'The fit team'}\nPrecision Fit Studio, Pedal Revolution\n63–67 Bethel Street, Norwich NR2 1NR · 01603 614400\nprecisionfit@pedalrevolution.co.uk`;
}

/* ---------------- starting position: the rider's body measurements ---------------- */
function startHTML(){
  const inp = (k, label, unit) => `<div class="fld"><label class="lab" for="i-${k}">${label}</label>${inputHTML(k, {t:'num', unit, label})}</div>`;
  return `<div class="sp-sub">Body measurements</div>
    <div class="sp-grid">${inp('height', 'Height', 'cm')}${inp('inseam', 'Inseam', 'cm')}${inp('shWidth', 'Shoulders', 'cm')}
      ${S.fit === 'std' ? '' : inp('footAng_L', 'Foot angle L', '°') + inp('footAng_R', 'Foot angle R', '°')}</div>
    <p class="hint" style="margin:12px 0 0">The same measurements as the off-bike assessment: change them in either place.</p>
    ${S.fit === 'tt' ? `<div class="sp-sub" style="margin-top:22px">Triathlon starting point</div>
      <div class="grid">${fieldHTML(SG('ability','Ability',['Novice','Finisher','Competitor'],{f:'T'}))}${fieldHTML(SG('distance','Race distance',['Ironman','Long','Sprint'],{f:'T'}))}</div>
      <div class="tts" data-x="ttscore"></div>` : ''}`;
}
// Precision Fit's triathlon form: ability, distance, flexibility and the plank, 0 to 2 each, and +1 where the elbows touch
// at 90°; the total picks the column of starting points (seatpost, knee bend at the bottom, saddle to arm pad drop).
const TT_START = {cols:['0 to 3', '4 to 6', '7 to 10'], rows:[['Aluminium seatpost', '20 mm set back', '20 mm fore', '20 mm fore'], ['Carbon seatpost', '15 mm set back', '15 mm fore', '48 mm fore'],
  ['Saddle height', '40 to 35° knee bend', '35° knee bend', '35 to 30° knee bend'], ['Saddle to arm pad drop', '2 cm drop', '6 cm drop', '10 cm drop']]};
function flexColor(){ const cs = [lightOf('ham_L', 'ham'), lightOf('ham_R', 'ham'), lightOf('backFlex', 'back')].filter(Boolean); return cs.length ? (cs.includes('r') ? 'r' : cs.includes('y') ? 'y' : 'g') : null; }
function ttScore(){
  const pts = {r:0, y:1, g:2}, fl = flexColor(), pl = lightOf('plank', 'plank');
  const parts = [['Ability', val('ability') || null, {Novice:0, Finisher:1, Competitor:2}[val('ability')]], ['Distance', val('distance') || null, {Ironman:0, Long:1, Sprint:2}[val('distance')]],
    ['Flexibility', fl ? CNAME[fl] : null, fl ? pts[fl] : undefined], ['Plank', pl ? `${CNAME[pl]}${num('plank') != null ? ` · ${num('plank')} s` : ''}` : null, pl ? pts[pl] : undefined],
    ['Elbows touch at 90°', val('elbows') || null, val('elbows') === 'Yes' ? 1 : val('elbows') === 'No' ? 0 : undefined]];
  const known = parts.filter(p => p[2] !== undefined), total = known.reduce((a, p) => a + p[2], 0);
  return {parts, total, complete:known.length === parts.length, band:total <= 3 ? 0 : total <= 6 ? 1 : 2};
}
function ttScoreHTML(){
  const t = ttScore();
  return `<div class="tts-parts">${t.parts.map(([n, v, p]) => `<div><span>${esc(n)}</span><b>${v ? esc(v) : '<span class="hint">not yet</span>'}</b><i>${p === undefined ? '–' : '+' + p}</i></div>`).join('')}
      <div class="tts-total"><span>Total</span><b>${t.total}</b><i>${t.complete ? 'of 10' : 'so far'}</i></div></div>
    <div class="tts-tbl"><div></div>${TT_START.cols.map((c, i) => `<div class="tts-h${i === t.band ? ' on' : ''}">${c}</div>`).join('')}
      ${TT_START.rows.map(r => `<div class="tts-r">${esc(r[0])}</div>${r.slice(1).map((x, i) => `<div class="tts-c${i === t.band ? ' on' : ''}">${esc(x)}</div>`).join('')}`).join('')}</div>
    <p class="hint" style="margin:8px 0 0">${t.complete ? `Start from the highlighted column (${TT_START.cols[t.band]}), then fine-tune on the bike.` : 'Flexibility, plank and elbows come from the off-bike assessment; answer the rest to complete the score.'}</p>`;
}

// The stretching plan's lines: "name — how much" (or a colon), each a card in the report
const planLines = () => stretchText().split('\n').map(l => l.trim()).filter(Boolean).map(l => { const m = /^(.+?)\s+[—–-]\s+(.+)$/.exec(l) || /^([^:]+):\s*(.+)$/.exec(l); return m ? {name:m[1], dose:m[2]} : {name:l, dose:''}; });

/* ---------------- the bike set-up card: the report's last page ---------------- */
// The After values a mechanic needs to put the position back (front), and where each is measured from (back): two A5
// halves of one A4 page, to cut along the line and keep with the bike. Only rows with a value appear; with none, no card.
function cardCols(){
  const v = S.v, P = k => v[k + '_post'], has = k => filled(P(k)), mm = k => `${fmt(P(k))} mm`, row = (label, value, sub) => ({label, value, sub});
  const stem = has('stemL') || has('stemA') ? [has('stemL') ? mm('stemL') : '', has('stemA') ? `${P('stemA') > 0 ? '+' : ''}${fmt(P('stemA'))}°` : ''].filter(Boolean).join(' · ') : '';
  const left = [has('sadH') && row('Saddle height', mm('sadH'), 'BB centre to saddle top'), has('setback') && row('Saddle setback', mm('setback'), 'Saddle tip behind BB'),
    has('tilt') && row('Saddle tilt', P('tilt') === 0 ? '0° level' : `${fmt(P('tilt'))}°`), (has('sadModel') || has('sadW')) && row('Saddle', [P('sadModel'), has('sadW') && !String(P('sadModel') || '').includes(String(P('sadW'))) ? `${P('sadW')} mm` : ''].filter(Boolean).join(' · ')),
    has('crank') && row('Crank length', mm('crank')), v.cleatL && row('Cleat, left', v.cleatL)].filter(Boolean);
  const right = S.fit === 'tt'
    ? [has('padStack') && row('Arm pad stack', mm('padStack')), has('padReach') && row('Arm pad reach', mm('padReach')), has('padDrop') && row('Saddle to arm pad drop', mm('padDrop')),
       has('padW') && row('Arm pad width', mm('padW'), 'Centre to centre'), has('extLen') && row('Extension', [mm('extLen'), has('extA') ? `${fmt(P('extA'))}°` : ''].filter(Boolean).join(' · ')),
       stem && row('Stem', stem), v.cleatR && row('Cleat, right', v.cleatR)]
    : [has('tipBar') && row('Saddle tip to bar', mm('tipBar')), has('tipShifter') && row('Saddle tip to shifter', mm('tipShifter')),
       has('drop') && row('Saddle to bar drop', mm('drop')), has('frontH') && row('Front end height', mm('frontH'), 'Front axle to centre of bar'),
       stem && row('Stem', stem), has('spacers') && row('Headset spacers', mm('spacers')),
       has('barW') && row('Handlebar width', mm('barW')), v.cleatR && row('Cleat, right', v.cleatR)];
  return [left, right.filter(Boolean)];
}
// The bike on the card's back, drawn in millimetres from the BB (x forward, y up) and scaled into the picture: a road
// bike, or a TT bike for a TT fit. Where the rider's numbers decide a place (saddle height and setback or nose, pad
// stack and reach, extension) the drawing uses them, so the marks sit where the numbers say; the frame itself is a
// typical 56. Inline attributes only: in the PDF it's drawn as a picture, away from the page's styles.
function bikeSVG(){
  const v = S.v, num2 = k => isNum(v[k + '_post']) ? v[k + '_post'] : null, tt = S.fit === 'tt';
  const k = 0.36, OX = 290, OY = 330, X = x => (OX + x * k).toFixed(1), Y = y => (OY - y * k).toFixed(1), P = (x, y) => `${X(x)} ${Y(y)}`;
  const INK = '#1c1f24', RED = '#ed1c24', MUTE = '#676b73';
  const line = (pts, w, col = INK, extra = '') => `<path d="M${pts.map(p => P(p[0], p[1])).join(' L')}" stroke="${col}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
  const circ = (x, y, r, w, col = INK, fill = 'none') => `<circle cx="${X(x)}" cy="${Y(y)}" r="${(r * k).toFixed(1)}" stroke="${col}" stroke-width="${w}" fill="${fill}"/>`;
  const label = (x, y, s, anchor = 'start', col = RED, size = 16) => `<text x="${X(x)}" y="${Y(y)}" text-anchor="${anchor}" fill="${col}" font-family="Barlow Condensed, Arial Narrow, sans-serif" font-weight="700" font-size="${size}" stroke="#ffffff" stroke-width="4" stroke-linejoin="round" paint-order="stroke">${esc(s)}</text>`;
  const note = (x, y, s, anchor = 'middle') => `<text x="${X(x)}" y="${Y(y)}" text-anchor="${anchor}" fill="${MUTE}" font-family="Barlow, Arial, sans-serif" font-size="12">${esc(s)}</text>`;
  const dimH = (x1, x2, y, tick = 14) => line([[x1, y], [x2, y]], 2, RED) + line([[x1, y - tick], [x1, y + tick]], 2, RED) + line([[x2, y - tick], [x2, y + tick]], 2, RED);
  const dimV = (x, y1, y2, tick = 14) => line([[x, y1], [x, y2]], 2, RED) + line([[x - tick, y1], [x + tick, y1]], 2, RED) + line([[x - tick, y2], [x + tick, y2]], 2, RED);
  const guide = (pts) => line(pts, 1.4, RED, 'stroke-dasharray="5 5"');
  const R = 340, rearAx = [-404, 70], frontAx = tt ? [600, 70] : [591, 70];
  const sta = (tt ? 78 : 73.5) * Math.PI / 180, ax = [-Math.cos(sta), Math.sin(sta)];
  const H = num2('sadH') ?? 734, seat = [ax[0] * H, ax[1] * H];                       // saddle top, on the seat tube's line
  const back = tt ? (num2('nose') ?? 50) : (num2('setback') ?? 55);                   // saddle tip (or nose) behind the BB
  const sLen = tt ? 250 : 270, tip = [-back, seat[1]], tail = [-back - sLen, seat[1]];
  let g = '';
  // wheels: tyre, rim, hub (a TT bike: a disc behind, a deep rim in front)
  if (tt){
    g += circ(rearAx[0], rearAx[1], 318, 0, 'none', '#d9dbdf') + circ(rearAx[0], rearAx[1], 34, 2, '#b9bdc4', '#cfd2d7');
    g += circ(frontAx[0], frontAx[1], 276, 74 * k, '#d5d8dc') + circ(frontAx[0], frontAx[1], 238, 1.2, '#b9bdc4');   // deep rim
  } else {
    for (const a of [rearAx, frontAx]){ g += circ(a[0], a[1], 312, 2.5, '#8a9099'); for (let i = 0; i < 16; i++){ const t = i * Math.PI / 8; g += line([[a[0] + 14 * Math.cos(t), a[1] + 14 * Math.sin(t)], [a[0] + 305 * Math.cos(t + .35), a[1] + 305 * Math.sin(t + .35)]], .6, '#a9aeb5'); } }
  }
  for (const a of [rearAx, frontAx]) g += circ(a[0], a[1], R - 12, 9, INK) + circ(a[0], a[1], 16, 3, INK, '#ffffff');
  // frame
  const w = tt ? 13 : 8.5;
  const cluster = tt ? [ax[0] * 470, ax[1] * 470] : [ax[0] * 540, ax[1] * 540];
  const htTop = tt ? [410, 515] : [385, 575], hta = 73 * Math.PI / 180, htLen = tt ? 115 : 165;
  const htBot = [htTop[0] + Math.cos(hta) * htLen, htTop[1] - Math.sin(hta) * htLen];
  g += line([rearAx, [0, 0]], w * .75) + line([rearAx, cluster], w * .65);                  // chain and seat stays
  g += line([[0, 0], cluster], w) + line([[cluster[0] + 6, cluster[1] - 10], [htTop[0] - 4, htTop[1] - 14]], w);   // seat tube, top tube
  g += line([[0, 0], htBot], w * 1.15) + line([htTop, htBot], w * 1.25);                   // down tube, head tube
  // fork: down the steering axis, curving forward to the axle (its rake)
  const axisX = htBot[0] + (htBot[1] - frontAx[1]) / Math.tan(hta), fc = [axisX, frontAx[1] + (htBot[1] - frontAx[1]) * .3];
  g += `<path d="M${P(htBot[0], htBot[1])} Q${P(fc[0], fc[1])} ${P(frontAx[0], frontAx[1])}" stroke="${INK}" stroke-width="${w * .7}" fill="none" stroke-linecap="round"/>`;
  // seatpost and saddle (on the post's line, where the numbers put it)
  g += line([[cluster[0] - 2, cluster[1]], [seat[0], seat[1] - 18]], tt ? 9 : 6, '#3a3e45');
  g += `<path d="M${P(tail[0], tail[1] - 8)} Q${P(tail[0] + 30, tail[1] + 22)} ${P(tail[0] + 90, tail[1] + 16)} L${P(tip[0] - 40, tip[1] + 6)} Q${P(tip[0], tip[1] + 4)} ${P(tip[0] + 6, tip[1] - 4)} L${P(tail[0] + 20, tail[1] - 16)} Z" fill="${INK}"/>`;
  g += line([[seat[0] - 40, seat[1] - 14], [seat[0] + 40, seat[1] - 14]], 3, '#3a3e45');
  // crankset: chainring, crank, pedal
  const crank = num2('crank') ?? 170, ca = -68 * Math.PI / 180, pedal = [Math.cos(ca) * crank, Math.sin(ca) * crank];
  g += circ(0, 0, 104, 3.5, INK) + circ(0, 0, 92, 1, '#8a9099');
  g += line([[0, 0], pedal], 7, '#2a2e35') + line([[pedal[0] - 45, pedal[1]], [pedal[0] + 45, pedal[1]]], 6, '#2a2e35') + circ(0, 0, 22, 0, 'none', INK);
  // cockpit
  let barPoint, cockpit = '';
  if (!tt){
    const sp = num2('spacers') ?? 25, steerTop = [htTop[0] - Math.cos(hta) * (sp + 12), htTop[1] + Math.sin(hta) * (sp + 12)];
    const stemL = num2('stemL') ?? 100, stemA = ((num2('stemA') ?? -7) + 17) * Math.PI / 180;   // stem angle from the steerer's normal
    const clamp = [steerTop[0] + Math.cos(stemA) * stemL, steerTop[1] + Math.sin(stemA) * stemL];
    cockpit += line([htTop, steerTop], 10, '#3a3e45') + line([steerTop, clamp], 11, INK);
    // drop bar: forward to the hoods' bend, down the drop, back underneath
    cockpit += `<path d="M${P(clamp[0], clamp[1])} C${P(clamp[0] + 90, clamp[1] + 4)} ${P(clamp[0] + 112, clamp[1] - 30)} ${P(clamp[0] + 100, clamp[1] - 70)} C${P(clamp[0] + 88, clamp[1] - 120)} ${P(clamp[0] + 50, clamp[1] - 132)} ${P(clamp[0] + 8, clamp[1] - 122)}" stroke="${INK}" stroke-width="7" fill="none" stroke-linecap="round"/>`;
    cockpit += `<path d="M${P(clamp[0] + 70, clamp[1] + 2)} Q${P(clamp[0] + 96, clamp[1] + 30)} ${P(clamp[0] + 110, clamp[1] + 18)} L${P(clamp[0] + 104, clamp[1] - 26)} Z" fill="${INK}"/>`;   // hood
    barPoint = clamp;
  } else {
    const padStack = num2('padStack') ?? 620, padReach = num2('padReach') ?? 430, extLen = num2('extLen') ?? 300, extA = (num2('extA') ?? 10) * Math.PI / 180;
    const stemEnd = [htTop[0] + 70, htTop[1] - 8], pad = [padReach, padStack], padFront = [padReach + 110, padStack];
    const extTip = [padReach + Math.cos(extA) * extLen, padStack - 20 + Math.sin(extA) * extLen];
    cockpit += line([[htTop[0] - 6, htTop[1] + 4], stemEnd], 12, INK);
    cockpit += `<path d="M${P(stemEnd[0], stemEnd[1])} C${P(stemEnd[0] + 80, stemEnd[1] - 4)} ${P(stemEnd[0] + 110, stemEnd[1] - 30)} ${P(stemEnd[0] + 120, stemEnd[1] - 70)}" stroke="${INK}" stroke-width="9" fill="none" stroke-linecap="round"/>`;   // base bar
    cockpit += line([[pad[0] + 40, stemEnd[1] + 4], [pad[0] + 40, padStack - 20]], 8, '#3a3e45');    // riser to the pads
    cockpit += line([pad, padFront], 12, INK) + line([[pad[0] + 20, padStack - 20], extTip], 6, INK) + line([extTip, [extTip[0] - 6, extTip[1] + 30]], 6, INK);   // pad, extension, hand
    barPoint = pad;
    // TT marks: pad stack and reach (from the BB), the extension, the nose
    g += cockpit;
    // (pad stack beside the front wheel, clear of the rim: from the BB's height to the pad's)
    const xs = frontAx[0] + R + 30;
    g += guide([[0, 0], [xs + 16, 0]]) + guide([[pad[0], padStack + 16], [pad[0], 0]]) + guide([[padFront[0], padStack], [xs + 16, padStack]]);
    g += dimV(xs, 0, padStack) + label(xs + 14, padStack / 2 + 40, 'Pad stack') + label(xs + 14, padStack / 2 - 4, fmt(padStack));
    g += guide([[0, 0], [0, padStack + 130]]) + dimH(0, pad[0], padStack + 110) + label(pad[0] / 2, padStack + 126, `Pad reach ${fmt(padReach)}`, 'middle');
    if (num2('extLen') != null) g += label(extTip[0] + 10, extTip[1] + 10, `Extension ${fmt(extLen)}`);
    if (num2('extFront') != null) g += dimH(0, extTip[0], padStack + 210) + label(extTip[0] / 2 + 60, padStack + 226, `Tip ahead of BB ${fmt(num2('extFront'))}`, 'middle');
    if (num2('nose') != null) g += guide([[0, seat[1] + 60], [0, padStack + 130]]) + dimH(tip[0], 0, seat[1] + 60) + label(tip[0] - 20, seat[1] + 76, `Nose behind BB ${fmt(back)}`, 'end');
  }
  if (!tt){
    g += cockpit;
    const reach = num2('tipBar');
    if (num2('setback') != null) g += guide([[0, 0], [0, seat[1] + 100]]) + dimH(Math.min(tip[0], 0), Math.max(tip[0], 0), seat[1] + 60) + label(Math.max(tip[0], 0) + 24, seat[1] + 54, `Setback ${fmt(back)}`);
    if (reach != null) g += dimH(tip[0], barPoint[0], seat[1] + 150) + label((tip[0] + barPoint[0]) / 2, seat[1] + 166, `Saddle tip to bar ${fmt(reach)}`, 'middle');
    if (num2('drop') != null){
      const xr = barPoint[0] + 200;
      g += guide([[tip[0] + 30, seat[1]], [xr + 20, seat[1]]]) + guide([[barPoint[0] + 20, barPoint[1]], [xr + 20, barPoint[1]]]);
      g += dimV(xr, barPoint[1], seat[1], 10) + label(xr + 26, (barPoint[1] + seat[1]) / 2 - 8, `Drop ${fmt(num2('drop'))}`);
    }
  }
  // saddle height, along the seat tube's line, both bikes
  if (num2('sadH') != null){
    const at = H * 0.72, pt = [ax[0] * at, ax[1] * at];
    g += line([[0, 0], seat], 2, RED, 'stroke-dasharray="7 5"') + line([[pt[0] - 150, pt[1]], pt], 1.6, RED);
    g += label(pt[0] - 160, pt[1] - 6, `Saddle height ${fmt(H)}`, 'end');
  }
  g += note(0, -200, 'BB centre') + (num2('crank') != null ? note(pedal[0] + 70, pedal[1] - 10, `Crank ${fmt(crank)}`, 'start') : '');
  return `<svg viewBox="0 0 760 440" width="714" height="413" xmlns="http://www.w3.org/2000/svg">${g}</svg>`;
}
function cardPages(){
  const v = S.v, P = k => v[k + '_post'], name = fullName() || 'Rider';
  const when = v.date ? new Date(v.date + 'T12:00:00').toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric'}) : '';
  const [L, Rr] = cardCols(), rows = list => list.map(r => `<div class="sc-row${String(r.value).length > 20 ? ' long' : ''}"><span>${esc(r.label)}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</span><b>${esc(r.value)}</b></div>`).join('');
  const front = `<div class="sc-page"><div class="sc-band"><img src="${LOGO}" alt=""><div><div class="k">Keep this with your bike</div><div class="t">Bike set-up card</div></div></div>
    <div class="sc-who"><div>Rider<b>${esc(name)}</b></div><div>Bike<b>${esc([v.bike, v.frame].filter(Boolean).join(' · ') || '–')}</b></div><div>Fitted<b>${esc([when, v.fitter].filter(Boolean).join(' · '))}</b></div></div>
    <div class="sc-grid"><div>${L.length ? '<h4>Saddle &amp; pedals</h4>' : ''}${rows(L)}</div><div>${Rr.length ? '<h4>Cockpit &amp; reach</h4>' : ''}${rows(Rr)}</div></div>
    ${!L.length && !Rr.length ? '<p class="sc-empty">Add the bike’s After measurements to fill this card.</p>' : ''}
    <div class="sc-foot"><b>After a service or travel</b> · Use these fitted values to restore your position. Check the full report for any longer-term targets.<br>Pedal Revolution · 63–67 Bethel Street, Norwich · 01603 614400</div></div>`;
  // the back: where each is measured from, with this rider's numbers on it
  const svg = bikeSVG();
  const reference = S.fit !== 'tt' && filled(P('frontH'))
    ? 'All in millimetres, with the bike level. Front end height: front axle to centre of bar. Other reference points are shown below.'
    : 'All in millimetres, from the centre of the bottom bracket (BB) and the top of the saddle, with the bike level.';
  const back = `<div class="sc-page"><div class="sc-back"><h3>Where we measure from</h3><p>${reference}</p>${svg}</div>
    <div class="sc-foot">Measured at Pedal Revolution’s Precision Fit Studio${when ? ` on ${esc(when)}` : ''}. Your full fit report has the angles behind these numbers.</div></div>`;
  return [front, back];
}
/* ---------------- feet, standing: the form's footprints, a line drawn along each foot ---------------- */
// Each foot is drawn in a 100 × 200 box, seen from above (the left foot's big toe on its right, the inside). The line
// runs from the middle of the heel (50, 180) along the foot; its angle from straight ahead is the foot angle, toe out
// counted positive (footAng_L / footAng_R, the boxes beneath). Drag on a foot to draw it; type an angle to set it.
// Inline attributes only, so the report's copy draws the same in the PDF.
const FOOT_PATH = 'M48 196C32 196 26 184 27 168C28 152 36 140 36 124C36 110 22 96 22 76C22 54 40 44 56 46C74 48 82 62 80 84C78 108 70 128 70 150C70 172 66 196 48 196Z';
const FOOT_TOES = [[34, 30, 10, 13], [52, 22, 6, 8], [63, 26, 5.5, 7], [72, 33, 5, 6], [79, 42, 4.5, 5.5]];
const FOOT_X = {L:30, R:170}, FOOT_Y = 26, HEEL = [50, 180], FOOT_LINE = 156;
function footShape(side){
  const m = side === 'L' ? ' transform="translate(100 0) scale(-1 1)"' : '';   // (the left foot: the right one turned over)
  return `<g${m}><path d="${FOOT_PATH}" fill="#c3c6cb"/>${FOOT_TOES.map(([x, y, rx, ry]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#c3c6cb"/>`).join('')}</g>`;
}
// a foot's angle (toe out +) as the direction of its line in the drawing, and back
const footEnd = (side, out) => { const a = (side === 'L' ? -out : out) * Math.PI / 180; return [HEEL[0] + Math.sin(a) * FOOT_LINE, HEEL[1] - Math.cos(a) * FOOT_LINE]; };
const footOut = (side, x, y) => { const d = Math.atan2(x - HEEL[0], HEEL[1] - y) * 180 / Math.PI; return Math.max(-45, Math.min(45, Math.round(side === 'L' ? -d : d))); };
const footWord = out => out == null ? 'Not drawn yet' : out === 0 ? 'Straight' : `${Math.abs(out)}° toe ${out > 0 ? 'out' : 'in'}`;
function feetSVG(mode){
  const rider = mode !== 'example', W = 300, H = 250;
  const foot = side => {
    const out = rider ? num('footAng_' + side) : 0, [ex, ey] = out == null ? [0, 0] : footEnd(side, out);
    const line = out == null ? '' : rider
      ? `<line x1="${HEEL[0]}" y1="${HEEL[1]}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}" stroke="#e3141c" stroke-width="3.2" stroke-linecap="round"/><circle cx="${HEEL[0]}" cy="${HEEL[1]}" r="4.5" fill="#e3141c"/>`
      : `<line x1="50" y1="180" x2="50" y2="24" stroke="#8a8f97" stroke-width="2"/><circle cx="50" cy="180" r="3.5" fill="#8a8f97"/>`;
    const guide = rider ? `<line x1="50" y1="186" x2="50" y2="14" stroke="#9aa0a8" stroke-width="1" stroke-dasharray="3 4"/>` : '';
    return `<g transform="translate(${FOOT_X[side]} ${FOOT_Y})" ${rider && mode === 'rider' ? `data-footpad="${side}" style="cursor:crosshair"` : ''}>
      <rect x="-14" y="-14" width="128" height="222" fill="transparent"/>${footShape(side)}${guide}${line}</g>
      <text x="${FOOT_X[side] + 50}" y="${H - 8}" text-anchor="middle" font-family="Barlow, Arial, sans-serif" font-size="13" font-weight="700" fill="#3a3f47">${side}${mode === 'report' ? ` · ${esc(footWord(out))}` : ''}</text>`;
  };
  const divider = `<line x1="${W / 2}" y1="8" x2="${W / 2}" y2="${H - 26}" stroke="${rider ? '#3a3f47' : '#9aa0a8'}" stroke-width="${rider ? 2 : 1.4}" ${rider ? '' : 'stroke-dasharray="3 3"'}/>`;
  // (its own size on it, so it's never the page's full width, whatever styles the browser has: the rider's 420 wide, the example 110)
  const size = mode === 'report' ? 'width="300" height="250"' : mode === 'example' ? 'width="110" height="92" style="max-width:100%;height:auto"' : 'width="420" height="350" style="max-width:100%;height:auto"';
  return `<svg viewBox="0 0 ${W} ${H}" ${size} xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${rider ? 'The rider’s feet, standing, with a line along each foot' : 'Neutral example: a straight line along each foot'}">
    <rect x="1" y="1" width="${W - 2}" height="${H - 2}" fill="#ffffff" stroke="#d6d3ce" stroke-width="1.5" rx="6"/>${divider}${foot('L')}${foot('R')}</svg>`;
}
function feetHTML(){
  const box = (side, name) => `<div class="fa"><label class="fa-l" for="i-footAng_${side}">${name}</label>
      ${inputHTML('footAng_' + side, {t:'num', unit:'°', label:name + ' angle'})}<span class="fa-w" data-x="footword" data-k="${side}">${esc(footWord(num('footAng_' + side)))}</span></div>`;
  return `<div class="fld wide"><span class="lab">Foot angle standing</span>
    <div class="feet"><figure class="feet-rider"><div data-x="feetdraw">${feetSVG('rider')}</div><figcaption>Drag along each foot from the heel to draw its line. Toe out counts +, toe in −.</figcaption></figure>
      <div class="feet-side">${box('L', 'Left foot')}${box('R', 'Right foot')}
        <figure class="feet-ex">${feetSVG('example')}<figcaption><b>Neutral</b> The line runs straight along the foot, heel to second toe.</figcaption></figure></div></div></div>`;
}
// drawing a line: from the heel to wherever the finger is, until it lifts
let FOOTDRAG = null;
function footAt(e, g){
  const svg = g.ownerSVGElement, pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
  const p = pt.matrixTransform(g.getScreenCTM().inverse());
  return footOut(g.dataset.footpad, p.x, p.y);
}
function footSet(side, out){
  S.v['footAng_' + side] = out;
  const inp = $('#i-footAng_' + side); if (inp) inp.value = out;
  const box = $('[data-x="feetdraw"]'); if (box) box.innerHTML = feetSVG('rider');
  const w = $(`[data-x="footword"][data-k="${side}"]`); if (w) w.textContent = footWord(out);
}
document.addEventListener('pointerdown', e => {
  const g = e.target.closest && e.target.closest('[data-footpad]'); if (!g) return;
  e.preventDefault(); FOOTDRAG = g.dataset.footpad; footSet(FOOTDRAG, footAt(e, g));
});
document.addEventListener('pointermove', e => {
  if (!FOOTDRAG) return;
  const g = $(`[data-footpad="${FOOTDRAG}"]`); if (g){ e.preventDefault(); footSet(FOOTDRAG, footAt(e, g)); }
}, {passive:false});
['pointerup', 'pointercancel'].forEach(n => document.addEventListener(n, () => { if (FOOTDRAG){ FOOTDRAG = null; save(); refresh(); renderRail(); } }));

/* ---------------- client report ---------------- */
/* The client's report: its sections one after another down A4 pages, a new page only where the next one won't fit. A
   table or list of angles carries on over a page (its heading again, marked continued); anything else moves whole. Each
   block is measured as it'll be drawn (in #cap, at the page's width), so the preview and the PDF are the same pages. */
const PAGE_H = 1123, FOOT_H = 70, TOP_PAD = 26, SAFE = 4;
function reportBlocks(){
  const v = S.v;
  const ch = changes(), A = anglesList(), Ls = lights(), u = x => x === '°' ? '°' : ' ' + x;
  const sec = (title, body) => `<div class="rp-sec">${title ? `<h3 class="rp-h">${title}</h3>` : ''}${body}</div>`;
  const B = [];
  const FU = !!S.follow, was = FU ? 'At your fit' : 'Pre-fit', now = FU ? 'Today' : 'Post-fit';
  const metaI = [['Bike', v.bike, 'w'], ['Frame size', v.frame], ['Pedals', v.pedals], ['Shoes', v.shoes]].filter(x => filled(x[1]));
  const equipment = metaI.map(([label, value, wide]) => `<div${wide ? ' class="w"' : ''}><span>${label}</span><b>${esc(value)}</b></div>`).join('');
  const ranged = A.filter(a => a.r && a.post != null), inR = ranged.filter(a => a.post >= a.r[0] && a.post <= a.r[1]).length;
  const nCh = ch.length, fu0 = followUp();
  const measured = BIKE.filter(r => applies(r) && r.t !== 'text' && isNum(v[r.k + '_post'])).length;
  const glance = [ranged.length ? [`${inR}<small>/${ranged.length}</small>`, 'angles in range after the fit'] : null,
    nCh ? [String(nCh), nCh === 1 ? 'measurement changed' : 'measurements changed'] :
      measured ? [String(measured), measured === 1 ? 'measurement recorded' : 'measurements recorded'] : null,
    fu0.date ? [fu0.date.toLocaleDateString('en-GB', {day:'numeric', month:'short'}), 'free follow-up due'] : null].filter(Boolean);
  B.push({html:`${glance.length > 1 ? `<div class="rp-glance" style="grid-template-columns:repeat(${glance.length},minmax(0,1fr))">${glance.map(([n, l]) => `<div><b>${n}</b><span>${esc(l)}</span></div>`).join('')}</div>` : ''}
    ${equipment ? `<div class="rp-panel"><div class="rp-meta">${equipment}</div></div>` : ''}`});
  if (FU && (v.since || v.sinceNote)) B.push({html:sec('Since your fit', `${v.since ? `<p class="rp-p"><b>How it’s felt:</b> ${esc(v.since)}</p>` : ''}${v.sinceNote ? `<p class="rp-p">${esc(v.sinceNote)}</p>` : ''}`)});
  if (FU && !ch.length) B.push({html:sec('Changes today', '<p class="rp-p">Your position is as your fit left it: no changes were needed.</p>')});
  if (ch.length) B.push({html:sec(FU ? 'Changes today' : 'Key changes', `<div class="rp-kcs" style="grid-template-columns:repeat(${Math.min(4,ch.length)},minmax(0,1fr))">${ch.slice(0, 4).map(x => `<div class="rp-kc"><span>${esc(x.r.label)}</span><b><small>${fmt(v[x.r.k + '_pre'])}</small><em>→</em>${fmt(v[x.r.k + '_post'])}${u(x.r.u)}</b><i>${x.txt}</i></div>`).join('')}</div>`)});
  if (v.summary) B.push({title:'What we changed and why', text:v.summary});
  if (A.length) B.push({title:'Your position on the bike', head:`<div class="rp-key"><span><i class="k-pre"></i>${FU ? 'Where your fit left you' : 'Before the fit'}</span><span><i class="k-post"></i>${FU ? 'Today' : 'After'}</span><span><i class="k-band"></i>The range we aim for</span></div>`, foot:'',
    rows:A.map(a => { const ok = a.r && a.post != null ? a.post >= a.r[0] && a.post <= a.r[1] : null;
      return `<div class="rp-ang"><div><div class="nm">${esc(a.label)}</div><div class="angle-guide">${a.r ? guideTxt(a.r, a.u) : 'Recorded'}</div></div>
        <div class="val"><span>${a.pre != null ? fmt(a.pre) + u(a.u) : '–'}</span> → <b>${a.post != null ? fmt(a.post) + u(a.u) : '–'}</b></div>
        <div>${gaugeOnly(a.k)}</div><div>${ok == null ? '' : `<span class="rp-pill ${ok ? 'g' : 'r'}">${ok ? 'In range' : 'Outside'}</span>`}</div></div>`; })});
  const cell = (r, k) => esc(r.t === 'text' ? v[k] ?? '' : v[k] != null && v[k] !== '' ? fmt(v[k]) + u(r.u) : '') || '–';
  const rows = BIKE.filter(applies).filter(r => ['pre','post','ideal'].some(phase => filled(v[r.k + '_' + phase])));
  const showIdeal = rows.some(r => filled(v[r.k + '_ideal']));
  let group = '';
  const bike = rows.map(r => {
    const d = deltaOf(r);
    const heading = r.g && r.g !== group ? `<tr class="g"><td colspan="${showIdeal ? 5 : 4}">${esc(r.g)}</td></tr>` : '';
    group = r.g || group;
    return `${heading}<tr><td>${esc(r.label)}</td><td>${cell(r, r.k + '_pre')}</td><td class="c">${cell(r, r.k + '_post')}</td>${showIdeal ? `<td>${cell(r, r.k + '_ideal')}</td>` : ''}<td class="${d.ch ? 'ch' : 'same'}">${d.txt === '–' ? '' : d.txt}</td></tr>`;
  });
  const TH = `<table class="rp-tbl"><thead><tr><th style="width:${showIdeal ? 27 : 32}%">Measurement</th><th>${was}</th><th>${now}</th>${showIdeal ? '<th>Ideal</th>' : ''}<th style="width:13%">Change</th></tr></thead><tbody>`;
  const heightNote = S.fit !== 'tt' && (filled(v.frontH_pre) || filled(v.frontH_post)) ? ' Front end height is measured from the front axle to the centre of the bar.' : '';
  if (bike.length) B.push({title:'Bike measurements', groups:rows.map(r => r.g), columns:showIdeal ? 5 : 4, head:TH, foot:'</tbody></table>', rows:bike,
    tail:`<p class="rp-note">All measurements in millimetres unless shown.${heightNote}${showIdeal ? ' Ideal values are targets to work towards as you adapt to the fit.' : ''} Use ${FU ? 'today’s' : 'the post-fit'} values to restore your position after a service.</p>`});
  if (v.cleatL || v.cleatR) B.push({html:sec('Cleats', `<dl class="rp-dl"><dt>Left</dt><dd>${esc(v.cleatL || '–')}</dd><dt>Right</dt><dd>${esc(v.cleatR || '–')}</dd></dl>`)});
  if (S.fit === 'tt'){ const t = ttScore(); if (t.complete) B.push({html:sec('Triathlon starting point', `<p class="rp-p">Score ${t.total} of 10 (${esc(TT_START.cols[t.band])}): ${TT_START.rows.map(r => `${esc(r[0].toLowerCase())} ${esc(r[t.band + 1])}`).join(', ')}.</p>`)}); }
  const pains = Object.entries(S.pain).filter(([, x]) => x);
  const obs = [['Arch height (L / R)', S.fit !== 'std' && [v.arch_L, v.arch_R].some(Boolean) ? `${v.arch_L || '–'} / ${v.arch_R || '–'}` : ''], ['Knee alignment (L / R)', S.fit !== 'std' && (v.knee_L || v.knee_R) ? `${v.knee_L || '–'} / ${v.knee_R || '–'}` : ''],
    ['Lower leg (L / R)', S.fit !== 'std' && (v.lowerLeg_L || v.lowerLeg_R) ? `${v.lowerLeg_L || '–'} / ${v.lowerLeg_R || '–'}` : ''],
    ['Pelvis', S.fit !== 'std' ? v.pelvis : ''], ['Hip width', S.fit !== 'std' && isNum(v.hipW) ? v.hipW + ' cm' : ''],
    ['Thigh diameter (L / R)', S.fit !== 'std' && (isNum(v.thigh_L) || isNum(v.thigh_R)) ? `${fmt(v.thigh_L)} / ${fmt(v.thigh_R)} cm` : ''],
    ['Selle Italia saddle', S.fit !== 'std' ? v.idSaddle : ''], ['Sit-bone width', v.ischialW || (isNum(v.ischial) ? v.ischial + ' mm' : '')], ['Shoulder width', isNum(v.shWidth) ? v.shWidth + ' cm' : ''],
    ['Shoulders drawn forward', S.fit !== 'std' ? v.shFwd : ''], ['Inseam', isNum(v.inseam) ? v.inseam + ' cm' : ''], ['Knee tracking on bike (L / R)', S.fit !== 'std' && (v.kneeTrack_L || v.kneeTrack_R) ? `${v.kneeTrack_L || '–'} / ${v.kneeTrack_R || '–'}` : '']].filter(x => x[1]);
  if (Ls.length || obs.length) B.push({html:`<div class="rp-two">${Ls.length ? sec('Mobility & stability', `<ul class="rp-lst">${Ls.map(x => `<li><span>${esc(x.label)}</span><span><span style="margin-right:8px;font-variant-numeric:tabular-nums">${esc(x.v)}</span><span class="rp-pill ${x.c}">${CNAME[x.c]}</span></span></li>`).join('')}</ul>`) : ''}
    ${obs.length ? sec('Posture & alignment', `<ul class="rp-lst">${obs.map(x => `<li><span>${esc(x[0])}</span><b>${esc(x[1])}</b></li>`).join('')}</ul>`) : ''}</div>`});
  if (S.fit !== 'std' && (num('footAng_L') != null || num('footAng_R') != null))
    B.push({html:sec('Foot angle standing', `<div style="display:flex;gap:22px;align-items:center">${feetSVG('report')}<p class="rp-p" style="flex:1">The line runs along each foot from the heel. Your cleats are rotated to match it, so your feet sit on the pedals the way they stand naturally.<br><br><b>Left:</b> ${esc(footWord(num('footAng_L')))}<br><b>Right:</b> ${esc(footWord(num('footAng_R')))}</p></div>`)});
  const told = [v.goals && v.goals.length ? `<p class="rp-p"><b>Goals:</b> ${esc(v.goals.join(', '))}${v.goalNote ? '. ' + esc(v.goalNote) : ''}</p>` : '',
    pains.length ? `<p class="rp-p"><b>Discomfort:</b> ${pains.map(([k, x]) => `<span class="rp-pill ${x === 2 ? 'r' : 'y'}" style="margin-right:4px">${PAIN[k]}${x === 2 ? ' · painful' : ''}</span>`).join(' ')}</p>` : '',
    v.problems ? `<p class="rp-p">${esc(v.problems)}</p>` : '', v.activities ? `<p class="rp-p"><b>Current weekly activities:</b> ${esc(v.activities)}</p>` : '',
    INJ.some(([k]) => filled(v[k])) ? `<p class="rp-p rp-sub">Injuries & special notes</p><dl class="rp-dl">${INJ.filter(([k]) => filled(v[k])).map(([k, l]) => `<dt>${esc(l)}</dt><dd>${esc(v[k])}</dd>`).join('')}</dl>` : ''].join('');
  if (told) B.push({html:sec('What you told us', told)});
  if (v.fitNotes) B.push({title:'Fitter’s notes', text:v.fitNotes});
  const photoStart = B.length;
  // (each line of the plan a card: what's before a dash or colon its name, what's after how much)
  const st = planLines();
  const fu = followUp(), prods = S.products.filter(p => p.n);
  if (st.length) B.push({title:'Stretching & strengthening', head:'<div class="rp-plan">', foot:'</div>',
    rows:st.map((x, i) => `<div><em>${i + 1}</em><b>${esc(x.name)}</b>${x.dose ? `<span>${esc(x.dose)}</span>` : ''}</div>`)});
  if (prods.length) B.push({title:'Recommended for you', head:'<ul class="rp-lst">', foot:'</ul>',
    rows:prods.map(p => `<li><span>${esc(p.n)}</span><b>${p.p ? '£' + esc(p.p) : ''}</b></li>`)});
  // (settling in and the follow-up kept together: the report never ends on the follow-up alone)
  B.push({html:sec('Settling in', '<p class="rp-p">Allow two to three weeks to get used to your new position. Start with shorter rides and build up gradually. Note how you feel as you ride. If you notice sharp or lasting pain, stop and get in touch.</p>') + `<div class="rp-cta">${fu.date ? `<div class="rp-cal"><span>${fu.date.toLocaleDateString('en-GB', {month:'short'})}</span><b>${fu.date.getDate()}</b></div>` : ''}<div style="flex:1"><b>${esc(fu.title)}</b><span>${esc(fu.body)}</span></div><div class="rp-ct"><a href="tel:+441603614400">01603 614400</a><a href="mailto:precisionfit@pedalrevolution.co.uk">precisionfit@pedalrevolution.co.uk</a></div></div>`});
  return {blocks:B, photoStart};
}
function reportPhotoBlocks(photos){
  const available = photos.filter(photo => photo.src);
  const card = (photo, big) => `<div class="rp-ph${big ? ' big' : ''}"><div class="im" style="background-image:url(${esc(JSON.stringify(photo._comp || photo.src))})"></div><b>${esc(photo.tag)}</b>${photo.cap ? `<span>${esc(photo.cap)}</span>` : ''}</div>`;
  const pairs = [['Before & after · right side', ['Before · right side', 'After · right side']], ['Before & after · left side', ['Before · left side', 'After · left side']]]
    .map(([title, tags]) => [title, tags.map(tag => available.find(photo => photo.tag === tag)).filter(Boolean)]).filter(([, pair]) => pair.length);
  const side = pairs.flatMap(([, pair]) => pair), rest = available.filter(photo => !side.includes(photo));
  const group = (title, items, big = false) => ({html:`<div class="rp-sec">${title ? `<h3 class="rp-h">${title}</h3>` : ''}<div class="rp-photos">${items.map(photo => card(photo, big)).join('')}</div></div>`});
  const blocks = pairs.map(([title, pair]) => group(pair.length === 2 ? title : 'Fit photo', pair, true));
  for (let i = 0; i < rest.length; i += 2) blocks.push(group(i === 0 ? 'Fit photos' : '', rest.slice(i, i + 2)));
  return blocks;
}
function rowsBlock(b, start, end){
  const title = `<h3 class="rp-h">${esc(b.title)}${start ? '<span class="rp-cont">continued</span>' : ''}</h3>`;
  const group = b.groups?.[start];
  const carry = start && group && group === b.groups[start - 1]
    ? `<tr class="g"><td colspan="${b.columns}">${esc(group)}</td></tr>` : '';
  const body = b.text ? `<p class="rp-p">${esc(b.text.slice(start, end))}</p>`
    : b.head + carry + b.rows.slice(start, end).join('') + b.foot + (end === b.rows.length ? b.tail || '' : '');
  return `<div class="rp-sec">${title}${body}</div>`;
}
// Collect every value derived from the active fit before loading images, fonts or PDF tools.
function captureReport(){
  const fit = FITS[S.fit], name = fullName() || 'Client';
  const source = fitSnapshot(S);
  const v = S.v, dateTxt = v.date ? new Date(v.date + 'T12:00:00').toLocaleDateString('en-GB', {day:'numeric', month:'long', year:'numeric'}) : '';
  const kind = S.follow ? 'Follow-up report' : fit.name + ' report';
  const sub = [S.follow ? `Follow-up to your ${fit.name}${S.follow.date ? ' of ' + dayTxt(S.follow.date, {day:'numeric', month:'long', year:'numeric'}) : ''}` : '', dateTxt, v.fitter ? 'Fitted by ' + v.fitter : ''].filter(Boolean);
  // (the rider's email, phone and address, opposite their name)
  const contact = [v.email, v.phone, [v.address, v.city, v.postcode].filter(filled).join(', ')].filter(filled);
  const band = big => big
    ? `<div class="rp-band"><img src="${LOGO}" alt=""><div class="rp-bt"><div class="rp-k">${esc(kind)}</div><div class="rp-t${name.length > 16 ? ' long' : ''}">${esc(name)}</div>${sub.length ? `<div class="rp-s">${sub.map(x => `<span>${esc(x)}</span>`).join(' · ')}</div>` : ''}</div>${contact.length ? `<div class="rp-bc">${contact.map((x, i) => i === 0 && x.includes('@') ? `<b>${esc(x)}</b>` : `<span>${esc(x)}</span>`).join('')}</div>` : ''}</div>`
    : `<div class="rp-band sm"><img src="${LOGO}" alt=""><div class="rp-k">${esc(kind)}</div><div class="rp-r">${esc(name)}${dateTxt ? ' · ' + esc(dateTxt) : ''}</div></div>`;
  const {blocks, photoStart} = reportBlocks();
  const [left, right] = cardCols();
  return {
    fitId:S.id, name, band, blocks, photoStart, source, edit:fitEdit, editVersion:fitEdit?.version,
    card:left.length || right.length ? cardPages() : null,
    photos:S.fit === 'std' ? [] : source.photos.map((photo, i) => ({...photo, _comp:S.photos[i]._comp})).filter(photo => photo.inc),
    filename:`Pedal Revolution Precision Fit - ${name}${v.date ? ' - ' + v.date : ''}.pdf`.replace(/[\\/:*?"<>|]+/g, ' '),
    mail:mailText().replace(/^Subject: .*\n\n/, '')
  };
}
function reportPages(report, cap){
  const {band, card, photos, photoStart} = report;
  const blocks = [...report.blocks.slice(0, photoStart), ...reportPhotoBlocks(photos), ...report.blocks.slice(photoStart)];
  // Measure the same markup used for export, including repeated legends, wrapped cells and table notes.
  cap.innerHTML = `<div class="rp-page">${band(true)}${band(false)}<div class="rp-in"><div class="rp-blk"></div></div></div>`;
  const bands = $$('.rp-band', cap).map(e => e.getBoundingClientRect().height);
  const probe = $('.rp-blk', cap);
  const measure = html => {
    probe.innerHTML = html;
    return {html, height:probe.getBoundingClientRect().height};
  };
  const room = first => PAGE_H - (first ? bands[0] : bands[1]) - TOP_PAD - FOOT_H - SAFE;
  const pages = [[]];
  let left = room(true);
  const here = () => pages[pages.length - 1];
  const turn = () => { pages.push([]); left = room(false); };
  const place = part => {
    if (part.height) here().push(`<div class="rp-blk">${part.html}</div>`);
    left -= part.height;
  };
  for (let block of blocks){
    if (block.html != null){
      const part = measure(block.html);
      // Interview and cleat notes normally stay together. Very long entries need a flowing text layout.
      const section = $('.rp-sec:only-child', probe);
      if (part.height > room(false) && section?.querySelector('.rp-p, .rp-dl')){
        const title = section.querySelector('h3');
        title.remove();
        block = {title:title.textContent, text:section.innerText};
      } else {
        if (part.height > left && here().length) turn();
        place(part);
        continue;
      }
    }
    const length = (block.text || block.rows).length;
    let start = 0;
    while (start < length){
      const piece = end => measure(rowsBlock(block, start, end));
      const all = piece(length);
      if (all.height <= left){ place(all); break; }
      // Prefer a fresh page over a lone row or a short paragraph fragment.
      const avoidSplit = block.text ? all.height <= room(false) || left < 180 :
        length - start <= 3 || piece(start + 2).height > left;
      if (here().length && avoidSplit){
        turn();
        continue;
      }
      let low = start, high = length;
      while (high - low > 1){
        const mid = Math.floor((low + high) / 2);
        if (piece(mid).height <= left) low = mid;
        else high = mid;
      }
      let end = Math.max(start + 1, low);
      if (block.text){
        // Break at a word and reserve a few lines for the continuation.
        const limit = Math.min(end, Math.max(start + 1, length - 120));
        const boundary = block.text.slice(start, limit).search(/\s\S*$/);
        if (boundary > 0) end = start + boundary + 1;
        else if (limit > start + 1) end = limit;
        if (end > start + 1 && /[\uD800-\uDBFF]/.test(block.text[end - 1])) end--;
      } else if (length - end === 1 && end - start > 2) end--;
      place(piece(end));
      start = end;
      if (start < length) turn();
    }
  }
  // Use spare space on the advice page for a paper ride log without adding a sheet.
  if (card && left > 160){
    const log = measure(`<div class="rp-log"><h3 class="rp-h">Your next rides</h3>
      <div><b>Date</b><b>Ride time</b><b>How did the position feel? What would you like to review?</b></div>
      <div></div><div></div><div></div></div>`);
    if (log.height <= left) place(log);
  }
  const n = pages.length + (card ? 1 : 0);
  const out = pages.map((items, i) => `<div class="rp-page">${band(i === 0)}<div class="rp-in">${items.join('')}</div><div class="rp-foot"><span><b>Pedal Revolution</b> · Precision Fit Studio · 63–67 Bethel Street, Norwich NR2 1NR · 01603 614400</span><span>Page ${i + 1} of ${n}</span></div></div>`);
  if (card){
    const [front, back] = card;
    cap.innerHTML = `<div class="rp-page rp-card">${front}<div class="sc-cut"><span>Cut along the line to keep the card with your bike</span></div>${back}</div>`;
    const face = $('.sc-page', cap);
    if (face.scrollHeight > face.clientHeight) face.classList.add('compact');
    if (face.scrollHeight > face.clientHeight){
      for (const val of $$('.sc-row.long b', face)) val.textContent = 'See full report';
    }
    out.push(cap.innerHTML);
  }
  return out;
}
function gaugeOnly(k){ const h = gaugeHTML(k, ''); const i = h.indexOf('<div class="gauge">'); return i >= 0 ? h.slice(i) : ''; }

async function prepareReport(report){
  for (const photo of report.photos){
    photo.src = await resolvePhotoSource(photo);
    if (!photo.src && photo.assetId) throw new Error('A fit photo could not be loaded. Open the fit and try again.');
    if (photo.src && photo.marks?.length && !photo._comp) await composite(photo);
  }
  // Load the paper weights before measuring, even when opened straight from sign-in.
  if (document.fonts){
    await Promise.allSettled(['400 14px Barlow','500 14px Barlow','600 14px Barlow','700 14px Barlow',
      '700 20px "Barlow Condensed"', 'italic 800 46px "Barlow Condensed"'].map(face => document.fonts.load(face)));
    await document.fonts.ready;
  }
  const cap = $('#cap').appendChild(document.createElement('div'));
  try { return reportPages(report, cap); } finally { cap.remove(); }
}
function ensureReportPages(report){
  return report.pages ||= prepareReport(report).catch(error => { report.pages = null; throw error; });
}
let previewReport = null;
async function openReport(){
  const report = previewReport = captureReport();
  const pages = $('#pages'), message = $('#ov-msg');
  $('#ov-ttl').textContent = `Client report · ${report.name}`;
  message.replaceChildren();
  $('#report-tools').hidden = true;
  pages.innerHTML = '<p class="msg" role="status">Preparing the report…</p>';
  $('#ov').hidden = false;
  updatePDFButtons();
  try {
    const markup = await ensureReportPages(report);
    if (previewReport !== report || report.fitId !== S.id || $('#ov').hidden) return;
    pages.innerHTML = markup.map(html => `<div class="pg-wrap">${html}</div>`).join('');
    report.previewReady = true;
    report.page = 0;
    $('#report-tools').hidden = false;
    fitPages();
    previewBody.scrollTo(0, 0);
    updatePageNumber(0);
  } catch(error){
    if (previewReport !== report || report.fitId !== S.id || $('#ov').hidden) return;
    pages.innerHTML = `<p class="msg err" role="status">${esc(error?.message || 'The preview could not be opened.')}</p>`;
  } finally { updatePDFButtons(); }
}
function closeReport(){
  previewReport = null;
  $('#ov').hidden = true;
  $('#ov-msg').replaceChildren();
  $('#pages').replaceChildren();
}
const previewBody = $('#ov .ov-body');
function updatePageNumber(index){
  const count = $('#pages').children.length;
  previewReport.page = index;
  $('#report-position').textContent = `Page ${index + 1} of ${count}`;
  for (const button of $$('#report-tools [data-page]')){
    const dest = index + Number(button.dataset.page);
    button.disabled = dest < 0 || dest >= count;
  }
}
previewBody.addEventListener('scroll', () => {
  if (!previewReport?.previewReady) return;
  const line = previewBody.getBoundingClientRect().top + Math.min(previewBody.clientHeight / 2, $('#pages').firstElementChild.offsetHeight / 2);
  const atEnd = previewBody.scrollTop > 0 && previewBody.scrollTop + previewBody.clientHeight >= previewBody.scrollHeight - 1;
  const index = atEnd ? $('#pages').children.length - 1 :
    $$('#pages .pg-wrap').findIndex(w => w.getBoundingClientRect().bottom >= line);
  if (index >= 0 && index !== previewReport.page) updatePageNumber(index);
}, {passive:true});
function showPreviewPage(index){
  const page = $('#pages').children[index];
  if (!page) return;
  const top = page.getBoundingClientRect().top - $('#pages').getBoundingClientRect().top;
  previewBody.scrollTo({top, left:0, behavior:motionBehavior()});
}
$('#report-tools').addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button || !previewReport?.previewReady) return;
  if (button.dataset.page) return showPreviewPage(previewReport.page + Number(button.dataset.page));
  previewReport.zoom = !previewReport.zoom;
  fitPages();
});
function fitPages(){
  if (!previewReport?.previewReady) return;
  const pages = $('#pages'), zoom = !!previewReport.zoom;
  const oldHeight = pages.offsetHeight, center = previewBody.clientHeight / 2;
  const fraction = oldHeight && previewBody.scrollTop > 0 ? (previewBody.scrollTop + center) / oldHeight : 0;
  const scale = Math.min(1, pages.clientWidth / 794) * (zoom ? 1.75 : 1);
  const wrappers = [...pages.children], heights = wrappers.map(w => w.firstElementChild.offsetHeight);
  wrappers.forEach((w, i) => {
    w.firstElementChild.style.transform = `scale(${scale})`;
    w.style.width = 794 * scale + 'px';
    w.style.height = heights[i] * scale + 'px';
  });
  $('#report-zoom').setAttribute('aria-pressed', String(zoom));
  $('#report-zoom span').textContent = zoom ? 'Fit width' : 'Zoom in';
  previewBody.scrollTo(0, fraction * pages.offsetHeight - center);
}

/* ---------------- PDF ---------------- */
const pendingScripts = new Map();
function loadScript(src){
  if (pendingScripts.has(src)) return pendingScripts.get(src);
  if ([...document.scripts].some(script => script.src === src)) return Promise.resolve();
  const loading = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = () => { pendingScripts.delete(src); resolve(); };
    script.onerror = () => {
      pendingScripts.delete(src);
      script.remove();
      reject(new Error('The PDF tools did not load. Check the connection and try again.'));
    };
    document.head.appendChild(script);
  });
  pendingScripts.set(src, loading);
  return loading;
}
async function ensureLibs(){
  await loadScript(new URL('vendor/html2canvas.min.js', document.baseURI).href);
  await loadScript(new URL('vendor/jspdf.umd.min.js?v=4.2.1', document.baseURI).href);
}
async function buildPDF(onStep, report = captureReport()){
  const [pages] = await Promise.all([ensureReportPages(report), ensureLibs()]);
  const pdf = new window.jspdf.jsPDF({unit:'pt', format:'a4', compress:true});
  pdf.setProperties({title:report.filename.slice(0, -4), author:'Pedal Revolution', subject:'Precision Fit Studio rider report'});
  const PW = pdf.internal.pageSize.getWidth(), PH = pdf.internal.pageSize.getHeight();
  const cap = $('#cap').appendChild(document.createElement('div'));
  let first = true;
  try {
    for (let i = 0; i < pages.length; i++){
      onStep?.(i + 1, pages.length);
      cap.innerHTML = pages[i];
      const canvas = await window.html2canvas(cap.firstElementChild, {scale:2, backgroundColor:'#ffffff', useCORS:true, logging:false, windowWidth:900});
      if (!canvas.width || !canvas.height) throw new Error('A report page could not be captured.');
      const sliceH = Math.max(1, Math.floor(canvas.width * PH / PW));
      for (let y = 0; y < canvas.height - 4; y += sliceH){
        const h = Math.min(sliceH, canvas.height - y), part = document.createElement('canvas'); part.width = canvas.width; part.height = h;
        const pg = part.getContext('2d'); pg.fillStyle = '#fff'; pg.fillRect(0, 0, part.width, h); pg.drawImage(canvas, 0, -y);
        if (!first) pdf.addPage(); first = false;
        pdf.addImage(part.toDataURL('image/jpeg', 0.94), 'JPEG', 0, 0, PW, h * PW / canvas.width);
        const bounds = cap.firstElementChild.getBoundingClientRect(), scale = PW / bounds.width;
        for (const link of $$('.rp-ct a', cap)){
          const rect = link.getBoundingClientRect(), top = (rect.top - bounds.top) * scale - y * PW / canvas.width;
          if (top >= 0 && top < PH) pdf.link((rect.left - bounds.left) * scale, top, rect.width * scale, rect.height * scale, {url:link.href});
        }
      }
    }
    return pdf.output('blob');
  } finally { cap.remove(); }
}
const pdfJobs = new Set();
const pdfActions = new WeakMap();
function updatePDFButtons(){
  const busy = pdfJobs.has(S?.id);
  for (const button of $$('[data-act="pdf"]')) button.disabled = busy || (button.id === 'ov-pdf' && !previewReport?.previewReady);
}
async function reportSaveStamp(report){
  const edit = fitEdit;
  if (!edit || edit !== report.edit || edit.version !== report.editVersion) return null;
  if (!await flushFitSave() || !edit.persisted || edit.saved !== report.editVersion ||
      visibleEditsChanged(report.source, edit.base) || !sameFitValue(report.source.follow, edit.base.follow)) return null;
  return edit.base.updated || 0;
}
async function savePDF(msgEl){
  const inPreview = msgEl === $('#ov-msg');
  const report = inPreview ? previewReport : captureReport();
  if (!report || report.fitId !== S.id || pdfJobs.has(report.fitId)) return;
  const canStore = !blankFit(report.source), saved = reportSaveStamp(report), drive = DRIVE.on ? DRIVE : null;
  const isCurrent = () => msgEl?.isConnected && S?.id === report.fitId && (!inPreview || (previewReport === report && !$('#ov').hidden));
  const say = (text, cls = '') => { if (isCurrent()) msgEl.innerHTML = `<div class="msg ${cls}" style="margin-top:8px" role="status">${text}</div>`; };
  pdfJobs.add(report.fitId);
  updatePDFButtons();
  try {
    say('Building the PDF…');
    const blob = await buildPDF((i, n) => say(`Building page ${i} of ${n}…`), report);
    const file = new File([blob], report.filename, {type:'application/pdf'});
    const expectedUpdated = await saved;
    const readyToStore = canStore && expectedUpdated !== null;
    let copySaved = false;
    if ((DESKTOP || window.fitMainSync?.status()) && readyToStore){
      try { copySaved = await saveReportToFit(report.fitId, {name:file.name, bytes:new Uint8Array(await blob.arrayBuffer())}, expectedUpdated); } catch(_){}
    }
    const upload = readyToStore && drive === DRIVE && drive?.on && tokenOk();
    let share = false; try { share = !!navigator.canShare?.({files:[file]}); } catch(_){}
    say(`<b>${esc(file.name)}</b> is ready (${Math.round(blob.size / 1024)} KB).${share ? ' Share it to Mail and it goes as an attachment, with the message already written.' : ''}
      <div class="row-btns" style="margin-top:10px">${share ? '<button type="button" class="btn primary" data-act="share-pdf">Share or email…</button>' : ''}<button type="button" class="btn${share ? '' : ' primary'}" data-act="dl-pdf">Download</button></div>
      ${DESKTOP && canStore && !copySaved ? '<div class="hint" style="margin-top:8px">Download the PDF to keep a copy on this PC.</div>' : ''}
      ${drive?.on && drive === DRIVE ? `<div class="hint" data-pdf-drive style="margin-top:8px">${upload ? 'Keeping a copy in Google Drive…' : readyToStore ? 'Reconnect Google Drive (Fits) to keep a copy there.' : 'Save the fit before making a copy in Google Drive.'}</div>` : ''}`);
    if (isCurrent()){
      for (const button of $$('[data-act="share-pdf"], [data-act="dl-pdf"]', msgEl)) pdfActions.set(button, {file, fitId:report.fitId, mail:report.mail});
    }
    if (upload){
      const status = isCurrent() ? $('[data-pdf-drive]', msgEl) : null;
      void drivePDF(file, report.fitId, expectedUpdated).then(ok => {
        if (status?.isConnected) status.textContent = ok ? 'A copy is in the fit’s folder in Google Drive.' : 'The copy for Google Drive didn’t go: it goes when the report is made again.';
      });
    }
  } catch(e){
    say(esc((e && e.message) || 'The PDF could not be made.'), 'err');
  } finally {
    pdfJobs.delete(report.fitId);
    updatePDFButtons();
  }
}

/* ---------------- render ---------------- */
function secProgress(sec){
  let tot = 0, got = 0;
  if (!sec || (sec.f && !applies(sec))) return {tot, got};
  if (sec.custom === 'fits') return {tot:1, got:1};
  const cnt = k => { tot++; if (filled(S.v[k])) got++; };
  (sec.angles || []).filter(applies).forEach(a => { cnt(a.k + '_pre'); cnt(a.k + '_post'); });
  (sec.fields || []).filter(applies).forEach(f => {
    if (f.t === 'check'){ f.items.forEach((_, j) => { tot++; if ((S.v[f.k] || [])[j]) got++; }); return; }
    if (f.t === 'light'){ (f.lr ? [f.k + '_L', f.k + '_R'] : [f.k]).forEach(k => { tot++; if (lightOf(k, f.cl)) got++; }); return; }
    if (f.t === 'timer'){ tot++; if (lightOf('plank', 'plank')) got++; return; }
    if (f.t === 'feet'){ ['footSize', 'footLen', 'footWid', 'arch'].forEach(b => ['_L_u', '_L', '_R_u', '_R'].forEach(x => cnt(b + x))); return; }
    if (f.when && !f.when()) return;
    if (f.t === 'feetdraw'){ cnt('footAng_L'); cnt('footAng_R'); return; }
    if (f.t === 'injgrid'){ tot++; if (INJ.some(([k]) => filled(S.v[k]))) got++; return; }
    if (f.lr){ cnt(f.k + '_L'); cnt(f.k + '_R'); } else cnt(f.k);
  });
  return {tot, got};
}
function progress(i){
  const id = STEPS[i].id;
  if (id === 'photos'){ const sl = SLOTS[S.fit]; return {tot:sl.length, got:sl.filter(t => S.photos.some(p => hasPhoto(p) && p.tag === t)).length}; }
  if (id === 'report'){ const r = readyItems(); return {tot:r.length, got:r.filter(x => x.ok).length}; }
  if (id === 'bike'){ let tot = 0, got = 0; ALLROWS.filter(r => applies(r) && (S.fit === 'tt' || !TTROWS.includes(r))).forEach(r => [r.k + '_pre', r.k + '_post'].forEach(k => { tot++; if (filled(S.v[k])) got++; })); return {tot, got}; }
  return sectionsFor(id).map(secProgress).reduce((a, b) => ({tot:a.tot + b.tot, got:a.got + b.got}), {tot:0, got:0});
}
function readyItems(){
  const A = anglesList().filter(a => a.post != null).length;
  const bikePost = ALLROWS.filter(r => applies(r) && (S.fit === 'tt' || !TTROWS.includes(r))).filter(r => filled(S.v[r.k + '_post'])).length;
  const sides = SIDES.filter(t => S.photos.some(p => hasPhoto(p) && p.tag === t)).length;
  const email = (val('email') || '').trim();
  const missing = keys => keys.find(k => !filled(val(k)));
  return [
    {target:'first', ok:!!fullName(), t:'Rider’s name', d:fullName() || 'Add it in Session', step:0},
    {target:'email', ok:/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), t:'Email address', d:email ? (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : `“${email}” doesn’t look like an email address`) : 'Needed to send the report', step:0},
    {target:missing(Object.keys(TARGETS).map(k => k + '_post')), ok:A >= 3, t:'Angles after the fit', d:`${A} recorded${A < 3 ? ', at least 3 needed' : ''}`, step:3},
    {target:missing(BIKE.filter(applies).map(r => r.k + '_post')), ok:bikePost >= 5, t:'Bike measurements after the fit', d:`${bikePost} recorded${bikePost < 5 ? ', at least 5 needed' : ''}`, step:4},
    ...(S.fit === 'std' || S.follow ? [] : [{ok:sides === 4, t:'Before & after side photos, both sides', d:`${sides} of 4 taken`, step:5}]),
    {target:'summary', ok:filled(val('summary')), t:'Overview of changes', d:filled(val('summary')) ? 'Written' : 'Tap “Write it for me” below to draft it', step:6},
  ];
}
function readyHTML(){
  return readyItems().map(x => `<div class="ready-i${x.ok ? ' ok' : ''}"><span class="ic">${x.ok ? ICON_TICK : ''}</span><span class="tx">${esc(x.t)}<small>${esc(x.d)}</small></span>${x.ok ? '' : `<button type="button" class="btn sm" data-go="${x.step}" data-target="${x.target || ''}" aria-label="Go to ${esc(x.t)}">${x.step === S.step ? 'Write overview' : esc(STEPS[x.step].title)} →</button>`}</div>`).join('');
}
// the steps this fit has (a Standard Fit has no photos), as indexes into STEPS
const visSteps = () => STEPS.map((_, i) => i).filter(i => applies(STEPS[i]));
const stepNo = i => visSteps().indexOf(i) + 1;
let lastRail;
function renderRail(){
  let T = 0, G = 0;
  const items = visSteps().map(i => { const s = STEPS[i], p = progress(i); T += p.tot; G += p.got; const done = p.tot && p.got === p.tot;
    const sfx = s.id === 'photos' ? ' photos' : s.id === 'report' ? ' ready' : '';
    return `<button type="button" class="step-btn${done ? ' done' : ''}" data-go="${i}"${i === S.step ? ' aria-current="step"' : ''}><span class="n" style="--recorded:${p.tot ? 100 * p.got / p.tot : 0}%">${done && i !== S.step ? '✓' : stepNo(i)}</span><span class="t">${s.title}</span><span class="p">${p.got} of ${p.tot}${sfx}</span></button>`; }).join('');
  const pct = T ? Math.round(G / T * 100) : 0;
  const A = anglesList().filter(a => a.r && a.post != null), inR = A.filter(a => a.post >= a.r[0] && a.post <= a.r[1]).length, L = lights(), reds = L.filter(x => x.c === 'r').length;
  const rail = $('#rail');
  const markup = items + `<div class="rail-fit"><b>${FITS[S.fit].name}</b>${FITS[S.fit].price} · ${FITS[S.fit].time}${val('fitter') ? ' · ' + esc(val('fitter')) : ''}
    <div class="snap"><div><b>${A.length ? inR + '/' + A.length : '–'}</b><span>angles in range</span></div><div><b>${changes().length}</b><span>set-up changes</span></div><div><b class="${reds ? 'r' : ''}">${reds}</b><span>red flags</span></div></div>
    <div class="pbar"><i style="width:${pct}%"></i></div><div style="margin-top:6px;font-size:12.5px;color:var(--mute)">${pct}% of the fit recorded</div></div>`;
  // Typing in a field rarely changes progress. Keep the current rail scroll and focus intact.
  if (markup !== lastRail){
    const active = rail.contains(document.activeElement) && document.activeElement.dataset.go;
    rail.innerHTML = lastRail = markup;
    if (active) rail.querySelector(`[data-go="${active}"]`)?.focus({preventScroll:true});
  }
  const pg = $('#pg-prog'); if (pg) pg.style.width = pct + '%';
}
function renderHeader(){
  $('#hd-name').textContent = fullName() || 'New fit';
  $('#hd-sub').textContent = [FITS[S.fit].name, val('bike'), val('date') ? new Date(val('date') + 'T12:00:00').toLocaleDateString('en-GB', {day:'numeric', month:'short'}) : ''].filter(Boolean).join(' · ');
  const vis = visSteps(), at = vis.indexOf(S.step);
  $('#pg-back').disabled = at === 0;
  $('#pg-mid').textContent = `Step ${at + 1} of ${vis.length} · ${STEPS[S.step].title}`;
  const last = at === vis.length - 1;
  $('#pg-next').textContent = last ? 'Preview report' : `${STEPS[vis[at + 1]].title} →`;
  $('#pg-next').dataset.act = last ? 'preview' : 'next';
}
function jumpHTML(id){
  const secs = sectionsFor(id).map((s, i) => ({s, i})).filter(x => x.s.title && !(x.s.f && !applies(x.s)));
  if (secs.length < 3) return '';
  return `<div class="jump-w"><nav class="jump" aria-label="Jump to a section">${secs.map(({s, i}) => { const p = secProgress(s);
    return `<button type="button" data-jump="${i}">${esc(s.title)}${p.tot && s.custom !== 'fits' ? `<span class="c${p.got === p.tot ? ' ok' : ''}" data-x="jumpcount" data-i="${i}">${p.got}/${p.tot}</span>` : ''}</button>`; }).join('')}</nav></div>`;
}
function secHTML(sec, i){
  if (sec.f && !applies(sec)) return '';
  if (sec.custom === 'fits') return fitsHTML();
  if (sec.custom === 'bike') return bikeHTML();
  if (sec.custom === 'photos') return photosHTML();
  if (sec.custom === 'report') return reportStepHTML();
  if (sec.custom === 'stretch') return stretchHTML(sec, i);
  if (sec.title === 'Rider') sec = {...sec, pre:'<div data-x="history"></div>'};
  const p = secProgress(sec), ok = p.tot && p.got === p.tot;
  const tag = sec.f ? `<span class="tag-fit">${sec.f === 'T' ? 'TT & Tri' : 'Full & TT fits'}</span>` : sec.note ? `<span class="sec-note">${esc(sec.note)}</span>` : '';
  const count = p.tot ? `<span class="sec-count${ok ? ' ok' : ''}" data-x="seccount" data-i="${i}">${ok ? '✓ ' : ''}${p.got} of ${p.tot}</span>` : '';
  return `<section class="sec" id="sec-${i}"><div class="sec-h"><h2>${esc(sec.title)}</h2><div class="right">${tag}${count}</div></div>
    ${sec.pre || ''}${sec.custom === 'body' ? bodyHTML() : ''}${sec.custom === 'start' ? startHTML() : ''}
    ${sec.angles ? `<div class="angles">${sec.angles.map(angleHTML).join('')}</div>${sec.fields ? '<div style="height:18px"></div>' : ''}` : ''}
    ${sec.fields && !sec.ownFields ? `<div class="grid">${sec.fields.map(fieldHTML).join('')}</div>` : ''}</section>`;
}
function staffNotesText(){
  const shared = String(val(STAFF_NOTE) ?? '');
  // Older fits and Windows copies can still carry notes keyed by step.
  const legacy = LEGACY_STAFF_NOTES.flatMap(({key, title}) => {
    const text = val(key);
    return typeof text === 'string' && text.trim() && text !== shared ? [{title, text}] : [];
  });
  if (!legacy.length) return shared;
  if (!shared.trim() && legacy.length === 1) return legacy[0].text;
  return [shared, ...legacy.map(({title, text}) => `${title}\n${text}`)].filter(text => text.trim()).join('\n\n');
}
function staffNotesHTML(){
  return `<details class="staff-notes">
    <summary><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/></svg><span id="staff-notes-title">Staff fitting notes</span></summary>
    <div class="staff-notes-body">
      <p class="hint" id="staff-notes-hint">Shared across every step of this fit. For staff use only.</p>
      <textarea data-staff-note aria-labelledby="staff-notes-title" aria-describedby="staff-notes-hint" placeholder="Add an observation or reminder…">\n${esc(staffNotesText())}</textarea>
    </div>
  </details>`;
}
function renderMain(){
  if (!Number.isInteger(S.step) || !STEPS[S.step]) S.step = 0;
  if (!applies(STEPS[S.step])) S.step = visSteps().filter(i => i < S.step).pop() ?? 0;
  const st = STEPS[S.step];
  $('#main').innerHTML = `<div class="step-head"><div class="eyebrow">Step ${stepNo(S.step)} · ${S.follow ? 'Follow-up · ' : ''}${FITS[S.fit].name}</div><h1>${st.title}</h1><p class="lede">${st.lede}</p></div>
    ${S.follow ? `<div class="fu-note"><b>Follow-up to the fit on ${esc(dayTxt(S.follow.date, {day:'numeric', month:'long', year:'numeric'}) || 'an earlier date')}.</b> Before values are where that fit left the bike and the rider; record today’s as After.</div>` : ''}
    ${staffNotesHTML()}${jumpHTML(st.id)}${sectionsFor(st.id).map(secHTML).join('')}
`;
  if (DESKTOP) document.dispatchEvent(new Event('fit-desktop-form-rendered'));
  showFitThumbnails();
  if (st.id === 'photos') loadFitPhotos();
  refresh(); renderRail(); renderHeader();
  refreshLiveForm();
  window.fitLiveUI?.refresh();
  const rail = $('#rail'), cur = $('#rail [aria-current]');
  if (cur && getComputedStyle(rail).flexDirection === 'row') rail.scrollLeft += cur.getBoundingClientRect().left - rail.getBoundingClientRect().left - rail.clientWidth / 2 + cur.clientWidth / 2;
  if (st.id === 'photos') wireDrop();
  JUMPED = null; const jb = $('.jump'); if (jb){ jb.addEventListener('scroll', jumpEdge, {passive:true}); requestAnimationFrame(spy); }
}

function refreshLiveForm(){
  if (!S || !window.fitLive) return;
  const editable = window.fitLive.couldEdit(S.id);
  const main = $('#main');
  if (editable){
    for (const control of $$('[data-live-locked]',main)){
      control.disabled = false;
      control.removeAttribute('data-live-locked');
    }
  } else for (const control of $$('input, select, textarea, button:not([data-jump])',main)){
    if (!control.disabled){
      control.disabled = true;
      control.setAttribute('data-live-locked','');
    }
  }
}

document.addEventListener('fit-live-status',refreshLiveForm);
document.addEventListener('fit-live-library',() => { if (!$('#fits').hidden) void listFits().then(renderFits); });
document.addEventListener('click',event => {
  const filter = event.target.closest('[data-fit-live-filter]');
  if (!filter) return;
  webFitFilter = filter.dataset.fitLiveFilter;
  webFitsPage = 0;
  for (const button of $$('[data-fit-live-filter]')) button.setAttribute('aria-pressed',String(button === filter));
  renderFits();
});
// the section bar: the chip for the section in view is marked (and kept in view); a fade shows more chips off the edge
const motionBehavior = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
function jumpEdge(){ const jb = $('.jump'); if (!jb) return;
  jb.classList.toggle('more-r', jb.scrollLeft + jb.clientWidth < jb.scrollWidth - 4); jb.classList.toggle('more-l', jb.scrollLeft > 4); }
let SPYQ = 0, JUMPED = null;   // JUMPED: the chip just tapped stays marked (a section near the end can't scroll to the top) until the user scrolls themselves
['wheel', 'touchstart', 'keydown'].forEach(t => addEventListener(t, () => { JUMPED = null; }, {passive:true}));
function spy(){ SPYQ = 0; const jb = $('.jump'); if (!jb) return;
  const line = jb.getBoundingClientRect().bottom + 24; let on = JUMPED != null ? jb.querySelector(`[data-jump="${JUMPED}"]`) : null;
  if (!on) for (const b of jb.querySelectorAll('[data-jump]')){ const sec = document.getElementById('sec-' + b.dataset.jump); if (sec && sec.getBoundingClientRect().top <= line) on = b; }
  on = on || jb.querySelector('[data-jump]');
  if (!on.classList.contains('on')){
    jb.querySelectorAll('.on').forEach(b => { b.classList.remove('on'); b.removeAttribute('aria-current'); });
    on.classList.add('on'); on.setAttribute('aria-current', 'location');
    const l = on.offsetLeft - jb.offsetLeft, r = l + on.offsetWidth;
    if (l < jb.scrollLeft + 16 || r > jb.scrollLeft + jb.clientWidth - 16) jb.scrollTo({left: Math.max(0, l - 24), behavior: motionBehavior()});
  }
  jumpEdge();
}
window.addEventListener('scroll', () => { if (!SPYQ) SPYQ = requestAnimationFrame(spy); }, {passive:true});
function refresh(){
  $$('[data-when]').forEach(el => { const f = WHEN[el.dataset.when]; if (f) el.hidden = !f(); });
  $$('[data-x]').forEach(el => {
    const k = el.dataset.k;
    switch (el.dataset.x){
    case 'tl': { const c = lightOf(k, el.dataset.cl); $$('button', el).forEach(b => b.setAttribute('aria-pressed', b.dataset.c === c)); break; }
    case 'gauge': el.innerHTML = gaugeHTML(k, el.dataset.u); break;
    case 'delta': { const r = ALLROWS.find(x => x.k === k), d = deltaOf(r); el.textContent = d.txt; el.classList.toggle('ch', d.ch); break; }
    case 'inseam': { const n = num('inseam'), less = S.fit === 'tt' ? 9 : 10;   // (the triathlon form: inseam − 9 cm)
      el.innerHTML = n != null ? `<span>Starting saddle height</span><b>${fmt(n - less)} cm</b><span class="hint">inseam − ${less} cm</span>` : `<span class="hint">Starting saddle height appears here: inseam − ${less} cm</span>`; break; }
    case 'painlist': el.innerHTML = painListHTML(); break;
    case 'history': { const h = historyHTML(); if (el.innerHTML !== h) el.innerHTML = h; break; }
    case 'feetdraw': if (!FOOTDRAG) el.innerHTML = feetSVG('rider'); break;
    case 'footword': el.textContent = footWord(num('footAng_' + k)); break;
    case 'ttscore': el.innerHTML = ttScoreHTML(); break;
    case 'uci': el.innerHTML = uciHTML(); break;
    case 'seccount': case 'jumpcount': { const sec = sectionsFor(STEPS[S.step].id)[+el.dataset.i]; const p = secProgress(sec), ok = p.got === p.tot;
      el.classList.toggle('ok', ok); el.textContent = el.dataset.x === 'seccount' ? `${ok ? '✓ ' : ''}${p.got} of ${p.tot}` : `${p.got}/${p.tot}`; break; }
    case 'ready': el.innerHTML = readyHTML(); break;
    case 'readycount': { const r = readyItems(), n = r.filter(x => x.ok).length; el.textContent = `${n === r.length ? '✓ ' : ''}${n} of ${r.length} done`; el.classList.toggle('ok', n === r.length); break; }
    }
  });
  const m = $('#mail'); if (m) m.textContent = mailText();
  const ml = $('#mailto'); if (ml) ml.href = mailtoHref();
}
function go(i){
  // (Back and Next step over a step this fit doesn't have)
  const dir = i < S.step ? -1 : 1;
  while (i >= 0 && i < STEPS.length && !applies(STEPS[i])) i += dir;
  S.step = Math.max(0, Math.min(STEPS.length - 1, i));
  if (!S.desktopArchive) save();
  renderMain(); window.scrollTo(0, 0);
}

/* ---------------- events ---------------- */
// A fitter usually records a whole column at a time. Keep Tab in its natural order.
$('#main').addEventListener('keydown', event => {
  if (event.key !== 'Enter' || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
  const cell = event.target.closest('.btable [data-phase]');
  if (!cell || !event.target.matches('input[data-k]')) return;
  const column = $$(`[data-phase="${cell.dataset.phase}"] input`, cell.closest('.btable'));
  const target = column[column.indexOf(event.target) + (event.shiftKey ? -1 : 1)];
  if (!target || target.disabled) return;
  event.preventDefault();
  target.focus();
  target.select();
});
let timer = null;
function fmtClock(ms){ const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
function toggleTimer(){
  const btn = $('#tm-go');
  if (timer){ clearInterval(timer.iv); S.v.plank = Math.round((Date.now() - timer.t0) / 1000); delete S.v.plank_c; timer = null; save(); renderMain(); return; }
  timer = {t0:Date.now()}; btn.textContent = 'Stop'; btn.classList.replace('dark', 'primary');
  timer.iv = setInterval(() => { const c = $('#clock'); if (!c){ clearInterval(timer.iv); timer = null; return; } const ms = Date.now() - timer.t0; c.textContent = fmtClock(ms); if (ms >= 90000){ toggleTimer(); } }, 200);
}
document.addEventListener('click', e => {
  const t = e.target.closest('button, [data-bm]'); if (!t) return;
  const d = t.dataset;
  if (d.group){
    const group = document.getElementById('group-' + d.group);
    group?.focus({preventScroll:true});
    group?.scrollIntoView({block:'start', behavior:motionBehavior()});
    return;
  }
  if (d.go !== undefined){
    if (+d.go !== S.step || !d.target) go(+d.go);
    if (d.target){
      const field = document.getElementById('i-' + d.target);
      field?.focus({preventScroll:true});
      field?.scrollIntoView({block:'center', behavior:motionBehavior()});
    }
    return;
  }
  if (d.jump !== undefined){ JUMPED = d.jump; spy(); const el = document.getElementById('sec-' + d.jump); if (el) el.scrollIntoView({behavior:motionBehavior(), block:'start'}); return; }
  if (t.matches('.compare-fits')){
    const expand = t.getAttribute('aria-expanded') !== 'true';
    t.setAttribute('aria-expanded', String(expand));
    t.textContent = expand ? 'Hide details' : 'Compare details';
    return;
  }
  if (d.fit){
    if (S.fit !== d.fit){
      S.fit = d.fit; save(); renderMain();
      $('#fit-' + S.fit).focus({preventScroll:true});
    }
    return;
  }
  if (d.seg){ const k = d.seg;
    if (d.multi !== undefined){ const a = new Set(S.v[k] || []); a.has(d.val) ? a.delete(d.val) : a.add(d.val); S.v[k] = [...a]; t.setAttribute('aria-pressed', a.has(d.val)); }
    else { enterField(k, S.v[k] === d.val ? '' : d.val); $$(`[data-seg="${k}"]`).forEach(b => b.setAttribute('aria-pressed', b.dataset.val === S.v[k])); }
    save(); refresh(); renderRail(); return; }
  if (d.tlset){ const k = d.tlset; const cur = lightOf(k, ''+$(`[data-x="tl"][data-k="${k}"]`).dataset.cl);
    if (cur === d.c){ delete S.v[k + '_c']; S.v[k] = ''; } else { S.v[k + '_c'] = d.c; S.v[k] = ''; }
    const inp = $('#i-' + k); if (inp) inp.value = ''; save(); refresh(); renderRail(); return; }
  if (d.bio){ S.v.bio = S.v.bio === d.bio ? '' : d.bio; $$('[data-bio]').forEach(b => b.setAttribute('aria-pressed', b.dataset.bio === S.v.bio)); save(); refresh(); renderRail(); return; }
  if (d.chk){ const a = S.v[d.chk] = (S.v[d.chk] || []).slice(); a[+d.i] = !a[+d.i]; t.setAttribute('aria-pressed', !!a[+d.i]); save(); refresh(); renderRail(); return; }
  if (d.injarea || d.injclear){ const k = d.injarea || d.injclear;
    if (d.injclear || (INJOPEN.has(k) && !filled(S.v[k]))){ INJOPEN.delete(k); S.v[k] = ''; save(); }
    else INJOPEN.add(k);
    const y = scrollY; renderMain(); scrollTo(0, y); const inp = d.injarea && $('#i-' + k); if (inp) inp.focus({preventScroll:true}); return; }
  if (d.bm){ const k = d.bm; S.pain[k] = ((S.pain[k] || 0) + 1) % 3; if (!S.pain[k]) delete S.pain[k]; $$(`.bm-r[data-bm="${k}"]`).forEach(r => r.dataset.s = S.pain[k] || 0); save(); refresh(); return; }
  if (d.stepk){ const k = d.stepk, by = +d.by * +d.dir, cur = isNum(S.v[k]) ? S.v[k] : (isNum(S.v[k.replace('_post', '_pre')]) && k.endsWith('_post') ? S.v[k.replace('_post', '_pre')] : 0);
    S.v[k] = Math.round((cur + by) * 10) / 10; const inp = $('#i-' + k); if (inp) inp.value = S.v[k]; save(); refresh(); renderRail(); return; }
  switch (d.act){
  case 'next': return go(S.step + 1);
  case 'back': return go(S.step - 1);
  case 'preview': return openReport();
  case 'close-ov': return closeReport();
  case 'pdf': return savePDF(t.closest('#ov') ? $('#ov-msg') : $('#send-msg'));
  case 'download-fit-report': return downloadFitReport();
  case 'timer': return toggleTimer();
  case 'stretch-draft': {
    const ta = $('#i-stretchText'), m = $('#stretch-msg'), txt = draftStretches();
    if (!txt){ if (m) m.innerHTML = '<div class="msg" style="margin-top:10px">Nothing in the assessment calls for one yet. Type the plan, or fill in the off-bike assessment first.</div>'; return; }
    // (what's typed already stays: the suggestions not in it go below)
    const have = (ta.value || '').trim(), add = txt.split('\n').filter(l => !have.toLowerCase().includes(l.split(' — ')[0].toLowerCase()));
    S.v.stretchText = [have, ...add].filter(Boolean).join('\n'); ta.value = S.v.stretchText; save();
    if (m) m.innerHTML = add.length ? '' : '<div class="msg" style="margin-top:10px">Everything the assessment suggests is already in the plan.</div>';
    return; }
  case 'draft': {
    const text = draftSummary();
    $('#summary-msg').textContent = text ? '' : SUMMARY_GUIDANCE;
    if (text){ S.v.summary = text; $('#i-summary').value = text; save(); renderRail(); }
    return;
  }
  case 'prod-add': S.products.push({n:'', p:''}); save(); renderMain(); setTimeout(() => { const i = $('#pn-' + (S.products.length - 1)); i && i.focus(); }); return;
  case 'prod-del': S.products.splice(+d.i, 1); save(); renderMain(); return;
  case 'copy-mail': { const txt = mailText(), msg = $('#send-msg');
    const ok = () => msg.innerHTML = '<div class="msg ok" style="margin-top:8px">Email copied. Paste it into Mail and attach the PDF.</div>';
    try { navigator.clipboard.writeText(txt).then(ok, () => { selectMail(); msg.innerHTML = '<div class="msg" style="margin-top:8px">Copy was blocked here. The message is selected: use Copy from the menu.</div>'; }); } catch(_){ selectMail(); }
    return; }
  case 'measure': return openMeasure(d.ph);
  case 'inc': { const p = S.photos.find(x => x.id === d.ph); p.inc = !p.inc; save(); renderMain(); return; }
  case 'del': { if (t.dataset.arm !== '1'){ t.dataset.arm = '1'; t.textContent = 'Tap to remove'; setTimeout(() => { if (t.isConnected){ t.dataset.arm = ''; t.textContent = 'Remove'; } }, 3000); return; }
    S.photos = S.photos.filter(x => x.id !== d.ph); save(); renderMain(); return; }
  case 'mz-new': { const p = MZ && MZ.p; if (!p) return; p.marks = p.marks.filter(m => m.p.length === 3); drawMZ(); return; }
  case 'mz-undo': { const p = MZ && MZ.p; if (!p) return; const last = p.marks[p.marks.length - 1]; if (last){ last.p.pop(); if (!last.p.length) p.marks.pop(); } drawMZ(); return; }
  case 'mz-done': return closeMZ();
  case 'compare': return openCompare();
  case 'cmp-close': $('#cmp').hidden = true; CMP = null; return;
  case 'copy-same': { let n = 0;
    ALLROWS.filter(r => applies(r) && (S.fit === 'tt' || !TTROWS.includes(r))).forEach(r => { if (filled(S.v[r.k + '_pre']) && !filled(S.v[r.k + '_post'])){ S.v[r.k + '_post'] = S.v[r.k + '_pre']; n++; } });
    save(); renderMain(); const m = $('#copy-msg');
    if (m) m.innerHTML = `<div class="msg${n ? ' ok' : ''}" style="margin-bottom:12px">${n ? `Copied ${n} unchanged value${n > 1 ? 's' : ''} to After. Edit any that did change.` : 'Every After value with a Before value is already filled in.'}</div>`; return; }
  case 'new': return newFit();
  case 'drive-connect': if (DRIVE.on && tokenOk() && S){ loadFitPhotos(); return; } return driveConnect();
  case 'gd-id-edit': GEDIT = true; renderDriveCard(); return;
  case 'gd-id-cancel': GEDIT = false; renderDriveCard(); return;
  case 'gd-id-save': {
    const id = $('#gd-id').value.trim(), m = $('#gd-id-msg'); t.disabled = true;
    fetch('api/google', {method:'PUT', credentials:'same-origin', headers:{'Content-Type':'application/json'}, body:JSON.stringify({id})})
      .then(async r => { const j = await r.json().catch(() => ({}));
        if (!r.ok){ t.disabled = false; m.innerHTML = `<div class="msg err" style="margin-top:8px">${esc(j.error || 'It didn’t save. Try again.')}</div>`; return; }
        GCLIENT = j.google || ''; GEDIT = false; TC = null; renderDriveCard(); loadGsi().then(renderDriveCard); })
      .catch(() => { t.disabled = false; m.innerHTML = '<div class="msg err" style="margin-top:8px">No connection: it didn’t save.</div>'; });
    return; }
  case 'drive-off': {
    if (t.dataset.arm !== '1'){ t.dataset.arm = '1'; t.textContent = 'Tap to disconnect'; setTimeout(() => { if (t.isConnected){ t.dataset.arm = ''; t.textContent = 'Disconnect'; } }, 3000); return; }
    return driveOff(); }
  case 'hist-use': return useDetails(d.id);
  case 'hist-follow': t.disabled = true; return followFromHistory(d.id);
  case 'hist-no': S.histNo = d.id; save(); refresh(); return;
  case 'fits': return openFits();
  case 'review-main-sync': return openBridgeReview();
  case 'resolve-main-sync': return resolveBridgeReview(d.choice);
  case 'close-main-review': $('#fit-main-review').close(); return;
  case 'retry-fit-save': {
    const upload = failedPhotoImport();
    return !fitEdit.failure && upload ? runPhotoImport(upload,() => storePhotoImport(upload)) : flushFitSave();
  }
  case 'keep-fit-edits': return flushFitSave(true);
  case 'export-fit-draft': return exportFitDraft(t);
  case 'export-fits': return exportFits(t);
  case 'fits-close': $('#fits').hidden = true; return;
  case 'signout': {
    t.disabled = true;
    if (DESKTOP){
      DESKTOP.signOut().then(result => {
        if (result?.error){
          $('#who-me').textContent = result.error; t.disabled = false;
          if (fitEdit.failure) $('#fits').hidden = true;
        }
      }).catch(() => { $('#who-me').textContent = 'Fit Studio couldn’t sign out. Please try again.'; t.disabled = false; });
      return;
    }
    (async () => {
      if (!await flushWorkspaceSave()){ t.disabled = false; $('#fits').hidden = true; return; }
      try { await fetch('api/logout', {method:'POST', credentials:'same-origin'}); } catch(_){}
      location.replace('login');
    })();
    return; }
  case 'fit-open': dbGetMeta(d.id).then(f => { if (f) openFit(f); }); return;
  case 'fit-follow': dbGetMeta(d.id).then(f => { if (f?.v && !f.studioDeleted && !f.desktopRemoved) startFollowUp(upgrade(f)); }); return;
  case 'fit-del': {
    if (t.dataset.arm !== '1'){
      const previous = t.textContent;
      t.dataset.arm = '1'; t.textContent = t.hasAttribute('data-local-copy') ? 'Tap to remove' : 'Tap to delete';
      t.classList.replace('ghost', 'primary');
      setTimeout(() => { if (t.isConnected){ t.dataset.arm = ''; t.textContent = previous; t.classList.replace('primary', 'ghost'); } }, 3000);
      return;
    }
    const id = d.id;
    const actions = t.closest('.fit-row, .windows-fit-preview') || t;
    actions.inert = true;
    void (async () => {
      try {
        if (S.id === id && (STUDIO_WORKSPACE || S.studioSync)){
          if (!await flushFitSave()) return;
        } else if (S.id === id){
          activateFit(blankDraft(),false); renderMain(); showSaved();
        }
        await saving;
        await deleteFit(id);
        if (S.id === id){ activateFit(blankDraft(),false); renderMain(); showSaved(); }
        FITLIST = FITLIST.filter(x => x.id !== id);
        renderFits();
      } catch (_) { $('#saved').textContent = 'The fit could not be removed. Try again.'; }
      finally { actions.inert = false; }
    })(); return; }
  case 'share-pdf': {
    const report = pdfActions.get(t);
    if (!report || report.fitId !== S.id) return;
    navigator.share({files:[report.file], title:report.file.name, text:report.mail}).catch(e => { if (e && e.name !== 'AbortError'){ const m = t.closest('.msg'); if (m) m.insertAdjacentHTML('beforeend', '<div style="margin-top:8px">Sharing didn’t open. Use Download, then attach the file.</div>'); } });
    return; }
  case 'dl-pdf': {
    const report = pdfActions.get(t);
    if (report && report.fitId === S.id) downloadFile(report.file, report.file.name);
    return; }
  }
});
function selectMail(){ const r = document.createRange(); r.selectNodeContents($('#mail')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
function editForm(e){
  const t = e.target, d = t.dataset;
  if (d.staffNote !== undefined){
    enterField(STAFF_NOTE, t.value);
    for (const {key} of LEGACY_STAFF_NOTES) delete S.v[key];
    save(); return;
  }
  if (d.k){
    let v = t.value;
    if (d.num !== undefined){ const n = parseFloat(v.replace(',', '.').replace('−', '-')); v = v.trim() === '' || isNaN(n) ? '' : n; delete S.v[d.k + '_c']; }
    enterField(d.k, v);
    if (d.k === 'email'){ $$('[data-k="email"]').forEach(x => { if (x !== t) x.value = t.value; }); }
    save(); refresh(); renderRail(); renderHeader(); return;
  }
  if (d.pk){ const p = S.photos.find(x => x.id === d.pk); if (p){ p[d.f] = t.value; save(); } return; }
  if (d.prod !== undefined){ S.products[+d.prod][d.f] = t.value; save(); return; }
}
document.addEventListener('input', editForm);
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.k === 'date' && t.value !== S.v.date) editForm(e);
  if (t.matches('input[type="file"]:is(#file, [data-slot])') && t.files.length){ addFiles([...t.files], t.dataset.slot); t.value = ''; }
});
function wireDrop(){
  const z = $('#drop'); if (!z) return;
  ['dragenter','dragover'].forEach(n => z.addEventListener(n, e => { e.preventDefault(); z.classList.add('over'); }));
  ['dragleave','drop'].forEach(n => z.addEventListener(n, () => z.classList.remove('over')));
  z.addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer.files.length) addFiles([...e.dataTransfer.files]); });
}
const mzc = $('#mz-c');
mzc.addEventListener('pointerdown', mzDown); mzc.addEventListener('pointermove', mzMove); mzc.addEventListener('pointerup', mzUp); mzc.addEventListener('pointercancel', mzUp);
let CMP = null, compareRequest = 0;
async function openCompare(){
  const [a, b] = sidePair()[0] || [];
  if (!a || !b) return;
  const fit = S, request = ++compareRequest;
  const sources = await Promise.all([a,b].map(photo => composite(photoRecord(photo)))).catch(() => []);
  if (S !== fit || request !== compareRequest || !sources.every(Boolean) || sources.length !== 2) return;
  $('#cmp-a').src = sources[0]; $('#cmp-b').src = sources[1];
  $('#cmp-ttl').textContent = `Before & after · ${fullName() || 'Rider'}`;
  CMP = {w:a.w || b.w || 3, h:a.h || b.h || 2, x:0.5, drag:false};
  $('#cmp').hidden = false; layoutCmp();
}
function layoutCmp(){
  const st = $('#cmp-stage'), box = $('#cmp-box');
  const s = Math.min((st.clientWidth - 24) / CMP.w, (st.clientHeight - 24) / CMP.h);
  box.style.width = CMP.w * s + 'px'; box.style.height = CMP.h * s + 'px'; setCmp(CMP.x);
}
function setCmp(x){ CMP.x = Math.max(0, Math.min(1, x)); $('#cmp-b').style.clipPath = `inset(0 0 0 ${(CMP.x * 100).toFixed(2)}%)`; $('#cmp-h').style.left = (CMP.x * 100).toFixed(2) + '%'; }
const cmpBox = $('#cmp-box');
const cmpAt = e => { const r = cmpBox.getBoundingClientRect(); setCmp((e.clientX - r.left) / r.width); };
cmpBox.addEventListener('pointerdown', e => { if (!CMP) return; e.preventDefault(); CMP.drag = true; cmpBox.setPointerCapture(e.pointerId); cmpAt(e); });
cmpBox.addEventListener('pointermove', e => { if (CMP && CMP.drag) cmpAt(e); });
['pointerup','pointercancel'].forEach(n => cmpBox.addEventListener(n, () => { if (CMP) CMP.drag = false; }));

// Full-screen tools act as dialogs: keyboard focus stays in the tool that is
// visible, and returns to its opener after the existing close action completes.
const fitOverlays = [...document.querySelectorAll('.overlay')], fitReturns = new WeakMap();
let fitModal = null;
const fitControls = el => [...el.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex="0"]')]
  .filter(x => x.getClientRects().length && !x.closest('[inert]'));
function syncFitDialogs(){
  const next = fitOverlays.filter(el => !el.hidden).at(-1) || null, was = fitModal;
  if (next === was) return;
  if (next && !fitReturns.has(next)) fitReturns.set(next, document.activeElement);
  fitModal = next;
  for (const el of document.querySelectorAll('.top, .shell, .pager')) el.inert = !!next;
  for (const el of fitOverlays){
    el.inert = !!next && el !== next;
    el.setAttribute('aria-modal', String(el === next));
  }
  const returning = was?.hidden && fitReturns.get(was);
  if (next){
    const search = next.classList.contains('windows-library') ? next.querySelector('#fits-q') : null;
    (returning?.isConnected && next.contains(returning) && returning.getClientRects().length ? returning : search || fitControls(next)[0] || next).focus({preventScroll:true});
  }
  else if (was){
    const target = fitReturns.get(was); fitReturns.delete(was);
    if (target?.isConnected && target.getClientRects().length) target.focus({preventScroll:true});
    else { const main = $('#main'); main.tabIndex = -1; main.focus({preventScroll:true}); }
  }
  for (const el of fitOverlays) if (el.hidden) fitReturns.delete(el);
}
const fitDialogChanges = new MutationObserver(syncFitDialogs);
for (const el of fitOverlays){
  el.setAttribute('role', 'dialog'); el.tabIndex = -1;
  const title = el.querySelector('.ov-bar .ttl');
  if (title){ title.id ||= `fit-tool-${el.id}`; el.setAttribute('aria-labelledby', title.id); }
  fitDialogChanges.observe(el, {attributes:true, attributeFilter:['hidden']});
}
document.addEventListener('keydown', e => {
  if (e.key !== 'Tab' || !fitModal || $('dialog[open]')) return;
  const controls = fitControls(fitModal), first = controls[0], last = controls.at(-1);
  if (!first){ e.preventDefault(); fitModal.focus(); }
  else if (!fitModal.contains(document.activeElement) || (e.shiftKey && document.activeElement === first)){ e.preventDefault(); (e.shiftKey ? last : first).focus(); }
  else if (!e.shiftKey && document.activeElement === last){ e.preventDefault(); first.focus(); }
});

// Keep sticky navigation clear of the status and collaboration rows when they wrap.
if (!DESKTOP && window.ResizeObserver){
  new ResizeObserver(([entry]) => {
    document.documentElement.style.setProperty('--studio-top', entry.target.offsetHeight + 'px');
  }).observe($('.top'));
}
window.addEventListener('resize', () => { jumpEdge(); if (!$('#ov').hidden) fitPages(); if (MZ) layoutMZ(); if (CMP) layoutCmp(); });
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || e.defaultPrevented || $('dialog[open]')) return;
  if (!$('#fits').hidden) $('#fits').hidden = true;
  else if (CMP){ $('#cmp').hidden = true; CMP = null; }
  else if (MZ) closeMZ();
  else if (!$('#ov').hidden) closeReport();
});

document.addEventListener('input', e => { if (e.target.id === 'fits-q') renderFits(); });

/* ---------------- start ---------------- */
(async () => {
  // (signed in? Not: the sign-in page. No answer at all, offline in the studio: carry on with what's on this device)
  if (DESKTOP){
    DRIVE = {};
    const session = await DESKTOP.sessionInfo?.().catch(() => null);
    ME = session?.name || '';
    $('[data-act="signout"]').hidden = !ME;
  } else try {
    const r = await fetch('api/me', {credentials:'same-origin', cache:'no-store'});
    if (r.status === 401){
      const invite = new URL(location.href).searchParams.get('fit');
      location.replace('login' + (invite && bridgeFitID.test(invite) ? '?fit=' + invite : '') +
        (location.hash.startsWith('#connect-windows=') ? location.hash : ''));
      return;
    }
    if (r.ok){
      const j = await r.json();
      ME = j.name || ''; GCLIENT = j.google || ''; GFIXED = !!j.googleFixed;
      $('#fit-download-windows').hidden = j.windowsInstaller !== true;
    }
  } catch(_){}
  $('#fit-export').hidden = !!DESKTOP;
  $('#who-me').textContent = ME ? `Signed in as ${ME}` : '';
  window.fitLive?.loadAccess();
  const initial = await load();
  activateFit(initial,lsGet(CUR) === initial.id);
  $('#storage-waiting').hidden = true;
  renderMain();
  void index();
  window.fitLive?.boot();
  if (!DESKTOP && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  showSaved();
  if (DESKTOP) document.dispatchEvent(new Event('fit-desktop-ready'));
  else {
    addEventListener('online', () => driveSyncAll());
    addEventListener('storage',event => {
      if (event.key !== IDX) return;
      INDEX = null; indexVersion++;
      if (!$('#fits').hidden) void listFits().then(renderFits);
    });
    if (GCLIENT && DRIVE.on){ void loadGsi(); if (tokenOk()) void driveSyncAll(); }
    loadScript(new URL('windows-sync.js', location.href).href).catch(() => {});
  }
})();
