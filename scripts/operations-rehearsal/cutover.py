"""Create a pair of isolated Docker networks and rehearse an upgrade using two local JARs."""
import argparse
import hashlib
import json
import secrets
import subprocess
import zipfile
from pathlib import Path
from measure108 import measure

# Keep the PostgreSQL major, Node variant and MinIO release (including its bundled mc).
# A stopped Compose stack may still own a usable local image after its tag was removed.
TAGS = {
    "pg": ("postgres:16-alpine", "postgres:16"),
    "redis": ("redis:7-alpine", "redis:7.2-alpine", "redis:7"),
    "minio": ("minio/minio:RELEASE.2025-09-07T16-13-09Z", "quay.io/minio/minio:RELEASE.2025-09-07T16-13-09Z"),
    "java": ("quay.io/keycloak/keycloak:26.4",),
    "probe": ("node:22-bookworm-slim", "node:22.23.3-bookworm-slim"),
}

def cached_images(docker, tags=None):
    def local_id(ref):
        result=subprocess.run([*docker,'image','inspect','--format','{{.Id}}',ref],capture_output=True,text=True)
        return result.stdout.strip() if result.returncode==0 else None
    images, origins, containers = {}, {}, None
    for service, refs in (TAGS if tags is None else tags).items():
        for ref in refs:
            image=local_id(ref)
            if image:
                images[service], origins[service] = image, ref
                break
        if service in images: continue
        if containers is None:
            ids=subprocess.check_output([*docker,'ps','-aq','--filter','label=com.docker.compose.project'],text=True).split()
            containers=[]
            if ids:
                # Never inspect or record the environment of another stack.
                rows=subprocess.check_output([*docker,'container','inspect','--format','{{.Config.Image}} {{.Image}}',*ids],text=True)
                containers=[row.split() for row in rows.splitlines() if row.strip()]
        for ref in refs:
            match=next((digest for requested,digest in containers if requested==ref and local_id(digest)==digest),None)
            if match:
                images[service], origins[service] = match, 'existing container: '+ref
                break
        if service not in images:
            raise SystemExit('No compatible cached image for '+service+' ('+', '.join(refs)+'); nothing was pulled or started')
    return images, origins

def config(project, images, jars, rollback=None, check_candidate_read=False, bootstrap_stock=None):
    def svc(image,net='app',**options):
        return dict(image=images[image],pull_policy='never',networks=[net],**options)
    services=dict(pg=svc('pg',environment=['POSTGRES_PASSWORD','POSTGRES_DB=source','POSTGRES_INITDB_ARGS=--auth-host=scram-sha-256'],volumes=['db:/var/lib/postgresql/data']),
        redis=svc('redis',tmpfs=['/data']),minio=svc('minio',command=['server','/data'],environment=['MINIO_ROOT_USER','MINIO_ROOT_PASSWORD'],volumes=['objects:/data']),
        ledger=svc('probe','rail',entrypoint=['node','/ledger.cjs'],environment=['ROLL_LEDGER_KEY','ROLL_QUERY_KEY'],volumes=[str(Path(__file__).with_name('ledger108.cjs'))+':/ledger.cjs:ro','ledger:/ledger']),
        observer=svc('probe','rail',entrypoint=['sleep','infinity'],environment=['ROLL_LEDGER_KEY']),
        reconciler=svc('probe','rail',entrypoint=['sleep','infinity'],environment=['ROLL_QUERY_KEY']),
        probe=svc('probe',entrypoint=['sleep','infinity']))
    for name, jar in jars.items():
        services[name]=svc('java',entrypoint=['/usr/bin/java','-Xmx768m','-jar','/app.jar'],environment=[
            'SPRING_PROFILES_ACTIVE=api','THI360_DB_URL=jdbc:postgresql://pg:5432/source','THI360_DB_USER=roll_boot','THI360_DB_PASSWORD=${ROLL_BOOT_PASSWORD}',
            'SPRING_FLYWAY_USER=postgres','SPRING_FLYWAY_PASSWORD','THI360_AUDIT_APP_ROLE=roll_audit','THI360_REDIS_HOST=redis',
            'SPRING_DATA_REDIS_HOST=redis','THI360_KC_REALM=roll','THI360_KC_URL=http://127.0.0.1:1','THI360_VNPAY_MODE=MOCK','THI360_VNPAY_MOCK_SECRET',
            'THI360_VNPAY_MOCK_TMN_CODE=ROLL','THI360_CTX_SECRET','THI360_TOKEN_PEPPER','THI360_FILE_ENC_KEY','THI360_S3_ENDPOINT=http://minio:9000',
            'THI360_S3_BUCKET=roll','THI360_S3_ACCESS_KEY','THI360_S3_SECRET_KEY'],volumes=[str(jar)+':/app.jar:ro'])
    old=services['old']
    for profile in ('api','worker'):
        services['restored-'+profile]={**old,'environment':[v.replace('/source','/restored').replace('ACTIVE=api','ACTIVE='+profile).replace('USER=roll_boot','USER=roll_'+profile).replace('ROLL_BOOT_PASSWORD','ROLL_'+profile.upper()+'_PASSWORD') for v in old['environment'] if not v.startswith(('SPRING_FLYWAY_','THI360_S3_ACCESS_KEY','THI360_S3_SECRET_KEY'))]+['SPRING_FLYWAY_ENABLED=false','THI360_S3_ACCESS_KEY=unissued-reader','THI360_S3_SECRET_KEY=unissued-reader']}
        if rollback:
            services['reader-'+profile]={**services['restored-'+profile], 'volumes':[str(rollback)+':/app.jar:ro']}
    services['minio-restore']={**services['minio'],'volumes':['restored-objects:/data']}
    if bootstrap_stock:
        services['bootstrap-stock']={**old,'volumes':[str(bootstrap_stock)+':/app.jar:ro'],
            'environment':[v.replace('USER=roll_boot','USER=roll_stock_boot').replace('ROLL_BOOT_PASSWORD','ROLL_STOCK_PASSWORD') for v in old['environment']]}
        for profile,name in [('api','old'),('worker','prestage-worker')]:
            restored=services['restored-'+profile]
            services[name]={**restored,'environment':[v.replace('/restored','/source') for v in restored['environment']]}
        services['prestage-worker']['environment'].append('THI360_COMMERCE_FULFILLMENT_RETRY_INTERVAL=PT4S')
    if check_candidate_read:
        api=services['restored-api']
        services['candidate-read-api']={**api, 'volumes':services['new']['volumes'],
            'environment':[v.replace('/restored','/candidate_copy').replace('://minio:', '://minio-restore:') for v in api['environment']]}
    return dict(name=project,services=services,networks={n:{'internal':True} for n in ('app','rail')},volumes={n:{} for n in ('db','objects','restored-objects','ledger')})

def verify_legacy_reader(original, reader):
    allowed='BOOT-INF/classes/vn/unicom/thi360/identity/application/PermissionCatalogSync.class'
    with zipfile.ZipFile(original) as old, zipfile.ZipFile(reader) as new:
        def contents(jar):
            names=[entry.filename for entry in jar.infolist() if not entry.is_dir()]
            if len(names)!=len(set(names)): raise ValueError('duplicate JAR entries')
            return set(names)
        names=contents(old)
        if names!=contents(new) or allowed not in names: raise ValueError('legacy reader content list differs')
        changed=set()
        for name in names:
            with old.open(name) as a,new.open(name) as b:
                if hashlib.file_digest(a,'sha256').digest()!=hashlib.file_digest(b,'sha256').digest():
                    changed.add(name)
        if changed!={allowed}: raise ValueError('legacy reader must differ only in '+allowed)
        return len(names)

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--old", required=True, type=Path)
    p.add_argument("--new", required=True, type=Path)
    p.add_argument("--rollback-reader", type=Path, help="Optional, separately built legacy reader; keep the unmodified old JAR as the negative control")
    p.add_argument("--bootstrap-stock", type=Path, help="Initialize with the historical JAR, then stage --old on the same old-schema DB before the upgrade")
    p.add_argument("--check-candidate-read", action="store_true", help="Also require the exact candidate API to read its post-upgrade restore with a read-only role")
    p.add_argument("--boot-timeout", type=int, default=420, metavar="SECONDS",
                   help="Seconds to observe each JVM startup on the disposable host (30–1200; default 420)")
    p.add_argument("--output", required=True, type=Path, help="Fresh evidence directory")
    args=p.parse_args()
    if not 30 <= args.boot_timeout <= 1200:
        p.error("--boot-timeout must be between 30 and 1200 seconds")
    out=args.output.resolve()
    if out.exists(): p.error("output already exists")
    jars={k:v.resolve(strict=True) for k,v in {"old":args.old,"new":args.new}.items()}
    def sha(path):
        with path.open("rb") as file: return hashlib.file_digest(file,"sha256").hexdigest()
    inputs={k:sha(v) for k,v in jars.items()}
    if len(set(inputs.values())) != 2: p.error("old and candidate must be distinct builds")
    reader=args.rollback_reader.resolve(strict=True) if args.rollback_reader else None
    if reader:
        inputs['rollbackReader']=sha(reader)
        if len(set(inputs.values()))!=3: p.error("rollback reader must be a distinct legacy build")
        verify_legacy_reader(jars['old'],reader)
    stock=args.bootstrap_stock.resolve(strict=True) if args.bootstrap_stock else None
    if stock:
        if reader:p.error("Choose either a pre-upgrade compatibility step or a separate post-restore reader")
        inputs['bootstrapStock']=sha(stock)
        if len(set(inputs.values()))!=3:p.error("Historical, staged predecessor and candidate must be distinct")
        verify_legacy_reader(stock,jars['old'])
    docker=["docker","--context","desktop-linux"]
    images, origins=cached_images(docker)
    project="uni3037-rehearsal-"+secrets.token_hex(6)
    for cmd in (["ps","-a"], ["volume","ls"], ["network","ls"]):
        if subprocess.check_output([*docker,*cmd,"-q","--filter","label=com.docker.compose.project="+project]).strip():
            raise RuntimeError("Project collision")
    try: report=measure(config(project,images,jars,reader,args.check_candidate_read,stock),out,project,boot_timeout=args.boot_timeout)
    finally:
        if out.is_dir(): (out/"artifacts.json").write_text(json.dumps(dict(project=project,inputs=inputs,images=images,imageSources=origins),indent=2))
    if not (report['restored-api']['ready'] and report['restored-worker']['ready']):
        print('Rollback unavailable: the exact --old JAR failed the cold API or worker check. Evidence: '+str(out))
        return 3
    return 0

if __name__=="__main__": raise SystemExit(main())
