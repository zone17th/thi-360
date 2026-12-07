import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { adminApi } from "../tests/helpers/editor-qa";
import { linkedAndScore } from "./linked-score";
import { readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { resolve } from "node:path";
import { examByCode, publishedExamSet } from "../tests/helpers/published-exam-set";
import { createVerifiedAccount, submitLoginForm, WEB_URL } from "../tests/helpers/mail";

test.setTimeout(180_000);
const sample = (name: string) => resolve(process.cwd(), "../contracts/mobile/evidence", name);

test("@positive-intake order submission recovers one receipt in two sessions; other learners cannot recover it or the files", async ({ browser }) => {
  const admin=process.env.THI360_ADMIN_URL!;
  for(const origin of [admin, WEB_URL, process.env.THI360_API_URL!]) expect(new URL(origin).hostname).toBe("127.0.0.1");
  const staff=await browser.newContext();
  const b=await browser.newContext();
  const allowed=async(c:typeof b)=>{const state=await c.request.get(WEB_URL+"/api/v1/me/support/intake-state"); expect(state.status()).toBe(200); expect(await state.json()).toEqual({intakeAllowed:true});};
  async function learner(who:"A"|"B") {
    if(process.env.HT_SOURCE_JOURNEYS!=="1")return createVerifiedAccount("support-"+who.toLowerCase());
    const username=process.env["HT_"+who+"_USER"],password=process.env["HT_"+who+"_PASSWORD"];
    if(!username||!password||!new RegExp("^support-"+who.toLowerCase()+"\\.[0-9a-f]{12}$").test(username))throw Error("Missing enrolled test learner");
    return { account:{username,password} };
  }
  const first = await learner("A");
  const second = await learner("B");
  const context = await browser.newContext({ viewport: { width: 320, height: 800 } });
  try {
    for (const [c,account] of [[context,first.account],[b,second.account]] as const) {
      const loginPage=await c.newPage(); await loginPage.goto(WEB_URL+"/login");
      await submitLoginForm(loginPage,account.username,account.password); await loginPage.waitForURL(/\/home/); await loginPage.close();
    }
    await allowed(context); await allowed(b);

    const originalLogin=await context.cookies();
    const page = await context.newPage();
    const product = examByCode(publishedExamSet().scoreOnlyExam);
    await page.goto(WEB_URL + "/checkout/" + encodeURIComponent(product.productCode));
    const buy = page.getByRole("button", { name: product.listing.priceVnd ? "Thanh toán qua VNPAY" : "Nhận bài thi miễn phí" });
    await buy.click();
    if (product.listing.priceVnd) await page.locator('a[data-mock-action="success"]').click();
    await page.waitForURL(/\/checkout\/result/);
    const orderLink=page.locator('main a[href^="/account/orders/"]').first();
    await expect(orderLink).toBeVisible();
    const orderHref=await orderLink.getAttribute("href");
    expect(orderHref).toMatch(/^\/account\/orders\/[^/?#]+$/);
    const orderCode=decodeURIComponent(orderHref!.split("/").pop()!);
    await orderLink.click();
    await page.getByRole("link", { name: "Hỗ trợ đơn này" }).click();
    const text = "Hỗ trợ kiểm tra quyền " + crypto.randomUUID();
    await expect(page.getByLabel("Loại vấn đề")).toHaveValue("ORDER");
    const sourceId=new URL(page.url()).searchParams.get("source");
    expect(sourceId).toMatch(/^[0-9a-f-]{36}$/i);
    let committed: string | undefined;
    const requestKeys: string[] = [];
    await page.route("**/api/v1/me/support/tickets", async route => {
      if (route.request().method() !== "POST") return route.continue();
      requestKeys.push(route.request().postDataJSON().requestKey);
      const result = await route.fetch();
      expect(result.status()).toBe(200);
      const receipt=await result.json(); expect(receipt.result).toBe("RECORDED");
      expect(receipt.requestKey).toBe(requestKeys[0]); committed=receipt.ticketId;
      expect(committed).toMatch(/^[0-9a-f-]{36}$/i);
      await result.dispose(); await route.abort("connectionreset");
    });
    await page.getByLabel("Mô tả").fill(text);
    await page.getByRole("button", { name: "Gửi yêu cầu", exact: true }).click();
    await expect(page.getByRole("button", { name: "Kiểm tra lần gửi" })).toBeVisible();
    await expect.poll(()=>committed).toBeTruthy();
    await expect(page.getByRole("button",{name:"Kiểm tra lần gửi"})).toBeEnabled();
    await expect(page.getByText(committed!, {exact:false})).toHaveCount(0);
    await page.reload();
    await page.getByRole("button", { name: "Kiểm tra lần gửi" }).press("Enter");
    await expect(page.getByRole("heading", { name: "Trao đổi" })).toBeVisible();
    expect(requestKeys).toHaveLength(1);
    await page.unroute("**/api/v1/me/support/tickets");
    await expect(page.getByRole("link", { name: "Quay lại nơi vừa mở" })).toHaveAttribute("href", "/account/orders/" + orderCode);
    const detail = new URL(page.url());
    const id = detail.pathname.split("/").pop()!;
    expect(id).toBe(committed);
    const ticket = WEB_URL + "/api/v1/me/support/tickets/";
    await page.getByLabel("Nội dung bổ sung").fill(text + "-file");
    for (const [i, name] of ["sample.pdf","sample.png"].entries()) {
      await page.getByLabel("Minh chứng").setInputFiles(sample(name));
      await expect(page.getByText("Sẵn sàng gửi")).toHaveCount(i + 1);
    }
    await page.getByRole("button", { name: "Gửi bổ sung" }).click();
    const meta=await context.request.get(ticket+id); expect(meta.status()).toBe(200);
    expect((await meta.json()).source).toEqual({kind:"ORDER",id:sourceId});
    const file = page.getByRole("button", { name: /\.pdf/i }).first();
    await expect(file).toBeVisible();
    const messages = await context.request.get(ticket + id + "/messages");
    expect(messages.status()).toBe(200);
    const rows = (await messages.json()).items as { text: string; files: { id: string; name: string }[] }[];
    expect(rows.filter(row => row.text === text + "-file")).toHaveLength(1);
    expect(rows.filter(row => row.text === text)).toHaveLength(1);
    const bound = rows.find(row => row.text === text + "-file")!.files;
    expect(bound).toHaveLength(2);
    const attached = bound.find(f => f.name.endsWith(".pdf"))!;
    const ownMessage=(await messages.json()).items.find((m:{text:string})=>m.text===text+"-file").messageId;
    const fileUrl=(fileId:string)=> WEB_URL+"/api/v1/me/support/files/"+fileId+"/content";
    for (const suffix of ["pdf","png"]) {
      const f=bound.find(x=>x.name.endsWith("."+suffix))!;
      const bytes=await context.request.get(fileUrl(f.id)); expect(bytes.status()).toBe(200);
      expect((await bytes.body()).equals(readFileSync(sample("sample."+suffix)))).toBe(true);
      expect((await b.request.get(fileUrl(f.id))).status()).toBe(404);
    }
    const scoped=await createVerifiedAccount("web104.staff");
    const role = execFileSync("python",[fileURLToPath(new URL("./fixture-staff.py",import.meta.url)),scoped.account.username],
      {timeout:15000,encoding:"utf8",stdio:["ignore","pipe","inherit"]}).trim();
    expect(role).toMatch(/^[a-f0-9-]{36}$/i);
    await staff.addCookies(scoped.cookies);
    const me = await staff.request.get(WEB_URL+"/api/v1/me");
    expect(me.status()).toBe(200);
    const {id:userId}=await me.json();
    expect(userId).toMatch(/^[a-f0-9-]{36}$/i);
    const manager=await adminApi();
    try {
      const assigned=await manager.api.put(admin+"/api/v1/admin/users/"+userId+"/roles",{headers:manager.headers,data:{roleIds:[role]}});
      expect(assigned.status()).toBe(200);
    } finally {await manager.api.dispose();}
    await staff.clearCookies();
    const login=await staff.request.post(WEB_URL+"/api/v1/auth/login",{headers:{origin:WEB_URL},data:{
      identifier:scoped.account.username,password:scoped.account.password}});
    expect(login.ok()).toBe(true);
    const xsrf=(await staff.cookies(admin)).find(c=>c.name==="thi360_xsrf")!;
    const headers={origin:admin,"x-xsrf-token":xsrf.value};
    const desk=admin+"/api/v1/admin/support/tickets/"+id;
    const snapshot=await staff.request.get(desk); expect(snapshot.status()).toBe(200);
    const note=text+"-internal"; const put=await staff.request.post(desk+"/notes",{headers,data:{
      expectedVersion:(await snapshot.json()).version,messageKey:crypto.randomUUID(),text:note,fileIds:[]}});
    expect(put.status()).toBe(200);
    const publicRows=await context.request.get(ticket+id+"/messages"); expect(publicRows.status()).toBe(200);
    expect(await publicRows.text()).not.toContain(note);
    const secondSession = await browser.newContext();
    try {
      const other = await secondSession.newPage();
      await other.goto(WEB_URL + "/login");
      await submitLoginForm(other, first.account.username, first.account.password);
      await other.waitForURL(/\/home/);
      await allowed(secondSession);
      const receipts=await secondSession.request.get(WEB_URL+"/api/v1/me/support/receipts");
      expect(receipts.status()).toBe(200);
      const expectedReceipts = [requestKeys[0] + ":" + id];
      const expectedTickets = [id];
      if (process.env.HT_SOURCE_JOURNEYS === "1") {
        const prior = process.env.HT_PRIOR_WEB_TICKET, key = process.env.HT_PRIOR_WEB_KEY;
        expect(prior).toMatch(/^[0-9a-f-]{36}$/i); expect(key).toMatch(/^[0-9a-f-]{36}$/i);
        expect(prior).not.toBe(id); expect(key).not.toBe(requestKeys[0]);
        expectedReceipts.push(key + ":" + prior); expectedTickets.push(prior!);
      }
      expect((await receipts.json()).items.map((r:{requestKey:string;ticketId:string}) => r.requestKey + ":" + r.ticketId).sort())
        .toEqual(expectedReceipts.sort());
      const tickets=await secondSession.request.get(ticket.slice(0,-1)); expect(tickets.status()).toBe(200);
      expect((await tickets.json()).items.map((x:{ticketId:string})=>x.ticketId).sort()).toEqual(expectedTickets.sort());
      await other.goto(WEB_URL + "/account/support?view=receipts");
      await expect(other.getByRole("link", { name: id, exact: true })).toHaveCount(1);
      await other.getByRole("link", { name: id, exact: true }).click();
      await expect(other.getByText(text + "-file", { exact: true })).toBeVisible();
      expect((await (await secondSession.request.get(WEB_URL + "/api/v1/me/support/receipts/" + requestKeys[0])).json()).ticketId).toBe(id);
      await expect(other.getByText(note,{exact:true})).toHaveCount(0);
      await other.goBack(); await expect(other.getByRole("link",{name:id,exact:true})).toBeFocused();
      const token=(cookies:Awaited<ReturnType<typeof context.cookies>>)=>cookies.find(c=>c.name==="thi360_rt")?.value;
      const sessions=[token(originalLogin),token(await secondSession.cookies()),token(await b.cookies())];
      expect(sessions.every(Boolean)).toBe(true); expect(new Set(sessions).size).toBe(3);
    } finally { await secondSession.close(); }
    const downloaded = page.waitForEvent("download");
    await file.focus(); await file.press("Enter");
    expect((await downloaded).suggestedFilename()).toBe(attached.name);
    const original = WEB_URL + "/api/v1/me/support/files/" + attached.id + "/content";
    expect((await context.request.get(original)).status()).toBe(200);
    const revoke=await staff.request.post(desk+"/messages/"+ownMessage+"/quarantine",{headers});
    expect(revoke.status()).toBe(204);
    for(const f of bound) expect((await context.request.get(fileUrl(f.id))).status()).toBe(404);
    await page.goto(WEB_URL + "/account/support");
    await context.clearCookies();
    await context.addCookies(await b.cookies());
    await page.goBack();
    await expect(page.getByText("Không tìm thấy yêu cầu hoặc tệp trong tài khoản này.")).toBeVisible();
    await expect(page.getByText(text, { exact: true })).toHaveCount(0);
    await expect(page.getByText(attached.name, { exact: true })).toHaveCount(0);
    const publicError=async(url:string)=>{const res=await b.request.get(url);expect(res.status()).toBe(404);
      const {code,message}=await res.json();expect(typeof code).toBe("string");expect(typeof message).toBe("string");return {code,message};};
    expect(await publicError(ticket+id)).toEqual(await publicError(ticket+crypto.randomUUID()));
    const foreignReceipt=await b.request.get(WEB_URL+"/api/v1/me/support/receipts/"+requestKeys[0]);
    expect(foreignReceipt.status()).toBe(200); expect(await foreignReceipt.json()).toMatchObject({result:"NOT_RECORDED"});
    for (const url of [ticket + id, ticket + crypto.randomUUID(), ticket + id + "/messages", original]) {
      const res = await context.request.get(url);
      expect(res.status()).toBe(404);
      expect(await res.text()).not.toContain(attached.name);
    }
    await context.clearCookies(); await context.addCookies(originalLogin);
    await page.goto(WEB_URL+"/account/support/new");
    const draft=text+"-unsent"; await page.locator("textarea").fill(draft); await page.reload();
    await expect(page.locator("textarea")).toHaveValue(draft);
    await context.clearCookies(); await context.addCookies(await b.cookies()); await page.reload();
    await expect(page.locator("textarea")).toHaveValue("");
    await context.clearCookies(); expect((await context.request.get(WEB_URL+"/api/v1/me/support/intake-state")).status()).toBe(401);
    await context.addCookies(originalLogin);
    await test.step("AC-1 linked public conclusion and AC-2 support-linked SCORE", async()=>{
      const references=await linkedAndScore(page,staff,desk,headers,id,product.code);
      if(process.env.HT_SOURCE_JOURNEYS==="1"){
        const pdf=bound.find(f=>f.name.endsWith(".pdf"))!,png=bound.find(f=>f.name.endsWith(".png"))!;
        await writeFile(test.info().outputPath("learner-sources.json"),JSON.stringify({
          ...references,closedTicket:id,closedMessage:ownMessage,quarantinedPdf:pdf.id,quarantinedPng:png.id,orderCode,orderId:sourceId
        }),{flag:"wx"});
      }
    });
  } finally { await Promise.all([context.close(),staff.close(),b.close()]); }
});

