"use strict";
const {execFile}=require("node:child_process");
const invoke=require("node:util").promisify(execFile);
const {randomBytes,createHash}=require("node:crypto");
const fs=require("node:fs"),path=require("node:path");
const {chromium}=require("@playwright/test");
const {install}=require("./witness.cjs");
const PIN="6875f0f49ae2bc5f1989c8843a03be875b035bdfa85fe66df572ad7a9ea47058";
const DRIVER=path.resolve(__dirname,"../ci-at/narrator-keys.py");
function hosted(env=process.env){
  return process.platform==="win32" && env.GITHUB_ACTIONS==="true" && env.RUNNER_ENVIRONMENT==="github-hosted" &&
    env.GITHUB_REPOSITORY==="zone17th/thi-360" && env.GITHUB_REF==="refs/heads/ci/UNI-3017-diag04-6e93aefc";
}
function timed(p,ms){
  let t;return Promise.race([p,new Promise((_,reject)=>{t=setTimeout(()=>reject(Error("timeout")),ms);})]).finally(()=>clearTimeout(t));
}
function createHost(signal){
  if(!hosted())throw Error("Dedicated fixture only");
  const title="UIBASE-DIAG04-"+randomBytes(16).toString("hex");
  let browser,context,page,w,original,edgePid,owned,invalid=false,closing=false,python;
  let cutoff=0;
  const budget=ms=>{ const n=Math.min(ms,Math.floor(cutoff-performance.now())); if(n<=0)throw Error("deadline"); return n; };
  const alive=()=>{budget(1);if(invalid||closing||signal.aborted)throw Error("invalidated");};
  async function run(exe,args,ms){
    if(!Number.isFinite(ms)||ms<1)throw Error("deadline");
    // Never relay subprocess text, including a rejected foreground caption.
    alive();return (await invoke(exe,args,{windowsHide:true,encoding:"utf8",timeout:budget(ms),signal,maxBuffer:8192})).stdout.trim();
  }
  function state(action,val,ms){return run("pwsh",["-NoProfile","-NonInteractive","-File",path.join(__dirname,"desktop-state.ps1"),action,...(val?[val]:[]),...(action==="window"?[owned??"absent"]:[])],ms);}
  const readWindow=async ms=>JSON.parse(await state("window",title,Math.min(4000,ms)));
  const act=(fn,arg)=>{const timeout=closing?1000:budget(1000);return timed(w.evaluate(fn,arg),timeout);};
  const check=ok=>{if(!ok)throw Error("fixture guard");};
  return {alive,deadline:t=>{cutoff=t;},
    async preflight(ms){
      check(createHash("sha256").update(fs.readFileSync(DRIVER)).digest("hex")===PIN);
      python=await run("python",["-I","-B","-c","import sys;print(sys.executable)"],1500);
      check(path.isAbsolute(python));
      const v=JSON.parse(await state("preflight",null,Math.min(12000,ms)));
      check(["image","edge","narrator"].every(k=>typeof v[k]==="string"&&/^[0-9.]{1,64}$/.test(v[k])));
      return {image:v.image,edge:v.edge,narrator:v.narrator};
    },
    async process(k,ms){check(await state(k==="A"?"absent":"owned",k==="B"?owned:null,Math.min(3000,ms))===(k==="A"?"absent":"owned"));},
    async fixture(){
      browser=await chromium.launch({channel:"msedge",headless:false,timeout:budget(8000),args:["--force-renderer-accessibility"]});alive();
      browser.on("disconnected",()=>{invalid=true;});
      context=await timed(browser.newContext(),budget(1500));alive();
      await timed(context.route("**/*",r=>r.abort()),budget(1000));alive();
      page=await timed(context.newPage(),budget(3000));alive();
      context.on("page",()=>{invalid=true;});
      page.on("crash",()=>{invalid=true;});page.on("pageerror",()=>{invalid=true;});page.on("close",()=>{invalid=true;});
      await page.setContent('<title>'+title+'</title><style>html,body{overflow:hidden}</style>'+
        '<button id="trigger" aria-expanded="true" aria-controls="menu">Account</button>'+
        '<div id="menu" role="menu" tabindex="-1"><button role="menuitem">One</button><button role="menuitem">Two</button></div>',{timeout:budget(1500)});alive();
      page.on("framenavigated",()=>{invalid=true;}); // initial document is now established
      const cdp=await timed(browser.newBrowserCDPSession(),budget(1000));alive();
      const p=(await timed(cdp.send("SystemInfo.getProcessInfo"),budget(1500))).processInfo.filter(x=>x.type==="browser");
      check(p.length===1&&Number.isInteger(p[0].id));edgePid=p[0].id;await timed(cdp.detach(),budget(1000));alive();
      w=await timed(page.evaluateHandle(install,title),budget(1000));alive();original=await readWindow(4000);
      check(original.pid===edgePid && await act(x=>x.actors()));
    },
    front:()=>timed(page.bringToFront(),budget(1000)),
    async window(ms){const v=await readWindow(ms);check(v.pid===edgePid&&v.hwnd===original.hwnd&&v.identity===original.identity);},
    async actors(){check(context.pages().length===1&&context.pages()[0]===page&&page.url()==="about:blank"&&await act(x=>x.actors()));},
    arm:k=>act((x,n)=>x.arm(n),k),mark:k=>act((x,n)=>x.mark(n),k),end:k=>act((x,n)=>x.end(n),k),
    partial:k=>act((x,n)=>x.snapshot(n),k),interval:()=>act(x=>x.interval()),
    down(ms){alive();return run(python,["-I","-B",DRIVER,title,"ArrowDown"],ms);},
    async launch(ms){alive();owned=await state("launch",null,ms);check(/^\d+:\d+:\d+$/.test(owned));},
    async cleanup(){closing=true;let failed=false,outside=null;
      if(w)try{outside=await act(x=>x.close());}catch{failed=true;}
      if(browser)try{await timed(browser.close(),2500);}catch{failed=true;}
      // The private Windows VM is discarded with the job, including a partially launched Narrator.
      // No process-by-name stop, keyboard cleanup or action on any pre-existing instance.
      if(failed)throw Error("cleanup");return outside;
    }
  };
}
module.exports={createHost,hosted};
