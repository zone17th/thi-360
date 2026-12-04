"use strict";
const {liveForm:form,project,exactTerminal}=require("./copy-sequence.cjs");
const candidate="76011d05e64629e1c01c6c2c63467134631b9965";
const text=s=>typeof s==="string"&&s.trim()!==""&&s.length<=512;
const fold=s=>s.normalize("NFC").toLowerCase();
const has=(s,value)=>fold(s).includes(fold(value));
const counter=n=>Number.isInteger(n)&&n>0&&n<=0xffffffff;
function check(x){if(!x)throw Error("Receipt predicate failed");}
function row(r,app,locale,head,run){
  check(app==="learner"&&locale==="en"&&r.method==="D-FLEX-01/learner-en-terminal-v4"&&r.source==="Microsoft Narrator / Copy last spoken phrase"&&r.candidate===candidate&&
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
    ["item","ArrowDown",s=>form(s)!==null],
    ["close","Escape",s=>button(s,account,lang)&&/\bcollapsed\b/i.test(s)]
  ];
  check(Array.isArray(r.steps)&&r.steps.length===expected.length&&!r.diagnosticEscape);
  const used=new Set();
  expected.forEach(([id,key,matches],i)=>{
    const s=r.steps[i];check(s.id===id&&s.key===key&&text(s.speech)&&!/[\r\n]/.test(s.speech)&&matches(s.speech));
    for(const n of [s.before,s.cleared,s.observed]){check(counter(n)&&!used.has(n));used.add(n);}
  });
  const b=r.itemBinding;
  check(r.focusedItem==="Support"&&b?.index===0&&b.count===3&&b.original===true&&b.accessibleName==="Support"&&b.href==="/#support");
  const a=r.traces.ArrowDown,e=r.traces.Escape;
  check(a.window?.target==="menu"&&a.end.focus===0&&a.end.itemCount===3&&JSON.stringify(a.transitions)==="[0]");
  const seq=r.itemSequence, item=r.steps.find(s=>s.id==="item");
  check(seq?.overflow===false && seq.entries?.length===2);
  const [base,post]=seq.entries;
  const time=n=>Number.isInteger(n)&&n>=0&&n<=150000;
  for(const [i,x] of seq.entries.entries())check(x.ordinal===i && x.onTime===true && x.freshGeneration===true && x.firstEqual===i &&
    time(x.copyStartMs)&&time(x.ms)&&x.copyStartMs<=x.ms && Array.isArray(x.tokens)&&x.tokens.length<=32 && x.whole===(x.tokens.length>0&&!x.overflow&&!x.tokens.includes("?")) &&
    x.tokens.every(v=>["S","L","I","P","P2","P3","D","O","C","A","M","B","K",",","NL","?"].includes(v)));
  check(base.overflow===false&&base.phase==="baseline"&&base.identity==="original-menu"&&post.phase==="post-down"&&post.identity==="original-focused-support"&&
    time(seq.downReturnedMs)&&base.ms<=seq.downReturnedMs&&seq.downReturnedMs<=post.copyStartMs&&
    seq.lastCopyStartMs===post.copyStartMs&&post.copyStatus===false&&post.baselineContainedName===false&&post.originalFreshMatch===true&&post.overflow===false&&!base.tokens.includes("S"));
  const itemTokens=project(item.speech).tokens;
  check(typeof r.contextAnchors?.heading==="boolean" && typeof r.contextAnchors.role==="boolean");
  if(post.unit==="whole"){
    check(post.whole===true&&post.contextProof===null&&JSON.stringify(post.tokens)===JSON.stringify(itemTokens));
  }else {
    check(post.unit==="terminal" && post.whole===false && ["screen-heading","menu-role"].includes(post.contextProof) &&
      r.contextAnchors[post.contextProof==="screen-heading"?"heading":"role"]===true && item.speech===exactTerminal && JSON.stringify(post.tokens)===JSON.stringify(["?","NL",...itemTokens]) &&
      !base.tokens.some(t=>["S","I","P"].includes(t)));
  }
  const diag=r.itemSpeech, tags=["name","name-role","different-option","stale-status","unclassified"];
  check(diag?.terminal==="accepted" && Number.isInteger(diag.samples) && diag.samples===1 &&
    Array.isArray(diag.seen) && diag.seen.length<=tags.length && new Set(diag.seen).size===diag.seen.length &&
    diag.seen.every(v=>tags.includes(v)) && diag.seen.includes(form(r.steps.find(s=>s.id==="item").speech)));
  for(const t of [a,e]){
    check(t.uninterrupted===true&&t.windowCount===1&&t.duplicate===false&&t.sampleOverflow===false&&t.focusOverflow===false);
    for(const ev of [t.window,t.menu])check(ev.trusted===true&&ev.repeat===false&&ev.modified===false);
    check(t.samples?.[0]?.at==="pre-key"&&t.window.target===t.samples[0].focus&&t.menu.target===t.window.target);
  }
  check(a.end.same===true&&a.end.visible===true&&a.end.linked===true&&a.end.expanded===true&&
    a.end.itemOverflow===false&&Number.isInteger(a.end.focus)&&a.end.focus>=0&&a.end.focus<a.end.itemCount&&a.end.focus!==a.window.target);
  check(e.window.target===a.end.focus&&e.end.same===true&&e.end.focus==="trigger"&&e.end.expanded===false&&e.end.visible===false);
}
module.exports={row};
