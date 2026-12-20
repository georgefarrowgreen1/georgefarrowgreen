// node --import ./rust/routenet/node/swap.mjs --test <files>: runs the files with functions/_fitroutenetwork.js
// replaced by the Rust build (functions/_fitroutenetwork.rs.js). ROUTENET_SWAP_LOG names a file to list each redirect in.
import { register } from "node:module";
register("./hooks.mjs", import.meta.url, { data: { swap: true, log: process.env.ROUTENET_SWAP_LOG || null } });
