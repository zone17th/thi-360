import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, open, readdir, readFile, stat } from "node:fs/promises";
import { createServer } from "node:net";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Both ordinary Playwright entries own an isolated realm, database and web servers.
const fixtures = {
  correction: {testClass: "ScoreCorrectionApprovalBrowserIT#issuerGrantsOnlyTheCommittedPreviewAndReviewerPublishesThroughTheUi", verified: "EXAM correction verified "},
  rejection: {testClass: "ScoreCorrectionApprovalBrowserIT#reviewerRejectsAndTheStaleTabCannotPublish", verified: "EXAM rejection verified "},
  fault: {testClass: "FaultAttemptsBrowserIT", verified: "FA4 verified "},
  prepare: {testClass: "EligibleGrantBrowserIT", verified: "EXAM prepare verified "},
} as const;

// The ports are probed here and bound minutes later by the fixture's web servers. prepare-runner checks them
// again and fails fast on a collision; only that failure earns a new pair of ports.
const lostPorts = /EADDRINUSE|^bad ports$|^app exited$/m;
const fixtureBox = /^(fault-browser|eligible-grant|correction-approved)-/;

async function freePorts() {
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
  return numbers;
}

async function portsLost(target: string, since: number) {
  for (const entry of await readdir(target, {withFileTypes:true}).catch(() => [])) {
    if (!entry.isDirectory() || !fixtureBox.test(entry.name)) continue;
    const box = join(target, entry.name);
    if ((await stat(box)).mtimeMs < since) continue;
    for (const name of ["browser.log", "runner.log"])
      if (lostPorts.test(await readFile(join(box, name), "utf8").catch(() => ""))) return true;
  }
  return false;
}

export async function runExamFixture(kind: keyof typeof fixtures, log: string) {
  const fixture = fixtures[kind];
  const root = fileURLToPath(new URL("../../../", import.meta.url));
  await mkdir(dirname(log), {recursive:true});
  for (let attempt = 1; ; attempt++) {
    const since = Date.now(), file = attempt === 1 ? log : log + "." + attempt;
    if (await runOnce(fixture, root, file)) return;
    if (attempt === 3 || !(await portsLost(resolve(root, "backend", "target"), since)))
      throw new Error("The isolated " + kind + " journey did not finish. See " + file);
  }
}

async function runOnce(fixture: (typeof fixtures)[keyof typeof fixtures], root: string, log: string) {
  const numbers = await freePorts();
  const id = randomUUID();
  const file = await open(log, "wx"), win = process.platform === "win32";
  try {
    const command = win ? "cmd.exe" : "./mvnw";
    const mavenArgs = ["-B", "-ntp", "-Dtest=" + fixture.testClass, "test"];
    const args = win ? ["/d","/c",".\\mvnw.cmd " + mavenArgs.join(" ")] : mavenArgs;
    const proc = spawn(command, args, {cwd:resolve(root,"backend"), windowsHide:true,
      env:{...process.env, EXAM_PRIVATE_STAGE:root, EXAM_WEB_PORT:numbers[0], EXAM_ADMIN_PORT:numbers[1], EXAM_CALL_ID:id},
      stdio:["ignore",file.fd,file.fd]});
    const code = await new Promise<number | null>((ok, fail) => {proc.once("error",fail);proc.once("exit",ok);});
    return code === 0 && (await readFile(log,"utf8")).split(/\r?\n/).includes(fixture.verified + id);
  } finally { await file.close(); }
}
