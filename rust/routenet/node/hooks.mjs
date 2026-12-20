// Node module hooks (module.register) for the route network's Rust build:
//  - a .wasm import gives a compiled WebAssembly.Module as its default export, as Workers' imports do;
//  - with { swap: true }, functions/_fitroutenetwork.js resolves to functions/_fitroutenetwork.rs.js, so code and
//    tests that import the JS module run on the Rust one instead (each redirect is appended to data.log, if given);
//  - with { capture: true }, it resolves to ./capture-network.mjs, which records every call's arguments;
//  - with { variants: { name: folderURL } }, a module imported as "...?routenet=name" gets its rust/routenet/pkg/
//    files from that folder instead (the benchmark's other builds, behind the same wrapper).
import { appendFileSync } from "node:fs";

let swap = false, capture = false, log = null, variants = {};
export function initialize(data) {
  swap = !!data?.swap;
  capture = !!data?.capture;
  log = data?.log || null;
  variants = data?.variants || {};
}

export async function resolve(specifier, context, nextResolve) {
  const resolved = await nextResolve(specifier, context);
  const variant = /[?&]routenet=([\w-]+)/.exec(context.parentURL || "")?.[1];
  if (variant && variants[variant] && resolved.url.includes("/rust/routenet/pkg/")) {
    return { ...resolved, url: new URL(resolved.url.split("/").pop(), variants[variant]).href, shortCircuit: true };
  }
  if ((swap || capture) && resolved.url.endsWith("/functions/_fitroutenetwork.js")) {
    const url = capture ? new URL("./capture-network.mjs", import.meta.url).href
      : resolved.url.replace(/_fitroutenetwork\.js$/, "_fitroutenetwork.rs.js");
    if (log) appendFileSync(log, `${context.parentURL} -> ${url}\n`);
    return { ...resolved, url, shortCircuit: true };
  }
  return resolved;
}

export async function load(url, context, nextLoad) {
  if (new URL(url).pathname.endsWith(".wasm")) {
    return {
      format: "module",
      shortCircuit: true,
      source: `import { readFileSync } from "node:fs";\nexport default new WebAssembly.Module(readFileSync(new URL(${JSON.stringify(url)})));\n`,
    };
  }
  return nextLoad(url, context);
}
