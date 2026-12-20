// node --import ./rust/routenet/node/register.mjs: .wasm imports give a WebAssembly.Module, as in Workers.
import { register } from "node:module";
register("./hooks.mjs", import.meta.url);
