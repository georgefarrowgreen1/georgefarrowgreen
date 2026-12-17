// Summit runs use the same course slot as a personal road. Only the stable
// public course ID is shared. All distances are road metres, times in seconds.
import {at,advance,clamp,mix,travel,bikes,riderPhysics,airflow,roadGap,lineClear,roads,plan,spawn,IMPORTED,
  fork,left,publicRoads,roadViewGap} from "./alpine-course.js";
import {regular,departure,rosterShift,reactionsOnRoad,scheduledGesture} from "./astra-regulars.js";
import {createPeloton,createRegulars} from "./astra-peloton.js";

export const summits=[
  ["Monte Astra",28400,.082,3240,22],
  ["Col de Lumière",21600,.074,2680,16],
  ["Stelara Pass",24800,.069,2450,28],
  ["Glacier Ridge",14200,.101,2890,12],
  ["Azure Heights",11600,.058,1180,8],
  ["Dolomites · Sella Vento",16800,.085,2360,24],
  ["Northern Highlands · Cairn Mòr",9500,.064,874,6],
  ["Crystal Pass · Icefall",26200,.091,3590,18],
  ["Solara · Ember Mesa",12400,.053,1060,10]
].map(([name,length,grade,peak,turns],i)=>({name,length,grade,peak,turns,key:"summit"+i,
  code:"a57a600000000000000000000000000"+i}));
export function summitCourse(index){
  const {name,length,peak,grade,turns,key,code}=summits[index];
  const line=[],step=5,count=length/step;
  let x=0,z=0,y=peak-length*grade;
  line.push([x,y,z]);
  for(let i=1;i<=count;i++){
    const t=(i-.5)/count;
    // A smooth elevation profile and clothoid-like arcs with a distinct
    // rhythm for each pass. Integrate along the road, including height.
    // Uneven switchback spacing and longer traverses on the new ascents.
    const phase=(t+(index<5?0:.032*Math.sin(4*t*Math.PI)))*Math.PI*turns;
    const heading=(1.08+.08*(index%3))*Math.tanh(Math.cos(phase)*3.6)+.15*Math.sin(t*4*Math.PI);
    const dy=step*grade*(1+.33*Math.sin(phase*2)+.19*Math.cos(12*Math.PI*t));
    const run=Math.sqrt(step*step-dy*dy);
    x+=Math.sin(heading)*run;z-=Math.cos(heading)*run;y+=dy;
    line.push([x,y,z]);
  }
  return {name,code,line,key,turns,peak,grade,kind:turns+" hairpins · "+peak.toLocaleString("en-GB")+" m"};
}

export const tours=[
  ["Sea to summit",["coastlands","classics","region6"]],
  ["Regional circuits",["region5","region1","region2","region3","region4","region6","region7","grandTour"]],
  ["Salt & sky",["pass0","bays","summit4"]],
  ["The northern traverse",["pass3","pass7","pass6"]],
  ["Five crowns",summits.map(s=>s.key)]
];
export const weekIndex=(now=Date.now())=>Math.floor((now+3*86400000)/604800000);
export function challenge(now){
  const week=weekIndex(now);
  return {week,key:["lake","summit4","pass0","pass6","summit1","pass5","summit3"][week%7]};
}
export const emptyBook=()=>({records:{},roads:[],peaks:[],weeks:{},distance:0,gain:0,rides:0});
export function unlocks(book){
  return {jersey:book.peaks.length>0,wheels:book.distance>=50000,bike:book.peaks.length>=3};
}
export function courseKey(st){
  return st.edge===IMPORTED?roads[IMPORTED]?.source.key||"personal":st.name;
}
// A public pass can be ridden from either end, including on a free ride.
// Each side has its own clock. Summit courses already have a full-length
// ghost, so only the shorter road efforts need extra, local timing traces.
const climbProfiles=new WeakMap();
function climbProfile(road,dir){
  if(!road||!(dir===1||dir===-1))return null;
  const start=dir>0?0:road.length,length=dir*(road.climb-start);
  if(length<250||road.peak-road.points[dir>0?0:road.points.length-1].y<100)return null;
  if(road.id===IMPORTED&&!(dir===1&&summits.some(s=>s.key===road.source?.key&&s.code===road.source?.code)))return null;
  let profiles=climbProfiles.get(road);
  if(!profiles)climbProfiles.set(road,profiles={});
  if(profiles[dir])return profiles[dir];
  // Cache suffix maxima for rolling 250 m ramps at 25 m intervals. At HUD
  // refresh only the current window and its precomputed suffix are needed.
  const height=d=>at({edge:road.id,dir,s:start+dir*d}).y;
  const ramp=(d,span)=>{const rise=height(d+span)-height(d);
    return {grade:rise/Math.sqrt(Math.max(.000001,span*span-rise*rise)),at:d,length:span};};
  const steepest=[];
  let best;
  for(let i=0;i<=(length-250)/25;i++){
    const next=ramp(length-250-25*i,250);
    if(!best||next.grade>=best.grade)best=next;
    steepest.push(best);
  }
  return profiles[dir]={key:road.id+":"+dir,start,length,ramp,steepest};
}
function newClimb(road,dir,s){
  if(road.id===IMPORTED)return null;
  const p=climbProfile(road,dir);
  return p&&Math.abs(s-p.start)<.1?{key:p.key,seconds:0,distance:0,trace:[[0,0]]}:null;
}
function trackClimb(run,road,dir,s,dt,ds){
  const a=run.climb;
  if(!a)return;
  const p=climbProfile(road,dir);
  if(a.key!==p?.key||Math.abs((s-p.start)*dir-a.distance)>.1){
    run.climb=null;return;
  }
  const before=a.distance;
  a.distance=(s-p.start)*dir+ds;
  if(a.distance>=p.length&&ds>0){
    a.seconds+=dt*clamp((p.length-before)/ds);
    a.trace.push([Math.round(10*a.seconds),Math.round(p.length)]);
    const finished=run.climbs??={};
    if(!finished[a.key]||finished[a.key].seconds>a.seconds)
      finished[a.key]={seconds:a.seconds,trace:a.trace};
    run.climb=null;
  }else{
    a.seconds+=dt;
    // Bound storage by distance even if the rider stops on a climb.
    if(a.distance-a.trace.at(-1)[1]>=50&&p.length-a.distance>1)
      a.trace.push([Math.round(10*a.seconds),Math.round(a.distance)]);
  }
}
// Invert the personal ghost (tenths of seconds, metres) at equal distance.
// A stopped rider can have multiple samples at one distance. Use first arrival.
function bestTime(record,distance,length){
  const trace=record?.trace;
  if(!Array.isArray(trace)||trace.length<2||trace.at(-1)?.[1]!==Math.round(length))return null;
  let lo=0,hi=trace.length-1;
  while(hi-lo>1){
    const mid=(hi+lo)>>1;
    if(trace[mid]?.[1]<distance)lo=mid;else hi=mid;
  }
  const a=trace[lo],b=trace[hi];
  if(!a||!b||!(a[0]>=0&&b[0]>=a[0]&&b[1]>a[1]))return null;
  const t=mix(a[0],b[0],clamp((distance-a[1])/(b[1]-a[1])))/10;
  return Number.isFinite(t)?t:null;
}
export function climbPacing(st,book){
  const p=climbProfile(roads[st.edge],st.dir);
  if(!p)return null;
  const d=st.dir*(st.s-p.start),remaining=p.length-d;
  if(!(d>=0&&remaining>.01))return null;
  const here=p.ramp(d,Math.min(250,remaining));
  const later=p.steepest[Math.floor((remaining-250)/25)];
  const ramp=later?.grade>here.grade?later:here;
  const run=st.attempt;
  let record,elapsed=null;
  if(run&&!run.assisted&&run.edge===st.edge){
    if(st.edge===IMPORTED&&run.valid&&!run.finish&&run.key===courseKey(st)){
      record=book?.records?.[run.key];elapsed=run.seconds;
    }else if(run.climb?.key===p.key){
      record=book?.climbs?.[p.key];elapsed=run.climb.seconds;
    }
  }
  const pb=bestTime(record,d,p.length);
  return {remaining,elapsed,gap:pb==null?null:elapsed-pb,
    ramp:{grade:ramp.grade,distance:ramp.at-d,length:ramp.length}};
}
export function climbLabel(info,near,far){
  if(!info)return "";
  const {gap,ramp}=info,parts=[];
  if(Number.isFinite(gap)){
    const n=Math.round(Math.abs(gap));
    const clock=n<60?n+"s":Math.floor(n/60)+":"+String(n%60).padStart(2,"0");
    parts.push(n?clock+(gap>0?" behind PB":" ahead of PB"):"On PB pace");
  }
  if(ramp?.grade>0&&Number.isFinite(ramp.distance)){
    const d=ramp.distance;
    parts.push("Max "+(100*ramp.grade).toFixed(1)+"%"+(d<10?" now":" in "+(d<1000?near(d):far(d))));
  }
  return parts.join(" · ");
}
// Public passes have an ascent from each end. Imported signature climbs
// start in the valley and turn back at the summit, never on the other side.
export function crossesSummit(road,s,dir,metres){
  if(road.gain<100||dir<0&&road.id===IMPORTED)return false;
  return dir>0?s<road.climb&&s+metres>=road.climb:s>road.climb&&s-metres<=road.climb;
}
export function beginAttempt(state){
  const key=courseKey(state),road=roads[state.edge];
  const summit=key.startsWith("summit");
  const valid=key!=="personal"&&key!=="free"&&state.dir===1&&state.s<.1;
  const roadStart=state.dir===1?state.s<1:road.id!==IMPORTED&&road.length-state.s<1;
  return {key,valid,edge:state.edge,climb:newClimb(road,state.dir,state.s),roadStart,roadDir:state.dir,roadS:state.s,roads:[],peaks:[],
    gates:valid?raceGates(state):[],length:valid?(summit?road.length:plan(key).length):0,seconds:0,trace:[[0,0]],target:road.climb};
}
export function trackAttempt(run,st,oldS,oldDir,dt,ds){
  if(!run||dt<=0||run.assisted)return;
  const road=roads[run.edge],changed=st.edge!==run.edge;
  trackClimb(run,road,oldDir,oldS,dt,ds);
  // Keep passport stamps separate from forward-only course times. Older
  // drafts could only start a qualifying road in the forward direction.
  if(oldDir!==(run.roadDir??1)||Math.abs(oldS-(run.roadS??oldS))>.1)run.roadStart=false;
  run.roadDir=st.dir;run.roadS=st.s;
  if(run.roadStart&&crossesSummit(road,oldS,oldDir,ds)){
    const name=road.source?.key||road.id!==IMPORTED&&road.name;
    if(name&&!run.peaks.includes(name))run.peaks.push(name);
  }
  if(changed){
    if(run.roadStart&&road.id!==IMPORTED&&!run.roads.includes(road.name))run.roads.push(road.name);
    run.roadStart=st.edge!==IMPORTED;run.edge=st.edge;
    // The tick straddles a junction. Only count the new road's fraction.
    const next=roads[st.edge],start=st.dir>0?0:next.length;
    const extra=Math.abs(st.s-start);
    run.climb=newClimb(next,st.dir,start);
    if(ds>0)trackClimb(run,next,st.dir,start,dt*clamp(extra/ds),extra);
  }
  if(!run.valid||run.finish)return;
  splits(st,run.gates,ds,run.seconds+dt,dt);
  const before=st.metres-ds;
  if(st.metres>=run.length&&ds>0){
    run.finish=run.seconds+dt*clamp((run.length-before)/ds);
    const time=Math.round(run.finish*10);
    if(run.trace.length>1&&run.trace.at(-1)[0]>=time)run.trace.pop();
    run.trace.push([time,Math.round(run.length)]);
  }else if(run.trace.at(-1)[0]+100<=Math.round((run.seconds+dt)*10)){
    run.trace.push([Math.round((run.seconds+dt)*10),Math.round(st.metres)]);
  }
  run.seconds+=dt;
}
export function scoreRide(prior,st,now=Date.now()){
  const book=structuredClone(prior||emptyBook()),a=st.attempt;
  if(!a||st.metres<1)return book;
  book.distance+=st.metres;book.gain+=st.ascent;book.rides++;
  book.roads=[...new Set([...book.roads,...a.roads])];
  book.peaks=[...new Set([...book.peaks,...a.peaks])];
  if(!a.assisted&&a.climbs){
    const best=book.climbs??={};
    for(const [key,effort] of Object.entries(a.climbs)){
      if(!best[key]||effort.seconds<best[key].seconds)best[key]=effort;
    }
  }
  if(a.finish&&!a.assisted){
    const best=book.records[a.key];
    if(!best||best.seconds>a.finish)book.records[a.key]={seconds:a.finish,trace:a.trace,when:now};
    const c=challenge(now);
    if(c.key===a.key)book.weeks[c.week]=a.key;
  }
  // Smooth the rider's typical sustainable W/kg for the adaptive partner.
  recordRace(book,st);
  if(st.seconds>180&&st.joules>0){
    const mean=clamp(st.joules/st.seconds,35,575);
    book.effort=book.effort?mix(book.effort,mean,.25):mean;
  }
  return book;
}
export function ghostAt(trace,t,origin,label){
  if(!trace||trace.length<2||t*10>trace.at(-1)[0])return null;
  let lo=0,hi=trace.length-1;
  while(hi-lo>1){
    const j=(hi+lo)>>1;
    if(trace[j][0]<t*10)lo=j;else hi=j;
  }
  const [a,d]=trace[lo],[b,e]=trace[hi],n=Math.max(1,b-a);
  return travel({...origin,kit:6,ghost:true,id:"ghost",lane:-1.9,speed:10*(e-d)/n,label},mix(d,e,clamp((10*t-a)/n)));
}

// Virtual riders have independent energy stores. Their decisions use the
// previous tick for all riders, so array order cannot grant an extra draft.
const roles=["Climber","Sprinter","Rouleur","Domestique","Attacker"];
const names=["Ines","Ren","Luca","Isla","Noor","Otto","Lina","Cam","Paz","Ari","Emil","Lou","Mara","Bo","Kai","Sam","Jo","Max","Sol","Jess","Mo","Rae","Nico","Alex"];
export function field(st,watts,count=15,book){
  return names.slice(0,count).map((name,i)=>{
    const role=i%5,kg=[57,84,77,71,66][role]+i%3;
    const rating=book?.form?.[i],form=count>1&&Number.isFinite(rating)?clamp(rating,-.045,.045):0;
    const cp=watts*(.87+.036*(i%7))*(1+form);
    // Separate wheels in the grid, then time a full course for every rider.
    const team=Math.floor((i+1)/3),offset=st.tt?0:1+Math.floor(i/5)*2.25;
    const b=travel({edge:st.edge,name:st.name,s:st.s,dir:st.dir,pick:st.pick,ascent:0,speed:st.speed},offset);
    const kit=team?[0,2,1,8,5,4,7][team]??6:st.outfit?.[0]??0;
    const frame=st.tt?3:[2,1,0,6,5][role],wheel=st.tt?2:[0,1,1,0,1][role];
    return {...b,id:"ai"+i,slot:i,label:count===1?"Training partner":name+" · "+roles[role],role,
      team,kit,lane:[-.85,2.95,.37,-2.04,-3][i%5],angle:i*2.4,form,
      outfit:[kit,i%6,team%5,frame,(3*team+i)%10,wheel,team%3,i%3],
      style:{build:role===0?1:role===1?2:0,face:i%3,glasses:i%2,number:i+1},
      body:{...riderPhysics(kg,171+2*(i%8),"drops",bikes[frame].mass,{ftp:cp,frame,wheel,equal:st.stage!=null}),
        capacity:[16500,25800,20500,19800,21900][role]},metres:st.metres};
  });
}

// Look through the next junction only when both cyclists chose the same
// exit. Use actual wheel gaps rather than race distance, which ignores the
// starting grid and can put a rider on the wrong side of a hairpin.
function wheels(r,snapshot,peers,near,pool,teamTrial){
  peers.length=near.length=0;
  for(const o of snapshot){
    if(o.id===r.id)continue;
    // Other teams remain physical obstacles but provide no shelter.
    const rival=teamTrial&&r.team!==(o.team??0);
    if(!rival)peers.push(o);
    const gap=roadGap(r,o);
    if(gap==null||Math.abs(gap)>16)continue;
    // Reuse a row for each neighbour across the entire field.
    const w=pool[near.length]??={};
    w.gap=gap;w.lane=o.lane??1.41;w.closing=r.speed-o.speed;
    w.targetLane=o.targetLane;w.slot=o.slot??-1;
    w.brake=o.brake||(o.autoBraking?.5:0);w.peeling=o.relief>5;w.rival=rival;
    near.push(w);
  }
  near.sort((a,b)=>a.gap-b.gap);
}

// Prefer a reachable slipstream over an equally close wheel across the
// road. Penalise a wake that blows beyond the verge rather than chasing it.
function shelteredWheel(near,lane,slope,following,train){
  let wheel,best=Infinity;
  for(const w of near){
    if(w.rival||w.peeling||w.gap<1.95||w.gap>12)continue;
    if(w.slot===train)return w;
    const wake=w.lane-slope*w.gap;
    // Stay on a good wheel through small gusts rather than hunting from
    // side to side between nearly equivalent wakes.
    const keep=w.slot===following ? .7 : 0;
    const score=w.gap+1.7*Math.abs(wake-lane)+2*Math.max(0,Math.abs(wake)-3.1)-keep;
    if(score<best){best=score;wheel=w;}
  }
  return wheel;
}
function passLine(r,near,target,side){
  const room=x=>Math.abs(x)<=3.1&&lineClear(r.lane,x,near);
  if(room(target))return target;
  if(room(r.lane))return r.lane;
  for(const offset of [.94,-.94,1.88,-1.88]){
    const lane=r.lane+offset*side;
    if(room(lane))return lane;
  }
  return r.lane;
}

// Keep a tyre gap plus speed-dependent reaction room. Read braking
// through the line, soft-pedal first and squeeze the brakes only when
// coasting cannot absorb the compression. No position corrections.
function followPressure(r,near,caution,sprint,dt){
  // Longer recorder gaps can conceal a brake application ahead. Leave
  // room for that distance until the normal 100 ms checks resume.
  const buffer=sprint?0:2.4*Math.max(0,dt*dt-.01);
  const room=Math.min(2,r.speed*((sprint ? .015 : .055)+caution)+buffer);
  let pedal=1,brake=0;
  for(const w of near){
    if(w.gap<=0)continue;
    const delta=w.lane-r.lane,end=(w.targetLane??w.lane)-r.targetLane;
    if(Math.abs(delta)>=.78&&Math.abs(end)>=.78&&delta*end>0)continue;
    const space=w.gap-2.06;
    const closing=w.closing,warning=.8*(w.brake||0);
    const extra=space-room;
    pedal=Math.min(pedal,clamp((sprint?1:.65)+.55*(extra-1.85*closing-warning)));
    // A blocked sprint can otherwise alternate a full kick with a tiny
    // brake tap. Ease off the pedals before the rear tyre is reached.
    if(sprint)pedal=Math.min(pedal,clamp((space-.36*closing)/.18));
    if(closing+warning<=0)continue;
    // Use only measured closure for stopping distance. Squaring a
    // warning too would amplify every brake tap down the paceline.
    const stop=closing>0 ? .5*closing*closing/Math.max(.09,space-.2*closing) : 0;
    const match=1.25*closing-.5*extra+warning;
    brake=Math.max(brake,(Math.max(stop,match)-.24)/4.8);
  }
  r.brake=Math.min(1,brake);
  return r.brake?0:pedal;
}

// Look for a sustained ramp on the chosen road, including the next exit.
// Don't save energy for the return leg of an out-and-back or a hill beyond
// the finish. A short spike in the elevation samples doesn't count.
function climbAhead(r,length){
  const {name,edge,s,dir,pick}=r,probe={name,edge,s,dir,pick};
  let p=at(probe);
  if(p.grade>.03)return false;
  for(let d=220;d<=660&&(!length||d<length-r.metres);d+=220){
    const y=p.y;
    travel(probe,220);
    if(probe.dir!==dir)return false;
    p=at(probe);
    if(p.y-y>10)return true;
  }
  return false;
}

// Form a train in actual road order. The longer-range helper takes the
// wind first and the final helper comes through for the last 400 metres.
function leadOut(rows,line){
  for(const {r,bot,back,energy} of rows){
    if(!bot||r.role!==1||energy<.2||r.tactic==="Breakaway"||r.sprintLine===line)continue;
    const left=line-r.metres;
    if(left<=190||left>800)continue;
    let wheel=null,comingUp=null;
    for(const mate of rows){
      const gap=back-mate.back;
      if(mate.r===r||!mate.bot||mate.r.team!==r.team||mate.energy<.15||
         mate.r.tactic==="Breakaway"||gap< -14||gap>12||mate.r.relief>5)continue;
      if(gap<1.95){
        comingUp??=mate.r;
        continue;
      }
      if(wheel&&left<400){
        wheel.tactic="Saving legs";
        wheel=null;
      }
      mate.r.tactic="Lead-out";
      mate.r.trainWheel=wheel?.slot;
      wheel=mate.r;
    }
    if(wheel){
      r.tactic="On wheel";
      r.trainWheel=wheel.slot;
    }else if(comingUp&&left>390){
      // Bring a teammate up the outside before the sprinter commits.
      comingUp.tactic="Lead-out";comingUp.trainWheel=null;
      r.tactic="Saving legs";
    }
  }
}

// Teams with a rider away don't chase. Prefer a rouleur or domestique
// near the front, with a second rider ready to take over on their wheel.
function chaseLine(rows,split,away){
  let wheel=null,backup=null;
  for(let i=split;i<rows.length;i++){
    const {r,bot,energy,team,back}=rows[i];
    if(back-rows[split].back>16)break;
    if(!bot||(away&(1<<team))||energy<.18||r.relief>5)continue;
    if(!backup&&!r.tactic&&r.role!==1)backup=r;
    if(r.role!==2&&r.role!==3)continue;
    r.tactic="Chase";r.trainWheel=wheel?.slot;
    if(wheel)break;
    wheel=r;
  }
  if(!wheel&&backup)backup.tactic="Chase";
}

// Reassess the race once per simulated second. Plans only choose a line
// and a fraction of critical power. The regular wheel checks, brakes and
// energy model still govern every rider at every tick.
function raceTactics(order,player,time,length,gates){
  const now=Math.floor(time+1e-7);
  if(order[0].decision===now)return;
  const previous=order[0].breakTeams||0,since=order[0].breakSince;
  let front=null,last=-Infinity;
  for(const r of order){
    r.decision=now;r.trainWheel=null;
    if(!(r.moveUntil>now))r.tactic="";
    last=Math.max(last,r.launch??-Infinity);
    if(!r.finish&&(!front||r.metres>front.metres))front=r;
  }
  if(!front)return;
  const rows=[];
  for(let i=0;i<=order.length;i++){
    const r=order[i]??player,bot=r!==player;
    if(r.edge<0||r.finish)continue;
    const gap=roadGap(front,r);
    if(gap==null)continue;
    const capacity=bot?r.body.capacity||20000:1;
    const energy=bot?(r.reserve??capacity)/capacity:0;
    rows.push({r,bot,energy,back:-gap,team:bot?r.team:0});
  }
  if(rows.length<3){
    for(const r of order)r.breakTeams=0;
    return;
  }
  rows.sort((a,b)=>a.back-b.back);
  const leader=rows[0].r;
  const sprint=gates?.find(g=>g.name.startsWith("Sprint")&&g.to>leader.metres);
  const line=sprint?.to??(length||Infinity);
  const climb=climbAhead(leader,length);
  // A few riders can get clear together. Require a convincing split to
  // start a chase, then hold it until the bunch gets back on their wheels.
  let split=0,teams=0;
  for(let i=1;i<=3&&i<=rows.length/2;i++){
    teams|=1<<rows[i-1].team;
    const gap=rows[i].back-rows[i-1].back;
    if(gap>=(teams===previous?4:clamp(leader.speed,9,15))){split=i;break;}
  }
  const caught=!split&&previous&&now-since>=3;
  for(const r of order){
    r.breakTeams=split?teams:0;
    r.breakSince=split&&previous===teams?since:now;
  }
  let move=null,best=-Infinity;
  const open=line-leader.metres>800&&leader.speed>4&&!climb&&at(leader).grade>-.04;
  for(let i=0;i<rows.length;i++){
    const {r,bot,back,energy,team}=rows[i];
    if(!bot)continue;
    if(i<split){
      // A counter goes straight through the caught group. Don't end the
      // jump merely because its first rider has bridged to the leaders.
      if(r.tactic!=="Counterattack")r.tactic="Breakaway";
      continue;
    }
    if(!split&&!caught&&open&&energy>.18&&(r.tactic==="Attack"||r.tactic==="Counterattack"))continue;
    const behind=back-rows[0].back;
    const conserve=(r.role===0||r.role===1)&&(behind<80?climb:climbAhead(r,length));
    r.tactic=conserve?"Saving legs":"";
    if(split||!open||r.relief>5||energy<.35||behind>15)continue;
    if(caught&&(previous&(1<<team))||now-(r.launch??-Infinity)<90)continue;
    if(r.role!==4&&!(caught&&(r.role===2||r.role===0)))continue;
    // A fresh rider with a clear exit can jump immediately. A rider
    // boxed in behind slower wheels has to wait for an opening.
    const boxed=rows.some(o=>o.back<back&&back-o.back<6&&Math.abs((o.r.lane??1.41)-r.lane)<.78);
    const score=energy*8-back+(r.role===4?9:0)-(boxed?12:0);
    if(score>best){best=score;move=r;}
  }
  if(move&&(caught?now-last>=12:now>=32&&now-last>=65)){
    move.launch=now;move.moveUntil=now+(caught?11:16);
    move.tactic=caught?"Counterattack":"Attack";
  }
  if(split)chaseLine(rows,split,teams);
  if(line-leader.metres<=800)leadOut(rows,line);
}

// The wheel and wake solvers need the starting pose. Avoid copying race
// history, split clocks, cosmetics and tactical timers at recorder speed.
function wheelPose(r){
  return {id:r.id,slot:r.slot,team:r.team,name:r.name,edge:r.edge,s:r.s,dir:r.dir,pick:r.pick,
    speed:r.speed,metres:r.metres,lane:r.lane,targetLane:r.lane,relief:r.relief,
    brake:r.brake,autoBraking:r.autoBraking,body:r.body,stand:r.stand,tuck:r.tuck};
}

export function raceStep(bunch,me,dt,conditions,length=0,riderAtStart=me){
  // Keep the finish and split clocks at tick end, but make all tactical
  // decisions and draft calculations from the same starting positions.
  if(!(dt>0&&dt<=5))return;
  const teamTrial=!me.tt&&me.virtualFormat==="team";
  const order=(teamTrial?bunch.filter(r=>!r.finish):bunch.slice()).sort((a,b)=>a.slot-b.slot);
  if(!order.length)return;
  const racing=!me.tt&&!teamTrial&&order.length>=3;
  if(racing)raceTactics(order,riderAtStart,me.seconds,length,me.attempt?.gates);
  const snapshot=order.map(wheelPose);
  if(riderAtStart.edge>=0&&!(teamTrial&&riderAtStart.attempt?.finish))snapshot.push(riderAtStart);
  const peers=[],near=[],pool=[];
  const caution=.05*clamp(Math.max(conditions?.wet||0,conditions?.damp||0))+.1*clamp(conditions?.ice||0);
  const t=me.seconds, lead=Math.max(...snapshot.map(r=>r.metres));
  const partner=bunch.length===1&&riderAtStart.edge!==-1;
  for(let index=0;index<order.length;index++){
    const r=order[index];
    const p=at(r),remaining=length?length-r.metres:Infinity;
    const i=r.slot??Number(r.id.slice(2));
    const {side,head}=airflow(r,p,conditions);
    if(!me.tt)wheels(r,snapshot,peers,near,pool,teamTrial);
    const slope=clamp(side/Math.max(3,r.speed+head),-.6,.6)*clamp((r.speed-1)/4);
    // Turn the line gradually through gusts and changing road bearings.
    const lean=r.wakeSlope=mix(r.wakeSlope??slope,slope,-Math.expm1(-dt/1.6));
    if(!racing&&r.tactic)r.tactic="";
    const tactic=r.tactic;
    const wheel=shelteredWheel(near,r.lane,lean,r.following,racing?r.trainWheel:null);
    r.following=wheel?.slot;
    const echelon=clamp(lean*(wheel?.gap||2),-1.65,1.65);
    const outside=Math.abs(lean)>.05?Math.sign(lean):i%2?1:-1;
    const capacity=r.body.capacity||20000,available=r.reserve??capacity;
    const reserve=available/capacity;
    const spent=1-clamp(reserve);
    const tired=clamp((r.fatigue||0)*.6+spent*.4);
    // Pull until a turn is done, move to windward and ease back into the
    // shelter. A detached rider doesn't take a turn for an imaginary group.
    const surge=tactic==="Attack"||tactic==="Counterattack";
    const train=tactic==="On wheel"||tactic==="Lead-out";
    const group=near.length&&!partner&&!surge&&!train&&tactic!=="Saving legs"&&remaining>450&&p.grade<.045&&p.grade>-.04;
    const pulling=group&&!wheel&&near[0].gap<0&&!(r.relief>0)&&(!teamTrial||near.some(w=>!w.rival&&w.gap<0));
    r.pull=pulling?(r.pull||0)+dt:0;
    r.relief=Math.max(0,(r.relief||0)-dt);
    if(pulling&&r.pull>=[12,9,19,25,14][r.role]*(1-.45*tired)){
      // Don't slow down in the middle of the paceline. Take the next
      // opening if the windward shoulder is occupied or at the verge.
      const first=r.lane+outside*1.16;
      const peel=Math.abs(first)<=3.1&&lineClear(r.lane,first,near)?first:r.lane-outside*1.16;
      if(Math.abs(peel)<=3.1&&lineClear(r.lane,peel,near)){
        r.pull=0;r.relief=14;r.peel=peel;
      }
    }
    const rotating=group&&r.relief>5;
    const gate=me.attempt?.gates?.find(g=>g.name.startsWith("Sprint")&&r.metres<g.to&&g.from-r.metres<40);
    const sprint=!!gate&&r.role===1&&(!train||gate.to-r.metres<190)||
      remaining>0&&remaining<(r.role===1&&!train?390:190);
    const summit=me.virtualFormat==="mountain"&&me.attempt?.gates?.find(g=>r.metres<g.to&&g.to-r.metres<320);
    const attack=surge||reserve>.17&&r.role===0&&p.grade>.057;
    const waiting=lead-r.metres>20&&r.role===3;
    const chase=clamp((lead-r.metres-12)/95,-.04,.13);
    const kick=remaining<135&&remaining>0||gate&&gate.to-r.metres<95;
    let intensity=sprint?(kick&&r.role===1?3.85:2.05):rotating?.52:
      attack?1.26:pulling?1.11:waiting?.79:.91+chase+.04*Math.sin(.13*t+i);
    if(!near.length&&!sprint&&!attack)intensity=lead-r.metres<3?1.045:1.06;
    if(!sprint&&!rotating){
      if(surge)intensity=t-r.launch<4?1.96:1.54;
      // Settle after the jump. A coordinated pursuit ramps up with
      // the deficit, while a rider on the second wheel saves a turn.
      else if(tactic==="Breakaway")intensity=wheel ? .99 : 1.14-.14*clamp((t-r.breakSince-10)/40);
      else if(tactic==="Chase")intensity=r.trainWheel==null?1.31+.16*clamp((lead-r.metres-8)/28):1.1;
      else if(tactic==="Lead-out")intensity=r.trainWheel==null?1.55:1.22;
      else if(tactic==="On wheel")intensity=1+clamp(((wheel?.gap??7)-2.6)*.07,0,.42);
      else if(tactic==="Saving legs")intensity=Math.min(.82,intensity);
    }
    if(racing&&sprint){r.tactic="Sprint";r.sprintLine=gate?.to??length;}
    if(summit&&reserve>.12&&!rotating){
      const close=summit.to-r.metres<100;
      r.tactic="Summit attack";
      intensity=Math.max(intensity,(r.role===0?1.58:1.2)+(close?.63:0));
    }
    if(teamTrial){
      // Keep the third rider in touch. A gap to the last teammate counts
      // even after they have fallen out of draft range. Closing that gap
      // uses the rider's own reserve and never changes the player's power.
      let front=r.metres,back=r.metres;
      for(const o of peers){front=Math.max(front,o.metres);back=Math.min(back,o.metres);}
      const wait=clamp((r.metres-back-7)/12);
      const bridge=clamp((front-r.metres-6)/14);
      r.tactic=wait>.1?"Regroup":bridge>.1?"Bridge":rotating?"Peel off":wheel?"On wheel":"Pull";
      intensity=rotating?.55:(wheel?.91:1.05)+.19*bridge-.68*wait;
      if(remaining<145&&wait===0)intensity+=.58;
    }
    if(me.tt)intensity=sprint?1.45:clamp(.96+p.grade*.85,.78,1.09);
    intensity*=1-tired*(sprint?.34:.1);
    const comingThrough=surge||(tactic==="Chase"||tactic==="Lead-out")&&r.trainWheel==null;
    const passing=wheel&&(comingThrough&&wheel.gap<7||wheel.closing>.6&&wheel.gap<Math.max(4,wheel.closing*2));
    // Lead from the windward half to leave space for a diagonal line.
    const home=.68*(i%7-3);
    // Hold the through line during a hand-off instead of chasing the
    // departing rider's moving wake out towards the edge of the road.
    const handingOver=!wheel&&near.some(w=>w.peeling&&w.gap>=-2.1&&w.gap<9);
    const leadLine=handingOver||comingThrough?r.lane:pulling?mix(home,1.85*outside,clamp(Math.abs(lean)*3)):home;
    let line=rotating?r.peel:wheel&&passing?
      wheel.lane+outside*1.04:wheel&&!attack&&!sprint?wheel.lane-echelon:leadLine;
    if(comingThrough&&passing&&!rotating){
      if(Math.abs(wheel.lane-r.lane)>.84)line=r.lane;
      else if(Math.abs(line)>3.1||!lineClear(r.lane,line,near))line=wheel.lane-outside*1.04;
    }
    const target=passLine(r,near,clamp(line,-3.1,3.1),outside);
    r.targetLane=me.tt?1.41:mix(r.lane,target,-Math.expm1(-dt/(passing?.25:.75)));
    // Resolve simultaneous lane requests in stable slot order. Only this
    // tick's steering is reserved. Speed, position and wake stay frozen.
    snapshot[index].targetLane=r.targetLane;
    if(!sprint&&((p.grade<-.05&&r.speed>13)||r.autoBraking))intensity=0;
    if(partner)intensity=clamp(1+(riderAtStart.metres-r.metres)/25,.33,1.25);
    intensity*=followPressure(r,near,caution,sprint,dt);
    const watts=Math.min(2000,r.body.cp*intensity);
    const before=r.joules||0;
    const ds=advance(r,dt,{},r.body,watts,conditions,peers);
    // Bound substep round-off to the available effort for this interval.
    r.effort=Math.min((r.joules-before)/dt,watts,r.body.cp+available/dt);
    // Cadence, including coasting and the final kick, follows the actual
    // delivered effort after reserve limits rather than a speed-only guess.
    const cadence=[88,85,79,84,90][r.role]+3*Math.sin(t*.21+i);
    r.cadence=r.effort>0?Math.min(38+r.speed*12,cadence+12*(r.effort/r.body.cp-1)-5*tired):0;
    r.metres+=ds;
    if(!r.finish)splits(r,me.attempt?.gates,ds,t,dt);
    if(r.metres>=length&&length&&!r.finish)r.finish=t-dt*clamp((r.metres-length)/Math.max(ds,.0001));
  }
}
// Finish the virtual field on the same terrain, in short batches. The
// real rider is no longer in the bunch and can't offer a draft after saving.
export async function finishField(st,peers,current){
  if(!st.attempt?.finish||!st.attempt.valid||peers.length!==20)return;
  const group=structuredClone(peers),timekeeper={...st,metres:-1e6,edge:-1};
  const length=st.attempt.length;
  let deadline=performance.now()+12;
  for(let i=0;i<18000;i++){
    const active=group.filter(r=>!r.finish);
    if(!active.length)break;
    if(!current())return;
    timekeeper.seconds+=3;
    raceStep(active,timekeeper,3,st.conditions,length);
    if(performance.now()>deadline){
      await new Promise(resolve=>setTimeout(resolve,0));deadline=performance.now()+12;
    }
  }
  st.attempt.results=raceResult(st,group);
}
export function regroup(st,others,dt){
  const gaps=others.map(r=>roadGap(st,r)).filter(d=>d!=null&&Math.abs(d)<100);
  if(!gaps.length||st.speed<1.5)return;
  const mean=gaps.reduce((a,b)=>a+b,0)/gaps.length;
  st.speed=clamp(st.speed+clamp(mean*.027,-.65,.65)*dt,0,32);
}
export function ghostOrigin(st){
  return st.edge===IMPORTED?spawn("imported"):spawn(st.name);
}


// Stages use the same distance and road geometry as casual rides and events.
export const stages=[
  ["rivieraBay","Harbour sprint"],["north","Mountain stage"],["solara","Individual time trial"],
  ["dolomites","Queen stage"],["summit7","Summit finish"]
];
export const teams=["Astra","Vento","Coast","Glacier","Ember","Orca","Mistral"];
export const jerseys={gc:["Gold",3],points:["Lime",7],mountain:["Snow",8]};
export function category(rating=1000){
  return rating>=1350?"Elite":rating>=1150?"Racing":rating>=950?"Club":"Sport";
}
export function raceGates(st){
  const route=plan(st.name),length=route.length;
  const gates=[];
  if(st.virtualFormat==="team")return gates;
  if(st.virtualFormat==="points"){
    // Three intermediate sprints at equal distance, then double points
    // on the finish line. Use the same interpolated split clock as races.
    for(let i=1;i<=3;i++){
      const to=length*i/4;
      gates.push({name:"Sprint "+i,from:to-Math.min(300,length/8),to});
    }
    return gates;
  }
  let x=0,best;
  for(const r of route.list){
    if(r.gain>=100&&r.climb>500){
      if(!best||r.gain>best.gain)best={gain:r.gain,end:x+r.climb,length:Math.min(2000,r.climb)};
      if(st.virtualFormat==="mountain"){
        const parts=clamp(Math.ceil(r.climb/7500),1,3);
        for(let i=1;i<=parts;i++){
          const to=x+i*r.climb/parts;
          gates.push({name:"KOM "+(gates.length+1),from:to-Math.min(r.climb/parts,2000),to});
        }
      }
    }
    x+=r.length;
  }
  if(st.virtualFormat==="mountain")return gates;
  if(best)gates.push({name:"KOM",from:best.end-best.length,to:best.end});
  if(!best||best.end<length-2200)gates.push({name:"Sprint",from:length-1500,to:length-1200});
  return gates;
}
export function splits(r,gates,ds,time,dt){
  if(!ds||!gates)return;
  const start=r.metres-ds;
  const crossing=m=>time-dt+dt*clamp((m-start)/ds);
  for(const g of gates){
    if(start>g.to||r.metres<g.from)continue;
    const mark=((r.splits??={})[g.name]??={});
    if(start<=g.from)mark.start=crossing(g.from);
    if(r.metres>=g.to&&mark.start!=null&&mark.seconds==null)mark.seconds=crossing(g.to)-mark.start;
  }
}
export function sector(r){
  if(!r.attempt?.valid)return "";
  const next=r.attempt.gates?.find(g=>g.to>r.metres);
  if(!next)return "";
  const d=next.from>r.metres?next.from-r.metres:next.to-r.metres;
  return next.name+(next.from>r.metres?" in ":" · ")+(d>=1000?(d/1000).toFixed(1)+" km":Math.ceil(d)+" m");
}

export function raceResult(st,field){
  const row=(r,id,name,seconds)=>{
    const result={id,name,team:Math.floor(id/3),seconds,
      sprint:r.splits?.Sprint?.seconds,kom:r.splits?.KOM?.seconds};
    if(st.virtualFormat==="points"||st.virtualFormat==="mountain"){
      result.lines=st.attempt.gates.map(g=>{
        const mark=r.splits?.[g.name];
        return mark?.seconds>0?mark.start+mark.seconds:null;
      });
    }
    return result;
  };
  return [row(st,0,"You",st.attempt.finish),...field.map((r,i)=>row(r,(r.slot??i)+1,r.label.split(" · ")[0],r.finish))]
    .sort((a,b)=>(a.seconds??Infinity)-(b.seconds??Infinity)||a.id-b.id);
}

// Classify over the line, not by the quickest flying segment. Missing
// splits never earn points and the final road order breaks a points tie.
export function virtualStandings(format,rows){
  const time=r=>r.seconds||Infinity;
  const road=(a,b)=>time(a)-time(b)||a.id-b.id;
  if(format==="team"){
    return teams.map((name,id)=>{
      const riders=rows.filter(r=>r.team===id).sort(road);
      return {name,id,seconds:riders[2]?.seconds,finished:riders.filter(r=>r.seconds).length};
    }).sort(road);
  }
  if(format!=="points"&&format!=="mountain")return rows;
  const table=rows.map(r=>({...r,points:0}));
  function award(crossing,multiplier){
    const order=table.filter(r=>crossing(r)>0).sort((a,b)=>crossing(a)-crossing(b)||a.id-b.id);
    order.slice(0,4).forEach((r,i)=>r.points+=multiplier*[5,3,2,1][i]);
  }
  for(let i=0;i<(table[0]?.lines?.length||0);i++)award(r=>r.lines[i],1);
  if(format==="points")award(r=>r.seconds,2);
  return table.sort((a,b)=>b.points-a.points||road(a,b));
}

export function standings(results=[]){
  const table=new Map();
  for(const result of results){
    for(const [i,r] of result.entries()){
      if(!table.has(r.id))table.set(r.id,{...r,seconds:0,mountain:0,points:0,wins:0});
      const rider=table.get(r.id);
      rider.seconds+=r.seconds;rider.wins+=Number(!i);
      rider.points+=[10,7,5,3,1][i]||0;
    }
    for(const [field,award] of [["sprint","points"],["kom","mountain"]]){
      const order=result.filter(r=>r[field]>0).sort((a,b)=>a[field]-b[field]);
      order.slice(0,5).forEach((r,i)=>table.get(r.id)[award]+=[10,7,5,3,1][i]);
    }
  }
  const gc=[...table.values()].sort((a,b)=>a.seconds-b.seconds);
  const best=key=>gc.slice().sort((a,b)=>b[key]-a[key])[0];
  const clubs=teams.map((_,id)=>({id,seconds:results.reduce((total,rows)=>
    total+rows.filter(r=>r.team===id).slice(0,2).reduce((s,r)=>s+r.seconds,0),0)})).sort((a,b)=>a.seconds-b.seconds);
  return {gc,clubs,leaders:{gc:gc[0],points:best("points"),mountain:best("mountain")?.mountain?best("mountain"):null}};
}
export function recordRace(book,st){
  const a=st.attempt,rows=a?.results;
  if(!a?.finish||!a.valid||a.assisted||!rows?.length||rows.some(r=>!(r.seconds>0)))return;
  const ranked=virtualStandings(st.virtualFormat,rows);
  const i=ranked.findIndex(r=>r.id===0);
  if(i<0||ranked.length<2||ranked.some(r=>!r.seconds))return;
  if(ranked!==rows){
    const recent=book.virtualResults??={};
    recent[st.virtualFormat]={position:i+1,seconds:ranked[i].seconds,points:ranked[i].points};
  }
  const rating=book.rating||1000;
  const expected=1/(1+10**((((st.strength||185)-185)*3+1000-rating)/400));
  const delta=Math.round(50*(1-i/(ranked.length-1)-expected));
  book.rating=clamp(rating+delta,500,2500);
  book.races=(book.races||0)+1;
  // Only a classified local finish updates the returning field. Bound
  // the effect to ±4.5% so previous races can't overwhelm the chosen level.
  if(rows.length===21){
    const form=Array(20).fill(0);
    for(const [rank,r] of rows.entries())if(r.id>0&&r.id<=20){
      const prev=book.form?.[r.id-1];
      form[r.id-1]=clamp(mix(Number.isFinite(prev)?prev:0,.045*(1-rank/10),.34),-.045,.045);
    }
    book.form=form;
  }
  book.wins=(book.wins||0)+Number(i===0);
  book.honours??=[];
  const award=title=>{if(!book.honours.includes(title))book.honours.push(title);};
  if(!i)award("Race winner");
  if(!i&&ranked!==rows)award({team:"Team trial winner",points:"Points winner",mountain:"Mountain winner"}[st.virtualFormat]);
  if(rows[0].id===0&&rows[1].seconds-a.finish<.1)award("Photo finish");
  for(const [key,name] of [["sprint","Sprint winner"],["kom","King of the mountain"]]){
    if(rows.filter(r=>r[key]>0).sort((a,b)=>a[key]-b[key])[0]?.id===0)award(name);
  }
  if(st.stage==null||a.key!==stages[st.stage]?.[0])return;
  const tour=book.tour??=[];
  if(tour.length!==st.stage)return;
  tour.push(rows);
  const {leaders,clubs}=standings(tour);
  for(const [key,r] of Object.entries(leaders))if(r?.id===0)award(jerseys[key][0]+" jersey");
  if(tour.length===stages.length){
    award("Grand Tour finisher");
    if(leaders.gc.id===0)award("Grand Tour champion");
    if(!clubs[0].id)award("Team trophy");
  }
}

// A regular's build, power and kit follow them across rides. Simulation
// values never enter live presence, results or the rider's sensor readings.
export const roadDensities={off:"Off",quiet:"Quiet",regular:"Regular",busy:"Busy"};
// Typical cruising watts, body mass, height, frame and preferred cadence.
// A lightweight climber can drop a stronger flat-road rider on a pass.
const roadProfiles=[
  ["Tourer",86,74,173,6,71],["Leisure",112,68,170,0,77],
  ["Endurance",145,77,183,6,82],["Gravel",172,73,178,4,81],
  ["Club",192,71,175,0,88],["Climber",220,56,165,2,92],
  ["Sprinter",246,83,185,1,87],["Rouleur",295,79,181,1,95]
];

function regularRider(slot,seconds){
  const profile=seconds==null?regular(slot):departure(slot,seconds);
  const index=profile.regularId;
  const [kind,base,kg,height,frame,rpm]=roadProfiles[profile.preference];
  const weight=kg+index%5-2;
  const cruise=Math.round(base*weight/kg*(1+.015*Math.sin(index*11))*(1+(profile.form||0)));
  const body=riderPhysics(weight,height,frame===1?"drops":"hoods",bikes[frame].mass,
    {frame,wheel:profile.outfit[5],ftp:Math.round(cruise*1.27)});
  return {...profile,kind,cruise,rpm,body,ambient:true,id:"regular:"+index};
}

function roadEffort(r,p,time){
  const phase=time+r.angle*20;
  const climb=clamp(p.grade/.065);
  const surge=r.kind==="Sprinter"&&Math.sin(phase*.058)>.965&&Math.abs(p.grade)<.025;
  if(p.grade<-.035&&r.speed>10)return 0;
  return r.cruise*(1+.045*Math.sin(phase*.13)+climb*(r.kind==="Climber"?.36:.12)+
    (surge?1.35:0));
}

// Starting speed and distant map traffic use the steady speed at this grade.
// Nearby bikes use the same 60 Hz tyre, braking, weather and gravity model as us.
function cruiseSpeed(r,p,watts){
  const drag=.59*r.body.cda,load=r.body.mass*9.81*(p.grade+.0045);
  let lo=0,hi=Math.min(26,p.limit);
  for(let i=0;i<8;i++){
    const v=(lo+hi)*.5;
    if((load+drag*v*v)*v>watts*.972)hi=v;
    else lo=v;
  }
  return (lo+hi)*.5;
}

function rideAlong(r,me,gap,p,dt){
  // Trade pulls on open straights. A stronger rider can still ride away.
  // Set a speed target and move out before crossing the other wheel.
  if(Math.abs(gap)>9){r.leading=gap>0;r.pull=0;}
  const alongside=Math.abs(gap)<7;
  if(alongside&&me.speed>3)r.pull+=dt;
  if(r.pull>40+r.angle*2&&Math.abs(p.bend)<.007&&left(r)>80&&!r.autoBraking){
    r.leading=!r.leading;r.pull=0;
  }
  const spacing=3.3+.1*me.speed;
  const delta=((r.leading?spacing:-spacing)-gap)*.38;
  const target=me.speed+clamp(delta,alongside?-1.45:-4,alongside?1.45:3);
  const error=target-r.speed;
  const {mass,cda}=r.body;
  const wind=r.speed+(r.headwind||0);
  const load=mass*9.81*(p.grade+.0045)+.59*cda*wind*Math.hypot(wind,r.crosswind||0)*(1-(r.draft||0));
  const force=load+mass*clamp(error*.86,-2,1.4);
  r.brake=target<=0&&r.speed<.2?1:force<0?clamp(-force/(mass*3)):false;
  // No towing, teleporting or overriding trainer control. A rider you
  // drop can only bridge back at their own sustainable pace and reserve.
  return clamp(force*Math.max(.7,r.speed)/.972,0,r.cruise*1.6);
}

export function roadRiders(me,density,seed=Math.random()*4294967296,epoch=Date.now()/1000,history){
  if(!Object.hasOwn(roadDensities,density)||density==="off"||me.tt||me.closedRoad||me.stage!=null)return null;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const pick=n=>Math.floor(random()*n);
  const level={quiet:1,regular:2,busy:3}[density],imported=me.edge===IMPORTED;
  let index=0,time=0,partner=null,near=[],nextFill=0;
  const all=[],retired=new Map(),visiting=pick(publicRoads.length),firstProfile=2+pick(3);
  const distance=r=>roadViewGap(me,r);
  const candidates=()=>near.filter(r=>r.dir===me.dir&&Math.abs(roadGap(me,r)??Infinity)<=100)
    .sort((a,b)=>Math.abs(distance(a))-Math.abs(distance(b)));
  function leave(){
    if(partner){partner.joined=false;partner.brake=false;partner=null;}
  }
  function join(id){
    const r=candidates().find(r=>r.id===id);
    if(!r)return false;
    leave();partner=r;r.joined=true;r.leading=roadGap(me,r)>=0;r.pull=0;
    return true;
  }
  function add(point,opposite,start=false,remote=false){
    const i=index++,preference=(firstProfile+i*5)%roadProfiles.length;
    // Choose a local regular of the desired ability, then a visitor if
    // their bike is already elsewhere on the map. Never clone a rider.
    let home=imported?(visiting+i)%publicRoads.length:publicRoads.findIndex(road=>road.id===point.edge);
    let identity,best=Infinity;
    for(let n=0;n<publicRoads.length;n++){
      const candidate=rosterShift(home+publicRoads.length*((home-preference)&7),epoch+time);
      // There are 31 home roads and eight abilities, with consecutive
      // districts rotating through those abilities on each roster pass.
      const available=retired.get(candidate)??0;
      if(available<best&&!all.some(r=>r.regularId===candidate)){
        identity=candidate;best=available;
        if(available<=time)break;
      }
      home=(home+1)%publicRoads.length;
    }
    if(identity==null)return;
    const r={...regularRider(identity&255,epoch+time),...point,dir:opposite?-point.dir:point.dir,remote,id:"road"+i,
      lane:opposite?2.3+.3*random():1.3+.65*random(),speed:0,ascent:0,metres:0};
    r.familiar=(history?.read(r).together||0)>0;
    const {kind,cruise,rpm}=r;
    // Keep some traffic on the main road. Other riders choose their own
    // branches, especially climbers heading for the hills. Preserve any
    // explicit turn required to reach us from the previous road.
    if(!imported&&r.pick==null&&!start){
      const options=fork(r).options;
      if(kind==="Climber")r.pick=1;
      else if(kind==="Tourer")r.pick=0;
      else if(random()<.45)r.pick=pick(options.length);
    }
    r.line=r.lane;
    const p=at(r);
    r.speed=start?Math.min(2,p.limit):cruiseSpeed(r,p,cruise);
    r.effort=roadEffort(r,p,time);r.cadence=r.effort?Math.min(rpm,r.speed*24):0;
    all.push(r);
  }
  // Walking backward by flipping the heading keeps chainage in bounds
  // even at the first metre of a route. An imported out-and-back has no
  // imaginary road behind its start or beyond its turnaround.
  function place(gap,opposite,start=false){
    if(imported&&roads[IMPORTED].source.loop&&Math.abs(gap)>=roads[IMPORTED].length/2)return;
    const sign=Math.sign(gap),point={edge:me.edge,name:me.name,s:me.s,dir:me.dir*sign,pick:sign>0?me.pick:null};
    if(imported&&!roads[IMPORTED].source.loop&&left(point)<Math.abs(gap))return;
    travel(point,Math.abs(gap));
    point.dir=me.dir;
    if(!imported&&point.edge!==me.edge&&(gap>0)===opposite)point.pick=Math.floor(me.edge/8);
    else if(opposite)point.pick=null;
    if(all.some(r=>r.edge===point.edge&&Math.abs(r.s-point.s)<7))return;
    add(point,opposite,start);
  }
  place(10,false,true);
  place(48+pick(14),true);
  place(-36,false);
  place(94,false);
  if(level>=2){
    place(130,true);place(-102,false);place(202,false);place(259,true);
  }
  if(level===3){
    place(-16,false);place(32,false);place(79,true);place(156,false);place(170,true);place(-190,false);
  }
  // The expanded map includes independent cyclists beyond the current
  // stretch of road. Approach one and they enter the same full simulation.
  if(!imported)for(const road of publicRoads){
    if(road.id===me.edge||level===1&&road.id%3)continue;
    add({edge:road.id,name:"free",s:road.length*(.15+.7*random()),dir:1,pick:null},random()<.5,false,true);
  }
  function updateNear(){
    const here=at(me);
    near=all.filter(r=>{
      const gap=distance(r);
      if(gap!=null)return Math.abs(gap)<280;
      // Keep the cyclist visible while their road peels away at a fork.
      const p=at(r);
      return Math.hypot(p.x-here.x,p.y-here.y,p.z-here.z)<180;
    });
  }
  function refill(){
    // Retire only distant local traffic. Keep independent routes on the
    // atlas and feed new encounters in beyond the camera's draw distance.
    let ahead=0,behind=0,incoming=0;
    for(let i=all.length-1;i>=0;i--){
      const r=all[i],gap=distance(r);
      if(gap==null||Math.abs(gap)>580){
        if(!r.remote&&!near.includes(r)){
          retired.set(r.regularId,time+300);
          all.splice(i,1);
        }
        continue;
      }
      if(r.dir!==me.dir){if(gap>0)incoming++;}
      else if(gap<0)behind++;
      else ahead++;
    }
    if(all.length>=(imported?20:publicRoads.length+24))return;
    if(incoming<2*level)place(320+pick(165),true);
    if(ahead<2*level)place(316+pick(183),false);
    if(behind<level)place(-315-pick(155),false);
  }
  updateNear();
  function step(dt,prior=me){
    if(!(dt>0&&dt<=5))return;
    time+=dt;
    for(const r of all){
      // The player has already advanced. Compare both wheels at the start
      // of this interval to avoid a frame-rate-dependent gap.
      const gap=r===partner?roadGap(prior,r):distance(r);
      if(r===partner&&(gap==null||Math.abs(gap)>125))leave();
      const p=at(r);
      if(!near.includes(r)){
        const target=cruiseSpeed(r,p,roadEffort(r,p,time)),old=r.speed;
        r.speed+=clamp(target-old,-2.8*dt,1.4*dt);
        travel(r,(old+r.speed)*.5*dt);
        continue;
      }
      r.brake=false;
      const response=reactionsOnRoad(r,prior||me,p,gap,dt,time);
      r.effort=r===partner?rideAlong(r,prior,gap,p,dt):roadEffort(r,p,time)*response;
      // Only a chosen partner adopts a pending fork. Everyone else keeps
      // riding their own route even if we turn away.
      if(r===partner&&prior.edge===r.edge){
        r.pick=prior.pick;r.name=prior.name;
      }
      const passing=gap!=null&&r.dir===me.dir&&Math.abs(gap+(r.speed-me.speed)*.75)<3;
      const exchanging=r===partner&&Math.abs(gap)<6&&r.leading!==(gap>0);
      const lane=me.lane??1.41;
      r.targetLane=(passing||exchanging)&&Math.abs(r.line-lane)<.85?(lane<2?lane+1:lane-1):r.line;
      const before=r.joules||0;
      r.metres+=advance(r,dt,{},r.body,r.effort,me.conditions,r===partner&&gap<0?[prior]:undefined);
      if(dt>1e-6)r.effort=Math.min(r.effort,(r.joules-before)/dt);
      r.cadence=r.effort>0&&!r.autoBraking?clamp(r.speed*24,0,r.rpm+4*Math.sin(time*.43+r.angle)):0;
    }
    if(partner&&Math.abs(roadGap(me,partner)??Infinity)>125)leave();
    updateNear();
    if(time>=nextFill){refill();nextFill=time+1;}
  }
  return {all,get nearby(){return near;},get partner(){return partner;},density,candidates,join,leave,step};
}

// Keep simulated traffic separate from the live roster. Friends sample the
// same timetable against server time. Joining changes local shelter and
// highlighting only, never what another device sees the club do.
export function livingRoads(me,density,{now,history,seed,epoch}={}){
  if(!Object.hasOwn(roadDensities,density)||density==="off"||me.tt||me.closedRoad||me.stage!=null)return null;
  const shared=!!now,solo=shared?null:roadRiders(me,density,seed,epoch,history);
  let peloton,singles=solo,time,near=[],visible=[],target=null,partner=null,pack=[];
  // This is a local instruction to take a turn, never a source of speed,
  // power or trainer resistance. Only time physically ahead of the line
  // counts. A pull is complete after a wheel has actually passed us.
  let rotation=null;
  const distance=r=>Math.abs(roadGap(me,r)??Infinity);
  const closest=(a,b)=>distance(a)-distance(b);
  const key=r=>r.club||r.id;
  // The group may have taken its turn while we can still choose ours.
  // Keep the invitation until we actually pass the junction. Airflow
  // still uses roadGap, so no draft can cross a different branch.
  function approach(r){
    const gap=roadGap(me,r);
    // An out-and-back reverses the line one wheel at a time. Keep an
    // already joined club within the usual 125 m along the road via the
    // endpoint. Opposing wheels still cannot offer a draft or a new join.
    if(r.club&&r.club===target&&me.edge===IMPORTED&&r.edge===IMPORTED&&
       r.dir!==me.dir&&!roads[IMPORTED].source.loop){
      const length=roads[IMPORTED].length;
      const ahead=left(me)+(length-left(r)),behind=left(r)+(length-left(me));
      return ahead<behind?ahead:-behind;
    }
    if(gap!=null||!r.club||r.dir!==me.dir||me.edge===IMPORTED||left(me)>125)return gap;
    if(fork(me).i!==r.edge%8)return null;
    return left(me)+roads[r.edge].length-left(r);
  }
  function exit(){
    if(!partner?.club||me.edge===IMPORTED)return null;
    const i=fork(me).i;
    for(const r of pack){
      if(r.edge===me.edge)return r.pick;
      if(r.edge%8===i)return Math.floor(r.edge/8);
    }
    return null;
  }
  const candidates=()=>singles?.nearby.filter(r=>distance(r)<=100).sort(closest)||[];
  function groups(){
    const list=new Map();
    for(const r of near){
      if(!r.club)continue;
      const other=list.get(r.club);
      const gap=Math.abs(roadViewGap(me,r)??Infinity);
      if(gap<=280&&(!other||gap<Math.abs(roadViewGap(me,other))))list.set(r.club,r);
    }
    return [...list.values()].sort((a,b)=>Math.abs(roadViewGap(me,a))-Math.abs(roadViewGap(me,b)));
  }
  function leave(){
    solo?.leave();
    for(const r of pack)r.joined=false;
    if(target)for(const r of peloton?.leaders||[])if(key(r)===target)r.joined=false;
    target=partner=rotation=null;pack=[];
  }
  function follow(){
    if(!target)return;
    const next=near.filter(r=>key(r)===target&&Math.abs(approach(r)??Infinity)<=125).sort(closest);
    if(!next.length){leave();return;}
    for(const r of pack)r.joined=false;
    pack=next;
    for(const r of pack)r.joined=true;
    partner=pack[0];
    for(const r of peloton?.leaders||[])if(key(r)===target)r.joined=true;
  }
  function join(id){
    const rider=near.find(r=>key(r)===id&&distance(r)<=100);
    if(!rider)return false;
    leave();
    if(!rider.club&&solo){
      if(!solo.join(id))return false;
      partner=solo.partner;pack=[partner];
    }else{
      target=id;follow();
    }
    if(partner.club)rotation={state:"wheel",seconds:0,pulls:0,elapsed:0,side:1};
    history?.meet(partner);
    return true;
  }
  function frontGap(){
    let gap=-Infinity;
    for(const r of pack)gap=Math.max(gap,roadGap(me,r)??-Infinity);
    return gap;
  }
  function turn(action,side=1){
    if(!rotation||!partner?.club)return false;
    const gap=frontGap(),a=rotation;
    if(action==="pull"&&a.state==="wheel"&&gap>=-14&&gap<=55){
      a.state="advance";a.seconds=0;
    }else if(action==="peel"&&a.state==="lead"&&gap<=-1&&gap>=-14){
      a.state="peel";a.side=side<0?-1:1;
    }else if(action==="wheel"&&a.state!=="lead"){
      a.state="wheel";
    }else return false;
    a.elapsed=0;
    a.pace=action==="pull"?.965:action==="peel"?1.07:1;
    return true;
  }
  function turns(dt){
    if(!rotation)return 1;
    const gap=frontGap(),a=rotation;
    a.elapsed+=dt;
    if(!Number.isFinite(gap)||gap< -14||gap>55){
      a.state="wheel";return 1;
    }
    if(a.state==="peel"){
      if(gap>=2){
        a.pulls++;a.state="drop";a.elapsed=0;
      }else if(a.elapsed>20)a.state="wheel";
      else return 1.07;
    }
    if(a.state==="drop"&&a.elapsed>15)a.state="wheel";
    if(a.state==="advance"&&gap<=-1){
      a.state="lead";a.elapsed=0;
    }
    if(a.state==="advance"){
      if(a.elapsed>60)a.state="wheel";
      else return .965;
    }
    if(a.state==="lead"){
      if(gap>1){a.state="advance";a.elapsed=0;}
      else if(gap<=-1&&me.speed>2){
        a.seconds+=dt;
        return 1+clamp((-gap-3)*.026,-.055,.08);
      }
    }
    return 1;
  }
  function update(){
    near=(singles?.nearby||[]).concat(peloton?.nearby||[]);
    if(target)follow();
    else if(solo&&!solo.partner&&partner)leave();
    // Do this once per recorder tick, before pursuit, skeletal animation
    // and WebGL worker copies. Keep extra approach distance beyond the
    // 145 m draw limit and use spatial proximity on parallel roads.
    const here=at(me),draw=[];
    for(const r of near){
      const p=at(r);
      if(shared||r.club)scheduledGesture(r,p,time);
      const d2=(p.x-here.x)**2+(p.y-here.y)**2+(p.z-here.z)**2;
      if(d2<185**2)draw.push({r,d2});
      // Count actual encounters rather than every pin on the world map.
      if(Math.abs(roadViewGap(me,r)??Infinity)<=24)history?.meet(r);
    }
    if(draw.length>44){
      draw.sort((a,b)=>a.d2-b.d2);
      draw.length=44;
    }
    visible=draw.map(item=>item.r);
  }
  function start(t){
    time=t;
    peloton=createPeloton(me,density,{shared,time});
    if(shared)singles=createRegulars(me,density,time,regularRider);
    update();
  }
  function step(dt,prior){
    if(!(dt>0&&dt<=5))return;
    if(shared){
      const server=now();
      // Wait for the first server timestamp. Slew through jitter, and
      // re-anchor after a suspended recorder instead of racing to catch up.
      if(time==null){if(Number.isFinite(server))start(server);return;}
      time+=dt;
      if(Number.isFinite(server)){
        const skew=server-time;
        time=Math.abs(skew)>2?server:time+clamp(skew,-dt*.06,dt*.06);
      }
      singles?.step(time);
    }else{
      time+=dt;solo.step(dt,prior);
    }
    peloton?.step(time,rotation?target:null,rotation?.pace);
    update();
    // Compare both wheels at tick end. At a 1 Hz recorder cadence a
    // stale front wheel could otherwise look a full bike length behind.
    if(rotation)rotation.pace=turns(dt);
  }
  const initial=shared?now():0;
  if(Number.isFinite(initial))start(initial);
  return {density,shared,step,join,leave,candidates,groups,approach,exit,turn,
    get rotation(){return rotation;},
    get partner(){return partner;},get shelter(){return pack;},
    get nearby(){return near;},get visible(){return visible;},get leaders(){return peloton?.leaders||[];},
    get all(){return (singles?.all||[]).concat(peloton?.all||[]);}};
}
