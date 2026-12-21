// Astra rider and bicycle. Geometry, kit colours and the pedalling rig, in rider-local metres.
import {clamp,smooth,mix,TAU,PI,partChoices,rearTeeth} from "./alpine-course.js";
import {add,sub,mul,unit,cross,UP,WHITE,Mesh} from "./alpine-mesh.js";

const {sin,cos,sqrt,abs,floor,hypot,min,max,exp}=Math;
// Rider-local coordinates: across the bars, up, forward, in metres.
// Negative red encodes a kit, skin or helmet swatch in the rider shader.
// -2 carries bib coordinates, -3 is facial hair, -4 is the visor, -5 hair.
export const carbon=[.052,.062,.089],alloy=[.566,.612,.655],skin=[-1,1,0],paint=[-1,0,0],helmet=[-1,0,1];
export const kits=[[1,.256,.058],[.064,.718,.697],[.52,.32,.92],[.957,.742,.133],[.12,.502,1],[.956,.18,.366],
  [.124,.147,.205],[.84,.96,.14],[.891,.925,.994],[.031,.57,.853]];
const rgb=col=>"rgb("+col.map(v=>Math.round(v*255)).join(",")+")";
const swatches=kits.map(rgb);
export const kitColour=kit=>swatches[kit]||swatches[0];
// Measured skin is less saturated than paint: keep a little rose in the
// lighter tones so studio and low sun don't turn them orange.
export const complexions=[[.772,.527,.386],[.414,.239,.176],[.833,.629,.524],[.606,.372,.267],[.293,.164,.138],[.701,.484,.329]];
export const skinColour=tone=>rgb(complexions[tone]||complexions[0]);
export const between=(a,b,t)=>add(mul(a,1-t),mul(b,t));
// Metres. Matrices 0 and 1 are the spine and head, then six bones per
// side (upper arm, forearm, hand, thigh, shin, shoe), then the bidon.
// Reuse the same small palette for the cyclist, bike and their shadows.
export const across=[1,0,0];
function bone(out,i,p,x,y,z){
  const j=16*i;
  out[j]=x[0];out[j+1]=x[1];out[j+2]=x[2];
  out[j+4]=y[0];out[j+5]=y[1];out[j+6]=y[2];
  out[j+8]=z[0];out[j+9]=z[1];out[j+10]=z[2];
  out[j+12]=p[0];out[j+13]=p[1];out[j+14]=p[2];out[j+15]=1;
}
// Eight segments per visible rider. Write the axes directly into the
// palette to avoid temporary vectors. Y retains the stretch of the fitted
// limb, while X and Z scale with the rider's build.
export function limb(out,i,base,tip,invRest,build){
  const j=i*16;
  const x=(base[0]-tip[0])*invRest,y=(base[1]-tip[1])*invRest,z=(base[2]-tip[2])*invRest;
  // Z is perpendicular to the bike's lateral axis and the segment.
  const nx=across[1]*z-across[2]*y,ny=across[2]*x-across[0]*z,nz=across[0]*y-across[1]*x;
  const inv=1/(sqrt(nx*nx+ny*ny+nz*nz)||1),zx=nx*inv,zy=ny*inv,zz=nz*inv;
  const xx=y*zz-z*zy,xy=z*zx-x*zz,xz=x*zy-y*zx;
  const scale=1/(sqrt(xx*xx+xy*xy+xz*xz)||1);
  out[j]=xx*scale*build;out[j+1]=xy*scale*build;out[j+2]=xz*scale*build;
  out[j+4]=x;out[j+5]=y;out[j+6]=z;
  out[j+8]=zx*build;out[j+9]=zy*build;out[j+10]=zz*build;
  out[j+12]=base[0];out[j+13]=base[1];out[j+14]=base[2];out[j+15]=1;
}
// A rig is solved for every rider on every frame. Its vectors live here, in
// doubles, and are written in place: nothing is left for the collector. Each
// helper rounds exactly as the add(mul()) chain it replaces.
const rig=(()=>{
  const v=()=>new Float64Array(3);
  return {joint:v(),pelvis:v(),sideways:v(),ahead:v(),sy:v(),sz:v(),crossBody:v(),shoulderLine:v(),chest:v(),trunk:v(),
    depth:v(),face:v(),right:v(),fwd:v(),vertical:v(),front:v(),x:v(),up:v(),cheek:v(),axis:v(),flask:v(),glassX:v(),
    glassZ:v(),shoulder:v(),hand:v(),goal:v(),pole:v(),gripAxis:v(),palm:v(),side:v(),hip:v(),pedal:v(),bootY:v(),
    bootZ:v(),ankle:v(),options:{time:0,kit:0,tuck:0,look:0,steer:0,reduced:false,speed:0,parts:undefined,rider:undefined}};
})();
function set2(out,x,y){out[0]=x;out[1]=y;return out;}
function set3(out,x,y,z){out[0]=x;out[1]=y;out[2]=z;return out;}
// a·f + b·g
function blend3(out,a,f,b,g){
  out[0]=a[0]*f+b[0]*g;out[1]=a[1]*f+b[1]*g;out[2]=a[2]*f+b[2]*g;
  return out;
}
// p + (a·f + b·g)
function offset3(out,p,a,f,b,g){
  out[0]=p[0]+(a[0]*f+b[0]*g);out[1]=p[1]+(a[1]*f+b[1]*g);out[2]=p[2]+(a[2]*f+b[2]*g);
  return out;
}
function scale3(out,a,f){out[0]=a[0]*f;out[1]=a[1]*f;out[2]=a[2]*f;return out;}
function cross3(out,a,b){
  return set3(out,a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]);
}
function hinge(out,i,a,b,length,lower,pole,build){
  // The elbow or knee lies on the circle where the limb spheres meet.
  // Project its bend direction into that plane before solving both links.
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
  const l=max(.001,sqrt(dx*dx+dy*dy+dz*dz)),inv=1/l;
  const x=dx*inv,y=dy*inv,z=dz*inv;
  const nx=y*pole[2]-z*pole[1],ny=z*pole[0]-x*pole[2],nz=x*pole[1]-y*pole[0];
  const scale=1/(sqrt(nx*nx+ny*ny+nz*nz)||1),px=nx*scale,py=ny*scale,pz=nz*scale;
  const along=(length*length-lower*lower+l*l)/(2*l);
  const radius=sqrt(max(0,length*length-along*along));
  const joint=rig.joint;
  joint[0]=a[0]+(x*along+(py*z-pz*y)*radius);
  joint[1]=a[1]+(y*along+(pz*x-px*z)*radius);
  joint[2]=a[2]+(z*along+(px*y-py*x)*radius);
  limb(out,i,a,joint,1/.31,build);
  limb(out,i+1,joint,b,1/.29,build);
}
// Only five cassette stacks exist. Upload each profile once on change, not
// twelve separate uniforms for every rider and every pass through the pack.
export const cogProfiles=partChoices.cassettes.map(teeth=>new Float32Array(teeth));
// Trace a closed chain over the front ring, tension pulley, guide pulley
// and selected sprocket, in that order. Every pair of neighbouring arcs
// shares a tangent, including the reverse bend around the guide. Pack each
// centre and signed radius, then angle, sweep, start distance and span.
function wrapChain(out,radius,lateral,swing){
  const y=.325-radius;
  out[4]=out[8]=out[12]=lateral;
  out[5]=y-.065*cos(swing)-.066*sin(swing);
  out[6]=-.465+.066*cos(swing)-.065*sin(swing);
  out[7]=.021;out[9]=y;out[10]=-.465;out[11]=-.021;
  out[13]=.342;out[14]=-.428;out[15]=radius;
  for(let i=0;i<16;i+=4){
    const j=(i+4)%16;
    const dy=out[j+1]-out[i+1],dz=out[j+2]-out[i+2],dr=out[i+3]-out[j+3];
    const d2=dy*dy+dz*dz,dx=out[j]-out[i];
    out[16+j]=Math.atan2(dz,dy)-Math.acos(clamp(dr/sqrt(d2),-1,1));
    out[19+i]=sqrt(max(0,d2-dr*dr)+dx*dx);
  }
  let length=0;
  for(let i=0;i<16;i+=4){
    const sweep=(out[16+(i+4)%16]-out[16+i]+2*TAU)%TAU-(i===8?TAU:0);
    out[17+i]=sweep;out[18+i]=length;
    length+=out[i+3]*sweep+out[19+i];
  }
  return length;
}
export function chainPath(gear,parts,out=new Float32Array(32)){
  gear=clamp(gear,1,12);
  const big=rearTeeth(1,parts),teeth=rearTeeth(gear,parts);
  const lateral=.025+(gear-1)*.0033,base=big>36?-.26:-.13;
  out[0]=.056;out[1]=.277;out[2]=0;out[3]=(parts?.ring??48)*.0127/TAU;
  const target=wrapChain(out,big*.002,.025,base);
  if(gear===1)return out;
  // The sprung cage takes up slack. Two bounded Newton steps keep the
  // chain length constant even during a fractional shift across the stack.
  const drop=big-teeth;
  let swing=base+drop*(.062-.00037*drop);
  for(let pass=0;pass<2;pass++){
    const error=target-wrapChain(out,teeth*.002,lateral,swing);
    const slope=(sin(out[24])-sin(out[20]))*(out[10]-out[6])+
      (cos(out[20])-cos(out[24]))*(out[5]-out[9]);
    swing=clamp(swing+error/max(.03,slope),base,1.58);
  }
  wrapChain(out,teeth*.002,lateral,swing);
  return out;
}
// The trunk is not a straight tube. Measured from riders on the hoods: the
// pelvis sits steeply on the saddle, the thoracic spine rounds forward over
// 36 cm, then the neck extends back to lift the eyes to the road. Each entry
// is the arc length where a section ends and the angle it turns through.
// The mesh and the rig share this curve, so the shoulders, collar and head
// always sit on the same back.
const spine=[[.158,0],[.24,.5],[.56,-.15],[.66,-.5]];
export function spinePoint(s,offset=0){
  let y=min(s,0),z=0,a=0,from=0;
  for(const [end,turn] of spine){
    const length=min(s,end)-from;
    if(length<=0)break;
    const k=turn/(end-from);
    if(k){y+=(sin(a+k*length)-sin(a))/k;z+=(cos(a)-cos(a+k*length))/k;a+=k*length;}
    else{y+=length;}
    from=end;
  }
  if(s>from){y+=(s-from)*cos(a);z+=(s-from)*sin(a);}
  return [y-offset*sin(a),z+offset*cos(a),a];
}
// Rolled forward around the rib cage, as they are with weight on the hands.
const shoulderSet=.02;
// Where the neck and the shoulders leave the spine: the same two points for every rider.
const neckPost=spinePoint(.715,.022),shoulderPost=spinePoint(.5,shoulderSet);
function equipmentFit(style,frame,out,parts){
  const height=style.stature===1?-.043:style.stature===2?.048:0;
  const delta=(parts?.size??54)-54;
  out[0]=height+(style.saddle===1?-.02:style.saddle===2?.02:0);
  out[1]=(style.geometry===1?-.027:style.geometry===2?.026:0)+height*.34+delta*.003+((parts?.stem??100)-100)*.001;
  out[2]=style.bars===1?.9:style.bars===2?1.1:1;
  out[3]=(frame===6?.043:frame===4?.024:frame===3?-.025:0)+height*.44+delta*.006;
  return height;
}
const eventPhase=(clock,start,rise,hold)=>smooth((clock-start)/rise)*smooth((start+rise*2+hold-clock)/rise);
// Signal the end of a pull with two quick flicks on the requested side.
export function elbowCue(rider,frame=0,reduced=false){
  const phase=rider.gesturePhase;
  return !reduced&&rider.gesture==="peel"&&phase>0&&phase<1&&frame!==3?
    (rider.gestureSide===1?1:-1)*(eventPhase(phase,.06,.166,.032)+.78*eventPhase(phase,.47,.18,.045)):0;
}
const bottleOrigin=[0,.552,.12];
// Use the same coordinates for the studio and the moving rider. All arm
// targets live in the bar frame and cleats are always fixed to the crank.
export function cyclingRig(pose,style={},frame=0,{time=0,kit=0,tuck=0,look=pose.gaze||0,steer=0,reduced=false,speed=0,parts=style.parts,rider=pose}={},
  out=new Float32Array(15*16),cockpit=new Float32Array(4)){
  const height=equipmentFit(style,frame,cockpit,parts),seat=cockpit[0],reach=cockpit[1],width=cockpit[2],rise=cockpit[3];
  const {pelvis,sideways,ahead,sy,sz,crossBody,shoulderLine,chest,trunk,depth,face,right,fwd,vertical,front,x,up,cheek,
    axis,flask,glassX,glassZ,shoulder,hand,goal,pole,gripAxis,palm,side,hip,pedal,bootY,bootZ,ankle}=rig;
  const crank=(parts?.crank??172)*.001;
  const size=1+height*.85,build=style.build===1?.91:style.build===2?1.115:1;
  const {angle,stand,rpm,load=0,ventilation=load}=pose,drive=smooth(rpm/40);
  const fatigue=reduced?0:pose.fatigue||0;
  const clock=pose.routine??(time+kit*37.1)%164,signal=reduced?0:pose.signal||0;
  const brace=reduced?0:pose.brace||0;
  const idle=reduced||frame===3?0:pose.ease!=null?smooth(pose.ease):
    Number(speed>=3&&speed<=11.5&&!signal&&!brace&&!stand&&load<.64&&abs(look)<.095);
  const adjust=idle*eventPhase(clock,37,.72,.44),stretch=idle*eventPhase(clock,130,1.3,1.2);
  const greeting=reduced||frame===3?0:pose.greeting||0;
  // Rotate the bend plane without sliding the hand or stretching the arm.
  const peel=elbowCue(rider,frame,reduced);
  const turnBack=reduced?0:pose.checkShoulder||0;
  const shoulderCheck=mix(idle*(eventPhase(clock,54,.62,.32)-eventPhase(clock,111,.58,.38)),Math.sign(turnBack),abs(turnBack));
  const shift=(1-smooth(abs(tuck)/.06))*(reduced?0:clamp((pose.regrip||0)+idle*(eventPhase(clock,24,.54,.9)-eventPhase(clock,27,.54,.9)),-1,1));
  // Retrace exactly the same path on return. Fully grasp the grip recess
  // before lifting the bottle, including when a drink is cut short.
  const reachForBottle=reduced||frame===3?0:pose.bottle??idle*clamp(min(clock-79,84.8-clock)/2.1);
  const collect=smooth(reachForBottle/.42),drink=smooth((reachForBottle-.42)/.58);
  const check=idle*eventPhase(clock,15,.7,.69);
  const dip=collect*(1-drink);
  // Inhale a little faster than the release. Lift and expand the chest
  // together, keeping the same breathing phase as cold-air condensation.
  const breath=pose.breath??time*2.9+kit;
  const pulse=reduced?0:(sin(breath)+.13*sin(2*breath))*(.003+.011*ventilation)*(1-drink);
  // Keep the upper body quiet over the contact line. The frame rocks
  // under a standing rider, so the pelvis moves slightly against it.
  const sway=reduced?0:sin(angle)*drive*(.001-.023*stand)*(1+.08*fatigue);
  // On the way down, move back over the saddle before taking weight.
  // Bracing on the hoods opens the elbows and moves the hips back 12 mm.
  const riseFromSeat=smooth(stand);
  const lift=cos(angle*2)*drive*(.003+.007*stand)+.083*smooth(stand*1.14);
  pelvis[0]=sway;pelvis[1]=1.016+seat+lift;pelvis[2]=-.164+.145*riseFromSeat-.012*brace;
  const tt=frame===3?(1-stand):0;
  const pitch=.51-1.84*tuck+.095*(pose.tuck||0)*(1-stand)+.17*tt-.066*stretch-.059*abs(shift)-.048*abs(greeting)+
    .115*stand-.05*(frame===6?1:0)+fatigue*.067-pulse+.009*sin(angle*2)*drive-.056*brace;
  const lean=mix(pitch,.87,dip);
  // The shoulders counter the loaded hip. Rotate the entire rib cage
  // and solve both arms again so the rider never loses the grips.
  const roll=reduced?0:drive*sin(angle)*(.002+.005*stand+.002*load);
  const yaw=reduced?0:drive*cos(angle)*(.006+.009*stand);
  sideways[0]=cos(yaw);sideways[1]=0;sideways[2]=-sin(yaw);
  ahead[0]=sin(yaw);ahead[1]=0;ahead[2]=cos(yaw);
  blend3(sy,UP,cos(lean),ahead,sin(lean));
  blend3(sz,UP,-sin(lean),ahead,cos(lean));
  // Turn around the spine to look back. Rotating at the hips would pull
  // the rider off the contact line and stretch the opposite arm.
  blend3(crossBody,sideways,cos(roll),sy,-sin(roll));
  if(shoulderCheck){
    const c=cos(.21*shoulderCheck),s=sin(.21*shoulderCheck);
    blend3(shoulderLine,crossBody,c,sz,-s);
    blend3(chest,sz,c,crossBody,s);
  }else{
    scale3(shoulderLine,crossBody,1);scale3(chest,sz,1);
  }
  scale3(shoulderLine,shoulderLine,build);
  scale3(trunk,blend3(trunk,sy,cos(roll),sideways,sin(roll)),size);
  bone(out,0,pelvis,shoulderLine,trunk,scale3(depth,chest,build+pulse*2));
  offset3(face,pelvis,trunk,neckPost[0],chest,neckPost[1]*size);
  face[0]+=.045*shoulderCheck;face[1]+=0;face[2]+=-.027*abs(shoulderCheck);
  const glance=mix(.74*(pose.glance||0),Math.sign(greeting)*.5,abs(greeting));
  const heading=reduced?0:clamp(look+glance*(1-abs(shoulderCheck))+1.43*shoulderCheck,-1.48,1.48);
  const nod=.085+check*.32+fatigue*(.125-pulse*2.5)-drink*.205-.08*abs(shoulderCheck)+(reduced?0:pose.sight||0);
  right[0]=cos(heading);right[1]=0;right[2]=-sin(heading);
  fwd[0]=-right[2];fwd[1]=0;fwd[2]=right[0];
  blend3(vertical,UP,cos(nod),fwd,sin(nod));cross3(front,right,vertical);
  // Keep the eyes closer to the horizon while the bike banks underneath.
  const level=reduced?0:clamp(.38*(pose.lean||0),-.15,.15);
  blend3(x,right,cos(level),vertical,sin(level));
  blend3(up,vertical,cos(level),right,-sin(level));
  bone(out,1,face,x,up,front);
  offset3(cheek,face,front,.101,up,-.052);
  const tip=mix(-.71,1.95,smooth((drink-.16)/.84)),cant=.19*drink;
  axis[0]=-sin(cant)*sin(tip);axis[1]=cos(tip);axis[2]=-sin(tip)*cos(cant);
  // Lift the bottle away from its cage before tilting it to the mouth.
  const stay=1-drink;
  for(let k=0;k<3;k++)flask[k]=bottleOrigin[k]*stay+(cheek[k]-axis[k]*.11)*drink;
  const arc=sin(PI*drink);
  flask[0]+=.21*arc;
  flask[2]+=.08*arc;
  goal[0]=0;goal[1]=sin(tip);goal[2]=cos(tip);
  cross3(glassX,axis,goal);
  scale3(glassX,glassX,1/(sqrt(glassX[0]*glassX[0]+glassX[1]*glassX[1]+glassX[2]*glassX[2])||1));
  bone(out,14,flask,glassX,axis,cross3(glassZ,glassX,axis));
  for(let i=2,d=-1;i<=8;i+=6,d+=2){
    offset3(shoulder,pelvis,trunk,shoulderPost[0],chest,shoulderPost[1]*size);
    const set=d*.158;
    shoulder[0]+=shoulderLine[0]*set;shoulder[1]+=shoulderLine[1]*set;shoulder[2]+=shoulderLine[2]*set;
    // Unweight one wrist at a time, tracing the taped bend onto the
    // tops. Keep the selected drops and aero extensions undisturbed.
    const slide=max(0,d*shift),liftHand=4*slide*(1-slide);
    shoulder[1]-=.011*slide+(d>0?.03*dip:0);
    const drops=smooth(-tuck/.112)*(1-tt),tops=max(slide,smooth(tuck/.112))*(1-tt);
    const gripX=d*mix(width*(.201-.078*tops+.01*drops),.058,tt);
    // Keep the heel of the hand on the flat; let the drop grip travel
    // forward to cover the brake blade before it pivots under pressure.
    const gripZ=reach+mix(.60-.08*tops-(.048-.042*brace)*drops-.023*liftHand,.701,tt);
    hand[0]=cos(steer)*gripX+sin(steer)*(gripZ-.42);
    hand[1]=rise+mix(.89-.136*drops,.932,tt)+.016*liftHand;
    hand[2]=.42+cos(steer)*(gripZ-.42)-sin(steer)*gripX;
    if(d>0){
      if(adjust)blend3(hand,hand,1-adjust,offset3(goal,face,x,.108,front,.078),adjust);
      if(collect){
        goal[0]=flask[0]+axis[0]*.061;goal[1]=flask[1]+axis[1]*.061;goal[2]=flask[2]+axis[2]*.061;
        blend3(hand,hand,1-collect,goal,collect);
        hand[0]+=.115*sin(PI*collect);
      }
    }
    const wave=max(0,d*signal),lower=min(1,(pose.hazard||0)+(pose.slow||0));
    if(wave){
      goal[0]=shoulder[0]+d*(.58-.26*lower);goal[1]=shoulder[1]+(-.131-.42*lower);goal[2]=shoulder[2]+.035;
      blend3(hand,hand,1-wave,goal,wave);
    }
    // A friendly raised palm is deliberately distinct from a turn signal.
    // Keep the elbow bent and face the approaching cyclist with the wrist.
    const hello=max(0,d*greeting),beat=pose.salute||0;
    if(hello){
      goal[0]=shoulder[0]+d*(.251+.05*beat);goal[1]=shoulder[1]+(.118+.024*beat);goal[2]=shoulder[2]+.29;
      blend3(hand,hand,1-hello,goal,hello);
    }
    // As a hand rises above the shoulder, bend that elbow out and down
    // instead of folding the forearm across the chest.
    const raised=max(hello,d>0?max(adjust,drink):0);
    const flick=max(0,d*peel)*(1-max(raised,wave,slide,brace,stand));
    pole[0]=d*(.14+.23*stand+.28*wave+.5*raised+2.6*flick);pole[1]=-.75+.14*flick;pole[2]=-.82+.83*raised;
    hinge(out,i,shoulder,hand,.315*size,.311*size,pole,build);
    const twist=d*wave*1.46+tops*1.57*d+steer+d*hello*(.3+.2*beat);
    const wrist=hello*d*(1.48-.26*beat);
    gripAxis[0]=cos(twist)*cos(wrist);gripAxis[1]=sin(wrist);gripAxis[2]=-sin(twist)*cos(wrist);
    let flat=UP;
    if(d>0&&collect||hello){
      const pitch=hello?-hello*1.3:collect*(.82-.48*(tip+.71));
      const lift=sin(wrist)*cos(pitch);
      palm[0]=sin(twist)*sin(pitch)-cos(twist)*lift;palm[1]=cos(wrist)*cos(pitch);palm[2]=cos(twist)*sin(pitch)+sin(twist)*lift;
      flat=palm;
    }
    bone(out,i+2,hand,gripAxis,flat,cross3(side,gripAxis,flat));
    hip[0]=pelvis[0]+d*.083*build;hip[1]=pelvis[1]+0;hip[2]=pelvis[2]+0;
    pedal[0]=d*.103;pedal[1]=.277-crank*d*sin(angle);pedal[2]=crank*d*cos(angle);
    const toe=.3-.15*d*cos(angle)+.05*drive*d*sin(angle)+.1*stand;
    bootY[0]=0;bootY[1]=cos(toe);bootY[2]=sin(toe);
    bootZ[0]=0;bootZ[1]=-bootY[2];bootZ[2]=bootY[1];
    offset3(ankle,pedal,bootY,.087,bootZ,-.094);
    const leg=.442+.5*height;
    pole[0]=d*.062;pole[1]=0;pole[2]=1;
    hinge(out,i+3,hip,ankle,leg,leg,pole,build);
    bone(out,i+5,pedal,across,bootY,bootZ);
  }
  return out;
}

// A single set of slanted strokes in bike space. The same lettering follows
// the carbon layup around each rim and the flat faces of the down tube.
// Share vertex/index buffers across the pack and skip the distant model.
function bikeDecals(m){
  if(m.low)return;
  const strokes=[
    // Each cross-section is left x, right x, height in cap units.
    [[0,.29,0],[.34,.59,1]],[[.68,.97,0],[.4,.63,1]],[[.19,.76,.18],[.22,.72,.4]],
    [[1,1.61,0],[1,1.61,.23]],
    [[1.58,1.74,.02],[1.55,1.87,.2],[1.55,1.87,.34],[1.26,1.71,.56],[1.26,1.26,.63]],
    [[1.16,1.64,.45],[1,1.3,.63],[1,1.3,.82],[1.16,1.33,1]],
    [[1.23,1.84,.77],[1.23,1.84,1]],
    [[1.93,2.81,.76],[1.93,2.81,1]],[[2.22,2.52,0],[2.22,2.52,.79]],
    [[2.9,3.19,0],[2.9,3.19,1]],[[3.15,3.63,.77],[3.15,3.63,1]],
    [[3.5,3.67,.38],[3.51,3.81,.55],[3.51,3.81,.83],[3.5,3.63,1]],
    [[3.14,3.6,.37],[3.14,3.6,.59]],[[3.53,3.86,0],[3.24,3.56,.45]]
  ];
  for(const leg of strokes.slice(0,3))strokes.push(leg.map(([a,b,y])=>[a+3.91,b+3.91,y]));
  function stamp(side,part,point){
    for(const stroke of strokes){
      let i=0;
      for(const [a,b,y] of stroke){
        const k=m.data.length/12;
        for(const x of [a,b]){
          const [h,z,u,v]=point(side*(x-2.44+.19*(y-.5)),y-.5);
          m.data.push(side*(part===54?.0337:.0151),h,z,side,0,0,.97,.99,1,u,v,part);
        }
        if(i++)m.index.push(k-2,k-1,k,k,k-1,k+1);
      }
    }
  }
  for(const d of [-1,1]){
    stamp(d,54,(x,y)=>{
      const t=.501+x*.095,h=.277+t*.467,z=t*.401;
      return [h+y*.03,z-y*.035,h,z];
    });
    for(const axle of [-.428,.582])for(let i=0;i<3;i++){
      stamp(d,55,(x,y)=>{
        const a=i*TAU/3+x*.082,r=.287+y*.041;
        return [.342+r*cos(a),axle+r*sin(a),axle,0];
      });
    }
  }
}

// Uniform cubic B-spline through the control cage. Clamp the end knots
// on open sweeps so the bar ends, bearings and axles stay put.
function loft(rows,steps,closed=false){
  if(steps===1)return rows;
  const out=[],n=rows.length;
  const at=i=>rows[closed?(i+n)%n:clamp(i,0,n-1)];
  for(let i=closed?0:-1;i<n;i++){
    const a=at(i-1),b=at(i),c=at(i+1),d=at(i+2);
    for(let j=0;j<steps;j++){
      const t=j/steps,u=1-t;
      out.push(a.map((x,k)=>(x*u*u*u+b[k]*(4-6*t*t+3*t*t*t)
        +c[k]*(4-6*u*u+3*u*u*u)+d[k]*t*t*t)/6));
    }
  }
  if(!closed)out.push(rows[n-1]);
  return out;
}

// The front triangle is one closed skin, including its inner return.
// Each row pairs the outside and inside silhouettes (forward, height in
// mm), half-width and profile adjustment. The junctions keep their bearing
// widths while the straights get shallower on light frames.
function frameShell(m){
  const loop=loft([
    // Bottom bracket and down tube
    [-39,263, 20,401,39,0],[-18,235, 26,393,40,0],[22,235, 33,391,39,0],
    [60,277, 42,394,36,.09],[111,336, 58,415,33,.48],
    [162,395, 92,455,33,.72],[238,484, 168,544,33,.72],
    [314,573, 244,633,33,.72],[365,632, 295,692,33,.72],
    // Fork crown, head tube and headset
    [401,674, 333,739,34,.28],[415,685, 340,747,34,0],
    [448,697, 347,756,34,0],[480,708, 351,763,34,0],
    [483,710, 352,766,34,0],[481,717, 351,769,34,0],
    [469,751, 350,773,32,0],[444,822, 347,774,28,0],
    [438,830, 338,775,26,0],
    [390,822, 323,775,24,.14],[345,813, 301,775,20,.32],
    // Taper into the seat cluster, then turn down inside the rear tyre
    [228,801, 225,770,17,.68],[48,787, 48,755,16,.72],
    [-83,777, -69,746,17,.58],[-132,775, -97,738,18,.12],
    [-177,779, -111,723,19,0],[-188,772, -108,707,19,0],
    [-169,687, -88,658,19,.54],[-139,582, -50,568,20,.64],
    [-86,464, -2,464,23,.62],[-67,380, 9,430,30,.25],
    [-52,300, 15,410,35,0]
  ],m.low?1:m.ride?2:4,true);
  // Rounded shoulders carry the highlight around the blade. The centre
  // band is nearly flat so transfers stay flush across the paint finishes.
  const half=m.low?[[0,1],[1,.66],[1,-.66],[0,-1]]:
    m.ride?[[0,1],[.76,.927],[1,.54],[1,0],[1,-.54],[.76,-.927],[0,-1]]:
    [[0,1],[.45,.985],[.76,.927],[.94,.792],[1,.54],[1,0],
      [1,-.54],[.94,-.792],[.76,-.927],[.45,-.985],[0,-1]];
  const ring=half.concat(half.slice(1,-1).reverse().map(([x,t])=>[-x,t]));
  const rows=loop.map(([z,h,u,v,w])=>ring.map(([x,t])=>{
    // Reduce the bevel over the headset seat so the fork can meet it
    // squarely across its full width, including the outboard faces.
    const seat=smooth((z-380)/45)*smooth((744-h)/42)*(1.-.76*smooth((z-449)/33))*smooth(t/.45);
    const f=mix(t,1-(1-t)*.24,seat);
    return [x*w*.001,(h+v+f*(h-v))*.0005,(z+u+f*(z-u))*.0005];
  }));
  const base=m.data.length/12,count=ring.length,n=rows.length;
  for(let i=0;i<n;i++){
    const [z,h,u,v,,scale]=loop[i];
    for(let j=0;j<count;j++){
      const p=rows[i][j],a=(i+1)%n,b=(j+1)%count;
      const along=sub(rows[a][j],rows[(i+n-1)%n][j]);
      const around=sub(rows[i][b],rows[i][(j+count-1)%count]);
      const normal=unit(cross(around,along));
      const dy=(p[1]-(h+v)*.0005)*scale,dz=(p[2]-(z+u)*.0005)*scale;
      m.data.push(p[0],p[1]-.35*dy,p[2]-.35*dz,...normal,...paint,p[1]-1.35*dy,p[2]-1.35*dz,53);
      const k=base+i*count,l=base+a*count;
      m.index.push(k+j,k+b,l+j,k+b,l+b,l+j);
    }
  }
}

// Revolve the tyre and rim around their axle in one strip. The shoulder
// and tread share vertices all the way around, including the last span.
function wheelShell(m,z,dark,rubber){
  const sidewall=[.113,.102,.091];
  const half=m.low?[[0,345,0,1,rubber],[14,329,1,0,dark],[12,294,.72,-.68,carbon,1]]:
    [[0,345,0,1,rubber],[8,343,.58,.82,rubber],[13,338,.92,.38,rubber],
      [14,333,1,0,sidewall],[14,329,1,0,sidewall],[14.3,327,1,.09,dark],
      [14.6,316,1,.015,dark],[14.2,302,.995,-.095,dark,1],
      [12.5,297,.8,-.6,carbon,1],[8,294,.36,-.93,carbon,1],[0,293,0,-1,carbon,1]];
  const section=half.concat(half.slice(1,m.low?undefined:-1).reverse().map(([x,r,n,v,c,f])=>[-x,r,-n,v,c,f]));
  const count=section.length,n=m.low?24:m.ride?64:96,start=m.data.length/12;
  for(let i=0;i<n;i++){
    const h=cos(TAU*i/n),l=sin(TAU*i/n),base=start+i*count,next=start+((i+1)%n)*count;
    for(let j=0;j<count;j++){
      const [x,r,nx,ny,c,edge=0]=section[j];
      m.data.push(x*.001,.342+r*.001*h,z+r*.001*l,nx,ny*h,ny*l,...c,z,edge,8);
      const k=(j+1)%count;
      m.index.push(base+j,next+j,next+k,base+j,next+k,base+k);
    }
  }
}

// In the chase camera the small radii of fillets, fasteners and saddle
// rails project to a few pixels. Budget fewer intermediate rings there
// without switching off the drivetrain, decals or bar contact surfaces.
export function bikeGeometry(low=false,ride=false){
  const m=new Mesh(true,low);
  m.ride=ride;
  bicycle(m);
  bikeDecals(m);
  return m;
}

// Both blades flare around the tyre, then meet on a common plane normal
// to the steerer. Near the crown, hold the outer profile steady as the
// inner faces converge, rather than pushing the legs through the headset.
function forkBlades(m){
  // Centre height, inside and outside half-widths, chord half-length,
  // fore/aft offset. All dimensions in mm, measured in fork space.
  const stations=loft([
    [342,33,56,14,6],[361,31,55,15,4],[421,29,52,18,-1],
    [558,25,46,25,-2],[635,22,40,30,-1],[656,20,37,32,0],
    [670,14,35,33,0],[677,7,34.5,34,0],[680,0,34.2,34.5,0],
    [686,0,34,34.6,0],[695,0,33.9,34.9,0],[709,0,32,34.4,-.5]
  ],m.low?1:2);
  const count=m.low?8:m.ride?12:24,angle=TAU/count;
  for(const d of [-1,1]){
    const strips=stations.map(([height,inside,outside,depth,offset])=>{
      const z=450+(697-height)*.354+offset;
      const join=smooth((height-641)/42);
      return Array.from({length:count},(_,j)=>{
        const a=j*angle;
        const chord=Math.sign(sin(a))*abs(sin(a))**(.8-.34*join);
        const x=mix((1+cos(a))*.5,max(0,cos(a)),join);
        const width=mix(inside,outside,x**(.75-.28*join));
        return [d*width*.001,(height+chord*depth*.334)*.001,(z+chord*depth*.943)*.001];
      });
    });
    for(let i=0;i<strips.length;i++){
      const base=m.data.length/12,last=strips.length-1;
      for(let j=0;j<count;j++){
        const next=(j+1)%count;
        const around=sub(strips[i][next],strips[i][(j+count-1)%count]);
        const axis=sub(strips[min(i+1,last)][j],strips[max(0,i-1)][j]);
        const n=unit(mul(cross(axis,around),d));
        m.pack(strips[i][j],n,paint,0,0,60);
        const k=base+j,l=base+next;
        if(i)m.index.push(k-count,l-count,l,k-count,l,k);
        if(!i&&j>=2)m.index.push(base,k-1,k);
      }
    }
  }
}

function bicycle(m) {
  const rear=[0,.342,-.428],front=[0,.342,.582],bb=[0,.277,0];
  const tube=(a,b,r,color=paint)=>m.tube(a,b,r,r,color,6);
  const dark=[.031,.036,.051],rubber=[.026,.027,.038],spoke=[.064,.067,.076];
  let first=0;
  const group=(kind,x=0,y=0)=>{
    for(let i=first;i<m.data.length;i+=12){m.data[i+9]=x;m.data[i+10]=y;m.data[i+11]=kind;}
    first=m.data.length;
  };
  // Flat aero faces meet on radiused shoulders. Tangents follow the
  // centreline through each section. The shader varies the depth of the
  // frame profile without changing bearing, axle or lettering positions.
  const corners=m.low?[[1,1],[-1,1],[-1,-1],[1,-1]]:
    [[1,.69],[.93,.91],[.58,1],[-.58,1],[-.93,.91],[-1,.69],
      [-1,-.69],[-.93,-.91],[-.58,-1],[.58,-1],[.93,-.91],[1,-.69]];
  const foil=(path,c=paint,part=53,side=across)=>{
    if(!m.low&&path.length>2){
      path=loft(path.map(([p,w,r])=>[...p,w,r]),m.ride?2:3).map(([x,y,z,w,r])=>[[x,y,z],w,r]);
    }
    const count=corners.length;
    for(let i=0;i<path.length;i++){
      const [p,w,r]=path[i],before=path[max(0,i-1)],after=path[min(path.length-1,i+1)];
      const delta=sub(after[0],before[0]),axis=unit(delta);
      const normal=unit(cross(side,axis)),span=cross(axis,normal);
      const k=m.data.length/12;
      for(let j=0;j<count;j++){
        const [x,y]=corners[j],u=add(p,add(mul(span,x*w),mul(normal,y*r)));
        const dx=abs(y)===1&&!m.low?0:x,dy=abs(x)===1&&!m.low?0:y;
        const slope=(dx*x*(after[1]-before[1])+dy*y*(after[2]-before[2]))/hypot(...delta);
        const n=unit(sub(add(mul(span,dx),mul(normal,dy)),mul(axis,slope)));
        m.pack(u,n,c,p[1],p[2],part);
        if(i){
          const a=k+j,b=k+(j+1)%count;
          m.index.push(a-count,b-count,b,a-count,b,a);
        }
      }
      if(i===0||i===path.length-1){
        for(let j=2;j<count;j++)m.index.push(k,k+j-1,k+j);
      }
    }
    first=m.data.length;
  };
  for(const [,h,z] of [rear,front]){
    wheelShell(m,z,dark,rubber);
    first=m.data.length;
    const sides=48;
    const p=(j,r,x=0)=>[x,h+r*cos(j*TAU/sides),z+r*sin(j*TAU/sides)];
    if(!m.low)for(let i=0;i<sides;i++){
      if(i%2===0){
        const x=i%4?.03:-.03;
        m.tube(p(i+(i%8<4?6:-6),.019,x),p(i,.314),.0012,.001,spoke,3);
      }
      m.quad(p(i,.079,-.037),p(i+1,.079,-.037),p(i+1,.065,-.037),p(i,.065,-.037),alloy,[-1,0,0]);
      if(i%8===0)m.tube(p(i,0,-.037),p(i+2,.068,-.037),.004,.004,alloy,3);
    }
    tube([-.049,h,z],[.049,h,z],.014,alloy);
    if(!m.low){
      for(const d of [-1,1]){
        tube([.024*d,h,z],[.031*d,h,z],.024,carbon);
        m.tube([.031*d,h,z],[.035*d,h,z],.024,.011,alloy,10);
      }
      tube(p(3,.269),p(3,.298),.0023,alloy);
    }
    group(8,z);
    if(!m.low){
      m.ball([-.043,h+.062,z-.036],[.019,.031,.021],carbon,7);
      tube([-.044,h+.044,z-.043],[-.044,h+.082,z-.027],.008,alloy);
      group(0);
    }
  }
  for(const d of [-1,1]){
    const back=add(rear,[d*.046,0,0]);
    // The through-axle seats in a rounded dropout on each blade.
    for(const [,h,z] of [rear,front]){
      m.ball([d*.045,h,z],[.013,.018,.017],paint,10);
      m.ball([d*.056,h,z],[.004,.011,.011],dark,9);
      m.ball([d*.06,h,z],[.002,.004,.004],alloy,6);
    }
    group(0);
    foil([[back,.008,.011],[[d*.038,.53,-.261],.007,.012],
      [[d*.034,.586,-.209],.008,.012],[[d*.025,.613,-.174],.009,.014],
      [[d*.007,.646,-.134],.01,.017],[[d*.004,.684,-.137],.009,.013]]);
    foil([[back,.009,.013],[[d*.054,.309,-.21],.011,.014],[[d*.032,.289,-.062],.012,.019],[[d*.014,.277,0],.019,.025]]);
  }
  forkBlades(m);
  frameShell(m);
  first=m.data.length;
  tube([-.044,.277,0],[.044,.277,0],.037);
  group(0);
  // Exposed D-shaped carbon post and a thin, short-nose race saddle.
  // The tapered seal stays with the frame when the rider raises the post.
  foil([[[0,.751,-.15],.013,.019],[[0,.786,-.16],.014,.021],
    [[0,.889,-.192],.013,.019],[[0,.906,-.197],.015,.02],
    [[0,.913,-.2],.019,.023],[[0,.922,-.202],.02,.021]],dark,50);
  foil([[[0,.77,-.157],.016,.023],[[0,.775,-.158],.019,.027],
    [[0,.779,-.159],.019,.026],[[0,.784,-.16],.015,.023],
    [[0,.786,-.161],.014,.021]],carbon,0);
  // A continuous shell with a flared tail, shallow scoop, flat nose and
  // recessed centre. Dimensions in mm are fore/aft position, top height,
  // half-width, cushion thickness and channel depth. The recess fades out
  // at both ends, so there is no seam between the two supporting pads.
  const seat=loft([
    [-305,956,6,3,0],[-303,957,34,10,1],[-296,961,58,16,5],
    [-279,962,71,23,10],[-252,957,73,26,14],[-222,952,64,23,14],
    [-199,951,46,20,12],[-177,952,31,18,9],[-148,954,23,17,6],
    [-108,954,21,16,4],[-89,954,20,16,1],[-78,953,16,13,0],
    [-73,950,9,8,0],[-72,947,3,2,0]
  ],m.low||m.ride?1:2);
  const shape=m.low?[[0,1,0],[1,.78,0],[1,.16,0],[0,0,0]]:
    [[0,1,1],[.16,1,1],[.31,1,.29],[.46,1,0],[.73,.95,0],
      [.95,.77,0],[1,.54,0],[1,.34,0],[.86,.16,0],[.56,.02,0],[0,0,0]];
  const profile=loft(shape.concat(shape.slice(1,-1).reverse().map(([x,y,v])=>[-x,y,v])),m.low||m.ride?1:2,true);
  const shell=seat.map(([z,h,w,r,depth])=>profile.map(([x,y,v])=>
    [x*w*.001,(h-r*(1-y)-v*depth)*.001,z*.001]));
  const start=m.data.length/12,around=profile.length;
  for(let i=0;i<shell.length;i++)for(let j=0;j<around;j++){
    const prev=(j+around-1)%around,next=(j+1)%around;
    const length=sub(shell[min(i+1,shell.length-1)][j],shell[max(0,i-1)][j]);
    const breadth=sub(shell[i][next],shell[i][prev]);
    const n=unit(cross(length,breadth));
    m.pack(shell[i][j],n,dark,0,0,58);
    const k=start+i*around+j,l=start+i*around+next;
    if(i)m.index.push(k-around,k,l,l,l-around,k-around);
    if((!i||i===shell.length-1)&&j>=2)m.index.push(k-j,k-1,k);
  }
  first=m.data.length;
  if(!m.low){
    for(const d of [-1,1]){
      foil([[[d*.041,.943,-.276],.003,.003],[[d*.037,.926,-.264],.003,.003],
        [[d*.024,.917,-.246],.003,.003],[[d*.015,.917,-.226],.003,.003],
        [[d*.014,.917,-.163],.003,.003],[[d*.013,.922,-.133],.003,.003],
        [[d*.012,.945,-.119],.003,.003]],carbon,50);
      m.ball([d*.02,.915,-.2],[.002,.004,.004],[.19,.204,.226],7);
      group(50);
    }
  }
  tube([0,.874,-.19],[0,.874,-.228],.011,carbon);
  m.ball([0,.874,-.233],[.022,.012,.009],[1,.024,.006]);
  group(50);
  // One-piece stem and bar. Each station describes the leading and
  // trailing edges of the wing, flowing around the steerer in plan view.
  const halfWing=[[0,.391,.546,.015],[.011,.393,.546,.015],
    [.016,.4,.546,.014],[.018,.433,.546,.013],[.02,.472,.546,.012],
    [.026,.489,.545,.011],[.05,.495,.545,.01],[.105,.498,.543,.009],
    [.136,.499,.542,.01],[.145,.502,.54,.012]];
  const wing=loft(halfWing.slice(1).reverse().map(([x,...p])=>[-x,...p]).concat(halfWing),m.low?1:m.ride?2:3);
  const section=m.low?6:m.ride?10:16,base=m.data.length/12;
  const foilPoint=(i,j)=>{
    const [x,tail,nose,r]=wing[i],a=j*TAU/section;
    return [x,.869+r*sin(a)*(1+.31*cos(a)**2),mix(tail,nose,.5-.5*cos(a))];
  };
  const graphite=[.085,.092,.108];
  for(let i=0;i<wing.length;i++)for(let j=0;j<section;j++){
    const across=sub(foilPoint(min(i+1,wing.length-1),j),foilPoint(max(0,i-1),j));
    const depth=sub(foilPoint(i,j+1),foilPoint(i,j-1));
    m.pack(foilPoint(i,j),unit(cross(depth,across)),graphite,0,0,51);
    if(i){
      const k=base+i*section+j,l=base+i*section+(j+1)%section;
      m.index.push(k-section,l-section,l,k-section,l,k);
    }
  }
  first=m.data.length;
  // The top cap and its recessed hex bolt sit flush with the stem.
  m.tube([0,.809,.42],[0,.866,.414],.023,.018,dark,m.ride?12:24);
  if(!m.low){
    m.tube([0,.819,.419],[0,.833,.418],.024,.023,graphite,24);
    m.tube([0,.833,.418],[0,.837,.417],.023,.02,carbon,24);
    m.tube([0,.841,.417],[0,.88,.414],.021,.019,graphite,24);
    m.tube([0,.88,.414],[0,.882,.414],.019,.018,carbon,24);
    m.ball([0,.881,.414],[.018,.002,.018],graphite,m.ride?8:20);
    m.ball([0,.883,.414],[.004,.001,.004],dark,6);
    for(const y of [.853,.868]){
      const z=.395-(y-.853)*.09;
      m.ball([0,y,z],[.006,.006,.004],carbon,10);
      m.ball([0,y,z-.004],[.003,.003,.001],dark,6);
    }
  }
  group(59);
  for(const d of [-1,1]){
    // Transport an oval section around the taped shoulder, then a round
    // section through the hook. Unwrap the tape along actual arc length.
    const count=m.low?6:m.ride?10:14;
    const path=loft([[.131,.869,.52,.012,.023],[.149,.868,.52,.013,.022],
      [.176,.865,.52,.015,.016],[.196,.862,.533,.015,.015],
      [.201,.863,.557,.015,.015],[.201,.867,.586,.015,.015],
      [.202,.861,.613,.015,.015],[.203,.843,.631,.015,.015],
      [.205,.814,.636,.015,.015],[.208,.789,.631,.015,.015],
      [.21,.768,.612,.015,.015],[.212,.755,.581,.015,.015],
      [.213,.75,.54,.015,.015],[.214,.746,.499,.015,.015],
      [.214,.746,.494,.014,.014],[.214,.746,.492,.011,.011]],m.low?1:m.ride?2:3);
    let length=0,up=UP;
    for(let i=0;i<path.length;i++){
      const p=path[i],prev=path[max(0,i-1)],next=path[min(i+1,path.length-1)];
      const axis=unit(sub(next,prev)),out=unit(cross(axis,up));
      up=cross(out,axis);
      const k=m.data.length/12;
      length+=hypot(...sub(p,prev));
      for(let j=0;j<=count;j++){
        const a=j*TAU/count;
        const pos=add(p,add(mul(up,p[3]*cos(a)),mul(out,p[4]*sin(a))));
        const n=unit(add(mul(up,cos(a)/p[3]),mul(out,sin(a)/p[4])));
        const colour=i>=path.length-2?dark:[.128,.124,.142];
        m.data.push(d*pos[0],pos[1],pos[2],d*n[0],n[1],n[2],...colour,length/.015+j/count,0,56);
        if(i&&j){
          const t=k+j,s=t-count-1;
          m.index.push(s-1,s,t,s-1,t,t-1);
        }
      }
      if(i===path.length-1)for(let j=2;j<count;j++)m.index.push(k,k+j-1,k+j);
    }
    first=m.data.length;
    // Textured rubber ramps into the palm, with an inward-canted hood,
    // a separate recessed shift paddle and a curved carbon brake blade.
    foil([[[d*.201,.864,.543],.012,.012],[[d*.201,.865,.566],.017,.017],
      [[d*.201,.873,.602],.02,.02],[[d*.199,.884,.626],.02,.021],
      [[d*.195,.902,.638],.019,.02],[[d*.192,.913,.64],.017,.017],
      [[d*.191,.92,.64],.009,.01],[[d*.191,.921,.64],.004,.005]],[.123,.121,.136],57);
    const leverStart=first;
    foil([[[d*.198,.897,.647],.012,.008],[[d*.2,.876,.655],.011,.008],
      [[d*.201,.854,.665],.009,.006],[[d*.204,.827,.673],.008,.005],
      [[d*.207,.794,.676],.008,.005],[[d*.209,.773,.678],.008,.005],
      [[d*.21,.759,.687],.007,.004],[[d*.21,.757,.686],.004,.003]],carbon,51);
    if(!m.low){
      foil([[[d*.2,.844,.666],.006,.004],[[d*.201,.823,.664],.006,.005],
        [[d*.202,.813,.654],.009,.005],[[d*.205,.797,.657],.011,.007],
        [[d*.206,.776,.666],.009,.005],[[d*.206,.773,.667],.006,.003]],graphite,51);
    }
    // The hinge stays put. Only the blade and shift paddle rotate.
    for(let j=leverStart+9;j<first;j+=12)m.data[j]=-1;
    if(!m.low){
      m.ball([d*.203,.884,.647],[.013,.012,.01],carbon,8);
      tube([d*.212,.884,.647],[d*.216,.884,.647],.003,alloy);
    }
    group(51);
  }
  if(!m.low){
    // Out-front computer on a short mount, pitched back towards the eyes.
    foil([[[0,.863,.521],.012,.006],[[0,.865,.554],.008,.005],
      [[0,.87,.584],.014,.006]],dark,51);
    foil([[[0,.877,.548],.019,.005],[[0,.879,.553],.027,.008],
      [[0,.889,.615],.027,.008],[[0,.89,.62],.019,.005]],graphite,51);
    const stripe=(x1,z1,x2,z2,c)=>{
      const p=(x,z)=>[x,.888+(z-.553)*.16,z];
      m.quad(p(x1,z1),p(x1,z2),p(x2,z2),p(x2,z1),c,UP);
    };
    stripe(-.021,.556,.021,.612,[.039,.109,.132]);
    for(const x of [-.017,-.005,.007]){
      const p=[x,.89+(x+.017)*.12,.562+(x+.017)*.7];
      tube(p,add(p,[.009,.001,.006]),.0017,[.29,.85,.77]);
    }
    tube([-.015,.897,.599],[.015,.897,.599],.001,alloy);
  }
  group(51);
  if(!m.low)for(const d of [-1,1]){
    foil([[[.058*d,.875,.514],.015,.015],[[.058*d,.89,.539],.013,.014],
      [[.058*d,.898,.669],.013,.013],[[.058*d,.909,.691],.013,.014],
      [[.058*d,.953,.719],.014,.014],[[.058*d,.961,.722],.012,.012]],carbon,52);
    m.ball([.085*d,.889,.493],[.041,.018,.055],carbon,8);
    group(52);
  }
  // The crank axle, pedals and chainring are part of the bike, even in
  // the workshop with the athlete hidden. Both pedals follow the same
  // spindle origins as the rig and stay level under the cleats.
  for(const d of [-1,1]){
    if(m.low)m.tube([d*.071,.277,0],[d*.071,.277,d*.172],.016,.011,carbon);
    else foil([[[d*.071,.277,0],.009,.018],[[d*.072,.277,d*.026],.009,.017],
      [[d*.074,.277,d*.125],.007,.011],[[d*.074,.277,d*.166],.007,.013],
      [[d*.074,.277,d*.177],.005,.01]],dark,35);
    tube([d*.071,.277,d*.172],[d*.105,.277,d*.172],.007,alloy);
    m.ball([d*.103,.277,d*.172],[.025,.008,.009],carbon,6);
    group(35,.277);
  }
  // Revolve a section about a spindle. Reuse centreline vertices across
  // adjacent faces, including the root of each tooth on the cassette.
  const revolve=(y,z,sides,profile)=>{
    const base=m.data.length/12,n=profile.length;
    for(let i=0;i<sides;i++){
      const a=TAU*i/sides,h=cos(a),l=sin(a);
      for(let j=0;j<n;j++){
        const [x,r,nx,nr,c,teeth=0]=profile[j],radius=r-(i%2)*teeth;
        m.data.push(x,y+radius*h,z+radius*l,nx,nr*h,nr*l,...c,0,0,0);
        if(j){
          const k=base+i*n+j,b=base+((i+1)%sides)*n+j;
          m.index.push(k-1,b-1,b,k-1,b,k);
        }
      }
    }
  };
  tube([-.071,.277,0],[.071,.277,0],.018,carbon);
  for(const d of [-1,1])m.ball([d*.071,.277,0],[.009,.019,.019],dark,7);
  if(!m.low){
    // The carbon shell sits just proud of the spider. Two shallow steps
    // catch side light without turning the whole disc into polished metal.
    revolve(.277,0,m.ride?24:48,[[.05,.014,-1,0,dark],[.05,.09,-1,0,dark],
      [.052,.093,0,1,rubber],[.059,.093,0,1,alloy],[.061,.092,.8,.6,alloy],
      [.061,.09,1,0,alloy],[.061,.089,1,0,dark],[.061,.083,1,0,dark],[.062,.081,.8,.6,carbon],
      [.062,.079,1,0,dark],[.062,.028,1,0,dark],[.061,.026,.8,-.6,carbon],
      [.061,.017,1,0,dark]]);
    for(let i=0;i<4;i++){
      const a=(i+.5)*TAU/4;
      m.ball([.062,.277+.064*sin(a),.064*cos(a)],[.001,.003,.003],[.22,.24,.27],6);
    }
    m.ball([.08,.277,0],[.002,.007,.007],carbon,7);
    m.ball([.081,.277,0],[.002,.004,.004],alloy,6);
  }
  revolve(.277,0,m.low?16:m.ride?32:96,[[.056,.097,1,0,alloy,m.ride?0:.0025],[.056,m.low?.014:.088,1,0,dark]]);
  group(35);
  if(m.low){
    tube([.049,.277,0],[.051,.342,-.428],.017,carbon);
    return;
  }
  // The conical carrier under the twelve sprockets closes the gaps when
  // viewed from behind. Their 3.3 mm spacing follows the shift shader.
  m.tube([.025,.342,-.428],[.062,.342,-.428],.06,.016,carbon,20);
  for(let k=0;k<12;k++){
    const x=.025+k*.0033,r=.068-.004*k;
    revolve(.342,-.428,m.ride?20:68-4*k,[[x-.001,r-.002,0,1,carbon],
      [x,r,.8,.6,alloy,m.ride?0:.0025],[x+.001,r-.009,1,0,k%2?alloy:[.28,.31,.35]]]);
  }
  group(37);
  // Indexed chain strip. Arc parameters replace independent cylinders
  // whose gaps and texture discontinuities used to show during shifts.
  for(const [i,count] of [26,12,7,22,0].entries()){
    for(let j=0;j<=count;j++){
      const k=m.data.length/12;
      for(let side=0;side<6;side++){
        const a=side*TAU/6;
        m.data.push(.0032*cos(a),.0036*sin(a),0,cos(a),sin(a),0,.76,.79,.81,i,j/(count||1),36);
        const u=k+side,v=k+(side+1)%6;
        if(i||j)m.index.push(u-6,v-6,u,u,v-6,v);
      }
    }
  }
  first=m.data.length;
  // A fixed hanger and chainstay guard, with a separate sprung cage.
  foil([[[.05,.333,-.378],.011,.015],[[.053,.322,-.30],.012,.018],
    [[.054,.31,-.219],.013,.018],[[.049,.303,-.165],.013,.018]],rubber,0);
  tube([.062,.342,-.428],[.064,.309,-.453],.011,dark);
  m.ball([.065,.309,-.453],[.015,.016,.017],dark,7);
  group(0);
  m.tube([.065,.309,-.453],[.034,.257,-.465],.013,.018,carbon,8);
  m.ball([.031,.266,-.464],[.015,.024,.028],dark,8);
  for(const x of [.018,.032])m.tube([x,.192,-.399],[x,.257,-.465],.008,.011,dark,6);
  for(const [y,z] of [[.192,-.399],[.257,-.465]]){
    m.tube([.02,y,z],[.03,y,z],.021,.021,dark,16);
    revolve(y,z,16,[[.031,.021,1,0,carbon],[.031,.005,1,0,rubber]]);
    m.ball([.035,y,z],[.005,.005,.005],alloy,6);
  }
  group(38);
  // Twin aero bidons. The seat tube bottle remains on the frame and
  // the forward one pivots with the rider's hand at the same cap height.
  for(const d of [-1,1]){
    const a=[d*.032,.506,.092],b=[d*.032,.568,.145];
    tube([0,.438,.136],a,.005,dark);tube(a,b,.005,carbon);
    tube(b,[0,.536,.219],.005,dark);
    tube([0,.523,-.073],[d*.032,.544,-.007],.005,dark);
    tube([d*.032,.544,-.007],[d*.032,.606,-.023],.005,carbon);
  }
  tube([0,.574,-.074],[0,.574,-.037],.013,dark);
  group(0);
  const bottle=(position,part)=>{
    // An oval bidon with a grip recess and a low push cap. The centre of
    // its base and the drinking contact are the original hand targets.
    const outline=[[-.092,.022,.026],[-.089,.027,.031],[-.08,.03,.035],
      [.034,.031,.04],[.046,.029,.037],[.054,.026,.033],[.063,.026,.033],
      [.068,.029,.036],[.079,.029,.035],[.08,.027,.034],[.083,.027,.034],
      [.085,.029,.035],[.092,.029,.035],[.097,.026,.032],[.101,.011,.013],
      [.106,.01,.011],[.11,.009,.01]];
    const sides=16,axis=unit(sub(position(.11),position(-.092))),depth=cross(across,axis);
    for(let i=0;i<outline.length;i++){
      const [t,w,r]=outline[i],p=position(t),k=m.data.length/12;
      const before=outline[max(0,i-1)],after=outline[min(outline.length-1,i+1)];
      const slope=(after[1]-before[1])/(after[0]-before[0]);
      const col=i<9?dark:i<=10?rubber:i<15?carbon:dark;
      for(let j=0;j<sides;j++){
        const h=cos(TAU*j/sides),l=sin(TAU*j/sides);
        const n=unit(sub(add(mul(across,h),mul(depth,l*w/r)),mul(axis,slope)));
        m.pack(add(p,add(mul(across,h*w),mul(depth,l*r))),n,col);
        if(i){
          const a=k+j,b=k+(j+1)%sides;
          m.index.push(a-sides,b-sides,b,a-sides,b,a);
        }
      }
      if(!i||i===outline.length-1)for(let j=2;j<sides;j++)m.index.push(k,k+j-1,k+j);
    }
    group(part);
  };
  bottle(t=>[0,.58+t,-.018-.246*t],0);
  bottle(t=>[0,t,0],39);
}

// Fit smooth elliptical sections through the anatomical landmarks. Preserve
// cuffs and seams by interpolating dimensions, never palette identifiers.
// A monotone tangent prevents overshoot at narrow wrists and ankles.
function contour(m,rows,sections=12,shape){
  const count=m.low?7:max(16,sections);
  if(m.low)rows=rows.filter((row,j)=>j===0||j===rows.length-1||abs(row[0]-rows[j-1][0])>.018);
  const tangent=(j,k)=>{
    const slope=i=>(rows[i][k]-rows[i-1][k])/(rows[i][0]-rows[i-1][0]);
    if(j===0)return slope(1);
    if(j===rows.length-1)return slope(j);
    const a=slope(j),b=slope(j+1);
    return a*b<=0?0:2*a*b/(a+b);
  };
  const rings=[];
  for(let i=0;i<rows.length;i++){
    const b=rows[i],a=rows[i-1];
    if(!m.low&&i&&abs(b[0]-a[0])>.019){
      const mid=[1,2,3].map(k=>(a[k]+b[k])*.5+(b[0]-a[0])*(tangent(i-1,k)-tangent(i,k))*.125);
      rings.push([.5*(a[0]+b[0]),...mid,b[4]]);
    }
    rings.push(b);
  }
  // Sculpt before computing normals, so a grazing highlight crosses a
  // tendon or a panel without showing a join to an overlapping mesh.
  const points=rings.map(([y,w,r,z])=>Array.from({length:count},(_,k)=>{
    const x=cos(k*TAU/count),f=sin(k*TAU/count),p=[x*w,y,z+f*r];
    if(shape)shape(p,x,f,-y);
    return p;
  }));
  function section(i,col){
    const base=m.data.length/12;
    const before=max(0,i-1),after=min(i+1,rings.length-1);
    for(let k=0;k<count;k++){
      const around=sub(points[i][(k+1)%count],points[i][(k+count-1)%count]);
      const along=sub(points[after][k],points[before][k]);
      const n=unit(cross(along,around));
      m.pack(points[i][k],mul(n,Math.sign(along[1])),col);
    }
    return base;
  }
  let prev;
  for(let i=1;i<rings.length;i++){
    const colour=rings[i][4];
    if(prev===undefined||colour!==rings[i-1][4])prev=section(i-1,colour);
    const next=section(i,colour);
    for(let k=0;k<count;k++){
      const l=(k+1)%count;
      m.index.push(prev+k,next+k,next+l,prev+k,next+l,prev+l);
    }
    prev=next;
  }
}
export function riderGeometry(low=false,ride=false){
  const m=new Mesh(true,low);
  const shorts=[.067,.077,.111],piping=[.19,.21,.24],sole=[.037,.043,.057];
  const shoe=[-1,0,2],visor=[-4,0,0],hair=[-5,0,0];
  let start=0;
  const attach=(joint,option=0)=>{
    for(let i=start;i<m.data.length;i+=12){
      m.data[i+9]=joint;
      if(option)m.data[i+10]=option;
    }
    start=m.data.length;
  };
  const stitch=(a,b,r,col)=>m.tube(a,b,r,r,col,4);
  // The chamois sits on the nose of the saddle. The lumbar curve eases
  // into a wider rib cage, then rounds into the two shoulder sockets.
  const torso=[
    // The rear panel runs under tension from the hem to the saddle.
    // Its depth follows a straight bias until it wraps under the sit bones.
    [-.093,.033,.035,.004],[-.073,.103,.067,-.004,shorts],
    [-.037,.135,.091,-.002,shorts],[.016,.146,.101,-.001,shorts],
    [.072,.147,.109,-.003,shorts],[.116,.143,.114,-.006,shorts],
    [.158,.138,.119,-.009,shorts],[.165,.138,.12,-.009,carbon],
    [.172,.141,.121,-.01,paint],[.185,.141,.12,-.011,paint],
    [.199,.14,.119,-.012,paint],[.242,.135,.114,-.017,paint],
    [.29,.139,.115,-.025,paint],[.34,.15,.12,-.033,paint],
    [.394,.167,.126,-.035,paint],[.441,.183,.12,-.028,paint],
    [.481,.193,.111,-.018,paint],[.51,.19,.101,-.017,paint],
    [.534,.169,.087,-.021,paint],[.551,.127,.073,-.027,paint],
    [.562,.083,.066,-.033,paint],[.571,.076,.063,-.036,carbon]
  ];
  // Bend the whole trunk along the shared spine. The bib panel below the
  // first arc stays flat and taut. Around the shoulder sockets the sides of
  // the rib cage roll forward, leaving the upper back broad and round.
  const roll=(y,side)=>shoulderSet*smooth((y-.34)/.1)*smooth((.565-y)/.035)*abs(side)**1.6;
  const curl=p=>{
    const [y,z]=spinePoint(p[1],p[2]);
    p[1]=y;p[2]=z;
    return p;
  };
  contour(m,torso,28,(p,x)=>{p[2]+=roll(p[1],x);curl(p);});
  if(!m.low){
    // Lay the pockets and race number directly on the curved back.
    const panel=(j,t,proud=.003)=>{
      const [y,w,r,z]=torso[j];
      const a=spinePoint(y)[2],c=cos(a),e=sin(a),n=[sin(t),0,-cos(t)];
      return [curl([(w+proud)*sin(t),y,z-(r+proud)*cos(t)+roll(y,sin(t))]),unit([n[0],-n[2]*e,n[2]*c])];
    };
    for(let i=0;i<14;i++)for(let j=12;j<15;j++){
      const v=(k,l)=>m.vertex(...panel(l,(k/14-.5)*1.18,.005),[-2,k/14,(torso[l][0]-.29)/.151]);
      v(i,j);v(i+1,j);v(i+1,j+1);v(i,j);v(i+1,j+1);v(i,j+1);
    }
    const seam=(a,b,width,colour)=>stitch(a[0],b[0],width,colour);
    // Three darted pockets, reflective pull tab, raglan panels and zipper.
    for(const k of [-3,-1,1,3])for(let j=9;j<12;j++)
      seam(panel(j,k*.318),panel(j+1,k*.318),.0014,piping);
    for(let j=9;j<12;j++)seam(panel(j,0,.004),panel(j+1,0,.004),.003,[.41,.46,.5]);
    for(let k=-12;k<12;k++){
      seam(panel(12,k*.08,.004),panel(12,(k+1)*.08,.004),.0024,carbon);
    }
    for(let j=8;j<21;j++)seam(panel(j,PI),panel(j+1,PI),.0019,carbon);
    for(const d of [-1,1]){
      for(let j=14;j<20;j++){
        const angle=l=>d*(1.46-.176*(l-14));
        seam(panel(j,angle(j)),panel(j+1,angle(j+1)),.0017,piping);
      }
    }
  }
  contour(m,[[.527,.077,.065,-.026],[.569,.07,.064,-.03,skin],
    [.617,.057,.059,-.022,skin],[.665,.055,.056,-.016,skin],[.71,.054,.053,-.012,skin]],16,curl);
  attach(0);

  // Head rotates as a unit, including helmet, eyewear, hair and straps.
  // Profiles in millimetres. Shared normals follow each section in both
  // directions, including across the wrap seam behind the head.
  const patch=(rows,cols,sample,wrap=false,reverse=false)=>{
    const grid=Array.from({length:rows+1},(_,i)=>Array.from({length:cols+1},(_,j)=>sample(i,j)));
    const first=m.data.length/12,stride=cols+1;
    for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
      const [p,col]=grid[i][j];
      const u=sub(grid[i][j<cols?j+1:wrap?1:cols][0],grid[i][j?j-1:wrap?cols-1:0][0]);
      const v=sub(grid[min(rows,i+1)][j][0],grid[max(0,i-1)][j][0]);
      m.pack(mul(p,.001),unit(reverse?cross(v,u):cross(u,v)),col);
      if(i&&j){
        const b=first+stride*i+j,a=b-stride;
        if(reverse)m.index.push(a-1,b-1,a,a,b-1,b);
        else m.index.push(a-1,a,b-1,a,b,b-1);
      }
    }
  };
  // Chin, jaw, lips, nose, cheekbones and temple share one continuous skin.
  const face=[
    [-106,8,55,35],[-103,27,74,10],[-95,43,83,-18],[-84,52,85,-29],
    [-72,58,85,-41],[-61,63,89,-53],[-52,66,92,-60],[-43,69,91,-67,6],
    [-37,71,91,-71,19],[-31,73,91,-77,24],[-24,75,91,-84,19],
    [-12,77,92,-93,13],[2,78,92,-99,7],[28,78,94,-99],[69,67,72,-90]
  ];
  const headSteps=m.low?12:ride?24:48;
  const cheek=([y,w,front,back,nose=0],a)=>{
    const x=w*sin(a),z=mix(back,front,.5+.5*cos(a));
    const side=abs(x);
    // Narrow nasal bridge, wider alae, malar plane and a slight hollow
    // below the cheekbone. Keep the jaw and chin in a single surface.
    const rise=nose*exp(-.5*(x/(y< -30?9.8:7.5))**2)+
      5*exp(-((side-37)**2+(y+26)**2)/620)-3.1*exp(-((side-38)**2+(y+57)**2)/430)+
      3.9*exp(-((side-12)**2+(y+39)**2)/44)-2.5*exp(-(x*x+(y+68)**2)/130);
    const jaw=1-.068*smooth((-y-51)/44)*(1-abs(cos(a)));
    return [x*jaw,y,z+max(0,cos(a))*rise];
  };
  const rings=m.low?[0,2,5,9,11,13,14]:face.map((_,i)=>i);
  patch(rings.length-1,headSteps,(i,j)=>{
    const t=2*j/headSteps-1;
    const p=cheek(face[rings[i]],PI*t*abs(t)**.55);
    const [x,y,z]=p;
    if(m.low||z<35)return [p,skin];
    const shade=.4*exp(-((abs(x)-9)**2+(y+43)**2)/16)+.24*exp(-((abs(x)-20)**2+(y+55)**2)/30);
    const flush=.069*exp(-((abs(x)-37)**2+(y+31)**2)/400);
    return [p,[-1,1-shade,flush]];
  },true);
  if(!m.low){
    patch(4,12,(i,j)=>{
      const u=j/6-1,v=1-.93*u*u;
      return [[u*21,-55-u*u+v*[5+2*sin(6*u)**2,2,0,-3,-6][i],90-4*u*u+[0,6,4,6,0][i]*v],
        [-1,[.93,.84,.39,.93,.84][i],.17]];
    },false,true);
    // Drape facial hair over the chin and up the sides of the jaw.
    patch(7,28,(i,j)=>{
      const a=(j/14-1)*1.64;
      const line=4.2+3.4*smooth((abs(a)-.26)/1.13);
      const row=i/7*line,k=floor(row);
      const point=between(cheek(face[k],a),cheek(face[k+1],a),row-k);
      point[1]-=3*(1-i/7);point[2]+=3*cos(a);point[0]+=4*sin(a);
      return [point,[-3,0,0]];
    });
  }
  // The hairline follows the occiput and tapers under the retention band.
  const locks=(curly,n)=>patch(5,n,(i,j)=>{
    const t=(2*j/n-1)*1.48,f=i/5;
    const ripple=sin(23*t+4*f)+.5*cos(11*t-8*f);
    const r=1-.10*(1-f)**3+(curly?.099:.022)*ripple*(1-f);
    return [[(curly?86:81)*r*sin(t),-67+38*t*t/2+113*f+(curly?8:3)*ripple,-8-(curly?113:103)*r*cos(t)],hair];
  },false,true);
  locks(false,m.low?9:28);
  // A continuous swept shell. Cut the air channels into the crown and
  // taper them into solid bridges at the forehead and the trailing edge.
  const length=m.low?9:ride?18:22,panels=m.low?5:7,pitch=m.low?4:ride?6:8;
  patch(length,panels*pitch,(i,j)=>{
    const s=PI*(i/length-.5)*.992,t=sin(s),r=cos(s);
    const side=abs(2*j/(panels*pitch)-1);
    const bridge=smooth((abs(t+.56-side*.46)-.11)/.16);
    const open=bridge*smooth((t+.981-.082*side)/.092)*smooth((.99-side*.41-t)/.19)*smooth((1-side)*8);
    const centre=j/pitch;
    const edge=abs(centre-Math.round(centre));
    const cut=(edge<=1/pitch+.001?1:0)*open;
    const spread=centre-Math.round(centre);
    const u=j/(pitch*panels)-.5-spread*.45*(1-edge*2)/panels;
    const a=u*(3.13+.12*t);
    const w=(102-8*t-5*cut)*r;
    return [[w*sin(a),25+12*t+(119-6*cut)*r*cos(a),-22+139*t-4*t*cut],
      cut>.45?sole:helmet];
  },false,true);
  // Low rim, foam liner and rear adjuster.
  patch(3,m.low?14:48,(i,j)=>{
    const a=TAU*j/(m.low?14:48),r=[.72,.92,1,.96][i];
    return [[(102-8*cos(a))*r*sin(a),[5,11,23,38][i]+12*cos(a),-22+139*r*cos(a)],i<2?carbon:helmet];
  },true);
  const lens=(t,v)=>[93*sin(t),mix(-26+19*smooth(1-abs(t)*4)+22*(abs(t)/1.27)**4,23-6*t*t,v),114*cos(t)+v*2];
  const slices=m.low?8:20;
  patch(2,slices,(i,j)=>[lens((2*j/slices-1)*1.27,i/2),visor]);
  if(!m.low){
    for(let j=-10;j<10;j++)stitch(mul(lens(j*.127,1),.001),mul(lens((j+1)*.127,1),.001),.0026,carbon);
    for(const d of [-1,1]){
      patch(4,12,(i,j)=>{
        const a=j*TAU/12,r=[.05,.54,.75,1,.86][i];
        return [[d*[80,84,90,86,71][i],-14+26*r*cos(a),-9+15*r*sin(a)-5*r*cos(a)],[-1,i<2?.77:1,.066]];
      },true,d>0);
      const strap=[d*.072,-.054,.004];
      stitch([d*.086,.032,-.061],strap,.0039,carbon);
      stitch([d*.089,.022,.039],strap,.0039,carbon);
      stitch(strap,[d*.059,-.081,.002],.0038,carbon);
      stitch([d*.059,-.081,.002],[d*.024,-.099,.006],.0038,carbon);
      stitch([d*.024,-.099,.006],[0,-.099,.006],.0038,carbon);
      stitch([d*.081,.010,-.032],[d*.089,.010,.04],.0046,carbon);
    }
    m.tube([0,-.004,-.113],[0,-.004,-.151],.015,.013,carbon,10);
    m.ball([0,-.004,-.15],[.013,.013,.004],carbon,8);
  }
  attach(1);
  if(!m.low){
    locks(true,39);
    attach(1,1);
    const tail=[[-8,-95,28],[-18,-113,21],[-24,-126,20],[-36,-142,27],[-67,-158,25],[-82,-201,18],[-98,-230,7],[-105,-245,2]];
    patch(tail.length-1,15,(i,j)=>{
      const [y,z,w]=tail[i],a=j*TAU/15,r=w*(1+.08*cos(6*a+i));
      return [[r*sin(a),y,z+r*.71*cos(a)],i===2?carbon:hair];
    },true,true);
    attach(1,2);
  }
  for(let i=2,d=-1;i<9;i+=6,d+=2){
    // Each pair of profiles overlaps around the solved pivot. Extend
    // the triceps past the back of the elbow into the forearm taper.
    contour(m,[
      [.062,.006,.007,0],[.05,.033,.037,0,paint],[.03,.05,.055,0,paint],
      [.003,.057,.063,0,paint],[-.039,.056,.061,-.001,paint],
      [-.088,.052,.058,-.002,paint],[-.123,.049,.055,.001,paint],
      [-.164,.046,.052,.003,paint],[-.175,.046,.051,.004,carbon],
      [-.181,.045,.05,.004,WHITE],[-.201,.043,.048,.004,skin],
      [-.229,.04,.044,.003,skin],[-.261,.036,.039,.001,skin],
      [-.288,.033,.035,-.001,skin],[-.307,.032,.033,-.003,skin],
      [-.323,.029,.029,-.004,skin],[-.336,.021,.02,-.004,skin],
      [-.342,.008,.009,-.004,skin]
    ],16,(p,x,f,t)=>{
      // The triceps falls away into the olecranon. Flatten the inner
      // sleeve where it meets the rib cage and retain a narrow elbow.
      const inner=max(0,-d*x),taper=smooth((t-.016)/.11)*smooth((.307-t)/.1);
      p[0]+=d*(.0046*inner*inner*(1-smooth(t/.17))-.002*max(0,d*x)*taper);
      p[2]-=.0035*taper*inner-.002*max(0,f)*taper;
    });
    attach(i);
    contour(m,[
      [.026,.015,.015,0],[.012,.029,.029,-.002,skin],[-.008,.032,.033,-.002,skin],
      [-.039,.035,.036,.001,skin],[-.069,.036,.038,.003,skin],
      [-.099,.035,.037,.004,skin],[-.132,.032,.035,.003,skin],
      [-.177,.028,.031,.002,skin],[-.214,.025,.028,.002,skin],
      [-.224,.025,.027,.002,skin],[-.229,.028,.03,.002,carbon],
      [-.235,.029,.031,.001,WHITE],[-.249,.029,.03,.001,carbon],
      [-.268,.031,.031,.002,carbon],[-.286,.027,.025,.005,carbon]
    ],16,(p,x,f,t)=>{
      // The radius crosses the ulna in a pronated forearm. Carry its
      // flatter face around the wrist as the grip turns in.
      const w=smooth(t/.074)*smooth((.24-t)/.08);
      p[0]+=d*.0041*w*(.27+f);
      p[2]+=w*(.0041*d*x-.003*max(0,f));
    });
    attach(i+1);
    // The glove bridges the cuff and knuckles. Wrap the fingers around
    // the outer face of the hood and oppose them with an inboard thumb.
    contour(m,m.low?[
      [.036,.018,.027,-.01],[.01,.038,.044,-.005,carbon],[-.021,.027,.033,-.004,carbon]
    ]:[
      [.038,.006,.008,-.01],[.034,.021,.028,-.01,carbon],
      [.029,.029,.038,-.008,paint],[.019,.036,.045,-.006,carbon],
      [.007,.037,.045,-.007,carbon],[-.005,.031,.04,-.009,carbon],
      [-.013,.024,.032,-.012,carbon],[-.017,.009,.021,-.014,carbon]
    ]);
    if(!m.low){
      // Run a tapered, round section over the knuckles to the fingertip.
      const digit=(rows,z,offset,openLength=0)=>{
        const path=loft(rows,ride?1:2),sides=ride?5:7;
        for(let t=0;t<path.length;t++){
          const [x,y,r]=path[t],prev=path[max(0,t-1)],next=path[min(path.length-1,t+1)];
          const normal=unit([d*(next[1]-prev[1]),prev[0]-next[0],0]);
          const k=m.data.length/12,centre=[d*x,y,z+offset*t/(path.length-1)];
          for(let j=0;j<sides;j++){
            const a=j*TAU/sides,n=mul(normal,cos(a));
            n[2]=sin(a);
            const colour=t<7?carbon:skin;
            // An open glove shares the mesh and wrist bone with the curled
            // grip. Store the extended finger profile in the spare UV pair.
            const u=t/(path.length-1);
            const openX=openLength?d*(.013+openLength*u):0;
            const openY=openLength?.017-.011*u-cos(a)*r:0;
            m.pack(add(centre,mul(n,r)),n,colour,0,openX,openY);
            if(t){
              const a=k+j,b=k+(j+1)%sides;
              m.index.push(a-sides,b-sides,b,a-sides,b,a);
            }
          }
          if(t===path.length-1)for(let j=2;j<sides;j++)m.index.push(k,k+j-1,k+j);
        }
      };
      for(let j=0;j<4;j++){
        const y=-.04+.003*j;
        digit([[.013,.017,.011],[.029,.013,.011],[.036,-.003,.01],
          [.034,y+.011,.009],[.02,y,.008],[.008,y+.002,.007],[.006,y+.003,.003]],
          .024-j*.018,.007-.003*j,[.073,.08,.074,.062][j]);
      }
      digit([[-.018,.012,.015],[-.03,.003,.014],[-.036,-.013,.012],
        [-.029,-.027,.01],[-.018,-.03,.009],[-.014,-.028,.004]],-.023,.033);
      if(d<0){
        m.ball([0,.032,-.032],[.018,.008,.017],piping,8);
        m.ball([0,.036,-.032],[.015,.005,.014],carbon,8);
      }
    }
    attach(i+2);
    // A continuous taper from the bib to the knee. The
    // patella projects ahead of the shin as the knee bends.
    const thigh=[
      [.052,.016,.024,.008],[.043,.043,.048,.005,shorts],
      [.024,.06,.072,.003,shorts],[.002,.068,.088,.001,shorts],
      [-.026,.073,.094,0,shorts],[-.062,.074,.093,.001,shorts],[-.104,.071,.089,.003,shorts],
      [-.145,.067,.082,.006,shorts],[-.179,.063,.075,.008,shorts],
      [-.206,.06,.07,.009,shorts],[-.21,.06,.069,.009,piping],
      [-.22,.059,.067,.009,shorts],[-.238,.057,.063,.009,skin],
      [-.255,.054,.059,.009,skin],[-.274,.051,.054,.008,skin],
      [-.29,.048,.05,.006,skin],[-.308,.047,.047,.006,skin],
      [-.323,.046,.043,.007,skin],[-.336,.037,.033,.008,skin],
      [-.344,.022,.022,.008,skin],[-.348,.006,.007,.008,skin]
    ];
    contour(m,thigh,20,(p,x,f,t)=>{
      const lower=smooth((t-.136)/.1)*smooth((.308-t)/.053);
      const inner=max(0,-d*x);
      // The medial quadriceps comes down a little closer to the knee
      // than its lateral counterpart. Ease both into the patellar plane.
      p[2]+=lower*(.005*inner-.003*x*x)-.004*max(0,-f)*smooth((t-.24)/.046)*smooth((.326-t)/.038);
      p[0]+=d*lower*(.002*inner*f-.0026*f*f);
    });
    if(!m.low)for(let j=3;j<=8;j++){
      const seam=([y,w,r,z])=>[d*(w*.954),y,z-r*.324];
      stitch(seam(thigh[j]),seam(thigh[j+1]),.0018,piping);
    }
    attach(i+3);
    const sock=[.948,.958,.975];
    contour(m,[
      [.026,.022,.023,0],[.016,.038,.04,.001,skin],[.001,.047,.048,.003,skin],
      [-.019,.044,.046,.001,skin],[-.039,.043,.046,-.003,skin],
      [-.059,.045,.049,-.008,skin],[-.081,.047,.053,-.012,skin],
      [-.106,.047,.054,-.014,skin],[-.125,.045,.053,-.014,skin],
      [-.151,.041,.049,-.013,skin],[-.176,.037,.045,-.012,skin],
      [-.182,.038,.046,-.012,sock],[-.185,.037,.045,-.011,piping],
      [-.194,.036,.044,-.01,sock],[-.219,.031,.038,-.008,sock],
      [-.25,.026,.033,-.006,sock],[-.27,.027,.032,-.004,sock],
      [-.285,.032,.034,-.001,sock],[-.298,.029,.034,.003,sock],
      [-.31,.022,.029,.006,sock]
    ],20,(p,x,f,t)=>{
      // Flatten the shin on either side of the tibial ridge, offset the
      // two calf heads, then taper to a slim Achilles above the ankle.
      const shin=smooth((t-.024)/.04)*smooth((.235-t)/.067);
      const front=max(0,f),back=max(0,-f),inside=-d*x;
      p[2]+=shin*(.0044*front**8-.005*front+.0034*back*x*x);
      p[2]-=.0041*back*inside*shin*smooth((t-.05)/.066);
      p[0]-=d*.0029*shin*front;
      p[0]-=.0086*x*back*smooth((t-.15)/.065)*smooth((.29-t)/.052);
    });
    attach(i+4);
    // Stations run from heel to toe. Keep the cleat flat on the spindle,
    // lift the toe box and roll the upper around the instep and heel cup.
    const last=loft([[-.15,.003,.032,.072],[-.147,.026,.018,.086],
      [-.131,.039,.007,.095],[-.1,.041,.006,.091],[-.071,.041,.009,.093],
      [-.048,.039,.012,.084],[-.027,.043,.006,.068],[.003,.049,.003,.058],
      [.037,.05,.003,.054],[.068,.046,.006,.049],[.099,.035,.013,.044],
      [.114,.019,.018,.039],[.117,.002,.024,.033]],m.low?1:2);
    const shape=m.low?[[-.92,0],[.92,0],[1,.48],[0,1],[-1,.48]]:
      [[-.76,0],[.76,0],[.94,.045],[.99,.14],[1,.32],[.91,.58],[.7,.82],
        [.39,.96],[0,1],[-.39,.96],[-.7,.82],[-.91,.58],[-1,.32],[-.99,.14],[-.94,.045]];
    const n=shape.length;
    const surface=(t,j)=>{
      const [z,w,b,h]=last[t],[x,y]=shape[(j+n)%n];
      return [x*w,b+(h-b)*y,z];
    };
    for(let t=0;t<last.length;t++){
      const k=m.data.length/12;
      for(let j=0;j<n;j++){
        const along=sub(surface(min(t+1,last.length-1),j),surface(max(0,t-1),j));
        const side=sub(surface(t,j+1),surface(t,j-1));
        const normal=unit(cross(side,along));
        m.pack(surface(t,j),normal,shape[j][1]<.15?sole:shoe);
        if(t){
          const a=k+j,b=k+(j+1)%n;
          m.index.push(a-n,b-n,b,a-n,b,a);
        }
      }
      if(!t||t===last.length-1)for(let j=2;j<n;j++)m.index.push(k,k+j-1,k+j);
    }
    if(!m.low){
      for(const t of [12,15]){
        for(let j=5;j<11;j++)stitch(surface(t,j),surface(t,j+1),.0025,piping);
        const p=surface(t,d>0?5:11);
        m.ball(p,[.009,.008,.01],carbon,8);
        m.ball(add(p,[d*.006,.004,0]),[.004,.004,.007],piping,7);
      }
      stitch([-.021,.052,-.149],[.021,.052,-.149],.004,carbon);
      stitch([-.014,.061,-.149],[.014,.061,-.149],.003,paint);
    }
    attach(i+5);
  }
  return m;
}


// ---------------------------------------------------------------------------
// Instanced peloton: one per-rider record shared by WebGL uniforms and WebGPU.
// Every value actor() sets per rider lives in one std430 / WGSL storage record,
// so a WebGPU frame can draw the whole pack with one instanced draw per mesh.
// Fields are ordered largest alignment first. A scalar may fill the last four
// bytes of a vec3 (WGSL and std430 both place it there); every other vec3 is
// padded to 16 bytes. mat3x3 is three vec4 columns. The 12 cassette teeth are
// three vec4s: cogs[i] is record.cogs[i>>2][i&3]. bib is an i32. Offsets and
// sizes are in floats (4 bytes). `actor` (bike 1, rider 2) is not per rider:
// it is per draw and travels with each batch (pelotonBatches().kind).
const wgslTypes={f32:[1,1],i32:[1,1],"vec2<f32>":[2,2],"vec3<f32>":[3,4],"vec4<f32>":[4,4],
  "mat3x3<f32>":[12,4],"mat4x4<f32>":[16,4]};
// [size, alignment] in floats, after the WGSL memory layout rules.
export function wgslSize(type){
  const array=/^array<(.+),\s*(\d+)>$/.exec(type);
  if(array){
    const [size,align]=wgslSize(array[1]);
    return [Math.ceil(size/align)*align*Number(array[2]),align];
  }
  const known=wgslTypes[type];
  if(!known)throw Error("Unknown WGSL type "+type);
  return known;
}
const actorFields=[
  ["bones","array<mat4x4<f32>,15>"],// cyclingRig() bone palette, column-major
  ["chain","array<vec4<f32>,8>"],   // chainPath(): pitch circles and tangency arcs
  ["cogs","array<vec4<f32>,3>"],    // cassette teeth, largest to smallest
  ["basis","mat3x3<f32>"],          // bike frame, columns
  ["cockpit","vec4<f32>"],["bikeSet","vec4<f32>"],["trim","vec4<f32>"],
  ["origin","vec3<f32>"],["opacity","f32"],     // colour-pass fade
  ["roadNormal","vec3<f32>"],["shade","f32"],   // projected-shadow strength
  ["fit","vec3<f32>"],["kitIndex","f32"],
  ["drive","vec3<f32>"],["shifting","f32"],
  ["accessory","vec3<f32>"],["bib","i32"],
  ["flutter","vec3<f32>"],["hairColor","vec3<f32>"],["shades","vec3<f32>"],["jersey","vec3<f32>"],
  ["complexion","vec3<f32>"],["helmet","vec3<f32>"],["shoe","vec3<f32>"],["paint","vec3<f32>"],
  ["brakes","vec2<f32>"],["groom","vec2<f32>"],["equipment","vec2<f32>"],["finish","vec2<f32>"],
  ["freehub","vec2<f32>"],["spin","vec2<f32>"],["steer","vec2<f32>"],["chassis","vec2<f32>"]];
export const ACTOR_LAYOUT=(()=>{
  let offset=0;
  return Object.freeze(actorFields.map(([name,type])=>{
    const [size,align]=wgslSize(type);
    offset=Math.ceil(offset/align)*align;
    const field=Object.freeze({name,type,offset,size,align});
    offset+=size;
    return field;
  }));
})();
// The struct is padded to its 16-byte alignment, which is also the array stride.
export const ACTOR_STRIDE=Math.ceil((ACTOR_LAYOUT.at(-1).offset+ACTOR_LAYOUT.at(-1).size)/4)*4;
export const ACTOR_BYTES=ACTOR_STRIDE*4;
// Range capacity is at most contactLimit (22) riders, plus the garage's one.
export const ACTOR_MAX=64;
const actorField=Object.fromEntries(ACTOR_LAYOUT.map(f=>[f.name,f]));
export function actorWGSL(){
  return "struct Actor {\n"+ACTOR_LAYOUT.map(f=>`  ${f.name}: ${f.type}, // @offset(${f.offset*4})`).join("\n")+"\n};\n";
}
export function actorStorageWGSL(group=0,binding=0){
  return `@group(${group}) @binding(${binding}) var<storage, read> actors: array<Actor>;\n`+
    "fn actorData(i: u32) -> Actor { return actors[i]; }\n";
}
const intViews=new WeakMap();
function intView(out){
  let view=intViews.get(out);
  if(!view){view=new Int32Array(out.buffer,out.byteOffset,out.length);intViews.set(out,view);}
  return view;
}
// Write one record. values holds the arrays WebGL would upload: basis as nine
// column-major floats (the mat3 uniform), cogs as twelve teeth, bones as 240.
const packPlan=ACTOR_LAYOUT.map(f=>({name:f.name,offset:f.offset,
  kind:f.type==="i32"?0:f.type==="f32"?1:f.type==="mat3x3<f32>"?2:3,count:f.type==="vec3<f32>"?3:f.size}));
export function packActor(out,index,values){
  const base=index*ACTOR_STRIDE;
  if(base+ACTOR_STRIDE>out.length)throw RangeError("Actor record "+index+" is past the buffer");
  out.fill(0,base,base+ACTOR_STRIDE);
  for(let k=0;k<packPlan.length;k++){
    const f=packPlan[k],v=values[f.name];
    if(v==null)continue;
    const at=base+f.offset;
    if(f.kind===0)intView(out)[at]=v|0;
    else if(f.kind===1)out[at]=v;
    else if(f.kind===2)for(let c=0;c<3;c++)for(let r=0;r<3;r++)out[at+c*4+r]=v[c*3+r];
    // Bones, chain and cogs are typed arrays, most of the record: one block copy each.
    else if(ArrayBuffer.isView(v)&&v.length<=f.count)out.set(v,at);
    else for(let i=0,n=f.count;i<n&&i<v.length;i++)out[at+i]=v[i];
  }
  return out;
}
// Read a record back in packActor's input form (tests and debugging).
export function unpackActor(data,index){
  const base=index*ACTOR_STRIDE,values={};
  for(const f of ACTOR_LAYOUT){
    const at=base+f.offset;
    if(f.type==="i32")values[f.name]=intView(data)[at];
    else if(f.type==="f32")values[f.name]=data[at];
    else if(f.type==="mat3x3<f32>"){
      const m=new Float32Array(9);
      for(let c=0;c<3;c++)for(let r=0;r<3;r++)m[c*3+r]=data[at+c*4+r];
      values[f.name]=m;
    }else values[f.name]=data.slice(at,at+(f.type==="vec3<f32>"?3:f.size));
  }
  return values;
}
export function actorOffset(name){return actorField[name]?.offset;}

// Palette lookups shared with the WebGL renderer (alpine-scene.js keeps an
// identical copy until the WebGPU path lands; a unit test compares them).
export const hairTones=[[.145,.082,.061],[.608,.427,.222],[.422,.408,.397]];
export const visors=[[.048,.142,.207],[.78,.243,.026],[.074,.082,.104]];
export function pigment(hex,fallback){
  if(typeof hex!=="string"||!/^#[a-f0-9]{6}$/i.test(hex))return fallback;
  const n=parseInt(hex.slice(1),16);
  return [(n>>16)/255,((n>>8)&255)/255,(n&255)/255];
}
// Everything actor() uploads for one person, as packActor input. person.frame
// and person.foot must already be placed (placeBike). The rig is solved once
// and kept on person.palette, exactly as actor() does. Unlike WebGL, all
// fields are always written: the same record serves the shadow pass (low
// mesh, no materials) and the colour pass, so nothing may be left stale.
// opts: time, reduced, shadeRange (range.shade), suspension (alpine-scene's).
// With a palette (the renderer's storage for one record) nothing is allocated:
// the chain and the returned values live on it, and the next call with the
// same palette rewrites them. Pack or copy the result before then.
const noOutfit=[],faceFit=[0,.12,-.065],atRest=Object.freeze([0,0]),tones=new Map();
// A rider's own colours are the same strings on every frame: parse each once.
function tone(hex,fallback){
  if(typeof hex!=="string")return fallback;
  let rgb=tones.get(hex);
  if(rgb===undefined){
    if(tones.size>=512)tones.clear();
    tones.set(hex,rgb=pigment(hex,null));
  }
  return rgb||fallback;
}
const given=(value,fallback)=>value===undefined?fallback:value;
function actorScratch(){
  return {accents:[WHITE,carbon,WHITE],chain:new Float32Array(32),gear:NaN,big:0,teeth:0,ring:0,values:{
    bones:null,cockpit:null,chain:null,cogs:null,basis:null,origin:null,roadNormal:null,
    bikeSet:[0,0,0,0],brakes:[0,0],fit:[0,0,0],groom:[0,0],drive:[0,0,0],equipment:[0,0],trim:[0,0,0,0],bib:0,
    finish:[0,0],accessory:[0,0,0],hairColor:null,shades:null,jersey:null,kitIndex:0,complexion:null,helmet:null,
    shoe:null,paint:null,freehub:[0,0],spin:[0,0],steer:[0,0],shifting:0,chassis:null,flutter:[0,0,0],opacity:1,shade:1}};
}
export function actorValues(person,{time=0,reduced=false,shadeRange,suspension,palette}={}){
  const {r,kit,tuck,depth=0}=person;
  const {angle,stand,spin}=r.pose;
  const {basis,normal,steer}=person.frame;
  const outfit=r.outfit||noOutfit;
  const skinTone=given(outfit[1],kit%complexions.length),pattern=given(outfit[2],kit),frame=given(outfit[3],0),tint=given(outfit[4],kit);
  const rim=given(outfit[5],0),helmetIndex=given(outfit[6],kit%3),shoe=given(outfit[7],0);
  const style=r.style||{},parts=r.parts??style.parts,ring=parts?.ring??48;
  const width=parts?.width??(frame===4?38:frame===6?32:28);
  const gear=clamp(r.pose.sprocket??(r.pose.gear??6)-1,0,11);
  const brake=reduced||frame===3||tuck>0?0:r.pose.brace||0;
  const trim=tone(style.secondary,null),jersey=tone(style.primary,kits[kit]||kits[0]);
  const scratch=palette?palette.actor??=actorScratch():actorScratch(),{accents,values}=scratch;
  accents[2]=jersey;
  const profile=parts&&cogProfiles.find(t=>t[0]===parts.large&&t[11]===parts.small)||cogProfiles[0];
  const cassette=r.pose.cassette||0;
  const look=reduced?0:(r.pose.gaze||0)+.021*(1-smooth(r.speed/10))*sin(time*1.39+kit);
  if(!person.palette){
    const store=palette??{bones:new Float32Array(15*16),cockpit:new Float32Array(4)},o=rig.options;
    o.time=time;o.kit=kit;o.tuck=tuck*(1-stand);o.look=look;o.steer=steer;o.reduced=reduced;o.speed=r.speed;o.parts=parts;o.rider=r;
    cyclingRig(r.pose,style,frame,o,store.bones,store.cockpit);
    o.parts=o.rider=undefined;
    person.palette=store;
  }
  const inhale=reduced?0:sin(r.pose.breath||0)*(.19+.81*(r.pose.ventilation||0));
  const opacity=person.opacity??1,trimmed=trim||carbon,v=values;
  v.bones=person.palette.bones;v.cockpit=person.palette.cockpit;
  // The chain only moves across the cassette during a shift: trace it again when what it wraps has changed.
  const big=rearTeeth(1,parts),teeth=rearTeeth(gear+1,parts);
  if(scratch.gear!==gear||scratch.big!==big||scratch.teeth!==teeth||scratch.ring!==ring){
    chainPath(gear+1,parts,scratch.chain);
    scratch.gear=gear;scratch.big=big;scratch.teeth=teeth;scratch.ring=ring;
  }
  v.chain=scratch.chain;v.cogs=profile;v.basis=basis;v.origin=person.foot;v.roadNormal=normal;
  set3(v.bikeSet,(parts?.crank??172)/172,ring/48,(width-28)*.001);v.bikeSet[3]=(parts?.size??54)-54;
  set2(v.brakes,brake,Number(tuck<0));
  set3(v.fit,r.pose.load??0,faceFit[style.face]||0,style.beard===1||style.beard===2?style.beard:0);
  set2(v.groom,style.hair||0,style.ageLook||0);
  set3(v.drive,cos(angle),sin(angle),angle*ring/TAU);
  set2(v.equipment,frame,rim);
  set3(v.trim,trimmed[0],trimmed[1],trimmed[2]);v.trim[3]=Number(!!trim);
  v.bib=Number.isInteger(style.number)?clamp(style.number,0,999):0;
  set2(v.finish,style.finish||0,parts?.material??0);
  set3(v.accessory,style.decals||0,style.tyres||0,style.tape||0);
  v.hairColor=hairTones[style.hairTint]||hairTones[0];
  v.shades=visors[style.glasses]||visors[0];
  v.jersey=jersey;v.kitIndex=pattern;
  v.complexion=complexions[skinTone]||complexions[0];
  v.helmet=tone(style.helmetPaint,accents[helmetIndex]||WHITE);
  v.shoe=accents[shoe]||WHITE;
  v.paint=tone(style.framePaint,kits[tint]||jersey);
  set2(v.freehub,cos(cassette),sin(cassette));
  set2(v.spin,cos(spin),sin(spin));set2(v.steer,cos(steer),sin(steer));
  v.shifting=r.pose.shift||0;
  v.chassis=suspension?suspension(r,frame,reduced):atRest;
  set3(v.flutter,reduced?0:Math.min(1,r.speed/12),reduced?0:r.pose.greeting||0,inhale);
  v.opacity=opacity;v.shade=shadeRange==null?opacity:opacity*smooth((shadeRange-depth)/5);
  return v;
}

// Group one frame's riders into instanced draws. people is the renderer's
// sorted list. The colour pass mesh is actor()'s choice: high (0) for the
// rider and fine neighbours, low (1) beyond the detail range. Opaque riders
// are drawn first, grouped by mesh, bike then rider, each group one
// drawIndexed(indices, instanceCount, 0, 0, firstInstance). Faded riders
// (opacity < 1) blend, so each keeps its own bike-then-rider pair, in the
// list's order, after every opaque rider. The garage (studio) is one rider
// drawn singly, and only there does bikeOnly leave the body out.
// order maps record index -> people index: pack people[order[i]] at record i.
// The projected-shadow pass reuses the same records with the low meshes, as
// one bike and one rider draw over every record; its shader discards records
// whose shade is under .01 (they are skipped on WebGL) so the stencil stays clear.
export function pelotonBatches(people,{studio=false,lods=2}={}){
  const lodOf=p=>studio||lods<2?0:Number((p.depth||0)>0&&!p.fine);
  const faded=p=>!studio&&p.opacity<1;
  const order=[],color=[],shadow=[];
  const pair=(lod,firstInstance,instanceCount,blend,single,person)=>{
    color.push({lod,kind:1,mesh:"bike",firstInstance,instanceCount,blend,single});
    if(!(studio&&person?.r?.bikeOnly))color.push({lod,kind:2,mesh:"rider",firstInstance,instanceCount,blend,single});
  };
  if(studio){
    people.forEach((p,i)=>{order.push(i);pair(0,i,1,false,true,p);});
    return {order,count:order.length,color,shadow};
  }
  for(let lod=0;lod<lods;lod++){
    const first=order.length;
    people.forEach((p,i)=>{if(!faded(p)&&lodOf(p)===lod)order.push(i);});
    if(order.length>first)pair(lod,first,order.length-first,false,false);
  }
  people.forEach((p,i)=>{
    if(!faded(p))return;
    pair(lodOf(p),order.length,1,true,true,p);
    order.push(i);
  });
  if(order.length){
    const low=lods-1;
    shadow.push({lod:low,kind:1,mesh:"bike",firstInstance:0,instanceCount:order.length,blend:true,single:false},
      {lod:low,kind:2,mesh:"rider",firstInstance:0,instanceCount:order.length,blend:true,single:false});
  }
  return {order,count:order.length,color,shadow};
}

// Growable storage for the records. Capacity doubles from 32 riders (48 KiB)
// and never shrinks during a ride; each frame uploads only the used records.
// device is a GPUDevice. A grown buffer needs a new bind group: ensure()
// returns true when that happens.
export function actorCapacity(count,current=0){
  let capacity=Math.max(current,32);
  while(capacity<count)capacity*=2;
  return capacity;
}
export function actorStore(device,{label="astra actors"}={}){
  const usage=(globalThis.GPUBufferUsage?.STORAGE??0x80)|(globalThis.GPUBufferUsage?.COPY_DST??0x8);
  const store={capacity:0,buffer:null,data:new Float32Array(0),
    ensure(count){
      const capacity=actorCapacity(count,store.capacity);
      if(capacity===store.capacity&&store.buffer)return false;
      store.buffer?.destroy();
      store.buffer=device.createBuffer({label,size:capacity*ACTOR_BYTES,usage});
      const data=new Float32Array(capacity*ACTOR_STRIDE);
      data.set(store.data);
      store.data=data;store.capacity=capacity;
      return true;
    },
    upload(count){
      if(count>0)device.queue.writeBuffer(store.buffer,0,store.data.buffer,store.data.byteOffset,count*ACTOR_BYTES);
    },
    destroy(){store.buffer?.destroy();store.buffer=null;store.capacity=0;}};
  return store;
}
