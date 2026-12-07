"""Check both Android source journeys against the web writer from the same run."""
import hashlib
import json
import sys
from pathlib import Path
from xml.etree import ElementTree


def require(ok, message):
    if not ok:
        raise ValueError(message)


def verify(run):
    proofs = []
    def read(path):
        proofs.append(path)
        return json.loads(path.read_bytes())
    result = read(run / "result.json")
    require(result.get("released") is True, "Test stack not released")
    for name in ("web.xml", "web-sources.xml"):
        report = run / name
        cases = ElementTree.parse(report).findall(".//testcase")
        require(len(cases) == 1 and not any(cases[0].find(tag) is not None
                for tag in ("failure", "error", "skipped")), f"{name} did not pass once")
        proofs.append(report)
    source_file, = (run / "source-results").rglob("learner-sources.json")
    sources = read(source_file)
    require(result.get("sourceIds") == sources, "Android source IDs do not match web")
    require(sources["attemptId"] != sources["revisionId"], "Score version is the attempt ID")
    require(len({sources[k] for k in ("closedTicket", "linkedTicket", "resultTicket")}) == 3, "Wrong linked tickets")
    require(result.get("protectedReads") == [], "Native SCORE flow opened protected content")
    for name in ("closedConversationAndQuarantinedFiles", "orderHistoryAndScoreReturnToSameSource"):
        require(result.get(name) is True, name + " missing")
        logs = sorted(run.glob(name + "-*.log"))
        require(bool(logs), name + " has no instrumentation log")
        log = logs[-1].read_text(encoding="utf8")
        require("SupportSourceJourneyTest" in log and name in log and "OK (1 test)" in log
                and "FAILURES!!!" not in log, name + " did not pass")
        proofs.extend(logs)
    relay = run / "relay.jsonl"
    requests = [json.loads(line) for line in relay.read_text().splitlines() if line]
    files = {sources["quarantinedPdf"], sources["quarantinedPng"]}
    require(len(files) == 2, "Quarantined files are not distinct")
    for fid in files:
        path = "/api/v1/me/support/files/" + fid + "/content"
        require(any(r["method"] == "HEAD" and r["path"] == path and r["status"] == 404 for r in requests),
                "No refusal for quarantined file")
        require(not any(r["method"] == "GET" and r["path"] == path for r in requests), "Unexpected file read")
    proofs.append(relay)
    return {"run": run.name, "androidSourceJourneys": 2, "quarantinedFilesDenied": 2, "protectedReads": 0,
            "apk": result["apk"], "inputs": result["builtFileProvider"], "iosVerified": False,
            "sha256": {str(p.relative_to(run)): hashlib.sha256(p.read_bytes()).hexdigest() for p in proofs}}


if __name__ == "__main__":
    print(json.dumps(verify(Path(sys.argv[1]).resolve()), indent=2))
