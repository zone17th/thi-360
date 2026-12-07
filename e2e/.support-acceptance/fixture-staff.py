"""Seed one ephemeral test role via the accepted SUP staff fixture model. Never run standalone against a general DB."""
import datetime as dt, json, os, re, subprocess, sys, uuid
from pathlib import Path
project='uni3030-web-positive-r1'
def require(ok):
    if not ok: raise RuntimeError('private staff fixture precondition failed')
def docker(*args,input=None):
    return subprocess.run(['docker',*args],input=input,check=True,capture_output=True,text=True,timeout=8).stdout.strip()
def main():
    name=sys.argv[1]; require(re.fullmatch(r'web104\.staff\.[a-z0-9]{6,18}',name) and os.environ['COMPOSE_PROJECT_NAME']==project)
    require(os.environ['THI360_WEB_URL']=='http://127.0.0.1:23104' and os.environ['THI360_API_URL']=='http://127.0.0.1:23106')
    lease=dt.datetime.fromisoformat(os.environ['FILE_FIXTURE_EXPIRES_AT'].replace('Z','+00:00')); require(0<(lease-dt.datetime.now(dt.timezone.utc)).total_seconds()<=5400)
    queue=str(uuid.UUID(os.environ['THI360_OPERATIONS_INTAKE_QUEUE_ID'])); role=str(uuid.uuid4())
    tag='com.docker.compose.project='+project
    cid=docker('ps','-q','--no-trunc','--filter','label='+tag,'--filter','label=com.docker.compose.service=postgres')
    require(re.fullmatch('[0-9a-f]{64}',cid))
    row=json.loads(docker('inspect',cid))[0]
    require(row['Image']=='sha256:57c72fd2a128e416c7fcc499958864df5301e940bca0a56f58fddf30ffc07777')
    require(row['NetworkSettings']['Ports']=={'5432/tcp':[{'HostIp':'127.0.0.1','HostPort':'23108'}]})
    volume=[m for m in row['Mounts'] if m['Destination']=='/var/lib/postgresql/data']
    require(len(volume)==1 and volume[0]['Type']=='volume' and json.loads(docker('volume','inspect',volume[0]['Name']))[0]['Labels']['com.docker.compose.project']==project)
    directory=Path(os.environ['WEB_POSITIVE_RECEIPTS']).resolve()
    root=(Path(__file__).resolve().parents[3].parent/'UNI-3010-sequential').resolve()
    require(directory.parent==root and re.fullmatch(r'web-run-[0-9]{6}',directory.name) and directory.is_dir())
    with (directory/'staff-attempt.json').open('x') as f:json.dump({'project':project,'phase':'before'},f)
    sql=f"""BEGIN;
DO $$ DECLARE u uuid; n int; BEGIN
SELECT id INTO STRICT u FROM identity.user_account WHERE username_normalized='{name}' AND email_normalized='{name}@e2e.thi360.vn' AND email_verified_at IS NOT NULL AND created_at>now()-interval '10 minutes';
IF EXISTS(SELECT 1 FROM identity.ops_group_grant WHERE principal_id=u) THEN RAISE EXCEPTION 'unexpected scope'; END IF;
IF EXISTS(SELECT 1 FROM identity.user_role ur JOIN identity.role_permission rp ON rp.role_id=ur.role_id JOIN identity.permission p ON p.id=rp.permission_id WHERE ur.user_id=u AND p.code LIKE 'SUPPORT.%') THEN RAISE EXCEPTION 'existing staff'; END IF;
INSERT INTO identity.role(id,code,code_normalized,name,access) VALUES('{role}','{role}','{role}','WEB104 private staff',1);
INSERT INTO identity.role_permission(role_id,permission_id) SELECT '{role}',id FROM identity.permission WHERE code IN ('SUPPORT.VIEW','SUPPORT.MODIFY');
GET DIAGNOSTICS n = ROW_COUNT; IF n<>2 THEN RAISE EXCEPTION 'permission count'; END IF;
INSERT INTO identity.ops_group_grant(realm,principal_id,kind,group_key) VALUES('APP',u,'QUEUE','{queue}');
END $$;
COMMIT;"""
    docker('exec','-i',cid,'psql','-X','-v','ON_ERROR_STOP=1','-U',os.environ.get('THI360_DB_USER','thi360'),'-d','thi360',input=sql)
    print(role)
    with (directory/'staff-ready.json').open('x') as f:json.dump({'project':project,'newOtpAccount':True,'rolePermissions':2,'queueGrants':1,'fixtureExit':0},f)
if __name__=='__main__':main()
