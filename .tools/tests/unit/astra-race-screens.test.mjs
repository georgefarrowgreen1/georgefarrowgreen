// The race board's pure helpers: TV mode's road groups and the finish podium.
import test from "node:test";
import assert from "node:assert/strict";
import {raceGroups} from "../../../fitness/astra-tv.js";
import {podium, ordinal} from "../../../fitness/astra-racing.js";
import {classify} from "../../../fitness/astra-race-rules.js";
import {raceResult, virtualStandings} from "../../../fitness/astra-expeditions.js";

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

test("podium: a dead heat that runs past the third step puts you on it", () => {
  const row=(id,finish,joined,mine)=>({id,name:id,finish,joined,mine});
  // Third and fourth cross together; the earlier entrant sorts first, and you are the later one.
  const shared=podium(classify([row("a",60000,1),row("b",61000,2),row("c",62000,3),row("me",62000,4,true),row("e",70000,5)]),r=>r.mine);
  assert.deepEqual(shared.top.map(r=>[r.place,r.id,r.mine]),[[1,"a",false],[2,"b",false],[3,"me",true]]);
  assert.equal(shared.place,3);assert.equal(shared.total,5);
  // A four-way dead heat for the win: every step reads 1, and yours is one of them.
  const all=podium(classify([row("a",60000,1),row("b",60000,2),row("c",60000,3),row("me",60000,4,true)]),r=>r.mine);
  assert.deepEqual(all.top.map(r=>[r.place,r.id]),[[1,"a"],[1,"b"],[1,"me"]]);
  // Someone else's dead heat changes nothing, and neither does your own fourth place.
  const others=podium(classify([row("me",59000,0,true),row("a",60000,1),row("b",62000,2),row("c",62000,3)]),r=>r.mine);
  assert.deepEqual(others.top.map(r=>r.id),["me","a","b"]);
  const fourth=podium(classify([row("a",60000,1),row("b",61000,2),row("c",62000,3),row("me",63000,4,true)]),r=>r.mine);
  assert.deepEqual(fourth.top.map(r=>[r.place,r.id]),[[1,"a"],[2,"b"],[3,"c"]]);
  assert.equal(fourth.place,4);
  // Fewer than three finishers: only the steps that are earned; excluded and unfinished riders never stand on one.
  const two=podium(classify([row("a",60000,1),{...row("b",59000,2),ruling:"line"},row("me",61000,3,true),row("d",null,4)]),r=>r.mine);
  assert.deepEqual(two.top.map(r=>[r.place,r.id]),[[1,"a"],[2,"me"]]);
  assert.equal(two.total,2);
});

// The scored virtual races, through the same functions the finish screen uses (virtualFinish).
const gates=["Sprint 1","Sprint 2","Sprint 3"].map(name=>({name}));
const splits=times=>Object.fromEntries(times.map((t,i)=>[gates[i].name,t==null?{}:{start:t-10,seconds:10}]));
const you=(format,finish,times)=>({virtualFormat:format,attempt:{finish,valid:true,gates},splits:splits(times)});
const rival=(slot,finish,times=[])=>({slot,label:"R"+(slot+1)+" · club",finish,splits:splits(times)});

test("podium for a points race: sprint points, and double points at the finish", () => {
  // You win two sprints but cross the line third; R1 wins the line.
  const st=you("points",1203,[100,200,310]);
  const field=[rival(0,1200,[101,201,300]),rival(1,1201,[102,202,301]),rival(2,1210,[103,203,302])];
  const ranked=virtualStandings("points",raceResult(st,field));
  assert.deepEqual(ranked.map(r=>[r.name,r.points]),[["R1",21],["You",15],["R2",13],["R3",6]]);
  const p=podium(ranked);
  assert.deepEqual(p.top.map(r=>[r.place,r.name,r.mine]),[[1,"R1",false],[2,"You",true],[3,"R2",false]]);
  assert.equal(p.place,2);assert.equal(p.total,4);
});

test("podium for a mountains competition: road order breaks a points tie, and you can stand off the steps", () => {
  // R1 and R2 trade the first two summits (8 points each); nobody has reached the third.
  const st=you("mountain",1400,[130,260,null]);
  const field=[rival(0,1310,[100,210,null]),rival(1,1300,[110,200,null]),rival(2,1320,[120,220,null]),rival(3,1330,[140,270,null])];
  const p=podium(virtualStandings("mountain",raceResult(st,field)));
  // No finish points here, and no shared place: R2 crossed the line first.
  assert.deepEqual(p.top.map(r=>[r.place,r.name,r.points]),[[1,"R2",8],[2,"R1",8],[3,"R3",4]]);
  assert.equal(p.place,4);assert.equal(p.total,5);
  assert.ok(p.top.every(r=>!r.mine));
});

test("podium for a team time trial: only teams with three finishers have a place", () => {
  // Teams are riders 0–2 (yours), 3–5, 6–8 …; the third rider sets the time.
  const st={virtualFormat:"team",attempt:{finish:1500,valid:true,gates:[]}};
  const field=[rival(0,1490),rival(1,1510),rival(2,1400),rival(3,1410),rival(4,1420),rival(5,1600),rival(6,1601),rival(7,null)];
  const ranked=virtualStandings("team",raceResult(st,field));
  const placed=ranked.filter(r=>r.seconds);
  const p=podium(placed);
  assert.deepEqual(p.top.map(r=>[r.place,r.name,r.seconds,r.mine]),[[1,"Vento",1420,false],[2,"Astra",1510,true]]);
  assert.equal(p.place,2);
  // The card counts every team in the trial (virtualFinish passes ranked.length), not just the two timed so far.
  assert.equal(ranked.length,7);assert.equal(p.total,2);
  // Your own team still waiting for its third rider: no place for it, and nobody is invented for the steps.
  const waiting=virtualStandings("team",raceResult({...st,attempt:{...st.attempt,finish:1500}},[rival(0,1490),rival(1,null)])).filter(r=>r.seconds);
  assert.deepEqual(podium(waiting),{top:[],place:null,total:0});
});

test("ordinal suffixes", () => {
  assert.deepEqual([1,2,3,4,11,12,13,21,22,23,101,111].map(ordinal),
    ["1st","2nd","3rd","4th","11th","12th","13th","21st","22nd","23rd","101st","111th"]);
});
