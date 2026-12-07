"""Compare just the changed order reader on a verified synthetic dump from the completed rehearsal."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import secrets
import subprocess
import tempfile
import time
import zipfile

import cutover
import recovery

HERE = Path(__file__).resolve().parent

def sha(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()

def probe_classes(jar, dest):
    dest.mkdir()
    with tempfile.TemporaryDirectory(dir=dest) as tmp, zipfile.ZipFile(jar) as z:
        deps = Path(tmp)
        for name in z.namelist():
            if name.startswith(("BOOT-INF/lib/spring-", "BOOT-INF/lib/jackson-", "BOOT-INF/lib/swagger-annotations")) and name.endswith(".jar"):
                (deps/Path(name).name).write_bytes(z.read(name))
            if name.startswith("BOOT-INF/classes/vn/unicom/thi360/") and name.endswith(".class"):
                path = deps/name.removeprefix("BOOT-INF/classes/")
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(z.read(name))
        subprocess.run(["javac", "-proc:none", "--release", "21", "-d", dest, "-cp",
                        os.pathsep.join([str(deps), str(deps/"*")]), HERE/"RestoredAttentionProbe.java"], check=True)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("evidence","previous","candidate","output"):
        parser.add_argument("--"+key, type=Path, required=True)
    args = parser.parse_args()
    evidence=args.evidence.resolve(strict=True); before=args.previous.resolve(strict=True); current=args.candidate.resolve(strict=True)
    recorded=json.loads((evidence/"measurement.json").read_bytes()); manifest=json.loads((evidence/"artifacts.json").read_bytes())
    dump=evidence/"candidate.dump"; jars={"previous":sha(before),"candidate":sha(current)}
    if not recorded.get("projectClean") or recorded.get("firstFailure") or manifest["inputs"]["new"]!=jars["previous"] or jars["candidate"]==jars["previous"]:
        raise ValueError("Expected the previous candidate from a completed rehearsal and a distinct new candidate")
    if sha(dump)!=recorded["candidateDumpSha256"] or dump.read_bytes()[:5]!=b"PGDMP":
        raise ValueError("The retained PostgreSQL fixture does not match the measurement")
    sources=recorded["candidateRecovery"]["sources"]
    assert sorted((r["state"],r["amount_vnd"]) for r in sources["refunds"])==[("PROCESSING",6000),("SUCCEEDED",20000),("UNKNOWN",10000)]
    out=args.output.resolve();out.mkdir(exist_ok=False)
    cli=["docker","--context","desktop-linux"];images,_=cutover.cached_images(cli,{k:cutover.TAGS[k] for k in ("pg","java")})
    project="uni3037-read-"+secrets.token_hex(6);classes=out/"classes";probe_classes(before,classes)
    services={"pg":{"image":images["pg"],"pull_policy":"never","networks":["app"],"volumes":["db:/var/lib/postgresql/data"],"environment":["POSTGRES_PASSWORD","POSTGRES_DB=candidate_copy"]}}
    for name,jar in [("previous",before),("candidate",current)]:
        service=recovery.grant_read_service(images["java"],jar,classes)
        service["entrypoint"]=[v.replace("GrantClockReadProbe","RestoredAttentionProbe") for v in service["entrypoint"]]
        services[name]=service
    spec=out/"compose.json";spec.write_text(json.dumps(dict(name=project,services=services,networks={"app":{"internal":True}},volumes={"db":{}})))
    cmd=[*cli,"compose","-p",project,"-f",str(spec)];env=dict(os.environ,POSTGRES_PASSWORD=secrets.token_hex(24),ROLL_API_PASSWORD=secrets.token_hex(24))
    def call(*argv,data=None,check=True):
        p=subprocess.run([*cmd,*argv],env=env,input=data,capture_output=True,timeout=180)
        if check and p.returncode:
            msg=p.stderr.decode(errors="replace")[-1300:]
            for k in ("POSTGRES_PASSWORD","ROLL_API_PASSWORD"):msg=msg.replace(env[k],"[redacted]")
            raise RuntimeError(f"{argv[0]}: {msg}")
        return p
    def sql(q,user="postgres"):
        return call("exec","-T","pg","psql","-XAt","-v","ON_ERROR_STOP=1","-U",user,"-d","candidate_copy",data=q.encode()).stdout.decode().strip()
    receipt=dict(project=project,jars=jars,dumpSha256=recorded["candidateDumpSha256"],images=images,passed=False)
    try:
        call("up","-d","--no-deps","--pull","never","pg");end=time.monotonic()+75
        while call("exec","-T","pg","pg_isready","-U","postgres","-d","candidate_copy",check=False).returncode:
            if time.monotonic()>end:raise TimeoutError("PostgreSQL startup")
            time.sleep(0.4)
        assert subprocess.check_output([*cli,"network","inspect",project+"_app","--format","{{.Internal}}"]).strip()==b"true"
        sql("create role roll_audit nologin; create role thi360_audit_maint nologin; grant thi360_audit_maint to roll_audit with inherit false, set true; create role roll_boot nologin; create role roll_stock_boot nologin; create role roll_worker nologin; create role roll_replay nologin; create role roll_api login password '"+env["ROLL_API_PASSWORD"]+"';")
        call("exec","-T","pg","pg_restore","--exit-on-error","--single-transaction","-U","postgres","-d","candidate_copy",data=dump.read_bytes())
        sql("grant pg_read_all_data to roll_api; alter role roll_api set default_transaction_read_only=on")
        assert sql("select current_user || ':' || current_setting('transaction_read_only')","roll_api")=="roll_api:on"
        assert sql("select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname not like 'pg_%' and n.nspname<>'information_schema' and c.relkind in ('r','p') and (has_table_privilege(c.oid,'INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER') or has_any_column_privilege(c.oid,'INSERT,UPDATE'))","roll_api")=="0"
        # The cutoff is anchored to the fixture; wall time must not change a bucket.
        cutoff=sql("select (max(requested_at) - interval '24 hours') from commerce.refund","roll_api")
        from datetime import datetime, timezone
        instant=lambda s:datetime.fromisoformat(s).astimezone(timezone.utc)
        cutoff=instant(cutoff).isoformat()
        query="select coalesce(json_agg(json_build_array(id, payment_id, vnp_request_id, amount_vnd, state, requested_at, order_id) order by id)::text,'[]') from commerce.refund"
        rows=json.loads(sql(query,"roll_api"))
        orders={p["id"]:p["order_id"] for p in sources["payments"]}
        assert {(*r[:5],r[6]) for r in rows}=={(r["id"],r["payment_id"],r["vnp_request_id"],r["amount_vnd"],r["state"],orders[r["payment_id"]]) for r in sources["refunds"]}
        summaries={}
        for name in ("previous","candidate"):
            raw=call("run","--rm","--no-deps","--pull","never",name,cutoff).stdout
            line,=[v for v in raw.splitlines() if v.startswith(b"ATTENTION ")]
            summaries[name]=json.loads(line.removeprefix(b"ATTENTION "))
        old,new=summaries.values();assert set(new)==set(old)|{"oldestWaitingSince"} and all(old[k]==new[k] for k in old)
        unknown=[r for r in rows if r[4]=="UNKNOWN"];assert len(unknown)==old["refundUnknown"]==1
        assert instant(new["oldestWaitingSince"]["refundUnknown"])==min(instant(r[5]) for r in unknown)
        assert json.loads(sql(query,"roll_api"))==rows
        receipt.update(passed=True,unchangedCounts=old,oldestWaitingSince=new["oldestWaitingSince"],cutoff=cutoff,refundRows=len(rows),refundsUnchanged=True,readOnly=True,externalPaymentsContacted=False)
    finally:
        call("down","--volumes","--remove-orphans")
        label="label=com.docker.compose.project="+project
        for ls in (["ps","-a"],["volume","ls"],["network","ls"]):assert not subprocess.check_output([*cli,*ls,"--filter",label,"-q"]).strip()
        receipt["projectClean"]=True
        (out/"result.json").write_text(json.dumps(receipt,indent=2)+"\n")
    print("Restored order reader matched the earlier counts and the persisted refund timestamp.")

if __name__=="__main__":
    if not __debug__:raise SystemExit("Assertions must be enabled")
    main()
