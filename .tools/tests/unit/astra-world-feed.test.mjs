import test from "node:test";
import assert from "node:assert/strict";
import {files,plan} from "../../astra-mac/feed.mjs";

const hashes=Object.fromEntries(files.map((name,i)=>[name,String(i).repeat(64)]));
const live=(build,change)=>({build,files:Object.fromEntries(files.map(name=>[name,{sha256:name===change?"f".repeat(64):hashes[name]}]))});

test("A World patch is numbered above its Mac host and every earlier patch",()=>{
  assert.deepEqual(plan(hashes,124100,null,"11.21.2","Roads."),{build:124101,version:"11.21.2",notes:"Roads."});
  assert.equal(plan(hashes,124100,live(123107,"astra.js"),"11.21.2","Roads.").build,124101);
  assert.equal(plan(hashes,124100,live(124105,"astra.js"),"11.21.2","Roads.").build,124106);
});
test("Nothing is planned when the published patch already has these files",()=>{
  assert.equal(plan(hashes,124100,live(124105),"11.21.2","Roads."),null);
});
test("Release notes fit the signed manifest and a spent host asks for a new Mac build",()=>{
  const {notes}=plan(hashes,124100,null,"11.21.2","a".repeat(400));
  assert.equal(notes.length,300);
  assert.throws(()=>plan(hashes,124100,live(124199,"astra.js"),"11.21.2","Roads."),/new Mac build/);
});
