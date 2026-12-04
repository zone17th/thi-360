"use strict";
const fs=require("node:fs"), path=require("node:path"), {createHash}=require("node:crypto");
const product="76011d05e64629e1c01c6c2c63467134631b9965";
const names=["Copper lantern","Silver compass","Amber ribbon","Indigo feather","Coral basket","Golden orchid","Violet anchor","Cobalt pebble"];
const contexts=["Immediate context","Immediate context name and type","Full context of new control","Full context of old and new controls"];
const verbosity=["2 - Some control details","3 - All control details","4 - Some text details","5 - All text details"];
function need(x){if(!x)throw Error("Context setup unavailable");}
const exact=(x,list)=>x!==null&&typeof x==="object"&&Object.keys(x).sort().join("|")===[...list].sort().join("|");
const pid=x=>Number.isSafeInteger(x)&&x>0&&x<=0xffffffff;
const epoch=x=>typeof x==="string"&&/^[1-9][0-9]{17}$/.test(x);
function setting(s){
  need(exact(s,["status","before","after","verbosityBefore","verbosityAfter","settingsPid","settingsStart","session","narratorPid","narratorStart"]));
  need(s.status==="changed"&&contexts.includes(s.before)&&s.after==="No context"&&verbosity.includes(s.verbosityBefore)&&s.verbosityBefore===s.verbosityAfter);
  need([s.settingsPid,s.narratorPid,s.session].every(pid)&&s.settingsPid!==s.narratorPid&&epoch(s.settingsStart)&&epoch(s.narratorStart));
}
function full(raw,label,pos){
  const whole=label+", menu item, "+pos+" of 3";
  return raw===whole||raw===whole+",";
}
// Output is limited to fixed public forms; incomplete rows never retain rejected content.
function publicLine(id,s){
  if(typeof s!=="string"||s.length>128)return false;
  const t=s.endsWith(",")?s.slice(0,-1):s;
  if(id==="item")return full(s,"Support",1);
  if(id==="skip")return ["link, Skip to content","banner header, link, Skip to content"].includes(t);
  if(id==="heading")return t==="My orders, heading level 1";
  if(id==="landmark")return ["banner landmark","header, banner landmark","navigation landmark","main landmark"].includes(t);
  if(id==="open")return t==="Account menu, menu";
  const label=["language-next","language-back"].includes(id)?"Change language":["account-next","account-return","close"].includes(id)?"Account menu":null;
  return label!==null&&["","banner header, "].some(pre=>[", button, collapsed",", button, collapsed, has popup"].some(post=>t===pre+label+post));
}
function verifySetup(r,head,run){
  need(/^[a-f0-9]{40}$/.test(head)&&/^[1-9]\d*$/.test(run)&&exact(r,["method","head","run","attempt","product","setting","confirmed","edgePid","labels","rows","stage","image","narrator"]));
  need(r.head===head&&r.run===run&&r.product===product&&r.attempt===1&&r.method==="context-01"&&r.stage==="qualified");
  need(typeof r.image==="string"&&/^\d+\.\d+\.\d+$/.test(r.image)&&typeof r.narrator==="string"&&/^\d+\.\d+\.\d+\.\d+$/.test(r.narrator));
  setting(r.setting);
  const confirm={...r.setting,status:"confirmed",before:"No context"};
  need(exact(r.confirmed,Object.keys(confirm))&&Object.keys(confirm).every(k=>r.confirmed[k]===confirm[k]));
  need(pid(r.edgePid)&&![r.setting.settingsPid,r.setting.narratorPid].includes(r.edgePid));
  need(Array.isArray(r.labels)&&r.labels.length===3&&r.labels.every(n=>names.includes(n))&&new Set(r.labels).size===3);
  need(Array.isArray(r.rows)&&r.rows.length===3);
  let previous=-1;const gens=new Set();
  for(const [i,row] of r.rows.entries()){
    const ix=[0,1,0][i], from=[-1,0,1][i];
    need(exact(row,["gesture","from","to","name","role","position","size","trusted","visibleFocus","distinct","generations","startMs","keyMs","observedMs"]));
    need(row.gesture===(i===2?"ShiftTab":"Tab")&&row.from===from&&row.to===ix&&row.name===r.labels[ix]&&row.role==="menu item"&&row.position===ix+1&&row.size===3);
    need(row.trusted===true&&row.visibleFocus===true&&row.distinct===true);
    need([row.startMs,row.keyMs,row.observedMs].every(x=>Number.isSafeInteger(x)&&x>=0&&x<45000)&&previous<=row.startMs&&row.startMs<row.keyMs&&row.keyMs<row.observedMs&&row.observedMs-row.keyMs<8000);
    need(Array.isArray(row.generations)&&row.generations.length===4);
    for(const n of row.generations){need(pid(n)&&!gens.has(n));gens.add(n);}
    previous=row.observedMs;
  }
}
function bound(dir,head,run){
  const p=path.join(dir,"context-setup.json"),s=fs.lstatSync(p);need(s.isFile()&&s.size<=8192);
  const b=fs.readFileSync(p),r=JSON.parse(b);verifySetup(r,head,run);return {r,digest:createHash("sha256").update(b).digest("hex")};
}
function confirmSame(s,r){need(exact(s,Object.keys(r.confirmed))&&Object.keys(r.confirmed).every(k=>r.confirmed[k]===s[k]));}
function beforeProduct(dir){
  const env=process.env,{r,digest}=bound(dir,env.GITHUB_SHA,env.GITHUB_RUN_ID);
  const p=require("node:child_process").spawnSync(path.join(env.SystemRoot,"System32","WindowsPowerShell","v1.0","powershell.exe"),
    ["-NoProfile","-NonInteractive","-File",path.join(__dirname,"context-setting.ps1"),"-ReadbackOnly"],
    {env:{...env,UIBASE_SETTINGS_PID:String(r.setting.settingsPid),UIBASE_SETTINGS_START:r.setting.settingsStart,UIBASE_EXPECT_VERBOSITY:r.setting.verbosityBefore},
     timeout:25000,encoding:"utf8",windowsHide:true,maxBuffer:65536,stdio:["ignore","pipe","pipe"]});
  need(p.status===0);const state=JSON.parse(p.stdout);confirmSame(state,r);return {state,digest};
}
module.exports={need,setting,verifySetup,bound,product,names,full,publicLine,beforeProduct,confirmSame};
