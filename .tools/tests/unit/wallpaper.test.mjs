// InFlite's orbs (Today's wallpaper, inflite/today/public/roof/), copied by .tools/wallpaper.mjs: one copy for this
// site's apps, shared/wallpaper/, which each asks for at its own address (functions/_min.js), and standalone Mail's own,
// at its other site. Each the source's, and none changed by hand.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { APPS, FILES, SHARED, fromLine, body } from "../../wallpaper.mjs";
import { copyText, intact } from "../../copies.mjs";
import { sharedOf } from "../../../functions/_min.js";
const ROOT = new URL("../../../", import.meta.url).pathname;
const SRC = ROOT + "../inflite/today/public/roof/", MAIL = ROOT + "../inflite/email/public/wallpaper/";

test("the apps' one copy of the orbs: each file unchanged by hand, and none of the apps with a copy of its own", () => {
  for (const f of FILES) assert.equal(intact(ROOT + SHARED + f), true, `${SHARED}${f} was changed by hand: change it in the inflite repo's today/public/roof/${f}, then run node .tools/wallpaper.mjs`);
  for (const a of APPS) assert.ok(!existsSync(`${ROOT}${a}/wallpaper`), `${a}/wallpaper/ is a copy of its own: the apps share ${SHARED}`);
});

test("each app asks for the orbs at its own address, and is given the one copy", () => {
  for (const a of APPS) for (const f of FILES) assert.equal(sharedOf(`/${a}/wallpaper/${f}`), `/${SHARED}${f}`);
  assert.equal(sharedOf("/pigeon/shared/menu.js"), "/shared/menu.js");
  assert.equal(sharedOf("/pigeon/wallpaper/../app.js"), null);
  assert.equal(sharedOf("/weather/app.js"), null);
});

test("the copies are the source's, where the inflite repo is beside this one", { skip: !existsSync(SRC + "wallpaper.js") && "no inflite repo beside" }, () => {
  for (const f of FILES) assert.equal(readFileSync(ROOT + SHARED + f, "utf8"), copyText(fromLine(f), body(SRC, f)), `${SHARED}${f} is out of date: run node .tools/wallpaper.mjs`);
});

test("standalone Mail's copy, at its own site, is the same and unchanged by hand", { skip: !existsSync(MAIL + "wallpaper.js") && "no inflite repo beside" }, () => {
  for (const f of FILES) {
    assert.equal(intact(MAIL + f), true, `Mail's wallpaper/${f} was changed by hand: change today/public/roof/${f}, then run node .tools/wallpaper.mjs here`);
    assert.equal(readFileSync(MAIL + f, "utf8"), readFileSync(ROOT + SHARED + f, "utf8"), `Mail's wallpaper/${f} isn't the apps' copy: run node .tools/wallpaper.mjs`);
  }
});
