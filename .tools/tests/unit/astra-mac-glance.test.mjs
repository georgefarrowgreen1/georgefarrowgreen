import test from "node:test";
import assert from "node:assert/strict";
import {glance} from "../../astra-mac/Web/glance.js";
import {passport} from "../../astra-mac/Web/launch.js";
import {challenge,emptyBook,stages} from "../../../fitness/astra-expeditions.js";
import {titleOf} from "../../../fitness/astra-deck.js";

// The Mac's native Home fills its right column from these fields. They are
// totals, calendar days and public catalogue names only.
const day=(month,date)=>(month-1)*32+date;

test("An empty or missing passport adds nothing to the Mac home bridge",()=>{
  assert.deepEqual(glance(null,false),{});
  assert.deepEqual(glance("book",false),{});
  assert.deepEqual(glance({rides:3,distance:1000,peaks:[]},true),{});
  assert.deepEqual(passport({rides:3,distance:160934.4,peaks:["a","b"]},true),{rides:3,distance:100,peaks:2,imperial:true});
});

test("This year's totals and the days ridden cross as whole numbers in the rider's units",()=>{
  const now=new Date(2026,11,21,18,30);
  const book={gain:1234.6,years:{
    2026:{metres:1240400,seconds:221400,ascent:12480.4,longest:86400,rides:52,
      days:[day(12,21),day(12,19),day(12,15),day(11,17),day(11,16),day(3,2),day(2,31),0,400,"x"],regions:["private"]},
    2025:{metres:5,seconds:5,ascent:5,longest:5,rides:1,days:[day(12,30)]}}};
  const metric=glance(book,false,now);
  // Seven real days: the junk entries (0, 400, "x") are not counted. 31 February
  // is a day code the recorder can't write, and falls in February's column.
  assert.deepEqual(metric.year,[2026,52,1240,12480,7,3690,86, 0,1,1,0,0,0,0,0,0,0,2,3]);
  assert.equal(metric.year.length,19);
  assert.equal(metric.gain,1235);
  // 17 November is the first of the last 35 days; 16 November is outside them.
  assert.deepEqual(metric.days,[20261221,20261219,20261215,20261117]);
  const miles=glance(book,true,now);
  assert.deepEqual(miles.year.slice(0,7),[2026,52,771,40946,7,3690,54]);
  assert.equal(miles.gain,4051);
  assert(!JSON.stringify(metric).includes("private"));
  for(const value of Object.values(metric).flat())assert(typeof value!=="number"||Number.isSafeInteger(value));
});

test("The days ridden carry over the turn of the year",()=>{
  const now=new Date(2027,0,3,9);
  const book={years:{2026:{metres:1,seconds:1,ascent:1,longest:1,rides:2,days:[day(12,30),day(11,20)]},
    2027:{metres:1,seconds:1,ascent:1,longest:1,rides:1,days:[day(1,2),day(1,9)]}}};
  const fields=glance(book,false,now);
  assert.equal(fields.year[0],2027);
  // 9 January has not happened yet and 20 November is too long ago.
  assert.deepEqual(fields.days,[20261230,20270102]);
  assert.equal(glance({years:{2025:{rides:1,days:[day(6,1)]}}},false,now).year,undefined);
});

test("The weekly challenge and the next Grand Tour stage are public catalogue names",()=>{
  const now=new Date(2026,11,21),week=challenge(now.getTime());
  const fresh=glance(emptyBook(),false,now);
  assert.equal(fresh.weekly,titleOf(week.key));
  assert(fresh.weeklyDistance>0&&fresh.weeklyWon===false);
  assert.equal(fresh.tour,undefined);
  const won=glance({...emptyBook(),weeks:{[week.week]:week.key},tour:[[],[]],club:{name:"private"}},false,now);
  assert.equal(won.weeklyWon,true);
  assert.deepEqual(won.tour,[2,stages.length]);
  assert.equal(won.tourStage,titleOf(stages[2][0]));
  assert.equal(won.tourKind,stages[2][1]);
  assert(!JSON.stringify(won).includes("private"));
  const finished=glance({...emptyBook(),tour:Array(9).fill([])},false,now);
  assert.deepEqual(finished.tour,[stages.length,stages.length]);
  assert.equal(finished.tourStage,undefined);
});
