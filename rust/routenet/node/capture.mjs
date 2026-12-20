// node --import ./rust/routenet/node/capture.mjs --test <files>: runs the files as they are, recording the arguments
// of every call to functions/_fitroutenetwork.js into ROUTENET_CAPTURE (a folder: one v8-serialized file a process).
import { register } from "node:module";
register("./hooks.mjs", import.meta.url, { data: { capture: true } });
