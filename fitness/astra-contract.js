// @ts-check
// What the ride engine may send to a host, written once. The web engine reads
// it here. The Mac app's Swift checks are generated from it by
// .tools/astra-mac/contract.mjs (Sources/Astra/Contract.swift), and a unit
// test fails if that copy is out of date. Change the numbers here, then run
// `node .tools/astra-mac/contract.mjs`.

/** Version of this contract. A host states the version it was built with. */
export const CONTRACT = 1;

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

// The Mac's native chase view. Every bound the host enforces on a packet.
export const CHASE = Object.freeze({
  road: Object.freeze({points:67, stride:4, limit:350}),
  light: Object.freeze({count:6, limit:4}),
  air: Object.freeze({count:10, limit:2, unit:[0,1,2,4,6,7,8,9]}),
  actors: Object.freeze({min:1, max:12, fields:13, limit:150}),
  ridge: 64,
  metres: 4096,
  turn: Math.PI,
  bike: Object.freeze({rgb:[-1,0xffffff], frame:[0,6], rim:[0,3]}),
  view: Object.freeze({distance:[-.4,2], height:[-.21,.8], comfort:[0,1]}),
  flex: Object.freeze({length:[160,175], flick:1}),
  gaze: Object.freeze({yaw:.82, pitch:.08}),
  paint: Object.freeze({count:66, limit:14400})
});

const within = (/** @type {number} */ n, /** @type {[number,number]} */ [lo,hi]) => n>=lo && n<=hi;

/**
 * The host's own statement of what it accepts. Older hosts state nothing:
 * they get the contract they were built with, version 1.
 * @param {any} host the Bluetooth object the engine was given
 * @returns {{version:number, kind:string, simulation:Simulation}}
 */
export function hostContract(host) {
  const stated = host?.contract;
  const kind = typeof stated?.kind==="string" ? stated.kind : host===globalThis.navigator?.bluetooth ? "web" : "host";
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

/**
 * Whether a chase packet is within the bounds the Mac host enforces. Tests
 * run it over real packets, so the engine never builds one the host drops.
 * @param {any} p
 */
export function validChase(p) {
  const finite = (/** @type {any} */ a, /** @type {number} */ n, /** @type {number} */ limit) =>
    Array.isArray(a) && a.length===n && a.every(v=>typeof v==="number" && Number.isFinite(v) && Math.abs(v)<=limit);
  if (!p || !finite(p.road, CHASE.road.points*CHASE.road.stride, CHASE.road.limit)) return false;
  if (!finite(p.light, CHASE.light.count, CHASE.light.limit)) return false;
  if (!(p.metres>=0 && p.metres<=CHASE.metres) || !(p.wet>=0 && p.wet<=1)) return false;
  const rows = p.actors;
  if (!Array.isArray(rows) || rows.length<CHASE.actors.min || rows.length>CHASE.actors.max) return false;
  if (!rows.every(r=>finite(r, CHASE.actors.fields, CHASE.actors.limit))) return false;
  if (p.air!==undefined && (!finite(p.air, CHASE.air.count, CHASE.air.limit) || !CHASE.air.unit.every(i=>p.air[i]>=0 && p.air[i]<=1))) return false;
  if (p.turn!==undefined && !(Math.abs(p.turn)<=CHASE.turn)) return false;
  if (p.bike!==undefined) {
    const {rgb,frame,rim} = CHASE.bike;
    if (!Array.isArray(p.bike) || p.bike.length!==3 || !p.bike.every(Number.isInteger)
        || !within(p.bike[0],rgb) || !within(p.bike[1],frame) || !within(p.bike[2],rim)) return false;
  }
  if (p.view!==undefined) {
    const {distance,height,comfort} = CHASE.view;
    if (!finite(p.view,3,2) || !within(p.view[0],distance) || !within(p.view[1],height) || !within(p.view[2],comfort)) return false;
  }
  const pairs = (/** @type {any} */ a, /** @type {(x:number,y:number)=>boolean} */ ok) =>
    a===undefined || Array.isArray(a) && a.length===rows.length*2 && a.every(v=>typeof v==="number")
      && rows.every((_,i)=>ok(a[2*i],a[2*i+1]));
  return pairs(p.gaze,(y,x)=>Math.abs(y)<=CHASE.gaze.yaw && Math.abs(x)<=CHASE.gaze.pitch)
    && pairs(p.hands,(r,l)=>Math.abs(r)<=1 && l>=0 && l<=1)
    && pairs(p.flex,(l,f)=>within(l,CHASE.flex.length) && Math.abs(f)<=CHASE.flex.flick)
    && (p.paint===undefined || finite(p.paint, CHASE.paint.count, CHASE.paint.limit))
    && (p.ridge===undefined || Array.isArray(p.ridge) && p.ridge.length===CHASE.ridge && p.ridge.every(v=>Number.isInteger(v) && v>=0 && v<=255));
}
