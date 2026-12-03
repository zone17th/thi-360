const { spawn } = require("node:child_process");
const net = require("node:net");
const readline = require("node:readline");
const { stripVTControlCharacters } = require("node:util");

// Emit only fixed categories: repository and dependency logs can contain credentials.
const patterns = [
  ["postgres", /PSQLException|Unable to obtain connection from database|could not connect to server/iu],
  ["redis", /RedisConnectionFailureException|RedisConnectionException/iu],
  ["identity", /Keycloak.*(?:exception|failed|refused|timed out)/iu],
  ["storage", /S3Exception|SdkClientException|NoSuchBucket/iu],
  ["migration", /Flyway.*Exception|Migration .* failed/iu],
  ["dependency", /Could not resolve dependencies|Non-resolvable parent POM|Could not transfer artifact/iu],
  ["compile", /COMPILATION ERROR|Failed to compile/iu],
  ["missing-executable", /not recognized as an internal|Cannot find module|Command not found/iu],
  ["occupied-port", /EADDRINUSE|Port \d+ was already in use/iu],
  ["connection-refused", /ECONNREFUSED|Connection refused/iu],
  ["timeout", /ETIMEDOUT|timed? ?out/iu],
  ["backend-start", /Starting .*Application using Java/iu],
  ["backend-failed", /APPLICATION FAILED TO START|Application run failed/iu],
  ["next-ready", /Ready in \d/iu],
  ["maven-failed", /BUILD FAILURE/iu],
  ["pw-startup-exit", /Process from config\.webServer was not able to start/iu],
];
function classify(raw) {
  const line = stripVTControlCharacters(raw);
  const server = line.match(/^\[(backend|web-student|web-admin)\]/u)?.[1] ?? "suite";
  return patterns.filter(([, pattern]) => pattern.test(line)).map(([tag]) => server + ":" + tag);
}
function reachable(port) {
  return new Promise(resolve => {
    const socket = net.createConnection({ host: "127.0.0.1", port });
    const done = ok => { socket.destroy(); resolve(ok); };
    socket.once("connect", () => done(true)).once("error", () => done(false)).setTimeout(2500, () => done(false));
  });
}
async function run() {
  if (process.env.RUNNER_ENVIRONMENT !== "github-hosted" || process.platform !== "win32")
    throw Error("Requires the dedicated hosted Windows runner");
  for (const port of [54360, 63790, 8360, 9360, 1360]) {
    console.log("Windows loopback", port, await reachable(port) ? "reachable" : "unreachable");
  }
  const cmd = spawn("cmd.exe", ["/d", "/c", "pnpm --filter @thi360/e2e exec playwright test --config ci-at/config.ts"],
    { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
  const seen = new Set();
  for (const stream of [cmd.stdout, cmd.stderr]) {
    readline.createInterface({ input: stream }).on("line", line => {
      for (const tag of classify(line)) if (!seen.has(tag)) { seen.add(tag); console.log(tag); }
    });
  }
  cmd.on("error", () => { console.error("Could not launch Playwright"); process.exitCode = 1; });
  cmd.on("close", code => { console.log("Playwright exit", code); process.exitCode = code ?? 1; });
}
module.exports = { classify };
if (require.main === module) run().catch(() => { console.error("Diagnostic runner failed"); process.exitCode = 1; });
