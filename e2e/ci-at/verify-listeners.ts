import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeProduct } from "./context-proof.cjs";

export default async function verifyListeners() {
  const ports = [3000, 3001, 8080];
  const command = "$ErrorActionPreference='Stop'; ConvertTo-Json -Compress -InputObject " +
    "@(Get-NetTCPConnection -State Listen -LocalPort 3000,3001,8080 | Select-Object LocalPort,LocalAddress)";
  const sockets: { LocalPort: number; LocalAddress: string }[] = JSON.parse(execFileSync(
    "pwsh.exe", ["-NoProfile", "-NonInteractive", "-Command", command], { encoding: "utf8" },
  ));
  const loopbackOnly = ports.every(port => sockets.some(s => s.LocalPort === port))
    && sockets.every(s => s.LocalAddress === "127.0.0.1" || s.LocalAddress === "::1");
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "receipts");
  const contextReadback = beforeProduct(dir);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, "listeners.json"), JSON.stringify({ candidate: process.env.CANDIDATE, head: process.env.GITHUB_SHA, run: process.env.GITHUB_RUN_ID, ports,
    loopbackOnly, sockets, contextReadback }, null, 2));
  if (!loopbackOnly) throw Error("Missing or non-loopback application listener; see listeners.json");
}
