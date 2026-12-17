const {test,before,after}=require('node:test'),assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright'),{resolve,extname}=require('node:path'),{existsSync,readFileSync,mkdirSync}=require('node:fs'),{pathToFileURL}=require('node:url');
const ROOT=resolve(__dirname,'../..'),IFL=resolve(ROOT,'../inflite'),MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};let browser,serveKit,KIT,fixtures;
before(async()=>{({serveKit,KIT}=await import('./roofkit/serve.mjs'));fixtures=await import(pathToFileURL(ROOT+'/.tools/tests/unit/fixtures/mk.mjs'));browser=process.env.GEOMETRY_BROWSER==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});});
after(async()=>browser?.close());
async function world(spec){const ctx=await browser.newContext({viewport:{width:spec.width,height:1000},colorScheme:spec.theme,hasTouch:!!spec.touch,reducedMotion:spec.welcome?'no-preference':'reduce',serviceWorkers:'block'});
 if(spec.hosted)await serveKit(ctx,{main:ROOT+'/',ifl:IFL+'/'});
 else await ctx.route('http://finance.kit.test/**',async r=>{const u=new URL(r.request().url());if(u.pathname.startsWith('/api/'))return r.fallback();const file=resolve(ROOT+'/markets','.'+(u.pathname==='/'?'/index.html':u.pathname));return file.startsWith(ROOT+'/markets/')&&existsSync(file)?r.fulfill({body:spec.welcome&&file.endsWith('/app.js')?readFileSync(file,'utf8')+'\nexport { welcome as welcomeProbe };':readFileSync(file),contentType:MIME[extname(file)]||'application/octet-stream'}):r.fulfill({status:404,body:'not found'});});
 const acc=fixtures.kitAccount();acc.cash=[{id:'a0e00701-b227-4f16-b14d-59c16f10873f',name:'Everyday savings',amount:10000,rate:3.96,tier:{limit:5000,rate:.7},payout:{date:'2030-01-31',repeat:'monthly',monthEnd:true}}];const api=fixtures.marketsApi({acc:spec.welcome?null:acc});
 await ctx.route('**/api/markets/**',async r=>{const req=r.request();if(new URL(req.url()).pathname.endsWith('/chart')){const t=Math.floor(Date.now()/1000);return r.fulfill({json:{t:[t-86400*30,t-86400*15,t],c:[2.9,3,3.12],base:3,cur:'GBP',tz:'Europe/London'}});}const v=await api.fetch(req.url(),{method:req.method(),body:req.postData()});return r.fulfill({status:v.ok?200:404,json:await v.json()});});
 const p=await ctx.newPage(),errors=[];p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message));await p.goto(spec.hosted?KIT+'/?module=/markets/roof/markets.js&apps=weather,markets':'http://finance.kit.test/');if(spec.hosted){await p.waitForFunction(()=>window.kit?.ready);await p.evaluate(()=>kit.F.nav.go('/markets/'));await p.locator('.pseg').waitFor();}else await p.locator(spec.welcome?'.welcome .ifl-tagline':spec.width>=1100?'.desk':'.pseg').waitFor();return {p,ctx,errors};
}
const visible=(p,s)=>p.locator(s).filter({visible:true});
async function geometry(p,root){const result=await p.locator(root).filter({visible:true}).first().evaluate(e=>({square:[...e.querySelectorAll('button')].filter(b=>!b.closest('[hidden]')&&b.getClientRects().length&&parseFloat(getComputedStyle(b).borderRadius)===0).map(b=>b.className+':'+b.textContent.slice(0,30)),overflow:document.documentElement.scrollWidth>innerWidth+1}));assert.deepEqual(result.square,[],'action controls have rounded focus/touch geometry');assert.equal(result.overflow,false,'geometry stays inside the viewport');}
async function shot(p,name){if(process.env.GEOMETRY_SCREENSHOTS){mkdirSync(process.env.GEOMETRY_SCREENSHOTS,{recursive:true});await p.screenshot({path:process.env.GEOMETRY_SCREENSHOTS+'/'+name+'.png'});}}
const cases=[{width:320,theme:'light',hosted:false},{width:390,theme:'dark',hosted:false},{width:320,theme:'dark',hosted:true},{width:390,theme:'light',hosted:true},{width:1440,theme:'light',hosted:false},{width:1440,theme:'dark',hosted:true}];
for(const spec of cases)test(`Markets rounded controls and field focus ${spec.hosted?'Today':'native'} ${spec.width}px ${spec.theme}`,async()=>{const {p,ctx,errors}=await world(spec),name=(spec.hosted?'today':'native')+'-'+spec.width+'-'+spec.theme;
 try{await geometry(p,spec.hosted?'.m-markets':spec.width>=1100?'.desk':'section.view');
  if(spec.hosted)await p.evaluate(()=>kit.F.nav.go('/markets/#holdings'));else if(spec.width<1100)await p.locator('[data-tab=holdings]').click();await visible(p,'.cash-row').first().waitFor();await geometry(p,spec.hosted?'.m-markets':spec.width>=1100?'.desk':'section.view');
  await visible(p,'.cash-row').first().click();const select=p.locator('#mk-cash-payout-repeat');await select.waitFor();if(!spec.hosted)await p.waitForFunction(()=>{const d=document.querySelector('#sheet');return document.body.classList.contains('sheet-up')&&getComputedStyle(d).transform==='none'&&(d.getAnimations?.({subtree:true})||[]).every(a=>a.effect?.getTiming().iterations===Infinity||a.playState==='finished');});await select.focus();await p.waitForFunction(()=>{const e=document.querySelector('#mk-cash-payout-repeat'),field=e.closest('.field');return document.activeElement===e&&field.matches(':focus-within')&&(field.getAnimations?.()||[]).every(a=>a.playState==='finished');});assert.equal(await p.evaluate(()=>document.activeElement.id),'mk-cash-payout-repeat');const focus=await select.evaluate(e=>({outline:getComputedStyle(e).outlineStyle,appearance:getComputedStyle(e).appearance,radius:getComputedStyle(e.closest('.field')).borderRadius,shadow:getComputedStyle(e.closest('.field')).boxShadow,inside:getComputedStyle(e.closest('.field')).paddingInlineStart}));assert.equal(focus.outline,'none','the field owns focus without a second inner select box');assert.equal(focus.appearance,'none','WebKit does not paint an inner square select bezel');assert.equal(parseFloat(focus.radius),16);assert.ok(parseFloat(focus.inside)>=16);assert.notEqual(focus.shadow,'none','keyboard focus remains visible on the field');
  const primary=await p.locator('#mk-cash-save').evaluate(e=>({radius:parseFloat(getComputedStyle(e).borderRadius),height:e.getBoundingClientRect().height,align:getComputedStyle(e).textAlign}));assert.ok(primary.radius>=primary.height/2);assert.equal(primary.align,'center');await geometry(p,spec.hosted?'.ifl-sheet[data-app=markets]':'#sbody');await shot(p,name+'-cash-focus');
  if(spec.width>=1100&&!spec.hosted){const sheet=await p.locator('#sheet').evaluate(e=>({r:[getComputedStyle(e).borderTopLeftRadius,getComputedStyle(e).borderTopRightRadius,getComputedStyle(e).borderBottomLeftRadius,getComputedStyle(e).borderBottomRightRadius].map(parseFloat),bottom:e.getBoundingClientRect().bottom}));assert.ok(sheet.r.every(n=>n>=30));assert.ok(sheet.bottom<1000);await p.locator('.cash-editor button[aria-label=Close]').click();await select.waitFor({state:'detached'});assert.ok(await p.locator('.port .dt th button').evaluateAll(bs=>bs.every(b=>parseFloat(getComputedStyle(b).borderRadius)>=b.getBoundingClientRect().height/2&&parseFloat(getComputedStyle(b).paddingLeft)>=4)));await p.locator('[data-k="m:studies"]').click();await p.locator('.dmenu').waitFor();const menu=await p.locator('.dmenu').evaluate(e=>({radius:parseFloat(getComputedStyle(e).borderRadius),row:parseFloat(getComputedStyle(e.querySelector('button')).borderRadius),padding:parseFloat(getComputedStyle(e.querySelector('button')).paddingInlineStart),dx:[...e.querySelectorAll('.chk')].map(c=>{const r=c.getBoundingClientRect(),b=c.parentElement.getBoundingClientRect();return Math.abs(r.x+r.width/2-b.x-parseFloat(getComputedStyle(c.parentElement).paddingLeft)-8);})}));assert.ok(menu.radius>=22&&menu.row>=16&&menu.padding>=12);assert.ok(menu.dx.every(n=>n<1));await shot(p,name+'-menu');await p.locator('#dcmd').fill('GP');await p.locator('#dsug:not([hidden])').waitFor();assert.ok(await p.locator('#dsug').evaluate(e=>parseFloat(getComputedStyle(e).borderRadius)>=22));await shot(p,name+'-search');}
  if(spec.hosted){await p.evaluate(()=>kit.F.nav.go('/markets/#s=TSCO.L'));await p.locator('.ifl-sheet[data-app=markets] .tool').first().waitFor();await geometry(p,'.ifl-sheet[data-app=markets]');const tools=await p.locator('.ifl-sheet[data-app=markets] .tool').evaluateAll(bs=>bs.map(b=>{const r=b.getBoundingClientRect(),s=b.querySelector('svg').getBoundingClientRect(),label=b.querySelector('span:last-child');return {radius:parseFloat(getComputedStyle(b).borderRadius),inset:parseFloat(getComputedStyle(b).paddingLeft),center:Math.abs(r.x+r.width/2-s.x-s.width/2),clipped:label.scrollWidth>label.clientWidth+1};}));assert.ok(tools.every(t=>t.radius>=16&&t.inset>=8&&t.center<1&&!t.clipped),'stock action glyphs are centered and labels fit inside rounded controls');await shot(p,name+'-stock-actions');}
  assert.deepEqual(errors,[]);
 }finally{await ctx.close();}
});

// Exercise the actual signed-out renderer and its real CSS, including a fresh replay.
for(const spec of [{width:390,theme:'dark'},{width:1440,theme:'light'}])test(`Markets welcome copy keeps full contrast through entry and replay ${spec.width}px ${spec.theme}`,async()=>{
 const {p,ctx,errors}=await world({...spec,hosted:false,welcome:true});
 try{for(const replay of [false,true]){
  if(replay)await p.evaluate(async()=>{(await import('/app.js')).welcomeProbe();});
  const frames=await p.evaluate(()=>{
   const roots=[...document.querySelectorAll('.welcome .ifl-tagline,.welcome .ifl-cta')],animations=roots.map(e=>e.getAnimations().find(a=>a.animationName));
   for(const a of animations)a?.pause();
   // color-mix() backgrounds serialize as color(srgb ...), whose channels are
   // 0..1. Resolve the browser's actual CSS colour instead of treating those
   // channels as RGB bytes and accidentally measuring white glass as black.
   const canvas=document.createElement('canvas');canvas.width=canvas.height=1;const paint=canvas.getContext('2d',{willReadFrequently:true});
   const rgb=s=>{paint.clearRect(0,0,1,1);paint.fillStyle=s;paint.fillRect(0,0,1,1);const n=paint.getImageData(0,0,1,1).data;return [n[0],n[1],n[2],n[3]/255];};
   const blend=(a,b)=>a.slice(0,3).map((v,i)=>v*a[3]+b[i]*(1-a[3]));
   const lum=c=>c.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
   const ratio=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
   const sample=()=>[...document.querySelectorAll('.welcome .ifl-tagline,.welcome .ifl-brand,.welcome #sign-in,.welcome .ifl-new button')].map(e=>{
    const chain=[];let node=e,opacity=1;while(node){chain.unshift(node);opacity*=Number(getComputedStyle(node).opacity);node=node.parentElement;}
    let bg=[255,255,255];for(const n of chain)bg=blend(rgb(getComputedStyle(n).backgroundColor),bg);
    const c=getComputedStyle(e),stops=c.backgroundImage.match(/(?:rgba?|color|oklab|oklch|lab|lch)\([^)]*\)/g),backs=stops?.length?stops.map(rgb).map(v=>blend(v,bg)):[bg];
    return {text:e.textContent,opacity,contrast:Math.min(...backs.map(b=>ratio(blend(rgb(c.color),b),b)))};
   });
   const timings=animations.map(a=>a?.effect.getTiming()),duration=Math.max(...timings.map(t=>Number(t?.duration)||0)),delay=Math.max(...timings.map(t=>t?.delay||0));
   const frames=[0,delay,delay+duration/2,delay+duration].map(time=>{for(const a of animations)if(a)a.currentTime=time;return {time,copy:sample(),opacity:roots.map(e=>getComputedStyle(e).opacity)};});
   for(const a of animations)if(a){a.currentTime=0;frames.push({time:'restarted',copy:sample(),opacity:roots.map(e=>getComputedStyle(e).opacity)});}
   return {timings,frames};
  });
  assert.ok(frames.timings.every(t=>t&&Number(t.duration)<=360&&t.delay<=120),'copy entry is bounded to the shared duration and short delay');
  for(const frame of frames.frames){assert.ok(frame.opacity.every(v=>Number(v)===1));assert.ok(frame.copy.length>=4);for(const copy of frame.copy){assert.equal(copy.opacity,1,`${copy.text}: full opacity through ancestors at ${frame.time}`);assert.ok(copy.contrast>=4.5,`${copy.text}: ${copy.contrast.toFixed(2)}:1 at ${frame.time}`);}}
 }
 await p.emulateMedia({reducedMotion:'reduce'});const reduced=await p.evaluate(()=>[...document.querySelectorAll('.welcome .ifl-tagline,.welcome .ifl-cta')].map(e=>({name:getComputedStyle(e).animationName,opacity:getComputedStyle(e).opacity,transform:getComputedStyle(e).transform})));assert.ok(reduced.every(v=>v.name==='none'&&v.opacity==='1'&&v.transform==='none'));
 assert.deepEqual(errors,[]);
 }finally{await ctx.close();}
});

for(const hosted of [false,true])test(`Markets cash select retains visible focus in forced colors ${hosted?'Today':'native'}`,{skip:process.env.GEOMETRY_BROWSER==='webkit'?'Chromium forced-colors emulation':false},async()=>{
 const {p,ctx,errors}=await world({width:390,theme:'light',hosted});
 try{
  await p.emulateMedia({forcedColors:'active'});assert.equal(await p.evaluate(()=>matchMedia('(forced-colors: active)').matches),true);
  if(hosted)await p.evaluate(()=>kit.F.nav.go('/markets/#holdings'));else await p.locator('[data-tab=holdings]').click();await visible(p,'.cash-row').first().click();const select=p.locator('#mk-cash-payout-repeat');await select.waitFor();
  // Native opening autofocus runs on its second frame, after controls exist.
  // Move focus only once the sheet has completed that opening work.
  if(!hosted)await p.waitForFunction(()=>document.body.classList.contains('sheet-up')&&getComputedStyle(document.querySelector('#sheet')).transform==='none');
  await select.focus();
  const ring=await select.evaluate(e=>{const field=e.closest('.field'),c=getComputedStyle(field),probe=document.createElement('i');probe.style.color='Highlight';document.body.append(probe);const highlight=getComputedStyle(probe).color;probe.remove();return{focused:document.activeElement===e,within:field.matches(':focus-within'),shadow:c.boxShadow,style:c.outlineStyle,width:c.outlineWidth,offset:c.outlineOffset,color:c.outlineColor,highlight,radius:parseFloat(c.borderRadius),inner:getComputedStyle(e).outlineStyle};});
  assert.equal(ring.focused,true);assert.equal(ring.within,true);assert.equal(ring.shadow,'none','forced colors removes the decorative shadow');assert.equal(ring.style,'solid','the field retains a visible focus outline');assert.equal(ring.width,'2px');assert.equal(ring.offset,'-2px','the system outline fits inside the rounded field');assert.equal(ring.color,ring.highlight);assert.equal(ring.radius,16);assert.equal(ring.inner,'none','focus has one rounded owner');
  await p.emulateMedia({forcedColors:'none'});const normal=await select.evaluate(e=>{const c=getComputedStyle(e.closest('.field'));return {outline:c.outlineStyle,shadow:c.boxShadow,focused:document.activeElement===e};});assert.equal(normal.focused,true);assert.equal(normal.outline,'none','the system outline is limited to forced-color mode');assert.notEqual(normal.shadow,'none','regular focus returns when forced colors is off');assert.deepEqual(errors,[]);
 }finally{await ctx.close();}
});

// The two apps share presentation helpers, but have different navigation,
// chapter lifetimes and stock sheet hosts. Exercise each through its real UI.
for (const hosted of [true, false]) test(`Markets portfolio, list and story controls ${hosted ? 'in InFlite' : 'standalone'}`, async () => {
  const { p, ctx, errors } = await world({ hosted, width: 390, theme: 'dark' });
  const goto = async (key) => {
    if (!hosted) return p.locator('[data-tab=' + key + ']').click();
    const tab = p.locator('#hd [role=tab][data-sec=' + key + ']');
    await tab.click();
    await p.waitForFunction((id) => document.querySelector('#hd [role=tab][data-sec=' + id + ']')?.getAttribute('aria-selected') === 'true', key, { timeout: 3000 });
  };
  try {
    const axis = p.locator('.paxis');
    assert.match(await axis.innerText(), /\d\d:\d\d/);
    await p.locator('.pseg [data-r="1mo"]').click();
    await p.waitForFunction(() => document.querySelector('.paxis')?.innerText.match(/\d+ [A-Z][a-z]+/));
    await p.getByRole('button', { name: 'Next insight' }).click();
    await p.waitForFunction(() => document.querySelector('.pager span')?.textContent.startsWith('2 of'));
    await p.getByRole('button', { name: 'Previous insight' }).click();
    await p.waitForFunction(() => document.querySelector('.pager span')?.textContent.startsWith('1 of'));
    await goto('holdings');
    const filter = p.getByRole('searchbox', { name: 'Filter holdings and following' });
    const rows = visible(p, '.mk-hmain .item[data-sym]');
    await filter.waitFor();
    const before = await rows.evaluateAll((list) => list.map((r) => r.dataset.sym));
    assert.ok(before.length > 3);
    for (const [q, symbol] of [['NvDa', 'NVDA'], ['tesco', 'TSCO.L']]) {
      await filter.fill(q);
      assert.equal(await rows.count(), 1);
      assert.equal(await rows.first().getAttribute('data-sym'), symbol);
    }
    await filter.fill('missing symbol');
    assert.equal(await rows.count(), 0);
    assert.equal(await p.locator('.mk-filter [role=status]').innerText(), 'No matching investments');
    await filter.fill('');
    assert.deepEqual(await rows.evaluateAll((list) => list.map((r) => r.dataset.sym)), before);
    await filter.fill('tesco');
    await goto('today');
    await p.locator('.mk-portfolio').waitFor();
    await goto('holdings');
    await filter.waitFor();
    assert.equal(await filter.inputValue(), '');
    assert.equal(await rows.count(), before.length);
    await p.locator('.mk-hmain .per [data-k=back]').click();
    assert.equal(await p.locator('.mk-hmain .per [aria-pressed=true]').getAttribute('data-k'), 'back');
    assert.deepEqual(errors, []);
    await goto('news');
    await p.locator('[data-k="nf:unread"]').click();
    const stories = visible(p, '.ngroup a.story');
    const count = await stories.count();
    assert.ok(count > 1);
    const read = await stories.first().getAttribute('href');
    await stories.first().click();
    await visible(p, '.rhead').first().waitFor();
    await p.keyboard.press('Escape');
    await p.waitForFunction((before) => [...document.querySelectorAll('.ngroup a.story')].filter((e) => e.getClientRects().length).length === before - 1, count, { timeout: 3000 });
    assert.equal(await stories.count(), count - 1);
    assert.ok(!(await stories.evaluateAll((els) => els.map((a) => a.getAttribute('href')))).includes(read));
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});

test('Markets desk keeps the current chart and supports keyboard navigation and unread news', async () => {
  const { p, ctx, errors } = await world({ hosted: false, width: 1280, theme: 'light' });
  try {
    await p.keyboard.press('/');
    const input = p.getByRole('combobox', { name: 'Command' });
    assert.equal(await input.getAttribute('aria-expanded'), 'true');
    await input.press('ArrowDown');
    assert.equal(await input.getAttribute('aria-activedescendant'), await p.locator('#dsug [aria-selected=true]').getAttribute('id'));
    await input.press('Escape');
    await p.locator('#dhold tr[data-sym="TSCO.L"] .dname').press('Enter');
    await p.keyboard.press('ArrowDown');
    assert.equal(await p.locator('#dhold .dname:focus').getAttribute('data-k'), 'row:' + await p.locator('#dhold tr.on').getAttribute('data-sym'));
    await p.keyboard.press('ArrowUp');
    await p.locator('[data-k="r:1mo"]').click();
    const expand = p.locator('[data-k="expand"]');
    const width = await p.locator('.inst').evaluate((e) => e.clientWidth);
    await expand.click();
    assert.ok(await p.locator('.inst').evaluate((e) => e.clientWidth) > width);
    assert.equal(await p.locator('.inst h2').innerText(), 'Tesco');
    await p.keyboard.press('Escape');
    assert.equal(await expand.getAttribute('aria-pressed'), 'false');
    assert.equal(await p.locator('[data-k="r:1mo"]').getAttribute('aria-pressed'), 'true');
    await p.locator('.ivtabs [aria-selected=true]').press('ArrowRight');
    assert.equal(await p.locator('.ivtabs [aria-selected=true]').getAttribute('data-k'), 'v:hp');
    await p.locator('.dtabs [aria-selected=true]').press('End');
    await p.locator('.wgrid').waitFor();
    await p.locator('.dtabs [aria-selected=true]').press('ArrowLeft');
    await p.locator('.nrowd').first().waitFor();
    const count = await p.locator('.nrowd').count();
    await p.locator('.nrowd').first().click();
    assert.equal(await p.locator('[data-k="stories:unread"] small').textContent(), (count - 1) + ' stories');
    await p.locator('[data-k="stories:unread"]').click();
    assert.equal(await p.locator('.nrowd').count(), count - 1);
    await p.keyboard.press('w');
    await p.locator('.wgrid').waitFor();
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});

for (const hosted of [true, false]) test(`Markets price history stays readable after scrolling ${hosted ? 'in InFlite' : 'standalone'}`, async () => {
  const { p, ctx, errors } = await world({ hosted, width: 390, theme: 'dark', touch: true });
  try {
    if (hosted) await p.evaluate(() => kit.F.nav.go('/markets/#s=TSCO.L'));
    else {
      await p.locator('[data-tab=holdings]').click();
      await p.locator('.item[data-sym="TSCO.L"]').click();
    }
    const chart = p.getByRole('group', { name: /Price history/ });
    await chart.locator('path.line[d]').waitFor();
    await chart.evaluate((box) => {
      const sheet = box.closest('.sbody, .ifs-body');
      sheet.scrollTop += box.getBoundingClientRect().top - sheet.getBoundingClientRect().top + 90;
    });
    await p.locator(':is(.ifl-sheet, #sheet) .range-controls [data-r="1y"]').click();
    await p.waitForFunction(() => {
      const chart = document.querySelector('.chartbox');
      return chart.getBoundingClientRect().top >= chart.closest('.sbody, .ifs-body').getBoundingClientRect().top - 1;
    }, null, { timeout: 2500 });
    const tip = chart.locator('.scrub-tip');
    await chart.tap();
    assert.match(await tip.textContent(), /£3/);
    await chart.hover();
    assert.match(await tip.textContent(), /£3/);
    await chart.press('Home');
    assert.match(await tip.textContent(), /£2.90/);
    await chart.press('End');
    assert.match(await tip.textContent(), /£3.12/);
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});

for (const hosted of [true, false]) test(`Markets rejects ambiguous amounts and future dates before writing ${hosted ? 'in InFlite' : 'standalone'}`, async () => {
  const { p, ctx, errors } = await world({ hosted, width: 390, theme: 'dark', touch: true });
  const writes = [];
  try {
    await ctx.route('**/api/markets/holding', async route => {
      writes.push(route.request().postDataJSON());
      return route.fallback();
    });
    if (hosted) await p.evaluate(() => kit.F.nav.go('/markets/#s=TSCO.L'));
    else {
      await p.locator('[data-tab=holdings]').click();
      await p.locator('.item[data-sym="TSCO.L"]').click();
    }
    await p.getByRole('button', { name: 'Edit Holding' }).click();
    const qty = p.locator('#mk-qty'), cost = p.locator('#mk-cost'), since = p.locator('#mk-since'), save = p.locator('#mk-save');
    for (const [field, invalid, corrected] of [[qty, '1,25', '1.25'], [cost, '£1,25', '125p'], [since, '2099-01-01', '2024-01-01']]) {
      await field.fill(invalid);
      await save.click();
      assert.equal(await field.inputValue(), invalid);
      assert.ok(await field.evaluate(node => document.activeElement === node));
      assert.equal(writes.length, 0);
      await field.fill(corrected);
    }
    await Promise.all([p.waitForRequest('**/api/markets/holding'), save.click()]);
    assert.equal(writes.length, 1);
    assert.equal(writes[0].qty, 1.25);
    assert.equal(writes[0].cost, 1.25);
    assert.equal(writes[0].since, Date.parse('2024-01-01T12:00:00Z'));
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});

test('Markets deep links restore a usable sheet and the ISA rejects a decimal comma', async () => {
  const { p, ctx, errors } = await world({ hosted: true, width: 320, theme: 'light' });
  const writes = [];
  try {
    p.on('request', req => {
      if (req.method() !== 'GET' && req.url().endsWith('/api/markets/isa')) writes.push(req.postData());
    });
    const show = async key => {
      await p.evaluate(k => kit.F.nav.go('/markets/#' + k), key);
    };
    const checkSheet = async name => {
      const sheet = p.locator(`[data-app=markets][data-sheet="${name}"][open]`);
      await sheet.waitFor();
      assert.doesNotMatch(await sheet.textContent(), /NaN|undefined|Infinity/);
      assert.ok(await sheet.evaluate(node => node.scrollWidth <= node.clientWidth + 1), name);
      if (name === 'isa') {
        const amount = p.locator('#mk-isa');
        await amount.fill('20,50');
        await p.locator('#mk-isa-save').click();
        assert.equal(await amount.inputValue(), '20,50');
        assert.ok(await amount.evaluate(node => document.activeElement === node));
        assert.equal(writes.length, 0);
      }
      await p.keyboard.press('Escape');
      await sheet.waitFor({ state: 'hidden' });
    };
    for (const key of ['isa', 'income', 'vs', 'about']) {
      await show(key);
      await checkSheet(key === 'about' ? 'mk-about' : key);
    }
    await show('holdings');
    await p.locator('button[data-acct=isa]').click();
    await checkSheet('mk-account');
    await p.locator('.m-markets .links button').filter({ hasText: 'Add a Stock' }).first().click();
    await checkSheet('add-stock');
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});
