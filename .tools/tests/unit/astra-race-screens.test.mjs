// The race board's pure helpers: TV mode's road groups and the finish podium.
import test from "node:test";
import assert from "node:assert/strict";
import {raceGroups} from "../../../fitness/astra-tv.js";
import {podium, ordinal} from "../../../fitness/astra-racing.js";
import {classify} from "../../../fitness/astra-race-rules.js";

const rider=(id,metres,speed=10)=>({id,label:id,metres,speed});

test("raceGroups splits the field at gaps over 25 m, front first", () => {
  const groups=raceGroups([rider("c",590),rider("a",640),rider("b",632),rider("d",586),rider("e",520,8),rider("f",516)]);
  assert.deepEqual(groups.map(g=>g.name),["Front","Chase","Bunch"]);
  assert.deepEqual(groups.map(g=>g.riders.map(r=>r.id)),[["a","b"],["c","d"],["e","f"]]);
  // Gaps run to the leader: metres, and seconds at the group head's own speed.
  assert.deepEqual(groups.map(g=>[g.gap,g.seconds]),[[0,0],[50,5],[120,15]]);
});

test("raceGroups names one bunch, two groups and numbered chases", () => {
  assert.deepEqual(raceGroups([rider("a",100),rider("b",90)]).map(g=>g.name),["Bunch"]);
  assert.deepEqual(raceGroups([rider("a",200),rider("b",100)]).map(g=>g.name),["Front","Chase"]);
  assert.deepEqual(raceGroups([rider("a",400),rider("b",300),rider("c",200),rider("d",100)]).map(g=>g.name),
    ["Front","Chase 1","Chase 2","Bunch"]);
  // A split exactly at the threshold stays together; a stopped head never divides by zero.
  assert.equal(raceGroups([rider("a",100),rider("b",75)]).length,1);
  assert.equal(raceGroups([rider("a",100),rider("b",0,0)])[1].seconds,100);
  assert.deepEqual(raceGroups([]),[]);
  assert.deepEqual(raceGroups([{id:"x",metres:NaN}]),[]);
});

test("podium keeps the ranking's own order and places, and finds you", () => {
  const virtual=[{id:3,name:"Maya",points:20},{id:1,name:"Jo",points:11},{id:0,name:"You",points:7},{id:2,name:"Ravi",points:4}];
  const p=podium(virtual);
  assert.deepEqual(p.top.map(r=>[r.place,r.name,r.mine]),[[1,"Maya",false],[2,"Jo",false],[3,"You",true]]);
  assert.equal(p.place,3);assert.equal(p.total,4);
  // Outside the top three, you still get your place; nothing is invented for an empty step.
  assert.equal(podium([...virtual.slice(0,2),virtual[3],virtual[2]]).place,4);
  assert.deepEqual(podium([{id:5,name:"Solo"}]).top.length,1);
  assert.equal(podium([{id:5,name:"Solo"}]).place,null);
  // Server results: classify's dead heats share a place.
  const rows=[{id:"a",finish:60000,joined:1},{id:"b",finish:60000,joined:2},{id:"c",finish:61000,joined:3,mine:true},{id:"d",finish:null,joined:4}];
  const server=podium(classify(rows),r=>r.mine);
  assert.deepEqual(server.top.map(r=>r.place),[1,1,3]);
  assert.equal(server.place,3);assert.equal(server.total,3);
});

test("ordinal suffixes", () => {
  assert.deepEqual([1,2,3,4,11,12,13,21,22,23,101,111].map(ordinal),
    ["1st","2nd","3rd","4th","11th","12th","13th","21st","22nd","23rd","101st","111th"]);
});
