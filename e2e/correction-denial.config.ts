import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./fixtures/correction-denial", workers: 1, retries: 0, forbidOnly: true,
  timeout: 120000, reporter: "list", outputDir: process.env.EXAM_BOX + "/pw",
  use: { browserName: "chromium", trace: "off", screenshot: "off", video: "off" },
});
