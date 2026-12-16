// Display, instruments and sound for Astra. The preview follows the course on a
// separate position so exploring a climb can never move a recorded ride.
import {h,icon,svg} from "./ui.js";
import {spawn,at,travel,roads,TAU,clamp,crankRPM,roadGap,roadSurface} from "./alpine-course.js";

export function survey(name,dir,length,steps=360){
  const position=spawn(name,dir);
  return Array.from({length:steps+1},(_,i)=>{
    if(i)travel(position,length/steps);
    return {...at(position),road:roads[position.edge].name,distance:i*length/steps};
  });
}

export function elevation(state,route,{cart,mapView},far,high){
  const points=survey(state.name,state.dir,route.length);
  const peak=Math.max(...points.map(p=>p.y));
  const base=Math.min(...points.map(p=>p.y));
  const canvas=h("canvas",{width:900,height:112,"aria-hidden":"true"});
  const c=canvas.getContext("2d"),w=canvas.width,height=canvas.height;
  const summary=h("b"),detail=h("span");
  const slider=h("input",{type:"range",min:0,max:points.length-1,step:1,value:0,"aria-label":"Explore elevation along the route"});
  const fill=c.createLinearGradient(0,0,0,height);
  fill.addColorStop(0,"#50dfc6bd");fill.addColorStop(1,"#42deb21a");
  const line=new Path2D();
  const x=i=>8+(w-16)*i/(points.length-1);
  const y=p=>height-14-(height-27)*(p.y-base)/Math.max(peak-base,12);
  points.forEach((p,i)=>line.lineTo(x(i),y(p)));
  const area=new Path2D(line);
  area.lineTo(w-8,height);area.lineTo(8,height);area.closePath();
  const update=()=>{
    const i=slider.valueAsNumber,p=points[i];
    const grade=(100*p.grade).toFixed(1)+"%";
    summary.textContent=p.road;
    detail.textContent=[far(p.distance),high(p.y),grade].join(" · ");
    slider.setAttribute("aria-valuetext",summary.textContent+" · "+detail.textContent);
    c.clearRect(0,0,w,height);
    c.fillStyle="#ffffff26";
    for(let n=1;n<4;n++)c.fillRect(w*n/4,0,2,height);
    c.fillStyle=fill;c.fill(area);
    c.lineWidth=4;c.strokeStyle="#76f4ce";c.stroke(line);
    c.fillStyle="#fff";c.fillRect(x(i)-1,0,2,height);
    c.beginPath();c.arc(x(i),y(p),7,0,Math.PI*2);c.fill();
    cart.probe=i?p:null;
    if(cart.level) {
      cart.x=i?p.x:null;cart.z=i?p.z:null;
    }
    mapView();
  };
  slider.oninput=update;
  update();
  return h("div.al-survey",{},h("div",{},summary,detail),h("div.al-seek",{},canvas,slider));
}

// One sample per *ride second*. Gaps in power stay empty. Simulated data
// lives here only, completely separate from recorded samples and exports.
export function powerWindow(){
  const samples=[];
  return (second,watts)=>{
    if(samples.at(-1)?.second===second)samples.pop();
    samples.push({second,watts});
    while(samples[0].second<=second-60)samples.shift();
    const readings=samples.filter(p=>Number.isFinite(p.watts));
    const avg=readings.length?readings.reduce((n,p)=>n+p.watts,0)/readings.length:null;
    return {readings,avg};
  };
}

export function instruments(){
  const canvas=h("canvas",{width:456,height:74,"aria-hidden":"true"});
  const label=h("span"),average=h("b"),index=h("span"),timer=h("b");
  const history=h("div.al-power-history",{},h("div",{},label,average),canvas);
  const split=h("div.al-split",{},index,timer);
  const sample=powerWindow();
  let last,previous,start;
  function update({seconds=0,lap=1,split="00:00"},watts,visible){
    start??=seconds;
    index.textContent="Lap "+lap;timer.textContent=split;
    const {readings,avg}=sample(seconds,watts);
    history.hidden=!readings.length;
    if(!visible || !readings.length){last=null;return;}
    if(last===seconds && previous===watts)return;
    last=seconds;previous=watts;
    label.textContent="Last "+Math.min(seconds-start+1,60)+" s";
    average.textContent=Math.round(avg)+" W avg";
    const c=canvas.getContext("2d"),w=canvas.width,height=canvas.height;
    c.clearRect(0,0,w,height);
    const max=Math.max(200,...readings.map(r=>r.watts))*1.08;
    const y=n=>height-2-n/max*(height-3);
    c.fillStyle="#ffffff17";
    for(let i=0;i<60;i++)c.fillRect(i*w/60,0,w/60-2,height);
    for(const {second,watts} of readings){
      c.fillStyle=watts>=avg*1.18 && watts>0?"#ffb16d":"#5bf1ce";
      c.fillRect((59+second-seconds)*w/60,y(watts),w/60-2,height-y(watts));
    }
    c.fillStyle="#fcfffdb0";c.fillRect(0,y(avg),w,2);
  }
  return {history,split,update};
}

// Fullscreen must target the document, since the ride is a modal dialog.
// Only exit a session started by the rider using this control.
export function rideDisplay(){
  const root=document.documentElement;
  let owned=false,closed=false;
  return {
    get available(){return !!document.fullscreenEnabled && !!root.requestFullscreen;},
    get on(){return document.fullscreenElement===root;},
    async toggle(){
      if(this.on){await document.exitFullscreen();return;}
      closed=false;
      await root.requestFullscreen();
      owned=true;
      if(closed)this.leave();
    },
    changed(){if(!this.on)owned=false;},
    leave(){
      closed=true;
      if(owned && this.on)document.exitFullscreen().catch(()=>{});
      owned=false;
    }
  };
}

export function rideTools(panel,{screen,manual,pause,mark,reverse,map,turn,effort,notice,steer,braking,race,speaker,controls}){
  const wide=matchMedia("(min-width:880px) and (min-height:521px)");
  const events=new AbortController(),signal=events.signal;
  const glyph=path=>svg(`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`);
  const button=(label,key,symbol,click)=>{
    return h("button",{type:"button",title:label+" ("+key+")","aria-label":label,"aria-keyshortcuts":key,onclick:click},symbol);
  };
  const focus=button("Focus mode","H",[glyph("M9 4H4v5m11-5h5v5M9 20H4v-5m11 5h5v-5m-5-3a3 3 0 1 1-6 0a3 3 0 1 1 6 0"),h("span",{},"Focus")],()=>{
    focus.setAttribute("aria-pressed",String(panel.classList.toggle("al-minimal")));
  });
  focus.setAttribute("aria-pressed","false");
  const fullscreen=button("Full screen","F",null,()=>{
    screen.toggle().catch(()=>notice("Full screen unavailable in this window"));
  });
  const sync=()=>{
    screen.changed();
    const label=screen.on?"Exit full screen":"Full screen";
    const path=screen.on?"M9 3v6H3m18 6h-6v6M3 3l6 6m6 6 6 6":"M3 10V3h7m4 18h7v-7M3 3l7 7m4 4 7 7";
    fullscreen.replaceChildren(glyph(path),h("span",{},label));
    fullscreen.title=label+" (F)";
    fullscreen.setAttribute("aria-label",label);
    fullscreen.setAttribute("aria-pressed",String(screen.on));
    fullscreen.hidden=!screen.available || !!document.fullscreenElement&&!screen.on;
  };
  document.addEventListener("fullscreenchange",sync,{signal});
  sync();
  const help=h("section.al-help",{hidden:true,"aria-label":"Ride shortcuts"});
  const showHelp=open=>{
    help.hidden=!open;
    shortcuts.setAttribute("aria-expanded",String(open));
  };
  const keyboard=glyph("M2 5h20v14H2zM6 9h.2m3.8 0h.2m3.8 0h.2m3.8 0h.2M6 12h.2m3.8 0h.2m3.8 0h.2m3.8 0h.2M8 15h8");
  const shortcuts=button("Keyboard shortcuts","?",keyboard,()=>showHelp(help.hidden));
  showHelp(false);
  const dismiss=h("button",{type:"button","aria-label":"Close shortcuts",onclick:()=>{showHelp(false);shortcuts.focus();}},icon("x",16));
  help.append(h("header",{},h("b",{},"Ride shortcuts"),dismiss));
  const row=(name,...keys)=>h("div",{},h("span",{},name),keys.map(key=>h("kbd",{},key)));
  help.append(row("Choose at a fork","←","↑","→"),...(manual?[row("Simulated power","−","+")]:[]),
    row("Riding line","A","D"),row("Brake","B"),row("Race data","R"),row("Map","M"),row("Focus mode","H"),...(screen.available?[row("Full screen","F")]:[]),
    row("Ride sounds","S"),row("U-turn","U"),row("Mark lap","L"),row("Pause","P"),row("Shortcuts","?"));
  const strip=h("div.al-tools",{role:"group","aria-label":"Ride display"},focus,fullscreen,shortcuts);
  const placeSpeaker=()=>(wide.matches?strip:controls).prepend(speaker);
  placeSpeaker();
  speaker.setAttribute("aria-keyshortcuts","S");
  const bind=(control,key)=>{
    control.title=control.getAttribute("aria-label")||control.innerText||control.textContent;
    control.title+=" ("+key+")";
    control.setAttribute("aria-keyshortcuts",key);
  };
  bind(mark,"L");bind(pause,"P");bind(map,"M");bind(reverse,"U");
  const shortcutsByKey={a:{click:()=>steer(-1)},d:{click:()=>steer(1)},r:race,b:braking,p:pause,l:mark,u:reverse,m:map,h:focus,f:fullscreen,"?":shortcuts};
  const keys=e=>{
    if(e.defaultPrevented||e.altKey||e.metaKey||e.ctrlKey||e.isComposing||
      e.target.closest?.("input,textarea,select,[contenteditable=true]"))return;
    const key=e.key.toLowerCase();
    const expanded=map.getAttribute("aria-expanded")==="true" && !panel.classList.contains("al-fallback");
    if(key==="escape"&&!help.hidden){showHelp(false);shortcuts.focus();}
    else if(key==="escape"&&expanded)map.click();
    else if(key==="arrowleft"||key==="arrowright"||key==="arrowup"){
      if(!turn(key==="arrowup"?null:key==="arrowright"))return;
    }
    else if(key==="s"&&!e.shiftKey){if(!e.repeat)speaker.click();}
    else if(!wide.matches || e.shiftKey && key!=="?" && key!=="+")return;
    else if(manual&&(key==="+"||key==="="||key==="-"))effort(key==="-"?-1:1);
    else {
      const action=shortcutsByKey[key];
      if(!action||action.hidden)return;
      if(!e.repeat)action.click();
    }
    e.preventDefault();
  };
  document.addEventListener("keydown",keys,{capture:true,signal});
  panel.addEventListener("pointerdown",e=>{
    if(!help.hidden&&!help.contains(e.target)&&!shortcuts.contains(e.target))showHelp(false);
  },{signal});
  wide.addEventListener("change",()=>{
    placeSpeaker();
    showHelp(false);
    panel.classList.remove("al-minimal");
    focus.setAttribute("aria-pressed","false");
  },{signal});
  return {strip,help,wide,stop:()=>events.abort()};
}

// Astra ride sounds. All inputs are local to the ride, including the positions
// already visible in a group. Voice chat has a separate audio graph.

// Each layer has gain, playback rate and (for directional sounds) stereo pan.
// Road recordings are synthesised at 10 m/s, the chain at 90 rpm.
export function rideMix(st,{cad,pwr,spd},others=[]){
  const speed=clamp(st.speed,0,45),rolling=clamp(speed/2);
  const rpm=crankRPM(speed,cad,(pwr??spd??0)>0);
  const turning=clamp(rpm/25),load=clamp((pwr||0)/650);
  const road=roadSurface(st),wet=st.conditions?.snow?0:clamp(st.conditions?.wet||0);
  const side=st.crosswind||0;
  const air=Math.hypot(speed+(st.headwind||0),side)*Math.sqrt(1-clamp(st.draft||0));
  const rush=clamp(air/18),roll=rolling*Math.sqrt(clamp(speed/15));
  const wheels=Math.max(.05,speed/10);
  // Sum power, not amplitudes. One panned layer keeps a full field cheap.
  // Riders on the next hairpin can be metres away across the hillside.
  let pack=0,balance=0;
  for(const r of others){
    if(r.ghost)continue;
    const gap=roadGap(st,r);
    if(gap==null||Math.abs(gap)>12||!r.speed)continue;
    const offset=(r.lane??1.41)-(st.lane??1.41);
    const weight=clamp(r.speed/10)*clamp(1-Math.abs(gap)/12)/(1+.23*(gap*gap+offset*offset));
    pack+=weight;
    balance+=weight*clamp(offset/2,-1,1);
  }
  return {
    wind:[rolling*.72*rush**1.4,.73+.51*rush,clamp(side/15,-.34,.34)],
    tyre:[roll*(road==="Asphalt"?.34:.21),.62+.38*wheels],
    gravel:[road==="Gravel"?roll*.45:0,.52+.48*wheels],
    timber:[road==="Timber"?roll*.37:0,wheels],
    spray:[roll*.32*wet,.86+.14*wheels],
    brake:[st.brake?roll*.38:0,.66+.34*wheels],
    chain:[rolling*turning*(.12+.17*load+.04*(st.stand||0)),clamp(rpm/90,.12,2.6)],
    hub:[rolling*(1-turning)*(.15+.15*roll),wheels],
    bunch:[rolling*.23*Math.sqrt(Math.min(2,pack)),.83+.34*wheels,pack?balance/pack:0]
  };
}

// Short, independent PCM loops. Native audio nodes run the mix between
// recorder ticks even with the map open or a slow graphics device.
const hz=24000;
async function textures(){
  let seed=7429;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
  const noise=()=>random()*2-1;
  async function loop(seconds,fill,channels=1){
    const b=new AudioBuffer({numberOfChannels:channels,length:Math.round(seconds*hz),sampleRate:hz});
    for(let channel=0;channel<channels;channel++){
      // Yield between channels while the rider is setting up. No audio
      // device needs to be open to prepare these samples.
      await new Promise(resolve=>setTimeout(resolve,0));
      const x=b.getChannelData(channel);
      fill(x);
      // Match layer loudness and retain headroom for transient clicks.
      let power=0;
      for(let i=0;i<x.length;i++)power+=x[i]*x[i];
      const scale=.115/Math.sqrt(power/x.length);
      for(let i=0;i<x.length;i++){
        const v=x[i]*scale;
        x[i]=v/Math.sqrt(1+v*v);
      }
    }
    return b;
  }
  // Band-limited turbulence with a slowly varying envelope. The edges
  // overlap so a change of wind speed never exposes a seam.
  function wash(x,low,high,gust){
    const a=1-Math.exp(-TAU*low/hz),b=1-Math.exp(-TAU*high/hz);
    let bass=0,mid=0,smooth=0,level=1,target=1;
    const overlap=1200;
    for(let i=0;i<x.length+overlap;i++){
      if(i%2400===0)target=1+gust*noise();
      level+=(target-level)*.0006;
      mid+=b*(noise()-mid);
      bass+=a*(mid-bass);
      smooth+=b*(mid-bass-smooth);
      const v=level*(smooth+.12*(mid-bass));
      if(i<x.length)x[i]=v;
      else{
        const j=i-x.length,t=j/overlap;
        x[j]=x[j]*t+v*(1-t);
      }
    }
  }
  // A short excitation rings into two damped modes of the material.
  function tap(x,time,pitch,decay,amplitude){
    const start=Math.round(time*hz),phase=TAU*pitch/hz,fall=Math.exp(-1/(hz*decay));
    for(let i=0;i<hz*decay*6;i++){
      x[(start+i)%x.length]+=amplitude*(noise()+Math.sin(i*phase)+.46*Math.sin(i*phase*1.73));
      amplitude*=fall;
    }
  }
  const tyre=await loop(2.89,x=>wash(x,102,960,.13));
  return {
    wind:await loop(4.73,x=>wash(x,85,430,.36),2),
    tyre,bunch:tyre,
    gravel:await loop(2.61,x=>{
      wash(x,250,2600,.36);
      for(let i=0;i<620;i++)tap(x,random()*2.61,340+random()*2250,.002,.08+random()**3*.69);
    }),
    timber:await loop(2.4,x=>{
      // A metre of wheelbase separates the two impacts at each joint.
      for(let i=0;i<120;i++){
        const v=i%12===0?.54:.04+.21*random(),time=i*.02+.0015*(1+noise());
        tap(x,time,128+random()*35,.014,v);
        tap(x,time+.101,92+random()*21,.018,.74*v);
      }
    }),
    spray:await loop(3.23,x=>{
      wash(x,1400,5100,.14);
      for(let i=0;i<306;i++)tap(x,random()*3.23,800+random()*2700,.003,random()*.38);
    },2),
    brake:await loop(1.63,x=>wash(x,840,2400,.29)),
    chain:await loop(2,x=>{
      wash(x,460,3300,.13);
      // Three crank turns, 48 teeth per turn, two loaded strokes per turn.
      for(let i=0;i<144;i++){
        const force=.64+.36*Math.sin(i*TAU/24);
        tap(x,(i+.1+noise()*.05)/72,1250+random()*1440,.0024,force*(.65+.45*random()));
      }
    }),
    hub:await loop(6*2.15/10,x=>{
      // Six turns of a 2.15 m wheel and a 36-point ratchet.
      for(let i=0;i<216;i++){
        const time=(i+.08+noise()*.045)*2.15/360;
        tap(x,time,2250+random()*780,.00086,.5+random()*.5);
        tap(x,time+.00063,1120,.0014,.26);
      }
    }),
    shift:await loop(.14,x=>{
      tap(x,.001,2110,.003,.66);
      tap(x,.038,522,.007,1);
      tap(x,.045,1240,.004,.4);
    })
  };
}

// The immutable buffers can be reused after pausing without keeping an
// audio device or an AudioContext open.
let bank;
export function prepareRideAudio(){
  return bank??=textures().catch(error=>{bank=null;throw error;});
}
export function rideMixer(ctx,{shift,...loops}){
  const output=ctx.createGain();
  output.gain.value=0;
  output.connect(ctx.destination);
  const layers={};
  for(const [key,buffer] of Object.entries(loops)){
    const player=ctx.createBufferSource(),level=ctx.createGain();
    player.buffer=buffer;
    player.loop=true;
    level.gain.value=0;
    player.connect(level);
    const pan=(key==="wind"||key==="bunch")&&ctx.createStereoPanner?.();
    if(pan){level.connect(pan);pan.connect(output);}
    else level.connect(output);
    player.start(0,key==="bunch"?1.37:0);
    layers[key]={player,level,pan};
  }
  let lastGear;
  return {
    volume(percent,now=ctx.currentTime){
      output.gain.setTargetAtTime(clamp(percent/100)**1.35,now,.009);
    },
    update(state,input,others,gear,now=ctx.currentTime){
      const mix=rideMix(state,input,others);
      // Follow the estimated sprocket shown by the bike. The first reading
      // after coasting or resuming isn't a shift.
      if(gear&&lastGear&&gear!==lastGear&&mix.chain[0]){
        const click=ctx.createBufferSource(),level=ctx.createGain();
        click.buffer=shift;
        click.playbackRate.value=gear>lastGear?1.06:.89;
        level.gain.value=.24;
        click.connect(level);level.connect(output);
        click.start(now);
      }
      lastGear=mix.chain[0]?gear:null;
      for(const key in layers){
        const {player,level,pan}=layers[key],[gain,rate,side]=mix[key];
        level.gain.setTargetAtTime(gain,now,.072);
        // A disengaging chain fades at its last pitch. Pitching it down to
        // zero as the freehub takes over sounds like a motor winding down.
        if(gain){
          if(layers[key].playing)player.playbackRate.setTargetAtTime(rate,now,.105);
          else player.playbackRate.setValueAtTime(rate,now);
        }
        layers[key].playing=gain>0;
        if(pan)pan.pan.setTargetAtTime(side,now,.14);
      }
    }
  };
}

// Open synchronously from Start, Resume or the speaker button. A blocked
// audio output must never interrupt recording, graphics or trainer control.
export function rideAudio(unavailable){
  let context,mixer,timeout,volume,latest;
  function close(){
    clearTimeout(timeout);
    const old=context;
    if(!old)return;
    const release=()=>old.close().catch(()=>{});
    if(mixer&&old.state==="running"&&!document.hidden){
      mixer.volume(0);
      setTimeout(release,65);
    }else release();
    context=mixer=null;
  }
  const fail=()=>{close();unavailable();};
  return {
    volume(level){
      if(!level)return close();
      volume=level;
      try{
        if(!context){
          const ctx=context=new AudioContext();
          const blocked=()=>{if(context===ctx)fail();};
          ctx.resume().catch(blocked);
          prepareRideAudio().then(samples=>{
            if(context!==ctx)return;
            mixer=rideMixer(ctx,samples);
            mixer.volume(volume);
            // Unmute at the current speed without waiting for a sensor tick.
            if(latest)mixer.update(...latest);
          }).catch(blocked);
          if(ctx.state!=="running")timeout=setTimeout(()=>{if(ctx.state!=="running")blocked();},1800);
        }
        mixer?.volume(level);
      }catch{fail();}
    },
    update(...values){
      latest=values;
      try{mixer?.update(...values);}catch{fail();}
    },
    close
  };
}

export function rideSoundControls(){
  // This device's output level stays out of ride files and shared telemetry.
  // A negative saved level keeps the previous volume while muted.
  let volume=55;
  try{
    const saved=Number(localStorage.getItem("astra:ride-volume"));
    if(Number.isInteger(saved)&&saved&&Math.abs(saved)<=100)volume=saved;
  }catch{}
  if(volume>0&&globalThis.AudioContext)prepareRideAudio().catch(()=>{});
  function soundLevel(change){
    const number=h("span",{"aria-hidden":"true"});
    const slider=h("input",{type:"range",min:0,max:100,step:1,"aria-label":"Ride volume",
      oninput:()=>set(slider.valueAsNumber||-Math.abs(volume))});
    function sync(){
      slider.value=Math.max(0,volume);
      number.textContent=volume>0?volume+"%":"Off";
      slider.setAttribute("aria-valuetext",number.textContent);
    }
    function set(value){
      volume=value;
      try{localStorage.setItem("astra:ride-volume",String(volume));}catch{}
      sync();
      change?.();
    }
    sync();
    return {row:h("label.al-volume",{},"Ride volume",slider,number),sync,toggle:()=>set(-volume)};
  }
  function live(notice){
    const speaker=h("button.al-sound",{type:"button","aria-label":"Ride sounds",onclick:()=>level.toggle()},svg(`<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
      <path d="M3 9h4l5-4v14l-5-4H3z"/>
      <path class="al-waves" d="M16 8q4 4 0 8M19 5q7 7 0 14"/>
      <path class="al-muted" d="m16 10 5 5m0-5-5 5"/></svg>`));
    const syncSound=()=>{
      speaker.setAttribute("aria-pressed",String(volume>0));
      speaker.title=(volume>0?"Mute":"Enable")+" ride sounds (S)";
    };
    const sound=rideAudio(()=>{
      volume=-Math.abs(volume);level.sync();syncSound();
      notice("Ride audio unavailable · tap the speaker to retry");
    });
    const level=soundLevel(()=>{
      syncSound();
      sound.volume(Math.max(0,volume));
    });
    syncSound();
    sound.volume(Math.max(0,volume));
    return {sound,speaker,row:level.row};
  }
  return {setup:()=>soundLevel().row,live};
}
