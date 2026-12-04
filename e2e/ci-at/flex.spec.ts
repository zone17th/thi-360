import { expect, test, type Locator, type Page, type JSHandle } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ADMIN_URL, WEB_URL, loginAdmin } from "../tests/helpers/editor-qa";
import { observeMenu } from "./menu-witness";
import { bound as contextBound, publicLine } from "./context-proof.cjs";
import { copied, newUtterance, buttonSpeech, fold } from "./flex-speech";

import { createSequence, liveForm } from "./copy-sequence.cjs";
import { classify } from "./item-line.cjs";
import { openProbe, type OpenProbe } from "./open-probe";

const dir = path.dirname(fileURLToPath(import.meta.url));
const candidate = "76011d05e64629e1c01c6c2c63467134631b9965";
type Command = "Tab"|"ShiftTab"|"Enter"|"Home"|"H"|"D"|"T"|"TableRight"|"ArrowDown"|"Escape"|"PassKeys"|"CopyProductSpeech";
type Step = { id:string; key:Command; speech:string; before:number; cleared:number; observed:number };
type Trace = ReturnType<ReturnType<typeof observeMenu>["end"]>;
const contains = (s:string) => (line:string) => fold(line).includes(fold(s));

for (const locale of ["vi","en"] as const) for (const app of ["learner","admin"] as const) {
  test(`FLEX-01 Narrator ${app} orders / ${locale}`, async ({page:reading,context,browser}, info) => {
    const admin = app === "admin", vi = locale === "vi";
    const origin = new URL(admin ? ADMIN_URL : WEB_URL).origin;
    const orders = admin ? "/orders" : "/account/orders";
    const account = vi ? "Menu tài khoản" : "Account menu", language = vi ? "Chọn ngôn ngữ" : "Change language";
    const live = process.env.UIBASE_NARRATOR_VERSION;
    if (!live || process.env.CANDIDATE !== candidate || !/^[0-9a-f]{40}$/.test(process.env.GITHUB_SHA ?? "") ||
        !/^\d+$/.test(process.env.GITHUB_RUN_ID ?? "")) throw Error("Missing hosted provenance");
    const setup=contextBound(path.join(dir,"receipts"),process.env.GITHUB_SHA!,process.env.GITHUB_RUN_ID!);
    if(setup.r.narrator!==live || setup.r.image!==process.env.ImageVersion || setup.r.setting.narratorStart!==process.env.UIBASE_NARRATOR_START ||
      setup.r.setting.narratorPid!==Number(process.env.UIBASE_NARRATOR_PID))throw Error("Qualified station changed");
    const steps:Step[] = [], traces: Partial<Record<"ArrowDown"|"Escape",Trace>> = {};
    const neutralContext={heading:false,role:false};
    const seq=createSequence(()=>performance.now());
    const r = {setupSha256:setup.digest,contextAnchors:neutralContext,itemSequence:seq.data,method:"D-FLEX-01/learner-en-context-v1",candidate,head:process.env.GITHUB_SHA,run:process.env.GITHUB_RUN_ID,
      app,locale,edge:browser.version(),narrator:live,image:process.env.ImageVersion,source:"Microsoft Narrator / Copy last spoken phrase",
      itemBinding:null as null|{index:number;count:number;original:boolean;accessibleName:string;href:string},
      itemSpeech:{samples:0,seen:[] as string[],terminal:"unreached"},openBaseline:null as OpenProbe["data"]|null,result:"incomplete",stage:"login",steps,traces,anchorTabs:0,controlProof:false,skipTarget:false,
      prefixReturned:false,focusedItem:"",restored:false,collapsed:false};
    let page = reading, observer:JSHandle<ReturnType<typeof observeMenu>>|undefined;
    const deadline = performance.now()+info.timeout-5000;
    const safe = () => !page.isClosed() && info.status==="passed" && new URL(page.url()).origin===origin &&
      new URL(page.url()).pathname===orders;
    async function native(key:Command, stop=deadline, guard?:()=>Promise<void>, probe?:OpenProbe){
      probe?.at("page");
      if(!safe()) throw Error("Product page unavailable");
      probe?.at("title");const title=await page.title();
      probe?.at("focus");
      if(!title || !safe() || !(await page.evaluate(()=>document.hasFocus() && !document.hidden))) throw Error("Product focus unavailable");
      await guard?.();
      probe?.at("admission");const ms=Math.min(12000,Math.floor(Math.min(stop,deadline)-performance.now()));
      if(ms<1 || !safe())throw Error("Input deadline");
      probe?.helper(ms);
      return execFileSync("python",["-I","-B",path.join(dir,"narrator-keys.py"),title,key],
        {encoding:"utf8",timeout:ms,stdio:["ignore","pipe","pipe"]});
    }
    async function act(id:string,key:Command,match:(s:string)=>boolean,prepare?:()=>Promise<void>, guard?:()=>Promise<void>, bound?:()=>Promise<void>, baseGuard?:()=>Promise<void>){
      r.stage=id+":baseline";
      const probe=id==="open"?openProbe(deadline):undefined;
      if(probe)r.openBaseline=probe.data;
      const before=await (async()=>{
        try {
          await baseGuard?.();if(bound)seq.copy();
          const raw=await native("CopyProductSpeech",deadline,undefined,probe);
          probe?.at("parse");const value=copied(raw);probe?.finish();await baseGuard?.();if(bound)seq.baseline(value,deadline);return value;
        } catch(error){probe?.fail(error);throw error;}
      })();
      await prepare?.();
      r.stage=id+":input"; await native(key,deadline,guard);if(bound)seq.down();
      r.stage=id+":speech"; const stop=Math.min(deadline,performance.now()+8000);
      await new Promise(resolve=>setTimeout(resolve,900));
      while(performance.now()<stop){
        const probe=bound?openProbe(stop):undefined;
        let after;
        try{
          if(bound)await bound();
          if(bound)seq.copy();const raw=await native("CopyProductSpeech",stop,undefined,probe);
          probe?.at("parse");after=copied(raw);
          if(bound)await bound();
        }catch(error){
          if(probe){
            probe.fail(error);
            if(r.itemSpeech.terminal!=="identity-fault")r.itemSpeech.terminal=probe.data.phase==="admission"&&performance.now()>=stop?"deadline":probe.data.failure??"copy-failed";
          }
          throw error;
        }
        let speech=newUtterance(before,after,match);
        if(bound){
          const accepted=seq.sample(after,stop,speech,neutralContext);
          const kind=(accepted&&speech?liveForm(speech):liveForm(after.phrase))??classify(before,after);
          r.itemSpeech.samples=Math.min(32,r.itemSpeech.samples+1);
          const exact=kind==="name"||kind==="name-role";
          const tag=exact&&!speech?"stale-status":kind;
          if(!r.itemSpeech.seen.includes(tag))r.itemSpeech.seen.push(tag);
          if(!accepted)speech=undefined;
        }
        if(performance.now()>=stop)break;
        if(speech){if(!publicLine(id,speech))throw Error("Nonpublic speech form");if(bound)r.itemSpeech.terminal="accepted";steps.push({id,key,speech,before:before.observed,cleared:after.cleared,observed:after.observed});return;}
        if(bound)break; // one post-Down copy
        await new Promise(resolve=>setTimeout(resolve,150));
      }
      if(bound)r.itemSpeech.terminal=performance.now()>=stop?"deadline":"first-copy-ineligible";throw Error("No fresh matching Narrator speech: "+id);
    }
    async function visit(p:Page){
      await p.goto(origin+orders);
      await expect(p.locator("html")).toHaveAttribute("lang",locale);
      await expect(p.getByRole("main").getByRole("heading",{level:1})).toBeVisible();
      await p.bringToFront();
    }
    async function control(id:string,key:"Tab"|"ShiftTab",target:Locator,label:string,other:string){
      await act(id,key,buttonSpeech(label,other));r.stage=id+":focus";await expect(target).toBeFocused();
    }
    async function finish(key:"ArrowDown"|"Escape"){
      if(!observer)throw Error("No menu observer");
      const t=await observer.evaluate(w=>w.end());traces[key]=t;
      const event=t.window;
      if(!t.uninterrupted || t.windowCount!==1 || t.duplicate || t.focusOverflow || t.sampleOverflow || !event ||
        !t.menu || !event.trusted || !t.menu.trusted || event.modified || event.repeat ||
        (event.target!=="menu" && typeof event.target!=="number"))throw Error("Expected a single unmodified product key");
      return t;
    }
    const phase:{active:"ArrowDown"|"Escape"|null}={active:null};
    try{
      if(admin)await loginAdmin(context,locale);
      else {
        const response=await context.request.post(origin+"/api/v1/auth/login",{headers:{origin},data:{
          identifier:"student01",password:process.env.THI360_DEV_PASSWORD??"Thi360@dev"}});
        expect(response.status()).toBe(200);
      }
      await context.addCookies([{name:"thi360_locale",value:locale,url:origin}]);
      r.stage="reading-page";await visit(page);
      const targetId=admin?"main":"student-work", skip=page.locator('a[href="#'+targetId+'"]').first();
      const skipLabel=(await skip.innerText()).trim();expect(skipLabel).toBeTruthy();
      await act("skip","Tab",line=>contains(skipLabel)(line)&&/\blink\b/i.test(line));
      await expect(skip).toBeFocused();await native("Enter");
      await expect(page.locator(":target")).toHaveAttribute("id",targetId);r.skipTarget=true;
      await native("Home");await act("landmark","D",line=>/landmark|banner|navigation|main/i.test(line));
      const heading=(await page.getByRole("main").getByRole("heading",{level:1}).innerText()).trim();expect(heading).toBeTruthy();
      await native("Home");await act("heading","H",line=>contains(heading)(line)&&/heading/i.test(line));
      if(admin){await native("Home");await act("table","T",line=>/\btable\b/i.test(line));
        await act("cell","TableRight",line=>/column|row/i.test(line));}

      // Independent start of the keyboard pass. Reach the header by native Tab only.
      r.stage="keyboard-page";page=await context.newPage();await reading.close();await visit(page);
      const orderHeading=page.getByRole("main").getByRole("heading",{level:1,name:"My orders",exact:true});
      neutralContext.heading=heading==="My orders"&&await orderHeading.count()===1&&await orderHeading.isVisible()&&
        await orderHeading.innerText()==="My orders";
      const header=page.getByRole("banner"), theme=header.getByRole("button",{name:vi?/^Chuyển sang chế độ/:/^Switch to .* mode$/});
      const lang=header.getByRole("button",{name:language,exact:true}), trigger=header.getByRole("button",{name:account,exact:true});
      await expect(theme).toBeVisible();r.stage="tab-to-theme";
      for(;r.anchorTabs<32;){await native("Tab");r.anchorTabs++;if(await theme.evaluate(el=>el===document.activeElement))break;}
      await expect(theme).toBeFocused();
      await control("language-next","Tab",lang,language,account);
      await control("account-next","Tab",trigger,account,language);
      await control("language-back","ShiftTab",lang,language,account);
      await control("account-return","Tab",trigger,account,language);r.controlProof=true;
      const original=await trigger.elementHandle(), href=page.url();
      r.stage="original-trigger";
      expect(await original.evaluate(el=>el.isConnected&&document.activeElement===el)).toBe(true);
      await act("open","Enter",line=>contains(account)(line)&&/(?:^|,)\s*menu(?:,|$)/i.test(line)&&!/\bcollapsed\b/i.test(line));
      r.stage="linked-menu";const menu=page.getByRole("menu");await expect(menu).toBeVisible();
      if(app!=="learner" || locale!=="en")throw Error("Unexpected item fixture");
      const named=menu.getByRole("menuitem",{name:"Support",exact:true});
      if(await named.count()!==1)throw Error("Expected unique accessible Support item");
      const roleContext=menu.getByText("Role: Student",{exact:true});
      neutralContext.role=await roleContext.count()===1 && await roleContext.isVisible() &&
        await roleContext.evaluate(el=>!el.closest('[role="menuitem"],button,a,input,[contenteditable]') && el.textContent==="Role: Student");
      const target=await named.elementHandle();
      const popup=await menu.elementHandle();
      observer=await page.evaluateHandle(observeMenu,{button:original,popup,url:href,target});
      const w=observer;
      const begin=await w.evaluate(x=>x.state());
      const allowed=(s:typeof begin)=>s.same&&s.linked&&s.visible&&s.expanded&&!s.itemOverflow&&
        (s.focus==="menu"||typeof s.focus==="number");
      expect(allowed(begin)&&begin.focus==="menu"&&begin.itemCount===3).toBe(true);
      async function checkTarget(focused:boolean){
        try{
          const sameName=await named.evaluateAll((els,node)=>els.length===1&&els[0]===node,target);
          if(!sameName || !await w.evaluate((x,f)=>x.bound(f),focused))throw Error("Support item identity unavailable");
        }catch(error){r.itemSpeech.terminal="identity-fault";throw error;}
      }
      await checkTarget(false);
      // No speech-copy or other key may intervene between the supported prefix and the one ordinary Down.
      await act("item","ArrowDown",line=>liveForm(line)!==null,async()=>{
        r.stage="pass-to-application";const pre=await w.evaluate(x=>x.state());
        expect(allowed(pre)&&pre.focus===begin.focus).toBe(true);
        await native("PassKeys");r.prefixReturned=true;
        const preDown=await w.evaluate(x=>x.arm("ArrowDown"));phase.active="ArrowDown";
        expect(allowed(preDown)&&preDown.focus===begin.focus).toBe(true);
      },async()=>{
        await checkTarget(false);const st=await w.evaluate(x=>x.state());expect(allowed(st)&&st.focus===begin.focus).toBe(true);
      },()=>checkTarget(true),async()=>{await checkTarget(false);expect((await w.evaluate(x=>x.state())).focus).toBe("menu");});
      r.stage="item-focus";const item=menu.getByRole("menuitem").and(page.locator(":focus"));
      await expect(item).toHaveCount(1);
      const name=(await item.innerText()).trim();expect(name).toBeTruthy();
      await checkTarget(true);expect(name).toBe("Support");expect(liveForm(steps[steps.length-1]!.speech)).not.toBeNull();
      const arrow=await finish("ArrowDown");phase.active=null;
      expect(arrow.window?.target).toBe(begin.focus);
      expect(allowed(arrow.end)&&typeof arrow.end.focus==="number"&&arrow.end.focus!==begin.focus).toBe(true);
      expect(arrow.transitions).toEqual([0]);expect(arrow.end.focus).toBe(0);
      r.itemBinding={index:0,count:3,original:true,accessibleName:"Support",href:"/#support"};
      r.focusedItem=name;
      await act("close","Escape",line=>buttonSpeech(account,language)(line)&&/\bcollapsed\b/i.test(line),async()=>{
        await checkTarget(true);const st=await w.evaluate(x=>x.arm("Escape"));phase.active="Escape";
        expect(allowed(st)&&st.focus===arrow.end.focus).toBe(true);
      },async()=>{
        await checkTarget(true);const st=await w.evaluate(x=>x.state());expect(allowed(st)&&st.focus===arrow.end.focus).toBe(true);
      });
      r.stage="restored";await expect(trigger).toBeFocused();await expect(trigger).toHaveAttribute("aria-expanded","false");
      expect(await original.evaluate(el=>el.isConnected&&el===document.activeElement&&el.getAttribute("aria-expanded")==="false")).toBe(true);
      const esc=await finish("Escape");phase.active=null;
      expect(esc.window?.target).toBe(arrow.end.focus);
      expect(esc.end.same&&!esc.end.expanded&&!esc.end.visible&&esc.end.focus==="trigger").toBe(true);
      r.restored=r.collapsed=true;r.stage="complete";r.result="passed";
    } finally {
      const unfinished=phase.active;
      if(unfinished&&observer&&!traces[unfinished]){try{traces[unfinished]=await observer.evaluate(w=>w.end());}catch{/* unavailable */}}
      if(observer)await observer.evaluate(w=>w.close()).catch(()=>{});
      const out=path.join(dir,"receipts",app+"-"+locale+".json");
      await mkdir(path.dirname(out),{recursive:true});await writeFile(out+".tmp",JSON.stringify(r,null,2));await rename(out+".tmp",out);
    }
  });
}
