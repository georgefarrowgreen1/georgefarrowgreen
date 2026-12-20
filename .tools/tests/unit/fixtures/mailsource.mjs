// Mail's page script as it's written (the inflite repo's email/public/app.js, where it's beside this one): app.js, then
// its own parts (public/app/, in the order it brings them in), then InFlite's menu (public/shared/menu.js), without the
// lines that only join them up, and each line in by two spaces as it was inside the one script's (() => { … })() (but for
// a line inside a template literal, which is the literal's own): so its words are as they were when app.js was one
// script. For a test that reads them.
import { readFileSync, existsSync } from "node:fs";
import ts from "typescript";
export const MAIL_PUBLIC = new URL("../../../../../inflite/email/public/", import.meta.url);
const joins = /^import [^;]*? from "[^"]*";\n|^export \{[^}]*\};\n/gm;
export function mailSource(pub = MAIL_PUBLIC) {
  const read = (f) => readFileSync(new URL(f, pub), "utf8");
  const app = read("app.js");
  const parts = [...new Set([...app.matchAll(/^import [^;]*? from "\.\/((?:app|shared)\/[\w.-]+\.js)";/gms)].map((m) => m[1]))].filter((f) => existsSync(new URL(f, pub)));
  return [app, ...parts.filter((f) => !f.startsWith("shared/")).map(read)].map((t) => inALevel(t.replace(joins, ""))).join("\n") + "\n" + (parts.includes("shared/menu.js") ? read("shared/menu.js").replace(joins, "") : "");
}
function inALevel(text) {
  const sf = ts.createSourceFile("x.js", text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS), quoted = [];
  (function walk(n) { if (ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) quoted.push([n.getStart(sf), n.getEnd()]); ts.forEachChild(n, walk); })(sf);
  return text.replace(/(^|\n)(?=[^\n])/g, (m, nl, at) => (quoted.some(([a, b]) => at + nl.length > a && at + nl.length < b) ? m : nl + "  "));
}
