"use strict";
const fs=require("node:fs"),path=require("node:path");
const {row}=require("./verify-item-row.cjs");
const candidate="76011d05e64629e1c01c6c2c63467134631b9965";
function check(v){if(!v)throw Error("Invalid focused evidence");}
function verifyLearner(dir,head,run){
  check(typeof head==="string" && /^[a-f0-9]{40}$/.test(head) && typeof run==="string" && /^[1-9]\d*$/.test(run));
  check(!fs.lstatSync(dir).isSymbolicLink() && JSON.stringify(fs.readdirSync(dir).sort())===JSON.stringify(["context-setup.json","learner-en.json","listeners.json"]));
  function read(name){const p=path.join(dir,name+".json"),s=fs.lstatSync(p);check(s.isFile()&&s.size<=131072);return JSON.parse(fs.readFileSync(p,"utf8"));}
  const l=read("listeners");
  check(l.head===head&&l.run===run&&l.candidate===candidate&&l.loopbackOnly===true&&Array.isArray(l.sockets)&&
    [3000,3001,8080].every(p=>l.sockets.some(s=>s.LocalPort===p))&&l.sockets.every(s=>[3000,3001,8080].includes(s.LocalPort)&&["127.0.0.1","::1"].includes(s.LocalAddress)));
  const setup=require("./context-proof.cjs").bound(dir,head,run),learner=read("learner-en");
  check(l.contextReadback?.digest===setup.digest);
  require("./context-proof.cjs").confirmSame(l.contextReadback.state,setup.r);
  check(learner.setupSha256===setup.digest&&learner.narrator===setup.r.narrator&&learner.image===setup.r.image);
  row(learner,"learner","en",head,run);
}
module.exports={verifyLearner};
if(require.main===module){try{verifyLearner(path.join(__dirname,"receipts"),process.env.GITHUB_SHA,process.env.GITHUB_RUN_ID);
 console.log("Verified current learner-en full product row and listeners");}
 catch{console.error("Incomplete, stale or inconsistent focused evidence");process.exitCode=1;}}
