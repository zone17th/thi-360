"use strict";
const WINDOW = 900, TOTAL = 60000, NATIVE = 12000, RESERVE = 15000;
const arm = () => ({available:false, processVerified:false, windowVerified:false, actorsVerified:false,
  armedMs:null, attemptedMs:null, returnedMs:null, endedMs:null, trace:null});
function blank() {
  return {schema:"UIBASE-DIAG-04/1", credit:"none", result:"unavailable", fault:null, cleanupFault:false,
    pins:{product:"6e93aefcd0fb1d491648455bfc1d8eb1b3190aba",helper:"6875f0f49ae2bc5f1989c8843a03be875b035bdfa85fe66df572ad7a9ea47058"},
    versions:null, launchMs:null, identifiedMs:null, elapsedMs:0, outsideArrow:null, arms:{A:arm(),B:arm()}};
}
// Check the case clock on both sides of each await. Only the two dispatch sites below can issue a key.
async function compare(io, clock, receipt = blank(), signal) {
  const start=clock.now(), end=start+TOTAL;
  io.deadline(end);
  const ms=()=>Math.max(0,Math.floor(clock.now()-start));
  const left=()=>Math.floor(end-clock.now());
  let stage="preflight", scope=null;
  function check() {
    if(signal?.aborted) throw Error("cancelled");
    if(left()<=0) throw Error("deadline");
    io.alive();
  }
  async function step(name, op) { stage=name; check(); const x=await op(); check(); return x; }
  async function processCheck(k,r,cap=Infinity) {
    r.processVerified=false;
    await step("process-"+k,()=>io.process(k,Math.min(cap,left())));
    r.processVerified=true;
  }
  async function one(k) {
    const r=receipt.arms[k];
    stage="arm-"+k;check();if(left()<RESERVE)throw Error("insufficient arm budget");
    await step("front-"+k,()=>io.front());
    await processCheck(k,r);
    await step("window-"+k,()=>io.window(left())); r.windowVerified=true;
    await step("actors-"+k,()=>io.actors()); r.actorsVerified=true;
    stage="arm-"+k; check(); if(left()<RESERVE)throw Error("insufficient arm budget");
    await step("arm-"+k,()=>io.arm(k)); scope=k; r.armedMs=ms();
    // No await between the final reserve check and starting the guarded helper.
    stage="dispatch-"+k; check();
    if(left()<RESERVE) throw Error("insufficient case budget");
    r.attemptedMs=ms(); await io.down(Math.min(NATIVE,left())); r.returnedMs=ms(); check();
    await step("mark-"+k,()=>io.mark(k));
    stage="observe-"+k;if(left()<WINDOW)throw Error("observation budget");
    await step("observe-"+k,()=>clock.wait(WINDOW));
    const t=await step("end-"+k,()=>io.end(k)); scope=null; r.trace=t; r.endedMs=ms();
    stage="trace-"+k;
    if(!t.valid || t.duplicate || t.overflow || t.outside || t.window.count>1 ||
       t.postReturnMs<WINDOW || [t.preFocus,t.returnedFocus,t.focus].some(x=>x!=="menu") ||
       [t.window,t.menu,t.bubble].some(s=>s.count>t.window.count || (s.first &&
         (s.first.target!=="menu" || s.first.modified || s.first.repeat || !s.first.trusted)))) throw Error("unusable witness");
    await processCheck(k,r);
    r.windowVerified=false; await step("window-"+k,()=>io.window(left())); r.windowVerified=true;
    r.actorsVerified=false; await step("actors-"+k,()=>io.actors()); r.actorsVerified=true;
    r.available=true;
  }
  try {
    receipt.versions=await step("preflight",()=>io.preflight(left()));
    await processCheck("A",receipt.arms.A); // before creating any fixture or attempting any key
    await step("fixture",()=>io.fixture());
    await one("A");
    await processCheck("A",receipt.arms.A);
    receipt.outsideArrow=await step("interval",()=>io.interval());
    if(receipt.outsideArrow!==0) throw Error("stray input"); // reject stray ArrowDowns between arms
    stage="launch"; check();if(left()<2000+RESERVE)throw Error("transition budget");
    receipt.launchMs=ms();
    await io.launch(Math.min(10000,left())); // returns the job-owned identity, not a name-only match
    const identifyLeft=10000-(clock.now()-start-receipt.launchMs);
    if(identifyLeft<=0) throw Error("identification deadline");
    await processCheck("B",receipt.arms.B,identifyLeft);
    if(ms()-receipt.launchMs>=10000) throw Error("identification deadline");
    receipt.identifiedMs=ms();
    const settledFrom=clock.now();
    stage="settle"; if(left()<2000+RESERVE)throw Error("settle budget");
    await step("settle",()=>clock.wait(2000));
    if(clock.now()-settledFrom<2000)throw Error("short settle");
    await one("B");
    receipt.outsideArrow=await step("interval",()=>io.interval());
    if(receipt.outsideArrow!==0) throw Error("late input");
    receipt.result="compared";
  } catch {
    receipt.fault=signal?.aborted?"cancelled":left()<=0?"deadline":stage;
  } finally {
    if(scope) { // partial observation never becomes a valid zero, even when collection succeeds
      try { receipt.arms[scope].trace=await io.partial(scope); } catch { /* null = unavailable */ }
    }
    try {
      const outside=await io.cleanup(); // final count and listener removal are atomic in the document
      if(outside!==null)receipt.outsideArrow=outside;
      if(outside>0)receipt.fault??="interval";
    } catch { receipt.cleanupFault=true; receipt.fault??="cleanup"; }
    if(receipt.fault || signal?.aborted) {receipt.fault??="cancelled"; receipt.result="unavailable";}
    receipt.elapsedMs=ms();
  }
  return receipt;
}
module.exports={compare,blank,WINDOW};
