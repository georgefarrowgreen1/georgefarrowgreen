// Feel simulation. "Current" runs the real terrainLoad from ride-recorder.js;
// the trainer is modelled as a first-order actuator with a transport delay.
import {terrainLoad} from "../../../fitness/ride-recorder.js";
const g=9.81, m=84, Crr=.0045, eff=.972, air=1.225*Math.exp(-880/8500), cda=.007184*178**.725*75**.425*.174;
const mInert=m+(.068+.078)/.342**2;            // virtual mass incl. wheels
const mTrainer=84, cwTrainer=.34, mFly=22;      // trainer's own assumptions: rider mass, Cw, flywheel equivalent mass
const lag={delay:.35,tau:.7};                   // typical sim-mode actuator: BLE + motor response
const dt=.05, T=150;
// course: position (m) -> grade (fraction)
function grade(s){
  if(s<380)return .005;
  if(s<520)return .005+.04*Math.min(1,(s-380)/25);          // roller up 4%
  if(s<540)return .04-.07*((s-520)/20);                      // crest
  if(s<700)return -.03;                                      // roller down 3%
  if(s<760)return -.03+.12*((s-700)/60);                     // dip into a 9% wall
  return .09;
}
const draftAt=t=>t>14&&t<46?.3:0;                             // sit in a group for 32 s
const P=t=>t<46?260:t<120?300:320;                            // rider effort
function run(mode){
  let v=9.5,s=0,last=null,sent=0,actual=0,queue=[],rows=[],prevV=v,acc=0;
  for(let t=0;t<=T;t+=dt){
    const gr=grade(s),d=draftAt(t);
    const drag=.5*air*cda*v*v*(1-d), res=m*g*(Crr+gr)+drag;
    const drive=eff*P(t)/Math.max(v,.65);
    const a=(drive-res)/mInert; v=Math.max(0,v+a*dt); s+=v*dt; acc=a;
    // what a real bike asks of the legs at the wheel: resistance + the force to accelerate the mass
    const real=res+mInert*a;
    let felt;
    if(mode==="current"){
      if(!last||t*1000-last.time>=490){
        last=terrainLoad(last,t*1000,{grade:gr,ahead:k=>grade(s+v*k),strength:+process.env.STRENGTH||100,gear:6});
        queue.push([t+lag.delay,last.grade/100]);
      }
    }else{
      // proposed: send the whole virtual resistance as an equivalent grade, 4 Hz,
      // looking ahead by the trainer's measured latency, with inertia carried over
      if(!last||t-last>=.245){
        last=t; const look=lag.delay+.55*lag.tau, sa=s+v*look, ga=grade(sa);
        const va=Math.max(1,v+acc*look), dragA=.5*air*cda*va*va*(1-draftAt(t+look));
        const want=m*g*(Crr+ga)+dragA+(mInert-mFly)*acc;              // real force minus what the flywheel already gives
        const eq=(want-mTrainer*g*Crr-cwTrainer*va*va)/(mTrainer*g);
        queue.push([t+lag.delay,Math.max(-.08,Math.min(.2,eq))]);
      }
    }
    while(queue.length&&queue[0][0]<=t)sent=queue.shift()[1];
    actual+=(sent-actual)*(1-Math.exp(-dt/lag.tau));
    felt=mTrainer*g*(Crr+actual)+cwTrainer*v*v+mFly*a;
    rows.push({t:+t.toFixed(2),s,v:v*3.6,grade:gr*100,draft:d,real,felt});
  }
  return rows;
}
const out={current:run("current"),proposed:run("proposed")};
process.stdout.write(JSON.stringify(out));
