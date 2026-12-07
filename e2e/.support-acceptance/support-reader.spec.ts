import { spawnSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { createVerifiedAccount, WEB_URL } from "../tests/helpers/mail";

test("real screen reader announces required fields and a new public message once", async () => {
  expect(WEB_URL).toBe("http://127.0.0.1:23104");
  const runner = process.env.WEB_READER_RUNNER;
  expect(runner).toBeTruthy();
  const { account } = await createVerifiedAccount("support-a");
  const processResult = spawnSync("docker", [
    "run", "--pull", "never", "--rm", "-i", "--shm-size=256m",
    "--mount", "type=bind,source=" + runner + ",target=/runner,readonly",
    "thi360-local/uni3017-reader:bookworm", "dbus-run-session", "--", "bash", "/runner/boot.sh",
  ], { input: JSON.stringify({ username: account.username, password: account.password }), encoding: "utf8", timeout: 120_000 });
  // Print the selected accessibility checks, never authenticated browser state.
  const reader = processResult.stdout.split(/\r?\n/).find(line => line.startsWith("READER "));
  if (!reader) console.log(processResult.stderr.split(/\r?\n/).filter(line => /RuntimeError:|Error response from daemon|Connection refused|exec.*failed/.test(line)).slice(-3));
  expect(processResult.status).toBe(0);
  expect(JSON.parse(reader!.slice(7))).toMatchObject({ errorAnnounced: true, publicMessageAnnouncements: 1 });
  console.log(reader);
});
