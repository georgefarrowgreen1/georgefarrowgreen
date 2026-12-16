import test from "node:test";
import assert from "node:assert/strict";
import {rideStream} from "../../../fitness/astra-club.js";
import {earthCourse} from "../../../fitness/astra-earth.js";
import {earthJunction,forecast,installCourse,packetRiders,riderMotion,riderTimeline,roadGap,roads,spawn,travel} from "../../../fitness/alpine-course.js";

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} differs from ${b}`);
const epoch=1_800_000_000_000;
function sample(ms,dir=1,a=2,sampleMs=50){
  const t=ms*.001;
  return {id:"friend",name:"free",edge:0,dir,pick:0,standing:false,speed:10+a*t,
    s:1000+dir*(10*t+.5*a*t*t),lane:-1+t,sampleMs,updated:epoch+ms+sampleMs,received:ms+sampleMs};
}

test("10 Hz bursts preserve earlier substeps and predict the measured effort in both directions",t=>{
  let now=0;
  t.mock.method(performance,"now",()=>now);
  for(const dir of [-1,1])for(const a of [-2,2])for(const hz of [30,60,120]){
    now=0;
    const ws={close(){}},stream=rideStream("fixture",()=>true,()=>ws);
    const row=Object.freeze({...sample(0,dir,a),label:"Test",gesture:"wave",progress:7,seconds:5});
    stream.roster([row],"a".repeat(96),epoch,50);
    const at=riderTimeline([row],[],stream.poses),follow=riderMotion();
    let next=100;
    for(let i=0;i<=3*hz;i++){
      now=i*1000/hz;
      if(next+100<=now){
        const frame={...sample(next,dir,a),coasting:a<0,progress:50,seconds:90,gesture:"wait"};
        ws.onmessage({data:JSON.stringify(frame)});
        next+=100;
      }
      if(now<200)continue;
      const expected=sample(now,dir,a),[r]=at(now),[draw]=follow([r],now);
      for(const p of [r,draw]){
        close(p.s,expected.s);close(p.lane,expected.lane);close(p.speed,expected.speed);
        assert.deepEqual([p.progress,p.seconds,p.gesture,p.coasting],[7,5,"wave",a<0]);
      }
    }
    const history=stream.poses.get(row.id);
    assert.ok(history.length<=16);
    for(let ms=2500;ms<3000;ms+=100){
      const [r]=at(ms);
      close(r.s,sample(ms,dir,a).s);
      assert.equal(r.updated,epoch+ms-50,"never borrow a future observation");
    }
    const last=history.at(-1);
    for(const ms of [2800,2900]){
      const late={...sample(ms,dir,a,3000-ms),s:1};
      ws.onmessage({data:JSON.stringify(late)});
      assert.equal(history.at(-1),last,"a new upload cannot renew an old measurement");
    }
    stream.roster([],undefined,epoch,50);
    assert.equal(stream.poses.size,0);
    stream.close();
  }
});

test("polls and frames share measurement time without double counting a tick or resetting freshness",()=>{
  const first=sample(0),second=sample(500,1,2,120);
  const frames=new Map([[first.id,[first,sample(500)]]]);
  const poll=packetRiders([{...second,name:"Test",gesture:"wave"}],[first],second.updated,700,160);
  const read=riderTimeline(poll,[first],frames);
  const [live]=read(800);
  close(live.s,sample(800).s);close(live.lane,sample(800).lane);
  assert.equal(live.gesture,"wave");
  const [fallback]=riderTimeline(poll,[first])(800);
  close(fallback.s,live.s);
  const late=packetRiders([{...sample(400,1,2,350),gesture:"nice"}],poll,epoch+750,800,100);
  assert.equal(late[0].received,poll[0].received);
  assert.equal(late[0].gesture,"nice");
  assert.equal(late[0].s,second.s);
  const [repeated]=riderTimeline(late,poll)(800);
  close(repeated.s,fallback.s);close(repeated.lane,fallback.lane);
  const [stopped]=read(5550);
  assert.equal(stopped.speed,0);close(stopped.s,read(12000)[0].s);
  assert.deepEqual(read(12550),[]);
  assert.deepEqual(riderTimeline([],poll,frames)(800),[]);
});

test("coasting follows only the chosen live frame and expires on a newer poll",()=>{
  const first=sample(0),last=sample(500);
  const poses=new Map([[first.id,[{...sample(100),coasting:true},{...sample(200),coasting:false},
    sample(300),{...sample(400),coasting:true}]]]);
  const at=riderTimeline([last],[first],poses);
  assert.deepEqual([180,280,380,480,580].map(t=>at(t)[0].coasting),[true,false,undefined,true,undefined]);
  assert.ok(!("coasting" in last));
});

test("a short prediction respects stops, lane limits and discontinuities",()=>{
  const r=sample(100),prev=sample(0);
  const late=forecast(r,2000,prev);
  close(late.speed,r.speed+2*.35);close(late.lane,r.lane+.35);
  const brake={...r,s:1000.04,speed:.2};
  const stop=forecast(brake,1000,{...prev,speed:.6});
  close(stop.speed,0);close(stop.s,1000.045);
  const edge=forecast({...r,lane:3.4},300,{...prev,lane:3.3});
  close(edge.lane,3.45);
  for(const prior of [{...prev,dir:-1},{...prev,s:500},{...prev,edge:8},{...prev,sampleMs:undefined},
      {...prev,updated:prev.updated-3000}]){
    assert.deepEqual(forecast(r,300,prior),forecast(r,300));
  }
});

test("late choices stay on the selected exit even when the next pick differs",async t=>{
  t.after(()=>installCourse(null));
  installCourse(await earthCourse("norfolk"));
  for(const dir of [-1,1])for(const earth of [false,true]){
    const st={...sample(0,dir),...spawn(earth?"imported":"lake",dir),speed:10};
    const j=earthJunction(st);
    travel(st,(j?.distance??roads[st.edge].length)-.25);
    st.pick=j?j.pick:0;
    const exit=earth?1-j.pick:2;
    const follow=riderMotion();
    follow([st],0);
    const turn={...st,pick:exit};
    for(let frame=1;frame<=8;frame++){
      const target={...travel({...turn},1+frame/6),pick:st.pick};
      const [draw]=follow([target],frame*1000/60);
      assert.equal(draw.opacity,1);
      const gap=roadGap(turn,draw);
      assert.ok(gap>0&&gap<frame*.2);
      assert.equal(draw.pick,gap<.25?exit:st.pick);
    }
  }
});

test("a late stop and a U-turn rejoin without dragging a visible rider backwards",()=>{
  for(const hz of [30,60,120]){
    const follow=riderMotion(),start=sample(0);
    let [last]=follow([start],0);
    const parked=Object.freeze({...start,s:start.s-1,speed:0});
    for(let i=1;i<=3*hz;i++){
      const [draw]=follow([parked],1000*i/hz);
      if(draw.opacity>0)assert.ok(draw.s>=last.s);
      last=draw;
    }
    close(last.s,parked.s);close(last.opacity,1);
    const [reverse]=follow([{...parked,dir:-1,speed:1}],3020);
    assert.equal(reverse.opacity,0);
    assert.equal(reverse.dir,-1);
  }
});
