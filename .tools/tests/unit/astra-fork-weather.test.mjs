import test from "node:test";
import assert from "node:assert/strict";
import {fork,roads,spawn} from "../../../fitness/alpine-course.js";
import {exitWeather} from "../../../fitness/alpine.js";
test("Weather previews follow the selected exit in both directions without advancing the ride",()=>{
  const looks=new Set();
  let different=0;
  for(const dir of [-1,1])for(let edge=0;edge<8;edge++){
    const st={...spawn("free",dir),dir,edge,season:"winter",s:dir===1?roads[edge].length-100:100};
    const before=structuredClone(st);
    const sample=now=>fork(st).options.map((_,pick)=>exitWeather(st,pick,now));
    for(const utc of [0,36e4,12e5,24e5]){
      const preview=sample(utc);
      assert.deepEqual(preview,sample(utc));
      if(new Set(preview).size>1)different++;
      for(const label of preview){
        assert.match(label,/^(Dry|Rain|Damp|Sheltered|Ice|Storm|Windy|Snow)$/);
        looks.add(label);
      }
    }
    assert.deepEqual(st,before);
  }
  assert.ok(different>0&&looks.has("Rain")&&looks.has("Dry"));
});
