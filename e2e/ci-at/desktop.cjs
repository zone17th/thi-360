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
   const dir = path.join(__dirname, "receipts");
   const options = { encoding: "utf8", timeout: 12000, stdio: ["ignore", "pipe", "pipe"] };
   const input = action => {
     const started = Date.now();
     try {
       return execFileSync("python", ["-I", "-B", path.join(__dirname, "narrator-keys.py"), title, action], options);
     } catch (error) {
       const elapsedMs = Date.now() - started;
       const failure = error.code === "ETIMEDOUT" ? "timeout" : error.code === "ENOENT" ? "not-found" : "failed";
       let interpreterAfterFailure = "started";
       try {
         // A fresh interpreter startup checks availability without repeating a keyboard gesture.
         execFileSync("python", ["-I", "-B", "-c", "pass"], options);
       } catch (probeError) {
         interpreterAfterFailure = probeError.code === "ETIMEDOUT" ? "timeout" : "failed";
       }
       fs.mkdirSync(dir, { recursive: true });
       fs.writeFileSync(path.join(dir, "station-failure.json"),
         JSON.stringify({ action, failure, elapsedMs, interpreterAfterFailure }, null, 2));
       throw Error("Station helper " + action + ": " + failure + "; interpreter afterward: " + interpreterAfterFailure);
     }
   };
   input("Tab");
   await p.waitForFunction(()=>document.activeElement.tagName==="BUTTON");
   await new Promise(r=>setTimeout(r,900));
   const speech=input("CopyLastSpeech").trim();
   if(!speech.toLowerCase().includes(token.toLowerCase()))throw Error("No matching live Narrator phrase from random station probe");
   fs.mkdirSync(dir,{recursive:true});
   fs.writeFileSync(path.join(dir,"station.json"),JSON.stringify({runner:process.env.ImageVersion,screenReader:"Microsoft Narrator",narratorVersion:process.env.UIBASE_NARRATOR_VERSION,edge:browser.version(),source:"Narrator + Ctrl + X",gesture:"Tab",speech},null,2));
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
