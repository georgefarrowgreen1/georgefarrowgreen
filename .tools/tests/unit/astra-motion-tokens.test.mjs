// One set of motion settings for every Astra screen. interface.css defines the --ifl-* springs and durations once
// (with Reduce Motion's short plain fade and stand-ins where linear() is missing); the older --spring-* / --dur-*
// names in astra-web.css only alias them, and every page that shows Astra, in or out of the ride, loads interface.css.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const ROOT = new URL("../../../", import.meta.url);
const read = path => readFileSync(new URL(path, ROOT), "utf8");
const TOKENS = ["--ifl-ease-spring", "--ifl-ease-bounce", "--ifl-ease-smooth", "--ifl-ease-exit",
  "--ifl-dur-press", "--ifl-dur-quick", "--ifl-dur-spring", "--ifl-dur-bounce", "--ifl-dur-exit", "--ifl-press-scale"];
const ALIASES = { "--spring-snappy": "--ifl-ease-spring", "--spring-bouncy": "--ifl-ease-bounce", "--spring-smooth": "--ifl-ease-smooth",
  "--dur-quick": "--ifl-dur-spring", "--dur-medium": "--ifl-dur-bounce" };
// Every declaration of a custom property in a stylesheet (or a JS string of CSS), with its value.
const declarations = (css, name) => [...css.matchAll(new RegExp(`(?<![\\w-])${name}\\s*:\\s*([^;}]+)`, "g"))].map(m => m[1].trim());
const astraStyles = () => readdirSync(new URL("fitness/", ROOT)).filter(f => /^(alpine|astra-[\w-]+|interface)\.css$/.test(f)).map(f => "fitness/" + f);

test("interface.css defines every motion token, and Reduce Motion turns the springs into a short plain fade", () => {
  const css = read("fitness/interface.css");
  for (const name of TOKENS) assert.ok(declarations(css, name).length, name + " is defined in interface.css");
  const calm = css.slice(css.indexOf("@media (prefers-reduced-motion:reduce)", css.indexOf("Shared motion tokens")));
  for (const name of ["--ifl-ease-spring", "--ifl-ease-bounce", "--ifl-ease-smooth", "--ifl-ease-exit"])
    assert.equal(declarations(calm, name)[0], "ease", name + " is a plain ease with Reduce Motion");
  for (const name of ["--ifl-dur-spring", "--ifl-dur-bounce", "--ifl-dur-exit", "--ifl-dur-quick"])
    assert.ok(parseFloat(declarations(calm, name)[0]) <= .2, name + " is short with Reduce Motion");
});

test("the motion tokens are defined once: no other Astra stylesheet or the ride HUD gives them curves of its own", () => {
  for (const file of [...astraStyles().filter(f => f !== "fitness/interface.css"), "fitness/ride-hud.js", "fitness/astra-deck.js"]) {
    const css = read(file);
    for (const name of TOKENS) assert.deepEqual(declarations(css, name), [], `${file} redefines ${name}`);
  }
});

test("astra-web.css's older motion names only alias the shared tokens", () => {
  const css = read("fitness/astra-web.css");
  for (const [name, token] of Object.entries(ALIASES)) {
    const values = declarations(css, name);
    assert.ok(values.length, name + " is still there for the Home screen's rules");
    for (const value of values) assert.equal(value, `var(${token})`, `${name} must alias ${token}, not define its own curve or time`);
  }
  assert.doesNotMatch(css, /linear\(0/, "no spring curve of its own");
});

test("the in-ride, sheet and dialog styles use the shared tokens rather than the older names", () => {
  for (const file of astraStyles().filter(f => f !== "fitness/astra-web.css")) {
    const css = read(file);
    assert.doesNotMatch(css, /var\(--(spring-(snappy|bouncy|smooth)|dur-(quick|medium))\b/, file + " uses an old motion name");
  }
});

test("every page that shows Astra loads interface.css, so each gets the motion tokens", () => {
  const pages = { "fitness/astra/index.html": /href="\/interface\.css"/, "fitness/index.html": /href="interface\.css"/,
    ".tools/astra-mac/Web/index.html": /href="interface\.css"/ };
  for (const [page, link] of Object.entries(pages)) {
    const html = read(page);
    assert.match(html, link, page + " loads interface.css");
    // (before its own stylesheets, which use the tokens)
    for (const own of ["astra-web.css", "alpine.css"]) {
      const at = html.search(new RegExp(`href="/?${own.replace(".", "\\.")}"`));
      if (at >= 0) assert.ok(html.search(link) < at, `${page} loads interface.css before ${own}`);
    }
  }
  // The Astra host serves interface.css, and the Mac app bundles it.
  assert.match(read("functions/_astrahost.js"), /"interface\.css"/);
  assert.match(read(".tools/astra-mac/bundle.mjs"), /"interface\.css"/);
  // Fitness in the InFlite workspace loads it itself.
  assert.match(read("fitness/roof/fitness.js"), /interface\.css/);
});
