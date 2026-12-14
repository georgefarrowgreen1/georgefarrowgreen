const {test,before,after}=require('node:test'),assert=require('node:assert/strict'),{chromium}=require('playwright'),{resolve}=require('node:path'),{existsSync}=require('node:fs'),{mkdir,writeFile}=require('node:fs/promises'),{pathToFileURL}=require('node:url');
const ROOT=resolve(__dirname,'../..'),IFL=process.env.ROOF_IFL||resolve(ROOT,'../inflite');
let browser,serveKit,KIT,GPX,ACT;
const coords=[[1,52.8],[1.06,52.85],[1.14,52.82],[1.12,52.77],[1.02,52.78],[1,52.8]];
const points=coords.slice(0,-1).flatMap((p,i)=>Array.from({length:50},(_,j)=>p.map((n,k)=>n+(coords[i+1][k]-n)*j/50))).concat([coords.at(-1)]);
before(async()=>{
 ({serveKit,KIT}=await import('./roofkit/serve.mjs'));const {activityFromGpx}=await import(pathToFileURL(resolve(ROOT,'fitness/formats.js'))),{summarise}=await import(pathToFileURL(resolve(ROOT,'fitness/load.js')));
 const start=Date.UTC(2026,10,8,11,5);GPX=`<?xml version="1.0"?><gpx version="1.1" creator="InFlite test"><trk><name>Morning Ride</name><type>cycling</type><trkseg>${points.map(([lon,lat],i)=>`<trkpt lat="${lat}" lon="${lon}"><ele>${10+i*.2}</ele><time>${new Date(start+i*10000).toISOString()}</time></trkpt>`).join('')}</trkseg></trk></gpx>`;
 ACT={id:'s123456',name:'Morning Ride',start,sport:'ride',file:'ride.gpx',type:'gpx',sum:summarise(activityFromGpx(GPX,'ride.gpx'),{ftp:250,weight:75,lthr:160,maxHr:185})};
 browser=await chromium.launch({...(process.env.CHROMIUM||existsSync('/usr/bin/chromium')?{executablePath:process.env.CHROMIUM||'/usr/bin/chromium'}:{}),args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
});after(async()=>browser?.close());
// Synthetic geography isolates export/projection tests from public tile availability.
const polygon=(coordinates,kind)=>({type:'Feature',properties:{kind},geometry:{type:'Polygon',coordinates:[coordinates]}});
const basemap={type:'FeatureCollection',features:[polygon([[.92,52.74],[1.06,52.74],[1.06,52.9],[.92,52.9],[.92,52.74]],'park'),polygon([[1.09,52.74],[1.22,52.74],[1.22,52.9],[1.09,52.9],[1.09,52.74]],'water'),{type:'Feature',properties:{kind:'road'},geometry:{type:'LineString',coordinates:[[.95,52.79],[1.04,52.81],[1.2,52.83]]}}]};
function fixtureStyle(){return {version:8,sources:{base:{type:'geojson',data:KIT+'/basemap.geojson'}},layers:[{id:'land',type:'background',paint:{'background-color':'#f4f2ee'}},...['park','water'].map(kind=>({id:kind,type:'fill',source:'base',filter:['==',['get','kind'],kind],paint:{'fill-color':kind==='park'?'#d5ecc6':'#9fcdf4'}})),{id:'road-edge',type:'line',source:'base',filter:['==',['get','kind'],'road'],paint:{'line-color':'#d8d2c8','line-width':6}},{id:'road',type:'line',source:'base',filter:['==',['get','kind'],'road'],paint:{'line-color':'#fff','line-width':4}}]};}
async function open(width=390,theme='light',failMap=false){
 const context=await browser.newContext({viewport:{width,height:900},colorScheme:theme,locale:'en-GB',timezoneId:'Europe/London',acceptDownloads:true,reducedMotion:'reduce'});await serveKit(context,{main:ROOT+'/',ifl:IFL+'/'});
 await context.route(KIT+'/fitness/mapstyle.js',r=>r.fulfill({contentType:'text/javascript',body:'export const routeStyle=()=>('+JSON.stringify(fixtureStyle())+');'}));
 await context.route(KIT+'/basemap.geojson',r=>failMap?r.abort():r.fulfill({json:basemap}));
 await context.route(/\/api\/fitness\//,async r=>{const path=new URL(r.request().url()).pathname.split('/api/fitness/')[1];if(path==='acts/'+ACT.id)return r.fulfill({body:GPX,contentType:'application/octet-stream'});return r.fulfill({json:path.startsWith('me')?{signedIn:true,id:'u-kit-0001',name:'Alex',ver:1,data:{profile:{ftp:250,weight:75,lthr:160,maxHr:185,set:['ftp']},rhythm:null,plan:null,swaps:{},workouts:[],prefs:{onboarded:true,ask:false,maps:'tap'}},acts:[ACT],garmin:{on:false},health:{on:false},strava:{on:false},offers:[],times:[]}:{}});});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(KIT+'/?module=/fitness/roof/fitness.js&apps=weather,fitness');await page.waitForFunction(()=>window.kit?.ready);await page.evaluate(()=>kit.F.nav.go('/fitness/'));await page.getByRole('tab',{name:'You',exact:true}).click();await page.locator('.fx-personal [data-personal=activities]').click();const row=page.locator('[data-k=act][data-id="'+ACT.id+'"]');await row.waitFor();await row.click();const sheet=page.locator('dialog[data-sheet=act]');await sheet.locator('.stats').waitFor();return {context,page,sheet,errors};
}
async function image(page){const img=page.locator('dialog .share-img');await page.waitForFunction(()=>{const i=document.querySelector('dialog .share-img');if(i?.complete&&i.naturalWidth===1080)return true;const said=document.querySelector('dialog .share-said')?.textContent;if(said&&said!=='Drawing it…'&&!i?.getAttribute('src'))throw Error(said);return false;}).catch(async error=>{await save('share-failed',page);throw Error(error.message+'; '+JSON.stringify(await page.locator('dialog .share-said').allTextContents()));});return img.evaluate(i=>{const c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;const g=c.getContext('2d');g.drawImage(i,0,0);const data=g.getImageData(0,0,c.width,c.height).data;let park=0,water=0,blue=0;for(let k=0;k<data.length;k+=4){if(data[k]===213&&data[k+1]===236&&data[k+2]===198)park++;if(data[k]===159&&data[k+1]===205&&data[k+2]===244)water++;if(data[k]===22&&data[k+1]===119&&data[k+2]===237)blue++;}return {width:c.width,height:c.height,park,water,blue,png:c.toDataURL()};});}
async function save(name,page,png){if(!process.env.RIDE_SCREENSHOTS)return;await mkdir(process.env.RIDE_SCREENSHOTS,{recursive:true});await page.screenshot({path:process.env.RIDE_SCREENSHOTS+'/'+name+'.png'});if(png)await writeFile(process.env.RIDE_SCREENSHOTS+'/'+name+'-export.png',Buffer.from(png.split(',')[1],'base64'));}
test('timed GPX goes to the activity reader while untimed routes retain their limits', async () => {
 const { context, page } = await open();
 try {
  const result = await page.evaluate(async () => {
   // The kit's synthetic HTTP origin does not expose secure-context UUIDs.
   crypto.randomUUID ??= () => '12345678-1234-4123-8123-123456789abc';
   const { importFiles } = await import('/fitness/roof/route-files.js');
   const core = await import('/fitness/roof/core.js');
   const point = (lat, time) => `<trkpt lat="${lat}" lon="1">${time ? `<time>${time}</time>` : ''}</trkpt>`;
   const times = ['2026-01-01T12:00:00Z', '2026-01-01T12:01:00Z'];
   const track = (segments, extra = '') => `<gpx>${extra}<trk><type>cycling</type>${segments.map(points => `<trkseg>${points}</trkseg>`).join('')}</trk></gpx>`;
   const padding = `<!--${'x'.repeat(5 * 1024 * 1024)}-->`;
   const route = point(52) + point(52.002);
   const files = [
    new File([track([point(52, times[0]), point(52.002, times[1])])], 'multi-segment.gpx'),
    new File([track([point(52, times[0].replace('01T', '02T')) + point(52.002, times[1].replace('01T', '02T'))], padding)], 'large-activity.gpx'),
    new File([track([route], padding)], 'large-route.gpx'),
    new File([track([route, route])], 'multi-segment-route.gpx'),
    new File([track([point(52).repeat(12001)])], 'too-many-points.gpx'),
    new File([track([route], '<metadata><time>2026-01-01T12:00:00Z</time></metadata>')], 'route.gpx'),
   ];
   const got = await importFiles({ core }, files, () => true);
   return { acts: got.acts.map(a => [a.file, a.s.t]), routes: got.routes.map(r => r.name), skipped: got.skipped };
  });
  assert.deepEqual(result.acts, [['large-activity.gpx', [0, 60]], ['multi-segment.gpx', [0, 60]]], result.skipped.join('\n'));
  assert.deepEqual(result.routes, ['route'], result.skipped.join('\n'));
  assert.deepEqual(result.skipped, [
   'large-route.gpx: Use a GPX route under 5 MB.',
   'multi-segment-route.gpx: Import one continuous GPX track or route at a time.',
   'too-many-points.gpx: Use a route with 2–12,000 points.',
  ]);
 } finally { await context.close(); }
});
test('ride map control remains a compact overlay and action pills fit phones and desktop',async()=>{
 for(const [width,theme]of [[320,'light'],[390,'dark'],[1440,'light']]){const {context,page,sheet,errors}=await open(width,theme);try{
  assert.equal(await sheet.getByRole('heading', {name:'Morning Ride', exact:true}).count(), 1, 'the ride has one visible title');
  const sizes=await sheet.locator('.map').evaluate(m=>{const map=m.getBoundingClientRect(),route=m.querySelector(':scope>svg').getBoundingClientRect(),b=m.querySelector('.map-show').getBoundingClientRect(),icon=m.querySelector('.map-show svg').getBoundingClientRect();return {map,route,button:b,icon};});assert.equal(sizes.icon.width,14);assert.equal(sizes.icon.height,14);assert.ok(sizes.button.height<=44);assert.ok(sizes.button.y>=sizes.map.y&&sizes.button.y<sizes.map.y+20);assert.ok(Math.abs(sizes.map.height-sizes.route.height)<1);assert.deepEqual(await sheet.locator('.act-links .pill').allTextContents(),['Workout review','Rename','Share','View on Strava']);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);assert.deepEqual(errors,[]);await save('ride-'+width+'-'+theme,page);}finally{await context.close();}}
});
test('the shared PNG includes a map underlay and cleans up its WebGL renderer',async()=>{
 const {context,page,sheet,errors}=await open();try{await sheet.locator('[data-k=share]').click();const result=await image(page);assert.equal(result.height,1920);assert.ok(result.park>1000&&result.water>1000,'geographic underlay is present in the exported image');assert.equal(await page.locator('[data-share-map]').count(),0);assert.equal(await page.locator('.maplibregl-map').count(),0);assert.deepEqual(errors,[]);await save('map-share',page,result.png);}finally{await context.close();}
});
test('a failed basemap still produces a route image and releases the renderer',async()=>{
 const {context,page,sheet,errors}=await open(390,'light',true);try{await sheet.locator('[data-k=share]').click();const result=await image(page);assert.equal(result.width,1080);assert.ok(result.blue>100,'route remains visible without a basemap');assert.equal(result.park+result.water,0);assert.equal(await page.locator('[data-share-map]').count(),0);assert.equal(await page.locator('.maplibregl-map').count(),0);assert.deepEqual(errors,[]);}finally{await context.close();}
});

test("Share offers a separate Fitness + preview for the selected ride without posting", async () => {
 const {context,page,sheet,errors}=await open(320,"dark");
 try {
  const calls=[];
  await page.route(KIT+"/api/fitness/social", r=>{
    const input=r.request().postDataJSON();
    calls.push(input.op);
    return r.fulfill({json:{
      me:{id:"test-member",name:"Alex",handle:"alex"},clubs:[],people:[],notices:[],events:[],posts:[{id:"own-"+ACT.id, personal:true, activity:ACT.id, title:ACT.name, recorded:ACT.start, sport:ACT.sport}],
      activities:[{id:ACT.id,title:ACT.name,sport:ACT.sport,distance:23000,seconds:3600,start:ACT.start}]
    }});
  });
  await sheet.locator('[data-k="share"]').click();
  await sheet.getByRole("button",{name:"Share in Fitness +"}).click();
  const edit=page.locator('dialog#sheet[open] #editForm');
  assert.equal(await edit.locator('[name="title"]').inputValue({timeout:6000}),ACT.name);
  assert.equal(await edit.locator('[name="audience"]').inputValue(),"private");
  assert.deepEqual(calls,["read"]);
  await page.locator('dialog#sheet[open] [data-do="close"]').first().click();
  await page.locator('[data-do="recording '+ACT.id+'"]').last().click();
  await sheet.locator('[data-k="share"]').click();
  await sheet.getByRole("button",{name:"Share in Fitness +"}).click();
  assert.equal(await edit.locator('[name="title"]').inputValue({timeout:6000}),ACT.name);
  assert.deepEqual(calls,["read","read"]);
  assert.deepEqual(errors,[]);
 } finally { await context.close(); }
});
