import test from "node:test";
import assert from "node:assert/strict";
import {rideMix,rideMixer} from "../../../fitness/alpine-desktop.js";
import {VOLCANO,volcano} from "../../../fitness/alpine-course.js";

const rider=(s,dir=1,speed=10,edge=VOLCANO)=>({name:"free",edge,s,dir,speed,lane:1.4});
const listen=(...args)=>rideMix(rider(...args),{cad:80,pwr:200},[],0);
const {bridges,falls,flows,tunnel}=volcano;

test("Low frequencies build over both crossings and broken rock follows the molten flow on a U-turn",()=>{
  for(const [a,b] of bridges){
    const middle=listen((a+b)/2);
    assert.equal(middle.crackle[0],0);
    assert(middle.rumble[0]>0&&middle.rumble[1]<.4);
    const [near,far]=a<tunnel[0]?[b,a]:[a,b];
    assert(listen(near).rumble[0]>middle.rumble[0]);
    assert.equal(listen(far).rumble[0],0);
  }
  for(const [start,end] of flows){
    for(const s of [start-50,end+50])assert.equal(listen(s).crackle[0],0);
    assert(listen(start).crackle[0]>0);
    for(const site of falls.filter(s=>s>start&&s<end)){
      const m=listen(site),back=listen(site,-1,17);
      assert(m.crackle[0]>listen(start).crackle[0]);
      assert(m.crackle[2]>0&&back.crackle[2]===-m.crackle[2]);
      assert.equal(back.crackle[1],m.crackle[1]);
      assert.deepEqual(back.rumble,m.rumble);
      assert.equal(m.birds[0],0);
    }
  }
});

test("The three chambers swell and fade, falling silent at rest or away from Monte Fiamma",()=>{
  const [a,b]=tunnel;
  for(let i=0;i<3;i++){
    const s=a+(b-a)*(i+.5)/3;
    const centre=listen(s),entrance=listen(a+(b-a)*i/3);
    assert(centre.crackle[0]>entrance.crackle[0]);
    assert(centre.rumble[0]>entrance.rumble[0]);
    for(const muted of [listen(s,1,0),listen(s,1,10,30)])assert.equal(muted.rumble[0]+muted.crackle[0],0);
  }
  assert.equal(listen(b).crackle[0],0);
});

test("Two island voices reuse the sample bank across repeated crossings and follow mono and mute",()=>{
  const players=[],param=()=>({setTargetAtTime(v){this.value=v;},setValueAtTime(v){this.value=v;}});
  const node=()=>({connect(target){this.target=target;}});
  const ctx={currentTime:0,createGain:()=>({...node(),gain:param()}),createDelay:()=>({...node(),delayTime:param()}),
    createBiquadFilter:()=>({...node(),frequency:param()}),createStereoPanner:()=>assert.fail("mono"),
    createBufferSource:()=>({...node(),playbackRate:param(),start(){players.push(this);}})};
  const mixer=rideMixer(ctx,{wind:"turbulence",crunch:"impacts"},{mono:true});
  const update=state=>mixer.update(state,{},[]);
  update(rider(100,1,10,0));
  assert.equal(players.length,2);
  mixer.volume(55);
  for(let i=0;i<6;i++){
    update(rider(falls[0],i%2?1:-1));
    assert.deepEqual(players.slice(2).map(p=>p.buffer),["turbulence","impacts"]);
    for(const p of players.slice(2))assert(p.target.gain.value>0);
    update(rider(100,1,10,0));
    for(const p of players.slice(2))assert.equal(p.target.gain.value,0);
  }
  update(rider(falls[0]));
  const master=players[2].target.target;
  assert.equal(master,players[3].target.target);
  assert(master.gain.value>0);
  mixer.volume(0);
  assert.equal(master.gain.value,0);
});
