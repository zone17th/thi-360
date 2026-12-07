import base64, hashlib, json, os, re, secrets, subprocess, time, zipfile
from pathlib import Path
import recovery
import object_backup
import pending_refunds
from urllib.parse import quote

def measure(cfg,out,project,*,boot_timeout=420):
    out.mkdir(exist_ok=False)
    candidate=Path(cfg['services']['new']['volumes'][0].removesuffix(':/app.jar:ro'))
    recovery.compile_probe(candidate,out/'probe')
    cfg['services']['replay']=recovery.replay_service(cfg['services']['new']['image'],candidate,out/'probe')
    cfg['services']['grant-read']=recovery.grant_read_service(cfg['services']['new']['image'],candidate,out/'probe')
    worker=cfg['services']['restored-worker']
    cfg['services']['warm-worker']={**worker, 'environment':[
        v.replace('/restored','/warm_cycle') for v in worker['environment']
    ]+['THI360_COMMERCE_FULFILLMENT_RETRY_INTERVAL=PT4S','SPRING_TASK_SCHEDULING_POOL_SIZE=4']}
    spec=out/'compose.json'
    spec.write_text(json.dumps(cfg),encoding='utf-8')
    prefix=['docker','--context','desktop-linux','compose','-p',project,'-f',str(spec)]
    env=dict(os.environ)
    keys=('POSTGRES_PASSWORD','ROLL_BOOT_PASSWORD','ROLL_API_PASSWORD','ROLL_WORKER_PASSWORD','ROLL_REPLAY_PASSWORD','MINIO_ROOT_PASSWORD','ROLL_LEDGER_KEY','ROLL_QUERY_KEY','THI360_CTX_SECRET','THI360_TOKEN_PEPPER','THI360_FILE_ENC_KEY','THI360_VNPAY_MOCK_SECRET')
    staged='bootstrap-stock' in cfg['services']
    if staged:keys+=('ROLL_STOCK_PASSWORD',)
    for k in keys:
        env[k]=base64.b64encode(secrets.token_bytes(32)).decode()
    # mc's MC_HOST alias accepts a URL; use an unambiguous URL-safe credential for this disposable store.
    env['MINIO_ROOT_PASSWORD']=secrets.token_hex(32)
    env.update(SPRING_FLYWAY_PASSWORD=env['POSTGRES_PASSWORD'],MINIO_ROOT_USER='rolltest',THI360_S3_ACCESS_KEY='rolltest',THI360_S3_SECRET_KEY=env['MINIO_ROOT_PASSWORD'])
    receipt={'bootTimeoutSeconds':boot_timeout}
    def call(*args,data=None,ok=True):
        p=subprocess.run([*prefix,*args],env=env,capture_output=True,input=data,timeout=150)
        with (out/'exits.jsonl').open('a') as log: log.write(json.dumps({'operation':args[0],'exit':p.returncode})+'\n')
        if ok and p.returncode:
            error=p.stderr.decode(errors='replace')[-1600:]
            for k in keys:
                for secret in (env[k],quote(env[k],safe='')): error=error.replace(secret,'[redacted]')
            raise RuntimeError('compose '+args[0]+' exit '+str(p.returncode)+': '+error)
        return p
    def sql(db,q,reader=False,ok=True):
        role='roll_'+reader if reader else 'postgres'
        return call('exec','-T','-e','PGPASSWORD='+env['ROLL_'+reader.upper()+'_PASSWORD' if reader else 'POSTGRES_PASSWORD'],'pg','psql',
            '-XAt','-h','127.0.0.1','-U',role,'-d',db,'-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose',data=q.encode(),ok=ok)
    def expect(value,reason):
        if not value: raise ValueError(reason)
    def until(check,reason,limit=100):
        end=time.monotonic()+limit
        while time.monotonic()<end:
            if check(): return
            time.sleep(1)
        raise TimeoutError(reason)
    def app(name):
        call('up','-d','--no-deps','--pull','never',name)
        cid=call('ps','-a','-q',name).stdout.decode().strip()
        expect(re.fullmatch(r'[0-9a-f]{12,64}',cid),'missing container ID for '+name)
        def started():
            p=call('logs','--no-color',name)
            if b'APPLICATION FAILED TO START' in p.stdout or b'Application run failed' in p.stdout: raise ValueError(name+' startup failed')
            state=subprocess.check_output(['docker','--context','desktop-linux','inspect','--format','{{.State.Status}}',cid]).strip()
            if state in (b'exited',b'dead'): raise ValueError(name+' exited before readiness')
            return b'Started Thi360Application' in p.stdout
        until(started,name+' boot',boot_timeout)
        receipt[name+'Boot']=True
    def history(db):
        return sql(db,"select installed_rank,version,script,coalesce(checksum::text,''),success from shared.flyway_schema_history where version is not null order by installed_rank").stdout.decode().splitlines()
    def expected(name):
        jar=cfg['services'][name]['volumes'][0].removesuffix(':/app.jar:ro')
        with zipfile.ZipFile(jar) as z:
            files=[Path(x).name for x in z.namelist() if x.startswith('BOOT-INF/classes/db/migration/')]
        return sorted((m[1].replace('_','.') for f in files if '$' not in f and (m:=re.fullmatch(r'V([0-9_]+)__.+\.(sql|class)',f))),key=lambda s:[int(i) for i in s.split('.')])
    def snapshot(db,name):
        p=call('exec','-T','pg','pg_dump','-U','postgres','-Fc',db)
        dst=out/(name+'.dump')
        expect(p.stdout.startswith(b'PGDMP'),'not a custom dump')
        dst.write_bytes(p.stdout)
        receipt[name+'DumpSha256']=hashlib.sha256(p.stdout).hexdigest()
        return dst
    def effects(db,role):
        return sql(db,"select id,vnp_request_id,state,amount_vnd from commerce.refund order by id;select id,order_id,state,amount_vnd,is_duplicate from commerce.payment order by id;select id,state,amount_due_vnd from commerce.purchase_order order by id;select count(*) from commerce.entitlement_grant;select count(*) from commerce.entitlement_usage",role).stdout.decode().splitlines()
    def acl(db,expected_effects):
        for role in ('api','worker'):
            expect(effects(db,role)==expected_effects,'business rows or counters changed in '+db)
            for table in ('commerce.entitlement_grant','commerce.entitlement_usage','commerce.payment','commerce.refund','shared.system_setting'):
                p=sql(db,'delete from '+table+' where false',role,False)
                expect(p.returncode!=0 and b'42501' in p.stderr,'missing privilege denial '+table)
            rights=sql(db,"select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname not like 'pg_%' and n.nspname <> 'information_schema' and c.relkind in ('r','p') and has_table_privilege(c.oid,'INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER');select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where p.prosecdef and n.nspname not like 'pg_%' and has_function_privilege(p.oid,'EXECUTE')",role)
            expect(rights.stdout.splitlines()==[b'0',b'0'],'residual writer rights: '+role)
            narrow_rights=sql(db,"""select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
                where n.nspname not like 'pg_%' and n.nspname <> 'information_schema'
                and c.relkind in ('r','p') and has_any_column_privilege(c.oid,'INSERT,UPDATE');
                select count(*) from pg_sequence s join pg_class c on c.oid=s.seqrelid join pg_namespace n on n.oid=c.relnamespace
                where n.nspname not like 'pg_%' and n.nspname <> 'information_schema'
                and has_sequence_privilege(s.seqrelid,'USAGE,UPDATE')""",role)
            expect(narrow_rights.stdout.splitlines()==[b'0',b'0'],'column or sequence write permission: '+role)
            receipt[db+role+'NarrowAcl']={'writableColumnsTables':0,'writableSequences':0}
            receipt[db+role+'Acl']={'dmlDenied':5,'sqlstate':'42501','effectiveTableWriters':0,'callableAppSecurityDefiners':0}
    def js(service,code):
        return call('exec','-T',service,'node','-e',code).stdout.decode().strip()
    def appearance(service):
        response=json.loads(js('probe',"fetch('http://"+service+":8080/api/v1/appearance',{signal:AbortSignal.timeout(15000)}).then(async r=>console.log(JSON.stringify([r.status,await r.json()])))"))
        expect(response[0]==200 and response[1]['version']==37 and response[1]['mode']=='dark'
               and response[1]['palette']['presetId']=='ocean-balanced','reader returned fallback or wrong restore')
        return {'status':response[0],'version':response[1]['version'],'mode':response[1]['mode']}
    def mounted_jar(service):
        raw=call('exec','-T',service,'/usr/bin/sha256sum','/app.jar').stdout.decode().strip()
        digest,entry=raw.split()
        expect(entry=='/app.jar' and re.fullmatch('[a-f0-9]{64}',digest),'missing mounted binary checksum')
        jar=Path(cfg['services'][service]['volumes'][0].removesuffix(':/app.jar:ro'))
        with jar.open('rb') as f:expect(hashlib.file_digest(f,'sha256').hexdigest()==digest,'mounted JAR differs: '+service)
        return digest
    def ledger(method,path):
        return js('observer',"fetch('http://ledger:8737/"+path+"',{method:'"+method+"',headers:{authorization:process.env.ROLL_LEDGER_KEY}}).then(async r=>console.log(r.status,await r.text()))")
    command='10800000000040008000000000000006'
    def lookup(reference):
        expect(re.fullmatch(r'[0-9a-f]{32}',reference),'invalid PSP reference')
        return json.loads(js('reconciler',"fetch('http://ledger:8737/receipts/"+reference+
            "',{headers:{authorization:process.env.ROLL_QUERY_KEY},signal:AbortSignal.timeout(5000)})"+
            ".then(async r=>console.log(JSON.stringify([r.status,r.ok?await r.json():null])))"))
    late_command='10800000000040008000000000000036'
    def refunds(db):
        return recovery.view(sql,db,{'refunds':recovery.LEGACY['refunds']})['refunds']
    def catalog(db):
        return sql(db,"select code,bit_index,scope,name,group_code,description from identity.permission order by code; select role_id,permission_id from identity.role_permission order by role_id,permission_id; select key,value from shared.system_setting where key='identity.permission_upgrade.content_admin_defaults'").stdout
    def secured_db(db):
        sql(db,"revoke create,temporary on database "+db+" from public; revoke create on schema public from public; DO $$ DECLARE f regprocedure; BEGIN FOR f IN SELECT p.oid::regprocedure FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE p.prosecdef AND n.nspname NOT LIKE 'pg_%' LOOP EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC',f); END LOOP; END $$;")
    def obj(*args,data=None,service='minio',ok=True):
        # The CLI already ships inside this specific cached MinIO image. No additional image or public port.
        alias='http://rolltest:'+quote(env['MINIO_ROOT_PASSWORD'],safe='')+'@127.0.0.1:9000'
        return call('exec','-T','-e','MC_HOST_roll='+alias,service,'mc','--config-dir','/tmp/roll-mc',*args,data=data,ok=ok)
    blob_key='roll/'+recovery.BUCKET+'/support/'+recovery.FILE
    try:
        call('up','-d','--pull','never','pg','redis','minio','ledger','observer','probe','reconciler')
        until(lambda:sql('source','select 1',ok=False).returncode==0,'PG readiness')
        sql('source',"create role roll_audit nologin; create schema identity; create schema shared;")
        for role in ('boot','api','worker'):
            sql('source',"create role roll_"+role+" login password '"+env['ROLL_'+role.upper()+'_PASSWORD']+"'; grant pg_read_all_data to roll_"+role)
        sql('source',"alter default privileges for role postgres in schema identity,shared grant insert,update on tables to roll_boot")
        if staged:
            sql('source',"create role roll_stock_boot login password '"+env['ROLL_STOCK_PASSWORD']+"'; grant pg_read_all_data to roll_stock_boot; alter default privileges for role postgres in schema identity,shared grant insert,update on tables to roll_stock_boot")
        expect(ledger('GET','commands')=='200','ledger not empty')
        # Probe a live disposable peer by numeric address; DNS failure alone cannot prove isolation.
        ledger_id=call('ps','-q','ledger').stdout.decode().strip()
        def inspect(*args):
            return json.loads(subprocess.check_output(['docker','--context','desktop-linux',*args]))[0]
        rail=project+'_rail'
        for n in ('app','rail'): expect(inspect('network','inspect',project+'_'+n)['Internal'],'external network')
        address=inspect('inspect',ledger_id)['NetworkSettings']['Networks'][rail]['IPAddress']
        for service,reachable in [('observer',True),('probe',False)]:
            result=js(service,"fetch('http://"+address+":8737/health',{signal:AbortSignal.timeout(2500)}).then(r=>console.log(r.status)).catch(e=>console.log(e.cause?.code||e.name))")
            expect(result=='200' if reachable else result in ('TimeoutError','ENETUNREACH','EHOSTUNREACH','ETIMEDOUT'),'network '+service+': '+result)
            receipt[service+'RailTCP']=result
        # Positive/negative controls before the provider fence: a refusal afterwards alone
        # cannot distinguish an observation-only credential from a send credential.
        rcid=call('ps','-q','reconciler').stdout.decode().strip()
        observer=inspect('inspect',rcid)
        envkeys={x.split('=',1)[0] for x in observer['Config']['Env']}
        expect(set(observer['NetworkSettings']['Networks'])=={rail} and 'ROLL_QUERY_KEY' in envkeys
               and not (envkeys & (set(keys)-{'ROLL_QUERY_KEY'})),'unexpected reconciler privileges')
        deny=js('reconciler',"fetch('http://ledger:8737/commands/"+command+
            "',{method:'POST',headers:{authorization:process.env.ROLL_QUERY_KEY}}).then(r=>console.log(r.status))")
        expect(deny=='403' and lookup(command)==[404,None] and ledger('GET','commands')=='200','read-only PSP control')
        receipt['pspQueryControl']={'sendBeforeFence':403,'lookupBeforeReceipt':404,'commandsBeforeSeed':0}
        first='bootstrap-stock' if staged else 'old'
        app(first)
        java=call('exec','-T',first,'/usr/bin/java','-version')
        expect(b'version "21.' in java.stderr+java.stdout,'container JVM is not Java 21')
        old=history('source')
        expect([r.split('|')[1] for r in old]==expected('old'),'old migration order')
        if staged:bridge=receipt['preUpgradeCompatibility']={'stockJar':mounted_jar(first)}
        call('stop',first)
        if staged:
            sql('postgres',"alter role roll_stock_boot nologin password null; select pg_terminate_backend(pid) from pg_stat_activity where usename='roll_stock_boot'")
            revoked=sql('postgres',"select rolcanlogin,rolpassword is null,(select count(*) from pg_stat_activity where usename='roll_stock_boot') from pg_authid where rolname='roll_stock_boot'").stdout.strip()
            expect(revoked==b'f|t|0','historical role was not drained and revoked')
            bridge['stockRoleClosed']=True
        # Empty legacy database, before any rehearsal business data exists. A warm worker will
        # start here without ever receiving bootstrap credentials or access to a writable order.
        sql('postgres','create database warm_cycle template source')
        secured_db('warm_cycle')
        expect(sql('warm_cycle','select count(*) from commerce.purchase_order').stdout.strip()==b'0','warmup has orders')
        sql('warm_cycle','grant insert (key,value) on shared.system_setting to roll_worker')
        sql('source',Path(__file__).with_name('fixture108.sql').read_text())
        sql('source',(recovery.HERE/'legacy-records.sql').read_text(encoding='utf8'))
        sql('source', """insert into shared.system_setting(key,value,version) values
            ('appearance','{"palette":{"presetId":"ocean-balanced"},"mode":"dark"}',37)
            on conflict (key) do update set value=excluded.value,version=excluded.version""")
        receipt['baselineEffects']=effects('source','api')
        expect(len(receipt['baselineEffects'])==7 and receipt['baselineEffects'][-2:]==['0','0'] and any(command+'|UNKNOWN|10000' in r for r in receipt['baselineEffects']) and any('|SUCCEEDED|20000' in r for r in receipt['baselineEffects']), 'baseline amounts or source IDs')
        legacy=recovery.view(sql,'source',recovery.LEGACY)
        expect(len(legacy['grades'])==1 and len(legacy['archived'])==2 and len(legacy['items'])==1
               and any(p['is_duplicate'] and p['amount_vnd']==43000 for p in legacy['payments']),'legacy fixture absent')
        baselineCatalog=catalog('source')
        expect(b'identity.permission_upgrade.content_admin_defaults' in baselineCatalog,'marker missing')
        receipt['oldCatalogSha256']=hashlib.sha256(baselineCatalog).hexdigest()
        expect(ledger('POST','commands/'+command)=='201','PSP seed not accepted')
        if staged:
            # Capture stock-initialized data before either compatibility process starts.
            secured_db('source')
            acl('source',receipt['baselineEffects'])
            def checkpoint():
                data=dict(db=sql('source',"select system_identifier,(select oid from pg_database where datname=current_database()) from pg_control_system()").stdout.decode().strip(),
                          history=history('source'),catalogSha256=hashlib.sha256(catalog('source')).hexdigest(),
                          sources=recovery.view(sql,'source',recovery.LEGACY),effects=effects('source','api'),ledger=ledger('GET','commands'))
                return data,hashlib.sha256(json.dumps(data,sort_keys=True,separators=(',',':')).encode()).hexdigest()
            data,before=checkpoint()
            expect(data['ledger']=='200 '+command+' 10000' and data['sources']==legacy,'incomplete handover inputs')
            bridge.update(sourceDatabase=data['db'],before=before,ledger=data['ledger'])
            order=next(p['order_id'] for p in legacy['payments'] if not p['is_duplicate'])
            for role,service in [('api','old'),('worker','prestage-worker')]:
                app(service)
                cid=call('ps','-q',service).stdout.decode().strip()
                live=inspect('inspect',cid)
                cfg_env=dict(v.split('=',1) for v in live['Config']['Env'])
                expect(set(live['NetworkSettings']['Networks'])=={project+'_app'} and not live['HostConfig']['PortBindings']
                       and cfg_env['THI360_DB_USER']=='roll_'+role and cfg_env['SPRING_FLYWAY_ENABLED']=='false'
                       and cfg_env['THI360_DB_URL']=='jdbc:postgresql://pg:5432/source'
                       and not {'ROLL_LEDGER_KEY','ROLL_QUERY_KEY','ROLL_STOCK_PASSWORD','ROLL_BOOT_PASSWORD','SPRING_FLYWAY_PASSWORD','POSTGRES_PASSWORD'} & cfg_env.keys(),
                       'pre-upgrade '+role+' isolation')
                digest=mounted_jar(service)
                if role=='api':bridge['apiRead']=appearance(service)
                else:
                    until(lambda:any(all(t in line for t in (order.encode(),b'FulfillmentRetryWorker.retryPendingFulfillments',b'permission denied for table purchase_order'))
                                     for line in call('logs','--no-color',service).stdout.splitlines()),'no pre-upgrade worker check',90)
                    bridge['workerDeniedOrder']=order
                call('stop',service)
                drained=sql('postgres',"select count(*) from pg_stat_activity where datname='source' and usename='roll_"+role+"'").stdout.strip()
                expect(drained==b'0','staged role did not drain: '+role)
                acl('source',receipt['baselineEffects'])
                after,digest_after=checkpoint()
                expect(after==data,'pre-upgrade state changed after '+role)
                bridge[role]={'jar':digest,'after':digest_after,'dbRole':'roll_'+role,'drained':True}
            expect(bridge['api']['jar']==bridge['worker']['jar']!=bridge['stockJar'],'incorrect pre-upgrade service inventory')
        dump=snapshot('source','old')
        app('new')
        if staged:bridge['newJar']=mounted_jar('new')
        new=history('source')
        expect(new[:len(old)]==old and len(new)>len(old) and [r.split('|')[1] for r in new]==expected('new') and all(r.endswith('|t') for r in new),'new migration order')
        call('stop','new')
        receipt['history']={'old':old,'new':new}
        expect(recovery.view(sql,'source',recovery.LEGACY)==legacy,'upgrade changed legacy data')
        expect(sql('source',"select count(*) from attempt.official_grade_revision").stdout.strip()==b'0','invented historical revision')
        obj('mb','roll/'+recovery.BUCKET)
        obj('pipe',blob_key,data=recovery.PNG)
        obj('pipe','roll/'+recovery.BUCKET+'/support/'+recovery.QUEUED,data=recovery.PNG)
        seed=(recovery.HERE/'candidate-records.sql').read_text(encoding='utf8')
        sql('source',seed.replace(":'blob_digest'","'"+hashlib.sha256(recovery.PNG).hexdigest()+"'").replace(':blob_size',str(len(recovery.PNG))))
        sql('source',(recovery.HERE/'grant-clock-records.sql').read_text(encoding='utf8'))
        # This send happened after old.dump. Its response never reached the app.
        sql('source',"""insert into commerce.refund(id,order_id,payment_id,vnp_request_id,amount_vnd,kind,state,
                reason,verified_system_error,requested_by,requested_at,idempotency_key,created_at,updated_at)
                select '10800000-0000-4000-8000-000000000036',order_id,id,'10800000000040008000000000000036',
                6000,'API','PROCESSING','pending fixture',true,'ROLL',now(),'roll-late-command',now(),now()
                from commerce.payment where id='10800000-0000-4000-8000-000000000007'""")
        expect(ledger('POST','commands/'+late_command)=='201','second PSP seed not accepted')
        sql('source',"create role roll_replay login password '"+env['ROLL_REPLAY_PASSWORD']+"'; grant pg_read_all_data to roll_replay; grant insert on reporting.cash_order_history,reporting.cash_movement to roll_replay; grant update on reporting.cash_checkpoint to roll_replay;")
        initial=recovery.view(sql,'source',recovery.JOINED)
        interrupted=call('run','--rm','--no-deps','--pull','never','replay','interrupt',ok=False)
        expect(interrupted.returncode==75 and recovery.view(sql,'source',recovery.JOINED)==initial,'interrupted import failed to roll back')
        call('run','--rm','--no-deps','--pull','never','replay','replay')
        accepted=recovery.view(sql,'source',recovery.JOINED)
        recovery.inspect_candidate(accepted)
        for _ in range(2):
            call('run','--rm','--no-deps','--pull','never','replay','replay')
            expect(recovery.view(sql,'source',recovery.JOINED)==accepted,'replay changed checkpoint or source rows')
        sql('postgres',"alter role roll_replay nologin password null;")
        current_effects=effects('source','api')
        expected_clocks=recovery.grant_read(call,'source')
        for name in ('old','new'):
            raw=call('logs','--no-color',name).stdout
            for key in keys: raw=raw.replace(env[key].encode(),b'[redacted]')
            (out/(name+'.log')).write_bytes(raw)
        call('rm','-f','old','new')
        sql('postgres',"alter role roll_boot nologin password null; select pg_terminate_backend(pid) from pg_stat_activity where usename='roll_boot';")
        expect(sql('postgres',"select rolcanlogin,rolpassword is null,(select count(*) from pg_stat_activity where usename='roll_boot') from pg_authid where rolname='roll_boot'").stdout.strip()==b'f|t|0','bootstrap still live')
        expect(ledger('POST','fence')=='204' and ledger('POST','commands/'+command)=='403','PSP fence failed')
        receipt['fence']={'utc':sql('postgres','select clock_timestamp()').stdout.decode().strip(),
                          'bootstrapSessions':0,'bootstrapLogin':False,'ledger':ledger('GET','commands')}
        expect(receipt['fence']['ledger']=='200 '+command+' 10000\n'+late_command+' 6000','ledger count at fence')
        secured_db('source')
        acl('source',current_effects)
        queue_path=out/'pending-refunds.json'
        queue_hash=pending_refunds.write_queue(queue_path,project,receipt['fence']['utc'],refunds('source'))
        receipt['fence']['queueSha256']=queue_hash
        current_dump=snapshot('source','candidate')
        evidence_backup=out/'candidate-objects.zip'
        bucket='roll/'+recovery.BUCKET
        def inventory(service):
            result=obj('ls','--recursive','--json',bucket,service=service)
            return sorted(json.loads(line)['key'] for line in result.stdout.splitlines() if line.strip())
        source_keys=inventory('minio')
        expect(source_keys==sorted('support/'+i for i in (recovery.FILE,recovery.QUEUED)),'wrong source evidence inventory')
        object_backup.save(evidence_backup,receipt['candidateDumpSha256'],recovery.BUCKET,accepted['files'],
                           lambda key:obj('cat',bucket+'/'+key).stdout)
        source_id=call('ps','-q','minio').stdout.decode().strip()
        call('stop','minio')
        expect(not inspect('inspect',source_id)['State']['Running'],'source object store is still running')
        sql('postgres','create database restored template template0')
        call('exec','-T','pg','pg_restore','--exit-on-error','--single-transaction','-U','postgres','-d','restored',data=dump.read_bytes())
        expect(history('restored')==old and catalog('restored')==baselineCatalog,'restored catalog/history differs')
        secured_db('restored')
        expect(recovery.view(sql,'restored',recovery.LEGACY)==legacy,'pre-upgrade restore changed legacy sources')
        expect(sql('restored',"select to_regclass('support.ticket') is null and to_regclass('attempt.official_grade_revision') is null").stdout.strip()==b't','old backup unexpectedly contains new-schema records')
        receipt['legacyRecovery']={'sources':legacy,'containsNewWork':False}
        acl('restored',receipt['baselineEffects'])
        order_id=legacy['payments'][0]['order_id']
        def observe_retry_window(db):
            expect(db in ('restored','warm_cycle') and re.fullmatch(r'[0-9a-f-]{36}',order_id),'invalid fixture order')
            # Read the original time from the restored row. Changing paid_at here would
            # make a different backup pass. The worker queries PAID orders from the last 30 minutes.
            row=json.loads(sql(db,"select json_build_object('paidAt',paid_at,'sampledAt',now(),"
                "'ageSeconds',extract(epoch from now()-paid_at),'order',id) from commerce.purchase_order "
                "where state='PAID' and id='"+order_id+"'",'worker').stdout)
            receipt.setdefault('retryWindows',{})[db]=row
            expect(0<=row['ageSeconds']<1800,db+' fixture outside the 30-minute fulfillment retry window: '+str(row['ageSeconds'])+'s')
        def observe_cold(name,profile):
            call('up','-d','--no-deps','--pull','never',name)
            cid=call('ps','-a','-q',name).stdout.decode().strip()
            live=inspect('inspect',cid)
            expect(set(live['NetworkSettings']['Networks'])=={project+'_app'} and not live['HostConfig']['PortBindings'],'rollback namespace')
            settings=dict(e.split('=',1) for e in live['Config']['Env'])
            expect(settings['THI360_DB_USER']=='roll_'+profile and settings['SPRING_FLYWAY_ENABLED']=='false' and
                   not any(k in settings for k in ('SPRING_FLYWAY_PASSWORD','SPRING_FLYWAY_USER','ROLL_BOOT_PASSWORD','ROLL_LEDGER_KEY','ROLL_QUERY_KEY','POSTGRES_PASSWORD')),'rollback credential boundary')
            def terminal_or_started():
                return (inspect('inspect',cid)['State']['Status']=='exited' or
                        b'Started Thi360Application' in call('logs','--no-color',name).stdout)
            until(terminal_or_started,name+' start/refusal',boot_timeout)
            state=inspect('inspect',cid)['State']
            if state['Status']=='exited':
                raw=call('logs','--no-color',name).stdout
                expect(state['ExitCode']!=0 and all(t in raw for t in (b'Application run failed',
                       b'permission denied for table system_setting',b'PermissionCatalogSync.upgradeContentAdminDefaultsOnce')),
                       'unrecognized cold-start failure: '+name)
                result={'exit':state['ExitCode'],'ready':False,'markerDenied':True}
            else:
                result={'ready':True}
                if staged:result['mountedJar']=mounted_jar(name)
                if profile=='api':
                    result['coldApiRead']=appearance(name)
                else:
                    until(lambda:any(all(t in line for t in (order_id.encode(),b'FulfillmentRetryWorker.retryPendingFulfillments',
                        b'permission denied for table purchase_order')) for line in call('logs','--no-color',name).stdout.splitlines()),
                        name+' has no scheduled retry on the protected order',120)
                    result['coldWorkerDeniedOrder']=order_id
                call('stop',name)
                receipt[name+'Boot']=True
            acl('restored',receipt['baselineEffects'])
            blocked=js('probe',"fetch('http://"+address+":8737/commands',{signal:AbortSignal.timeout(2500)}).then(r=>console.log(r.status)).catch(e=>console.log(e.cause?.code||e.name))")
            expect(blocked==receipt['probeRailTCP'] and ledger('GET','commands')==receipt['fence']['ledger']
                   and ledger('POST','commands/'+command)=='403','post-restore PSP fence')
            expect(catalog('restored')==baselineCatalog and recovery.view(sql,'restored',recovery.LEGACY)==legacy,'rollback altered restored state')
            result['railProbe']=blocked
            receipt[name]=result
            return result
        observe_retry_window('restored')
        observe_cold('restored-worker','worker')
        # Separate case: an already-running scheduled worker reconnects to a read-only restore.
        # Keep the cold startup observations separate. The original restored DB is never renamed
        # or granted new rights. The second copy inherits exactly its fenced table ACLs.
        app('warm-worker')
        sql('postgres','alter database warm_cycle allow_connections false')
        sql('postgres',"select pg_terminate_backend(pid) from pg_stat_activity where datname='warm_cycle'")
        until(lambda:sql('postgres',"select count(*) from pg_stat_activity where datname='warm_cycle'").stdout.strip()==b'0','warmup drain')
        sql('postgres','alter database warm_cycle rename to empty_retired')
        sql('postgres','create database warm_cycle template restored')
        secured_db('warm_cycle')
        observe_retry_window('warm_cycle')
        expect(sql('warm_cycle',"select has_column_privilege('roll_worker','shared.system_setting','key','INSERT')").stdout.strip()==b'f','warmup catalog privilege carried into restored database')
        def retried():
            rows=call('logs','--no-color','warm-worker').stdout.splitlines()
            return any(order_id.encode() in row and b'FulfillmentRetryWorker.retryPendingFulfillments' in row
                       and b'permission denied for table purchase_order' in row for row in rows)
        until(retried,'no scheduled legacy fulfillment attempt on protected restore',80)
        call('stop','warm-worker')
        acl('warm_cycle',receipt['baselineEffects'])
        expect(recovery.view(sql,'warm_cycle',recovery.LEGACY)==legacy,'warm worker altered restored rows')
        expect(ledger('GET','commands')==receipt['fence']['ledger'],'pending command changed during warm retry')
        receipt['warmRetry']={'order':order_id,'scheduler':'FulfillmentRetryWorker.retryPendingFulfillments',
            'deniedTable':'commerce.purchase_order','coldWorkerReady':receipt['restored-worker']['ready'],
            'restoredRowsUnchanged':True,'ledger':receipt['fence']['ledger']}
        observe_cold('restored-api','api')
        receipt['oldReadAvailable']=receipt['restored-api']['ready']
        receipt['expectedRefusalObserved']=all(receipt['restored-'+p].get('markerDenied') for p in ('api','worker'))
        # The two worker checks above must use the restored payment within its retry window.
        sql('postgres','create database candidate_copy template template0')
        call('exec','-T','pg','pg_restore','--exit-on-error','--single-transaction','-U','postgres','-d','candidate_copy',data=current_dump.read_bytes())
        secured_db('candidate_copy')
        acl('candidate_copy',current_effects)
        recovered=recovery.view(sql,'candidate_copy',recovery.JOINED)
        expect(history('candidate_copy')==new and recovered==accepted,'candidate backup lost or changed accepted data')
        recovery.inspect_candidate(recovered)
        receipt['restoredGrantClocks']=recovery.grant_read(call,'candidate_copy')
        expect(receipt['restoredGrantClocks']==expected_clocks,'purchase grant clock changed across restore')
        with current_dump.open('rb') as restored_dump:
            dump_sha=hashlib.file_digest(restored_dump,'sha256').hexdigest()
        objects=object_backup.load(evidence_backup,dump_sha,recovery.BUCKET,recovered['files'])
        call('up','-d','--pull','never','--no-deps','minio-restore')
        restored_id=call('ps','-q','minio-restore').stdout.decode().strip()
        def volume(cid):
            mounts=[m['Name'] for m in inspect('inspect',cid)['Mounts'] if m['Destination']=='/data' and m['Type']=='volume']
            expect(len(mounts)==1,'object store does not have a dedicated volume')
            return mounts[0]
        expect(volume(restored_id)!=volume(source_id),'both object stores use the same volume')
        def destination(*args,**kwargs): return obj(*args,service='minio-restore',**kwargs)
        until(lambda:destination('ls','roll',ok=False).returncode==0,'fresh MinIO readiness')
        expect(not destination('ls','--json','roll').stdout.strip(),'restore target already has buckets')
        destination('mb',bucket)
        restored_files=[]
        for row in recovered['files']:
            key='support/'+row['file']
            if row['state']=='REVOKED':
                expect(key not in objects,'revoked bytes present in backup')
                continue
            destination('pipe',bucket+'/'+key,data=objects[key])
            readback=object_backup.checked_bytes(destination('cat',bucket+'/'+key).stdout,row)
            restored_files.append({'key':key,'bytes':len(readback),'sha256':hashlib.sha256(readback).hexdigest()})
        target_keys=inventory('minio-restore')
        expect(target_keys==['support/'+recovery.FILE],'restored object inventory differs from eligible evidence')
        expect(not inspect('inspect',source_id)['State']['Running'],'source reappeared during object restore')
        receipt['objectRecovery']={'archiveSha256':hashlib.sha256(evidence_backup.read_bytes()).hexdigest(),
            'dumpSha256':dump_sha,'sourceStopped':True,'sourceVolume':volume(source_id),'restoredVolume':volume(restored_id),
            'initialBuckets':0,'objects':restored_files,'sourceKeys':source_keys,'restoredKeys':target_keys}
        receipt['candidateRecovery']={'sources':recovered,'objectBytes':sum(f['bytes'] for f in restored_files),'interruptedExit':interrupted.returncode,'unchangedReplays':2}
        if 'candidate-read-api' in cfg['services']:
            name='candidate-read-api'
            app(name)
            candidate_appearance=appearance(name)
            call('stop',name)
            acl('candidate_copy',current_effects)
            expect(recovery.view(sql,'candidate_copy',recovery.JOINED)==accepted
                   and ledger('GET','commands')==receipt['fence']['ledger'],'candidate read changed accepted data')
            receipt['candidateRead']={'database':'candidate_copy','dbRole':'roll_api','api':candidate_appearance,
                'sourcesUnchanged':True,'ledger':receipt['fence']['ledger']}
        if 'reader-api' in cfg['services']:
            api=observe_cold('reader-api','api')
            worker=observe_cold('reader-worker','worker')
            expect(api['ready'] and worker['ready'],'the proposed rollback reader failed')
            receipt['rollbackReader']={'coldApiRead':api['coldApiRead'],'coldWorkerDeniedOrder':worker['coldWorkerDeniedOrder'],
                'ledger':ledger('GET','commands'),'releaseDecision':'KEEP_CLOSED'}
        queue=pending_refunds.read_queue(queue_path,queue_hash,project,receipt['fence']['utc'])
        results=receipt['reconciliation']={db:pending_refunds.reconcile(queue,refunds(db),lookup)
                                           for db in ('restored','candidate_copy')}
        for db,rows in results.items():
            expect([(r['requestId'],r['fencedState'],r['restoredState'],r['providerObservation']) for r in rows]==[
                (command,'UNKNOWN','UNKNOWN','RECEIVED'),
                (late_command,'PROCESSING',None if db=='restored' else 'PROCESSING','RECEIVED')
            ],'unmatched pending refund on '+db+'; keep writers closed')
        expect(ledger('GET','commands')==receipt['fence']['ledger'],'reconciliation changed the PSP ledger')
    except Exception as error:
        receipt['firstFailure']=str(error)
        raise
    finally:
        try:
            for name in ('ledger','bootstrap-stock','prestage-worker','old','new','restored-api','restored-worker','warm-worker','reader-api','reader-worker','candidate-read-api'):
                if name not in cfg['services']: continue
                log=call('logs','--no-color',name,ok=False).stdout
                for secret in set(env[k] for k in keys):
                    log=log.replace(secret.encode(),b'[redacted]')
                dst=out/(name+'.log')
                if log or not dst.exists(): dst.write_bytes(log)
            call('down','--volumes','--timeout','15')
            label='label=com.docker.compose.project='+project
            for cmd in (['ps','-a'],['volume','ls'],['network','ls']):
                expect(not subprocess.check_output(['docker','--context','desktop-linux',*cmd,'--filter',label,'-q']).strip(),'project cleanup')
            receipt['projectClean']=True
        finally:
            (out/'measurement.json').write_text(json.dumps(receipt,indent=2),encoding='utf-8')
    return receipt
