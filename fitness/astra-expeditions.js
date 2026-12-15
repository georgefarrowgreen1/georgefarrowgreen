// Summit runs use the same course slot as a personal road. Only the stable
// public course ID is shared. All distances are road metres, times in seconds.
import {at,advance,clamp,mix,travel,riderPhysics,airflow,roadGap,roads,plan,spawn,IMPORTED} from "./alpine-course.js";

export const summits=[
  ["Monte Astra",28400,.082,3240,22],
  ["Col de Lumière",21600,.074,2680,16],
  ["Stelara Pass",24800,.069,2450,28],
  ["Glacier Ridge",14200,.101,2890,12],
  ["Azure Heights",11600,.058,1180,8]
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
    const phase=t*Math.PI*turns;
    const heading=(1.08+.08*(index%3))*Math.tanh(Math.cos(phase)*3.6)+.15*Math.sin(t*4*Math.PI);
    const dy=step*grade*(1+.33*Math.sin(phase*2)+.19*Math.cos(12*Math.PI*t));
    const run=Math.sqrt(step*step-dy*dy);
    x+=Math.sin(heading)*run;z-=Math.cos(heading)*run;y+=dy;
    line.push([x,y,z]);
  }
  return {name,code,line,key,turns,peak,grade,kind:turns+" hairpins · "+peak.toLocaleString("en-GB")+" m"};
}

export const tours=[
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
export function beginAttempt(state){
  const key=courseKey(state),road=roads[state.edge];
  const summit=key.startsWith("summit");
  const valid=key!=="personal"&&key!=="free"&&state.dir===1&&state.s<.1;
  return {key,valid,edge:state.edge,roadStart:state.s<1&&state.dir===1,roads:[],peaks:[],
    length:valid?(summit?road.length:plan(key).length):0,seconds:0,trace:[[0,0]],target:road.climb};
}
export function trackAttempt(run,st,oldS,oldDir,dt,ds){
  if(!run||dt<=0)return;
  const road=roads[run.edge],finish=oldS+ds,changed=st.edge!==run.edge;
  if(run.roadStart&&oldDir===1&&road.gain>=100&&oldS<road.climb&&finish>=road.climb){
    const name=road.source?.key||road.id!==IMPORTED&&road.name;
    if(name&&!run.peaks.includes(name))run.peaks.push(name);
  }
  if(changed){
    if(run.roadStart&&oldDir===1&&!run.roads.includes(road.name))run.roads.push(road.name);
    run.roadStart=oldDir===1;run.edge=st.edge;
  }
  if(!run.valid||run.finish)return;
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
  if(a.finish){
    const best=book.records[a.key];
    if(!best||best.seconds>a.finish)book.records[a.key]={seconds:a.finish,trace:a.trace,when:now};
    const c=challenge(now);
    if(c.key===a.key)book.weeks[c.week]=a.key;
  }
  // Smooth the rider's typical sustainable W/kg for the adaptive partner.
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
export function field(st,watts,count=15){
  return names.slice(0,count).map((name,i)=>{
    const role=i%5,kg=[57,84,77,71,66][role]+i%3;
    const cp=watts*(.87+.036*(i%7));
    const b=travel({edge:st.edge,name:st.name,s:st.s,dir:st.dir,pick:st.pick,ascent:0,speed:st.speed},.6+i*.97);
    return {...b,id:"ai"+i,label:count===1?"Training partner":name+" · "+roles[role],role,
      kit:1+i%9,lane:[-.9,2.8,.18,-2.1,2.18][i%5],angle:i*2.4,
      body:riderPhysics(kg,171+2*(i%8),"drops",8,{ftp:cp}),metres:st.metres+.6+i*.97};
  });
}
export function raceStep(bunch,me,dt,conditions,length=0){
  const snapshot=[me,...bunch.map(r=>({...r}))];
  const t=me.seconds, lead=Math.max(...snapshot.map(r=>r.metres));
  for(let i=0;i<bunch.length;i++){
    const r=bunch[i],p=at(r),remaining=length?length-r.metres:Infinity;
    const {side,head}=airflow(r,p,conditions);
    const ahead=snapshot.filter(o=>o.id!==r.id&&o.edge===r.edge&&o.dir===r.dir&&o.metres>r.metres&&o.metres<r.metres+12)
      .sort((a,b)=>a.metres-b.metres);
    const wheel=ahead.find(o=>o.metres>r.metres+1.9);
    const turn=(Math.floor(t/27)+i)%8===0;
    const pulling=r.role===3&&remaining>450&&(turn||lead-r.metres<4);
    const sprint=remaining>0&&remaining<(r.role===1?390:190);
    const attack=r.role===4&&(t+17*i)%165<16&&t>24||r.role===0&&p.grade>.057;
    const waiting=lead-r.metres>20&&r.role===3;
    const chase=clamp((lead-r.metres-12)/95,-.04,.13);
    let intensity=sprint?1.95:attack?1.26:pulling?1.11:waiting?.79:.91+chase+.04*Math.sin(.13*t+i);
    if(!sprint&&p.grade<-.05&&r.speed>13)intensity=.12;
    if(bunch.length===1)intensity=clamp(1+(me.metres-r.metres)/25,.33,1.25);
    const echelon=side*2.2/Math.max(3,r.speed+head);
    let line=wheel&&!pulling&&!sprint?wheel.lane-echelon+.08*Math.sin(i):.68*(i%7-3);
    // Move out to pass, or ease off until a wheel is free.
    const blocked=x=>snapshot.some(o=>o.id!==r.id&&o.edge===r.edge&&Math.abs(o.s-r.s)<2.1&&Math.abs(o.lane-x)<.74);
    if(blocked(line)){
      const clear=[r.lane,r.lane-.86,r.lane+.86,r.lane-1.72,r.lane+1.72].find(x=>Math.abs(x)<=3.1&&!blocked(x));
      line=clear??r.lane;
      if(clear==null||ahead.some(o=>o.metres-r.metres<1.85&&Math.abs(o.lane-r.lane)<.68))intensity*=.34;
    }
    r.targetLane=clamp(line,-3.1,3.1);
    r.metres+=advance(r,dt,{},r.body,r.body.cp*intensity,conditions,snapshot.filter(o=>o.id!==r.id));
    if(r.metres>=length&&length&&!r.finish)r.finish=t;
  }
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
