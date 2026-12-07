import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
process.env.BOARD_BROWSER_TURN="registered";
const root=process.env.BOARD_HOST_STAGE??fileURLToPath(new URL("./board106",import.meta.url));
// Thirteen independent selections/journeys, one worker. Keep the individual bound even on a slow host.
const filtersOnly=process.env.BOARD_BROWSER_SCOPE==="header-filter";
export default {testDir:resolve(root,"e2e/tests"),testMatch:filtersOnly?["**/operations/report-cuts.spec.ts"]:["operations-reports.spec.ts","**/operations/report-cuts.spec.ts"],workers:1,retries:0,globalTimeout:(filtersOnly?1:13)*180000+60000,timeout:180000,
outputDir:resolve(process.env.BOARD_HOST_OUTPUT??fileURLToPath(new URL(".",import.meta.url)),"browser-results"),
reporter:[["list"],["json",{outputFile:resolve(process.env.BOARD_HOST_OUTPUT,"browser.json")}]],use:{browserName:"chromium",trace:"off"}};
