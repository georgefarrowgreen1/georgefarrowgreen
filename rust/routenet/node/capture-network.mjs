// functions/_fitroutenetwork.js, recording each call's arguments (cloned when called: the caller may change its
// objects later) before passing it on. See ./capture.mjs.
import { writeFileSync } from "node:fs";
import { serialize } from "node:v8";
import * as real from "../../../functions/_fitroutenetwork.js?real";

const calls = [];
const folder = process.env.ROUTENET_CAPTURE;
process.on("exit", () => {
  if (folder && calls.length) writeFileSync(`${folder}/${process.pid}.bin`, serialize(calls));
});
const recorded = (name) => (...args) => {
  calls.push({ name, args: structuredClone(args) });
  return real[name](...args);
};
export const indexedWaypoints = recorded("indexedWaypoints");
export const networkWaypoints = recorded("networkWaypoints");
export const excursionWaypoints = recorded("excursionWaypoints");
export const terrainWaypoints = recorded("terrainWaypoints");
export const connectorWaypoints = recorded("connectorWaypoints");
export const junctionWaypoints = recorded("junctionWaypoints");
