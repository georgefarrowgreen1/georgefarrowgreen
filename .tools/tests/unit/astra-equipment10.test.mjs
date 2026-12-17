import test from "node:test";
import assert from "node:assert/strict";
import {advance,bikeParts,gearRollout,partChoices,rearTeeth,riderPhysics,riderPose,spawn,tyreContact} from "../../../fitness/alpine-course.js";
import {garageData,buildEstimate} from "../../../fitness/astra-garage.js";
import {rideMix} from "../../../fitness/alpine-desktop.js";
import {visibleStyle} from "../../../fitness/astra-identity.js";
import {spawnTwin,twinForms} from "../../../fitness/astra-twin.js";

const build={size:58,stem:120,crank:165,width:42,ring:38,large:44,small:10,material:2};
const rider=(parts,frame=4,equipment={})=>riderPhysics(75,175,"hoods",9,{parts,frame,...equipment});
const bike=()=>({...spawn("lake"),s:130,lane:1.4,speed:10});
const near=(a,b)=>assert(Math.abs(a-b)<1e-8,a+" vs "+b);

test("Garage keeps fitted components local, automatic widths automatic and each slot independent",()=>{
  const slot={kit:[0,0,0,4],parts:{...build,weight:80,serial:"private",heightCm:184}};
  const saved=garageData({...slot,slots:[slot,slot,{kit:slot.kit,parts:{ring:42}}]});
  assert.deepEqual(saved.parts,build);
  assert.deepEqual(saved.slots[0].parts,build);
  assert.equal(saved.slots[2].parts.width,undefined);
  saved.parts.ring=56;saved.slots[0].parts.width=35;
  assert.deepEqual(saved.slots[1].parts,build);
  assert.deepEqual(visibleStyle({parts:build}),{});
  assert.equal(bikeParts(saved.slots[2].parts,6).width,32);
  assert.equal(bikeParts(saved.slots[2].parts,4).width,38);
  assert.equal(bikeParts(build,0).width,28);
  assert.deepEqual(bikeParts({stem:"120",crank:177,material:-1,size:72,small:10,large:30,width:300}),bikeParts());
});

test("Every sprocket has a distinct rollout and the chain travels smoothly across real tooth spacing",()=>{
  for(const row of partChoices.cassettes){
    const parts=bikeParts({...build,large:row[0],small:row[11]},4);
    for(let i=0;i<12;i++){
      const distance=gearRollout(i+1,parts);
      assert.equal(rearTeeth(i+1,parts),row[i]);
      near(distance,2*Math.PI*.356*38/row[i]);
      if(i<11){
        assert(gearRollout(i+2,parts)>distance);
        near(rearTeeth(i+1.5,parts),(row[i]+row[i+1])/2);
      }
    }
  }
});

test("Gear selection changes animation and losses without manufacturing power or overriding measured cadence",()=>{
  const spin=(parts,cad,hz=60)=>{
    const pose={angle:0,spin:0,rpm:0,stand:0,tuck:0},st={...bike(),parts,virtualGear:8};
    for(let i=0;i<4*hz;i++)riderPose(pose,1/hz,st,false,cad,true,210);
    return pose;
  };
  const stock=bikeParts(),fitted=spin(build);
  assert(fitted.rpm>spin(stock).rpm);
  near(fitted.rpm,600/gearRollout(8,build));
  const chain=cad=>rideMix({...bike(),parts:build,virtualGear:8},{pwr:210,cad}).chain;
  near(chain()[1]*90,fitted.rpm);
  near(chain(78)[1]*90,78);
  assert.equal(chain(0)[0],0);
  near(spin(build,0).rpm,0);
  near(spin(build,92).rpm,spin(stock,92).rpm);
  for(const key of ["spin","rpm","angle","cassette"])near(spin(build,undefined,120)[key],spin(build,undefined,30)[key]);
  const body=rider(build,4,{ftp:200});
  const ride=(gear,hz,cad)=>{
    const st={...bike(),reserve:0,virtualGear:gear};
    for(let i=0;i<hz;i++)advance(st,1/hz,{pwr:2000,cad},body,0,{wind:19,dir:105});
    near(st.joules,2000);
    return st;
  };
  const mid=ride(6,10,88);
  assert(ride(12,10,88).speed<mid.speed);
  for(const key of ["speed","s","frontLoad"])near(mid[key],ride(6,60)[key]);
  near(ride(null,1).speed,ride(null,30,105).speed);
});

test("Real tyre choices trade asphalt speed for lower vibration and wet gravel grip",()=>{
  const narrow=rider({width:28}),wide=rider(build);
  assert(wide.nominal<narrow.nominal&&wide.frontInertia>narrow.frontInertia);
  assert.equal(wide.mass,narrow.mass);
  const contact=who=>tyreContact(who,"Gravel",1);
  assert(contact(wide).rolling<contact(narrow).rolling);
  assert(contact(wide).grip>contact(narrow).grip);
  assert(contact(wide).buzz<contact(narrow).buzz);
  assert(tyreContact(wide,"Asphalt").rolling>tyreContact(narrow,"Asphalt").rolling);
  assert.deepEqual(buildEstimate(wide,true),["10–46 km/h","39 W","43 W"]);
  assert.equal(buildEstimate(wide,false)[0],"6–29 mph");
});

test("Frame fit and rim exposure affect handling without changing fixed drag or equal-equipment races",()=>{
  const road=rider({},0),fit=rider(build,0);
  assert(fit.front>road.front&&fit.base>road.base&&fit.heightAboveRoad>road.heightAboveRoad);
  assert.equal(fit.cda,road.cda);
  const stop=(wheel,wind)=>{
    const st={...bike(),brake:true};
    advance(st,.4,{pwr:0},{...road,wheel},0,{wind,dir:180});
    return st.speed;
  };
  assert.equal(stop(0,0),stop(2,0));
  assert(stop(2,36)>stop(0,36));
  assert.deepEqual(rider(build,4,{equal:true,wheel:2,psi:35,saddle:2,geometry:1}),road);
  const twin=spawnTwin(bike(),fit,twinForms([],230),{});
  assert.deepEqual(twin.parts,fit.parts);
  assert.deepEqual(twin.body.parts,fit.parts);
});
