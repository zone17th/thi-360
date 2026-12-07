import { expect,type BrowserContext,type APIRequestContext,type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { WEB_URL } from "../tests/helpers/mail";
import { findEntitlementId, startAttemptToInProgress, submitAndWaitScored } from "../tests/helpers/scored-attempt";

export async function linkedAndScore(page:Page,staff:BrowserContext,desk:string,headers:Record<string,string>,id:string,examCode:string){
  const own=page.context().request, root=WEB_URL+"/api/v1/me/support/tickets/";
  async function get(api:APIRequestContext,url:string){const r=await api.get(url);expect(r.status()).toBe(200);return r.json();}
  const queue=process.env.THI360_OPERATIONS_INTAKE_QUEUE_ID; expect(queue).toMatch(/^[a-f0-9-]{36}$/);
  const before=await get(staff.request,desk);expect(before.queueId).toBe(queue);
  if(before.ticket.state==="NEW"){
    const assign=await staff.request.post(desk+"/assignments",{headers,data:{expectedVersion:before.version}});
    expect(assign.status()).toBe(200);
  }
  const active=await get(staff.request,desk); expect(active.ticket.state).toBe("IN_PROGRESS");
  const publicText="Public conclusion "+randomUUID(), internal="Internal rationale "+randomUUID();
  const close=await staff.request.post(desk+"/closure",{headers,data:{expectedVersion:active.version,conclusion:internal,publicResponse:publicText}});
  expect(close.status()).toBe(200);
  const old=await get(own,root+id), oldRows=await get(own,root+id+"/messages");expect(old.state).toBe("RESOLVED");
  expect(oldRows.items.filter((m:{text:string})=>m.text===publicText)).toHaveLength(1);expect(JSON.stringify(oldRows)).not.toContain(internal);
  await page.goto(WEB_URL+"/account/support/"+id);
  await expect(page.getByText(publicText,{exact:true})).toBeVisible();
  await page.locator('a[href*="related='+id+'"]').click();
  await page.locator('select').first().selectOption("OTHER"); await page.locator("textarea").fill("Follow-up "+randomUUID());
  const submit=page.locator('button[type=submit]'); await submit.click();
  await page.waitForURL(/\/account\/support\/[0-9a-f-]{36}/); const child=new URL(page.url()).pathname.split("/").pop()!;
  expect(child).not.toBe(id);expect((await get(own,root+child)).relatedTicketId).toBe(id);
  await page.locator('a[href="/account/support/'+id+'"]').click();await expect(page.getByText(publicText,{exact:true})).toBeVisible();
  expect(await get(own,root+id)).toEqual(old);expect(await get(own,root+id+"/messages")).toEqual(oldRows);
  const ent=await findEntitlementId(own,examCode), cookies=await page.context().cookies();
  const {attemptId,sessionId}=await startAttemptToInProgress(own,cookies,ent.entitlementId);
  await submitAndWaitScored(own,cookies,attemptId,sessionId);
  const api=WEB_URL+"/api/v1/me/attempts/"+attemptId, route="/attempts/"+attemptId+"/result";
  const protectedUrl=/\/(?:solution-assets|question-assets|review-assets|source-assets|attempts\/[a-f0-9-]+\/assets)\//i;
  const accesses:string[]=[];page.on("request",req=>{if(protectedUrl.test(req.url()))accesses.push(req.url());});
  const result=await get(own,api+"/result");
  expect(result).toMatchObject({attemptId,state:"SCORED",resultView:"SCORE",reviewAvailable:false});
  expect(typeof result.displayScore).toBe("number");
  function clean(body:unknown){
    const json=JSON.stringify(body);expect(json).not.toMatch(protectedUrl);
    expect(json).not.toMatch(/"(?:correctAnswer|correctOptionIds|solutionHtml|explanationHtml|questionContent|sourceAssets|solutionAssets)"\s*:/i);
  }
  clean(result);
  await page.goto(WEB_URL+route);
  const revisionId=result.officialRevisionId;
  expect(revisionId).toMatch(/^[0-9a-f-]{36}$/i); expect(revisionId).not.toBe(attemptId);
  const entry=page.locator('a[href*="kind=RESULT"][href*="source='+revisionId+'"]');await entry.click();
  await expect(page.locator('select').first()).toHaveValue("RESULT");await page.locator("textarea").fill("Score question "+randomUUID());
  await submit.click();await page.waitForURL(/\/account\/support\/[0-9a-f-]{36}/);
  const resultTicket=new URL(page.url()).pathname.split("/").pop()!;
  const view=await get(own,root+resultTicket);expect(view.source).toEqual({kind:"RESULT",id:revisionId});
  clean(view);clean(await get(own,root+resultTicket+"/messages"));
  const resultLink=page.locator('header a[href="'+route+'"]');await resultLink.click();await expect(page).toHaveURL(WEB_URL+route);
  await expect(page.getByRole("heading",{name:result.examName,exact:true})).toBeVisible();
  await expect(page.locator('a[href*="/review"]')).toHaveCount(0);
  await expect(page.getByText(/ch\u1ec9 cho xem \u0111i\u1ec3m/i)).toBeVisible();
  expect(await page.locator("body").innerText()).not.toMatch(protectedUrl);
  expect(await page.locator("[src],[href]").evaluateAll(nodes=>nodes.flatMap(n=>[n.getAttribute("src"),n.getAttribute("href")]).filter(Boolean))).not.toEqual(expect.arrayContaining([expect.stringMatching(protectedUrl)]));
  const returned=await get(own,api+"/result");expect(returned.displayScore).toBe(result.displayScore);clean(returned);
  expect((await own.get(api+"/review")).status()).toBe(403);expect(accesses).toEqual([]);
  return { attemptId, revisionId, resultTicket, linkedTicket:child, conclusionId:publicText.slice("Public conclusion ".length) };
}
