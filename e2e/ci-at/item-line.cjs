"use strict";
// Exact spoken forms for the pinned English learner orders fixture, not a substring classifier.
const options=["Support","Change password","Sign out"];
function form(raw,index=0){
  if(typeof raw!=="string" || raw.length>512 || /[\x00-\x1f\x7f\u0085\u2028\u2029]/u.test(raw))return null;
  const line=raw.normalize("NFC").toLowerCase().trim().replace(/ +/g," ").replace(/,$/,"");
  const name=options[index]?.toLowerCase();
  if(line===name)return "name";
  for(const role of index<2?["link","menu item"]:["menu item"]){
    if(line===name+", "+role || line===name+", "+role+", "+(index+1)+" of 3")return "name-role";
  }
  return null;
}
function classify(before,after){
  if(/copied last phrase to clipboard/i.test(after.phrase))return "stale-status";
  if(before.observed===after.observed || before.cleared===after.cleared)return "stale-status";
  const kind=form(after.phrase);
  if(kind && (/support/i.test(before.phrase.normalize("NFC")) || before.phrase.split(/[\r\n]+/).some(s=>s.trim() && after.phrase.toLowerCase().includes(s.trim().toLowerCase()))))return "stale-status";
  if(kind)return kind;
  return [1,2].some(i=>form(after.phrase,i))?"different-option":"unclassified";
}
module.exports={form,classify};
