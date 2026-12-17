import { test } from "node:test";
import assert from "node:assert/strict";
import { riderPortrait } from "../../../fitness/astra-portrait.js";
import { kitColour, skinColour } from "../../../fitness/alpine-scene.js";

// Capture markup at ui.svg's template boundary without a browser or WebGL.
async function preview(saved, owner = "private-owner") {
  const previous = globalThis.document;
  globalThis.document = {
    createElement(tag) {
      assert.equal(tag,"template");
      return {content:{},set innerHTML(markup) {this.content.firstChild = markup;}};
    }
  };
  const reads = [];
  try {
    const result = await riderPortrait({
      async get(key) {
        reads.push(key);
        if (saved instanceof Error) throw saved;
        return saved;
      }
    }, owner);
    assert.deepEqual(reads,owner ? [["alpine-kit",owner]] : []);
    return result;
  } finally {
    if (!previous) delete globalThis.document;
    else globalThis.document = previous;
  }
}

const hex = rgb => "#" + rgb.match(/\d+/g).map(n=>Number(n).toString(16).padStart(2,"0")).join("");
const withoutIds = svg => svg.replaceAll(/astra-portrait-\d+-/g,"id-");

test("Astra portrait uses the riding palette, including legacy local kits",async ()=>{
  for (let i=0;i<10;i++) {
    const colour = hex(kitColour(i)), skin = hex(skinColour(i%6)), paint = hex(kitColour(9-i));
    const kit = [i,i%6,i%5,i%7,9-i,i%4,2,2];
    const result = await preview(kit);
    assert.ok(result.includes(`fill="${colour}"`) && result.includes(`fill="${skin}"`));
    assert.ok(result.includes(`stroke="${paint}"`));
    assert.equal(withoutIds(result),withoutIds(await preview({kit})));
    assert.doesNotMatch(result,/undefined|NaN/);
  }
});

test("portrait is self-contained, applies personal colours and has unique paint references",async ()=>{
  const style = {primary:"#fa4315",secondary:"#285568",framePaint:"#75dced",helmetPaint:"#c2d1dd"};
  const saved = {kit:[1,2,3,1,2,2,1,0],style:{...style,number:837},bike:8.375,slots:["private-slot"]};
  const a = await preview(saved), b = await preview(saved);
  for (const colour of Object.values(style)) assert.ok(a.includes(colour));
  assert.match(a,/viewBox="0 0 240 130"/);
  assert.match(a,/role="img" aria-label="[^"]+"/);
  assert.doesNotMatch(a,/<text|<image|href=|private-|837|8\.375/);
  const refs = Array.from(a.matchAll(/url\(#([^)]+)\)/g),m=>m[1]);
  assert.ok(refs.length);
  for (const ref of new Set(refs)) {
    assert.ok(a.includes(`id="${ref}"`));
    assert.ok(!b.includes(ref));
  }
});

test("portrait falls back safely for missing, invalid and inaccessible setups",async ()=>{
  const baseline = withoutIds(await preview(null));
  const injection = '"><image href="https://invalid.example/"/>';
  const malformed = {kit:[injection,-1,null,99,12,-4,7,.5],parts:{width:injection},
    style:{framePaint:injection,primary:injection,hair:injection}};
  assert.equal(withoutIds(await preview(malformed)),baseline);
  assert.equal(withoutIds(await preview(new Error("storage unavailable"))),baseline);
  assert.equal(withoutIds(await preview({kit:[1,2,3]},null)),baseline);
});
