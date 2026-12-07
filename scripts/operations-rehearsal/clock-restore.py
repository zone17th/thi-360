"""Rehearse a grant-clock restore from a retained, synthetic pre-upgrade fixture dump.
Run only on disposable data. This checks ROLL source preservation; it does not qualify a rollback writer.
"""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import time

import cutover
import recovery

def sha(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f,'sha256').hexdigest()

def main():
    if not __debug__:raise SystemExit('Run with Python assertions enabled')
    p=argparse.ArgumentParser(description=__doc__)
    for name in ('old','new','legacy-dump','output'):
        p.add_argument('--'+name, type=Path,required=True)
    p.add_argument('--dump-sha256',required=True,help='Digest from the prior two-JAR rehearsal')
    args=p.parse_args()
    legacy=args.legacy_dump.resolve(strict=True)
    if sha(legacy)!=args.dump_sha256 or legacy.read_bytes()[:5]!=b'PGDMP':
        p.error('The input is not the expected fixture archive')
    out=args.output.resolve();out.mkdir(exist_ok=False)
    jars={k:getattr(args,k).resolve(strict=True) for k in ('old','new')}
    hashes={k:sha(v) for k,v in jars.items()}
    if len(set(hashes.values()))!=2:raise ValueError('Expected distinct JARs')
    project='uni3037-clock-'+secrets.token_hex(6)
    cli=['docker','--context','desktop-linux']
    images,origins=cutover.cached_images(cli)
    cfg=cutover.config(project,images,jars)
    services=cfg['services']
    cfg['services']={n:services[n] for n in ('pg','redis','minio','new','restored-api','restored-worker')}
    classes=out/'classes';recovery.compile_probe(jars['new'],classes)
    cfg['services']['grant-read']=recovery.grant_read_service(images['java'],jars['new'],classes)
    cfg['services']['replay']=recovery.replay_service(images['java'],jars['new'],classes)
    spec=out/'compose.json';spec.write_text(json.dumps(cfg),encoding='utf8')
    prefix=[*cli,'compose','-p',project,'-f',str(spec)]
    env=dict(os.environ)
    keys=['POSTGRES_PASSWORD','ROLL_BOOT_PASSWORD','ROLL_API_PASSWORD','ROLL_WORKER_PASSWORD','ROLL_REPLAY_PASSWORD',
          'MINIO_ROOT_PASSWORD','THI360_CTX_SECRET','THI360_TOKEN_PEPPER','THI360_FILE_ENC_KEY','THI360_VNPAY_MOCK_SECRET']
    for k in keys:env[k]=base64.b64encode(secrets.token_bytes(32)).decode()
    env['MINIO_ROOT_PASSWORD']=secrets.token_hex(32)
    env.update(MINIO_ROOT_USER='rolltest',THI360_S3_ACCESS_KEY='rolltest',THI360_S3_SECRET_KEY=env['MINIO_ROOT_PASSWORD'],
               SPRING_FLYWAY_PASSWORD=env['POSTGRES_PASSWORD'])
    receipt=dict(project=project,jars=hashes,images=images,imageSources=origins,legacyDumpSha256=sha(legacy))
    def call(*argv,data=None,ok=True):
        proc=subprocess.run([*prefix,*argv],env=env,input=data,capture_output=True,timeout=180)
        if ok and proc.returncode:
            msg=proc.stderr.decode(errors='replace')[-3000:]
            for key in keys:msg=msg.replace(env[key],'[redacted]')
            raise RuntimeError(f'{argv[0]} exited {proc.returncode}: {msg}')
        return proc
    def sql(db,query,reader=None):
        role='roll_'+reader if reader else 'postgres'
        return call('exec','-T','pg','psql','-XAt','-v','ON_ERROR_STOP=1','-U',role,'-d',db,data=query.encode())
    def restore(db,path):
        call('exec','-T','pg','pg_restore','--exit-on-error','--single-transaction','-U','postgres','-d',db,data=path.read_bytes())
    def fresh(db):
        sql('postgres','create database '+db+' template template0')
    def start(name):
        call('up','-d','--no-deps','--pull','never',name)
    def logs(name):
        return call('logs','--no-color',name).stdout
    def boot(name):
        start(name);limit=time.monotonic()+140
        while time.monotonic()<limit:
            raw=logs(name)
            if b'Started Thi360Application' in raw:return True,raw
            if b'Application run failed' in raw or b'APPLICATION FAILED TO START' in raw:return False,raw
            time.sleep(1)
        raise TimeoutError(name+' did not finish starting')
    def safe_log(name,raw):
        for key in keys:raw=raw.replace(env[key].encode(),b'[redacted]')
        path=out/(name+'.log');path.write_bytes(raw);return sha(path)
    def checked_readers(db):
        # These roles own no database, table or sequence, and cannot execute app security definers.
        sql(db,"""do $$ declare r record;begin for r in select p.oid::regprocedure sig from pg_proc p
            join pg_namespace n on n.oid=p.pronamespace where p.prosecdef and n.nspname not like 'pg_%'
            and n.nspname<>'information_schema' loop execute format('revoke execute on function %s from public',r.sig);end loop;end $$;""")
        for role in ('api','worker'):
            q="""select current_user,current_setting('transaction_read_only'),
                (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname not like 'pg_%'
                 and n.nspname<>'information_schema' and c.relkind in ('r','p') and
                 (has_table_privilege(c.oid,'INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER') or has_any_column_privilege(c.oid,'INSERT,UPDATE'))),
                (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where p.prosecdef and n.nspname not like 'pg_%'
                 and n.nspname<>'information_schema' and has_function_privilege(p.oid,'EXECUTE'))"""
            assert sql(db,q,role).stdout.strip()==('roll_'+role+'|on|0|0').encode()
    def history(db):
        return sql(db,"select version,script,checksum,success from shared.flyway_schema_history where version is not null order by installed_rank").stdout.decode().splitlines()
    def versions(jar):
        import zipfile
        with zipfile.ZipFile(jar) as z:
            return sorted(m[1].replace('_','.') for f in z.namelist() if f.startswith('BOOT-INF/classes/db/migration/')
                and '$' not in f and (m:=re.fullmatch(r'V([0-9_]+)__.+\.(sql|class)',Path(f).name)))
    def audit_roles(db):
        row=sql(db,"""select not rolcanlogin and not rolsuper and not rolcreaterole,
            not pg_has_role('roll_api',oid,'MEMBER') and not pg_has_role('roll_worker',oid,'MEMBER')
            from pg_roles where rolname='thi360_audit_maint'""").stdout.strip()
        owned=sql(db,"""select c.relname from pg_class c join pg_namespace n on c.relnamespace=n.oid
            where n.nspname='audit' and c.relkind in ('r','p') and pg_get_userbyid(c.relowner)='thi360_audit_maint' order by c.relname""").stdout.decode().splitlines()
        assert row==b't|t' and 'audit_event_archive' in owned and 'audit_event' in owned
        return owned
    try:
        for name in ('pg','redis','minio'):start(name)
        limit=time.monotonic()+60
        while call('exec','-T','pg','pg_isready','-U','postgres','-d','source',ok=False).returncode:
            if time.monotonic()>limit:raise TimeoutError('Postgres readiness')
            time.sleep(1)
        sql('postgres','create role roll_audit nologin;create role thi360_audit_maint nologin;grant thi360_audit_maint to roll_audit with inherit false, set true')
        for role in ('api','worker','boot','replay'):
            sql('postgres',"create role roll_"+role+" login password '"+env['ROLL_'+role.upper()+'_PASSWORD']+"';grant pg_read_all_data to roll_"+role)
            if role in ('api','worker'):sql('postgres',"alter role roll_"+role+" set default_transaction_read_only=on")
        restore('source',legacy)
        before=history('source');old=recovery.view(sql,'source',recovery.LEGACY)
        assert sorted(x.split('|')[0] for x in before)==versions(jars['old'])
        original_owners=audit_roles('source')
        assert len(old['grades'])==1 and len(old['archived'])==2 and any(r['state']=='UNKNOWN' and r['amount_vnd']==10000 for r in old['refunds'])
        assert sql('source',"select to_regclass('commerce.purchase_grant_clock') is null").stdout.strip()==b't'
        # Keep object ACLs from the dump. Only the candidate uses the original bootstrap profile.
        ready,raw=boot('new');receipt['candidateBootLog']=safe_log('new',raw)
        if not ready:raise RuntimeError('Candidate could not migrate the retained fixture; see new.log')
        call('stop','new')
        new=history('source')
        assert new[:len(before)]==before and new[-1].startswith('202612031118|') and new[-1].endswith('|t')
        assert sorted(x.split('|')[0] for x in new)==versions(jars['new']) and all(x.endswith('|t') for x in new)
        current_owners=audit_roles('source');assert set(original_owners)<=set(current_owners)
        assert recovery.view(sql,'source',recovery.LEGACY)==old
        assert sql('source',"select count(*) from commerce.purchase_grant_clock").stdout.strip()==b'0'
        receipt['migration']=dict(before=len(before),after=len(new),last=new[-1],prefixIdentical=True,legacyClockCount=0)
        seed=(recovery.HERE/'candidate-records.sql').read_text('utf8')
        sql('source',seed.replace(":'blob_digest'","'"+hashlib.sha256(recovery.PNG).hexdigest()+"'").replace(':blob_size',str(len(recovery.PNG))))
        sql('source',(recovery.HERE/'grant-clock-records.sql').read_text('utf8'))
        sql('source','grant insert on reporting.cash_order_history,reporting.cash_movement to roll_replay; grant update on reporting.cash_checkpoint to roll_replay')
        initial=recovery.view(sql,'source',recovery.JOINED)
        def replay(mode,ok=True):
            return call('run','--rm','--no-deps','--pull','never','replay',mode,ok=ok)
        assert replay('interrupt',False).returncode==75 and recovery.view(sql,'source',recovery.JOINED)==initial
        replay('replay')
        accepted=recovery.view(sql,'source',recovery.JOINED);recovery.inspect_candidate(accepted)
        for _ in range(2):
            replay('replay');assert recovery.view(sql,'source',recovery.JOINED)==accepted
        sql('postgres','alter role roll_replay nologin; alter role roll_boot nologin')
        expected=recovery.grant_read(call,'source')
        receipt['replay']=dict(interruptExit=75,unchangedReplays=2,checkpoint=accepted['cursor'])
        for db,omit in [('candidate_copy',False),('missing_clock_copy',True)]:
            path=out/(db+'.dump')
            args=['--exclude-table-data=commerce.purchase_grant_clock'] if omit else []
            dump=call('exec','-T','pg','pg_dump','-Fc','-U','postgres',*args,'source').stdout
            assert dump.startswith(b'PGDMP');path.write_bytes(dump)
            fresh(db);restore(db,path);checked_readers(db)
            state=recovery.view(sql,db,recovery.JOINED)
            if omit:
                assert state['grantClocks']==[] and all(state[k]==accepted[k] for k in accepted if k!='grantClocks')
                try:recovery.inspect_candidate(state)
                except ValueError as err:
                    if 'Missing, duplicated or inferred' not in str(err):raise
                    receipt['negative']=dict(rejected=str(err),dumpSha256=sha(path),onlyMissing='commerce.purchase_grant_clock')
                else:raise AssertionError('An archive missing its frozen clocks passed')
            else:
                assert state==accepted and history(db)==new and audit_roles(db)==current_owners
                recovery.inspect_candidate(state)
                actual=recovery.grant_read(call,db);assert actual==expected
                receipt['restored']=dict(database=db,dbRole='roll_api',dumpSha256=sha(path),tablesOrViews=len(state),
                    clocks=state['grantClocks'],items=state['purchasedItems'],projection=actual,sourceAndRestoreIdentical=True)
        fresh('restored');restore('restored',legacy);checked_readers('restored')
        assert history('restored')==before and recovery.view(sql,'restored',recovery.LEGACY)==old
        assert audit_roles('restored')==original_owners
        receipt['auditOwnership']=dict(role='thi360_audit_maint',login=False,applicationRolesAreMembers=False,
            legacy=original_owners,candidate=current_owners,identicalAfterRestore=True)
        receipt['stockCold']={}
        for name in ('restored-api','restored-worker'):
            ready,raw=boot(name);loghash=safe_log(name,raw);call('stop',name)
            denied=b'insert into shared.system_setting' in raw.lower() and (b'read-only' in raw.lower() or b'permission denied' in raw.lower())
            if not ready and not denied:raise RuntimeError('Unclassified stock startup result: '+name)
            receipt['stockCold'][name]=dict(ready=ready,catalogInsertDenied=denied,logSha256=loghash)
        assert recovery.view(sql,'restored',recovery.LEGACY)==old
        receipt['scope']='Backup, importer and app projection only; stock cold readiness is reported separately. No PSP commands, no writer qualification and no production release.'
    finally:
        call('down','--volumes','--timeout','10','--remove-orphans')
        label='label=com.docker.compose.project='+project
        for cmd in (['ps','-a'],['volume','ls'],['network','ls']):
            assert not subprocess.check_output([*cli,*cmd,'--filter',label,'-q']).strip()
        receipt['projectClean']=True
        (out/'receipt.json').write_text(json.dumps(receipt,indent=2)+'\n',encoding='utf8')

if __name__=='__main__':main()
