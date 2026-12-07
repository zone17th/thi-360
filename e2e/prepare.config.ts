import {defineConfig} from "@playwright/test";
export default defineConfig({metadata:{examFixture:"eligible-grant"},testDir:"./tests",testMatch:"**/operations/eligible-grant-prepare.spec.ts",workers:1,retries:0,repeatEach:1,timeout:90000,forbidOnly:true,outputDir:process.env.EXAM_BOX+"/pw",reporter:[["./prepare-result.cjs"]],use:{browserName:"chromium",trace:"off",video:"off",screenshot:"off"}});
