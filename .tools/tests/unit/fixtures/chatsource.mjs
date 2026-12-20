// Chat's page script as it's written: pigeon/app.js, then its own parts (pigeon/app-*.js, in the order it brings them in),
// then InFlite's menu (shared/menu.js, the one copy the apps share). For a test that reads the script's words.
import { readFileSync } from "node:fs";
const ROOT = new URL("../../../../", import.meta.url);
const read = (f) => readFileSync(new URL(f, ROOT), "utf8");
// (each of app.js's parts, by its own imports of them)
export const chatParts = () => [...new Set([...read("pigeon/app.js").matchAll(/^import [^;]*? from "\.\/(app-[\w.-]+\.js)";/gms)].map((m) => "pigeon/" + m[1]))];
// (without the lines that only join the parts up, app.js's imports of them and theirs of each other and the rest of
// Chat, and their exports: so the words are as they were when app.js was one file)
const joins = /^import [^;]*? from "(?:\.\/app-|\.\/shared\/)[^"]*";\n|^export \{[^}]*\};\n/gm;
export const chatSource = ({ menu = true } = {}) => [read("pigeon/app.js").replace(joins, ""), ...chatParts().map((f) => read(f).replace(/^import [^;]*? from "[^"]*";\n/gm, "").replace(joins, "")),
  ...(menu ? [read("shared/menu.js").replace(joins, "")] : [])].join("\n");
// The words of one of the script's own top-level declarations (function, const or let), from whichever file it's in:
// from its first line to the next statement that starts a line of its own
export function chatDecl(name, src = chatSource()) {
  const m = new RegExp(`^(?:async\\s+)?function\\s*\\*?\\s*${name}\\s*\\(|^(?:const|let|var)\\s+(?:[^=;\\n]*[\\s,{\\[])?${name}\\b`, "m").exec(src);
  if (!m) throw new Error(`Chat's script has no ${name}`);
  const rest = src.slice(m.index + 1), end = rest.search(/\n(?![\s})\]]|$)/);
  return src.slice(m.index, end < 0 ? undefined : m.index + 1 + end) + "\n";
}
