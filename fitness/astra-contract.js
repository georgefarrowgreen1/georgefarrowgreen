// @ts-check
// What the ride engine may send to a host, written once. The web engine reads
// it here. The Mac app's Swift checks are generated from it by
// .tools/astra-mac/contract.mjs (Sources/Astra/Contract.swift), and a unit
// test fails if that copy is out of date. Change the numbers here, then run
// `node .tools/astra-mac/contract.mjs`.

/** Version of this contract. A host states the version it was built with. */
export const CONTRACT = 1;

// The trainer half lives in the recorder, which the Fitness shell keeps
// offline under a fixed file budget. It is re-exported here unchanged.
export {FTMS, hostContract, validWrite, simulationBytes} from "./ride-recorder.js";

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

const within = (/** @type {number} */ n, /** @type {readonly number[]} */ [lo,hi]) => n>=lo && n<=hi;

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
    && (p.ridge===undefined || Array.isArray(p.ridge) && p.ridge.length===CHASE.ridge && p.ridge.every((/** @type {any} */ v)=>Number.isInteger(v) && v>=0 && v<=255));
}
