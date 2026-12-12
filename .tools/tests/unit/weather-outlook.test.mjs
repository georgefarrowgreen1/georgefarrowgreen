import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hourCopy, windowDetails, rainSummary } from '../../../weather/outlook.js';
import { makeFormat, HOUR } from '../../../weather/format.js';
import { routeLines } from '../../../weather/radar.js';

const f = makeFormat({clock:'24',wind:'kmh',temp:'c'});
test('Weather presents the selected measure and leaves absent readings unknown', () => {
  const h = {temp:12,pop:0,code:2,wind:23,dir:90,gust:42};
  assert.deepEqual(hourCopy(h,{temp:10},f,'rain').values,['0%',f.temp(10)]);
  assert.deepEqual(hourCopy(h,null,f,'wind').values,[f.wind(23),'E']);
  assert.deepEqual(hourCopy({...h,pop:null},null,f,'temp').values,[f.temp(12),'–']);
  assert.match(hourCopy(h,null,f,'wind').summary,/gusts 42/);
});
test('Partial hours count and missing measurements do not become dry, calm hours', () => {
  const hourly = [{t:0,pop:10,wind:4,gust:23},{t:HOUR,pop:20,wind:10,gust:null},{t:2*HOUR,pop:90,wind:60,gust:70}];
  const text = windowDetails({hourly},{start:HOUR/2,end:2*HOUR},f);
  assert.match(text,/20%/);
  assert.match(text,/Wind up to 10/);
  assert.doesNotMatch(text,/Gusts|90%/);
  assert.equal(windowDetails({hourly},{start:null,end:HOUR},f),'');
  assert.equal(rainSummary({now:true,text:'Raining now.'},f),'Raining now.');
  assert.equal(rainSummary({kind:'rain',startsAt:10*HOUR,endsAt:11*HOUR},f),'Rain around 10:00, clearing around 11:00.');
});
test('Route overlays only retain drawable coordinates and preserve segment gaps', () => {
  const line=[[-1,52,300],[-.8,53,200]];
  assert.deepEqual(routeLines([line,line]),[[[-1,52],[-.8,53]],[[-1,52],[-.8,53]]]);
  for (const bad of [[],[[]],[[[1,1]]],[[[181,0],[2,1]]],[[[1,NaN],[1,2]]],[[[179,0],[-179,0]]],[Array(50001).fill([0,1])]])
    assert.throws(()=>routeLines(bad));
});
