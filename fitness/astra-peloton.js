// A club follows a timetable in road metres, not a stream of network poses.
// A late arrival, a rider looking the other way and a reconnect all see the
// same wheels. No identity, location or measurement needs to leave a device.
import {at,bikes,clamp,earthJunction,IMPORTED,mix,PI,VOLCANO,publicRoads,roadPick,riderPhysics,roads,smooth,windFlow,worldWind,wrap} from "./alpine-course.js";

import {originalRoads,rosterSlot} from "./astra-regulars.js";

// Keep the indices fixed: Companion uses these codes and local encounter
// history keys a cyclist by club, departure (wave) and slot.
export const clubs=[
  {name:"Alba Café",kind:"Coffee ride",kit:3,size:4,watts:105,frame:6,pull:24,trim:"#562e1d",line:4},
  {name:"Vela Tempo",kind:"Tempo ride",kit:4,size:14,watts:205,frame:0,pull:13,trim:"#d5ebff",line:7},
  {name:"Nova Academy",kind:"Development squad",kit:5,size:30,watts:265,frame:1,pull:9,trim:"#241839",line:6},
  {name:"Summit CC",kind:"Climbing club",kit:1,size:12,watts:234,frame:2,pull:17,trim:"#103739",line:6},
  {name:"Dusk Chain",kind:"Chain gang",kit:2,size:8,watts:243,frame:1,pull:7,trim:"#f4ff91",line:8}
];
const routes=[
  [16,1,2,3,4,21,6,7],             // Opal and Sapphire bays
  [0,1,2,3,4,5,6,7],               // shoreline
  [VOLCANO,25,26,27,28,29,30,31],  // island and regional tour
  [16,17,18,19,20,21,22,23],       // high passes
  [8,9,10,11,12,13,14,15]          // rolling foothills
];
const waves={quiet:[2,2,2,2,2],regular:[4,4,5,6,4],busy:[6,6,10,12,8]};
const names="Ada Bruno Cora Devon Evi Farah Gio Hari Iris Jules Kyra Levi Mai Nils Ori Pia Quinn Rafi Sara Theo Uma Val Wei Xavier Yara Zed Alba Finn Vita Toni".split(" ");
const surnames=("Costa Silva Neri Lang Vega Patel Chan Kim Novak Meyer Singh Cole Lee Miller Diallo Ruiz Park Webb Rivera Rossi "+
  "Takeda Hamilton Martens Gordon Moreno Singhvi Anders Yang Haas Dube Jensen Scott Reis Ndiaye Fu Adams Bertrand Tan Davids Visser "+
  "Franco Bruno Reid Dahl Walsh Davies James Ng Green Lopes Okafor Santos Muller Ghosh Ali Zhao Wolf Wu Bhatt Keane").split(" ");
function member(index,wave,slot){
  const club=clubs[index],{kit,frame,name,size,kind,watts,trim}=club;
  const code=index+"-"+wave;
  const given=(slot*7+wave*3+index)%names.length;
  const family=(given*13+11*(wave*clubs.length+index))%surnames.length;
  let seed=Math.imul(1+slot+37*wave+1021*index,2654435761);
  const roll=n=>Math.floor(n*((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296));
  const wheel=frame===1?1:0;
  const kg=(frame===2?54:61)+roll(20),height=164+roll(25);
  const cruise=watts+roll(23)-11;
  const body=riderPhysics(kg,height,frame===1?"drops":"hoods",bikes[frame].mass,{frame,wheel,ftp:cruise*1.35});
  return {id:"club:"+code+":"+slot,club:code,clubIndex:index,clubName:name,clubSize:size,slot,
    label:names[given]+" "+surnames[family],wave,
    home:routes[index][roll(8)],personality:["Sociable","Competitive","Steady","Cautious"][roll(4)],
    ambient:true,captain:slot===0,kind,body,cruise,rpm:74+roll(16)+index*2,angle:roll(628)/100,kit,
    outfit:[kit,roll(6),index,frame,roll(10),wheel,roll(3),roll(3)],
    style:{secondary:trim,build:kg<63?1:kg>75?2:0,stature:height<171?1:height>182?2:0,
      face:roll(3),hair:roll(3),hairTint:roll(3),glasses:roll(3),finish:roll(3)}};
}

// Integrate once along a complete circuit. Limit the steady power solution
// by the road's braking envelope, then carry momentum across changes in grade.
// The same cached timeline serves every departure in this direction.
const schedules=new WeakMap();
// The timetable is shared, but each single rider and each delayed line
// in a club has a different clock. Keep cursors off the public rider poses.
const cursor=()=>({leg:null,index:0});
function timetable(index,dir,track){
  const key=track||publicRoads;
  const cache=schedules.get(key)??new Map();
  schedules.set(key,cache);
  if(track&&!track.source.loop)dir=1;
  const id=(index+1)*dir;
  if(cache.has(id))return cache.get(id);
  const legs=[];
  let length=0,n=0;
  function leg(edge,heading){
    const road=roads[edge],count=clamp(Math.ceil(road.length/16),2,6500);
    legs.push({edge,dir:heading,start:length,end:length+road.length,i:n,count,ds:road.length/count});
    length+=road.length;n+=count;
  }
  if(track){
    leg(IMPORTED,dir);
    if(!track.source.loop)leg(IMPORTED,-1);
  }else for(const edge of dir>0?routes[index]:routes[index].slice().reverse())leg(edge,dir);
  const v=new Float64Array(n+1),t=new Float64Array(n+1),strain=new Float32Array(n+1),stretch=new Float32Array(n+1);
  const power=clubs[index].watts*.972,mass=index===3?69:80;
  for(const l of legs){
    const {edge,dir,count,ds}=l,road=roads[edge];
    const crest=dir===1?road.climb:road.length-road.climb;
    for(let j=0;j<count;j++){
      const i=l.i+j,d=j*ds;
      const p=at({edge,dir,s:dir===1?d:road.length-d});
      const load=mass*9.81*(p.grade+.0045);
      let low=0,high=23;
      for(let k=0;k<9;k++){
        const m=(high+low)/2;
        if((load+.186*m*m)*m>power)high=m;else low=m;
      }
      // Ease over a summit so the chase groups can get back on. Keep
      // rolling on steep pitches and brake before a forced turnaround.
      const hold=road.gain>=100?smooth((d-crest+145)/110)*smooth((crest+205-d)/130):0;
      const turn=track&&!track.source.loop&&j===0;
      v[i]=turn?1.4:Math.min(p.limit,Math.max(1.4,low),mix(23,4.6,hold));
      strain[i]=clamp(p.grade/.085)*(1-hold);
    }
  }
  // The start line is not a stop. Feed deceleration and acceleration
  // through the seam and distribute the time between samples kinematically.
  for(let pass=0;pass<2;pass++){
    v[n]=v[0];
    for(let k=legs.length-1;k>=0;k--){
      const l=legs[k];
      for(let j=l.i+l.count-1;j>=l.i;j--)v[j]=Math.min(v[j],Math.sqrt(v[j+1]**2+4.4*l.ds));
    }
    for(const l of legs)for(let j=l.i;j<l.i+l.count;j++){
      const next=(j+1)%n;
      v[next]=Math.min(v[next],Math.sqrt(v[j]**2+1.5*l.ds));
    }
  }
  v[n]=v[0];
  for(const [k,l] of legs.entries()){
    const next=legs[(k+1)%legs.length].edge;
    l.pick=track?null:roadPick(next);
    l.exit=track?(track.source.loop?"Next lap":"Turnaround"):roads[next].name;
    for(let i=l.i;i<l.i+l.count;i++)t[i+1]=t[i]+2*l.ds/(v[i]+v[i+1]);
    l.until=t[l.i+l.count];
  }
  // Filter the bunch response over seconds, including the previous lap.
  // Brake lights ripple down the line; the last rider must not move 20 m
  // just because the leader touched a different grade sample.
  let fatigue=0,pace=.5;
  for(let pass=0;pass<2;pass++)for(let i=0;i<n;i++){
    const dt=t[i+1]-t[i];
    fatigue=mix(fatigue,strain[i],-Math.expm1(-dt/35));
    pace=mix(pace,clamp((v[i]-3)/14),-Math.expm1(-dt/11));
    if(pass){strain[i]=fatigue;stretch[i]=pace;}
  }
  strain[n]=strain[0];stretch[n]=stretch[0];
  // Anchor long-running UTC clocks to a whole-second period so tiny
  // differences in cross-platform math don't compound over decades.
  const period=Math.round(t[n]),scale=t[n]/period;
  function sample(d){
    d=wrap(d,length);
    let l=legs[0];
    for(let k=1;d>=l.end&&k<legs.length;k++)l=legs[k];
    const s=d-l.start,j=clamp(Math.floor(s/l.ds),0,l.count-1),i=l.i+j;
    const x=s-l.ds*j,f=x/l.ds,speed=Math.sqrt(mix(v[i]**2,v[i+1]**2,f));
    const time=t[i]+2*x/(v[i]+speed);
    return {edge:l.edge,dir:l.dir,s:l.dir===1?s:roads[l.edge].length-s,pick:l.pick,exit:l.exit,
      eta:(l.until-time)/scale,time:time/scale,speed:speed*scale,strain:mix(strain[i],strain[i+1],f),stretch:mix(stretch[i],stretch[i+1],f)};
  }
  function distance(seconds,last){
    const when=wrap(seconds,period)*scale;
    // Reuse the bracket, never the position. A lap seam, backwards clock
    // correction or seek outside this interval uses the original lookup.
    let l=last.leg,a=last.index,b=a+1;
    if(!l||when<t[a]||when>=t[b]){
      l=legs[0];
      for(let k=1;when>=l.until&&k<legs.length;k++)l=legs[k];
      a=l.i;b=a+l.count;
      while(b-a>1){const m=(a+b)>>1;if(t[m]>when)b=m;else a=m;}
      last.leg=l;last.index=a;
    }
    const dt=when-t[a],speed=mix(v[a],v[b],dt/(t[b]-t[a]));
    return l.start+(a-l.i)*l.ds+dt*(v[a]+speed)/2;
  }
  const table={length,period,sample,distance,legs};
  cache.set(id,table);
  return table;
}

function active(me,density){
  if(!Object.hasOwn(waves,density)||me.tt||me.closedRoad||me.stage!=null)return false;
  if(me.edge===IMPORTED){
    const track=roads[IMPORTED];
    if(!track||track.length<320)return false;
  }
  return true;
}

function close(me,here,r,radius){
  if(me.edge===r.edge){
    const gap=Math.abs(me.s-r.s);
    return gap<radius||me.edge===IMPORTED&&roads[IMPORTED].source.loop&&roads[IMPORTED].length-gap<radius;
  }
  // Follow departing arms and other roads visible across the junction.
  // Skip distant districts before looking up any terrain samples.
  const delta=wrap(r.edge-me.edge);
  if(delta>1&&delta<7)return false;
  if(delta&&Math.min(r.s,roads[r.edge].length-r.s)>radius*2)return false;
  const p=at(r);
  return (p.x-here.x)**2+(p.y-here.y)**2+(p.z-here.z)**2<radius*radius;
}

function animate(r,time,p,pace){
  const grade=p.grade;
  r.speed=clamp(pace,.5,30);
  r.autoBraking=r.speed>p.limit+.2;
  r.coasting=r.autoBraking||grade<-.035&&r.speed>10;
  r.effort=r.coasting?0:r.cruise*clamp(1+grade*2.6+(r.passing?.055:-.06)+(r.chasing?.2:0),.42,1.55);
  r.cadence=r.coasting?0:Math.min(r.speed*40,r.rpm+4*Math.sin(time*.46+r.angle));
  const phase=wrap(time+23*r.angle,74);
  r.stand=grade>.035&&!r.coasting?smooth(phase-64)*smooth(74-phase):0;
  r.tuck=r.coasting?smooth((r.speed-9)/5):0;
}

function position(r,loc,table){
  r.edge=loc.edge;r.dir=loc.dir;r.s=loc.s;r.pick=loc.pick;
  r.name=r.edge===IMPORTED?"imported":"free";
  r.exit=loc.exit;r.eta=loc.eta;
  // An Earth circuit passes through the same junction twice. A null pick
  // follows the surveyed line on both approaches. Show the next actual
  // exit rather than the seam at the start of this figure of eight.
  const turn=earthJunction(r);
  if(turn){
    const exit=turn.options[turn.pick];
    r.pick=turn.pick;r.exit=exit.name;
    const d=r.dir>0?exit.s:table.length-exit.s;
    r.eta=wrap(table.sample(d).time-loc.time,table.period);
  }
}

// A small two-file string rotates on semicircles at both ends. Longer
// groups split into strings. Fatigue opens the seam between them on a
// climb, and on the descent those behind bridge as the front eases up.
function formation(group,seconds){
  const {table,offset,club,cursors}=group;
  // The first local departure rolls away from a standing start.
  if(group.rollout!=null)seconds-=8*(1-Math.exp(-Math.max(0,seconds-group.rollout)/10));
  const clock=seconds+offset,d=table.distance(clock,cursors[0]),head=table.sample(d);
  const phase=wrap(seconds,club.line*club.pull)/club.pull;
  const arc=.58,half=(3.85+1.4*head.stretch)*club.line/2;
  const run=half-PI*arc;
  const train=run+6+2.5*head.stretch;
  const split=22*head.strain+6*(1+Math.sin(seconds*.024+offset));
  // Each string responds a fraction later. As the leader brakes into a
  // hairpin the back closes up; the gaps stretch on the way out.
  const ripple=[0];
  for(let k=1;k<club.size/club.line;k++){
    const delay=.38*k;
    ripple.push(wrap(d-table.distance(clock-delay,cursors[k]),table.length)-8*delay);
  }
  return {d,phase,arc,half,run,train,split,head,ripple};
}
function wheel(club,slot,f){
  const {phase,arc,half,run,train,split}=f;
  const section=Math.floor(slot/club.line);
  const rank=club.line===club.size?0:section/(club.size/club.line-1);
  const path=wrap(slot%club.line+phase+.7*section,club.line)*2/club.line;
  const along=path%1*half,side=path<1?1:-1;
  const theta=Math.max(0,along-run)/arc;
  const x=(Math.min(along,run)-run*.5+arc*Math.sin(theta))*side;
  return {lag:train*section+f.ripple[section]+rank*split+run*.5-x,rank,x,path,side,offset:side*arc*Math.cos(theta)};
}

const lookahead=.1;
function moveGroup(group,seconds,weather,me,here,all,nearby){
  const {index,wave,table,club,members}=group;
  const f=formation(group,seconds),next=formation(group,seconds+lookahead);
  const rate=wrap(next.d-f.d,table.length)/lookahead;
  const hp=at(f.head),wind=windFlow(weather??worldWind(hp.x,hp.z,seconds));
  const side=wind.speed*(wind.dx*hp.fz-wind.dz*hp.fx);
  const lean=clamp(side/Math.max(2,f.head.speed*.36),-1,1);
  for(let slot=0;slot<club.size;slot++){
    const r=members[slot]??=member(index,wave,slot);
    const a=wheel(club,slot,f),b=wheel(club,slot,next);
    const loc=table.sample(f.d-a.lag);
    position(r,loc,table);
    if(group.rollout!=null){
      const tail=8*Math.exp(-Math.max(0,seconds-group.rollout)/10);
      r.eta+=tail*(1-Math.exp(-r.eta/10));
    }
    // Both lines sit on the rider's own side of the road. A diagonal
    // shear tucks each wheel on the sheltered side of the one ahead.
    r.lane=1.86-a.offset+lean*a.x/(f.run+2*f.arc)*1.07;
    r.passing=a.side>0;
    const toTurn=(1-a.path%1)*club.line*.5*club.pull;
    const peel=PI*f.arc/f.half*club.line*.5*club.pull;
    // Signal just before crossing over at the front of the through line.
    r.elbow=a.side>0?clamp((peel+1.4-toTurn)/1.4):0;
    r.gestureSide=a.side;
    r.glance=a.side*smooth((peel+2-toTurn)/2)*smooth(toTurn/peel);
    r.fatigue=clamp(f.head.strain*(.4+.45*a.rank)+.12*(1+Math.sin(seconds*.022+r.angle)));
    r.chasing=a.rank>0&&a.lag-b.lag>.02&&next.split<f.split;
    const pace=group.pace??1;
    r.eta/=pace;
    animate(r,seconds,at(r),pace*(rate+(a.lag-b.lag)/lookahead));
    if(!slot&&!close(me,here,r,400)){all.push(r);break;}
    if(close(me,here,r,265)){nearby.push(r);all.push(r);}
    else if(!slot)all.push(r);
  }
}

// More traffic adds departures halfway between existing ones. The same
// departure always has the same route, kit and schedule at every density.
const intervals=[0,.5,.25,.75,.125,.625];
export function createPeloton(me,density,{shared=false,time=0}={}){
  if(!active(me,density))return null;
  const track=me.edge===IMPORTED?roads[IMPORTED]:null;
  const groups=[],leaders=[],all=[],nearby=[];
  let home=false;
  for(const [index,count] of waves[density].entries()){
    const club=clubs[index];
    const start=!home&&!shared&&(track||routes[index].includes(me.edge));
    if(start)home=true;
    // Small personal loops have room for fewer groups than the atlas.
    const limit=track?Math.min(count,Math.ceil((track.length-index*1200)/3200)):count;
    for(let wave=0;wave<limit;wave++){
      const dir=(wave%2?-1:1)*(start?me.dir:1);
      const table=timetable(index,dir,track);
      let offset=table.period*wrap(index*.173+.071+intervals[wave>>1]+(wave%2)*.357,1);
      // Only a local ride stages the first two departures near the
      // starting road. Shared timetables never depend on any rider.
      if(start&&wave<2){
        const l=table.legs.find(l=>l.edge===me.edge&&l.dir===dir);
        const s=l.start+(dir>0?me.s:roads[me.edge].length-me.s);
        const rear=club.size*2.4+5*(club.size/club.line-1);
        offset=table.sample(s+(wave?(density==="quiet"?-530:-196):rear+20)).time-time;
      }
      const members=[member(index,wave,0)];
      const cursors=Array.from({length:club.size/club.line},cursor);
      groups.push({index,wave,club,table,offset,members,cursors,rollout:start&&!wave?time:null});
      leaders.push(members[0]);
    }
  }
  // Local groups can ease for a handover or respond to a real pull. Apply
  // only the integrated pace difference so a change never moves a wheel
  // instantaneously. A shared timetable remains entirely clock driven.
  let last=time;
  function step(seconds,club,pace=1){
    if(!Number.isFinite(seconds))return;
    const here=at(me);
    const weather=shared?null:me.conditions||{};
    all.length=nearby.length=0;
    const dt=clamp(seconds-last,0,5);
    last=seconds;
    for(const group of groups){
      if(!shared&&(group.pace!=null||club===group.members[0].club)){
        const target=club===group.members[0].club?clamp(pace,.92,1.08):1;
        const before=group.pace??1;
        group.pace=mix(before,target,-Math.expm1(-dt/2.5));
        group.bias=(group.bias||0)+(target-1)*dt+2.5*(before-group.pace);
      }
      moveGroup(group,seconds+(group.bias||0),weather,me,here,all,nearby);
    }
  }
  step(time);
  return {all,nearby,leaders,step};
}

// Shared singles ride independently along a circuit that includes their
// home road. Use the same absolute clock as the clubs, so stopping the local
// recorder or losing sight of a cyclist cannot re-seed the other riders.
export function createRegulars(me,density,time,makeRider){
  if(!active(me,density))return null;
  const track=me.edge===IMPORTED?roads[IMPORTED]:null;
  const count={quiet:2,regular:5,busy:8}[density];
  const entries=[],all=[],nearby=[];
  // Continental itineraries span up to hundreds of kilometres. Keep all
  // eight shifts available there as on the atlas. Short personal imports
  // retain their smaller cap. Every density is a prefix of the same list.
  const personal=track&&!track.source.continent;
  const limit=personal?Math.min(36,Math.ceil(track.length/650)):track?originalRoads:publicRoads.length;
  const size=personal?Math.min(64,limit*count):limit*count;
  for(let i=0;i<size;i++){
    const district=i%limit;
    const lake=!track&&district<8,wave=Math.floor(i/limit);
    // Stagger the eight shoreline routes by ability. Within a cohort
    // every rider has the same cruising profile and a distinct phase.
    const slot=track?i:rosterSlot(district,lake?wave:wrap(district-wave));
    const r=makeRider(slot);
    const index=track?0:r.home<8?1:routes.findIndex(list=>list.includes(r.home));
    const dir=(track?i:wave)%2?-1:1;
    const table=timetable(index,dir,track);
    const rate=lake?[.74,.82,.89,.95,.99,1.03,1.07,1.13][wave]:clamp(Math.cbrt(r.cruise/clubs[index].watts),.7,1.28);
    const offset=wrap(lake?district/8+wave*.046:slot*.61803399,1)*table.period;
    all.push(r);
    entries.push({table,r,rate,offset,slot,i,cursor:cursor()});
  }
  function step(seconds){
    if(!Number.isFinite(seconds))return;
    const here=at(me);
    nearby.length=0;
    for(const entry of entries){
      const {table,rate,offset,slot,i}=entry;
      // Change shifts only at the circuit depot. Derive the departure
      // from the absolute lap so reconnects never depend on arrival time.
      const lap=Math.floor((seconds*rate+offset)/table.period);
      if(lap!==entry.lap){
        entry.lap=lap;
        entry.r=all[i]=makeRider(slot,(lap*table.period-offset)/rate);
      }
      const r=entry.r;
      const phase=seconds*.07+r.angle;
      const d=table.distance(seconds*rate+offset+.8*Math.sin(phase),entry.cursor);
      const loc=table.sample(d);
      position(r,loc,table);
      r.eta/=rate;
      r.speed=loc.speed*(rate+.056*Math.cos(phase));
      r.lane=1.79+.46*Math.sin(phase+.6);
      if(!close(me,here,r,280))continue;
      r.fatigue=loc.strain*(.62+.17*Math.cos(r.angle));
      animate(r,seconds,at(r),r.speed);
      nearby.push(r);
    }
  }
  step(time);
  return {all,nearby,step};
}
