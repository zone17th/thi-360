import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, open, readFile } from "node:fs/promises";
import { createServer } from "node:net";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Both ordinary Playwright entries own an isolated realm, database and web servers.
const fixtures = {
  correction: {testClass: "ScoreCorrectionApprovalBrowserIT#issuerGrantsOnlyTheCommittedPreviewAndReviewerPublishesThroughTheUi", verified: "EXAM correction verified "},
  rejection: {testClass: "ScoreCorrectionApprovalBrowserIT#reviewerRejectsAndTheStaleTabCannotPublish", verified: "EXAM rejection verified "},
  fault: {testClass: "FaultAttemptsBrowserIT", verified: "FA4 verified "},
  prepare: {testClass: "EligibleGrantBrowserIT", verified: "EXAM prepare verified "},
} as const;

export async function runExamFixture(kind: keyof typeof fixtures, log: string) {
  const fixture = fixtures[kind];
  const root = fileURLToPath(new URL("../../../", import.meta.url));
  const ports = [createServer(), createServer()];
  const numbers: string[] = [];
  try {
    for (const s of ports) {
      await new Promise<void>((ok, fail) => { s.once("error", fail); s.listen(0, "127.0.0.1", ok); });
      const address = s.address();
      if (!address || typeof address === "string") throw new Error("No local fixture port");
      numbers.push(String(address.port));
    }
  } finally { await Promise.all(ports.filter(s => s.listening).map(s => new Promise<void>(ok => s.close(() => ok())))); }
  const id = randomUUID();
  await mkdir(dirname(log), {recursive:true});
  const file = await open(log, "wx"), win = process.platform === "win32";
  try {
    const command = win ? "cmd.exe" : "./mvnw";
    const mavenArgs = ["-B", "-ntp", "-Dtest=" + fixture.testClass, "test"];
    const args = win ? ["/d","/c",".\\mvnw.cmd " + mavenArgs.join(" ")] : mavenArgs;
    const proc = spawn(command, args, {cwd:resolve(root,"backend"), windowsHide:true,
      env:{...process.env, EXAM_PRIVATE_STAGE:root, EXAM_WEB_PORT:numbers[0], EXAM_ADMIN_PORT:numbers[1], EXAM_CALL_ID:id},
      stdio:["ignore",file.fd,file.fd]});
    const code = await new Promise<number | null>((ok, fail) => {proc.once("error",fail);proc.once("exit",ok);});
    if (code !== 0 || !(await readFile(log,"utf8")).split(/\r?\n/).includes(fixture.verified + id))
      throw new Error("The isolated " + kind + " journey did not finish. See " + log);
  } finally { await file.close(); }
}
