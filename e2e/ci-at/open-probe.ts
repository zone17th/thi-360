// One bounded observation per open baseline. No titles, subprocess output or clipboard text leave this probe.
type Phase = "page"|"title"|"focus"|"admission"|"helper"|"parse";
const refusals:Record<string,string> = {
  "Hosted AT desktop only":"host", "Missing test title":"title", "Cannot identify desktop process":"process",
  "No interactive session":"session", "Unexpected Narrator session or foreground Edge window":"foreground",
  "Could not clear AT clipboard":"clipboard-open", "Could not clear clipboard":"clipboard-clear",
  "Clipboard generation unavailable":"clipboard-generation", "No fresh Narrator clipboard receipt":"no-fresh-copy",
};
function category(phase:Phase, failure:unknown) {
  if(phase!=="helper")return phase==="parse"?"invalid-receipt":"guard-or-page";
  const e=failure as {code?:unknown;stderr?:unknown};
  if(e?.code==="ETIMEDOUT")return "helper-timeout";
  if(e?.code==="ENOENT")return "helper-not-found";
  const msg=e?.stderr;
  if(typeof msg==="string" && msg.length<=96 && Object.hasOwn(refusals,msg.trim()))return refusals[msg.trim()]!;
  return "helper-failed";
}
export function openProbe(deadline:number,now=()=>performance.now()){
  const start=now(),ms=(n:number)=>Math.max(0,Math.min(150000,Math.floor(n)));
  const data={phase:"page" as Phase,outcome:"started",failure:null as string|null,
    remainingStartMs:ms(deadline-start),budgetMs:null as number|null,elapsedMs:null as number|null,helperElapsedMs:null as number|null};
  let spawnAt:number|undefined;
  function endHelper(){if(spawnAt!==undefined && data.helperElapsedMs===null)data.helperElapsedMs=ms(now()-spawnAt);}
  return {data,at(p:Phase){endHelper();data.phase=p;},helper(budget:number){data.phase="helper";data.budgetMs=budget;spawnAt=now();},
    fail(error:unknown){endHelper();data.failure=category(data.phase,error);data.outcome="failed";data.elapsedMs=ms(now()-start);},
    finish(){data.outcome="captured";data.elapsedMs=ms(now()-start);}};
}
export type OpenProbe=ReturnType<typeof openProbe>;
