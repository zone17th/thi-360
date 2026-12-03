const { chromium } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs"), path=require("node:path");
(async () => {
 if(process.env.RUNNER_ENVIRONMENT!=="github-hosted" || process.env.GITHUB_REPOSITORY!=="zone17th/thi-360")throw Error("Hosted AT runner only");
 const browser=await chromium.launch({channel:"msedge",headless:false,args:["--force-renderer-accessibility"]});
 try {
   const p=await browser.newPage(), title="UNI-3017 AT station", token="Station "+randomUUID().slice(0,8);
   await p.setContent("<title>"+title+"</title><button>"+token+"</button>");
   await p.bringToFront();
   const input=(action)=>execFileSync("python",["-I","-B",path.join(__dirname,"narrator-keys.py"),title,action],{encoding:"utf8",timeout:12000});
   input("Tab");
   await p.waitForFunction(()=>document.activeElement.tagName==="BUTTON");
   await new Promise(r=>setTimeout(r,900));
   const speech=input("CopyLastSpeech").trim();
   if(!speech.toLowerCase().includes(token.toLowerCase()))throw Error("No matching live Narrator phrase from random station probe");
   const dir=path.join(__dirname,"receipts");fs.mkdirSync(dir,{recursive:true});
   fs.writeFileSync(path.join(dir,"station.json"),JSON.stringify({runner:process.env.ImageVersion,screenReader:"Microsoft Narrator",narratorVersion:process.env.UIBASE_NARRATOR_VERSION,edge:browser.version(),source:"Narrator + Ctrl + X",gesture:"Tab",speech},null,2));
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
