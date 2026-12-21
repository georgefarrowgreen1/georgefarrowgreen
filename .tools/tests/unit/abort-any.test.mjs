// Safari before 17.4 (and so Astra for Mac on macOS 14.0 to 14.3) has no AbortSignal.any. Astra's requests
// combine the caller's signal with a timeout, so the account module supplies it where it is missing.
import test from "node:test";
import assert from "node:assert/strict";

test("Where AbortSignal.any is missing, the first signal to abort aborts the combined one with its reason",async()=>{
  const native=AbortSignal.any;
  delete AbortSignal.any;
  try{
    await import("../../../fitness/account.js?without-any");
    assert.equal(typeof AbortSignal.any,"function","the account module supplies it");
    assert.notEqual(AbortSignal.any,native);
    const a=new AbortController(),b=new AbortController(),both=AbortSignal.any([a.signal,b.signal]);
    assert.equal(both.aborted,false);
    const why=new Error("closed");
    b.abort(why);
    assert.equal(both.aborted,true);
    assert.equal(both.reason,why,"the reason is the aborting signal's own");
    a.abort(new Error("later"));
    assert.equal(both.reason,why,"a later abort does not change it");
    const gone=AbortSignal.abort(new Error("already")),late=AbortSignal.any([new AbortController().signal,gone]);
    assert.equal(late.aborted,true,"a signal that had already aborted aborts it at once");
    assert.equal(late.reason,gone.reason);
  }finally{AbortSignal.any=native;}
});
