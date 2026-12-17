import {validPreferences} from "./astra-preferences.js";

// Only cosmetic settings cross the live ride boundary. Never serialise
// measurements, training history or the names of a rider's saved builds.
export function visibleStyle(value) {
  if(!value || typeof value!=="object" || Array.isArray(value))return {};
  const result={};
  // Every rider, paint and fit option is a three-way visual preset. Numeric
  // measurements, age in years and raw profile data are never accepted.
  for(const key of ["build","stature","face","ageLook","beard","glasses","hair","hairTint","finish","bars","geometry","saddle","number"]){
    const n=value[key];
    if(Number.isInteger(n)&&n>0&&n<=(key==="number"?999:2))result[key]=n;
  }
  for(const key of ["primary","secondary","framePaint","helmetPaint"]){
    const colour=value[key];
    if(typeof colour==="string"&&/^#[\da-f]{6}$/i.test(colour))result[key]=colour;
  }
  return result;
}

// Shared by rider setup and local kit storage. Never part of visibleStyle.
export const pressures=Array.from({length:10},(_,i)=>30+i*10);

// Do not initialise the 3D road network in a Worker. The contract tests check
// these limits against the garage's actual component and frame catalogues.
const kitSizes = [10, 6, 5, 7, 10, 4, 3, 3];
const choices = {
  size: [48, 50, 52, 54, 56, 58, 60],
  stem: [80, 90, 100, 110, 120, 130],
  crank: [160, 165, 170, 172.5, 175],
  ring: [38, 40, 42, 46, 48, 50, 52, 54, 56],
  material: [0, 1, 2],
};
const widths = [25, 28, 30, 32, 35, 38, 42];
const cassettes = [[34, 12], [30, 11], [34, 11], [36, 11], [44, 10]];
const record = value => value !== null && typeof value === "object" && !Array.isArray(value);
const only = (value, keys) => record(value) && Object.keys(value).every(key => keys.includes(key));
const partKeys = [...Object.keys(choices), "large", "small", "width"];
function validParts(parts, frame) {
  const maxWidth = frame === 4 ? 42 : frame === 6 ? 35 : 32;
  return only(parts, partKeys)
    && Object.entries(choices).every(([key, options]) => options.includes(parts[key]))
    && cassettes.some(([large, small]) => parts.large === large && parts.small === small)
    && (!Object.hasOwn(parts, "width") || (widths.includes(parts.width) && parts.width <= maxWidth));
}
const slotKeys = ["kit", "style", "psi", "parts"];
const setupKeys = [...slotKeys, "bike", "position", "slots", "preferences"];
function validSlot(value, keys = slotKeys) {
  if (!only(value, keys)) return false;
  const { kit, style, psi, parts } = value;
  return Array.isArray(kit) && kit.length === kitSizes.length
    && kitSizes.every((limit, i) => Number.isInteger(kit[i]) && kit[i] >= 0 && kit[i] < limit)
    && record(style) && Object.keys(style).length === Object.keys(visibleStyle(style)).length
    && (psi === 0 || pressures.includes(psi))
    && (!Object.hasOwn(value, "parts") || validParts(parts, kit[3]));
}
// A null setup explicitly clears the garage. All other payloads must be complete.
export function validSetup(setup) {
  return setup === null || (validSlot(setup, setupKeys)
    && Number.isFinite(setup.bike) && setup.bike >= 4 && setup.bike <= 35
    && ["hoods", "tops", "drops"].includes(setup.position)
    && (!Object.hasOwn(setup, "preferences") || validPreferences(setup.preferences))
    && Array.isArray(setup.slots) && setup.slots.length === 3
    && setup.slots.every(slot => slot === null || validSlot(slot)));
}
