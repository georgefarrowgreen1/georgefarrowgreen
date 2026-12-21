// Shared by the Workout page in Fitness and in InFlite. No device access on import.
import { h, icon } from "./ui.js";
import { flatten, WORKOUTS } from "./workouts.js";
import { hudBar, pulses, idleControls, zoneAt, zoneName, spring } from "./ride-hud.js";

const clamp = (x,min,max) => Math.min(max,Math.max(min,x));
const staleAfter=4000,stopAfter=10000;
const sensorNames = { heart:"Heart rate", power:"Power meter", cadence:"Speed & cadence", trainer:"Smart trainer" };
const sensorIcons = { heart:"heart", power:"bolt", cadence:"gauge", trainer:"ride" };
const services = { heart:[0x180d,0x2a37], power:[0x1818,0x2a63], cadence:[0x1816,0x2a5b], trainer:[0x1826,0x2ad2] };

export const CLICK_SERVICE = "0000fc82-0000-1000-8000-00805f9b34fb";
export const PLAY_SERVICE = "00000001-19ca-4651-86e5-fa29dcdd09d1";
export const ASYNC_CHAR = "00000002-19ca-4651-86e5-fa29dcdd09d1";
export const RX_CHAR = "00000003-19ca-4651-86e5-fa29dcdd09d1";
// The Mac bridge addresses the same two characteristics with short ids.
export const MAC_SERVICE = 0xfc82;
export const MAC_NOTIFY = 0xfc02;
export const MAC_WRITE = 0xfc03;
export const RIDE_ON = new Uint8Array([0x52, 0x69, 0x64, 0x65, 0x4f, 0x6e]);

const PLUS = 1 << 12;
const EASIER = 1 << 5;

function readVarint(view, offset) {
  let value = 0, shift = 0, i = offset;
  while (i < view.byteLength && shift <= 28) {
    const byte = view.getUint8(i++);
    value |= (byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) return { value: value >>> 0, next: i };
    shift += 7;
  }
  return null;
}

function fields(view, nested = false) {
  if (!view?.byteLength) return null;
  const type = view.getUint8(0);
  const out = [];
  let i = 1;
  while (i < view.byteLength) {
    const key = readVarint(view, i);
    if (!key) return null;
    i = key.next;
    // A Ride's analog paddles arrive as nested groups: step over them.
    if (nested && (key.value & 7) === 2) {
      const size = readVarint(view, i);
      if (!size || size.next + size.value > view.byteLength) return null;
      i = size.next + size.value;
      continue;
    }
    if ((key.value & 7) !== 0) return null;
    const body = readVarint(view, i);
    if (!body) return null;
    i = body.next;
    out.push([key.value >> 3, body.value]);
  }
  return { type, out };
}

// Click v1 sends 0x37: field 1 is +, field 2 is −, and 0 means held down.
// Click v2 sends 0x23: field 1 is a mask with every bit set until that
// button is held. + is bit 12. The paired easier button is bit 5.
export function zwiftButtons(view) {
  const message = fields(view);
  if (!message) return null;
  if (message.type === 0x37) {
    const plus = message.out.find(([field]) => field === 1);
    const minus = message.out.find(([field]) => field === 2);
    if (!plus || !minus) return null;
    return { plus: plus[1] === 0, minus: minus[1] === 0 };
  }
  if (message.type === 0x23) {
    const mask = message.out.find(([field]) => field === 1);
    if (!mask) return null;
    return { plus: (mask[1] & PLUS) === 0, minus: (mask[1] & EASIER) === 0 };
  }
  return null;
}

// Every button a Zwift controller can report, by the name the ride's
// button settings use. Click: + and −. Play: a pad for each hand (the
// left's arrows, the right's Y Z A B), its shifter button, its paddle and
// its side power-up button. Ride: the same, with shift up as the shifter
// and shift down as the paddle. Click v2 reports + and − as a Ride would.
export const ZWIFT_KEYS = [
  ["plus", "Click +"], ["minus", "Click −"],
  ["left", "◀ Left"], ["right", "▶ Right"], ["up", "▲ Up"], ["down", "▼ Down"],
  ["y", "Y"], ["z", "Z"], ["a", "A"], ["b", "B"],
  ["shiftL", "Left shifter"], ["shiftR", "Right shifter"],
  ["paddleL", "Left paddle"], ["paddleR", "Right paddle"],
  ["powerL", "Left power-up"], ["powerR", "Right power-up"],
];
const RIDE_BITS = [[0, "left"], [1, "up"], [2, "right"], [3, "down"], [4, "a"], [5, "minus"], [6, "y"], [8, "z"],
  [9, "shiftL"], [10, "paddleL"], [11, "powerL"], [12, "plus"], [13, "shiftR"], [14, "paddleR"], [16, "powerR"]];
const zigzag = n => (n >>> 1) ^ -(n & 1);
// The buttons held down in one notification, as a set of names; null for
// anything that isn't a button report (battery, keep-alive).
export function zwiftKeys(view) {
  const message = fields(view, true);
  if (!message) return null;
  const value = field => message.out.find(([f]) => f === field)?.[1];
  const keys = new Set();
  if (message.type === 0x37) {
    const plus = value(1), minus = value(2);
    if (plus == null || minus == null) return null;
    if (plus === 0) keys.add("plus");
    if (minus === 0) keys.add("minus");
    return keys;
  }
  if (message.type === 0x07) {
    // Play: field 1 says which hand (0, the right); 0 in a button field is held.
    const right = value(1) === 0;
    const pad = right ? ["y", "z", "a", "b"] : ["up", "left", "right", "down"];
    pad.forEach((name, i) => { if (value(i + 2) === 0) keys.add(name); });
    if (value(6) === 0) keys.add(right ? "shiftR" : "shiftL");
    if (value(7) === 0) keys.add(right ? "powerR" : "powerL");
    const lr = value(8);
    if (lr != null && Math.abs(zigzag(lr)) >= 100) keys.add(right ? "paddleR" : "paddleL");
    return keys;
  }
  if (message.type === 0x23) {
    const mask = value(1);
    if (mask == null) return null;
    for (const [bit, name] of RIDE_BITS) if ((mask & (1 << bit)) === 0) keys.add(name);
    return keys;
  }
  return null;
}

// What a button can do on the ride. Left and right step through the roads
// at a junction; anywhere else they shift gears where gears are manual, or
// move the riding line while gears are automatic.
export const BUTTON_ACTIONS = [
  ["none", "Nothing"], ["left", "Left road"], ["right", "Right road"],
  ["confirm", "Take the suggested road"], ["camera", "Next camera"], ["uturn", "U-turn"], ["pause", "Pause or resume"],
  ["lap", "Mark a lap"], ["easier", "Easier gear"], ["harder", "Harder gear"],
];
// [press, hold] for each button. Long presses turn round or pause.
export const DEFAULT_BUTTONS = {
  plus: ["right", "uturn"], minus: ["left", "pause"],
  left: ["left", "none"], right: ["right", "none"], up: ["confirm", "none"], down: ["camera", "none"],
  y: ["camera", "none"], z: ["none", "pause"], a: ["confirm", "none"], b: ["none", "uturn"],
  shiftL: ["left", "pause"], shiftR: ["right", "uturn"],
  paddleL: ["easier", "none"], paddleR: ["harder", "none"],
  powerL: ["none", "none"], powerR: ["lap", "none"],
};
const actionKeys = new Set(BUTTON_ACTIONS.map(([k]) => k));
// The saved choices over the defaults; anything unknown is left as the default.
export function buttonMap(saved) {
  const out = {};
  for (const [key, [press, hold]] of Object.entries(DEFAULT_BUTTONS)) {
    const mine = Array.isArray(saved?.[key]) ? saved[key] : [];
    out[key] = [actionKeys.has(mine[0]) ? mine[0] : press, actionKeys.has(mine[1]) ? mine[1] : hold];
  }
  return out;
}
export const BUTTONS_KEY = "astra:buttons";
export function savedButtons(storage = globalThis.localStorage) {
  try { return buttonMap(JSON.parse(storage?.getItem(BUTTONS_KEY) || "null")); } catch { return buttonMap(null); }
}
// Presses and long presses from the held-button reports of one controller.
// A button with nothing on its long press acts as it goes down; one with a
// long press acts on release, or as the hold passes `hold` ms (tick() is
// called meanwhile, as a controller sends nothing while a button stays down).
export function buttonPresses(map, { hold = 650 } = {}) {
  const down = new Map();
  const out = [];
  function emit(key, kind) {
    const action = map()[key]?.[kind === "hold" ? 1 : 0];
    if (action && action !== "none") out.push({ key, kind, action });
  }
  function tick(now) {
    for (const [key, d] of down) if (!d.done && now - d.at >= hold) { d.done = true; emit(key, "hold"); }
    return out.splice(0);
  }
  function feed(keys, now) {
    if (!keys) return tick(now);
    for (const key of keys) {
      if (down.has(key)) continue;
      const long = (map()[key]?.[1] || "none") !== "none";
      down.set(key, { at: now, done: !long });
      if (!long) emit(key, "press");
    }
    for (const [key, d] of [...down]) {
      if (keys.has(key)) continue;
      down.delete(key);
      if (!d.done) { if (now - d.at >= hold) emit(key, "hold"); else emit(key, "press"); }
    }
    return tick(now);
  }
  return { feed, tick, get held() { return down.size; }, reset() { down.clear(); out.length = 0; } };
}

// One step on the press, nothing while the button stays down, and nothing
// if both arrive together.
export function zwiftShift(held, view) {
  const now = zwiftButtons(view);
  if (!now) return { held, delta: 0 };
  const plus = now.plus && !held?.plus;
  const minus = now.minus && !held?.minus;
  return { held: now, delta: plus === minus ? 0 : plus ? 1 : -1 };
}

// Web Bluetooth's connect() waits for a sensor that is asleep or out of
// range, for ever on some systems. Give each attempt a deadline, and a way
// to end it sooner. The browser's own request can outlive both (Chrome does
// not end it on disconnect()), so the next attempt takes it up again where
// it is, and an answer nobody is waiting for hangs the link up. `shared`
// says another role is using the link, which must then be left up.
export const connectWithin = 15000;
const requests = new WeakMap();
export function reach(device, shared = () => false, ms = connectWithin) {
  let request = requests.get(device);
  if (!request) {
    request = { wanted: 0, server: (async () => device.gatt.connect())() };
    requests.set(device, request);
    const settle = () => { if (requests.get(device) === request) requests.delete(device); };
    request.server.then(settle, settle);
  }
  request.wanted++;
  let open = true, timer, drop;
  const close = () => { open = false; request.wanted--; clearTimeout(timer); };
  const hang = () => { if (!request.wanted && !shared()) device.gatt.disconnect(); };
  const server = new Promise((resolve, reject) => {
    drop = error => {
      if (!open) return;
      close(); hang(); reject(error);
    };
    timer = setTimeout(() => drop(new DOMException("The sensor did not answer.", "TimeoutError")), ms);
    request.server.then(found => {
      if (!open) return hang();
      close(); resolve(found);
    }, error => { if (open) { close(); reject(error); } });
  });
  return { server, drop };
}
// The browser's own answer to requestDevice, marked to tell it from a
// sensor that turns out to lack the profile: both are a NotFoundError.
const ask = (bluetooth, options) => bluetooth.requestDevice(options).catch(e => {
  try { e.asked = true; } catch { /* A frozen error keeps its name. */ }
  throw e;
});

// A Zwift Play set, or a Click for each hand, is two devices: `paired` holds
// the ids already linked, so the second pairing can't take the first again.
export const MAX_SHIFTERS = 2;
function fresh(device, paired) {
  if (paired?.has?.(device.id)) throw Error("That controller is already paired. Wake the other one and choose it.");
  return device;
}
export async function openZwiftShifter(bluetooth, { mac = false, onShift, onKeys, onGone, paired } = {}) {
  // Every report also goes out whole, as the buttons held, for the ride's
  // button actions (the same bytes on the web and through the Mac's bridge).
  const keysOf = event => { if (onKeys) { const keys = zwiftKeys(event.target.value); if (keys) onKeys(keys); } };
  if (mac) {
    const device = fresh(await bluetooth.requestDevice({ filters: [{ services: [MAC_SERVICE] }] }), paired);
    const server = await device.gatt.connect();
    const service = await server.getPrimaryService(MAC_SERVICE);
    const notify = await service.getCharacteristic(MAC_NOTIFY);
    let held = { plus: false, minus: false };
    const hear = event => {
      keysOf(event);
      const step = zwiftShift(held, event.target.value);
      held = step.held;
      if (step.delta) onShift?.(step.delta);
    };
    notify.addEventListener("characteristicvaluechanged", hear);
    device.addEventListener("gattserverdisconnected", () => onGone?.());
    await notify.startNotifications();
    return { device, async stop() { notify.removeEventListener("characteristicvaluechanged", hear); device.gatt.disconnect(); } };
  }
  const device = fresh(await ask(bluetooth, {
    filters: [{ services: [CLICK_SERVICE] }, { services: [PLAY_SERVICE] }],
  }), paired);
  const server = await reach(device).server.catch(e => {
    throw e.name === "TimeoutError" ? Error("The controller did not answer. Wake it and pair again.") : e;
  });
  let service;
  for (const id of [CLICK_SERVICE, PLAY_SERVICE]) {
    try { service = await server.getPrimaryService(id); break; } catch { /* The other service is the one this controller advertises. */ }
  }
  if (!service) throw Error("This controller did not offer its button service.");
  const rx = await service.getCharacteristic(RX_CHAR);
  const notify = await service.getCharacteristic(ASYNC_CHAR);
  // As the Mac host chooses: a controller that takes only acknowledged
  // writes drops an unacknowledged RideOn, and then never sends its buttons.
  const traits = rx.properties;
  if (rx.writeValueWithoutResponse && (!traits || traits.writeWithoutResponse || !traits.write)) await rx.writeValueWithoutResponse(RIDE_ON);
  else await rx.writeValueWithResponse(RIDE_ON);
  let held = { plus: false, minus: false };
  const hear = event => {
    keysOf(event);
    const step = zwiftShift(held, event.target.value);
    held = step.held;
    if (step.delta) onShift?.(step.delta);
  };
  notify.addEventListener("characteristicvaluechanged", hear);
  await notify.startNotifications();
  const stop = async () => {
    notify.removeEventListener("characteristicvaluechanged", hear);
    device.gatt.disconnect();
  };
  device.addEventListener("gattserverdisconnected", () => onGone?.());
  return { device, stop };
}


// Bluetooth SIG Heart Rate, Cycling Power, Cycling Speed and Cadence, and
// FTMS Indoor Bike Data. Fields are little-endian and the presence flags
// determine the offsets. Ignore a truncated notification as a whole.
export function decodeSensor(kind, v) {
  if (!v?.byteLength) return null;
  try {
    if (kind === "heart") {
      const flags=v.getUint8(0);
      if ((flags & 6) === 4) return {};
      return {hr:flags & 1 ? v.getUint16(1,true) : v.getUint8(1)};
    }
    const out={}, flags=kind==="cadence"?v.getUint8(0):v.getUint16(0,true);
    if (kind==="trainer") {
      let pos=2;
      const read = signed => {
        const n=signed?v.getInt16(pos,true):v.getUint16(pos,true);
        pos+=2;
        return n;
      };
      if (!(flags&1)) out.spd=read()/360;
      if (flags&2) pos+=2;
      if (flags&4) out.cad=read()/2;
      if (flags&8) pos+=2;
      if (flags&16) pos+=3;
      if (flags&32) out.resistance=read(true)/10;
      if (flags&64) out.pwr=Math.max(0,read(true));
      if (flags&128) pos+=2;
      if (flags&256) pos+=5;
      if (flags&512) out.hr=v.getUint8(pos++);
      // Even unused fields must fit. A truncated report cannot certify
      // that the trainer is still sending valid ride data.
      if (flags&1024) pos++; // metabolic equivalent
      if (flags&2048) pos+=2; // elapsed time
      if (flags&4096) pos+=2; // remaining time
      if (pos>v.byteLength) return null;
      return out;
    }
    const power=kind==="power";
    let pos=1;
    if (power) {
      out.pwr=Math.max(0,v.getInt16(2,true));
      pos=4+(flags&1?1:0)+(flags&4?2:0);
    }
    if (flags & (power?16:1)) {
      out.wheel=[v.getUint32(pos,true),v.getUint16(pos+4,true),power?2048:1024];
      pos+=6;
    }
    if (flags & (power?32:2)) {
      out.crank=[v.getUint16(pos,true),v.getUint16(pos+2,true),1024];
      pos+=4;
    }
    if (power) {
      // A partial CPS record must not override a complete trainer reading.
      // Extreme forces and torques each carry two signed 16-bit values.
      if (flags&64) pos+=4;
      if (flags&128) pos+=4;
      if (flags&256) pos+=3; // two packed 12-bit angles
      if (flags&512) pos+=2; // top dead spot
      if (flags&1024) pos+=2; // bottom dead spot
      if (flags&2048) pos+=2; // accumulated energy
      if (pos>v.byteLength) return null;
    }
    return out;
  } catch (e) {
    if (e instanceof RangeError) return null;
    throw e;
  }
}

export function revRate(before, after, wheel=false) {
  if (!before || !after) return null;
  const dt=(after[1]-before[1]) & 65535;
  const turns=wheel?(after[0]-before[0])>>>0:(after[0]-before[0])&65535;
  return dt && turns ? turns * after[2] / dt : null;
}

// FTMS rolling resistance in .0001 units. Texture follows the road position
// in metres, so the patches stay in place on a U-turn or a stop. These are
// broad changes in drag that a trainer can follow, not vibration commands.
function surfaceDrag(surface,position,texture){
  const feel=Number.isFinite(position)&&Number.isFinite(texture)?clamp(texture,0,1):0;
  const phase=feel?position*2*Math.PI:0;
  if(surface==="Gravel")return 100+feel*(7*Math.sin(phase/43)+3*Math.sin(phase/71));
  if(surface==="Cobbles")return 110-16*feel*Math.sin(phase/72)**2;
  if(surface==="Timber")return 60+5*feel*Math.sin(phase/32);
  return 45;
}

export function phoneGear(control,hasPlan,gear,t,cmd){
  if(control!=="terrain"||hasPlan||!Number.isInteger(gear)||gear!==cmd.gear||gear<1||gear>12||
     ![-1,1].includes(cmd.delta)||!t?.active||!t.owned||t.waiting||!t.ranges.terrain||
     (t.mode&&t.mode!=="terrain")||!t.fresh())return null;
  const next=gear+cmd.delta;
  return next>=1&&next<=12?next:null;
}
// Virtual speed still comes from measured power alone. Start every session
// on flat tarmac. Grade preview can only ease an existing uphill load.
// The trainer models its own air drag as 0.34 kg/m in still air and its own
// flywheel's momentum. Fold the difference from the virtual bike into the
// grade: drag area, air density, headwind, draft, and a real bike's momentum.
// The command keeps its usual form, so every host and trainer accepts it.
export const trainerCw=.34,trainerFlywheel=22;
export function feelGrade(feel){
  if(!feel)return 0;
  const {speed:v,accel=0,draft=0,head=0,air=1.1,cda,mass}=feel;
  if(![v,accel,draft,head,air,cda,mass].every(Number.isFinite)||mass<30||cda<=0||v<1)return 0;
  const rel=v+clamp(head,-15,15);
  const virtual=.5*clamp(air,.8,1.4)*cda*rel*Math.abs(rel)*(1-clamp(draft,0,.6));
  const momentum=clamp((mass-trainerFlywheel)*clamp(accel,-1.5,1.5),-.025*mass*9.81,.025*mass*9.81);
  return clamp((virtual-trainerCw*v*v+momentum)/(mass*9.81)*100,-4,4);
}
// Automatic gears. Shift the virtual gear to keep the legs turning between
// 80 and 95 rpm, a gear at a time, sooner the further the cadence has
// strayed. Past either end of the gears, trim the slope itself: easier on
// a ramp the lowest gear cannot manage, harder when the top gear spins
// out downhill. The trim is given back before the next shift. A rider who
// has stopped pedalling or is rolling to a halt is left alone.
// The road's share of the trainer load, in grade points, as terrainLoad
// scales it: descents at half strength where the bike has a feel model.
export const roadSlope=(grade,strength,feel)=>{
  const road=Number.isFinite(grade)?clamp(grade,-.4,.4):0;
  return (road<0&&feel?road*.5:road)*(Number.isFinite(strength)?clamp(strength,0,100):0);
};
export function holdCadence(last,{cad,gear,now,slope,low=80,high=95}){
  const state={gear:Number.isInteger(gear)?clamp(gear,1,12):6,trim:last?.trim||0,wait:last?.wait||0,
    load:last?.load,cad:Number.isFinite(cad)?cad:null,at:now};
  if(!Number.isFinite(slope))return state;
  const size=.35+.055*Math.abs(slope);
  // One number is learned: the load at which this rider spins inside the
  // band. It starts as whatever they are riding now, so nothing jumps.
  if(!Number.isFinite(state.load))state.load=slope+(state.gear-6)*size+state.trim;
  const dt=last?clamp((now-last.at)/1000,0,1):0;
  if(Number.isFinite(cad)&&cad>=35&&now>=state.wait){
    // Predict: judge the cadence where its trend will have it in a second
    // and a half. One already on its way back into the band needs no help.
    const rate=dt>0&&Number.isFinite(last?.cad)?clamp((cad-last.cad)/dt,-8,8):0;
    const soon=cad+rate*1.5;
    const settled=cad>=low&&cad<=high&&soon>=low-3&&soon<=high+3;
    const returning=cad<low&&soon>=low+2||cad>high&&soon<=high-2;
    if(!settled&&!returning){
      const far=cad<low-18||cad>high+18;
      const seen=cad<low?Math.min(cad,soon):cad>high?Math.max(cad,soon):soon;
      // One sized correction, then time for the trainer and the cadence
      // sensor to answer. Correcting on while they lag is what overshoots.
      // The load keeps to a rideable range, so resistance never vanishes
      // for a rider who simply prefers a slower or faster cadence.
      const next=state.load-clamp(((low+high)/2-seen)*.07,-1.2,1.2);
      state.load=state.load<-1.5||state.load>7?next:clamp(next,-1.5,7);
      state.wait=now+(far?1500:2500);
    }
  }
  // Feed forward, with no memory: choose the gear, and past the last gear
  // the trim, that turn the road arriving now into that load. The same
  // road always gives the same gear, whatever came before it.
  const offset=clamp(state.load-slope,-5*size-6,6*size+6),ideal=offset/size,held=state.gear-6;
  // The trim covers up to two gears' worth before a shift, so rolling
  // roads change gear in clear steps and not at every ripple.
  const shift=Math.abs(ideal-held)<2&&held>=-5&&held<=6?held:clamp(Math.round(ideal),-5,6);
  state.gear=shift+6;
  state.trim=clamp(offset-shift*size,-6,6);
  return state;
}
export function terrainLoad(last,now,{grade,ahead,strength=50,gear,trim=0,surface,position,texture,feel,lead=0}){
  const dt=last?clamp((now-last.time)/1000,0,1):0;
  const scale=Number.isFinite(strength)?clamp(strength,0,100):0;
  // Aim at where the wheel will be once the trainer has responded.
  const lookahead=typeof ahead==="function"&&lead>0?ahead(clamp(lead,0,1.5)):grade;
  const road=Number.isFinite(lookahead)?clamp(lookahead,-.4,.4):0;
  // Climbs at the chosen strength; descents at half of it, where trainers feel least like a road.
  const slope=(road<0&&feel?road*.5:road)*scale+(scale>0?feelGrade(feel):0);
  const shift=Number.isInteger(gear)?clamp(gear,1,12)-6:0;
  const load=g=>clamp(g+shift*(.35+.055*Math.abs(g))+(Number.isFinite(trim)?clamp(trim,-6,6):0),-8,10);
  const current=load(slope);
  // Weight the next four half-second samples towards the front wheel.
  // Cap relief per sample so a steep dip two seconds away cannot trigger
  // the entire crest correction, even just before a fork or U-turn.
  const limit=Math.max(0,Math.min(1.2,current,slope));
  const relief=g=>Number.isFinite(g)?clamp((current-load(clamp(g,-.4,.4)*scale))*.5,0,limit):0;
  let crest=0;
  if(limit>0&&dt>0){
    if(typeof ahead==="function"){
      for(let i=1;i<=4;i++)crest+=relief(ahead(i*.5))*(5-i)/10;
    }else crest=relief(ahead);
  }
  const target=current-crest;
  const drag=surfaceDrag(surface,position,texture);
  const previous=last?.grade??0,rolling=last?.rolling??45;
  // Ease into the final fraction of a slope without chasing sensor-sized
  // fluctuations. Snap only within half a transmitted gradient step.
  const eased=Math.abs(target-previous)<.05?target:target+(previous-target)*Math.exp(-dt/.55);
  // Ease into a new uphill ramp from a steady load. Limit the increase
  // in rise rate to 1.2 percentage points/s² without delaying unloading.
  const rise=slope>previous&&last?.rise!=null?Math.min(1.2,last.rise+1.2*dt):1.2;
  const next=clamp(eased,previous-1.8*dt,previous+rise*dt);
  return {time:now,grade:next,rise:dt>0?Math.max(0,next-previous)/dt:null,
    rolling:clamp(drag,rolling-20*dt,rolling+20*dt)};
}

// Down to 70% over about six seconds below 60 rpm; back over about three.
// No cadence reading leaves the target alone.
export function easeErg(last,cad,now){
  const dt=last.at?clamp((now-last.at)/1000,0,1):0;
  if(!Number.isFinite(cad)||cad<=0)return {factor:last.factor,at:now};
  const factor=cad<60?Math.max(.7,last.factor-.05*dt):Math.min(1,last.factor+.1*dt);
  return {factor,at:now};
}

// ---- The trainer contract (re-exported by astra-contract.js) ----
// What the engine may send to a host. The Mac app's Swift checks are
// generated from it by .tools/astra-mac/contract.mjs (Contract.swift), and a
// unit test fails if that copy is out of date.
/**
 * @typedef {{grade:[number,number],crr:[number,number],cw:[number,number],wind:[number,number]}} Simulation
 * FTMS Set Indoor Bike Simulation Parameters (opcode 17). Grade is signed
 * hundredths of a percent, Crr is .0001 units, Cw is .01 kg/m and wind is
 * mm/s. The trainer's air drag stays at .34 kg/m in still air: Astra folds
 * the virtual bike's air, draft and momentum into the grade, because its
 * speed comes from measured power, not from the trainer's flywheel.
 */

export const FTMS = Object.freeze({
  service: 0x1826,
  control: 0x2AD9,
  // Exact byte length of every control-point opcode a host forwards.
  sizes: Object.freeze({0:1, 1:1, 2:3, 3:3, 4:3, 5:3, 6:2, 7:1, 8:2, 17:7, 18:3, 19:2, 20:3}),
  // Stop/pause (8) and spin down (19) take only these parameters.
  parameters: Object.freeze({8:[1,2], 19:[1,2]}),
  /** @type {Simulation} */
  simulation: Object.freeze({grade:[-800,1000], crr:[45,110], cw:[34,34], wind:[0,0]}),
  // Cycling Power Control Point: only the offset-compensation request.
  power: Object.freeze({service:0x1818, control:0x2A66, bytes:[12]})
});

const within = (/** @type {number} */ n, /** @type {readonly number[]} */ [lo,hi]) => n>=lo && n<=hi;

/**
 * The host's own statement of what it accepts. Older hosts state nothing:
 * they get the contract they were built with, version 1.
 * @param {any} host the Bluetooth object the engine was given
 * @returns {{version:number, kind:string, simulation:Simulation}}
 */
export function hostContract(host) {
  const stated = host?.contract;
  // Never read navigator.bluetooth here: the Mac app makes that an error.
  const kind = typeof stated?.kind==="string" ? stated.kind : "host";
  const version = Number.isInteger(stated?.version) && stated.version>0 ? stated.version : 1;
  /** @type {Simulation} */
  const simulation = {...FTMS.simulation};
  // A host may narrow a range, never widen it past what this engine knows.
  for (const key of /** @type {(keyof Simulation)[]} */ (Object.keys(simulation))) {
    const range = stated?.simulation?.[key];
    if (Array.isArray(range) && range.length===2 && range.every(Number.isInteger) && range[0]<=range[1]) {
      const lo = Math.max(simulation[key][0], range[0]), hi = Math.min(simulation[key][1], range[1]);
      if (lo<=hi) simulation[key] = [lo,hi];
    }
  }
  return {version, kind, simulation};
}

/**
 * The same check a host makes before it writes to a trainer.
 * @param {ArrayLike<number>} bytes
 * @param {number} uuid
 * @param {number} service
 * @param {Simulation} [simulation]
 */
export function validWrite(bytes, uuid, service, simulation=FTMS.simulation) {
  const b = Array.from(bytes);
  if (!b.length || !b.every(n=>Number.isInteger(n) && n>=0 && n<=255)) return false;
  if (uuid===FTMS.power.control && service===FTMS.power.service)
    return b.length===FTMS.power.bytes.length && b.every((n,i)=>n===FTMS.power.bytes[i]);
  if (uuid!==FTMS.control || service!==FTMS.service) return false;
  const op = b[0];
  if (/** @type {Record<number,number>} */ (FTMS.sizes)[op]!==b.length) return false;
  if (op===17) {
    const wind = (b[1]|(b[2]<<8))<<16>>16, grade = (b[3]|(b[4]<<8))<<16>>16;
    return within(wind, simulation.wind) && within(grade, simulation.grade)
      && within(b[5], simulation.crr) && within(b[6], simulation.cw);
  }
  const allowed = /** @type {Record<number,number[]>} */ (FTMS.parameters)[op];
  return !allowed || allowed.includes(b[1]);
}

/**
 * Set Indoor Bike Simulation Parameters within the host's ranges.
 * @param {number} percent road grade
 * @param {number} rolling Crr in .0001 units
 * @param {Simulation} [simulation]
 */
export function simulationBytes(percent, rolling, simulation=FTMS.simulation) {
  const [lo,hi] = simulation.grade;
  const grade = Math.max(lo, Math.min(hi, Math.round(percent*10)*10));
  const crr = Number.isFinite(rolling) ? Math.max(simulation.crr[0], Math.min(simulation.crr[1], Math.round(rolling))) : simulation.crr[0];
  const cw = Math.max(simulation.cw[0], Math.min(simulation.cw[1], 34));
  return {target: grade/100, bytes: new Uint8Array([17, 0, 0, grade&255, (grade>>8)&255, crr, cw])};
}


export function trainerCommand(mode, value, range, rolling=45) {
  if (!range || !Number.isFinite(value)) throw Error("Choose a valid trainer target.");
  // FTMS Set Indoor Bike Simulation Parameters. Signed hundredths of a percent,
  // still air, Crr in .0001 units and wind resistance .34. Never combined with ERG.
  // A trainer reached through a host takes that host's stated ranges.
  if (mode==="terrain") return simulationBytes(value,rolling,range?.grade?range:undefined);
  const {min,max,step}=range;
  if (!["level","erg"].includes(mode) || ![min,max,step].every(Number.isFinite) || step<=0 || min>=max)
    throw Error("Invalid trainer settings.");
  const units=mode==="erg"?1:10;
  const n=min+clamp(Math.round((value*units-min)/step),0,Math.floor((max-min)/step))*step;
  return { target:n/units, bytes:new Uint8Array([mode==="erg"?5:4,n&255,(n>>8)&255]) };
}

// Observe ordinary, accepted ERG steps only. Bracket threshold crossings
// between actual trainer reports, without interpolating the rider's effort
// or treating the time of a Bluetooth reply as a change in resistance.
function observeErg(control,samples) {
  const {sent,from,delta}=control.change;
  const last=samples.at(-1);
  if(last.now<=sent)return;
  const start=samples.findIndex(v=>v.now>sent);
  const reject=()=>{control.change=null;};
  if(start<3||last.now-sent>6000)return reject();
  // Three steady readings at the old target. Reject long gaps, coasting,
  // overshoots and reversals rather than attributing them to smoothing.
  let early,late,previous=sent,peak=0;
  for(let i=start-3;i<samples.length;i++){
    const {now,n}=samples[i],progress=(n-from)/delta;
    if(n<=0||i>start-3&&now-samples[i-1].now>1500)return reject();
    if(i<start){
      if(Math.abs(progress)>.08)return reject();
      continue;
    }
    if(progress<peak-.1||progress>1.1)return reject();
    peak=Math.max(peak,progress);
    if(!early&&progress>=.1)early=[previous,now];
    if(!late&&progress>=.9)late=[previous,now];
    else if(late){
      if(progress>=.9)control.transition={
        response:[late[0]-sent,late[1]-sent],
        smoothing:[Math.max(0,late[0]-early[1]),late[1]-early[0]]
      };
      control.change=null;
      return;
    }
    previous=now;
  }
}

// CPS on a trainer can supply useful riding data on its own. Control
// safety uses item.received, which only FTMS motion reports can advance.
function lastRidingData(item){
  const power=item?.values?.pwr?.now;
  return power==null?item?.received:Math.max(power,item.received??power);
}

// Use the same valid, gap-delimited sample window in setup and during a
// ride. Don't copy the notification history into the live recorder loop.
export function trainerReports(item,now) {
  if(!item)return;
  const power=item.powerSamples;
  const lastPower=power?.at(-1)?.now??-Infinity;
  const watts=now-lastPower<staleAfter;
  const times=watts?power:item.motionTimes;
  // Report the FTMS feed independently. A still-live meter, even one
  // inside this turbo, does not mean it is safe to resume resistance.
  const fresh=Number.isFinite(item.received)&&now-item.received<staleAfter;
  let count=0,gap=0,latest=watts?lastPower:times?.at(-1),first=latest;
  if(fresh&&times)for(let i=times.length-2;i>=0;i--){
    const at=watts?times[i].now:times[i];
    if(first-at>=staleAfter||!watts&&at<=lastPower)break;
    gap=Math.max(gap,first-at);first=at;count++;
  }
  const span=latest-first;
  const rate=count>=4&&span>=2000?1000*count/span:undefined;
  return {fresh,reply:item.control?.replies?.at(-1),rate,watts,irregular:!!rate&&gap>2*span/count};
}

// One connection only. No hardware profile, probe command or assumed
// refresh rate. Use the actual usable, step-aligned FTMS target ranges.
export function trainerDetails(item,now) {
  const t=item.control,r=t?.ranges||{},lines=[];
  const {fresh,rate,watts,irregular}=trainerReports(item,now);
  if(item.received==null)lines.push("Pedal to check the reporting rate.");
  else if(!fresh)lines.push("Ride data stopped. Check the trainer connection.");
  else if(!rate)lines.push("Measuring the reporting rate…");
  else {
    lines.push((watts?"Trainer power":"Ride data")+" · ~"+rate.toFixed(1)+" Hz"+
      (irregular?" · Uneven updates. Check the signal if this persists.":rate<1.5?" · Short surges may be missed.":""));
  }
  if(!watts&&item.powerSamples?.length&&fresh)
    lines.push("Trainer power stopped. Speed or cadence is still coming through.");
  if(r.erg)lines.push("ERG · "+r.erg.min+"–"+r.erg.max+" W in "+r.erg.step+" W steps");
  if(r.level)lines.push("Resistance · "+r.level.min/10+"–"+r.level.max/10+" in steps of "+r.level.step/10);
  if(r.terrain)lines.push("Terrain · Astra sends −8% to +10%. The trainer may limit the slope.");
  if(!r.erg&&!r.level&&!r.terrain)lines.push("Ride data only. Resistance control unavailable.");
  if(t?.replies?.length){
    const sorted=t.replies.slice().sort((a,b)=>a-b);
    const middle=(sorted.length-1)/2,median=(sorted[Math.floor(middle)]+sorted[Math.ceil(middle)])/2;
    lines.push("Control reply · ~"+Math.round(median)+" ms"+
      (sorted.length===1?" · One sample":" · "+sorted.length+" commands"));
  }
  if(t?.transition){
    const range=([a,b])=>Math.floor(a/100)/10+"–"+Math.ceil(b/100)/10+" s";
    lines.push("Last clear ERG step · 90% response in "+range(t.transition.response),
      "Estimated smoothing · "+range(t.transition.smoothing)+" from 10% to 90%. Includes rider effort and trainer response.");
  }else if(r.erg)lines.push("Power response and smoothing need a steady ERG interval change of at least 40 W.");
  return lines;
}

// Only one control point procedure may be pending. A successful write is
// not an acknowledgement. Wait for the matching Result Code indication.
export class Trainer {
  constructor(point, ranges, lost, machine, canSpin=false) {
    this.point=point;
    this.ranges=ranges;
    this.lost=lost;
    this.session=0;
    this.dataGaps=0;
    this.queue=Promise.resolve();
    this.response=e=>{
      const v=e.target.value;
      if (v.byteLength<3 || v.getUint8(0)!==0x80 || v.getUint8(1)!==this.pending?.op) return;
      this.pending.finish(v.getUint8(2),v);
    };
    point.addEventListener("characteristicvaluechanged",this.response);
    // Machine Status is separate from both measurement notifications and
    // control-point replies. Another app can take over a still-connected bike.
    this.machine=machine;
    if(canSpin)this.spin=machine;
    this.status=e=>{
      const v=e.target.value;
      if(!v?.byteLength)return;
      const op=v.getUint8(0);
      let reason;
      if(op===0xff)reason="Trainer control lost. Check the trainer before resuming.";
      else if(op===1)reason="Trainer reset. Check the trainer before resuming.";
      else if(op===2)reason="Paused at the trainer.";
      else if(op===3)reason="Trainer stopped. Check the safety key before resuming.";
      else return;
      // An app-requested pause can also produce a status notification.
      const running=this.active||this.starting||this.calibrating;
      if(op===2&&(!running||this.pending?.op===8))return;
      // A paused session can still own control when another app takes over.
      const interrupted=running||(this.owned&&this.pending?.op!==8);
      this.owned=false;
      if(!interrupted)return;
      // Invalidate the session before a late reply can advance the queue.
      // Neither a stop nor a spin-down cancel belongs on a revoked link.
      this.pending?.abort();
      if(this.calibrating)this.endSpin(reason);
      else this.stop();
      this.lost(reason);
    };
    machine?.addEventListener("characteristicvaluechanged",this.status);
  }
  call(bytes) {
    return new Promise((resolve,reject)=>{
      const finish=(code,reply)=>{
        if (this.pending?.finish!==finish) return;
        clearTimeout(timeout);
        this.pending=null;
        if(code===5)this.owned=false;
        if (code===1) resolve(reply);
        else if(code==null)reject(new DOMException("Trainer interrupted.","AbortError"));
        else reject(Error(code===5?"Trainer control denied. Check whether another app is connected.":code===0?"Trainer did not respond.":"The trainer refused the command."));
      };
      const timeout=setTimeout(()=>finish(0),4000);
      this.pending={op:bytes[0],finish,abort:()=>finish(null)};
      const write=this.point.writeValueWithResponse || this.point.writeValue;
      try { Promise.resolve(write.call(this.point,new Uint8Array(bytes))).catch(()=>finish(0)); }
      catch { finish(0); }
    });
  }
  calibrate(report){
    if(!this.spin||this.calibrating||this.starting||this.active)return;
    const token=++this.session;
    this.calibrating=true;
    let waiting;
    const done=(message,cancel=false)=>{
      if(!this.calibrating||token!==this.session)return;
      clearTimeout(waiting);
      this.calibrating=false;
      this.endSpin=this.cancelSpin=null;
      this.spin.removeEventListener("characteristicvaluechanged",status);
      if(cancel)this.queue=this.queue.then(()=>this.owned?this.call([19,2]):null).catch(()=>{});
      this.stop();
      report(message,true);
    };
    const status=e=>{
      const v=e.target.value;
      if(v.byteLength<2||v.getUint8(0)!==20)return;
      switch(v.getUint8(1)){
        case 2:done("Trainer confirmed calibration.");break;
        case 3:done("Calibration failed. Check the trainer and try again.");break;
        case 4:report("Stop pedalling and let the wheel coast.");break;
      }
    };
    this.spin.addEventListener("characteristicvaluechanged",status);
    this.endSpin=done;
    this.cancelSpin=()=>done("Calibration cancelled.",true);
    waiting=setTimeout(()=>done("Calibration timed out. Check the trainer.",true),120000);
    report("Requesting spin-down…");
    this.queue=this.queue.then(async()=>{
      if(token!==this.session)return;
      await this.call([0]);
      if(token!==this.session)return;
      this.owned=true;
      const reply=await this.call([19,1]);
      if(token!==this.session)return;
      if(reply.byteLength<7)return done("Trainer didn’t provide a target speed.",true);
      const lo=reply.getUint16(3,true)/100,hi=reply.getUint16(5,true)/100;
      if(!lo||lo>hi||hi>100)return done("Check the trainer’s calibration instructions.",true);
      report("Pedal to "+lo+"–"+hi+" km/h. Watch for the coast signal.");
    }).catch(e=>done(e.message));
  }
  begin({reading,recover=false}={}) {
    const id=++this.session;
    this.change=null;
    this.reading=reading;
    this.started=performance.now();
    this.dataExpired=false;
    this.ramp=recover?{}:null;
    this.waiting=false;
    this.starting=true;
    this.active=false;
    this.target=null;
    this.terrain=null;
    this.lastCommand=null;
    this.mode=null;
    this.queue=this.queue.then(async()=>{
      if (id!==this.session) return;
      await this.call([0]); // Request control
      if (id!==this.session) return;
      this.owned=true;
      await this.call([7]); // Start / Resume
      if (id===this.session) {this.starting=false;this.active=true;}
    }).catch(e=>this.fail(id,e));
    return this.queue;
  }
  // A control-point acknowledgement says nothing about live ride data.
  // Gate both new requests and queued writes on this trainer's own stream.
  fresh(now=performance.now()){
    if(!this.reading)return true;
    const last=this.reading();
    // Once the stop deadline is crossed, block every write until the
    // recorder can pause. A late measurement cannot cancel that stop.
    if(now-Math.max(this.started,last??0)>=stopAfter)this.dataExpired=true;
    if(!this.dataExpired&&Number.isFinite(last)&&now-last<staleAfter){
      this.waiting=false;
      return true;
    }
    this.want=null;
    if(!this.waiting&&(Number.isFinite(last)||now-this.started>=staleAfter)){
      this.waiting=true;
      this.dataGaps++;
      this.change=null;
      // The bike may have shed its load. Re-enter on flat tarmac or at a
      // low setpoint, even if the previous command would be identical.
      this.terrain=this.lastCommand=this.target=null;
      this.ramp={};
    }
    return false;
  }
  follow(road,now) {
    // Do not accumulate increases while a slow control point is busy.
    if(!this.active||this.updating||!this.ranges.terrain||this.mode&&this.mode!=="terrain")return;
    if(!Number.isFinite(now)||!this.fresh(now)||this.terrain&&now-this.terrain.time<400)return;
    // Lead by this trainer's measured reply time plus about half a motor response.
    const replies=(this.replies||[]).slice().sort((a,b)=>a-b);
    const reply=replies.length?replies[replies.length>>1]:250;
    this.terrain=terrainLoad(this.terrain,now,road.feel?{...road,lead:reply/1000+.35}:road);
    return this.set("terrain",this.terrain.grade,this.terrain.rolling);
  }
  set(mode,value,rolling) {
    // Changing FTMS modes requires a new session after pause or release.
    if (!this.active || this.mode && this.mode!==mode) return;
    const id=this.session,range=this.ranges[mode],now=performance.now();
    if(!this.fresh(now)||this.ramp&&this.updating)return;
    let cmd=trainerCommand(mode,value,range,rolling);
    if(this.ramp&&mode!=="terrain"){
      // Follow the current workout, never a backlog of missed intervals.
      // Carry fractional steps for coarse FTMS levels and cap late replies.
      const watts=mode==="erg",rate=watts?20:.5;
      const limit=(this.ramp.value??(watts?60:0))+rate*clamp((now-(this.ramp.time??now))/1000,0,1);
      if(cmd.target>limit){
        cmd=trainerCommand(mode,limit,range);
        this.ramp={value:limit,time:now};
      }else this.ramp=null;
    }else if(mode==="terrain")this.ramp=null;
    this.mode=mode;
    this.want=cmd;
    if (this.updating) return;
    this.updating=true;
    this.queue=this.queue.then(async()=>{
      while (this.want && id===this.session && this.active && this.fresh()) {
        const next=this.want;
        this.want=null;
        if (this.lastCommand && next.bytes.every((b,i)=>b===this.lastCommand[i])) continue;
        this.change=null;
        const sent=performance.now(),gaps=this.dataGaps;
        // One missed reply is a Bluetooth hiccup, not a lost trainer: ask
        // again, twice, before giving up control and pausing the ride.
        let stale=false;
        for(let tries=0;;tries++){
          try{await this.call(next.bytes);break;}
          catch(e){
            if(e.name==="AbortError"||!this.owned||tries>=2||id!==this.session||!this.active)throw e;
            await new Promise(done=>setTimeout(done,300));
            if(id!==this.session||!this.active)throw e;
            // Readings lapsed meanwhile: that target is from before the gap.
            if(gaps!==this.dataGaps||this.waiting||!this.fresh()){stale=true;break;}
          }
        }
        if(stale)continue;
        // Readings can resume before a pre-dropout command is acknowledged.
        if (id===this.session && gaps===this.dataGaps && !this.waiting && this.fresh()) {
          const replies=this.replies??=[];
          replies.push(performance.now()-sent);
          if(replies.length>9)replies.shift();
          if(mode==="erg"&&Number.isFinite(this.target)&&Math.abs(next.target-this.target)>=40)
            this.change={sent,from:this.target,delta:next.target-this.target};
          this.target=next.target;
          this.lastCommand=next.bytes;
        }
      }
    }).catch(e=>this.fail(id,e)).finally(()=>{this.updating=false;});
    return this.queue;
  }
  fail(id,e) {
    if (id!==this.session) return;
    this.stop();
    this.lost(e.message);
  }
  stop(pause=false) {
    ++this.session;
    this.change=null;
    this.dataExpired=false;
    this.starting=this.active=false;
    this.ramp=this.terrain=this.reading=null;
    this.waiting=false;
    this.want=null;
    this.target=null;
    this.queue=this.queue.then(async()=>{
      if (!this.owned) return;
      try { await this.call([8,pause?2:1]); }
      catch(e) {
        // Disconnect or revocation already cancelled the queue and reported why.
        if(e.name==="AbortError")return;
        // A quick Resume or spin-down may already be queued behind this
        // stop. Cancel it and let the Mac watchdog expire if still armed.
        this.owned=false;
        const reason="Check the trainer. Stop it manually if needed.";
        if(this.calibrating)this.endSpin(reason);
        else if(this.starting)this.stop();
        this.lost(reason);
        return false;
      }
      if (!pause) this.owned=false;
      return true;
    });
    return this.queue;
  }
  disconnect() {
    this.owned=false;
    this.change=null;
    this.endSpin?.("Trainer disconnected.");
    ++this.session;
    this.starting=this.active=false;
    this.ramp=this.terrain=this.reading=null;
    this.waiting=false;
    this.want=this.target=null;
    this.pending?.abort();
    this.point.removeEventListener("characteristicvaluechanged",this.response);
    this.machine?.removeEventListener("characteristicvaluechanged",this.status);
  }
}

async function controlFor(service,lost,item,simulation) {
  const features=await (await service.getCharacteristic(0x2acc)).readValue();
  // Fitness Machine Features bit 14 advertises measured power. The
  // separate target-setting bits describe resistance control only.
  item.supportsPower=!!(features.getUint32(0,true)&(1<<14));
  const flags=features.getUint32(4,true), ranges={};
  for(const [mode,flag,uuid] of [["erg",8,0x2ad8],["level",4,0x2ad6]]) {
    if (!(flags&flag)) continue;
    try {
      const v=await (await service.getCharacteristic(uuid)).readValue();
      const low=v.getInt16(0,true), high=v.getInt16(2,true), step=v.getUint16(4,true);
      if (!step || high-low<step) continue;
      // The FTMS power range is signed. Intersect it with the rider's 0–2000 W
      // range without shifting the increments away from the device's origin.
      const min=mode==="erg"&&low<0?low+Math.ceil(-low/step)*step:low;
      const ceiling=mode==="erg"?Math.min(2000,high):high;
      const max=min+Math.floor((ceiling-min)/step)*step;
      if (min<max) ranges[mode]={min,max,step};
    } catch { /* Measurement-only trainers can omit either target range. */ }
  }
  if (flags & (1<<13)) ranges.terrain=simulation||true;
  if (!Object.keys(ranges).length&&!(flags&(1<<15))) return null;
  const point=await service.getCharacteristic(0x2ad9);
  await point.startNotifications();
  let machine;
  try{
    const status=await service.getCharacteristic(0x2ada);
    await status.startNotifications();
    machine=status;
  }catch{ /* Some trainers provide control-point responses only. */ }
  return new Trainer(point,ranges,lost,machine,!!(flags&(1<<15)));
}

// Cycling Power Control Point. Offset compensation is a separate procedure
// from an FTMS spin-down and requires an explicit rider request.
export async function zeroOffset(point) {
  await point.startNotifications();
  let listener,timeout;
  try{
    return await new Promise((resolve,reject)=>{
      listener=e=>{
        const v=e.target.value;
        if(v.byteLength<3||v.getUint8(0)!==32||v.getUint8(1)!==12)return;
        if(v.getUint8(2)===1&&v.byteLength>=5)resolve(v.getInt16(3,true));
        else reject(Error("Power meter did not confirm the zero offset."));
      };
      point.addEventListener("characteristicvaluechanged",listener);
      timeout=setTimeout(()=>reject(Error("Power meter didn’t respond.")),15000);
      Promise.resolve(point.writeValueWithResponse(new Uint8Array([12]))).catch(reject);
    });
  }finally{
    point.removeEventListener("characteristicvaluechanged",listener);
    clearTimeout(timeout);
    await point.stopNotifications().catch(()=>{});
  }
}
// What to tell the rider when a pairing they asked for fails. Nothing ("")
// only when they closed the browser's chooser themselves. A browser that
// cannot scan (no adapter, Bluetooth blocked for the site or by policy)
// refuses with the same error name and no chooser: say so.
export function pairFailure(e,{mac=false,remembered=false,name="Sensor",controller=false}={}){
  if(remembered)return name+" unavailable. Wake the sensor or pair again.";
  // Only this app's own wording is fit to show. A browser's is not.
  const own=e&&!(typeof DOMException==="function"&&e instanceof DOMException)&&typeof e.message==="string"?e.message:"";
  if(mac)return e?.message||(controller?"Couldn’t pair the controller. Wake it and close other training apps.":"Check Bluetooth access for Astra in System Settings.");
  if(e?.asked&&e.name==="NotFoundError")return /cancel/i.test(e.message||"")?"":
    "Bluetooth is off or blocked in this browser. Turn it on, allow it for this site, then pair again.";
  return controller?own||"Couldn’t pair the controller. Wake it and close other training apps.":
    "Couldn’t pair. Wake the sensor, close other training apps and try again.";
}
// getDevices returns only previously granted origins. Never retry a stale
// permission through requestDevice, which would reopen the browser picker.
async function approvedDevice(bluetooth,id){
  if(typeof id!=="string"||!id||!bluetooth?.getDevices)throw Error("Pair this sensor again.");
  const found=(await bluetooth.getDevices()).find(device=>device.id===id);
  if(!found)throw new DOMException("Pair this sensor again.","NotAllowedError");
  return found;
}

// Use the measurement clock, not the GATT connection flag. A trainer can
// supply speed/cadence without watts, or continue sending only heart rate.
export function sensorLink(kind,item,now) {
  const reading=kind==="power"?item.values.pwr?.now:lastRidingData(item);
  const age=now-(reading??item.connectedAt);
  if(reading!=null&&age<staleAfter)return "live";
  if(age>=6000)return "silent";
  return reading!=null||age>=staleAfter?"stale":"waiting";
}

export class Sensors {
  constructor(bluetooth=globalThis.navigator?.bluetooth,grantsOnly=false){this.bluetooth=bluetooth;this.grantsOnly=grantsOnly;}
  // Ask the host once what it accepts (the device gateway's handshake).
  // A host that refuses or doesn't answer within a second keeps contract 1.
  contract(){
    const wait=new Promise(done=>setTimeout(done,1000,null));
    return this.stated??=Promise.race([Promise.resolve(this.bluetooth?.describe?.()).catch(()=>null),wait])
      .then(stated=>hostContract(stated?{contract:stated}:this.bluetooth));
  }
  devices=new Map();
  pending=new Set();
  reaching=new Map();
  disposed=false;
  // End a connection attempt that is still waiting for its sensor.
  cancel(kind){this.reaching.get(kind)?.drop(new DOMException("Pairing cancelled.","AbortError"));}
  async pair(kind,changed,lost,remembered,sessionDevice,valid=()=>true) {
    if (this.disposed || this.pending.has(kind) || this.devices.has(kind)) return;
    this.pending.add(kind);
    const [serviceID,measurement]=services[kind];
    let device, item;
    try {
      // Where getDevices is unavailable the original, user-selected handle
      // is the only web capability that can be reused within this recorder.
      // A saved ID alone must never open a browser chooser.
      if(remembered&&this.grantsOnly&&!this.bluetooth?.getDevices&&sessionDevice?.id===remembered)
        device=sessionDevice;
      else if(remembered&&(this.grantsOnly||this.bluetooth.getDevices))
        device=await approvedDevice(this.bluetooth,remembered);
      else device=await ask(this.bluetooth,{filters:[{services:[serviceID]}],
        ...(kind==="trainer"?{optionalServices:[services.power[0]]}:{}),...(remembered?{remembered}:{})});
      if (this.disposed||!valid()) throw new DOMException("Pairing cancelled.","AbortError");
      const attempt=reach(device,()=>[...this.devices.values()].some(i=>i.device===device)||
        [...this.reaching.values()].some(other=>other!==attempt&&other.device===device));
      attempt.device=device;
      this.reaching.set(kind,attempt);
      let server;
      try{server=await attempt.server;}
      finally{if(this.reaching.get(kind)===attempt)this.reaching.delete(kind);}
      if(this.disposed||!valid())throw new DOMException("Pairing cancelled.","AbortError");
      const service=await server.getPrimaryService(serviceID);
      const ch=await service.getCharacteristic(measurement);
      item={ch,device,server,values:{}};
      item.control=kind==="trainer"?await controlFor(service,lost,item,(await this.contract()).simulation).catch(()=>null):null;
      if(kind==="power"&&device.diagnostics){
        try{
          const features=await (await service.getCharacteristic(0x2a65)).readValue();
          if(features.getUint32(0,true)&512)item.zero=await service.getCharacteristic(0x2a66);
        }catch{}
      }
      let starting=true;
      item.read=e=>{
        if(!starting||valid())this.read(item,kind,e.target.value,Number.isFinite(e.astraCapturedAt)?e.astraCapturedAt:performance.now());
      };
      item.gone=()=>{
        if (this.devices.get(kind)!==item) return;
        this.remove(kind);
        if(starting&&!valid())return;
        if (kind==="trainer") lost("Trainer disconnected. Check resistance before resuming.",device,item);
        else changed(kind+" disconnected",device);
      };
      if (this.disposed || !valid() || !device.gatt.connected) throw Error("Device disconnected.");
      this.devices.set(kind,item);
      device.addEventListener("gattserverdisconnected",item.gone);
      ch.addEventListener("characteristicvaluechanged",item.read);
      item.connectedAt=performance.now();
      await ch.startNotifications();
      if (this.disposed || !valid() || this.devices.get(kind)!==item || !device.gatt.connected) throw Error("Device disconnected.");
      starting=false;
    } catch (err) {
      if (item) {
        if (this.devices.get(kind)===item) this.remove(kind);
        else item.control?.disconnect();
      }
      if (device && ![...this.devices.values()].some(i=>i.device===device)) device.gatt?.disconnect();
      throw err;
    } finally { this.pending.delete(kind); }
  }
  // Some turbos supply speed via FTMS but watts on the same device's
  // Cycling Power Service. Probe it once after allowing the first FTMS
  // frame through. This is part of the trainer, never a second saved role.
  async checkTrainerPower(now){
    const item=this.devices.get("trainer");
    if(!item?.server||item.probedPower||item.values.pwr||this.pending.size||
      now-item.connectedAt<500||item.control?.pending||item.control?.calibrating||
      this.devices.get("power")?.device===item.device)return;
    item.probedPower=true;
    const stillHere=()=>this.devices.get("trainer")===item;
    try{
      const [serviceID,uuid]=services.power;
      const service=await item.server.getPrimaryService(serviceID);
      const ch=await service.getCharacteristic(uuid);
      if(!stillHere()||item.values.pwr||ch===item.ch||
        ch.properties?.notify===false&&!ch.properties.indicate||
        this.devices.get("power")?.device===item.device)return;
      const read=e=>{
        if(!stillHere())return;
        const at=Number.isFinite(e.astraCapturedAt)?e.astraCapturedAt:performance.now();
        // Prefer fresh FTMS watts (including zero). A CPS packet must
        // never extend the trainer-control heartbeat or mask FTMS loss.
        if(at<0||at<item.values.pwr?.now||at-item.ftmsPowerAt<staleAfter)return;
        const n=decodeSensor("power",e.target.value)?.pwr;
        if(Number.isFinite(n)&&n>=0&&n<=4000)this.power(item,n,at);
      };
      item.cps={ch,read};
      ch.addEventListener("characteristicvaluechanged",read);
      await ch.startNotifications();
      if(stillHere())item.supportsPower=true;
    }catch{
      // Older grants and measurement-only FTMS devices need no new prompt.
      if(item.cps)item.cps.ch.removeEventListener("characteristicvaluechanged",item.cps.read);
      delete item.cps;
    }
  }
  power(item,n,now){
    // Keep only a short, device-local history. No raw radio stream in
    // the recording, shared presence, Companion or recovery data.
    const samples=item.powerSamples??=[];
    if(samples.at(-1)?.now===now)samples.pop();
    item.values.pwr={n,now};
    samples.push(item.values.pwr);
    while(samples.length>128||samples[0].now<now-9000)samples.shift();
  }
  read(item,kind,value,now) {
    if(!Number.isFinite(now)||now<item.lastNotification)return;
    const packet=decodeSensor(kind,value);
    if (!packet) return;
    item.lastNotification=now;
    // A packet can arrive just after the timeout but before the next tick.
    // Check the old timestamp before a fresh report overwrites it.
    if (kind==="trainer" && item.control?.reading && now-(item.received??item.control.started)>=staleAfter)
      item.control.fresh(now);
    if (kind==="heart" && !packet.hr) delete item.values.hr;
    for (const key of ["wheel","crank"]) {
      const raw=packet[key];
      if (!raw) continue;
      if (kind==="cadence") item.received=now;
      // Repeated stationary packets keep the link alive without renewing
      // the last revolution. Track the two clocks independently.
      const prev=item[key];
      if (prev && raw[0]===prev.raw[0] && raw[1]===prev.raw[1]) {
        prev.seen=now;
        // A stationary sensor may notify every second. After two missed
        // revolutions (at least 2 s) yield to live FTMS, including zero.
        const field=key==="crank"?"cad":"rps",last=item.values[field];
        if (last && now-last.now>=Math.max(2000,(key==="crank"?120000:2000)/last.n))
          delete item.values[field];
        continue;
      }
      const next={raw,event:now,seen:now};
      if (prev && now-prev.seen<staleAfter && now-prev.event<65536*1000/raw[2]) {
        const rate=revRate(prev.raw,raw,key==="wheel");
        // Do not average a stop into the first turn back. A genuinely slow
        // wheel or crank can take 4 s per turn, so let the next comparable
        // rate (within a factor of two) confirm it while the link is live.
        next.rate=rate;
        const consistent=prev.rate&&rate>=prev.rate/2&&rate<=prev.rate*2;
        if(rate&&(now-prev.event<staleAfter||consistent)){
          if(key==="crank")packet.cad=60*rate;
          else packet.rps=rate;
        }
      }
      item[key]=next;
    }
    for (const [key,max] of Object.entries({hr:250,cad:250,pwr:4000,spd:45,rps:24})) {
      const n=packet[key];
      if (!Number.isFinite(n) || n<0 || n>max || (key==="hr" && !n)) continue;
      if(key==="pwr"){
        if(now<item.values.pwr?.now)continue;
        this.power(item,n,now);
        if(kind==="trainer"){
          item.ftmsPowerAt=now;
          if(item.control?.change)observeErg(item.control,item.powerSamples);
        }
      }else item.values[key]={n,now};
      // A trainer can keep sending heart rate or empty FTMS fragments
      // after its ride data stops. Zero speed, cadence or watts is valid.
      if (kind!=="trainer" || key==="spd" || key==="cad" || key==="pwr") item.received=now;
    }
    if(kind==="trainer"&&item.received===now){
      const times=item.motionTimes??=[];
      if(times.at(-1)!==now)times.push(now);
      if(times.length>64)times.shift();
    }
  }
  // Integrate measured work between physics ticks. A handoff cannot
  // rewrite earlier work. Either sensor can maintain race eligibility.
  powerWindow(start,now,series=false) {
    if(!(now>start))return null;
    const meter=this.devices.get("power")?.powerSamples;
    const trainer=this.devices.get("trainer")?.powerSamples;
    const live=sample=>sample&&sample.now<=now&&now-sample.now<staleAfter?sample:null;
    const mLive=live(meter?.at(-1)),tLive=live(trainer?.at(-1));
    const current=mLive??tLive;
    if(!current)return null;
    const latest=series&&mLive&&tLive?Math.max(mLive.now,tLive.now):current.now;
    // Walk both short histories backwards once. Between packet times the
    // meter wins (including 0 W) until expiry, then only the trainer can
    // cover the remaining time. A packet at end belongs to the next span.
    let i=meter?.length??0,j=trainer?.length??0,end=now,total=0,first=latest;
    while(end>start){
      while(i&&meter[i-1].now>=end)i--;
      while(j&&trainer[j-1].now>=end)j--;
      const m=i?meter[i-1]:null,t=j?trainer[j-1]:null;
      const from=Math.max(start,m?.now??start,t?.now??start);
      // A burst can span the championship cutoff. The first notification
      // on either source ends the outage, even if a later meter wins.
      if(series&&(from>start||m?.now===start||t?.now===start))first=from;
      const split=m?clamp(m.now+staleAfter,from,end):from;
      if(m)total+=(split-from)*m.n;
      if(t)total+=Math.max(0,Math.min(end,t.now+staleAfter)-split)*t.n;
      end=from;
    }
    const result={watts:total/(now-start),age:(now-latest)*.001};
    if(series)result.firstAge=(now-first)*.001;
    return result;
  }
  metrics(now,wheelMM) {
    const get=(key,...sources)=>{
      for(const role of sources) {
        const val=this.devices.get(role)?.values[key];
        if (val && now-val.now<staleAfter) return val.n;
      }
      return null;
    };
    const rps=get("rps","cadence","power");
    return {
      hr:get("hr","heart","trainer"),pwr:get("pwr","power","trainer"),
      cad:get("cad","cadence","power","trainer"),
      spd:rps==null?get("spd","trainer"):rps*wheelMM/1000
    };
  }
  remove(kind) {
    const item=this.devices.get(kind);
    if (!item) return;
    this.devices.delete(kind);
    item.control?.disconnect();
    item.ch.removeEventListener("characteristicvaluechanged",item.read);
    item.cps?.ch.removeEventListener("characteristicvaluechanged",item.cps.read);
    const shared=[...this.devices.values()].some(i=>i.device===item.device);
    if(shared){
      const trainer=this.devices.get("trainer");
      const sameProfile=kind==="power"&&trainer?.device===item.device&&trainer.cps;
      if(!sameProfile)item.ch.stopNotifications?.().catch(()=>{});
      if(item.cps&&this.devices.get("power")?.device!==item.device)item.cps.ch.stopNotifications?.().catch(()=>{});
    }
    item.device.removeEventListener("gattserverdisconnected",item.gone);
    if (!shared) item.device.gatt?.disconnect();
  }
  close() {
    this.disposed=true;
    for (const kind of [...this.reaching.keys()]) this.cancel(kind);
    for (const key of this.devices.keys()) this.remove(key);
  }
}


// A short interval set can be built at the start without changing the training plan.
export function quickIntervals({count,work,recovery,intensity,easy}) {
  const steps=[];
  for (let i=1;i<=count;i++) {
    const step=(kind,name,secs,pct)=>({kind,name:`${name} · ${i}/${count}`,secs,from:pct/100,to:pct/100});
    steps.push(step("work","Work",work,intensity),step("rest","Recovery",recovery,easy));
  }
  return steps;
}

export function intervalAt(steps, seconds, ftp, scale=100) {
  let t=0;
  for (const [index,step] of steps.entries()) {
    if (seconds<t+step.secs) {
      const progress=(seconds-t)/step.secs;
      const fraction=(step.from+(step.to-step.from)*progress)*scale/100;
      return {index,name:step.name||"Interval "+(index+1),fraction,
        watts:ftp?Math.round(ftp*fraction):null,left:Math.ceil(t+step.secs-seconds),progress};
    }
    t+=step.secs;
  }
  return null;
}
// Read-only guidance uses the recorder's clock and the trainer's target
// rounding. Do not send the workout title, instructions or FTP to Companion.
export function workoutGuide(steps,interval,ftp,scale=100,ergRange){
  if(!interval)return null;
  const step=steps[interval.index],next=steps[interval.index+1];
  const target=f=>{
    if(!ftp)return Math.round(100*f);
    const watts=Math.round(ftp*f);
    return ergRange?trainerCommand("erg",watts,ergRange).target:watts;
  };
  function block(s,fraction){
    // A free segment can have an explicit trainer setpoint in ERG mode.
    const kind=s.kind==="free"&&!ergRange?"free":
      ["warmup","work","rest","cooldown"].includes(s.kind)?s.kind:"steady";
    const start=target(fraction),end=target((s.to??s.from)*scale/100);
    return {kind,secs:Math.ceil(s.secs),target:start,...(start!==end?{end}:{})};
  }
  const cue={...block(step,interval.fraction),step:interval.index+1,total:steps.length,
    unit:ftp?"W":"%",scale,left:interval.left};
  if(next)cue.next=block(next,next.from*scale/100);
  if(Array.isArray(step.cad)&&step.cad.length===2&&step.cad.every(n=>Number.isInteger(n)&&n>0&&n<=300)
    &&step.cad[0]<=step.cad[1])cue.cad=[...step.cad];
  return cue;
}

const columns=["t","dist","lat","lon","ele","spd","cad","pwr","hr"];
export function newRide(indoor, start) {
  return {indoor,start,s:Object.fromEntries(columns.map(k=>[k,[]])),laps:[],distance:0};
}

// Fan output never includes a reading, account or device identifier. Use
// only measured power, rounded to 5% bands to avoid fan speed flutter.
export function fanDemand(watts,ftp){
  if(!Number.isFinite(watts)||watts<=0)return 0;
  const threshold=Number.isFinite(ftp)&&ftp>=40&&ftp<=800?ftp:250;
  return clamp(Math.round(watts*16/threshold)*5,20,100);
}
export function appendSample(ride,sec,values) {
  const {s}=ride;
  if (sec<=s.t.at(-1)) return;
  for (const key of columns) {
    const n=key==="t"?sec:key==="dist"?ride.distance:values[key];
    s[key].push(Number.isFinite(n)?n:null);
  }
}
export function markLap(ride) {
  const end=ride.s.t.at(-1)||0, prev=ride.laps.at(-1);
  const start=prev?prev.start+prev.secs:0;
  if (end<=start) return;
  const distance=ride.laps.reduce((n,l)=>n+l.dist,0);
  ride.laps.push({start,secs:end-start,dist:Math.max(0,ride.distance-distance)});
}
const zones=[["Z1",0,.55],["Z2",.55,.75],["Z3",.75,.9],["Z4",.9,1.05],["Z5",1.05,1.2],["Z6",1.2,Infinity]];
const clock=t=>Math.floor(t/60)+":"+String(Math.floor(t%60)).padStart(2,"0");
// Power through the ride, with time in each zone when the threshold is known.
// Only recorded watts count: a ride on simulated power shows nothing here.
export function powerReview(s,ftp){
  const t=s?.t||[],w=s?.pwr||[];
  const points=[];
  for(let i=0;i<t.length;i++)if(Number.isFinite(w[i])&&Number.isFinite(t[i]))points.push([t[i]-t[0],w[i]]);
  if(points.length<10)return null;
  const end=points.at(-1)[0]||1,bins=Math.min(240,points.length),sums=new Float64Array(bins),counts=new Uint32Array(bins);
  for(const [at,watts] of points){const b=Math.min(bins-1,Math.floor(at/end*bins));sums[b]+=watts;counts[b]++;}
  const series=[];
  for(let b=0;b<bins;b++)if(counts[b])series.push([b/(bins-1),sums[b]/counts[b]]);
  const threshold=Number.isFinite(ftp)&&ftp>=40&&ftp<=800?ftp:null;
  const top=Math.max(...series.map(p=>p[1]),threshold?threshold*1.25:0)*1.08||1;
  const W=600,H=170,x=f=>(f*W).toFixed(1),y=v=>(H-v/top*H).toFixed(1);
  const line=series.map((p,i)=>(i?"L":"M")+x(p[0])+" "+y(p[1])).join("");
  const ns="http://www.w3.org/2000/svg",make=(tag,attrs)=>{const n=document.createElementNS(ns,tag);for(const k in attrs)n.setAttribute(k,attrs[k]);return n;};
  const chart=make("svg",{viewBox:"0 0 "+W+" "+H,preserveAspectRatio:"none",role:"img",
    "aria-label":"Power through the ride, peak "+Math.round(Math.max(...series.map(p=>p[1])))+" watts"});
  chart.append(make("path",{d:line+"L"+W+" "+H+"L0 "+H+"Z",class:"as-power-fill"}),make("path",{d:line,class:"as-power-line"}));
  if(threshold)chart.append(make("line",{x1:0,x2:W,y1:y(threshold),y2:y(threshold),class:"as-power-ftp"}));
  const mark=make("line",{x1:0,x2:0,y1:0,y2:H,class:"as-power-mark"});chart.append(mark);
  const read=h("span",{},threshold?"Threshold "+threshold+" W":"Move along the chart to read it");
  const figure=h("div.as-power-chart",{},chart,threshold&&h("small.as-power-ftp-label",{vars:{"--y":(y(threshold)/H*100)+"%"}},"FTP"));
  const at=e=>{
    const box=chart.getBoundingClientRect(),f=Math.min(1,Math.max(0,(e.clientX-box.left)/box.width));
    const p=series.reduce((a,b)=>Math.abs(b[0]-f)<Math.abs(a[0]-f)?b:a);
    mark.setAttribute("x1",x(p[0]));mark.setAttribute("x2",x(p[0]));figure.classList.add("as-reading");
    read.textContent=clock(p[0]*end)+" · "+Math.round(p[1])+" W";
  };
  figure.addEventListener("pointermove",at);
  figure.addEventListener("pointerleave",()=>{figure.classList.remove("as-reading");read.textContent=threshold?"Threshold "+threshold+" W":"Move along the chart to read it";});
  let spread=null;
  if(threshold){
    const time=new Float64Array(zones.length);
    for(let i=1;i<points.length;i++){
      const dt=Math.min(5,points[i][0]-points[i-1][0]),f=points[i][1]/threshold;
      if(dt>0)time[zones.findIndex(z=>f>=z[1]&&f<z[2])]+=dt;
    }
    const most=Math.max(...time)||1;
    spread=h("section.rr-panel.as-zones",{},h("h3",{},icon("gauge",19),"Time in zone",h("small",{},"FTP "+threshold+" W")),
      h("dl",{},zones.map(([name],i)=>h("div",{vars:{"--share":String(time[i]/most),"--step":String(i)}},
        h("dt",{},name),h("dd",{},h("i",{"aria-hidden":"true"}),h("span",{},clock(time[i])))))));
  }
  const power=h("section.rr-panel.as-power",{},h("h3",{},icon("bolt",19),"Power",read),figure);
  return h("div.as-effort",{},power,spread);
}

export function asActivity(ride,name) {
  const s={...ride.s};
  if (s.t.length<2) throw Error("Record at least one second before saving.");
  for(const k of columns) if (!s[k].some(Number.isFinite)) s[k]=null;
  const a={...ride,laps:ride.laps.slice()};
  markLap(a);
  // A lap marked in the ride's last second leaves no room for another: the
  // metres ridden after it belong to that lap, so the laps add up to the ride.
  const last=a.laps.at(-1),rest=ride.distance-a.laps.reduce((n,l)=>n+l.dist,0);
  if(last&&rest>0)a.laps[a.laps.length-1]={...last,dist:last.dist+rest};
  return {sport:"ride",indoor:ride.indoor,start:ride.start,name:name.trim()||"Ride",virtual:!!ride.world,device:ride.world?"InFlite · Astra":"InFlite Fitness",
    ...(ride.world&&ride.astraRoute?{astraRoute:ride.astraRoute,astraMap:ride.astraMap===true,...(ride.astraRidden&&{astraRidden:ride.astraRidden})}:{}),
    raw:{type:"recording",name:"Ride-"+ride.start+".fit"},laps:a.laps,s};
}

// Reject implausible jumps and stationary drift. Never join the ends of a
// paused section or a long gap in reception when calculating distance.
export function gpsStep(previous, position) {
  const {latitude:lat,longitude:lon,accuracy,altitude,speed}=position.coords;
  const time=position.timestamp;
  if (![lat,lon,time,accuracy].every(Number.isFinite) || Math.abs(lat)>90 || Math.abs(lon)>180 ||
      accuracy<0 || accuracy>40 || (previous && time<=previous.time)) return null;
  const fix={lat,lon,time,accuracy,ele:Number.isFinite(altitude)?altitude:null};
  const measured=speed>=0 && speed<45 && Number.isFinite(speed)?speed:null;
  const dt=previous?(time-previous.time)/1000:0;
  if (!previous || dt>12) return {fix,distance:0,spd:measured};
  const rad=Math.PI/180;
  const d=12742000*Math.asin(Math.min(1,Math.sqrt(Math.sin((lat-previous.lat)*rad/2)**2+
    Math.cos(previous.lat*rad)*Math.cos(lat*rad)*Math.sin((lon-previous.lon)*rad/2)**2)));
  if (d/dt>45) return null;
  const noise=Math.min(10,Math.max(2,(accuracy+previous.accuracy)*0.4));
  if (measured!=null && measured<0.6) return {fix,distance:0,spd:0};
  if (d<noise && !measured) return {fix:previous,distance:0,spd:0};
  return {fix,distance:d,spd:measured??d/dt};
}

const secondsText=sec=>{
  const n=Math.floor(sec), h=Math.floor(n/3600);
  return (h?h+":":"")+[Math.floor(n/60)%60,n%60].map(x=>String(x).padStart(2,"0")).join(":");
};
const label=(text,input)=>h("label.rr-field",{},h("span",{text}),input);
const button=(text,click,cls="")=>h("button"+cls,{type:"button",onclick:click},text);

// The live ride screen's insights. Pure, so each wording is testable.
// Heart rate zones as a share of threshold heart rate (Friel's bands).
export function heartAt(ratio){
  if(!Number.isFinite(ratio))return null;
  const edges=[[.6,0],[.81,.2],[.89,.4],[.94,.62],[1,.82],[1.06,1]];
  if(ratio<=edges[0][0])return 0;
  for(let i=1;i<edges.length;i++)if(ratio<=edges[i][0]){
    const [a,x]=edges[i-1],[b,y]=edges[i];
    return x+(y-x)*(ratio-a)/(b-a);
  }
  return 1;
}
export function heartZone(ratio){
  if(!Number.isFinite(ratio))return null;
  return ratio<.81?["Z1 easy","#5fb2ff"]:ratio<.89?["Z2 aerobic","#6fe3c0"]:ratio<.94?["Z3 tempo","#ffd36b"]:
    ratio<1?["Z4 threshold","#ff9d5c"]:["Z5 max","#ff6b7d"];
}
const WORDS=["","One","Two","Three","Four","Five","Six","Seven","Eight","Nine","Ten"];
const span=secs=>{
  const m=secs/60;
  return Number.isInteger(m)&&m>=1&&m<=10?WORDS[m]+(m===1?" minute":" minutes"):clock(secs);
};
const isEasy=s=>s.kind==="rest"||(s.kind!=="warmup"&&s.kind!=="cooldown"&&Math.max(s.from,s.to)<.6);
const isWork=s=>s.kind==="work"||(!s.kind||s.kind==="steady")&&Math.max(s.from,s.to)>=.75;
// What to say as a workout step begins.
export function stepInsight(steps,index,ftp,scale=100){
  const s=steps[index];
  if(!s)return null;
  const watts=f=>ftp?Math.round(ftp*f*scale/100)+" W":Math.round(f*scale)+"%";
  const at=s.from===s.to?watts(s.from):watts(s.from).replace(/\s*(W|%)$/,"")+"–"+watts(s.to);
  const next=steps.slice(index+1).find(isWork);
  if(isEasy(s))return {key:"step",tone:"sky",icon:"cafe",cell:"pwr",title:span(s.secs)+" easy",
    text:(next?"Spin at "+at+" · next "+clock(next.secs)+" at "+watts(next.from):"Spin at "+at)};
  const work=steps.filter(isWork);
  if(isWork(s)){
    const n=work.indexOf(s)+1;
    return {key:"step",tone:"amber",icon:"bolt",cell:"pwr",title:"Interval "+n+" of "+work.length,text:clock(s.secs)+" at "+at};
  }
  const name=s.kind==="warmup"?"Warm up":s.kind==="cooldown"?"Cool down":s.name||"Interval "+(index+1);
  return {key:"step",tone:"mint",icon:s.kind==="cooldown"?"descend":"clock",cell:"pwr",title:name.replace(/\s*·.*$/,""),text:clock(s.secs)+" at "+at};
}
// Mean recorded power between two ride seconds (null without readings).
export function averagePower(s,from,to=Infinity){
  let sum=0,n=0;
  for(let i=s.t.length-1;i>=0&&s.t[i]>=from;i--){
    if(s.t[i]>=to)continue;
    const w=s.pwr[i];
    if(Number.isFinite(w)){sum+=w;n++;}
  }
  return n?Math.round(sum/n):null;
}
const SENSOR_SHORT={heart:"Heart strap",power:"Power meter",cadence:"Cadence sensor",trainer:"Trainer"};

// A short WebGL 2 throughput check, not a prediction of full-scene FPS.
// Only one GPU submission at a time. Never block a Bluetooth callback
// waiting for the GPU or create a renderer while the rider is setting up.
export function graphicsCheck(signal){
  return new Promise(resolve=>{
    let gl,fence,frame,start,count=0;
    function finish(result){
      signal.removeEventListener("abort",abort);
      if(frame)cancelAnimationFrame(frame);
      if(fence)gl.deleteSync(fence);
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
      resolve(result);
    }
    const abort=()=>finish(null);
    function sample(now){
      try{draw(now);}catch{abort();}
    }
    function draw(now){
      if(document.hidden||gl.isContextLost())return abort();
      start??=now;
      if(fence){
        const state=gl.clientWaitSync(fence,0,0);
        if(state===gl.WAIT_FAILED)return abort();
        if(state!==gl.TIMEOUT_EXPIRED){gl.deleteSync(fence);fence=null;count++;}
      }
      if(now-start>=800)return finish(count?Math.round(1000*count/(now-start)):null);
      if(!fence){
        gl.clearColor(count%2,0,0,1);
        gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
        if(!fence)return abort();
        gl.flush();
      }
      frame=requestAnimationFrame(sample);
    }
    if(signal.aborted||document.hidden)return abort();
    try{
      gl=h("canvas",{width:640,height:360}).getContext("webgl2",{antialias:true,stencil:true});
      if(!gl)return abort();
      signal.addEventListener("abort",abort,{once:true});
      frame=requestAnimationFrame(sample);
    }catch{abort();}
  });
}

export async function checkCompanion(owner,signal){
  const start=performance.now();
  const res=await fetch("/api/fitness/astra",{method:"POST",signal,cache:"no-store",
    headers:{"Content-Type":"application/json","X-Inflite-Route-Owner":owner},
    body:JSON.stringify({op:"companion",action:"check"})});
  if(!res.ok)return null;
  const data=await res.json();
  if(signal.aborted||data?.ready!==true||typeof data.sharing!=="boolean")return null;
  return {ms:Math.round(performance.now()-start),sharing:data.sharing};
}

// Keep radio readings and test results on this screen only. An HTTP reply
// proves service reachability, never that a receiver is open on the phone.
export function readinessRows(sensors,setup,check,now){
  const rows=[];
  const trainer=sensors.devices.get("trainer"),report=trainerReports(trainer,now);
  const rate=report?.rate;
  if(!trainer)rows.push(["Trainer","Optional",sensors.bluetooth?.requestDevice?"Pair a smart trainer for automatic resistance.":"Simulated rides work without a trainer."]);
  else if(!report.fresh)rows.push(["Trainer","No data","Pedal to wake it. Reconnect if data stays blank.",true]);
  else {
    const slow=rate&&rate<1.5,age=now-trainer.received,late=age>Math.max(1300,2000/(rate||1));
    const missing=trainer.powerSamples?.length&&!report.watts;
    rows.push(["Trainer",late?(age/1000).toFixed(1)+" s ago":rate?rate.toFixed(1)+" Hz":"Receiving",
      late?"Delayed readings. Keep pedalling and check the signal.":missing?"Power data stopped. Check the trainer or pair a meter.":
      report.irregular?"Uneven updates. Check the signal if this persists.":slow?"Short surges may be missed.":
      !trainer.control?"Ride data only. Set resistance manually.":"Control timing needs a ride with resistance enabled.",
      !!(late||missing||slow||report.irregular)]);
  }
  let weakest,weakRole,stale;
  for(const [role,item] of sensors.devices){
    if(now-item.received>=staleAfter)stale=role;
    const db=item.info?.rssi;
    if(Number.isFinite(db)&&db<0&&db>=-127&&now-item.infoAt<12000&&db<(weakest??0)){
      weakest=db;weakRole=role;
    }
  }
  const weak=weakest<=-80;
  if(!sensors.bluetooth?.requestDevice)rows.push(["Bluetooth","Unavailable","Pair on Mac or use simulated power."]);
  else if(!sensors.devices.size)rows.push(["Bluetooth","No sensors","Pair a sensor below to check its signal."]);
  else rows.push(["Bluetooth",weakest!=null?weakest+" dBm":stale?"Data gap":"Paired",
    stale?sensorNames[stale]+" stopped reporting. Check its battery.":weak? "Weak signal. Move closer to your "+sensorNames[weakRole].toLowerCase()+".":
    weakest!=null?sensorNames[weakRole]+" · last reported signal.":"Signal strength unavailable on this device.",!!(weak||stale)]);
  const offline=setup.offline,run=check?.running,service=!offline&&check?.service;
  const waiting=run?"Checking…":"Not tested";
  if(setup.cloud){
    const cloud=check?.cloud;
    rows.push(["Cloud setup",setup.localOnly?"Offline":cloud?cloud.ms+" ms":!check||run?waiting:"No reply",
      cloud?cloud.saved?"A saved setup is available in Garage.":"Connected. No setup saved yet.":
        setup.localOnly||check&&!run?"Reconnect to use your saved setup.":"Checks your account without changing your setup.",
      !!(setup.localOnly||check&&!run&&!cloud)]);
  }
  const slow=service&&service.ms>250;
  if(!setup.astraAccount)rows.push(["Internet",offline?"Offline":service?service.ms+" ms":!check||run?waiting:"No reply",
    slow?"Slow Astra reply. Use a stable connection for group rides.":service?"One round trip to Astra, including server time.":
    offline||check&&!run?"Reconnect before riding with friends.":"Test the connection for live riding.",!!(slow||offline||check&&!run&&!service)]);
  const fps=check?.fps,limited=fps&&fps<(setup.rate||60)*.8;
  const tip=setup.quality==="performance"?"Close other apps and try again.":"Try Performance in Display.";
  rows.push(["Graphics",fps?fps+" fps":!check||run?waiting:"Unavailable",
    limited?"Low test frame rate. "+tip:fps?"Light WebGL test. Ride frame rates vary.":
    check&&!run?"Couldn’t measure WebGL 2. The course map is available.":"Test WebGL 2 at 640 × 360.",!!(limited||check&&!run&&!fps)]);
  const busy=setup.companion&&service?.sharing;
  if(!setup.astraAccount)rows.push(["Companion",offline?"Offline":!setup.companion?"Sharing off":busy?"In use":service?"Service online":!check||run?waiting:"No reply",
    offline?"Reconnect to share directions.":!setup.companion?"Enable sharing below for directions on your phone.":
    busy?"Starting this ride will replace the current feed.":service?"Open Companion on your phone. Linking starts with the ride.":
    "Check the service before sharing directions.",!!busy]);
  return rows;
}

function readinessPanel(owner,sensors,settings,cloud){
  let check,timeout,scope;
  const state=h("small",{role:"status"},"Optional");
  const run=button("Test internet & graphics",start);
  const rows=h("dl");
  const details=h("details",{},h("summary",{},"Pre-ride check",state),run,rows);
  const panel=h("section.rr-panel.as-ready",{},details);
  const setup=()=>{
    const value=settings();
    return {...value,cloud:!!cloud,localOnly:value.localOnly||navigator.onLine===false,offline:value.offline||navigator.onLine===false};
  };
  function cancel(){
    if(!scope)return;
    clearTimeout(timeout);scope.abort();scope=null;
    if(check.running)check=null;
  }
  function refresh(){
    const now=performance.now();
    if(check&&now-check.at>60000)check=null;
    if(!panel.isConnected)return cancel();
    if(!details.open||panel.closest("[hidden]"))cancel();
    const summary=check?.running?"Testing…":check?"Just tested":"Optional";
    if(state.textContent!==summary)state.textContent=summary;
    if(!details.open)return;
    const options=setup();
    const title=check?.running?"Testing…":check?"Test again":options.localOnly?"Test graphics":"Test internet & graphics";
    if(run.textContent!==title)run.textContent=title;
    run.disabled=!!check?.running;
    readinessRows(sensors,options,check,now).forEach(([name,value,hint,warn],i)=>{
      if(!rows.children[i])rows.append(h("div",{},h("dt",{},name),h("dd"),h("dd")));
      const row=rows.children[i];
      row.toggleAttribute("data-attention",!!warn);
      if(row.children[1].textContent!==value)row.children[1].textContent=value;
      if(row.children[2].textContent!==hint)row.children[2].textContent=hint;
    });
  }
  function start(){
    if(scope||document.hidden)return;
    scope=new AbortController();
    const {signal}=scope,result=check={running:true};
    refresh();
    if(signal.aborted)return;
    // Older native transports may finish after cancellation. Never let a
    // late reply update a new check, a different rider or a started ride.
    const done=()=>{
      if(signal.aborted)return;
      result.running=false;result.at=performance.now();
      cancel();refresh();
    };
    timeout=setTimeout(done,4500);
    const online=setup().offline?Promise.resolve(null):checkCompanion(owner,signal).catch(()=>null);
    const begin=performance.now();
    const remote=cloud&&!setup().localOnly?cloud(signal).then(({setup})=>{
      if(!signal.aborted)result.cloud={ms:Math.round(performance.now()-begin),saved:!!setup};
    }).catch(()=>{}):null;
    Promise.all([online.then(v=>result.service=v),remote,graphicsCheck(signal).then(v=>result.fps=v)]).then(done,done);
  }
  details.addEventListener("toggle",refresh);
  return {panel,refresh,cancel,open(){details.open=true;refresh();if(!check)start();}};
}

const select=(choices,value,change)=>{
  const el=h("select",{onchange:()=>change(el.value)},choices.map(([k,v])=>h("option",{value:k,text:v})));
  el.value=value;
  return el;
};
const message=e=>e?.message||"Try again.";
const reading=(n,digits=0)=>Number.isFinite(n)?n.toFixed(digits):"—";

// Hold the draft while its editor is open. Releasing the dialog also releases the lock.
export async function openRecorder(opts) {
  if (!navigator.locks?.request) return startRecorder(opts);
  return new Promise((resolve,reject)=>{
    navigator.locks.request("fitness:ride:"+opts.owner,{ifAvailable:true},async lock=>{
      if (!lock) {
        if (opts.current()) opts.toast("A ride is open in another tab.");
        return resolve();
      }
      let release;
      const closed=new Promise(done=>{release=done;});
      const handle=await startRecorder({...opts,done:()=>{release();opts.done();}});
      resolve(handle);
      if (handle) await closed;
    }).catch(reject);
  });
}

// A local breadcrumb trace keeps GPS coordinates off third-party map services.
function routeTrace(s) {
  const points=[], stride=Math.max(1,Math.floor(s.t.length/500));
  let last,segment=0;
  for (let i=0;i<s.t.length;i+=stride) {
    const x=s.lon[i],y=s.lat[i];
    if (!Number.isFinite(x) || !Number.isFinite(y)) {last=null;segment++;continue;}
    if (last && Math.abs(x-last.x)>180) segment++;
    last={x,y,segment};
    points.push(last);
  }
  if (points.length<2) return null;
  const vertical=points.map(p=>p.y), horizontal=points.map(p=>p.x);
  const left=Math.min(...horizontal),right=Math.max(...horizontal),bottom=Math.min(...vertical),top=Math.max(...vertical);
  const cos=Math.cos((bottom+top)*Math.PI/360);
  const scale=Math.min(292/((right-left)*cos),98/(top-bottom));
  if (!Number.isFinite(scale)) return null;
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
  svg.setAttribute("viewBox","0 0 320 120");
  svg.setAttribute("role","img");
  svg.setAttribute("aria-label","Recorded GPS path");
  const line=document.createElementNS(svg.namespaceURI,"path");
  let pos;
  line.setAttribute("d",points.map(({x,y,segment},i)=>{
    pos=[160+(x-(left+right)/2)*cos*scale,60-(y-(bottom+top)/2)*scale].map(n=>n.toFixed(1));
    return (points[i-1]?.segment===segment?"L":"M")+pos.join(" ");
  }).join(""));
  line.setAttribute("fill","none");
  line.setAttribute("stroke","currentColor");
  line.setAttribute("stroke-linejoin","round");
  line.setAttribute("stroke-width","2.5");
  const dot=document.createElementNS(svg.namespaceURI,"circle");
  dot.setAttribute("cx",pos[0]);dot.setAttribute("cy",pos[1]);
  dot.setAttribute("r","4");dot.setAttribute("fill","currentColor");
  svg.append(line,dot);
  return svg;
}

async function startRecorder(opts) {
  const {owner,current,storage,metric}=opts;
  const product=opts.mac||opts.astraOnly?"Astra":"Fitness";
  // Array keys are distinct from both account snapshots and the activity file LRU.
  const key=["ride-in-progress",owner];
  let restored,storeOK=true;
  try { restored=await storage.get(key); } catch {
    // A failed read does not mean the rider has no paused ride. Retry once
    // before offering setup, in case the first transaction was interrupted.
    if (!current()) return;
    try { restored=await storage.get(key); } catch { storeOK=false; }
  }
  let draftChecked=storeOK, draftOccupied=false, backupPending=false;
  const sensorKey=["sensors",owner];
  const canRemember=opts.mac||opts.astra&&typeof navigator.bluetooth?.getDevices==="function";
  let saved=canRemember?await storage.get(sensorKey).catch(()=>null):null;
  let remember=!!saved;
  saved??={};
  const reconnect=new Map();
  let restoredLink,unavailable,backgroundPair;
  if (!current()) return;
  const sensors=new Sensors(opts.mac?(opts.bluetooth??null):undefined,!opts.mac), scope=new AbortController(), signal=scope.signal;
  const modal=h("dialog.rr",{ "aria-labelledby":"rr-title" });
  if(opts.astraAccount)modal.classList.add("as-personal");
  const bar=h("header.rr-bar"), main=h("div.rr-body"), foot=h("footer.rr-foot");
  const status=h("p.rr-note",{role:"status",tabindex:0,hidden:true});
  modal.append(bar,main,status,foot);
  document.body.append(modal);
  const unit=metric?"km":"mi", unitSize=metric?1000:1609.344;
  let ride=restored?.ride||null, indoor=ride?.indoor??!!opts.astra, phase=ride?"paused":"setup";
  let workout=restored?.workout||"", steps=restored?.steps||[], ftp=restored?.ftp??opts.ftp;
  const quick={count:5,work:60,recovery:120,intensity:105,easy:50};
  const intervalFields=[["count","Repeats",1,40],["work","Work (s)",5,1800],["recovery","Recovery (s)",5,1800],
    ["intensity","Work (% FTP)",20,200],["easy","Recovery (% FTP)",20,100]];
  let control="free", manualWatts=120, level=1, scale=restored?.scale||100, wheelMM=restored?.wheelMM||2105;
  let reviewTrainer=false,recovered=!!ride,easeTrainer=!!ride,discardFrom="paused";
  let name=restored?.name||"", elapsed=ride?.s.t.at(-1)||0, base=0, since=0;
  let lastTick=0, nextBackup=0, gps, lastFix, fixes, gpsError, wake, closing=false, savePending=false;
  let timer, trace, intervalIndex=-1, metrics, liveTitle, liveDetail, leftLabel, progress, meter, mapLine;
  let lastBackup=Promise.resolve();
  let world=null,loadingWorld=false,updateWorld=null,terrainScale=100,readiness;
  let gear=null,roadFeel=false,texture=.5,gamepad=false,fan=false,shifters=[];
  // Zwift controller buttons: what each does (astra:buttons), and the live
  // ride's handler for them while it's on screen.
  let buttons=savedButtons(),buttonSink=null,buttonTick=null,buttonsOpen=false;
  let gearHold=null,terrainDefault=false;
  function setControl(mode){
    control=mode;
    if(mode!=="terrain"){
      gear=null;roadFeel=false;texture=.5;
    }else if(gear==null)gear=6;
  }
  function sendFan(percent){
    if(!fan)return;
    opts.fan(percent).catch(()=>{
      fan=false;
      if(live()&&status.hidden)warn("Fan bridge unavailable. Check the fan.",4000);
    });
  }
  const motionDevice=()=>["power","trainer","cadence"].some(kind=>sensors.devices.has(kind)||reconnect.has(kind));
  // Only a pairing the rider asked for holds the ride up, and the first try
  // for a remembered trainer, so its control is ready as the ride starts. A
  // reconnect in the background must not: its sensor may stay asleep all ride.
  const firstTrainer=()=>phase==="setup"&&backgroundPair?.kind==="trainer"&&!backgroundPair.attempts&&sensors.pending.has("trainer");
  const holdUp=()=>[...sensors.pending].some(kind=>kind!==backgroundPair?.kind)||firstTrainer();
  let checkingRide=false,joiningFriend=false,ridePrefs,guideStep,quickUntil=0,astraPrefs;
  async function enableWorld(){
    loadingWorld=true;
    try {
      // Keep the offline recorder usable without downloading the Astra world.
      const [{createWorld},kit,passport,helpers]=await Promise.all([opts.loadWorld(),
        storage.get(["alpine-kit",owner]).catch(()=>null),storage.get(["astra",owner]).catch(()=>null),
        import("./astra-identity.js")]);
      astraPrefs=helpers;
      const prefs=await helpers.ridePreferences(storage,owner);
      if (!live()||!indoor||ride&&!ride.world)return;
      const last=!ride&&opts.quickRide&&prefs.last;
      const preferences=last?.build?{...last.build,slots:kit?.slots??last.build.slots}:kit;
      const sensorSettings=()=>({wheelMM,terrainScale});
      const apply=s=>{if(s){wheelMM=s.wheelMM;terrainScale=s.terrainScale;}};
      if(!ride)apply(prefs.sensors);
      ridePrefs={
        ...prefs,route:opts.astraRoute||last,sensorSettings,
        update(changes){
          if(!live())return;
          apply(changes.sensors);
          Object.assign(prefs,changes);
          Object.assign(ridePrefs,changes);
          storage.put(["astra-preferences",owner],{...prefs}).catch(()=>{
            if(live()&&status.hidden)warn("Couldn’t save your ride preferences on this device.");
          });
        }
      };
      if(!ride&&opts.onboarding)guideStep=0;
      if(last?.workout===":intervals"&&intervalFields.every(([k,,min,max])=>{
        const n=last.intervals?.[k];
        return Number.isInteger(n)&&n>=min&&n<=max;
      })){
        for(const [k] of intervalFields)quick[k]=last.intervals[k];
        changePlan(last.workout,false);
      }else if(last?.workout&&choices.some(w=>w.id===last.workout))changePlan(last.workout,false);
      world=createWorld({owner,metric,profile:opts.profile,shareCompanion:opts.companion,saveNumbers:opts.saveNumbers,current:live,redraw:draw,restored,preferences,passport,storage,ftp,plannedRide:opts.planned,mac:opts.mac,astraOnly:opts.astraOnly,astraAccount:opts.astraAccount,accountSetup:opts.accountSetup,accountLink:opts.accountLink,accountRoad:opts.accountRoad,ridePrefs,offline:opts.offline,activities:opts.activities,history:opts.history,loadActivity:opts.loadActivity,area:opts.area});
    } catch (e) {
      if (live()) warn("Couldn’t load Astra. Reconnect to the internet and try again.");
    } finally { loadingWorld=false; }
  }
  function worldToggle(){
    const button3d=button([icon("ride",22),h("span",{},h("b",{},"Astra"),h("small",{},"3D world · Ride or watch live")),
      h("strong",{},loadingWorld?"Loading…":"Ride in 3D")],async()=>{
      if(loadingWorld)return;
      const task=enableWorld();draw();await task;
      if(live() && phase==="setup")draw();
    },".rr-alpine");
    button3d.disabled=loadingWorld;
    return button3d;
  }
  const live=()=>!signal.aborted && current();
  const trainer=()=>sensors.devices.get("trainer")?.control;
  const selected=()=>intervalAt(steps,elapsed,ftp,scale);
  const distance=()=>ride.distance/unitSize;
  const plans=[opts.planned,...(opts.mine||[]),...WORKOUTS].filter(w=>w?.sport==="ride" && w.steps?.length);
  const choices=[...new Map(plans.slice().reverse().map(w=>[w.id,w])).values()].reverse();
  let noticeTimer,disconnected,hud=null;
  const warn=(text,timeout=0,sensor)=>{
    // A lap or a recovered sensor should clear on its own. Never let an
    // old timer dismiss a trainer interruption or a later save warning.
    clearTimeout(noticeTimer);
    disconnected=sensor;
    // On the live ride screen a passing note is a Pulse. Notices that
    // need the rider stay in the status line above the controls.
    // In Astra the 3D ride has its own Pulses: a passing note goes there.
    if(text&&timeout&&updateWorld?.notice?.(text.replace(/\.$/,"").split(/\.\s+/).join(" · "))){
      status.hidden=true;status.textContent="";status.classList.remove("rr-confirm");
      return;
    }
    if(text&&timeout&&hud?.on){
      status.hidden=true;status.textContent="";status.classList.remove("rr-confirm");
      const [title,...rest]=text.replace(/\.$/,"").split(/\.\s+/);
      hud.pulses.show({key:"note",tone:/back|restored|reconnected|Picked up/i.test(text)?"mint":"sky",
        icon:/back|restored|reconnected/i.test(text)?"link":"info",title,text:rest.join(". "),ttl:Math.max(4000,timeout+1500)});
      return;
    }
    status.hidden=!text;
    status.classList.toggle("rr-confirm",timeout>0);
    status.textContent=text||"";
    if(timeout)noticeTimer=setTimeout(()=>warn(""),timeout);
  };
  function backup() {
    if (!ride || !live()) return;
    const snapshot={ride,workout,steps,scale,ftp,wheelMM,name};
    async function commit() {
      // If storage came back after setup, only claim an empty slot. A late
      // check must never write after a newer checkpoint or a closed editor.
      if (!draftChecked) {
        if (draftOccupied) return false;
        const previous=await storage.get(key);
        if (!live() || lastBackup!==attempt) return false;
        if (previous!=null) {draftOccupied=true;return false;}
        draftChecked=true;
      }
      // Start a normal lap write immediately, before a reload can cancel it.
      await storage.put(key,snapshot,{commit:true});
      return true;
    }
    backupPending=true;
    const attempt=commit().catch(()=>false);
    lastBackup=attempt;
    attempt.then(ok=>{
      // A late reply for an earlier lap must not override a newer checkpoint.
      if (lastBackup!==attempt || !live()) return;
      backupPending=false;
      storeOK=ok;
      if (draftOccupied) warn("Another paused ride is on this device. Save this ride or download its FIT file before leaving.",0,"draft");
      else if (!ok) warn("Keep "+product+" open. Couldn’t save a recovery copy. Try again before leaving.",0,"draft");
      else if (disconnected==="draft") warn("");
    });
  }
  async function lockScreen() {
    if (wake || !navigator.wakeLock || document.hidden || phase!=="recording") return;
    try {
      const lock=await navigator.wakeLock.request("screen");
      if (!live() || phase!=="recording" || wake) return void lock.release().catch(()=>{});
      wake=lock;
      lock.addEventListener("release",()=>{if (wake===lock) wake=null;},{once:true});
    } catch { /* Some devices restrict wake locks when the battery is low. */ }
  }
  function release() {
    wake?.release().catch(()=>{});
    wake=null;
    if (gps!=null) navigator.geolocation.clearWatch(gps);
    gps=lastFix=fixes=undefined;
  }
  function location() {
    if (indoor || gps!=null) return;
    if (!navigator.geolocation) { gpsError="GPS unavailable";return; }
    gpsError="";
    try {
      gps=navigator.geolocation.watchPosition(pos=>{
        if (!live() || phase!=="recording" || indoor || Date.now()-pos.timestamp>12000) return;
        const point=gpsStep(lastFix,pos);
        if (!point) return;
        lastFix=point.fix;
        fixes={...point.fix,spd:point.spd,now:performance.now()};
        ride.distance+=point.distance;
        gpsError="";
      },e=>{
        if(!live() || phase!=="recording")return;
        lastFix=fixes=undefined;
        gpsError=e.code===1?"Location blocked":"Searching for GPS";
      },{enableHighAccuracy:true,maximumAge:0,timeout:12000});
    } catch { gpsError="GPS unavailable"; }
  }
  function snapshot(now) {
    const values=sensors.metrics(now,wheelMM);
    if(control==="terrain" && gear)values.gear=gear;
    if (!indoor && fixes && now-fixes.now<6000) {
      for (const k of ["lat","lon","ele"]) values[k]=fixes[k];
      values.spd??=fixes.spd;
    }
    return values;
  }
  // A dropped link, a missed reply or a gap in readings is the radio, not
  // the rider. Ride on, and take control back once the trainer answers.
  let regain=null,regains=0,regainedAt=0,proven=false,skipped=false;
  function dropRegain(){
    regain=null;
    if(disconnected==="trainer-regain")warn("");
  }
  function trainerLost(reason,interrupted=false) {
    if (!live()) return;
    const wasControlled=control!=="free";
    const soft=wasControlled&&phase==="recording"&&!!(world||opts.mac)&&proven&&regains<4&&/disconnected|did not respond|data stopped/i.test(reason);
    if(soft)regain={mode:control,gear,roadFeel,texture,next:performance.now()+1500};
    setControl("free");
    if(soft){
      warn(reason.replace(/\s*(Check|Reconnecting).*$/,"")+" Riding on · resistance returns with the trainer.",0,"trainer-regain");
      renderLive();
      return;
    }
    if(!wasControlled&&phase==="recording"&&hud?.on){
      // Ride data only: nothing to decide, the ride carries on.
      if(disconnected==="trainer-stale")warn("");
      hud.pulses.show({key:"sensor-trainer",tone:"rose",icon:"link",cell:"pwr",title:"Trainer dropped · riding on",
        text:/Reconnecting/.test(reason)?"Reconnecting…":"Pair it again after you pause",ttl:9000});
      return;
    }
    if(wasControlled&&(phase==="recording"||phase==="paused"))reviewTrainer=easeTrainer=true;
    if (phase==="recording" && wasControlled) pause(interrupted);
    else if (phase==="setup" || phase==="paused") draw();
    warn(reason);
  }
  function adjust() {
    const target=selected(), t=trainer();
    if (phase!=="recording" || !t?.active || control==="free") return;
    if (steps.length && !target) {
      setControl("free");
      t.stop();
      if(hud?.on){hud.doneSaid=true;hud.pulses.show({key:"done",tone:"mint",icon:"flag",title:"Workout complete",text:"Trainer control is off · ride on freely",ttl:9000});}
      else warn("Workout complete. Trainer control is off.");
      draw();
      return;
    }
    if (control==="terrain") {
      const now=performance.now();
      gearHold=holdCadence(gearHold,{cad:sensors.metrics(now,wheelMM).cad,gear:gear??6,now,slope:roadSlope(world.grade(),terrainScale,!!world.feel)});
      gear=gearHold.gear;
      if(ride.world)ride.world.virtualGear=gear;
      t.follow({grade:world.grade(),ahead:world.grade,strength:terrainScale,gear,trim:gearHold?.trim,
      surface:roadFeel?world.surface():"Asphalt",position:ride.world.s,texture,feel:world.feel?.()},now);
    } else if (control==="erg") t.set("erg",ergRelief(target?.watts??manualWatts,performance.now()));
    else t.set("level",level*(target?.fraction??1));
  }
  // ERG at a low cadence asks ever more torque: ease the target while the
  // rider is grinding below 60 rpm, then return to it once they spin up.
  let ergEase={factor:1,at:0};
  function ergRelief(watts,now){
    const cad=sensors.metrics(now,wheelMM).cad;
    ergEase=easeErg(ergEase,cad,now);
    return Math.round(watts*ergEase.factor);
  }
  // Only an active Astra ride needs 100 ms input windows. Keep the single
  // recorder clock (including its pause-on-stall guard) independent of FPS.
  let lastService=0;
  function cadence(riding){
    clearInterval(timer);
    timer=riding?setInterval(()=>tick(true),100):setInterval(tick,500);
  }
  function tick(intermediate=false) {
    if (!live()) return destroy();
    const now=performance.now();
    const service=!intermediate||now-lastService>=480;
    if(service)lastService=now;
    if(service&&indoor&&["paused","setup","recording"].includes(phase))sensors.checkTrainerPower(now);
    if(phase==="paused"||phase==="setup")diagnostics();
    if(quickUntil){
      if(now>=quickUntil||document.hidden||document.querySelectorAll("dialog[open]").length!==1)cancelQuick();
      else if(!checkingRide&&canLaunch(now)){start(true);return;}
    }
    // Keep the native trainer deadline tied to the recorder itself. A
    // stalled recorder must release resistance even if the HUD still draws.
    const t=trainer();
    if(service&&(t?.calibrating||t?.owned||t?.pending)){
      sensors.devices.get("trainer")?.device.heartbeat?.().catch(()=>{});
    }
    if (phase==="recording") {
      // Pause is pressed and the road is settling to a stop (alpine.js
      // settledPause). The ride ended at the press: leave this time out of it.
      if(updateWorld?.settling?.()){base=elapsed;since=lastTick=now;return;}
      const gap=(now-lastTick)/1000;
      // The clock stalled (a hidden tab, a sleeping screen). Leave the gap
      // out of the ride and carry on, easing the trainer back in.
      if ((gap>10 && control!=="free") || (world && gap>5)) {
        if(skipped){
          // Still stalled: nothing is supervising the trainer. Stop it.
          skipped=false;pause(true);
          warn("Recording paused after a long interruption. Check your setup before resuming.");
          return;
        }
        skipped=true;
        base=elapsed;since=lastTick=now;
        if(t?.active)t.terrain=null;
        warn("Picked up after an interruption.",3200);
        return;
      }
      skipped=false;
      if(control!=="free"&&t?.active){
        proven=true;
        if(regains&&now-regainedAt>15000)regains=0;
      }
      if(regain&&service&&now>=regain.next){
        const item=sensors.devices.get("trainer"),link=item?.control;
        if(link&&!link.active&&!link.starting&&!link.calibrating&&link.ranges[regain.mode]&&
           Number.isFinite(item.received)&&now-item.received<1500&&!(steps.length&&regain.mode==="terrain")){
          const back=regain;regain=null;
          regains++;regainedAt=now;
          setControl(back.mode);
          if(back.mode==="terrain"){gear=back.gear??6;roadFeel=back.roadFeel;texture=back.texture;}
          gearHold=null;reviewTrainer=false;
          link.begin({reading:()=>item.received,recover:true}).then(()=>{
            if(live()&&phase==="recording"&&trainer()===link)adjust();
          });
          warn("Trainer back. Easing resistance in.",3200);
        }else regain.next=now+1000;
      }
      const device=sensors.devices.get("trainer"),lastData=control==="free"?lastRidingData(device):device?.received;
      const age=now-(lastData??Math.max(since,device?.connectedAt??0));
      if(t?.active)t.fresh(now);
      if(device&&age>=staleAfter){
        if(control!=="free")easeTrainer=true;
        if(status.hidden||status.classList.contains("rr-confirm")){
          // A recent sample can be valid at resume even if the first
          // notification afterwards is already missing its ride fields.
          const when=lastData>=since?"last reading at "+secondsText(base+(lastData-since)/1000):
            since-lastData<staleAfter?"last reading at most "+Math.ceil((since-lastData)/1000)+" s before "+(base?"resume":"start"):
            "waiting for readings";
          warn("Trainer data stale · "+when,0,"trainer-stale");
        }
      }else if(disconnected==="trainer-stale"){
        warn(control==="free"?"Trainer readings restored.":"Trainer readings restored. Easing resistance back in.",2800);
      }
      if (control!=="free" && (t?.dataExpired||now-Math.max(since,lastData??0)>=stopAfter)) {
        // The link may still accept commands. Stop once, discard queued
        // targets and leave control off until the rider opts back in.
        const stopped=t?.stop();
        trainerLost("Trainer data stopped. Check resistance before resuming.",true);
        // A controlled link is only eligible for repair after the safety
        // stop has completed. Never reissue an ERG/grade target on reconnect.
        stopped?.then(confirmed=>{if(confirmed&&(phase==="paused"||phase==="recording"))repairSilent("trainer",device,performance.now());});
        return;
      }
      if(service&&world){
        repairSilent("power",sensors.devices.get("power"),now);
        repairSilent("trainer",device,now);
      }
      elapsed=base+(now-since)/1000;
      const sec=Math.floor(elapsed), values=snapshot(now);
      // A wheel sensor can also provide distance where location permission is unavailable.
      if (world) ride.distance+=world.step(gap,values,now,sensors.powerWindow(lastTick,now,ride.world?.raceSensor),trainerReports(device,now));
      else if ((indoor || gpsError==="Location blocked" || gpsError==="GPS unavailable") && gap<=4 && values.spd!=null)
        ride.distance+=values.spd*gap;
      lastTick=now;
      const sampleDue=ride.s.t.at(-1)!==sec;
      if(!service&&!sampleDue)return;
      if (sampleDue) appendSample(ride,sec,values);
      const index=selected()?.index??-1;
      const crossed=index!==intervalIndex && intervalIndex>=0;
      if (crossed) markLap(ride);
      intervalIndex=index;
      // Follow the road on each half-second tick. Keep ERG, recording,
      // fan and workout timing on their existing one-second cadence.
      if (control==="terrain"?service:sampleDue) adjust();
      if (sampleDue&&world&&fan)sendFan(fanDemand(values.pwr,ftp));
      if (crossed || (sampleDue && sec>=nextBackup)) {backup();nextBackup=sec+10;}
      if (elapsed>=86400) { pause(true);warn("24 hours recorded. Finish and save this ride.");return; }
    }
    if (service&&(phase==="recording" || phase==="paused")) renderLive();
  }
  function cancelQuick(){
    quickUntil=0;
    if(disconnected==="quick")warn("");
  }
  function canLaunch(now){
    return quickUntil>now&&phase==="setup"&&!ride&&storeOK&&modal.open&&!document.hidden&&
      document.querySelectorAll("dialog[open]").length===1&&!opts.offline&&navigator.onLine!==false&&
      !workout&&(control==="free"||control==="terrain")&&!sensors.pending.size&&!trainer()?.calibrating&&
      world?.preferences?.().auto&&astraPrefs.quickReady(ridePrefs.last,sensors.devices,now);
  }
  function joinCountdown(friend,valid,{again=false}={}) {
    return new Promise(resolve=>{
      const abort=new AbortController();
      const number=h("strong.as-join-number",{role:"timer","aria-label":"Seconds until joining"},"5");
      const message=h("p",{role:"status","aria-atomic":"true"},"Astra will use their latest position.");
      const cancel=button("Cancel join",()=>finish(null));
      const panel=h("dialog.as-friend-countdown",{"aria-labelledby":"as-join-title"},
        h("h3",{id:"as-join-title"},(again?"Rejoin ":"Join ")+friend.name),number,message,cancel);
      let timer,done=false;
      function finish(result){
        if(done)return;
        done=true;clearTimeout(timer);abort.abort();
        signal.removeEventListener("abort",stop);
        document.removeEventListener("visibilitychange",hide);
        if(panel.open)panel.close();
        panel.remove();
        resolve(result);
      }
      const stop=()=>finish(null);
      const hide=()=>{if(document.hidden)stop();};
      signal.addEventListener("abort",stop,{once:true});
      document.addEventListener("visibilitychange",hide);
      panel.oncancel=e=>{e.preventDefault();e.stopPropagation();stop();};
      modal.append(panel);panel.showModal();cancel.focus();
      const end=performance.now()+5000;
      async function tick(){
        if(!valid()||!friend.active())return finish({unavailable:true});
        const left=Math.max(0,Math.ceil((end-performance.now())/1000));
        if(left){
          if(number.textContent!==String(left))number.textContent=String(left);
          timer=setTimeout(tick,Math.max(30,end-performance.now()-(left-1)*1000));
          return;
        }
        number.textContent="…";
        number.removeAttribute("role");number.removeAttribute("aria-label");
        message.textContent="Finding your friend’s latest position…";
        try{
          const place=await friend.land(abort.signal);
          if(!done)finish(place&&valid()?{place}:{unavailable:true});
        }catch{
          if(!done)finish({unavailable:true});
        }
      }
      tick();
    });
  }
  async function rejoinFriend(friend) {
    if(joiningFriend||!live()||phase!=="recording"||!friend.active())return;
    const expected=world,recording=ride;
    const valid=()=>live()&&modal.open&&!document.hidden&&phase==="recording"&&
      world===expected&&ride===recording&&!savePending&&friend.active();
    joiningFriend=true;
    let joined;
    try{joined=await joinCountdown(friend,valid,{again:true});}
    finally{joiningFriend=false;}
    if(!joined||!valid())return;
    if(!joined.place||!friend.place(joined.place))
      return warn("Couldn’t rejoin at a fresh position. Your ride is still recording.",3000);
    backup();
    renderLive();
  }
  async function start(automatic) {
    if(checkingRide||joiningFriend||!live()||savePending||(phase!=="setup"&&phase!=="paused"))return;
    const friend=!ride&&phase==="setup"?world?.friendStart?.():null;
    if(world&&opts.astraAccount){
      const expected=world, initial=phase;
      checkingRide=true;
      let allowed=false;
      try{
        allowed=await opts.verifyAstra?.();
      }catch{ /* No start without a current decision. */ }
      finally{checkingRide=false;}
      if(!live()||expected!==world||initial!==phase)return;
      if(allowed!==true){
        cancelQuick();
        return warn(ride?"Check your Astra licence and connection. You can still finish and save this ride.":"Check your Astra licence and connection before starting.");
      }
    }
    // Check the sensors, visibility and trainer state again after the request.
    if(automatic===true&&!canLaunch(performance.now()))return cancelQuick();
    cancelQuick();
    if (!live() || savePending || (phase!=="setup" && phase!=="paused")) return;
    if (trainer()?.calibrating)return warn("Finish or cancel calibration before starting.");
    if (loadingWorld || (world && !world.valid())) return;
    if (ride?.world && !world) return warn("Reopen this ride online to resume in 3D, or finish it here.");
    if (document.hidden && (world || control!=="free")) return warn("Keep "+product+" on screen for trainer control.");
    if (holdUp()) {
      if(firstTrainer())warn("Reconnecting your trainer. Start again in a moment.",2400);
      return;
    }
    if (steps.reduce((n,s)=>n+s.secs,0)>86400) return warn("Choose a workout under 24 hours.");
    if (steps.length && control==="erg" && !ftp) {world?.show("Ride");return warn("Set your FTP to use workout targets.");}
    if (control!=="free" && (!trainer() || !trainer().ranges[control])) return warn("Pair a controllable trainer first.");
    if (elapsed>=86400) return;
    let landing;
    if(friend){
      const expected=world,expectedTrainer=trainer(),expectedControl=control;
      const valid=()=>live()&&modal.open&&!document.hidden&&phase==="setup"&&!ride&&!savePending&&world===expected&&
        !holdUp()&&!trainer()?.calibrating&&trainer()===expectedTrainer&&control===expectedControl;
      joiningFriend=true;
      let joined;
      try{joined=await joinCountdown(friend,valid);}
      finally{joiningFriend=false;}
      if(!live()||!modal.open||!joined)return;
      if(!joined.place||!valid()||!friend.active())
        return warn("Couldn’t join at a fresh position. Check your friend is still riding, then try again.");
      landing=joined.place;
    }
    warn(storeOK?"":"Keep "+product+" open. Ride recovery is unavailable.",0,storeOK?undefined:"draft");
    if (!ride) {
      ride=newRide(indoor,Date.now());
      name=workout===":intervals"?"Intervals":workout?choices.find(w=>w.id===workout)?.name||"Workout":indoor?"Indoor ride":"Outdoor ride";
    }
    if(world) {
      const fresh=!ride.world;
      if(fresh&&world.preferences){
        const {route,build,display,auto}=world.preferences();
        const last=route&&{...route,at:Date.now(),build,workout,auto:auto&&(control==="free"||control==="terrain")&&!workout&&motionDevice()};
        if(last&&workout===":intervals")last.intervals={...quick};
        ridePrefs.update({last,display,sensors:ridePrefs.sensorSettings(),onboarded:true});
      }
      world.start(ride,motionDevice(),landing);
      if(fresh)name="Astra · "+world.name+(workout?" · "+name:"");
    }
    reviewTrainer=false;recovered=false;
    phase="recording";
    base=elapsed;
    since=lastTick=performance.now();
    if(world)cadence(true);
    location();
    lockScreen();
    draw();
    tick();
    if (control!=="free" && phase==="recording") {
      const t=trainer(),device=sensors.devices.get("trainer");
      t.begin({reading:()=>device.received,recover:easeTrainer}).then(()=>{
        if(live() && phase==="recording" && trainer()===t)adjust();
      });
      easeTrainer=false;
    }
  }
  function pause(interrupted=false) {
    if (phase!=="recording") return;
    if (!interrupted) tick();
    if (phase!=="recording") return;
    phase="paused";
    if(world)cadence(false);
    sendFan(0);
    world?.stop();updateWorld=null;
    // Keep the final distance consistent with the review and the file between one-second ticks.
    if (ride.s.t.length>1) ride.s.dist[ride.s.t.length-1]=ride.distance;
    if(regain){dropRegain();reviewTrainer=easeTrainer=true;}
    if (control!=="free"){
      easeTrainer=!!(trainer()?.ramp||trainer()?.waiting);
      trainer()?.stop(true);
    }
    if(disconnected==="trainer-stale")warn("");
    release();
    backup();
    draw();
  }


  function changePlan(id,redraw=true) {
    workout=id;
    if (id && control==="terrain") setControl("free");
    const w=choices.find(w=>w.id===id);
    steps=id===":intervals"?quickIntervals(quick):w?flatten(w).filter(s=>Number.isFinite(s.secs) && s.secs>0 && Number.isFinite(s.from) && Number.isFinite(s.to)):[];
    if (w?.targetFtp) ftp=w.targetFtp;
    else ftp=opts.ftp;
    scale=100;
    if(redraw)draw();
  }
  function quickSettings() {
    const settings=h("div.rr-quick");
    for(const [k,title,min,max] of intervalFields) {
      settings.append(numberField(title,quick[k],min,max,n=>{
        quick[k]=n;
        steps=quickIntervals(quick);
        updatePreview();
      }));
    }
    return settings;
  }
  function updatePreview(updateControl=true) {
    const settings=main.querySelector(".rr-control");
    if (settings && updateControl) settings.replaceWith(controlSettings());
    const preview=main.querySelector(".rr-preview");
    if (!preview) return;
    const duration=secondsText(steps.reduce((n,s)=>n+s.secs,0));
    preview.replaceChildren(graph(),h("small",{text:duration+" · "+steps.length+" intervals"}));
  }
  function graph(index=-1) {
    if (!steps.length) return null;
    const ceiling=Math.max(1.2,...steps.map(s=>Math.max(s.from,s.to)));
    const total=steps.reduce((sum,s)=>sum+s.secs,0);
    const chart=h("div.rr-profile",{"aria-label":"Workout profile · "+secondsText(total),role:"img"});
    const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
    svg.setAttribute("viewBox","0 0 500 48");
    svg.setAttribute("preserveAspectRatio","none");
    let x=0;
    steps.forEach((s,i)=>{
      const right=x+500*s.secs/total;
      const path=document.createElementNS(svg.namespaceURI,"path");
      const y=v=>48-46*clamp(v/ceiling,0,1);
      path.setAttribute("d",`M${x} 48V${y(s.from)}L${right} ${y(s.to)}V48Z`);
      path.setAttribute("fill",i===index?"var(--rr-hot)":s.from>=0.9?"#ff8958":s.from>=0.72?"#40b6a8":"#6197dc");
      if (index>i) path.setAttribute("opacity","0.4");
      svg.append(path);
      x=right;
    });
    chart.append(svg);
    return chart;
  }
  function showTrainerDetails(panel,item,now){
    if(!panel?.parentElement?.open)return;
    const lines=trainerDetails(item,now);
    while(panel.childElementCount>lines.length)panel.lastElementChild.remove();
    lines.forEach((text,i)=>{
      if(!panel.children[i])panel.append(h("small",{text}));
      else if(panel.children[i].textContent!==text)panel.children[i].textContent=text;
    });
  }
  function showTrainerPower(row){
    const item=sensors.devices.get("trainer");
    const line=row.querySelector("[data-trainer-power]");
    if(!line)return;
    const power=item?.values.pwr;
    const live=power!=null&&performance.now()-power.now<staleAfter;
    const fromTrainer=!!(power||item?.supportsPower||item?.hadPower);
    const signal=live?"live":power?"stale":"waiting";
    const text=fromTrainer?"From smart trainer · "+(live?Math.round(power.n)+" W":"Waiting for power"):"";
    if(line.textContent!==text)line.textContent=text;
    if(line.hidden===fromTrainer)line.hidden=!fromTrainer;
    if(line.dataset.signal!==signal)line.dataset.signal=signal;
    const action=fromTrainer?"Change":"Pair";
    const badge=row.querySelector("b");
    if(badge.textContent!==action){
      badge.textContent=action;
      if(fromTrainer)row.setAttribute("aria-label","Change power meter. From smart trainer. Pair a separate meter.");
      else row.removeAttribute("aria-label");
    }
  }
  function diagnostics(){
    readiness?.refresh();
    // Setup shows what the sensors read right now, beside the Devices row.
    const reading=world&&sensors.devices.size&&main.querySelector("#as-device-status small");
    if(reading){
      const m=sensors.metrics(performance.now(),wheelMM);
      const parts=[m.pwr!=null&&Math.round(m.pwr)+" W",m.hr!=null&&Math.round(m.hr)+" bpm",m.cad!=null&&Math.round(m.cad)+" rpm"].filter(Boolean);
      const text=parts.length?parts.join(" · "):"Waiting for data";
      if(reading.textContent!==text)reading.textContent=text;
      reading.dataset.signal=parts.length?"live":"waiting";
    }
    const row=main.querySelector('[data-sensor="power"]');
    if(row)showTrainerPower(row);
    for(const [kind,item] of sensors.devices){
      const line=main.querySelector('[data-sensor="'+kind+'"] small');
      if(!line)continue;
      const now=performance.now(),last=item.received,age=Math.floor((now-last)/1000);
      if(item.device.diagnostics&&(!item.checked||now-item.checked>=6000)){
        item.checked=now;
        item.device.diagnostics().then(info=>{item.info=info;item.infoAt=performance.now();}).catch(()=>{});
      }
      const info=item.info||{};
      const signal=last==null?"waiting":now-last<staleAfter?"live":"stale";
      const state=signal==="waiting"?"Awaiting data":signal==="live"?"Live":age+" s since data";
      const name=item.device.name||"Connected";
      const data=[world&&signal!=="live"?name+" ("+state+")":name+" · "+state];
      if(world&&kind==="trainer")showTrainerDetails(main.querySelector("[data-trainer-report]"),item,now);
      if(opts.mac){
        for(const [field,unit] of [["hr"," bpm"],["pwr"," W"],["cad"," rpm"],["spd"," km/h"]]){
          const v=item.values[field];
          if(v&&now-v.now<staleAfter)data.push(Math.round(v.n*(field==="spd"?3.6:1))+unit);
        }
        if(info.battery!=null)data.push(info.battery+"% battery");
        if(info.rssi!=null)data.push(info.rssi+" dBm");
        const detail=main.querySelector('[data-radio="'+kind+'"]');
        if(detail)detail.textContent=[info.manufacturer,info.model,info.firmware&&"Firmware "+info.firmware,
          info.services?.length&&"BLE "+info.services.join(" / ")].filter(Boolean).join(" · ")||"Reading device details…";
      }
      if(line.dataset.signal!==signal)line.dataset.signal=signal;
      const text=data.join(" · ");
      if(line.textContent!==text)line.textContent=text;
    }
  }
  function persistSensors(){
    if(!canRemember)return;
    (remember?storage.put(sensorKey,saved):storage.del(sensorKey)).catch(()=>warn("Couldn’t update remembered sensors."));
  }
  // Only IDs explicitly remembered by the rider survive this recorder.
  // Each retry owns one token. Forget, Disconnect and close invalidate even
  // a pending Bluetooth request, whose promise may resolve much later.
  function cancelRetry(kind){
    const link=reconnect.get(kind);
    if(link){
      clearTimeout(link.timer);
      reconnect.delete(kind);
      // An attempt still waiting for its sensor would hold every other pairing.
      if(link.busy)sensors.cancel(kind);
    }
    if(restoredLink?.kind===kind)restoredLink=null;
    if(unavailable===kind)unavailable=null;
  }
  function retry(kind,device,previous){
    const id=device?.id||saved[kind];
    if(!live()||!id||(!opts.mac&&!world)||(!device&&!remember&&!opts.mac))return false;
    if(!reconnect.has(kind)){
      const link={kind,id,device,attempts:0,hasPower:!!(previous?.hadPower||previous?.values.pwr)};
      reconnect.set(kind,link);
      schedule(link,200);
    }
    return true;
  }
  function schedule(link,delay){
    if(link.busy||document.hidden&&!link.device)return;
    clearTimeout(link.timer);
    link.timer=setTimeout(async()=>{
      const {kind,id}=link;
      if(!live()||document.hidden&&!link.device||reconnect.get(kind)!==link||(!opts.mac&&!world))return;
      if(!["paused","setup","recording"].includes(phase))return;
      // A save in progress only postpones the attempt: if it fails, the
      // ride is still open and the sensor is still wanted.
      if(savePending)return schedule(link,1000);
      // CoreBluetooth resolves one peripheral at a time. Busy time does
      // not consume an attempt or lengthen the other sensor's backoff.
      if(sensors.pending.size||trainer()?.calibrating)return schedule(link,200);
      link.busy=true;link.refresh=false;
      backgroundPair=link;
      try{await pair(kind,id,link);}
      finally{backgroundPair=null;link.busy=false;}
      if(reconnect.get(kind)===link)schedule(link,[600,1250,2500][link.attempts++]??5000);
    },delay);
  }
  function repairSilent(kind,item,now){
    if(!item||!world||!live()||!item.device.id||sensors.pending.size||
      reconnect.has(kind)||trainer()?.calibrating||sensors.devices.get(kind)!==item||
      sensorLink(kind,item,now)!=="silent")return;
    const t=item.control;
    if(kind==="trainer"&&(control!=="free"||t?.active||t?.owned||t?.pending))return;
    // remove() only stops this subscription if another role shares the radio.
    if(retry(kind,item.device,item)){
      sensors.remove(kind);
      if(phase==="paused")draw();
    }
  }
  function rideSignal(now,watts){
    let waiting;
    for(const kind of ["power","trainer"]){
      const link=reconnect.get(kind),item=sensors.devices.get(kind);
      const name=kind==="trainer"?"trainer":"power meter";
      if(link)return {state:"reconnecting",label:"Reconnecting "+name+"…"};
      if(unavailable===kind)return {state:"unavailable",label:kind==="power"?"Pair power meter":"Pair trainer"};
      if(!item)continue;
      const health=sensorLink(kind,item,now);
      if(health!=="live"){
        if(health!=="waiting")item.recovering=true;
        waiting={state:"waiting",label:health==="waiting"?"Waiting for power…":"No "+name+" data"};
      }else if(kind==="trainer"&&watts==null&&(item.hadPower||item.values.pwr)){
        // Speed-only fragments are useful. Preserve the subscription and
        // never announce that power has returned until a watts frame arrives.
        waiting={state:"waiting",label:"Waiting for power…"};
        item.recovering=true;
      }else if(item.recovering){
        item.recovering=false;
        restoredLink={kind,until:now+3000,label:(kind==="trainer"?"Trainer":"Power meter")+" back"};
      }
    }
    if(waiting)return waiting;
    if(restoredLink?.until>now&&sensors.devices.has(restoredLink.kind))
      return {state:"restored",label:restoredLink.label};
    return null;
  }
  async function pair(kind,remembered,link) {
    if (!live() || savePending) return;
    if (sensors.pending.size) {
      // A Pair pressed while another sensor reconnects must not just do nothing.
      if(!link&&!remembered&&backgroundPair)warn(sensorNames[backgroundPair.kind]+" is reconnecting. Try again in a moment, or stop retrying it first.",2400);
      return;
    }
    if (trainer()?.calibrating) return;
    if(!link){cancelRetry(kind);warn("");}
    if (sensors.devices.has(kind)) {
      if(link){cancelRetry(kind);return;}
      if (kind==="trainer") {
        dropRegain();
        setControl("free");
        await trainer()?.stop();
        cancelRetry(kind);
      }
      sensors.remove(kind);
      delete saved[kind];persistSensors();
    } else {
      try {
        const pairing=sensors.pair(kind,(_,device)=>{
          if (!live()) return;
          const again=retry(kind,device);
          if(phase==="recording"&&world&&kind==="power")renderLive();
          else if(phase==="recording"&&hud?.on){
            disconnected=kind;
            hud.pulses.show({key:"sensor-"+kind,tone:"rose",icon:kind==="heart"?"heart":"link",
              cell:{heart:"hr",power:"pwr",cadence:"cad",trainer:"pwr"}[kind],title:SENSOR_SHORT[kind]+" dropped · riding on",
              text:again?"Reconnecting…":"Pair it again after you pause",ttl:9000});
          }
          else warn(sensorNames[kind]+(again?" disconnected. Reconnecting…":" disconnected. Pair again when ready."),0,kind);
          if (phase!=="recording") draw();
        },(reason,device,previous)=>{
          const again=device&&retry(kind,device,previous);
          if(again&&world&&phase==="recording"&&control==="free")renderLive();
          else trainerLost(reason+(again?" Reconnecting…":""));
        },remembered,link?.device,()=>live()&&(!link||
          reconnect.get(kind)===link&&["paused","setup","recording"].includes(phase)));
        if(phase!=="recording"&&!link)draw();
        await pairing;
        if (!live()) return;
        if(link&&(reconnect.get(kind)!==link||!["paused","setup","recording"].includes(phase))){
          sensors.remove(kind);
          if(phase==="paused"||phase==="setup")draw();
          return;
        }
        const item=sensors.devices.get(kind);
        if(link&&item){
          cancelRetry(kind);
          item.recovering=!!link.device;
          item.hadPower=link.hasPower;
        }
        if((opts.mac||remember)&&item?.device.id){
          saved[kind]=item.device.id;
          if(remember)persistSensors();
        }
        if(remembered&&item&&!quickUntil&&!(world&&phase==="recording"&&(kind==="trainer"||kind==="power"))){
          if(kind==="trainer")warn("Smart trainer connected. Check resistance before resuming.");
          else if(phase==="recording"&&hud?.on){
            if(disconnected===kind)disconnected=undefined;
            hud.pulses.show({key:"sensor-"+kind,tone:"mint",icon:kind==="heart"?"heart":"check",
              cell:{heart:"hr",power:"pwr",cadence:"cad"}[kind],title:SENSOR_SHORT[kind]+" back",ttl:4500});
          }
          else if(status.hidden||status.classList.contains("rr-confirm")||disconnected===kind)
            warn(sensorNames[kind]+" reconnected.",3200);
        }
        if (kind==="trainer") {
          const t=trainer();
          if (!t&&(!link||!world)) warn("Ride data only · No resistance control");
          if (t?.ranges.level) {
            const {min,max}=t.ranges.level;
            level=(min+Math.round((max-min)*0.2))/10;
          }
        }
      } catch (e) {
        if (!live()) return;
        if(link){
          if(!["paused","recording","setup"].includes(phase))return;
          if(reconnect.get(kind)===link&&!opts.mac&&["NotAllowedError","SecurityError"].includes(e.name)){
            cancelRetry(kind);
            if(link.device||phase==="recording")unavailable=kind;
            warn(sensorNames[kind]+" unavailable. Pair again in Devices.",0,kind);
          }else if(!link.refresh)return;
        }
        else{
          const said=pairFailure(e,{mac:!!opts.mac,remembered:!!remembered,name:sensorNames[kind]});
          if(said)warn(said);
        }
      }
    }
    if (live() && phase!=="recording") draw();
  }
  function toggle(text,checked,change) {
    const input=h("input",{type:"checkbox",checked,onchange:()=>change(input.checked)});
    return h("label.al-remember",{},input,text);
  }
  // A controller's presses and long presses become ride actions. With no
  // ride on screen, only the gear buttons mean anything.
  function controllerActions(events){
    for(const e of events){
      if(buttonSink&&phase==="recording"&&live()&&!document.hidden)buttonSink(e.action,e);
      // "Pause or resume": the button that paused the ride brings it back, as P does.
      else if(e.action==="pause"&&phase==="paused"&&live()&&!document.hidden&&document.querySelectorAll("dialog[open]").length===1)
        foot.querySelector(".as-pause-card .rr-main:not(:disabled)")?.click();
      else if(e.action==="easier"||e.action==="harder")controllerShift(e.action==="easier"?-1:1);
    }
  }
  function holdWatch(){
    if(buttonTick||!shifters.length)return;
    buttonTick=setInterval(()=>{
      if(!shifters.length){clearInterval(buttonTick);buttonTick=null;return;}
      for(const s of shifters)controllerActions(s.presses?.tick(performance.now())||[]);
    },80);
  }
  function saveButtons(){
    const diff={};
    for(const [key,pair] of Object.entries(buttons))if(pair.join()!==DEFAULT_BUTTONS[key].join())diff[key]=pair;
    try{Object.keys(diff).length?localStorage.setItem(BUTTONS_KEY,JSON.stringify(diff)):localStorage.removeItem(BUTTONS_KEY);}catch{}
  }
  // Pair up to two controllers, and choose what each button does.
  function controllerSettings(){
    if(!world||!sensors.bluetooth?.requestDevice)return null;
    const section=h("details.rr-buttons",{},h("summary",{},"Zwift controllers"));
    // (open as it was: pairing redraws the panel)
    section.open=buttonsOpen;
    section.addEventListener("toggle",()=>{buttonsOpen=section.open;});
    {
      const n=shifters.length,full=n>=MAX_SHIFTERS;
      const pair=button(full?"Both controllers connected":n?"Pair second controller":"Pair Zwift controller",()=>pairShifter());
      pair.disabled=full||sensors.pending.has("shifter");
      section.append(pair,h("small.rr-shifters",{text:n?"Connected: "+shifters.map(s=>s.device?.name||"Zwift controller").join(" and ")+
        (full?".":". A Zwift Play set or a Click for each hand pairs as two."):"Click, Play or Ride. At a junction the steer buttons choose the road; long presses turn round or pause."}));
    }
    const actions=BUTTON_ACTIONS;
    const row=(key,name)=>{
      const pick=i=>{
        const el=select(actions,buttons[key][i],v=>{buttons={...buttons,[key]:i?[buttons[key][0],v]:[v,buttons[key][1]]};saveButtons();});
        el.setAttribute("aria-label",name+(i?" · long press":" · press"));
        el.dataset.button=key;el.dataset.hold=String(!!i);
        return el;
      };
      return h("div.rr-button-row",{},h("b",{text:name}),pick(0),pick(1));
    };
    const head=h("div.rr-button-row.rr-button-head",{},h("span",{text:"Button"}),h("span",{text:"Press"}),h("span",{text:"Long press"}));
    const table=h("div.rr-button-map",{role:"group","aria-label":"Controller buttons"},head,...ZWIFT_KEYS.map(([key,name])=>row(key,name)));
    const reset=button("Reset buttons",()=>{buttons=buttonMap(null);saveButtons();draw();});
    section.append(h("div.rr-button-actions",{},h("small",{text:"Click: + and −. Play and Ride: both hands’ buttons. Away from a junction, “Left road” and “Right road” shift gears where gears are manual, or move your riding line."}),reset),table);
    return section;
  }
  function accessories(){
    if(!world||(!navigator.getGamepads&&!opts.fan))return controllerSettings();
    const group=h("details",{},h("summary",{},"Ride accessories"));
    if(navigator.getGamepads)group.append(toggle("Gamepad steering",gamepad,on=>gamepad=on),
      h("small",{},"Left stick to steer · D-pad at junctions · shoulder buttons to shift virtual gears."));
    if(opts.fan)group.append(toggle("Fan bridge",fan,on=>fan=on),
      h("small",{},"Requires a local fan adapter and power readings. Shares only fan speed on this Mac."));
    const pads=controllerSettings();
    return pads?[group,pads]:group;
  }
  function devices() {
    const section=h("section.rr-panel",{},h("h3",{},world&&icon("wave"),opts.mac?"Mac Bluetooth":"Sensors"));
    if(world)section.classList.add("as-devices");
    if (!sensors.bluetooth?.requestDevice) {
      if(opts.astraAccount&&!opts.mac){
        section.append(h("div.as-simulated",{},icon("bolt",19),h("div",{},h("b",{},"Simulated power"),
          h("small",{},"You can ride here. Only measured power is saved in the FIT file."))),
          h("p",{},"To record sensor data, pair in Astra for Mac or in Chrome on desktop or Android."));
      }else section.append(h("p",{text:opts.mac?"The Astra Bluetooth connection is unavailable. Reopen Astra and check Bluetooth access in System Settings.":world?
        "Pair sensors in Astra on Mac or Chrome on desktop or Android. You can ride here with simulated power.":"Bluetooth pairing needs a compatible browser, such as Chrome on Android or desktop. You can still record here."}));
      if(world&&navigator.getGamepads)section.append(...[accessories()].flat().filter(Boolean));
      return section;
    }
    for (const kind of indoor?["trainer","power","heart","cadence"]:["power","heart","cadence"]) {
      const item=sensors.devices.get(kind);
      const label=h("span",{},sensorNames[kind],item && h("small",{text:item.device.name||"Connected"}));
      const glyph=world&&icon(sensorIcons[kind],21);
      const retrying=reconnect.has(kind);
      const autoPower=kind==="power"&&indoor&&!item&&!retrying&&!sensors.pending.has(kind);
      if(autoPower)label.append(h("small",{"data-trainer-power":true,hidden:true}));
      const action=retrying?"Stop retrying":item?"Disconnect":sensors.pending.has(kind)?"Pairing…":"Pair";
      // The whole empty slot can pair a device. Once connected, only the
      // explicit button can disconnect it while checking the readings.
      const separate=world&&(item||retrying);
      const btn=button(separate?action:[glyph,label,h("b",{},action)],()=>{
        if(reconnect.has(kind)){
          cancelRetry(kind);
          if(disconnected===kind||kind==="trainer"&&reviewTrainer)warn(reviewTrainer?"Trainer disconnected. Check resistance before resuming.":"");
          draw();
        }else pair(kind);
      },separate?".as-disconnect":".rr-sensor");
      const row=separate?h("div.rr-sensor",{},glyph,label,btn):btn;
      if(separate)btn.setAttribute("aria-label",action+" "+sensorNames[kind]);
      btn.disabled=!retrying&&!!sensors.pending.size;
      row.dataset.sensor=kind;
      if(autoPower)showTrainerPower(row);
      section.append(row);
      if(item&&(opts.mac||world&&kind==="trainer")){
        const details=h("details",{},h("summary",{},sensorNames[kind]+" details"),
          opts.mac&&h("small",{"data-radio":kind},"Reading device details…"));
        (separate?row:section).append(details);
        if(world&&kind==="trainer"){
          const panel=h("div",{"data-trainer-report":true});
          details.append(panel);
          details.addEventListener("toggle",()=>showTrainerDetails(panel,item,performance.now()));
        }
        if(item.zero)section.append(button("Zero power meter",async()=>{
          if(sensors.pending.size||trainer()?.calibrating||!live()||!confirm("Take your feet off the pedals and follow your meter’s zeroing position. Start now?"))return;
          sensors.pending.add("power");draw();warn("Zeroing power meter…");
          try{
            const value=await zeroOffset(item.zero);
            if(live())warn("Power meter confirmed zero offset · "+value);
          }catch(e){if(live())warn(e.message);}
          finally{sensors.pending.delete("power");if(live())draw();}
        }));
      }
      if(!item&&canRemember&&saved[kind])section.append(button("Forget "+sensorNames[kind].toLowerCase(),()=>{
        cancelRetry(kind);delete saved[kind];persistSensors();draw();
      }));
    }
    if(canRemember&&(opts.mac||world)){
      const check=h("input",{type:"checkbox",checked:remember,onchange:()=>{
        for(const kind of reconnect.keys())cancelRetry(kind);
        remember=check.checked;saved={};
        if(remember)for(const [role,item] of sensors.devices)saved[role]=item.device.id;
        persistSensors();draw();
      }});
      section.append(h("label.al-remember",{},check,opts.mac?"Remember and reconnect sensors on this Mac":"Reconnect approved sensors on this device"),
        h("small",{},"Save for future rides on this device. Dropped connections retry during this ride. Trainer control always starts off."));
    }
    const t=trainer();
    if(t?.spin){
      const calibrate=button(t.calibrating?"Cancel calibration":"Calibrate trainer",()=>{
        if(t.calibrating){t.cancelSpin();return;}
        if(sensors.pending.size)return;
        t.calibrate((text,done)=>{
          if(!live())return;
          warn(text);if(done)draw();
        });
        draw();
      });
      section.append(calibrate);
    }
    const spinHelp=t&&!t.spin&&h("small",{},"Spin-down unavailable. Use the trainer’s own app if needed.");
    if(!world&&spinHelp)section.append(spinHelp);
    if (sensors.devices.has("cadence") || sensors.devices.has("power")) {
      section.append(h("details",{},h("summary",{},"Wheel size"),
        numberField("Circumference (mm)",wheelMM,500,3000,n=>wheelMM=n)));
    }
    const bridgeHelp=h("small",{text:"ANT+ sensors need a compatible Bluetooth bridge."});
    section.append(world?h("details",{},h("summary",{},"Sensor help"),spinHelp,bridgeHelp):bridgeHelp);
    const extra=accessories();
    if(extra)section.append(...[extra].flat().filter(Boolean));
    return section;
  }
  function numberField(title,value,min,max,change,step=1) {
    const input=h("input",{type:"number",inputmode:step<1?"decimal":"numeric",value,min,max,step,
      onchange:()=>{
        if (!input.value || !input.checkValidity()) { input.value=value;warn("Choose a value from "+min+" to "+max+".");return; }
        value=Number(input.value);
        change(value);
      }});
    return label(title,input);
  }
  function controllerShift(delta){
    return; // gears are automatic: Astra holds 80–95 rpm, so nothing shifts by hand
    if(phase!=="recording"||!live()||document.hidden)return;
    if(control!=="terrain"||steps.length)return;
    if(gear==null)gear=6;
    const next=phoneGear(control,steps.length,gear,trainer(),{gear,delta});
    if(next==null)return;
    gear=next;
    if(ride.world)ride.world.virtualGear=next;
    adjust();
    renderLive();
  }
  async function pairShifter(){
    if(shifters.length>=MAX_SHIFTERS||sensors.pending.has("shifter")||!sensors.bluetooth?.requestDevice)return;
    sensors.pending.add("shifter");
    if(live()&&phase!=="recording")draw();
    try{
      const presses=buttonPresses(()=>buttons);
      const link=await openZwiftShifter(sensors.bluetooth,{
        mac:!!opts.mac,
        onKeys:keys=>controllerActions(presses.feed(keys,performance.now())),
        paired:new Set(shifters.map(s=>s.device?.id).filter(Boolean)),
        onGone:()=>{
          if(!shifters.includes(link))return;
          shifters=shifters.filter(s=>s!==link);
          if(!closing)warn(shifters.length?"One controller disconnected. The other still works.":"Controller disconnected.");
          if(live()&&phase!=="recording")draw();
        }
      });
      if(closing){link.stop().catch(()=>{});return;}
      link.presses=presses;
      shifters=[...shifters,link];
      holdWatch();
      warn((shifters.length>1?"Both controllers connected":"Controller connected")+". Its buttons work on the ride.",2400);
    }catch(e){
      const said=pairFailure(e,{mac:!!opts.mac,controller:true});
      if(said)warn(said);
    }finally{
      sensors.pending.delete("shifter");
      if(live()&&phase!=="recording")draw();
    }
  }
  function controlSettings() {
    const t=trainer();
    if (!indoor || !t) return null;
    // Astra follows the terrain by default, so the automatic gears can
    // hold 80–95 rpm without the rider choosing a mode first.
    if(!terrainDefault&&control==="free"&&world&&!steps.length&&t.ranges.terrain&&phase!=="recording"&&!reviewTrainer){
      terrainDefault=true;setControl("terrain");
    }
    const modes=[["free","Ride only"]];
    if (t.ranges.erg) modes.push(["erg","ERG · watts"]);
    if (world && !steps.length && t.ranges.terrain) modes.push(["terrain","Follow terrain"]);
    if (t.ranges.level) modes.push(["level","Resistance"]);
    const title=reviewTrainer?"Trainer control on resume":"Trainer control";
    const settings=h("section.rr-panel.rr-control",{},label(title,select(modes,control,k=>{dropRegain();terrainDefault=true;if(k==="free" && control!=="free")t.stop();setControl(k);draw();})));
    if (control==="terrain") {
      const feel=label("Road feel",select([["0","Steady resistance"],["0.5","Light texture"],["1","Full texture"]],
        String(texture),v=>texture=Number(v)));
      feel.hidden=!roadFeel;
      settings.append(label("Gradient strength",select([["0","Flat"],["25","25%"],["50","50%"],["75","75%"],["100","100%"]],String(terrainScale),v=>terrainScale=Number(v))),
        toggle("Road surface resistance",roadFeel,on=>{roadFeel=on;feel.hidden=!on;}),feel,
        h("small",{},"Gears are automatic: Astra shifts for you to keep your cadence between 80 and 95 rpm. The Cog stays in one physical gear. Slopes ease over crests within −8% to +10%."));
      return settings;
    }
    if (control==="erg" && !steps.length) {
      const {min,max}=t.ranges.erg;
      const lower=Math.max(0,min), upper=Math.min(max,2000);
      manualWatts=clamp(manualWatts,lower,upper);
      settings.append(numberField("Target (W)",manualWatts,lower,upper,n=>manualWatts=n));
    }
    if (control==="level") {
      const {min,max}=t.ranges.level;
      settings.append(numberField(steps.length?"Level at 100% effort":"Resistance level",level,min/10,max/10,n=>{level=n;updatePreview();},0.1));
    }
    if (control!=="free" && steps.length) {
      const peak=Math.max(...steps.map(s=>Math.max(s.from,s.to)))*scale/100;
      const target=control==="erg"?ftp && peak*ftp:peak*level;
      if (target!=null) settings.append(h("b",{text:"Peak target · "+trainerCommand(control,target,t.ranges[control]).target+(control==="erg"?" W":" level")}));
    }
    if (control!=="free") settings.append(h("small",{text:steps.length?
      "Starting lets "+product+" adjust the trainer for each interval. Pause to change control.":"Trainer control starts with the ride."}));
    return settings;
  }
  function config() {
    return [steps.length && !opts.ftp && !choices.find(w=>w.id===workout)?.targetFtp ?
      numberField("FTP (W)",ftp||"",40,800,n=>{ftp=n;draw();}) : null,controlSettings(),devices()];
  }
  function guideTo(index){
    if(!live()||phase!=="setup"||holdUp())return;
    if(index===1&&!world.valid())return;
    if(index===4){
      const {display,build}=world.preferences();
      world.saveMeasurements();
      storage.put(["alpine-kit",owner],build).catch(()=>{if(live())warn("Couldn’t save your kit on this device.");});
      ridePrefs.update({onboarded:true,display,sensors:ridePrefs.sensorSettings(),
        last:ridePrefs.last&&{...ridePrefs.last,build,auto:false}});
      index=undefined;
    }
    if(index==null)world.show("Ride");
    guideStep=index;
    draw();
    main.scrollTop=0;
    (main.querySelector(".as-guide h3")||main.querySelector(".as-nav button")).focus({preventScroll:true});
  }
  function walkthrough(studio){
    const steps=[
      ["Rider fit","Set your height and weight for realistic climbs, or leave the estimates in place."],
      ["Bike & kit","Choose your bike and equipment. Save more outfits in Garage at any time."],
      ["Connect sensors","Wake your trainer and pair nearby sensors. You can also ride with simulated power."],
      ["Ride readiness","Check live readings, cloud access and graphics. Save your setup on this device when ready."]
    ];
    const [title,note]=steps[guideStep];
    studio.dataset.guide=guideStep;
    const intro=h("section.rr-panel.as-guide",{},h("small",{},"Step "+(guideStep+1)+" of "+steps.length),
      h("h3",{tabindex:-1},title),h("p",{},note),
      h("ol.as-progress",{"aria-label":"Setup progress"},...steps.map(([name],index)=>
        h("li",index===guideStep?{"aria-current":"step"}:{},name))));
    main.prepend(intro);
    const back=button(guideStep?"Back":"Skip guide",()=>guideTo(guideStep?guideStep-1:undefined));
    const next=button(guideStep===3?"Save setup":"Next",()=>guideTo(guideStep+1),".rr-main");
    back.disabled=next.disabled=holdUp();
    foot.replaceChildren(back,next);
    if(guideStep===3)readiness.open();
  }
  function setup() {
    function switchMode(k){
      if(sensors.pending.size)return;
      if(world){
        world.destroy();world=null;
        if(control==="terrain")setControl("free");
      }
      indoor=k;
      for(const kind of reconnect.keys())cancelRetry(kind);
      if(!k){setControl("free");sensors.remove("trainer");}
      warn("");draw();
    }
    const modes=h("div.rr-modes",{"aria-label":"Ride type",role:"group"});
    if(!world)for(const [k,title] of [[false,"Outdoor"],[true,"Indoor"]]){
      const b=button([icon(k?"ride":"pin",18),title],()=>{if(indoor!==k)switchMode(k);});
      b.setAttribute("aria-pressed",String(indoor===k));
      modes.append(b);
    }
    if(world&&!opts.mac&&!opts.astraOnly){
      const type=select([["astra","3D ride"],["indoor","Indoor"],["outdoor","Outdoor"]],"astra",v=>{if(v!=="astra")switchMode(v==="indoor");});
      type.setAttribute("aria-label","Ride type");
      type.disabled=!!sensors.pending.size;
      bar.insertBefore(type,bar.lastChild);
    }
    const list=[["",world?"None":"Free ride"],[":intervals","Custom intervals"],...choices.map(w=>[w.id,(w.id===opts.planned?.id?"Planned · ":"")+w.name])];
    const choice=select(list,workout,value=>{
      const focused=world&&document.activeElement===choice;
      changePlan(value);
      if(focused)main.querySelector(".as-workout select")?.focus({preventScroll:true});
    });
    const plan=h("section.rr-panel.as-workout",{},label("Workout",choice));
    if (workout===":intervals") plan.append(quickSettings());
    if (steps.length) plan.append(h("div.rr-preview"));
    const hint=h("p.rr-hint",{text:indoor?"GPS off · pair a trainer for interval control":"GPS starts with your ride · keep Fitness on screen"});
    const [power,mode,pairing]=config();
    if(world){
      readiness??=readinessPanel(owner,sensors,()=>({...world.readiness(),localOnly:!!opts.offline}),world.checkCloud);
      const guide=button([icon("sliders",18),"Guided setup"],()=>guideTo(0),".as-walk");
      const studio=world.setup(false,motionDevice(),{
        workout:[plan,power].filter(Boolean),pairing:[mode,readiness.panel,pairing].filter(Boolean),connected:sensors.devices.size,
        guide,step:guideStep
      });
      main.replaceChildren(studio);
      if(guideStep!=null)return walkthrough(studio);
    }else main.replaceChildren(modes,hint,...(indoor?[worldToggle()]:[]),plan,...[power,mode,pairing].filter(Boolean));
    updatePreview(false);
    const startButton=button("Start ride",start,".rr-main");
    startButton.disabled=loadingWorld || holdUp();
    foot.replaceChildren(...(world?[world.summary()]:[]),startButton);
  }
  function changeValue(sign) {
    if(phase!=="recording")return;
    if (steps.length) scale=clamp(scale+sign*5,50,125);
    else if (control==="erg") {
      const {min,max,step}=trainer().ranges.erg;
      manualWatts=clamp(manualWatts+sign*Math.max(5,step),min,Math.min(2000,max));
    } else if (control==="level") {
      const {min,max,step}=trainer().ranges.level;
      level=clamp(level+sign*Math.max(1,step/10),min/10,max/10);
    } else if(control==="terrain")return; // gears are automatic
    adjust();
    renderLive();
  }
  function astraStats(){
    const stat=(key,value,units,glyph)=>h("div",{},h("dt",{},icon(glyph,16),key),h("dd",{},h("b",{},value),units&&h("small",{},units)));
    return h("dl.as-stats",{},stat("Ride time",secondsText(elapsed),"","today"),
      stat("Distance",reading(distance(),2),unit,"explore"),
      stat("Ascent",Math.round((ride.world.ascent||0)*(metric?1:3.28084)),metric?"m":"ft","mountain"));
  }
  function rideScreen() {
    if (world && phase==="recording"){
      foot.replaceChildren();
      updateWorld=world.mount(main,{
        // Phone input can only change one virtual gear. Never route this
        // through changeValue, which can also change ERG and workout targets.
        shift:cmd=>{
          if(phase!=="recording"||!live()||document.hidden)return false;
          return false; // gears are automatic
        },
        rejoin:rejoinFriend,control,gamepad,buttons:fn=>{buttonSink=fn;return()=>{if(buttonSink===fn)buttonSink=null;};},gearing:control==="terrain"&&!!gear,hasPlan:!!steps.length,pause:()=>pause(),adjust:changeValue,
        // Record up to this instant: the ride ends when Pause is pressed.
        flush:()=>{if(phase==="recording"&&live())tick();},
        lap:()=>{
          tick();
          if(phase!=="recording")return;
          const count=ride.laps.length;
          markLap(ride);
          if(ride.laps.length===count)return;
          backup();renderLive();
          if(status.hidden||status.classList.contains("rr-confirm"))warn("Lap "+ride.laps.length+" saved",1800);},
        release:()=>{dropRegain();terrainDefault=true;setControl("free");trainer()?.stop();draw();}
      });
      renderLive();
      return;
    }
    if(!world&&phase==="recording")return liveHud();
    metrics={};
    const grid=h("dl.rr-grid");
    if(!world)for (const [key,title,units] of [["time","Ride time",""],["distance","Distance",unit],["speed","Speed",unit+"/h"],["power","Power","W"],["hr","Heart rate","bpm"],["cad","Cadence","rpm"]]) {
      metrics[key]=h("b",{text:"—"});
      grid.append(h("div",{},h("dt",{text:title}),h("dd",{},metrics[key],h("small",{text:units}))));
    }
    liveTitle=h("strong");
    liveDetail=h("small");
    leftLabel=h("b");
    progress=h("progress",{max:1,value:0});
    meter=h("div.rr-graph");
    mapLine=h("div.rr-laps");
    const info=h("div.rr-data",{},h("div",{},liveTitle,liveDetail),leftLabel);
    const panel=h("section.rr-panel",{},info,steps.length?progress:null,meter);
    if (phase==="recording" && (control!=="free" || steps.length)) {
      const less=button("−",()=>changeValue(-1)), more=button("+",()=>changeValue(1));
      less.setAttribute("aria-label","Decrease target");
      more.setAttribute("aria-label","Increase target");
      panel.append(h("div.rr-adjust",{},less,h("span",{text:steps.length?"Workout intensity":control==="erg"?"Target power":"Resistance"}),more));
      if(control!=="free")panel.append(button("Release trainer",()=>{
        setControl("free");trainer()?.stop();draw();
      },".rr-release"));
    }
    trace=h("div.rr-trace");
    if(world)main.replaceChildren();
    else main.replaceChildren(grid,panel,mapLine);
    if (!indoor) main.append(trace);
    if (phase==="paused") {
      // After an interruption show the mode selector, or pairing controls
      // after a disconnect, above the map. Keep a single copy of each.
      const [power,mode,pairing]=config(),first=reviewTrainer&&(mode||pairing);
      if(first)main.prepend(first);
      const gear=[power,mode,pairing].filter(item=>item&&item!==first);
      if(world){
        const savedSensors=["hr","cad","pwr"].some(key=>ride.s[key]?.some(Number.isFinite));
        const needsSensors=savedSensors&&!sensors.devices.size;
        const recovery=recovered&&(opts.astraAccount?
          h("div.as-recovered",{role:"status"},icon("bookmark",18),h("div",{},h("b",{},"Recovered on this device"),
            h("small",{},needsSensors?"Reconnect your sensors before resuming.":"Resume your ride or choose Finish to save a FIT file.")),
            needsSensors&&button("Check devices",()=>world.show("Devices"))):
          h("small.as-recovered",{},icon("check",16),"Recovered on this device"+(needsSensors?" · Reconnect sensors":"")));
        const training=h("div.as-session",{},info,steps.length?[progress,meter]:null,mapLine,recovery);
        main.append(world.setup(true,motionDevice(),{
          workout:[power].filter(Boolean),pairing:gear.filter(item=>item!==power),
          connected:sensors.devices.size,stats:astraStats(),training
        }));
      }
      else main.append(...gear);
      const resume=button("Resume",start,".rr-main");
      resume.disabled=holdUp() || (!!ride.world && !world);
      const end=button("Finish",finish);
      end.disabled=!!sensors.pending.size&&!backgroundPair;
      if(world){
        // Astra's pause is one glass card: where the ride stands, then Resume.
        resume.setAttribute("aria-keyshortcuts","P");
        foot.replaceChildren(pauseCard(end,resume));
      }
      else foot.replaceChildren(end,resume);
    } else {
      foot.replaceChildren(button("Lap",()=>{tick();markLap(ride);backup();renderLive();}),button("Pause",()=>pause(),".rr-main"));
    }
    renderLive();
  }
  function pauseCard(end,resume){
    const watts=(ride.s.pwr||[]).filter(Number.isFinite);
    const average=watts.length?Math.round(watts.reduce((a,b)=>a+b,0)/watts.length):null;
    const facts=[reading(distance(),2)+" "+unit,average!=null&&average+" W avg"].filter(Boolean).join(" · ");
    return h("div.as-pause-card",{role:"group","aria-labelledby":"as-pause-title"},
      h("div.as-pause-head",{},h("b",{id:"as-pause-title"},h("i",{"aria-hidden":"true"}),"Paused"),
        h("span.as-pause-time",{},secondsText(elapsed)),h("small",{},facts)),
      h("div.as-pause-actions",{},end,resume));
  }
  // The live ride screen without the Astra world: the shared glass bar,
  // Pulses for passing insights, and controls that rest while you ride.
  const CAD_LO=50,CAD_SPAN=70;
  function makeHud(){
    const lthr=Number.isFinite(opts.lthr)&&opts.lthr>=100&&opts.lthr<=230?opts.lthr:null;
    const bar=hudBar([
      {k:"dist",label:"Distance",unit,wide:true},
      {k:"spd",label:"Speed",unit:unit+"/h"},
      {k:"cad",label:"Cadence",unit:"rpm",meter:"band",band:[(80-CAD_LO)/CAD_SPAN,(95-CAD_LO)/CAD_SPAN]},
      {k:"pwr",label:"Power",unit:"W",main:true,...(ftp?{meter:"zones"}:{})},
      {k:"hr",label:"Heart",unit:"bpm",...(lthr?{meter:"zones"}:{})},
      {k:"time",label:"Time"},
      {k:"kj",label:"Energy",unit:"kJ",wide:true},
    ]);
    const dock=h("div.rr-dock.rh-dock",{role:"group","aria-label":"Ride controls"});
    const stack=h("div.rr-hudfoot",{},dock,bar.el);
    return {bar,dock,stack,lthr,pulses:pulses(modal,{glow:bar.glow}),on:false,index:null,target:null,
      cad:{since:0,shown:-Infinity},kj:{n:0,sum:0},p5:{n:0,sum:0,best:0,said:0,at:-Infinity,ready:false}};
  }
  function liveHud(){
    hud??=makeHud();
    hud.on=true;
    modal.classList.add("rr-hud");
    hud.idle??=idleControls(modal);
    liveTitle=h("strong");
    liveDetail=h("small");
    leftLabel=h("b");
    progress=h("progress",{max:1,value:0});
    meter=h("div.rr-graph");
    mapLine=h("div.rr-laps");
    trace=h("div.rr-trace");
    const now=h("section.rr-now",{},h("div.rr-data",{},h("div",{},liveTitle,liveDetail),leftLabel),
      steps.length?progress:null,steps.length?meter:null,mapLine);
    main.replaceChildren(now);
    if(!indoor)main.append(trace);
    const items=[];
    hud.target=null;
    if(control!=="free"||steps.length){
      const less=button("−",()=>changeValue(-1)), more=button("+",()=>changeValue(1));
      less.setAttribute("aria-label","Decrease target");
      more.setAttribute("aria-label","Increase target");
      hud.target=h("b");
      items.push(h("div.rr-adjust",{},less,h("span",{},h("small",{text:steps.length?"Workout intensity":control==="erg"?"Target power":"Resistance"}),hud.target),more));
      if(control!=="free")items.push(button("Release trainer",()=>{
        setControl("free");trainer()?.stop();draw();
      },".rr-release"));
    }
    items.push(button("Lap",lapNow),button("Pause",()=>pause(),".rr-main"));
    hud.dock.replaceChildren(...items);
    if(hud.stack.parentNode!==modal)modal.insertBefore(hud.stack,foot);
    foot.replaceChildren();
    renderLive();
  }
  function hudOff(){
    if(!hud?.on)return;
    hud.on=false;
    hud.idle?.stop();hud.idle=null;
    hud.pulses.clear();
    hud.stack.remove();
    modal.classList.remove("rr-hud");
  }
  function lapNow(){
    tick();
    const count=ride.laps.length;
    markLap(ride);backup();renderLive();
    if(ride.laps.length===count||!hud?.on)return;
    const lap=ride.laps.at(-1),avg=averagePower(ride.s,lap.start,lap.start+lap.secs+1);
    // The rider asked for this one: it goes ahead of an older insight.
    hud.pulses.dismiss("step-done");hud.pulses.dismiss("note");
    hud.pulses.show({key:"lap",tone:"sky",icon:"flag",cell:"time",ttl:5000,
      title:"Lap "+ride.laps.length+" · "+clock(lap.secs)+(avg!=null?" · "+avg+" W":""),
      text:lap.dist>0?reading(lap.dist/unitSize,2)+" "+unit:""});
  }
  const stepStart=i=>steps.slice(0,i).reduce((n,s)=>n+s.secs,0);
  function hudRender(now,values,interval,t){
    const {bar}=hud, s=ride.s, perHour=v=>v*3600/unitSize;
    bar.set("dist",reading(distance(),2));
    bar.set("spd",reading(values.spd==null?null:perHour(values.spd),1),
      {sub:elapsed>10&&ride.distance>0?"avg "+reading(perHour(ride.distance/elapsed),1):""});
    bar.set("cad",reading(values.cad),{at:Number.isFinite(values.cad)?(values.cad-CAD_LO)/CAD_SPAN:null});
    const w=values.pwr, share=ftp&&Number.isFinite(w)?w/ftp:NaN, zone=zoneName(share);
    const weight=opts.profile?.weight, wkg=Number.isFinite(w)&&weight>0?(w/weight).toFixed(1)+" W/kg":"";
    bar.set("pwr",reading(w),{at:zoneAt(share),sub:[zone?.[0],wkg].filter(Boolean).join(" · "),tone:zone?.[1]});
    const heart=hud.lthr&&Number.isFinite(values.hr)?values.hr/hud.lthr:NaN, hz=heartZone(heart);
    bar.set("hr",reading(values.hr),{at:heartAt(heart),sub:hz?hz[0]+" · "+Math.round(heart*100)+"% LTHR":"",tone:hz?.[1]});
    const total=steps.reduce((n,x)=>n+x.secs,0), left=total-elapsed, last=ride.laps.at(-1);
    bar.set("time",secondsText(elapsed),{sub:steps.length&&left>0?(left>=120?Math.ceil(left/60)+" min to go":Math.ceil(left)+" s to go"):
      "lap "+clock(Math.max(0,elapsed-(last?last.start+last.secs:0)))});
    for(;hud.kj.n<s.pwr.length;hud.kj.n++)if(Number.isFinite(s.pwr[hud.kj.n]))hud.kj.sum+=s.pwr[hud.kj.n];
    bar.set("kj",Math.round(hud.kj.sum/1000));
    if(steps.length&&total>0){
      if(hud.shapeOf!==steps){
        hud.shapeOf=steps;
        hud.shape=Array.from({length:161},(_,i)=>{
          let at=i/160*total;
          for(const x of steps){if(at<x.secs||x===steps.at(-1))return x.from+(x.to-x.from)*clamp(at/x.secs,0,1);at-=x.secs;}
          return 0;
        });
      }
      bar.profile(hud.shape,clamp(elapsed/total,0,1));
    }else bar.profile(null);
    if(hud.target)hud.target.textContent=steps.length?scale+"%":control==="erg"?(t?.target??manualWatts)+" W":
      control==="level"?"Level "+(t?.target??"…"):"";
    hudInsights(now,values,interval);
  }
  function hudInsights(now,values,interval){
    const say=hud.pulses.show;
    const index=interval?.index??(steps.length?steps.length:-1);
    if(hud.index!==index){
      const was=hud.index;
      hud.index=index;
      const st=was!=null&&steps[was];
      if(st&&isWork(st)){
        const from=stepStart(was),avg=averagePower(ride.s,from,from+st.secs);
        const target=ftp?Math.round(ftp*(st.from+st.to)/2*scale/100):null;
        say({key:"step-done",tone:"mint",icon:"check",cell:"pwr",title:"Interval done",ttl:6500,
          text:avg!=null?"avg "+avg+" W"+(target?", target "+target:""):clock(st.secs)+" ridden"});
      }
      if(interval)say({...stepInsight(steps,index,ftp,scale),ttl:7000});
      else if(st&&!hud.doneSaid){
        const avg=averagePower(ride.s,0);
        say({key:"done",tone:"mint",icon:"flag",title:"Workout complete",text:avg!=null?"avg "+avg+" W · "+clock(stepStart(steps.length)):"",ttl:9000});
      }
      if(st&&!interval)hud.doneSaid=true;
    }
    // Cadence out of the 80–95 band for over ten seconds, when the rider picks the effort.
    const cad=values.cad, off=(control==="free"||control==="terrain")&&Number.isFinite(cad)&&cad>=30&&(cad<80||cad>95);
    if(!off)hud.cad.since=0;
    else if(!hud.cad.since)hud.cad.since=now;
    else if(now-hud.cad.since>10000&&now-hud.cad.shown>120000){
      hud.cad.shown=now;
      say({key:"cad",tone:"amber",icon:"gear",cell:"cad",ttl:6000,
        title:(cad<80?"Cadence low":"Cadence high")+" · "+Math.round(cad)+" rpm",
        text:cad<80?"Shift easier and spin at 80–95 rpm":"Shift harder and settle at 80–95 rpm"});
    }
    // Best five minutes: against earlier rides when known, else this ride's after ten minutes.
    const p=hud.p5, w=ride.s.pwr, prior=Number.isFinite(opts.best5)&&opts.best5>0?opts.best5:0;
    for(;p.n<w.length;p.n++){
      p.sum+=Number.isFinite(w[p.n])?w[p.n]:0;
      if(p.n>=300)p.sum-=Number.isFinite(w[p.n-300])?w[p.n-300]:0;
      if(p.n>=299)p.best=Math.max(p.best,p.sum/300);
    }
    if(!p.ready){p.ready=true;p.said=Math.max(prior,p.best);return;}
    if(!prior&&elapsed<600){p.said=p.best;return;}
    if(p.best>p.said*(prior&&p.said===prior?1:1.03)&&p.best>p.said+2&&now-p.at>180000){
      const before=p.said;
      p.at=now;
      say({key:"best5",tone:"amber",icon:"bolt",cell:"pwr",ttl:7000,title:"New best 5-min power · "+Math.round(p.best)+" W",
        text:prior?"Up from "+Math.round(before)+" W, your best until now":"Your best five minutes this ride"});
      p.said=p.best;
    }
  }
  function renderLive() {
    const now=performance.now(), values=snapshot(now), interval=selected(), t=trainer();
    if (updateWorld && phase==="recording") {
      const item=sensors.devices.get("trainer"),lastData=control==="free"?lastRidingData(item):item?.received;
      const age=Math.floor((now-(lastData??Math.max(since,item?.connectedAt??0)))/1000);
      values.trainerStale=!!item&&age>=staleAfter/1000;
      values.sensorStatus=rideSignal(now,values.pwr);
      const slope=control==="terrain"?"Slope "+(t?.target??"…")+"%"+(gear?" · Gear "+gear:""):control==="free"?"":control==="erg"?"ERG "+(t?.target??"…")+" W":"Level "+(t?.target??"…");
      const light=values.trainerStale?"Trainer stale · "+age+"s":slope;
      const cue=workoutGuide(steps,interval,ftp,scale,control==="erg"?t?.ranges.erg:null);
      const last=ride.laps.at(-1);
      updateWorld({values,elapsed:secondsText(elapsed),seconds:Math.floor(elapsed),distance:ride.distance,cue,intervalName:interval?.name,light,
        lap:ride.laps.length+1,split:secondsText(Math.max(0,elapsed-(last?last.start+last.secs:0)))});
      return;
    }
    if (!indoor) {
      const frame=String(Math.floor(elapsed/3));
      if (frame!==trace.dataset.frame) {
        trace.dataset.frame=frame;
        const svg=routeTrace(ride.s);
        if (svg) trace.replaceChildren(svg);
      }
    }
    if(hud?.on)hudRender(now,values,interval,t);
    else if(!world){
      metrics.time.textContent=secondsText(elapsed);
      metrics.distance.textContent=reading(distance(),2);
      metrics.speed.textContent=reading(values.spd==null?null:values.spd*3600/unitSize,1);
      metrics.hr.textContent=reading(values.hr);
      metrics.cad.textContent=reading(values.cad);
      metrics.power.textContent=reading(values.pwr);
    }
    const fix=fixes && now-fixes.now<6000;
    const gpsLabel=indoor?"Indoor":phase==="paused"?"Outdoor":gpsError||(fix?"GPS ±"+Math.round(fixes.accuracy)+" m":"Finding GPS…");
    const mode=control==="free"?"":control==="erg"?"ERG":"Level";
    const state=mode && phase==="recording" ? mode+" "+(t?.target==null?"…":t.target+(control==="erg"?" W":"")):"";
    liveTitle.textContent=interval?.name||(steps.length?"Workout complete":"Free ride");
    liveDetail.textContent=[gpsLabel,interval?state:null,steps.length?scale+"%":null].filter(Boolean).join(" · ");
    const target=interval && control==="level" && t ? "Level "+trainerCommand("level",level*interval.fraction,t.ranges.level).target
      : interval?.watts ? interval.watts+" W" : interval ? Math.round(interval.fraction*100)+"%" : "";
    leftLabel.textContent=interval?secondsText(interval.left)+" · "+target:state;
    if (steps.length) {
      progress.value=interval?.progress??1;
      const index=interval?.index??steps.length;
      if (meter.dataset.index!==String(index)) {meter.dataset.index=index;meter.replaceChildren(graph(index));}
    }
    const last=ride.laps.at(-1);
    mapLine.textContent="Lap "+(ride.laps.length+1)+" · "+secondsText(Math.max(0,elapsed-(last?last.start+last.secs:0)))+
      (last?"   /   Last "+secondsText(last.secs):"");
  }


  async function finish() {
    if (phase!=="paused" || closing || savePending || (sensors.pending.size&&!backgroundPair)) return;
    if (ride.s.t.length<2) {discardFrom="paused";phase="discard";draw();return;}
    setControl("free");world?.stop();
    phase="review";
    if(world&&storeOK)warn("");
    backup();
    draw();
    await trainer()?.stop();
  }
  async function save(exportOnly=false) {
    if (savePending || !live()) return;
    savePending=true;
    for (const node of modal.querySelectorAll("input,button")) node.disabled=true;
    warn(exportOnly||opts.astraAccount?"Preparing file…":"Saving ride…");
    try {
      const a=asActivity(ride,name);
      if (exportOnly) {
        await opts.download(a);
        if (live()) warn("FIT file created. The ride is still on this device.");
      } else {
        const result=await opts.save(a,foot.querySelector(".rr-main"));
        if (!live()) return;
        if (result?.failed?.length) throw Error(result.failed[0].said);
        const entry=result?.done?.[0];
        if (!entry) throw Error("A ride already starts at this time. Keep a FIT copy or check Activities.");
        if(world)await world.saved?.().catch(()=>opts.toast("Ride saved. Couldn’t update the Astra passport on this device."));
        await clearDraft();
        if (!live()) return;
        destroy();
        opts.open(entry);
      }
    } catch (e) {
      if (live()) warn(message(e)+(opts.astraAccount?" Try saving again or choose Keep for later.":" You can retry or download the ride."));
    } finally {
      savePending=false;
      if (live()) draw();
    }
  }
  async function clearDraft() {
    await lastBackup;
    if (live() && draftChecked) {
      try { await storage.del(key); }
      catch { opts.toast("Couldn’t remove the recovery copy from this device."); }
    }
  }
  function review() {
    const a=asActivity(ride,name), s=opts.summary(a);
    const title=h("input",{value:name,maxlength:80,oninput:()=>{name=title.value;},onchange:backup});
    const download=button([world&&icon("download",18),"Download FIT"],()=>save(true),".rr-release");
    const discard=button([world&&icon("trash",18),"Discard ride"],()=>{discardFrom=world?"review":"paused";phase="discard";draw();},".rr-danger");
    foot.replaceChildren(button("Back",()=>{phase="paused";warn("");draw();}),button(opts.astraAccount?(opts.mac?"Save FIT on Mac":"Save FIT"):opts.offline?"Save FIT on Mac":"Save ride",()=>save(),".rr-main"));
    if(world){
      if(opts.astraAccount)foot.lastChild.setAttribute("aria-describedby","as-fit-copy");
      // One strip of figures: the averages sit beside time, distance and ascent.
      const stats=astraStats();
      const cell=(key,n,units,glyph)=>Number.isFinite(n)&&h("div.as-average",{},h("dt",{},icon(glyph,16),key),h("dd",{},h("b",{},String(n)),h("small",{},units)));
      stats.append(...[cell("Avg speed",Math.round(distance()*36000/elapsed)/10,unit+"/h","gauge"),
        cell("Avg power",Math.round(s.avgPwr??NaN),"W","bolt"),cell("Avg heart rate",Math.round(s.avgHr??NaN),"bpm","heart")].filter(Boolean));
      main.replaceChildren(world.review(ride,stats,powerReview(ride.s,ftp),label("Ride name",title),!opts.astraAccount&&download,discard));
      return;
    }
    const summary=h("dl.rr-grid");
    for (const [k,v] of [["Ride time",secondsText(elapsed)],["Distance",reading(distance(),2)+" "+unit],
      ["Avg power",s.avgPwr==null?"—":Math.round(s.avgPwr)+" W"],["Avg heart rate",s.avgHr==null?"—":Math.round(s.avgHr)+" bpm"]]) {
      summary.append(h("div",{},h("dt",{text:k}),h("dd",{},h("b",{text:v}))));
    }
    const route=indoor?null:routeTrace(ride.s);
    if (ride.world) summary.append(h("div",{},h("dt",{},"Virtual ascent"),h("dd",{},h("b",{},Math.round(ride.world.ascent*(metric?1:3.28084))+(metric?" m":" ft")))));
    main.replaceChildren(label("Ride name",title),summary,...(route?[h("div.rr-trace",{},route)]:[]),
      h("p.rr-hint",{text:"Private · "+(ride.world?"Virtual distance and elevation":indoor?"Indoor ride":a.s.lat?"Includes GPS route":"No GPS route recorded")}),
      download,discard);
  }
  function close() {
    if (savePending || closing) return;
    if (phase==="recording") return pause();
    if (phase==="discard") {phase=discardFrom;draw();return;}
    if (!ride) return destroy();
    // Keep for later retries even after a transient storage failure. Only
    // the result of this write can release the in-memory recording.
    savePending=true;
    backup();
    lastBackup.then(committed=>{
      savePending=false;
      if (!live() || !committed) return;
      opts.toast("Ride paused. Open Record ride to resume.");
      destroy();
    });
  }
  function draw() {
    if (!live()) return;
    if(backgroundPair)backgroundPair.refresh=true;
    if(!world||phase!=="setup"){readiness?.cancel();readiness=null;}
    if(world||phase!=="recording")hudOff();
    modal.classList.toggle("rr-world",!!world && phase==="recording");
    modal.classList.toggle("as-studio",!!world && phase!=="recording");
    world?.decorate?.(modal);
    const was=main.dataset.phase,changed=was!==phase;
    if (changed) {
      if(phase==="paused"&&["review","discard"].includes(main.dataset.phase))
        for(const link of reconnect.values())schedule(link,200);
      main.dataset.phase=phase;
      main.scrollTop=0;
    }
    const title={setup:world?"Set up ride":"Record ride",paused:"Ride paused",recording:indoor?"Indoor ride":"Outdoor ride",review:"Finish ride",discard:"Discard ride?"}[phase];
    const closeButton=world&&ride?button([icon("bookmark",18),"Keep for later"],close,".as-keep"):button(icon("x",19),close,".rr-close");
    closeButton.setAttribute("aria-label",ride?"Keep for later":"Close");
    const heading=h("h2",{id:"rr-title",text:title});
    if(world){
      const logo=h("img",{src:new URL("./astra.svg",import.meta.url).href,alt:"",width:41,height:41});
      bar.replaceChildren(h("div.as-brand",{},logo,h("div",{},h("span.rr-eyebrow",{},"Astra"),heading)));
    }else bar.replaceChildren(h("div",{},h("span.rr-eyebrow",{},icon("ride",18),product),heading));
    if (phase!=="recording" && phase!=="discard") bar.append(closeButton);
    if (phase==="setup") setup();
    else if (phase==="review") review();
    else if (phase==="discard") {
      main.replaceChildren(h("p",{text:"This permanently removes the recording from this device."}));
      foot.replaceChildren(button("Keep ride",close),button("Discard",async()=>{
        if (savePending) return;
        savePending=true;
        await clearDraft();
        destroy();
      },".rr-danger"));
    } else rideScreen();
    if(world&&phase!=="recording"){
      const go=foot.querySelector(".rr-main");
      if(go)go.prepend(icon(phase==="review"?(opts.astraAccount?"download":"check"):"ride",21));
    }
    const card=world&&phase==="paused"&&foot.querySelector(".as-pause-card");
    if(card&&changed&&was==="recording"){
      // The card springs up as the ride settles; focus waits on Resume.
      const still=matchMedia("(prefers-reduced-motion: reduce)").matches;
      card.animate?.(still?[{opacity:0},{opacity:1}]:[{opacity:0,translate:"0 36px",scale:.9},{opacity:1,translate:"0 0",scale:1}],
        {duration:still?180:620,easing:still?"ease-out":spring("bounce"),fill:"backwards"});
    }
    if(world&&changed&&phase!=="recording"&&modal.open){
      const go=card&&was==="recording"&&foot.querySelector(".rr-main:not(:disabled)");
      if(go)go.focus({preventScroll:true});
      else{
        heading.tabIndex=-1;
        heading.focus({preventScroll:true});
      }
    }
    if(world&&control!=="free"&&(phase==="setup"||phase==="paused")){
      const mode=control==="terrain"?"Follow terrain":control==="erg"?"ERG":"Resistance";
      const primary=foot.querySelector(".rr-main");
      primary.setAttribute("aria-label",primary.textContent);
      primary.setAttribute("aria-describedby","as-mode");
      primary.append(h("small",{id:"as-mode"},mode));
    }
  }
  function destroy() {
    if (closing) return;
    closing=true;
    readiness?.cancel();
    sendFan(0);
    for(const s of shifters)s.stop()?.catch(()=>{});
    shifters=[];clearInterval(buttonTick);buttonTick=null;buttonSink=null;
    clearInterval(timer);clearTimeout(noticeTimer);
    world?.destroy();
    signal.aborted || scope.abort();
    release();
    for(const kind of reconnect.keys())cancelRetry(kind);
    const t=trainer();
    t?.cancelSpin?.();
    if (t && (t.owned || t.active)) t.stop().finally(()=>sensors.close());
    else sensors.close();
    modal.close();
    modal.remove();
    opts.done();
  }
  const on=(target,event,fn)=>target.addEventListener(event,fn,{signal});
  on(modal,"pointerdown",cancelQuick);
  on(modal,"keydown",cancelQuick);
  on(modal,"cancel",e=>{e.preventDefault();close();});
  // P pauses an Astra ride; on the pause card it resumes, outside text fields.
  on(modal,"keydown",e=>{
    if(!world||phase!=="paused"||e.repeat||e.ctrlKey||e.metaKey||e.altKey||e.key?.toLowerCase()!=="p")return;
    if(e.target.closest?.("input,select,textarea,[contenteditable]")||e.target.closest?.("dialog")!==modal)return;
    const go=foot.querySelector(".as-pause-card .rr-main:not(:disabled)");
    if(go){e.preventDefault();go.click();}
  });
  on(modal,"keydown",e=>e.stopPropagation());
  on(document,"visibilitychange",()=>{
    if (!live()) return;
    if (document.hidden) {
      cancelQuick();
      readiness?.cancel();
      trainer()?.cancelSpin?.();
      if (!savePending) backup();
    } else {
      for(const link of reconnect.values())schedule(link,0);
      tick();lockScreen();
    }
  });
  on(window,"pagehide",()=>{
    if (phase==="recording") pause();
    if (!savePending) backup();
    destroy();
  });
  on(window,"beforeunload",e=>{
    if (phase==="recording" || savePending || (ride && (backupPending || !storeOK))) {e.preventDefault(); e.returnValue=true;}
  });
  if (ride?.world||!ride&&opts.astra){
    await enableWorld();
    if (!live()) {destroy();return;}
    if(ride?.world&&!world)warn("The ride engine couldn’t load. You can still finish or export this ride.");
  }
  if ((opts.mac||opts.astraOnly) && !world && !ride?.world) {
    opts.toast("Astra couldn’t load the ride engine. Check for ride updates and reopen Astra.");
    destroy();
    return null;
  }
  if (ride && !ride.world) warn("Recovered on this device. Reconnect sensors before resuming.");
  else if (!storeOK) warn("Ride recovery unavailable. Keep "+product+" open until saved.");
  draw();
  modal.showModal();
  cadence(false);
  if(opts.quickRide&&!restored&&storeOK&&world&&guideStep==null&&ridePrefs.last?.auto&&
     (!opts.astraRoute||astraPrefs.publicRoute(opts.astraRoute.route))&&(remember||opts.connected)){
    quickUntil=performance.now()+6000;
    warn("Pedal to start. Tap anywhere to stay in setup.",0,"quick");
  }
  const roles=["trainer","power","heart","cadence"];
  if(opts.mac&&opts.connected)for(const kind of roles){
    if(!live()||phase==="recording")break;
    if(opts.connected[kind]){
      saved[kind]=opts.connected[kind];
      await pair(kind,saved[kind]);
      if(!sensors.devices.has(kind))retry(kind);
    }
  }
  if(remember)for(const kind of roles)if(!opts.connected?.[kind])retry(kind);
  if(reconnect.size&&live()&&phase!=="recording")draw();
  return {
    close, destroy,
    suspend(){
      if(!live())return;
      trainer()?.cancelSpin?.();
      if(phase==="recording")pause();
      return lastBackup;
    },
    leave() {
      if (phase==="recording") pause();
      if (live() && !savePending) backup();
      destroy();
    }
  };
}

// Both shells use their existing private activity importer, including its duplicate check.
export async function recordWithLibrary({app,astra,owner,current,open,done,loadWorld,toast=app.toast}) {
  if (!current()) return;
  const {S,P,isSet,idb,U,plannedOn,wkById,TODAY,summarise,saveFile,needF,upload}=app;
  const id=S.rhythm?.engine===2 && !app.coach?.ready() ? null : plannedOn(S.dayAt??TODAY);
  const summary=a=>summarise(a,P());
  return openRecorder({
    owner,current,open,done,toast,astra,loadWorld,storage:idb,metric:U.metric!==false,summary,
    history:S.own,activities:(S.own||[]).filter(a=>a.sport==="ride"&&!a.indoor&&!a.sample),loadActivity:a=>app.load(a,false),
    profile:{weight:isSet("weight")?P().weight:null,heightCm:isSet("heightCm")?P().heightCm:null},
    saveNumbers(changes) {
      if(!current())return;
      for(const [key,value] of Object.entries(changes)) app.setNumber(key,value);
    },
    mine:S.mine,planned:id && id!=="event" ? wkById(id) : null,ftp:isSet("ftp")?P().ftp:null,
    // The live screen's heart zones and best-five-minutes insight. Not shared with Astra.
    lthr:isSet("lthr")||isSet("maxHr")?P().lthr:null,
    best5:Math.max(0,...(S.own||[]).filter(a=>a.sport==="ride").map(a=>(S.sums?.get?.(a.id)||a.sum)?.curve?.[300]||0)),
    async download(a) {
      const fit=await needF();
      if (current()) await saveFile(a.raw.name,fit.fitFromActivity(a,summary(a)));
    },
    async save(a,btn) {
      if (!current()) return;
      let result;
      await upload({owner,acts:[a],workouts:[]},btn,r=>{result=r;});
      return result;
    }
  });
}
