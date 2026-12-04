"use strict";
const fs=require("node:fs"),path=require("node:path");
const candidate="6e93aefcd0fb1d491648455bfc1d8eb1b3190aba";
const text=s=>typeof s==="string"&&s.trim()!==""&&s.length<=512;
const fold=s=>s.normalize("NFC").toLowerCase();
const has=(s,value)=>fold(s).includes(fold(value));
const counter=n=>Number.isInteger(n)&&n>0&&n<=0xffffffff;
function check(x){if(!x)throw Error("Receipt predicate failed");}
function row(r,app,locale,head,run){
  check(r.method==="D-FLEX-01/product-v1"&&r.source==="Microsoft Narrator / Copy last spoken phrase"&&r.candidate===candidate&&
    r.head===head&&r.run===run&&r.app===app&&r.locale===locale&&[r.edge,r.narrator,r.image].every(text));
  check(r.result==="passed"&&r.stage==="complete"&&[r.controlProof,r.skipTarget,r.prefixReturned,r.restored,r.collapsed].every(x=>x===true));
  check(Number.isInteger(r.anchorTabs)&&r.anchorTabs>=1&&r.anchorTabs<=32);
  const vi=locale==="vi",admin=app==="admin",account=vi?"Menu tài khoản":"Account menu",lang=vi?"Chọn ngôn ngữ":"Change language";
  const button=(line,label,other)=>has(line,label)&&/\bbutton\b/i.test(line)&&!has(line,other);
  const itemLabels=[vi?"Đổi mật khẩu":"Change password",vi?"Đăng xuất":"Sign out",...(admin?[]:[vi?"Hỗ trợ":"Support"])];
  check(itemLabels.includes(r.focusedItem));
  const expected=[
    ["skip","Tab",s=>/\blink\b/i.test(s)&&has(s,vi?(admin?"Chuyển tới nội dung chính":"Đến nội dung"):(admin?"Skip to main content":"Skip to content"))],
    ["landmark","D",s=>/landmark|navigation|banner|main/i.test(s)],
    ["heading","H",s=>/heading/i.test(s)&&has(s,vi?(admin?"Đơn hàng":"Đơn của tôi"):(admin?"Orders":"My orders"))],
    ...(admin?[["table","T",s=>/\btable\b/i.test(s)],["cell","TableRight",s=>/column|row/i.test(s)]]:[]),
    ["language-next","Tab",s=>button(s,lang,account)],["account-next","Tab",s=>button(s,account,lang)],
    ["language-back","ShiftTab",s=>button(s,lang,account)],["account-return","Tab",s=>button(s,account,lang)],
    ["open","Enter",s=>has(s,account)&&/(?:^|,)\s*menu(?:,|$)/i.test(s)&&!/\bcollapsed\b/i.test(s)],
    ["item","ArrowDown",s=>text(r.focusedItem)&&has(s,r.focusedItem)&&/menu item|Đổi mật khẩu|Đăng xuất|Change password|Log out|Sign out/i.test(s)],
    ["close","Escape",s=>button(s,account,lang)&&/\bcollapsed\b/i.test(s)]
  ];
  check(Array.isArray(r.steps)&&r.steps.length===expected.length&&!r.diagnosticEscape);
  const used=new Set();
  expected.forEach(([id,key,matches],i)=>{
    const s=r.steps[i];check(s.id===id&&s.key===key&&text(s.speech)&&!/[\r\n]/.test(s.speech)&&matches(s.speech));
    for(const n of [s.before,s.cleared,s.observed]){check(counter(n)&&!used.has(n));used.add(n);}
  });
  const a=r.traces.ArrowDown,e=r.traces.Escape;
  for(const t of [a,e]){
    check(t.uninterrupted===true&&t.windowCount===1&&t.duplicate===false&&t.sampleOverflow===false&&t.focusOverflow===false);
    for(const ev of [t.window,t.menu])check(ev.trusted===true&&ev.repeat===false&&ev.modified===false);
    check(t.samples?.[0]?.at==="pre-key"&&t.window.target===t.samples[0].focus&&t.menu.target===t.window.target);
  }
  check(a.end.same===true&&a.end.visible===true&&a.end.linked===true&&a.end.expanded===true&&
    a.end.itemOverflow===false&&Number.isInteger(a.end.focus)&&a.end.focus>=0&&a.end.focus<a.end.itemCount&&a.end.focus!==a.window.target);
  check(e.window.target===a.end.focus&&e.end.same===true&&e.end.focus==="trigger"&&e.end.expanded===false&&e.end.visible===false);
}
function verify(dir,head,run){
  check(/^[a-f0-9]{40}$/.test(head)&&/^\d+$/.test(run));
  const names=["listeners","admin-en","admin-vi","learner-en","learner-vi"];
  check(JSON.stringify(fs.readdirSync(dir).sort())===JSON.stringify(names.map(n=>n+".json").sort()));
  const read=n=>{const p=path.join(dir,n+".json"),stat=fs.lstatSync(p);check(stat.isFile()&&stat.size<=131072);return JSON.parse(fs.readFileSync(p,"utf8"));};
  const l=read("listeners");check(l.candidate===candidate&&l.loopbackOnly===true&&Array.isArray(l.sockets)&&
    [3000,3001,8080].every(p=>l.sockets.some(s=>s.LocalPort===p))&&l.sockets.every(s=>[3000,3001,8080].includes(s.LocalPort)&&["127.0.0.1","::1"].includes(s.LocalAddress)));
  for(const name of names.slice(1)){const [app,locale]=name.split("-");row(read(name),app,locale,head,run);}
}
module.exports={row,verify};
if(require.main===module){try{verify(path.join(__dirname,"receipts"),process.env.GITHUB_SHA,process.env.GITHUB_RUN_ID);
 console.log("FLEX-01: listener and four complete ordinary product receipts verified");}
 catch{console.error("Missing, incomplete, stale or inconsistent FLEX-01 product evidence");process.exitCode=1;}}
