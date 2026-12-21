// Pressing Pause in an Astra ride lets the road settle for about half a second
// before the pause card. The ride ends at the press: the settling adds no
// time, distance or samples, and resuming does not count them afterwards.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { settledPause } from "../../../fitness/alpine.js";

const timers=t=>{t.mock.timers.enable({apis:["setTimeout"]});return t.mock.timers;};

// The recorder's clock, as ride-recorder.js keeps it (tick, start, pause),
// riding at a steady 10 m/s on a 100 ms tick.
function recorder(){
  const r={now:0,phase:"recording",elapsed:0,distance:0,samples:[0],base:0,since:0,last:0,world:null,
    tick(){
      if(r.phase!=="recording")return;
      if(r.world?.holding()){r.base=r.elapsed;r.since=r.last=r.now;return;}
      const gap=(r.now-r.last)/1000;
      r.elapsed=r.base+(r.now-r.since)/1000;
      r.distance+=10*gap;r.last=r.now;
      const sec=Math.floor(r.elapsed);
      if(r.samples.at(-1)!==sec)r.samples.push(sec);
    },
    pause(){if(r.phase!=="recording")return;r.tick();r.phase="paused";r.world?.cancel();},
    start(){if(r.phase!=="paused")return;r.phase="recording";r.base=r.elapsed;r.since=r.last=r.now;},
    run(ms,clock){for(let i=0;i<ms;i+=10){r.now+=10;clock?.tick(10);if(r.now%100===0)r.tick();}}
  };
  return r;
}

test("A settling pause ends the ride at the press",t=>{
  const clock=timers(t),r=recorder(),seen=[];
  r.world=settledPause({halt:()=>r.pause(),flush:()=>r.tick(),calm:()=>r.phase!=="recording",
    begin:dur=>seen.push(["begin",dur,r.elapsed]),end:()=>{seen.push(["end",r.world.holding()]);r.pause();}});
  r.run(2950,clock);                       // 50 ms after the last 100 ms tick
  assert.equal(r.elapsed,2.9);
  r.world();
  assert.equal(r.elapsed,2.95,"the press records up to that instant");
  assert.deepEqual(seen,[["begin",560,2.95]],"the road settles from what was just recorded");
  assert(r.world.holding());
  const {elapsed,distance}=r,samples=r.samples.length;
  r.run(300,clock);r.world();r.world();    // more presses while it settles change nothing
  assert.equal(r.phase,"recording","the pause card waits for the road to settle");
  r.run(260,clock);
  assert.deepEqual(seen.at(-1),["end",true],"the real pause runs while the clock is still held");
  assert.equal(r.phase,"paused");
  assert(!r.world.holding());
  assert.equal(r.elapsed,elapsed,"settling adds no time");
  assert.equal(r.distance,distance,"or distance");
  assert.equal(r.samples.length,samples,"or samples");
  assert(Math.abs(r.distance-29.5)<1e-9);

  // Resuming (and resuming again at once) carries on from the press.
  r.run(5000,clock);r.start();r.start();
  r.run(1000,clock);r.tick();
  assert(Math.abs(r.elapsed-3.95)<1e-9);
  assert(Math.abs(r.distance-39.5)<1e-9);
  assert.deepEqual(r.samples,[0,1,2,3],"one sample for each second ridden");
});

test("A calm pause is immediate, and a pause that ends in the last tick does not settle",t=>{
  const clock=timers(t);
  let calm=true,halted=0,flushed=0,begun=0,ended=0;
  const pause=settledPause({halt:()=>halted++,flush:()=>flushed++,calm:()=>calm,begin:()=>begun++,end:()=>ended++});
  pause();
  assert.deepEqual([halted,flushed,begun,pause.holding()],[1,0,0,false],"reduced motion, a hidden page: no settling");
  calm=false;
  const last=settledPause({halt:()=>halted++,flush:()=>{calm=true;},calm:()=>calm,begin:()=>begun++,end:()=>ended++});
  last();
  assert.deepEqual([halted,begun,last.holding()],[2,0,false],"the final tick paused the ride itself (a stall, 24 hours)");
  clock.tick(1000);
  assert.equal(ended,0);
});

test("Leaving the ride screen cancels a settling pause, and a failed pause does not hold the clock",t=>{
  const clock=timers(t);
  let ended=0;
  const pause=settledPause({halt(){},calm:()=>false,begin(){},end:()=>ended++,dur:200});
  pause();
  assert(pause.holding());
  pause.cancel();
  assert(!pause.holding());
  clock.tick(500);
  assert.equal(ended,0,"the screen it belonged to has gone");
  pause();clock.tick(200);
  assert.equal(ended,1,"and it can be pressed again");
  const broken=settledPause({halt(){},calm:()=>false,begin(){},end(){throw Error("stop");},dur:200});
  broken();
  assert.throws(()=>clock.tick(200),/stop/);
  assert(!broken.holding(),"a recorder is never left held");
});

test("The recorder ends the ride at the press and holds its clock while the road settles",()=>{
  const source=readFileSync(new URL("../../../fitness/ride-recorder.js",import.meta.url),"utf8");
  const tick=source.slice(source.indexOf("function tick(intermediate=false)"),source.indexOf("function cancelQuick()"));
  const recording=tick.slice(tick.indexOf('if (phase==="recording") {'));
  const hold=recording.indexOf("if(updateWorld?.settling?.()){base=elapsed;since=lastTick=now;return;}");
  assert(hold>0,"a tick while settling leaves the time out, as a stall does");
  assert(hold<recording.indexOf("const gap="),"before any time or distance is counted");
  assert.match(source,/flush:\(\)=>\{if\(phase==="recording"&&live\(\)\)tick\(\);\}/,"Pause records up to the press");
  const world=readFileSync(new URL("../../../fitness/alpine.js",import.meta.url),"utf8");
  assert.match(world,/pause=halt&&settledPause\(\{halt,flush,/);
  assert.match(world,/settling:\(\)=>!!pause\?\.holding\(\)/,"the recorder can ask whether the road is settling");
});
