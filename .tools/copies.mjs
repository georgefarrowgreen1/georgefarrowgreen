// A shared file copied for an app to import as it is (InFlite's menu, .tools/iflmenu.mjs; its orbs, .tools/wallpaper.mjs):
// its first line says where it's from, and ends with the fingerprint of everything after that line, so a copy changed
// by hand (rather than at its source) is known: the tools that make them won't write over one (the change would be
// lost), and the unit tests that check them (unit/iflmenu.test.mjs, unit/wallpaper.test.mjs) fail on one, as on a
// copy that's no longer its source's.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { createHash } from "node:crypto";

const MARK = / sha256:([0-9a-f]{64})$/;
const sum = (body) => createHash("sha256").update(body).digest("hex");
// the copy as it's written: the line saying where it's from (with the fingerprint of the rest), then the rest
export const copyText = (from, body) => `${from} sha256:${sum(body)}\n${body}`;
// a copy's own fingerprint still that of what follows it? (null where there's no copy, or it was never marked)
export function intact(file) {
  if (!existsSync(file)) return null;
  const text = readFileSync(file, "utf8"), nl = text.indexOf("\n"), m = MARK.exec(text.slice(0, nl));
  return m ? m[1] === sum(text.slice(nl + 1)) : null;
}
// writes the copy (said: whether it changed), unless the one there was changed by hand since it was made
export function writeCopy(file, from, body) {
  if (intact(file) === false) throw new Error(`${file} was changed by hand since it was copied: make that change in its source, then run this again (or delete ${file} to start it afresh)`);
  const text = copyText(from, body);
  if (existsSync(file) && readFileSync(file, "utf8") === text) return false;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  return true;
}
