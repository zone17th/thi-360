import {defineConfig} from '@playwright/test';
export default defineConfig({
  testDir:'../../tests/operations',testMatch:'web-native-receipt.spec.ts',workers:1,retries:0,
  outputDir:process.env.RECEIPT_OUT+'/artifacts',reporter:[['json',{outputFile:process.env.RECEIPT_OUT+'/browser.json'}]],
  use:{browserName:'chromium',trace:'off',screenshot:'off',video:'off'},
});
