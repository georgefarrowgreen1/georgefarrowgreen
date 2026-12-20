// @ts-check
// Astra's ride core: the parts of a ride step that need no page, no canvas
// and no device. The live ride (alpine.js) calls rideStep on every input
// window. simulate runs the same core over a power trace with no browser:
// for tests, for estimating a route, and anywhere a ride must be re-run.
//
// The live step stays on the main thread on purpose. Web Bluetooth is only
// available there, so the trainer command that follows each step has to be
// written from the main thread whatever runs the physics; a worker would add
// a frame of delay without steadier control.
import {advance} from "./alpine-course.js";

/**
 * @typedef {{pwr?:number|null, spd?:number|null, cad?:number|null, hr?:number|null, gear?:number}} Input
 * @typedef {{mass:number, cda:number, cp:number, inertiaMass?:number, capacity?:number, parts?:any}} Rider
 * @typedef {{speed:number, accel?:number, draft?:number, headwind?:number, air?:number,
 *   breath?:number, seconds:number, metres:number, joules?:number, edge:number, s:number, dir:number,
 *   lane?:number, reserve?:number, [key:string]:any}} RideState
 */

const clamp = (/** @type {number} */ x, lo=0, hi=1) => Math.max(lo, Math.min(hi, x));

/**
 * How hard the rider is breathing, from 0 to 1. It rises over about four
 * seconds and settles over about thirteen.
 * @param {number} breath
 * @param {number} watts
 * @param {number} cp
 * @param {number} dt
 */
export function breathing(breath, watts, cp, dt) {
  const effort = clamp(((watts||0)/(cp||250)-.32)/1.15);
  const demand = effort*effort*(3-2*effort);
  return demand+((breath||0)-demand)*Math.exp(-dt/(demand>(breath||0)?4:13));
}

/**
 * One input window of the ride: breathing, then the equation of motion.
 * Returns the metres travelled; the caller adds them to the ride's totals
 * once traffic and regrouping have used the start-of-window clock.
 * Everything that draws or talks to a device happens around this call.
 * @param {RideState} state
 * @param {number} dt seconds
 * @param {{input:Input, rider:Rider, manual?:number, effort?:number|null, conditions?:any, peers?:any}} step
 *   manual: simulated watts (0 when a sensor rides); effort: the live reading
 *   breathing follows, where input carries the window's integrated power.
 */
export function rideStep(state, dt, {input, rider, manual=0, effort=manual||input.pwr, conditions=state.conditions||{}, peers=[]}) {
  state.breath = breathing(state.breath||0, effort||0, rider.cp, dt);
  return advance(state, dt, input, rider, manual, conditions, peers);
}

/**
 * What a trainer needs to feel the virtual bike (see feelGrade in the recorder).
 * @param {RideState|null|undefined} state
 * @param {Rider|null|undefined} rider
 */
export function trainerFeel(state, rider) {
  if (!state || !rider) return null;
  return {speed:state.speed||0, accel:state.accel||0, draft:state.draft||0, head:state.headwind||0,
    air:state.air||1.1, cda:rider.cda, mass:rider.mass+(rider.inertiaMass||0)};
}

/**
 * A plain copy of the numbers a screen, a host or a peer reads. Safe to
 * post to a worker or serialise: no functions, no references into the ride.
 * @param {RideState} state
 */
export function snapshot(state) {
  const n = (/** @type {any} */ v) => typeof v==="number" && Number.isFinite(v) ? v : 0;
  return {edge:n(state.edge), s:n(state.s), dir:state.dir<0?-1:1, lane:n(state.lane),
    speed:n(state.speed), accel:n(state.accel), draft:n(state.draft), headwind:n(state.headwind),
    breath:n(state.breath), seconds:n(state.seconds), metres:n(state.metres), joules:n(state.joules),
    reserve:state.reserve==null?null:n(state.reserve)};
}

/**
 * Ride a power trace headless through the same core as a live ride.
 * Samples are [seconds, watts] pairs; the power holds until the next one.
 * @param {RideState} state a starting position (spawn() from alpine-course)
 * @param {Rider} rider
 * @param {Array<[number, number]>} samples
 * @param {{dt?:number, conditions?:any, until?:number, every?:number}} [options]
 */
export function simulate(state, rider, samples, {dt=.1, conditions={}, until=Infinity, every=1}={}) {
  const st = {...state, seconds:state.seconds||0, metres:state.metres||0};
  /** @type {Array<[number,number,number]>} */
  const trace = [];
  let i = 0, next = every;
  const end = Math.min(until, samples.length ? samples[samples.length-1][0] : 0);
  while (st.seconds < end-1e-9) {
    while (i+1 < samples.length && samples[i+1][0] <= st.seconds+1e-9) i++;
    const step = Math.min(dt, end-st.seconds);
    st.metres += rideStep(st, step, {input:{pwr:samples[i]?.[1]??0, cad:85}, rider, conditions});
    st.seconds += step;
    if (st.seconds >= next-1e-9) { trace.push([st.seconds, st.metres, st.speed]); next += every; }
  }
  return {state:st, trace, metres:st.metres, seconds:st.seconds};
}
