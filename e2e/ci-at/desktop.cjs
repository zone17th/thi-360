const { chromium } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs"), path=require("node:path");
class StationNonceMismatch extends Error {}
(async () => {
 if(process.env.RUNNER_ENVIRONMENT!=="github-hosted" || process.env.GITHUB_REPOSITORY!=="zone17th/thi-360")throw Error("Hosted AT runner only");
 const browser=await chromium.launch({channel:"msedge",headless:false,args:["--force-renderer-accessibility"]});
 try {
   const p=await browser.newPage(), title="UNI-3017 AT station", token="Station "+randomUUID().slice(0,8);
   await p.setContent("<title>"+title+"</title><button>"+token+"</button>");
   await p.bringToFront();
   const dir = path.join(__dirname, "receipts");
   const options = { encoding: "utf8", timeout: 12000, stdio: ["ignore", "pipe", "pipe"] };
   const input = (action, timeout = options.timeout) => {
     const started = Date.now();
     try {
       return execFileSync("python", ["-I", "-B", path.join(__dirname, "narrator-keys.py"), title, action], { ...options, timeout });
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
   const sequence = ["Tab", "Narrator + NumPad5 (Read item)", "Narrator + Ctrl + X (Copy last spoken phrase)"];
   input("Tab");
   const hasTargetFocus = () => document.hasFocus() && document.activeElement === document.querySelector("button");
   await p.waitForFunction(hasTargetFocus);
   const started = performance.now(), deadline = started + 900 + options.timeout;
   const remaining = () => Math.min(options.timeout, Math.floor(deadline - performance.now()));
   let readIssued = false, copyIssued = false, speech = "";
   let focused = await p.evaluate(hasTargetFocus);
   const readBudget = remaining();
   if (focused && readBudget > 0) {
     readIssued = true;
     input("ReadStationItem", readBudget);
     await new Promise(r => setTimeout(r, Math.max(0, Math.min(900, deadline - performance.now()))));
     focused = await p.evaluate(hasTargetFocus);
     const copyBudget = remaining();
     if (focused && copyBudget > 0) {
       copyIssued = true;
       speech = input("CopyLastSpeech", copyBudget).trim();
       focused = await p.evaluate(hasTargetFocus);
     }
   }
   const observedAt = performance.now();
   const labels = speech.match(/\bstation [0-9a-f]{8}\b/gi) ?? [];
   const current = labels.some(label => label.toLowerCase() === token.toLowerCase());
   fs.mkdirSync(dir,{recursive:true});
   if (!current || !focused || observedAt >= deadline) {
     const fragments = speech.match(/\b(?:copied last phrase to clipboard|station [0-9a-f]{8}|button|scan mode on|scan mode off|scan)\b/gi) ?? [];
     const failure = observedAt >= deadline ? "deadline" : !focused ? "focus-lost" : "nonce-mismatch";
     fs.writeFileSync(path.join(dir, "station-failure.json"), JSON.stringify({
       action: copyIssued ? "CopyLastSpeech" : readIssued ? "ReadStationItem" : "focus-check", failure, expectedLabel: token, focused, elapsedMs: Math.round(observedAt - started),
       readIssued, copyIssued, recognizedSpeech: fragments.slice(0, 8), nonempty: speech.length > 0,
     }, null, 2));
     if (failure === "nonce-mismatch") throw new StationNonceMismatch("Station speech check failed: nonce-mismatch");
     throw Error("Station speech check failed: " + failure);
   }
   fs.writeFileSync(path.join(dir,"station.json"),JSON.stringify({runner:process.env.ImageVersion,screenReader:"Microsoft Narrator",narratorVersion:process.env.UIBASE_NARRATOR_VERSION,edge:browser.version(),source:"Narrator + Ctrl + X",calibration:"UIBASE-AT-02 on-demand",sequence,expectedLabel:token,focused,elapsedMs:Math.floor(observedAt-started),speech},null,2));
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message);process.exitCode=e instanceof StationNonceMismatch ? 42 : 1});
