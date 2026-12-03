const fs = require("node:fs");
const path = require("node:path");

const sequence = ["Tab", "Narrator + NumPad5 (Read item)", "Narrator + Ctrl + X (Copy last spoken phrase)"];
const label = s => typeof s === "string" && s.length === 16 && /^Station [0-9a-f]{8}$/.test(s);
const onTime = ms => Number.isInteger(ms) && ms >= 0 && ms < 12900;
const text = s => typeof s === "string" && s.trim().length > 0;
const closedKeys = (receipt, names) => Object.keys(receipt).sort().join("|") === names.split(" ").sort().join("|");

function classify(exit, r) {
  if (!r || typeof r !== "object" || !label(r.expectedLabel) || r.focused !== true || !onTime(r.elapsedMs)) return "stop";
  const expected = r.expectedLabel.toLowerCase();
  if (exit === 0 && r.calibration === "UIBASE-AT-02 on-demand" && r.screenReader === "Microsoft Narrator" &&
      r.source === "Narrator + Ctrl + X" && JSON.stringify(r.sequence) === JSON.stringify(sequence) &&
      text(r.narratorVersion) && text(r.edge) && text(r.speech) &&
      (r.speech.match(/\bstation [0-9a-f]{8}\b/gi) ?? []).some(s => s.toLowerCase() === expected)) return "normal";

  if (exit === 42 && closedKeys(r,"action failure expectedLabel focused elapsedMs readIssued copyIssued recognizedSpeech nonempty") &&
      r.action === "CopyLastSpeech" && r.failure === "nonce-mismatch" && r.readIssued === true && r.copyIssued === true &&
      r.nonempty === true && r.elapsedMs > 0 && Array.isArray(r.recognizedSpeech) && r.recognizedSpeech.length <= 8 &&
      r.recognizedSpeech.every(s => typeof s === "string" && s.trim() === s && s.toLowerCase() !== expected &&
        /^(?:station [0-9a-f]{8}|copied last phrase to clipboard|button|scan mode on|scan mode off|scan)$/i.test(s))) return "diagnostic";
  return "stop";
}

function route(exit, dir) {
  if (![0,42].includes(exit)) return "stop";
  const filename = exit === 0 ? "station.json" : "station-failure.json";
  if (!fs.lstatSync(dir).isDirectory() || JSON.stringify(fs.readdirSync(dir)) !== JSON.stringify([filename])) return "stop";
  const file = path.join(dir, filename);
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.size > 65536) return "stop";
  return classify(exit, JSON.parse(fs.readFileSync(file, "utf8")));
}

module.exports = { route };
if (require.main === module) {
  let mode = "stop";
  try { mode = route(Number(process.argv[2]), path.join(__dirname, "receipts")); }
  catch { /* Missing, malformed or conflicting evidence must stop the job. */ }
  if (mode === "diagnostic") {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, "diagnostic=true\n");
    console.log("Station failed nonce matching; downstream product observations are diagnostic only.");
  }
  process.exitCode = mode === "normal" ? 0 : mode === "diagnostic" ? 42 : 1;
}
