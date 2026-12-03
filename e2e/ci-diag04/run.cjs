"use strict";
const fs=require("node:fs"),path=require("node:path");
const {setTimeout:delay}=require("node:timers/promises");
const {compare,blank}=require("./pair.cjs");
const {hosted,createHost}=require("./host.cjs");
async function main(){
  if(!hosted())throw Error("Hosted fixture only");
  const target=path.join(__dirname,"private-output");
  fs.mkdirSync(target,{recursive:false});
  const ac=new AbortController(),stop=()=>ac.abort();
  for(const s of ["SIGINT","SIGTERM","SIGBREAK"])process.once(s,stop);
  const r=blank();
  const wait=async ms=>{
    const until=performance.now()+ms;
    do { await delay(Math.max(1,Math.ceil(until-performance.now())),undefined,{signal:ac.signal}); }
    while(performance.now()<until);
  };
  try {
    await compare(createHost(ac.signal),{now:()=>performance.now(),wait},r,ac.signal);
  } catch {r.fault??="preflight"; r.result="unavailable";}
  finally {
    if(ac.signal.aborted){r.fault??="cancelled";r.result="unavailable";}
    fs.writeFileSync(path.join(target,"comparison.json"),JSON.stringify(r,null,2)+"\n",{flag:"wx"});
  }
  return r.result==="compared"?0:1;
}
if(require.main===module)main().then(code=>process.exit(code),()=>process.exit(1));
