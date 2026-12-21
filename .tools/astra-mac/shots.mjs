#!/usr/bin/env node
// Decode the native screenshots that the Astra Mac check prints to its log.
//
//   node .tools/astra-mac/shots.mjs <log file> <out dir>
//
// ClientTests (with ASTRA_SHOTS=log) prints each JPEG as base64 between
// `=====SHOT name=====` and `=====END=====`. A GitHub Actions log puts a
// timestamp before every line; this strips it, joins the base64 and writes
// <out dir>/<name>.jpg. Shots past the log budget appear as =====SKIP name=====.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

export function decode(log) {
  const shots = [], skipped = [];
  let name = null, parts = [];
  for (const raw of log.split(/\r?\n/)) {
    // "2026-12-21T10:00:00.1234567Z <text>", or a step's prefix in `gh run view --log`.
    const line = raw.replace(/^.*?\d{4}-\d\d-\d\dT[\d:.]+Z ?/, "").trim();
    const start = line.match(/=====SHOT ([\w.-]+)=====/);
    const skip = line.match(/=====SKIP ([\w.-]+)=====/);
    if (start) { name = start[1]; parts = []; continue; }
    if (skip) { skipped.push(skip[1]); continue; }
    if (name && line.includes("=====END=====")) {
      shots.push({ name, data: Buffer.from(parts.join(""), "base64") });
      name = null;
      continue;
    }
    if (name && /^[A-Za-z0-9+/=]+$/.test(line)) parts.push(line);
  }
  return { shots, skipped };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [file, out] = process.argv.slice(2);
  if (!file || !out) {
    console.error("Usage: node .tools/astra-mac/shots.mjs <log file> <out dir>");
    process.exit(2);
  }
  const { shots, skipped } = decode(readFileSync(file, "utf8"));
  mkdirSync(out, { recursive: true });
  for (const { name, data } of shots) {
    const ok = data[0] === 0xff && data[1] === 0xd8;
    writeFileSync(join(out, name + ".jpg"), data);
    console.log((ok ? "" : "not a JPEG: ") + join(out, name + ".jpg") + " · " + Math.round(data.length / 1024) + " KB");
  }
  if (skipped.length) console.log("Skipped (log budget): " + skipped.join(", "));
  if (!shots.length) { console.error("No shots in " + file); process.exit(1); }
}
