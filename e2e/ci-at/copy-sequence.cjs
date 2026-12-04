"use strict";
// Public vocabulary only. Never serialize source text, rejected substrings, hashes or clipboard generation numbers.
const vocab=new Map(Object.entries({
 support:"S",link:"L","menu item":"I","1 of 3":"P","change password":"D","sign out":"O",
 "copied last phrase to clipboard":"C","account menu":"A",menu:"M",button:"B",collapsed:"K",
 "2 of 3":"P2","3 of 3":"P3"
}));
const MAX=32, norm=s=>s.normalize("NFC").toLowerCase();
const field=s=>vocab.get(norm(s))??"?";
// Unknown runs carry neither their spelling nor their length. Never split unknown words into known substrings.
function project(s){
 const parts=[], put=t=>{if(parts.length<MAX)parts.push(t);else overflow=true;};
 let overflow=false;
 for(const part of s.split(/(\r\n|\r|\n|,)/u)){
   if(!part)continue;
   if(part===","){put(",");continue;}if(/^[\r\n]+$/u.test(part)){put("NL");continue;}
   const words=part.replace(/^ +| +$/g,"").split(/ +/u).filter(Boolean);
   for(let i=0;i<words.length;){
     let tag="?",width=1;
     for(let n=Math.min(5,words.length-i);n>0;n--){const t=field(words.slice(i,i+n).join(" "));if(t!=="?"){tag=t;width=n;break;}}
     if(tag!=="?"||parts.at(-1)!=="?")put(tag);
     i+=width;
   }
 }
 return {tokens:parts,whole:parts.length>0&&!overflow&&!parts.includes("?"),overflow};
}
const patterns=new Map();
for(const role of ["L","I"]){
 for(const base of [["S",",",role],[role,",","S"]]){
   patterns.set(base.join("|"),"name-role");patterns.set([...base,",","P"].join("|"),"name-role");
 }
}
patterns.set("S","name");
function form(p){
 if(!p.whole||p.overflow||p.tokens.includes("NL"))return null;
 const t=p.tokens.at(-1)===","?p.tokens.slice(0,-1):p.tokens;
 return patterns.get(t.join("|"))??null;
}
function liveForm(s){return typeof s==="string" && s.length<=512 ? form(project(s)):null;}
// The only new credited unit: one independently grounded non-item context line,
 // then the complete measured terminal announcement. Never interpret an opaque prefix.
const exactTerminal="Support, menu item, 1 of 3,";
function terminalUnit(raw,selected,ctx){
 if(typeof raw!=="string" || raw.length>128 || selected!==exactTerminal)return null;
 const parts=raw.split(/\r\n|\n/u);
 if(parts.length!==2 || parts[1]!==selected)return null;
 if(parts[0]==="My orders" && ctx?.heading===true)return "screen-heading";
 if(parts[0]==="Role: Student" && ctx?.role===true)return "menu-role";
 return null;
}
function createSequence(now=()=>performance.now()){
 const start=now(),entries=[],prior=[],generations=new Set();
 const key=require("node:crypto").randomBytes(32);
 const fingerprint=s=>require("node:crypto").createHmac("sha256",key).update(s,"utf16le").digest("hex");
 const ms=()=>Math.max(0,Math.min(150000,Math.floor(now()-start)));
 const data={entries,overflow:false,downReturnedMs:null,lastCopyStartMs:null};let base=null;
 function push(phase,c,identity,stop){
  if(entries.length>=MAX){data.overflow=true;return null;}
  const t=now(),pub=project(c.phrase),finger=fingerprint(c.phrase),first=prior.indexOf(finger),ordinal=entries.length;
  const changed=c.observed!==c.cleared&&!generations.has(c.observed)&&!generations.has(c.cleared);
  generations.add(c.cleared);generations.add(c.observed);
  // Comparison to unprojected content is transient. Two different redacted phrases must never be called equal.
  const row={ordinal,phase,ms:Math.min(150000,Math.max(0,Math.floor(t-start))),onTime:t<stop,identity,copyStartMs:data.lastCopyStartMs,
   freshGeneration:changed,firstEqual:first<0?ordinal:first,...pub};
  entries.push(row);prior.push(finger);return row;
 }
 return {data,down(){data.downReturnedMs=ms();},copy(){data.lastCopyStartMs=ms();},baseline(c,stop){if(base)throw Error("Duplicate baseline");base=c;push("baseline",c,"original-menu",stop);},
 sample(c,stop,selected,ctx){
  const originalFresh=typeof selected==="string" && liveForm(selected)!==null;
  if(!base||data.downReturnedMs===null)throw Error("Missing item baseline or Down return");
  const r=push("post-down",c,"original-focused-support",stop);
  if(r){
    r.copyStatus=/copied last phrase to clipboard/i.test(c.phrase);
    r.baselineContainedName=/support/i.test(norm(base.phrase));
    r.originalFreshMatch=originalFresh;
    r.unit="none";r.contextProof=null;

  }
  if(!r || !entries[0].onTime || entries[0].overflow || !r.onTime || !r.freshGeneration || r.firstEqual!==r.ordinal || !originalFresh ||
     /support/i.test(norm(base.phrase)) || /copied last phrase to clipboard/i.test(c.phrase))return false;
  // Only the first post-Down copy can precede all other post-Down observation commands.
  if(r.ordinal!==1 || r.overflow)return false;
  if(form(r)!==null && liveForm(selected)===form(r)){r.unit="whole";return true;}
  const ref=terminalUnit(c.phrase,selected,ctx);
  if(ref===null)return false;
  // Reject a target echoed or extended from any baseline line, even if the
  // baseline's fragments were distributed across boundaries.
  const old=base.phrase.normalize("NFC").toLowerCase();
  if(/support|menu item|1 of 3/.test(old) || old.split(/[\r\n]+/u).some(s=>s.trim()&&selected.toLowerCase().includes(s.trim())))return false;
  r.unit="terminal";r.contextProof=ref;return true;
 }};
}
module.exports={project,form,liveForm,createSequence,exactTerminal,terminalUnit};
