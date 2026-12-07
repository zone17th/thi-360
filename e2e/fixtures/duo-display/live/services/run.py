"""One real loopback service stack. No production file or Apple device is modified here."""
import argparse,contextlib,datetime,hashlib,json,os,re,secrets,shlex,shutil,signal,socket,subprocess as sp,sys,tempfile,time
import urllib.error,urllib.parse,urllib.request,uuid,zipfile
from pathlib import Path
HERE=Path(__file__).resolve().parent
API='http://127.0.0.1:24106'; ISS='https://127.0.0.1:24842/presentation'
def need(v,t):
    if not v:raise ValueError(t)
def sha(b):return hashlib.sha256(b).hexdigest()
def hashfile(p):
    with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def secret():return secrets.token_hex(24)
def req(url,body=None,token=None,expected=200):
    need(urllib.parse.urlsplit(url).hostname=='127.0.0.1','Nonlocal endpoint')
    h={'Content-Type':'application/json','Origin':'http://127.0.0.1:24104'}
    if token:h['Authorization']='Bearer '+token
    with urllib.request.urlopen(urllib.request.Request(url,data=None if body is None else json.dumps(body).encode(),headers=h),timeout=35) as r:
        need(r.status==expected,'Unexpected HTTP status');return json.loads(r.read())
def wait(url,deadline,proc=None,marker=None):
    until=time.monotonic()+deadline
    while time.monotonic()<until:
        if proc and proc.poll() is not None:raise RuntimeError('Service exited before ready: '+url)
        try:
            with urllib.request.urlopen(url,timeout=3) as r:
                if r.status==200 and (not marker or marker.is_file()):return
        except OSError:pass
        time.sleep(1)
    raise TimeoutError('Readiness timeout: '+url)
def register(user,pw):
    email=user+'@e2e.thi360.vn'
    start=req(API+'/api/v1/auth/register',dict(username=user,password=pw,fullName='Duo test learner',email=email,acceptTerms=True,termsVersion='2026-11'))
    rid=str(uuid.UUID(start['registrationId']));end=time.monotonic()+80
    while True:
        try:
            m=req(API+'/api/v1/test/mail?'+urllib.parse.urlencode({'to':email,'kind':'EMAIL_VERIFY'}))
            need(m['to']==email and m['kind']=='EMAIL_VERIFY','Wrong verification recipient')
            otp=re.search(r'(?<!\d)(\d{6})(?!\d)',m['text']);need(otp,'No OTP');break
        except urllib.error.HTTPError as e:
            if e.code!=404 or time.monotonic()>end:raise
            time.sleep(.5)
    req(API+'/api/v1/auth/mobile/register/verify',dict(registrationId=rid,code=otp[1]),expected=201)
    session=req(API+'/api/v1/auth/mobile/login',dict(identifier=user,password=pw))
    access=session['accessToken'];me=req(API+'/api/v1/me',token=access)
    need(me['username']==user,'Wrong registered learner');owner=str(uuid.UUID(me['id']))
    need(req(API+'/api/v1/me/support/intake-state',token=access)=={'intakeAllowed':False},'Ordinary client had signed intake privileges')
    return owner
def compile_fixture(repo,jar,tmp):
    lib=tmp/'lib';lib.mkdir();app=lib/'app';classes=tmp/'classes';classes.mkdir()
    with zipfile.ZipFile(jar) as z:
        for n in z.namelist():
            if n.startswith('BOOT-INF/lib/') and n.endswith('.jar'):
                (lib/Path(n).name).write_bytes(z.read(n))
            elif n.startswith('BOOT-INF/classes/') and n.endswith('.class'):
                rel=Path(n[len('BOOT-INF/classes/'):]);need(not rel.is_absolute() and '..' not in rel.parts,'Invalid class path')
                p=app/rel;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(z.read(n))
    p=repo/'e2e/fixtures/android-intake/NativeFixture.java';src=p.read_text('utf8')
    for old,new in [('uni3030-web-positive-r1','hosted-duo-private'),('23106','24106'),('23108','24108'),('23842','24842'),('23841','24841'),
                    (',Class.forName("filefixture.PositiveFileConfiguration")',''),
                    ('if(interop())components.add(Class.forName("policyfixture.NativeWebPeer"));',''),
                    ('"thi360.operations.intake.web.enabled",Boolean.toString(interop())','"thi360.operations.intake.web.enabled","false"'),
                    ('"thi360.operations.intake.android.enabled","true"','"thi360.operations.intake.android.enabled","false"')]:
        need(src.count(old)==1,'Fixture source contract changed');src=src.replace(old,new)
    srcfile=tmp/'NativeFixture.java';srcfile.write_text(src,'utf8')
    cp=str(app)+os.pathsep+str(lib/'*')
    sp.run(['javac','--release','21','-encoding','UTF-8','-proc:none','-d',str(classes),'-cp',cp,str(srcfile),str(HERE/'BucketCheck.java')],check=True)
    pub='ops-policy/fixture-publications.json';(classes/pub).parent.mkdir();shutil.copyfile(repo/'backend/src/test/resources'/pub,classes/pub)
    return classes,str(classes)+os.pathsep+cp,sha(srcfile.read_bytes())
def tls(tmp,exe,env,holder):
    def ssl(*args):return sp.check_output([exe,*map(str,args)],cwd=tmp,env=env,stderr=sp.DEVNULL)
    ssl('x509','-inform','DER','-in',holder,'-checkend','3600','-noout')
    ssl('req','-new','-x509','-newkey','ec','-pkeyopt','ec_paramgen_curve:P-256','-nodes','-sha256','-days','1','-keyout','root.key','-out','root.pem','-subj','/CN=Duo fixture CA','-addext','basicConstraints=critical,CA:TRUE,pathlen:0','-addext','keyUsage=critical,keyCertSign')
    ssl('req','-new','-newkey','ec','-pkeyopt','ec_paramgen_curve:P-256','-nodes','-sha256','-keyout','leaf.key','-out','leaf.csr','-subj','/CN=Duo fixture API')
    (tmp/'server.ext').write_text('basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature\nextendedKeyUsage=serverAuth\nsubjectAltName=IP:127.0.0.1\n')
    ssl('x509','-req','-in','leaf.csr','-CA','root.pem','-CAkey','root.key','-CAcreateserial','-days','1','-sha256','-extfile','server.ext','-out','leaf.pem')
    ssl('verify','-purpose','sslserver','-verify_ip','127.0.0.1','-CAfile','root.pem','leaf.pem')
    ssl('pkcs12','-export','-name','fixture','-in','leaf.pem','-inkey','leaf.key','-certfile','root.pem','-passout','env:DEVICE_TLS_PASSWORD','-out','server.p12')
    for n in ['root','leaf']:ssl('x509','-in',n+'.pem','-outform','DER','-out',n+'.der')
    ssl('req','-new','-x509','-newkey','ec','-pkeyopt','ec_paramgen_curve:P-256','-nodes','-days','1','-keyout','reserved.key','-out','reserved.pem','-subj','/CN=Unusable reserved peer')
    for n in ['root.key','leaf.key','reserved.key']:(tmp/n).unlink()
def exercise(o):
    repo=o.repo.resolve(strict=True);jar=o.jar.resolve(strict=True);holder=o.holder.resolve(strict=True)
    rid=uuid.UUID(o.run);need(rid.version==4 and str(rid)==o.run,'Use a new canonical UUID4')
    need(o.command,'An editor test callback is required');argv=o.command[1:] if o.command[0]=='--' else o.command;need(argv,'Missing test command')
    out=o.output.resolve();out.mkdir(parents=True,exist_ok=True)
    proof=out/'service-result.json';start=out/'service-start.json'
    with start.open('x') as f:json.dump(dict(runId=o.run,locale=o.locale),f)
    record=dict(runId=o.run,locale=o.locale,holderSha256=hashfile(holder),backendJarSha256=hashfile(jar),serviceReady=False,callbackPassed=False,released=False)
    stage='start'
    old=os.umask(0o077);env={k:v for k,v in os.environ.items() if k in ('PATH','JAVA_HOME','HOME','USER','LOGNAME','TMPDIR','TEMP','TMP','PROGRAMFILES','LOCALAPPDATA','APPDATA','USERPROFILE','SYSTEMROOT','SystemRoot','COMSPEC','ComSpec','PATHEXT','ProgramFiles','LANG','LC_ALL','DOCKER_HOST','DOCKER_CONTEXT','DOCKER_CONFIG')}
    try:
      for port in [24104,24105,24106,24107,24108,24109,24110,24111,24112,24113,24841,24842,24114]:
        with socket.socket() as sock:sock.bind(('127.0.0.1',port))
      with tempfile.TemporaryDirectory(prefix='duo-services-',dir=out.parent) as td,contextlib.ExitStack() as cleanup:
        tmp=Path(td);pool=[];db='thi360';user='support-a.'+secrets.token_hex(6);pw='Local@'+secrets.token_hex(12)+'4'
        bucket='duo-'+rid.hex;project='duohosted'+rid.hex
        env.update(SERVER_ADDRESS='127.0.0.1',SERVER_PORT='24106',SPRING_PROFILES_ACTIVE='api,worker,dev,e2e',THI360_WEB_URL='http://127.0.0.1:24104',THI360_ADMIN_URL='http://127.0.0.1:24105',THI360_API_URL=API,
          THI360_VNPAY_MODE='MOCK',THI360_VNPAY_MOCK_PAY_URL=API+'/mock-vnpay',THI360_DB_URL='jdbc:postgresql://127.0.0.1:24108/thi360',THI360_DB_USER=db,THI360_DB_PASSWORD=secret(),
          THI360_REDIS_HOST='127.0.0.1',THI360_REDIS_PORT='24109',THI360_KC_URL='http://127.0.0.1:24110',THI360_KC_ADMIN_PASSWORD=secret(),
          THI360_KC_CLIENT_SECRET=secret(),THI360_TOKEN_PEPPER=secret(),THI360_CTX_SECRET=secret(),THI360_SMTP_HOST='127.0.0.1',THI360_SMTP_PORT='24112',
          THI360_S3_ENDPOINT='http://127.0.0.1:24107',THI360_S3_BUCKET=bucket,THI360_S3_ACCESS_KEY='thi360',THI360_S3_SECRET_KEY=secret(),THI360_S3_AUTO_CREATE_BUCKET='true',THI360_SUPPORT_EVIDENCE_BUCKET=bucket+'-evidence',
          THI360_KC_PLATFORM_CLIENT_SECRET=secret(),THI360_DEV_PLATFORM_PASSWORD='Aa1!'+secret(),COMPOSE_PROJECT_NAME='hosted-duo-private',HT_LEASE_INTEROP='1',HT_A_USER=user,HT_B_USER='support-b.'+secrets.token_hex(6),
          DEVICE_TLS_PASSWORD=secret(),DEVICE_TLS_STORE=str(tmp/'server.p12'),HT_IOS_CERT=str(holder),DEVICE_CERT=str(tmp/'reserved.pem'))
        env['PGPASSWORD']=env['THI360_DB_PASSWORD']
        def call(args,**kw):return sp.check_output(list(map(str,args)),cwd=tmp,env=env,stderr=sp.PIPE,timeout=kw.pop('timeout',120),**kw)
        def launch(args,log,extra=None):
          f=cleanup.enter_context((tmp/(log+'.log')).open('xb'))
          p=sp.Popen(list(map(str,args)),stdin=sp.DEVNULL,stdout=f,stderr=sp.STDOUT,cwd=tmp,env={**env,**(extra or {})},start_new_session=os.name!='nt')
          def stop():
            if p.poll() is None:
              if os.name=='nt':p.terminate()
              else:os.killpg(p.pid,signal.SIGTERM)
              try:p.wait(14)
              except sp.TimeoutExpired:
                if os.name=='nt':p.kill()
                else:os.killpg(p.pid,signal.SIGKILL)
                p.wait(10)
          cleanup.callback(stop);pool.append(p);return p
        stage='compile';classes,cp,record['nativeFixtureSourceSha256']=compile_fixture(repo,jar,tmp)
        if o.infra=='compose':
          ssl=shutil.which('openssl') or 'C:/Program Files/Git/usr/bin/openssl.exe'
          ports={'postgres':[(24108,5432)],'keycloak':[(24110,8080)],'redis':[(24109,6379)],'mailpit':[(24112,1025),(24113,8025)],'minio':[(24107,9000),(24111,9001)]}
          y=tmp/'ports.yml';y.write_text('services:\n'+''.join('  '+k+':\n    ports: !override\n'+''.join('      - "127.0.0.1:%s:%s"\n'%p for p in v) for k,v in ports.items()))
          dc=['docker','compose','-p',project,'-f',str(repo/'infra/docker-compose.yml'),'-f',str(y)]
          def owned():return any(call(['docker',*x,'-q','--filter','label=com.docker.compose.project='+project]).strip() for x in (['ps','-a'],['volume','ls'],['network','ls']))
          need(not owned(),'Compose name already used')
          def release():
            call([*dc,'down','--volumes','--timeout','8']);need(not owned(),'Compose resources still present')
          cleanup.callback(release)
          stage='compose-start';call([*dc,'up','-d','--wait','--wait-timeout','390'],timeout=460)
          def sql(stmt):return call([*dc,'exec','-T','postgres','psql','-XAt','-v','ON_ERROR_STOP=1','-U',db,'-d',db,'-c',stmt]).decode().strip()
        else:
          need(sys.platform=='darwin' and os.geteuid()!=0,'Native fixture requires disposable non-root macOS')
          tools=json.loads((o.tools.resolve(strict=True)/'tools.json').read_bytes());pg=Path(tools['pg']);ssl=tools['ssl']
          stage='private-postgres';pgpass=tmp/'pg.pass';pgpass.write_text(env['PGPASSWORD']+'\n')
          sock=tmp/'socket';sock.mkdir();pgdata=tmp/'pg'
          call([pg/'initdb','-D',pgdata,'-U',db,'--pwfile',pgpass,'--auth=scram-sha-256','-E','UTF8','--no-locale'])
          pgpass.unlink();launch([pg/'postgres','-D',pgdata,'-h','127.0.0.1','-p','24108','-k',sock],'postgres')
          pgcmd=[pg/'psql','-h','127.0.0.1','-p','24108','-XAt','-U',db,'-v','ON_ERROR_STOP=1']
          for _ in range(60):
            try:call([*pgcmd,'-d','postgres','-c','SELECT 1']);break
            except sp.CalledProcessError:time.sleep(.5)
          for dbname in ('thi360','keycloak'):call([*pgcmd,'-d','postgres','-c','CREATE DATABASE '+dbname])
          def sql(stmt):return call([*pgcmd,'-d',db,'-c',stmt]).decode().strip()
          stage='private-services'
          launch([tools['redis'],'--bind','127.0.0.1','--port','24109','--dir',tmp,'--save','','--appendonly','no'],'redis')
          launch([tools['minio'],'server','--address','127.0.0.1:24107','--console-address','127.0.0.1:24111',tmp/'bucket'],'minio',dict(MINIO_ROOT_USER=env['THI360_S3_ACCESS_KEY'],MINIO_ROOT_PASSWORD=env['THI360_S3_SECRET_KEY'],GOMAXPROCS='2',GOMEMLIMIT='450MiB'))
          launch([tools['mailpit'],'--smtp','127.0.0.1:24112','--listen','127.0.0.1:24113'],'mailpit')
          wait('http://127.0.0.1:24107/minio/health/ready',60)
          # Each locale has its own writable Keycloak data/import directory and database.
          kc=tmp/'kc';shutil.copytree(tools['kc'],kc);imp=kc/'data/import';imp.mkdir(parents=True,exist_ok=True)
          shutil.copyfile(repo/'infra/keycloak/thi-360-realm.json',imp/'thi-360-realm.json')
          env['THI360_KC_MOBILE_CLIENT_SECRET']=secret()
          k=launch([kc/'bin/kc.sh','start-dev','--import-realm','--http-host=127.0.0.1','--http-port=24110','--http-management-port=24114','--db=postgres'],'keycloak',
            dict(KC_BOOTSTRAP_ADMIN_USERNAME='admin',KC_BOOTSTRAP_ADMIN_PASSWORD=env['THI360_KC_ADMIN_PASSWORD'],KC_DB_URL='jdbc:postgresql://127.0.0.1:24108/keycloak',KC_DB_USERNAME=db,KC_DB_PASSWORD=env['PGPASSWORD'],KC_HEALTH_ENABLED='true',JAVA_OPTS_KC_HEAP='-Xms96m -Xmx448m'))
          wait('http://127.0.0.1:24110/realms/thi-360/.well-known/openid-configuration',220,k)
          init=(repo/'infra/keycloak/init-master.sh').read_text().replace('/opt/keycloak/bin/kcadm.sh',str(kc/'bin/kcadm.sh')).replace('/tmp/kcadm.config',str(tmp/'kcadmin.config'))
          (tmp/'init.sh').write_text(init)
          env['KC_URL']=env['THI360_KC_URL'];call(['bash',tmp/'init.sh'],timeout=200)
        stage='private-tls';tls(tmp,ssl,env,holder)
        stage='bucket';call(['java','-cp',cp,'BucketCheck'],timeout=45)
        unauth=urllib.request.Request('http://127.0.0.1:24107/'+bucket+'-evidence?list-type=2')
        try:urllib.request.urlopen(unauth,timeout=8);raise RuntimeError('Evidence bucket accepts anonymous listing')
        except urllib.error.HTTPError as e:need(e.code==403,'Unexpected bucket refusal')
        stage='start-backend';env['FILE_FIXTURE_EXPIRES_AT']=(datetime.datetime.now(datetime.timezone.utc)+datetime.timedelta(minutes=45)).strftime('%Y-%m-%dT%H:%M:%SZ')
        process=launch(['java','-Xms96m','-Xmx768m','-XX:ActiveProcessorCount=2','-Djava.io.tmpdir='+str(tmp),'-Dthi360.devdata.published-exams.enabled=false','-Dthi360.operations.intake.queue-id='+str(uuid.uuid4()),'-Dloader.main=nativefixture.NativeFixture','-Dloader.path='+str(classes),'-cp',jar,'org.springframework.boot.loader.launch.PropertiesLauncher'],'api')
        wait(API+'/actuator/health',270,process,tmp/'device-ready')
        stage='registration';owner=register(user,pw)
        need(sql("select id from identity.user_account where username_normalized='"+user+"'")==owner and sql('select count(*) from support.ticket')=='0','Owner mismatch or retained tickets')
        pgid=sql('select system_identifier from pg_control_system()');need(pgid.isdigit(),'Missing database identity')
        if o.infra=='compose':
          container=call([*dc,'ps','-q','minio']).decode().strip()
          need(re.fullmatch('[0-9a-f]{64}',container),'Missing object storage container')
          mounts=json.loads(call(['docker','inspect','--format','{{json .Mounts}}',container]))
          volume,=[m['Name'] for m in mounts if m['Type']=='volume' and m['Destination']=='/data']
          need(volume.startswith(project+'_'),'Foreign object volume')
          instance=container+'|'+volume+'|'+call(['docker','volume','inspect','--format','{{.CreatedAt}}',volume]).decode().strip()
        else:
          data=tmp/'bucket'/(bucket+'-evidence');need(data.is_dir() and data.resolve()==data,'Private object directory missing')
          stat=data.stat();instance=str(data)+'|'+str(stat.st_ino)+'|'+str(stat.st_ctime_ns)
        record.update(serviceReady=True,ownerMatched=True,ordinaryIntakeClosed=True,emptyEvidenceBucketPrivate=True,dbIdentitySha256=sha(pgid.encode()),bucketIdentitySha256=sha((instance+'|'+bucket+'-evidence').encode()),caSha256=hashfile(tmp/'root.der'),leafSha256=hashfile(tmp/'leaf.der'))
        stage='editor';test_env=dict(os.environ,HT_A_USER=user,HT_A_PASSWORD=pw,POSE_RUN=o.run,POSE_LOCALE=o.locale,POSE_THEME={'vi':'light','en':'dark'}[o.locale],DUO_TLS_CA_DER=str(tmp/'root.der'),DUO_TLS_LEAF_DER=str(tmp/'leaf.der'),DUO_OWNER_ID=owner,DUO_API_ORIGIN=API,DUO_ISSUER=ISS,DUO_DB_IDENTITY_SHA256=record['dbIdentitySha256'],DUO_BUCKET_IDENTITY_SHA256=record['bucketIdentitySha256'])
        if os.environ.get('GITHUB_ACTIONS')=='true':print('::add-mask::'+pw,flush=True)
        print('Private learner, signed iOS authority and fresh storage ready.',flush=True)
        code=sp.run(argv,env=test_env,timeout=2100).returncode;record['callbackExit']=code
        need(code==0,'Editor test callback failed');need(sql('select count(*) from support.ticket')=='0','Editor unexpectedly submitted a ticket')
        record['callbackPassed']=True
      record['released']=True
    except BaseException as e:
      record['failedStage']=stage;record['errorType']=type(e).__name__
      if isinstance(e,sp.CalledProcessError):record['exit']=e.returncode
      if isinstance(e,urllib.error.HTTPError):record['httpStatus']=e.code
      raise RuntimeError('Fixture stopped at '+stage+' ('+type(e).__name__+').') from None
    finally:
      os.umask(old);proof.write_text(json.dumps(record,indent=2)+'\n')
if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--repo',type=Path,default=Path.cwd());parser.add_argument('--jar',type=Path,required=True);parser.add_argument('--holder',type=Path,required=True);parser.add_argument('--run',required=True);parser.add_argument('--locale',choices=('vi','en'),required=True);parser.add_argument('--output',type=Path,required=True);parser.add_argument('--infra',choices=('native','compose'),default='native');parser.add_argument('--tools',type=Path,default=Path(os.getenv('DUO_SERVICE_TOOLS','.')));parser.add_argument('command',nargs=argparse.REMAINDER)
    exercise(parser.parse_args())
