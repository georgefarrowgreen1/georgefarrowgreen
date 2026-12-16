import test from "node:test";
import assert from "node:assert/strict";
import {at,IMPORTED} from "../../../fitness/alpine-course.js";
import {roadArrows,clubLabels} from "../../../fitness/alpine-land.js";

const club={edge:7,s:455,dir:1,ambient:true,captain:true,club:"0-0",clubName:"Alba Café",clubSize:4,
  speed:10,eta:27.6,exit:"Opal Bay"};
const xy=()=>[180,125];
const pin=(x,y,props={})=>({x,y,group:{...club,...props},joined:!!props.joined});
const boxes=arrows=>arrows.map(a=>[a.x,a.y,18,18,a]);

test("Live club map collapses a wave onto its captain and keeps opposite directions visible",()=>{
  const facing={...club,club:"0-1",dir:-1};
  const member={...club,captain:false,s:447};
  const p=at(club),rotation=-Math.atan2(p.fx,-p.fz);
  const arrows=roadArrows([member,club,facing],1,xy,rotation,xy(),360,250);
  assert.equal(arrows.length,2);
  assert.equal(arrows[0].group,club);
  assert.ok(!arrows[0].oncoming&&Math.cos(arrows[0].angle)>.999&&arrows[0].x>215);
  assert.ok(arrows[1].oncoming&&Math.cos(arrows[1].angle)<-.999&&arrows[1].x<145);
  const [fallback]=roadArrows([club,member],1,q=>q.x===p.x?[600,125]:xy(),rotation,xy(),360,250);
  assert.equal(fallback.group,member,"trailing wheel remains visible after captain leaves the mini map");
});

test("Club labels prioritise a joined wave, respect units and distinguish turnarounds from junctions",()=>{
  const arrows=[pin(400,240),pin(570,235,{club:"0-2",joined:true,eta:310})];
  const labels=metric=>clubLabels(arrows,[400,200],boxes(arrows),850,500,21,metric);
  assert.equal(labels().length,1);
  assert.equal(labels()[0].pin,arrows[1]);
  assert.equal(labels()[0].title,"Alba Café · 4");
  assert.equal(labels()[0].detail,"36 km/h · Fork in 5 min");
  assert.equal(labels(false)[0].detail,"22 mph · Fork in 5 min");
  const imported=[pin(350,245,{edge:IMPORTED,exit:"Turnaround"})];
  assert.equal(clubLabels(imported,xy(),boxes(imported),720,480,21)[0].detail,"36 km/h · Turn in 28 s");
});

test("A crowded map can hide an unselected arrow for the joined club but never a control",()=>{
  const active=pin(160,160,{joined:true}),above=pin(160,90,{clubName:"Vela Tempo"});
  const controls=[160,264,160,55];
  const labels=clubLabels([above,active],xy(),[...boxes([active,above]),controls],320,320,21);
  assert.equal(labels.length,1);
  assert.equal(labels[0].pin,active);
  assert.ok(labels[0].y+labels[0].rh<controls[1]-controls[3]);
  assert.equal(above.covered,true);
  assert.deepEqual(clubLabels([active],xy(),[[160,160,160,160]],320,320,21),[]);
});

test("Atlas labels remain bounded and disjoint across phone and desktop layouts",()=>{
  for(const [w,h] of [[350,630],[800,500],[1340,680]]){
    const arrows=Array.from({length:40},(_,i)=>pin(32+i*59%(w-64),32+i*91%(h-64),
      {club:"club-"+i,clubName:"Club "+i,joined:i===2}));
    const fixed=[[w/2,h/2,21,21],[w-120,h-58,105,41]];
    const labels=clubLabels(arrows,[w/2,h/2],[...fixed,...boxes(arrows)],w,h,21);
    assert.ok(labels.length>=1&&labels.length<=5);
    const obstacles=[...fixed,...boxes(arrows.filter(a=>!a.covered))];
    for(const {x,y,rw,rh} of labels){
      assert.ok(x>=rw&&x<=w-rw&&y>=rh&&y<=h-rh);
      assert.ok(!obstacles.some(([u,v,l,t])=>Math.abs(u-x)<rw+l&&Math.abs(v-y)<rh+t));
      obstacles.push([x,y,rw,rh]);
    }
  }
});
