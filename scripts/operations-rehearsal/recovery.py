"""Backup/restore checks for a disposable, two-version Thi360 deployment."""
import base64
import hashlib
import json
import os
from pathlib import Path
import grant_clock_backup
import subprocess
import tempfile
import zipfile

HERE = Path(__file__).resolve().parent
MAIN = 'vn.unicom.thi360.commerce.refund.application.ReplayProbe'
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX9sAAAAASUVORK5CYII=')
BUCKET = 'roll-private-evidence'
FILE = '10800000-0000-4000-8000-000000000018'
QUEUED = '10800000-0000-4000-8000-000000000028'
ERASED = '10800000-0000-4000-8000-000000000029'

def compile_probe(jar, out):
    """Compile the probe against the candidate's own classes/libs; use the original JAR at runtime."""
    out.mkdir()
    with tempfile.TemporaryDirectory(dir=out) as tmp, zipfile.ZipFile(jar) as z:
        deps = Path(tmp)
        for name in z.namelist():
            if name.startswith(('BOOT-INF/lib/spring-','BOOT-INF/lib/jackson-')) and name.endswith('.jar'):
                (deps/Path(name).name).write_bytes(z.read(name))
            if name.startswith('BOOT-INF/classes/vn/unicom/thi360/') and name.endswith('.class'):
                dest=deps/name.removeprefix('BOOT-INF/classes/')
                dest.parent.mkdir(parents=True,exist_ok=True)
                dest.write_bytes(z.read(name))
        subprocess.run(['javac','-proc:none','--release','21','-d',str(out),'-cp',
                        os.pathsep.join([str(deps),str(deps/'*')]),str(HERE/'ReplayProbe.java'),str(HERE/'GrantClockReadProbe.java')],check=True)

def replay_service(java, jar, classes):
    return dict(image=java,pull_policy='never',networks=['app'],environment=['ROLL_REPLAY_PASSWORD'],
                volumes=[str(jar)+':/candidate.jar:ro',str(classes)+':/probe:ro'],
                entrypoint=['/usr/bin/java','-Xmx192m','-Dloader.path=/probe','-Dloader.main='+MAIN,
                            '-cp','/candidate.jar','org.springframework.boot.loader.launch.PropertiesLauncher'])

def view(sql,db,sections):
    # One SELECT gives all sections the same PostgreSQL snapshot and avoids
    # starting a separate Compose/psql process for every table on Desktop.
    pairs=[]
    for key,query in sections.items():
        assert key.isidentifier()
        pairs.append("'"+key+"',(select coalesce(jsonb_agg(to_jsonb(rowdata) order by to_jsonb(rowdata)::text),'[]'::jsonb) from ("+query+") rowdata)")
    return json.loads(sql(db,'select jsonb_build_object('+','.join(pairs)+')','api').stdout)

def grant_read_service(java, jar, classes):
    service=replay_service(java, jar, classes)
    service['environment']=['ROLL_API_PASSWORD']
    service['entrypoint']=[v.replace(MAIN,'vn.unicom.thi360.rehearsal.GrantClockReadProbe') for v in service['entrypoint']]
    return service

def grant_read(call, database):
    raw=call('run','--rm','--no-deps','--pull','never','grant-read',database).stdout
    row,=[line.removeprefix(b'FROZEN_GRANTS ') for line in raw.splitlines() if line.startswith(b'FROZEN_GRANTS ')]
    cases=json.loads(row)
    known,missing,old=(cases[k] for k in ('ROLL-CLOCK-KNOWN','ROLL-CLOCK-MISSING','ROLL-108'))
    if not (known['state']=='GRANTED_LATE' and known['dueAt']=='2027-01-08T10:00:00Z' and known['grantedAt']=='2027-01-08T10:01:00Z'
            and missing['state']=='UNKNOWN' and missing['missingYear']==2028 and missing['dueAt'] is None
            and old['state']=='UNKNOWN' and old['receivedAt'] is None and old['ruleVersion'] is None):
        raise ValueError('Restored grant-clock projection differs from the accepted fixtures')
    return cases

LEGACY = dict(
    payments="select id,order_id,amount_vnd,state,is_duplicate from commerce.payment",
    refunds="select id,payment_id,vnp_request_id,state,amount_vnd from commerce.refund",
    grades="select id,version,graded_at,display_score from attempt.attempt where state='SCORED'",
    items="select id,attempt_id,question_id,question_version_no,earned_points from attempt.attempt_item",
    archived="select id,target_type,target_id,action,trace_id,occurred_at from audit.audit_event_archive where trace_id='ROLL-SHARED'",
    outbox="select id,topic,payload,created_at,processed_at,failed_at,attempts from shared.outbox_event",
)
JOINED = dict(LEGACY, **grant_clock_backup.SECTIONS,
    revisions="select id,attempt_id,revision_no,attempt_version,initial_issuance,display_score,effective_at from attempt.official_grade_revision",
    leaves="select revision_id,item_id,issued_mapid_ids from attempt.official_grade_item",
    tickets="select id,owner_id,request_key,queue_id,source_id,related_id,state,version from support.ticket",
    files="""select t.id ticket,m.id message,e.id file,e.owner_id,encode(e.digest,'hex') sha256,e.byte_count,e.state
              from support.ticket t join support.message m on m.ticket_id=t.id join support.message_file mf on mf.message_id=m.id
              join support.evidence e on e.id=mf.file_id and e.message_id=m.id and e.owner_id=t.owner_id""",
    erasureQueue="select file_id from support.evidence_erasure",
    cursor="select money_xid::text,money_seq,watermark from reporting.cash_checkpoint",
    movements="select transition_id,payment_id,observed,kind,amount_vnd from reporting.cash_movement",
    history="select history_id,order_id,observed from reporting.cash_order_history")

def inspect_candidate(state):
    grant_clock_backup.verify(state)
    if not (len(state['tickets'])==len(state['revisions'])==len(state['leaves'])==1):
        raise AssertionError('Expected one grade and ticket')
    ticket,grade,leaf=(state[key][0] for key in ('tickets','revisions','leaves'))
    files={row['file']:row for row in state['files']}
    if ({k:v['state'] for k,v in files.items()}!={FILE:'READY',QUEUED:'REVOKED',ERASED:'REVOKED'} or
            len(state['files'])!=3 or state['erasureQueue']!=[{'file_id':QUEUED}] or
            any(v['ticket']!=ticket['id'] or v['message']!=files[FILE]['message'] for v in files.values())):
        raise AssertionError('Changed attachment binding, revocation, or outstanding erasure')
    blob=files[FILE]
    if not (ticket['source_id'] is None and ticket['related_id'] is None and blob['ticket']==ticket['id']
            and blob['file']==FILE and blob['sha256']==hashlib.sha256(PNG).hexdigest() and blob['byte_count']==len(PNG)
            and grade['id']==leaf['revision_id'] and grade['attempt_version']==1 and leaf['issued_mapid_ids'] is None):
        raise AssertionError('Wrong restored grade, unlinked source or file identity')
    if not (len(state['cursor'])==1 and state['cursor'][0]['watermark']>0 and state['cursor'][0]['money_seq']>0
            and any(m['payment_id'].endswith('000000000021') and m['amount_vnd']==11000 for m in state['movements'])
            and any(h['history_id'].endswith('000000000008') for h in state['history'])):
        raise AssertionError('Expected nonzero importer checkpoint and concrete source rows')
