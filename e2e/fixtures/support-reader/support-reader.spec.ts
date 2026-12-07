import {spawnSync} from "node:child_process";
import {resolve} from "node:path";
import {test,expect} from "@playwright/test";
import {registerViaApi,WEB_URL} from "../../tests/helpers/mail";

test("Orca reads the invalid field and each new reply, preserving the originating ticket",async({},info)=>{
  test.setTimeout(210_000);
  expect(WEB_URL).toBe("http://127.0.0.1:23104");
  const username=process.env.HT_A_USER, password=process.env.HT_A_PASSWORD;
  if(!username || !/^support-a\.[a-f0-9]{12}$/.test(username) || !password)throw Error("Missing allocated reader test account");
  const account={username,password,fullName:"Reader fixture A",email:username+"@e2e.thi360.vn"};
  await registerViaApi(account);
  const mount=resolve(process.cwd(),"fixtures/support-reader");
  const child=spawnSync("docker",["run","--pull","never","--rm","-i","--shm-size=256m",
    "--mount","type=bind,source="+mount+",target=/runner,readonly",
    "thi360-local/uni3017-reader:bookworm","dbus-run-session","--","bash","/runner/boot.sh"],{
    timeout:170_000,encoding:"utf8",input:JSON.stringify({username:account.username,password:account.password}),
  });
  if(child.status!==0)throw new Error(child.stderr.split(/\r?\n/).filter(l=>/^(RuntimeError|AssertionError|selenium\.common\.exceptions\.[\w]+):/.test(l)).slice(-1)[0]??"Reader container failed");
  const record=child.stdout.split(/\r?\n/).find(l=>l.startsWith("READER "));
  expect(record).toBeTruthy();
  const result=JSON.parse(record!.slice(7));
  expect(result).toMatchObject({validationSpoken:true,formOrder:["Issue type","Description"],newMessageAnnouncements:[1,1],
    viewports:[{locale:"en",width:320,focusedRow:result.ticket},{locale:"vi",width:1280,focusedRow:result.ticket}]});
  await info.attach("learner-support-speech",{contentType:"application/json",body:JSON.stringify(result)});
});
