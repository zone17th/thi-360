import { defineConfig } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";
import base from "../playwright.config";

const here = path.dirname(fileURLToPath(import.meta.url));
if (!Array.isArray(base.webServer)) throw new Error("Expected the repository's real service configuration");
export default defineConfig({
  testDir: ".", testMatch: "flex.spec.ts", grep: /FLEX-01 Narrator learner orders \/ en$/, workers: 1, retries: 0, timeout: 150_000, reporter: "list",
  use: { browserName: "chromium", channel: "msedge", headless: false, viewport: { width: 1280, height: 800 },
    launchOptions: { args: ["--force-renderer-accessibility"] } },
  globalSetup: path.join(here, "verify-listeners.ts"),
  webServer: base.webServer.map(server => {
    const cwd = server.cwd;
    if (cwd !== "../backend" && cwd !== "../apps/web-student" && cwd !== "../apps/web-admin") {
      throw new Error("Unexpected AT application server: " + cwd);
    }
    const binding = cwd === "../backend"
      ? { env: { ...server.env, SERVER_ADDRESS: "127.0.0.1" } }
      : { command: server.command + " --hostname 127.0.0.1" };
    return {
      ...server, ...binding, cwd: path.resolve(here, "..", cwd),
      name: path.basename(cwd), timeout: 600_000, reuseExistingServer: false, stdout: "pipe", stderr: "pipe",
    };
  }),
});
