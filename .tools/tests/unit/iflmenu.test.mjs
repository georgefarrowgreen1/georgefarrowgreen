// InFlite's menu is one template (.tools/inflite/menu.js and menu.css, copied into each app by .tools/iflmenu.mjs):
// every copy the same as it, and each app opening it and saying its version.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "fs";
import { JS_START, JS_END, CSS_START, CSS_END, SCRIPTS, STYLES, MODULE, MODULE_FROM, jsBlock, cssBlock, moduleBody } from "../../iflmenu.mjs";
import { chatSource } from "./fixtures/chatsource.mjs";
import { copyText, intact, writeCopy } from "../../copies.mjs";
import { mkdtempSync, writeFileSync, rmSync } from "fs";
import { tmpdir } from "os";
const ROOT = new URL("../../../", import.meta.url).pathname;
// (the inflite repo's copies are of this template only once it has Today First: its live branch, as CI has it beside
// main while this repo goes live first, has the copies from before, and they're compared once it's live)
const before = !existsSync(ROOT + "../inflite/today/src/hub.js") && "the inflite repo beside is from before Today First (its live branch, while this repo goes live first)";
const copy = (f, start, end) => { const t = readFileSync(ROOT + f, "utf8"), i = t.indexOf(start), j = t.indexOf(end); return i >= 0 && j > i ? t.slice(i, j + end.length) : null; };

test("every app's copy of InFlite's menu is the template's", () => {
  const js = jsBlock(), css = cssBlock();
  for (const f of SCRIPTS) assert.equal(copy(f, JS_START, JS_END), js, `${f}'s copy is missing or out of date: run node .tools/iflmenu.mjs`);
  for (const f of STYLES) assert.equal(copy(f, CSS_START, CSS_END), css, `${f}'s copy is missing or out of date: run node .tools/iflmenu.mjs`);
});

// (the module the apps import: this site's one copy, shared/menu.js, which each app asks for at its own address,
// functions/_min.js; and Chat, which imports it, with no copy of its own)
test("the apps' one copy of InFlite's menu, the module shared/menu.js, is the template's, and unchanged by hand", () => {
  assert.equal(intact(ROOT + MODULE), true, `${MODULE} was changed by hand: make the change in .tools/inflite/menu.js, then run node .tools/iflmenu.mjs`);
  assert.equal(readFileSync(ROOT + MODULE, "utf8"), copyText(MODULE_FROM, moduleBody()), `${MODULE} is out of date: run node .tools/iflmenu.mjs`);
  const chat = readFileSync(ROOT + "pigeon/app.js", "utf8");
  assert.match(chat, /^import \{ IFL \} from "\.\/shared\/menu\.js";$/m, "Chat imports the menu");
  assert.ok(!chat.includes(JS_START) && !chat.includes("const IFL = (() => {"), "Chat has no copy of its own");
});
test("a copy changed by hand is known: the tool won't write over it", () => {
  const dir = mkdtempSync(tmpdir() + "/iflcopy-"), f = dir + "/menu.js";
  try {
    assert.equal(writeCopy(f, MODULE_FROM, "const x = 1;\n"), true);
    assert.equal(intact(f), true);
    writeFileSync(f, readFileSync(f, "utf8").replace("1", "2"));
    assert.equal(intact(f), false, "a change by hand is seen");
    assert.throws(() => writeCopy(f, MODULE_FROM, "const x = 1;\n"), /changed by hand/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// (Mail's copies, in the inflite repo, where it's checked out beside this one: its own module, shared/menu.js, as
// it's at another site; or, from before Mail imported it, the copy in its app.js)
test("Mail's copy, where the inflite repo is beside this one, is the template's too", { skip: !existsSync(ROOT + "../inflite/email/public/app.js") || before }, () => {
  const M = "../inflite/email/public/";
  if (existsSync(ROOT + M + MODULE)) {
    assert.equal(intact(ROOT + M + MODULE), true, `Mail's ${MODULE} was changed by hand: make the change here, in .tools/inflite/menu.js, then run node .tools/iflmenu.mjs ../inflite/email/public`);
    assert.equal(readFileSync(ROOT + M + MODULE, "utf8"), copyText(MODULE_FROM, moduleBody()), `Mail's ${MODULE} is out of date: run node .tools/iflmenu.mjs ../inflite/email/public`);
    assert.ok(!readFileSync(ROOT + M + "app.js", "utf8").includes(JS_START), "Mail has no copy in its app.js too");
  } else assert.equal(copy(M + "app.js", JS_START, JS_END), jsBlock(), "Mail's app.js copy is out of date: run node .tools/iflmenu.mjs ../inflite/email/public");
  assert.equal(copy(M + "app.css", CSS_START, CSS_END), cssBlock(), "Mail's app.css copy is out of date: run node .tools/iflmenu.mjs ../inflite/email/public");
});

// (Today's, likewise, with its own name, icon and colour: in no other app's menu)
test("no other app's menu knows Today", () => {
  assert.ok(!jsBlock().includes('"today"') && !cssBlock().includes("ifm-in-today"), "the shared menu names Today: it's in Today's copy alone");
  assert.ok(jsBlock("today").includes('["today", "Today"]') && cssBlock("today").includes(".ifm-in-today"), "Today's copy doesn't know its own name or colour");
});
test("Today's copy, where the inflite repo is beside this one, is the template's too", { skip: !existsSync(ROOT + "../inflite/today/public/app.js") || before }, () => {
  const T = "../inflite/today/public/";
  assert.equal(copy(T + "app.js", JS_START, JS_END), jsBlock("today"), "Today's app.js copy is out of date: run node .tools/iflmenu.mjs ../inflite/email/public ../inflite/today/public");
  assert.equal(copy(T + "app.css", CSS_START, CSS_END), cssBlock("today"), "Today's app.css copy is out of date: run node .tools/iflmenu.mjs ../inflite/email/public ../inflite/today/public");
});

test("each app opens it, and says its version", () => {
  for (const [f, app] of [["pigeon/app.js", "chat"], ["weather/app.js", "weather"], ["fitness/app.js", "fitness"]]) {
    const js = f === "pigeon/app.js" ? chatSource() : readFileSync(ROOT + f, "utf8");
    assert.ok(js.includes(`IFL.built("${app}"`), `${f} doesn't say its version (IFL.built)`);
    assert.match(js, /IFL\.menu\(/, `${f} doesn't open InFlite's menu`);
  }
});

test("the template's apps' icons are each app's own", () => {
  const icons = { chat: "pigeon", weather: "weather", fitness: "fitness", account: "account" };
  for (const [a, d] of Object.entries(icons)) assert.equal(readFileSync(`${ROOT}.tools/inflite/icons/${a}.svg`, "utf8"), readFileSync(`${ROOT}${d}/icon.svg`, "utf8"), `.tools/inflite/icons/${a}.svg isn't ${d}/icon.svg`);
  // (Today's is InFlite's own)
  assert.equal(readFileSync(`${ROOT}.tools/inflite/icons/today.svg`, "utf8"), readFileSync(`${ROOT}.tools/inflite/inflite.svg`, "utf8"), ".tools/inflite/icons/today.svg isn't .tools/inflite/inflite.svg");
});

test("each app's top is InFlite's header", () => {
  const uses = { "pigeon/app.js": /IFL\.headerHtml\(/, "fitness/app.js": /IFL\.header\(/, "account/app.js": /IFL\.header\(/, "weather/index.html": /class="me-btn ifh-me[^"]*"[\s\S]*class="top-actions ifh-acts"/ };
  const text = (f) => (f === "pigeon/app.js" ? chatSource() : readFileSync(ROOT + f, "utf8"));
  for (const [f, re] of Object.entries(uses)) assert.match(text(f), re, `${f} doesn't use InFlite's header`);
  for (const f of ["pigeon/app.js", "fitness/app.js", "account/app.js", "weather/app.js"]) assert.match(text(f), /IFL\.watch\(|style\.setProperty\("--p"/, `${f}'s header isn't made compact as it's scrolled`);
});
