"use strict";
const fs=require("node:fs"),path=require("node:path"),{spawnSync}=require("node:child_process");
const {randomInt,randomBytes}=require("node:crypto"),{chromium}=require("@playwright/test");
const {need,setting,verifySetup,product,names,full}=require("./context-proof.cjs");
const dir=path.join(__dirname,"receipts"), dest=path.join(dir,"context-setup.json");
const env=process.env;
let browser, opened=false, r;
function save(){fs.writeFileSync(dest+".tmp",JSON.stringify(r));fs.renameSync(dest+".tmp",dest);}
function call(program,args,budget,extra={}){
  need(Number.isFinite(budget)&&budget>=1);
  return spawnSync(program,args,{encoding:"utf8",env:{...env,...extra},timeout:Math.floor(budget),windowsHide:true,maxBuffer:65536,stdio:["ignore","pipe","pipe"]});
}
(async()=>{
  need(env.RUNNER_ENVIRONMENT==="github-hosted"&&env.GITHUB_REPOSITORY==="zone17th/thi-360"&&env.GITHUB_REF==="refs/heads/ci/UNI-3017-at-6e93aefc"&&
    env.GITHUB_RUN_ATTEMPT==="1"&&env.CANDIDATE===product&&/^[a-f0-9]{40}$/.test(env.GITHUB_SHA)&&/^[1-9]\d*$/.test(env.GITHUB_RUN_ID));
  fs.mkdirSync(dir,{recursive:true});need(fs.readdirSync(dir).length===0);
  opened=true;r={method:"context-01",head:env.GITHUB_SHA,run:env.GITHUB_RUN_ID,attempt:1,product,setting:null,confirmed:null,edgePid:null,labels:[],rows:[],
    stage:"settings",image:env.ImageVersion,narrator:env.UIBASE_NARRATOR_VERSION};
  save();
  const change=call(path.join(env.SystemRoot,"System32","WindowsPowerShell","v1.0","powershell.exe"),
    ["-NoProfile","-NonInteractive","-File",path.join(__dirname,"context-setting.ps1")],25000);
  if(change.status===2){
    const s=JSON.parse(change.stdout);need(["already-no-context","text-only"].includes(s.status));
    r.stage=s.status;r.setting=s;throw Error("unchanged");
  }
  if(change.status===1&&change.stdout){const f=JSON.parse(change.stdout);if(f.status==="unavailable")r.setting=f;}
  need(change.status===0);r.setting=JSON.parse(change.stdout);setting(r.setting);need(r.setting.narratorPid===Number(env.UIBASE_NARRATOR_PID)&&r.setting.narratorStart===env.UIBASE_NARRATOR_START);
  r.stage="fixture";save();
  const start=performance.now(),clock=()=>Math.floor(performance.now()-start);
  const stop=start+45000;const budget=(until)=>Math.floor(Math.min(until,stop)-performance.now());
  browser=await chromium.launch({channel:"msedge",headless:false,args:["--force-renderer-accessibility"],timeout:Math.min(10000,budget(stop))});
  const cdp=await browser.newBrowserCDPSession(), procs=(await cdp.send("SystemInfo.getProcessInfo")).processInfo.filter(p=>p.type==="browser");
  need(procs.length===1);r.edgePid=procs[0].id;
  const page=await browser.newPage(),title="UNI-3017 context "+randomBytes(12).toString("hex");
  const pool=[...names];while(r.labels.length<3)r.labels.push(pool.splice(randomInt(pool.length),1)[0]);
  // No handlers move focus or synthesize speech. All three native buttons are in the ordinary tab order.
  await page.setContent("<title>"+title+"</title><style>button:focus-visible{outline:4px solid rgb(38, 64, 190)}</style><div role=menu>"+
    r.labels.map((n,i)=>'<button role=menuitem aria-posinset="'+(i+1)+'" aria-setsize="3">'+n+"</button>").join("")+"</div>");
  await page.bringToFront();
  const witness=await page.evaluateHandle(()=>{
    const buttons=Array.from(document.querySelectorAll("button")),menu=buttons[0].parentElement;
    const events=[],moves=[];let fault=false;
    function state(){const ix=buttons.indexOf(document.activeElement);
      if(!document.hasFocus()||document.hidden||!menu.isConnected||buttons.some((b,i)=>menu.children[i]!==b)||menu.children.length!==3)fault=true;
      if(ix>=0){const b=buttons[ix],st=getComputedStyle(b),box=b.getBoundingClientRect();
        if(!b.matches(":focus-visible")||st.outlineStyle!=="solid"||st.outlineWidth!=="4px"||box.width<=0||box.height<=0||
          document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)!==b)fault=true;}
      return {ix,fault,events:[...events],moves:[...moves]};}
    window.addEventListener("blur",()=>{fault=true});
    document.addEventListener("visibilitychange",()=>{if(document.hidden)fault=true});
    document.addEventListener("focusin",e=>{if(moves.length>=3||!e.isTrusted)fault=true;else moves.push(buttons.indexOf(e.target));},true);
    document.addEventListener("keydown",e=>{if(e.key==="Tab"){if(events.length>=3||!e.isTrusted||e.repeat||e.altKey||e.ctrlKey||e.metaKey)fault=true;
      else events.push(e.shiftKey?"ShiftTab":"Tab");}},true);return {state};
  });
  const gestures=["Tab","Tab","ShiftTab"],idx=[0,1,0];
  async function guard(n){
    const s=await witness.evaluate(w=>w.state());need(!s.fault&&s.ix===(n?idx[n-1]:-1)&&
      JSON.stringify(s.events)===JSON.stringify(gestures.slice(0,n))&&JSON.stringify(s.moves)===JSON.stringify(idx.slice(0,n)));
  }
  async function native(action,until){const x=await call("python",["-I","-B",path.join(__dirname,"narrator-keys.py"),title,action],Math.min(12000,budget(until)),{UIBASE_CONTEXT_EDGE_PID:String(r.edgePid)});
    need(x.status===0);return x.stdout;}
  async function copy(until){const b=JSON.parse(await native("CopyProductSpeech",until));need(typeof b.phrase==="string"&&b.phrase.length>0&&b.phrase.length<=8192&&b.observed!==b.cleared);return b;}
  for(let i=0;i<3;i++){
    const key=gestures[i],to=idx[i],name=r.labels[to];r.stage="fixture-"+(i+1);save();await guard(i);
    const startMs=clock(),before=await copy(stop);await guard(i);
    // No stale target, including a target embedded in a larger baseline.
    need(!before.phrase.toLowerCase().includes(name.toLowerCase()));await native(key,stop);
    const keyMs=clock(),speechStop=Math.min(stop,performance.now()+8000);await guard(i+1);
    await new Promise(resolve=>setTimeout(resolve,900));await guard(i+1);
    const after=await copy(speechStop);await guard(i+1);need(budget(speechStop)>0&&before.phrase!==after.phrase&&full(after.phrase,name,to+1));
    r.rows.push({gesture:key,from:i?idx[i-1]:-1,to,name,role:"menu item",position:to+1,size:3,trusted:true,visibleFocus:true,distinct:true,
      generations:[before.cleared,before.observed,after.cleared,after.observed],startMs,keyMs,observedMs:clock()});
  }
  await browser.close();browser=null;r.stage="readback";save();
  const confirm=call(path.join(env.SystemRoot,"System32","WindowsPowerShell","v1.0","powershell.exe"),
    ["-NoProfile","-NonInteractive","-File",path.join(__dirname,"context-setting.ps1"),"-ReadbackOnly"],25000,
    {UIBASE_SETTINGS_PID:String(r.setting.settingsPid),UIBASE_SETTINGS_START:r.setting.settingsStart,UIBASE_EXPECT_VERBOSITY:r.setting.verbosityBefore});
  need(confirm.status===0);r.confirmed=JSON.parse(confirm.stdout);r.stage="qualified";verifySetup(r,r.head,r.run);save();console.log("Named context change and reciprocal whole-item controls qualified");
})().catch(()=>{if(opened&&r){if(r.stage==="qualified")r.stage="invalid-proof";save();}console.error("Context qualification stopped before product");process.exitCode=1;})
.finally(async()=>{if(browser)await browser.close().catch(()=>{});});
