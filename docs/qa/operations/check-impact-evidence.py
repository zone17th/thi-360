"""Check the pre-PR impact ledger in a Git tree. A consistent ledger is not an acceptance verdict."""
import argparse
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import re
import subprocess
from xml.etree import ElementTree
import zipfile

ROOT = Path(__file__).resolve().parents[3]
QA = 'docs/qa/operations/'
PLAN = 'docs/plans/2026-12-03-van-hanh-pbi-24-26-cook.md'
REGISTER = 'docs/plans/kiem-tra-van-hanh-pbi-24-26/kiem-hoi-quy.md'
C4 = 'c4/backend-c4.json'
REGRESSION = 'regression/ledger-metric.json'
EXPLICIT = 'regression/explicit-backend.json'
REPLAY = 'roll-lost-ack-current.json'
LEGACY_TEST = 'backend/src/test/java/vn/unicom/thi360/commerce/refund/RefundDecisionLegacyCallerIT.java'
BROWSER_FIXTURE = 'backend/src/test/java/vn/unicom/thi360/support/intake/LearnerTicketFilterBrowserIT.java'


def require(condition, why):
    if not condition:
        raise ValueError(why)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def backend_before_changes(entries, changes):
    """Rebuild ancestors of the specified source blobs; preserve every other Git entry."""
    seen = set()
    def tree(directory):
        data = bytearray()
        for entry in entries(directory).split(b'\0'):
            if not entry:continue
            info, name = entry.split(b'\t',1)
            mode,kind,ref = info.split()
            path = directory+'/'+name.decode()
            if path in changes:
                require(kind==b'blob' and path not in seen,'Unexpected test entry: '+path)
                seen.add(path)
                if changes[path] is None:continue
                ref=changes[path].encode()
            elif any(key.startswith(path+'/') for key in changes):
                require(kind==b'tree','Unexpected test directory: '+path)
                ref=tree(path).encode()
            data.extend(mode.lstrip(b'0')+b' '+name+b'\0'+bytes.fromhex(ref.decode()))
        return hashlib.sha1(b'tree '+str(len(data)).encode()+b'\0'+data).hexdigest()
    result=tree('backend')
    require(seen==set(changes),'Missing regression input')
    return result


def exam_template_changes(blob, oid, entries, read, measured_backend, later_fixture, exam_backend):
    """Isolate the published develop exam migration from the earlier operations runs."""
    delta = read('develop-exam-backend-delta.txt')
    # Full upstream git diff --raw --abbrev=40, 8520fe41..bb1bba33, restricted to backend.
    require(digest(delta)=='29d3df41299d32e2877c66aa7fe5ed74205052e7f60c715bc58821fe1e17d6b9',
            'Unrecognized upstream exam change')
    original = {}
    for line in delta.decode().splitlines():
        metadata, path = line.split('\t')
        _, _, old, new, status = metadata.split()
        # If a later verified delta touched the same file, its recorded parent is
        # what this older migration saw. Both complete backend trees are checked.
        prior= later_fixture[path] if path in later_fixture else oid(path)
        require(status in ('A','M') and prior==new, 'Exam source differs from develop: '+path)
        original[path] = None if status=='A' else old
    require(backend_before_changes(entries,{**later_fixture,**original})==measured_backend,
            'Other backend changes since the order tests')
    run = json.loads(read('develop-exam-migration.json'))
    cls = 'vn.unicom.thi360.exam.ExamTemplateIntegrityIT'
    method = 'rowTemplatesOfSp2eSptThptqgHscaCarryNoDefaultLabels'
    xml_data = read('develop-exam-migration.xml')
    xml = ElementTree.fromstring(xml_data)
    counts = dict(tests=1,errors=0,failures=0,skipped=0)
    require(run['mergedBackend']==exam_backend and run['exit']==0 and run['counts']==counts
            and sorted(original)==run['files'] and run['case']==cls+'#'+method
            and '-Dtest='+run['case'] in run['command'] and digest(xml_data)==run['publicXmlSha256']
            and run['migrationSha256']==digest(blob(run['migration'])),
            'Missing focused verification of the exam migration')
    require(xml.get('name')==cls and all(xml.get(k)==str(v) for k,v in counts.items())
            and len(xml.findall('testcase'))==1 and xml[0].tag=='testcase'
            and xml[0].get('classname')==cls and xml[0].get('name')==method and len(xml[0])==0,
            'Exam migration JUnit does not match')
    return original


def check_upstream_runs(blob, oid, entries, read, later=None):
    """Walk back the deltas, binding each JUnit result to the sources at that step."""
    if b'\tupstream-backend-checks.json\0' not in entries(QA.rstrip('/')):
        return {}, []
    runs=json.loads(read('upstream-backend-checks.json'))
    undo, verified, previous_sources = {}, [], {}
    later=later or {}
    backend=backend_before_changes(entries,later) if later else oid('backend')
    for spec in reversed(runs):
        raw=read(spec['receipt'])
        require(digest(raw)==spec['sha256'],'Changed upstream result')
        run=json.loads(raw)
        delta=read(spec['delta'])
        require(run['upstreamRawSha256']==digest(delta) and run['mergedBackend']==backend and
                run['exit']==0,'Upstream run has different inputs')
        paths=set()
        measured_sources=previous_sources.copy()
        prior_files=spec.get('parentTestSources',{})
        for line in delta.decode().splitlines():
            metadata,path=line.split('\t')
            mode,newmode,old,new,status=metadata.split()
            expected=undo[path] if path in undo else oid(path)
            require(path.startswith('backend/') and path not in paths and path not in later and
                    status in ('A','M') and newmode=='100644' and expected==new and
                    ((status=='A' and mode==':000000' and old=='0'*40) or (status=='M' and mode==':100644')),
                    'Unverified upstream file: '+path)
            undo[path]=None if status=='A' else old
            if path.startswith('backend/src/test/java/'):
                if path in prior_files:
                    b=read(prior_files[path]);object_id=hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()
                    require(status=='M' and object_id==old,'Invalid parent test source: '+path)
                    previous_sources[path]=b
                else:
                    # Cannot attribute a subsequent historical test to the current source by accident.
                    previous_sources[path]=None
            paths.add(path)
        require(set(prior_files)<=paths and all(p.startswith('backend/src/test/java/') for p in prior_files),
                'Unrelated parent test source')
        backend=backend_before_changes(entries,{**later,**undo})
        require(sorted(paths)==run['changed'] and backend==run['previousBackend'],
                'Unmeasured changes outside the upstream delta')
        expected_methods={(c,m) for c,methods in spec['requiredMethods'].items() for m in methods}
        total=len(expected_methods)
        require(total>0 and run['counts']==dict(tests=total,failures=0,errors=0,skipped=0),'Incomplete upstream test coverage')
        archive=read(spec['archive']);require(digest(archive)==run['archiveSha256'],'Changed upstream JUnit archive')
        seen,files=set(),set()
        with zipfile.ZipFile(io.BytesIO(archive)) as z:
            for invocation in run['invocations']:
                prefix=invocation['directory']+'/'
                suites=invocation['testedMethods']
                commands=[a[len('-Dtest='):] for a in invocation['commands'] if a.startswith('-Dtest=')]
                require(invocation['exit']==0 and len(commands)==1 and set(commands[0].split(','))=={
                    k+'#'+'+'.join(v) for k,v in suites.items()},'Upstream test selectors differ')
                require(set(suites)==set(invocation['reports']) and prefix+'maven-summary.log' not in files,'Repeated upstream result')
                files.add(prefix+'maven-summary.log');summary=z.read(prefix+'maven-summary.log').decode().splitlines()
                require('[INFO] BUILD SUCCESS' in summary,'Incomplete upstream Maven run')
                for cls,methods in suites.items():
                    source='backend/src/test/java/'+cls.replace('.','/')+'.java'
                    measured=measured_sources[source] if source in measured_sources else blob(source)
                    report=invocation['reports'][cls];name='TEST-'+cls+'.xml';files.add(prefix+name)
                    data=z.read(prefix+name);xml=ElementTree.fromstring(data)
                    counts=dict(tests=len(methods),failures=0,errors=0,skipped=0);cases=xml.findall('testcase');pairs={(cls,m) for m in methods}
                    require(methods and len(pairs)==len(methods) and not pairs&seen and report['file']==name and
                            report['counts']==counts and digest(data)==report['publicXmlSha256'] and
                            xml.get('name')==cls and all(xml.get(k)==str(v) for k,v in counts.items()) and
                            sorted(c.get('name') for c in cases)==sorted(methods) and
                            all(c.get('classname')==cls and not len(c) for c in cases) and
                            measured is not None and digest(measured)==run['testSources'][cls] and
                            any(line.startswith(f'[INFO] Tests run: {len(methods)}, Failures: 0, Errors: 0, Skipped: 0,')
                                and line.endswith(' -- in '+cls) for line in summary),'Invalid upstream test: '+cls)
                    seen.update(pairs)
            require(len(z.namelist())==len(files) and set(z.namelist())==files and seen==expected_methods,
                    'Wrong upstream JUnit cases or archive contents')
        verified.append(dict(receipt=spec['receipt'],backend=run['mergedBackend'],tests=total))
    return undo, verified


def check_order_delta(blob, oid, entries, read, c4):
    """Verify the exact four-file change and its focused results without reattributing earlier runs."""
    receipt = json.loads(read('impact-order-delta.json'))
    api = 'backend/src/main/java/vn/unicom/thi360/commerce/admin/'
    tests = 'backend/src/test/java/vn/unicom/thi360/'
    model, query = api+'api/OrderAttentionSummary.java', api+'infrastructure/AdminOrderQueryRepository.java'
    order, desk = tests+'commerce/admin/OrderAttentionIT.java', tests+'identity/DeskBrowserIT.java'
    watched = receipt['changedBlobs']
    require(set(watched)=={model,query,order,desk} and entries is not None,'Unexpected order impact scope')
    require(receipt['measuredInputs']==c4['inputs'] and set(receipt['currentInputs'])==set(c4['inputs']) and
            all(receipt['currentInputs'][p]==oid(p) for p in c4['inputs'] if p!='backend'),
            'Order verification references different inputs')
    measured = receipt['currentInputs']['backend']
    desk_bytes = blob(desk)
    later_fixture = {}
    after_exam = {}
    if b'\tdesk-ci-scope.json\0' in entries(QA.rstrip('/')):
        split=json.loads(read('desk-ci-scope.json'))
        archive=read('desk-ci-scope.zip')
        require(digest(archive)==split['archiveSha256'] and split['backend']==oid('backend') and
                split['fixtureSha256']==digest(desk_bytes) and split['workflowSha256']==digest(blob('.github/workflows/e2e.yml')),
                'Isolated desk fixture inputs differ')
        cases={'transfer':('transferChangesTwoOpenDesks','admin-support-desk.spec.ts'),
               'incident':('incidentMembershipAt320','operations/desk-incident-membership.spec.ts')}
        with zipfile.ZipFile(io.BytesIO(archive)) as z:
            desk_bytes=z.read('parent/DeskBrowserIT.java')
            for key,(method,spec) in cases.items():
                x=ElementTree.fromstring(z.read(key+'.xml'));test=x.findall('testcase')
                report=json.loads(z.read(key+'.browser.json'))
                require(len(test)==1 and test[0].get('name')==method and not len(test[0]) and
                        test[0].get('classname')=='vn.unicom.thi360.identity.DeskBrowserIT' and
                        [x.get(k) for k in ('tests','errors','failures','skipped')]==['1','0','0','0'] and
                        report['specs']==[PurePosixPath(spec).name] and
                        [report['stats'][k] for k in ('expected','unexpected','skipped','flaky')]==[1,0,0,0] and
                        split['specSha256'][spec]==digest(blob('e2e/tests/'+spec)),
                        'Isolated desk browser result differs: '+key)
        # Restore this single historical test file, never the production sources.
        after_exam[desk]=hashlib.sha1(b'blob '+str(len(desk_bytes)).encode()+b'\0'+desk_bytes).hexdigest()
        require(backend_before_changes(entries,after_exam)==split['parentBackend'], 'Desk fixture delta exceeds its scope')
    if oid(desk)!=watched[desk]['after']:
        # Restore only the bytes preceding the separately exercised journal-only method.
        # The reconstruction must match the exact blob used by the earlier desk/filter run.
        journal = json.loads(read('desk-journal-focused.json'))
        marker = b'    @Test\n    @EnabledIfEnvironmentVariable(named="DESK_BROWSER_SCOPE", matches="journal")\n'
        following = b'    @Test void transferChangesTwoOpenDesks()'
        spec = 'e2e/tests/operations/desk-journal-roundtrip.spec.ts'
        require(journal['javaPassed']==journal['browserPassed']==1 and journal['noRetry'] is True and
                journal['fixtureSha256']=={desk:digest(desk_bytes),spec:digest(blob(spec))} and
                desk_bytes.count(marker)==desk_bytes.count(following)==1,
                'Unverified desk journal test input')
        start = desk_bytes.index(marker)
        require(desk_bytes.index(following)>start, 'Unrecognized journal fixture boundary')
        desk_bytes = desk_bytes[:start]+desk_bytes[desk_bytes.index(following):]
        old_desk = hashlib.sha1(b'blob '+str(len(desk_bytes)).encode()+b'\0'+desk_bytes).hexdigest()
        require(old_desk==watched[desk]['after'], 'Desk changes outside the measured journal test')
        later_fixture[desk]=old_desk
    newer,latest_runs=check_upstream_runs(blob,oid,entries,read,after_exam)
    require(not newer.keys() & (watched.keys() | later_fixture.keys()),'Overlapping upstream and order test inputs')
    changes={**newer,**later_fixture}
    exam_backend=backend_before_changes(entries,changes) if changes else oid('backend')
    upstream = {} if measured==exam_backend else exam_template_changes(blob,oid,entries,read,measured,changes,exam_backend)
    overlap=newer.keys() & upstream.keys()
    if overlap:
        migration_test='vn.unicom.thi360.exam.ExamTemplateIntegrityIT'
        method='rowTemplatesOfSp2eSptThptqgHscaCarryNoDefaultLabels'
        covered=set();migration_exercised=False
        migration_path=json.loads(read('develop-exam-migration.json'))['migration']
        # latest_runs is newest first. Unchanged earlier proofs remain attached to
        # their own backend. Every later edit of an overlapping test must exercise it.
        for entry in latest_runs:
            run=json.loads(read(entry['receipt']));changed=set(run['changed']);affected=overlap & changed
            if not affected and migration_path not in changed:continue
            classes={c for i in run['invocations'] for c in i['testedMethods']}
            exercised={'backend/src/test/java/'+c.replace('.','/')+'.java' for c in classes}
            require(affected<=exercised,'Overlapping test source was not exercised on its changed backend')
            fresh=any(method in i['testedMethods'].get(migration_test,[]) for i in run['invocations'])
            require(migration_path not in changed or fresh,'Updated migration was not exercised')
            migration_exercised|=fresh;covered.update(affected)
        require(covered==overlap and migration_exercised,'Missing fresh exam migration evidence')
    old = {**newer,**upstream}
    for path, versions in watched.items():
        require(set(versions)=={'before','after'} and re.fullmatch(r'[0-9a-f]{40}',versions['before']) and
                versions['before']!=versions['after']==later_fixture.get(path,oid(path)),'Unverified change to '+path)
        old[path]=versions['before']
    require(backend_before_changes(entries,old)==c4['backendTree'],'Unverified changes outside the measured order delta')
    restored = json.loads(read('restored-attention.json'))
    measurement = restored['measurement']
    require(receipt['currentInputs']['backend']==restored['backendTree'] and
            measurement['passed'] is True and measurement['readOnly'] is True and
            measurement['refundsUnchanged'] is True and measurement['projectClean'] is True,
            'Restored order reader came from another backend')
    fixture = json.loads(read('scoped-ui-fixtures.json'))
    browser = json.loads(read('desk-filter-browser.json'))
    require(fixture['inputs'][desk]==digest(desk_bytes) and
            browser['productSource']==fixture['product'] and browser['file']=='operations/support-audit-layout.spec.ts' and
            browser['stats']['expected']==1 and all(browser['stats'][k]==0 for k in ('unexpected','flaky','skipped')),
            'Changed desk fixture was not exercised')
    cases = {
        'attention': ('vn.unicom.thi360.commerce.admin.OrderAttentionIT',
                      'countsAndFiltersAllSixAttentionBucketsRespectsExact24hBoundaryAndClearsRefundedDuplicate'),
        'permissions': ('vn.unicom.thi360.commerce.admin.OrderPermissionMatrixIT',
                        'enforcesSingleRequiredPermissionOnAllElevenCm5AdminEndpointsWithNoDbMutationOnReject'),
    }
    files = {'attention':'order-attention-integration.json','permissions':'order-permission-current.json'}
    results = {}
    with zipfile.ZipFile(io.BytesIO(read('impact-order-junit.zip'))) as archive:
        expect_files = {'TEST-'+cls+'.xml' for cls,_ in cases.values()}|{'maven-summary.log'}
        require(len(archive.namelist())==len(expect_files) and set(archive.namelist())==expect_files,'Bad order JUnit archive')
        log = archive.read('maven-summary.log').decode()
        for key,(cls,method) in cases.items():
            ref = files[key]
            raw = read(ref)
            require(digest(raw)==receipt['receipts'][key], 'Order receipt checksum changed: '+ref)
            case = json.loads(raw)
            require(case['counts']==dict(tests=1,failures=0,errors=0,skipped=0) and
                    case['case']==method, 'Invalid order verification: '+key)
            source = 'backend/src/test/java/'+cls.replace('.','/')+'.java'
            data = archive.read('TEST-'+cls+'.xml'); xml = ElementTree.fromstring(data)
            require(xml.get('name')==cls and all(xml.get(k)==str(n) for k,n in case['counts'].items()) and
                    len(xml.findall('testcase'))==1, 'Invalid order JUnit counts')
            tc=xml.find('testcase')
            require(tc.get('name')==method and tc.get('classname')==cls and len(tc)==0 and
                    digest(data)==receipt['junit'][key] and digest(blob(source))==receipt['testSources'][key] and
                    re.search(r'(?m)^\[INFO\] Tests run: 1, Failures: 0, Errors: 0, Skipped: 0,.* -- in '+re.escape(cls)+r'\r?$',log),
                    'Unverified order check: '+key)
            if key=='attention':
                require(case['sourceSha256']==digest(blob(source)), 'Wrong six-bucket test source')
            else:
                require(case['inputs']==receipt['currentInputs'] and case['exit']==0 and
                        case['publicXmlSha256']==digest(data) and '-Dtest='+cls+'#'+method in case['command'],
                        'Wrong order permissions run or selector')
            results[key]=dict(suite=cls,method=method,tests=1,receipt=ref,junitSha256=digest(data))
    return dict(previousBackend=c4['backendTree'],orderTestsBackend=measured,currentBackend=oid('backend'),
                changedPaths=sorted(watched),upstreamExamPaths=sorted(upstream),checks=results,additionalRuns=latest_runs)


def check(blob, oid, entries=None):
    def read(relative):
        p = PurePosixPath(relative)
        require(not p.is_absolute() and '..' not in p.parts, 'Invalid evidence path: '+relative)
        return blob(QA+relative)

    ledger = json.loads(read('impact-checks.json'))
    register = blob(REGISTER)
    require(ledger['planPath'] == REGISTER and digest(register) == ledger['sourceHash'], 'Impact register changed')
    planned = {}
    for line in register.decode().splitlines():
        m = re.fullmatch(r'\| \[([A-Z]+-I\d+)\]\([^)]+\) \| (.+?) \| (.+?) \| (.+) \|', line)
        if m:
            key, subject, owner, refs = m.groups()
            require(key not in planned, 'Duplicate plan row '+key)
            planned[key] = (subject, owner, re.findall(r'\[([A-Z]+/AC-\d+)\]', refs))
    ids = [row['id'] for row in ledger['rows']]
    require(len(ids) == len(set(ids)) and set(ids) == set(planned) and ids, 'Missing, duplicated or unexpected impact row')
    spec = blob(PLAN)
    c4 = json.loads(read(C4))
    regression = json.loads(read(REGRESSION))
    require(c4['planSha256'] == regression['planSha256'] == digest(spec), 'Wrong test plan')
    require(set(regression['inputs'])=={'backend','contracts/mobile','infra/keycloak/thi-360-realm.json'},'Incomplete test input identity')
    additional=None
    order_delta=None
    fixture_changes={}
    if 'inputs' in c4:
        # The refreshed runs used the very same backend, mobile contract and realm.
        # All three can be checked after a clean replay, even without historic Git refs.
        require(ledger.get('additionalRegressionCatalog')==EXPLICIT,'Missing full regression catalog')
        additional=json.loads(read(EXPLICIT))
        require(additional['planSha256']==digest(spec),'Wrong explicit regression plan')
        require(c4['testedTree']==regression['testedTree']==additional['testedTree'],'Runs have different source snapshots')
        require(c4['inputs']==regression['inputs']==additional['inputs']
                and c4['backendTree']==c4['inputs']['backend'],'Inconsistent measured inputs')
        require(all(oid(p)==ref for p,ref in c4['inputs'].items() if p!='backend'),'Non-backend test inputs changed')
        if oid('backend')!=c4['backendTree']:
            order_delta=check_order_delta(blob,oid,entries,read,c4)
        require(additional['newTests']==sum(s['executed'] for s in additional['summaries'].values())
                and additional['summaries']['RefundDecisionLegacyCallerIT']['source']==LEGACY_TEST,
                'Invalid explicit regression catalog')
        previous_backend=c4['backendTree'] if order_delta else oid('backend')
    elif 'additionalRegressionCatalog' in ledger:
        require(ledger['additionalRegressionCatalog']==EXPLICIT,'Unknown regression catalog')
        additional=json.loads(read(EXPLICIT))
        require(additional['addedTest']==LEGACY_TEST and additional['planSha256']==digest(spec),'Wrong compatibility test or plan')
        require(entries is not None,'Missing Git inputs for test-only addition')
        if oid('backend')!=additional['inputs']['backend']:
            # The measured suites do not use this browser fixture. Accept only
            # the recorded replacement of its seed clock, never a product change.
            fixture=json.loads(read('learner-read-recovery.json'))['fixtureChange']
            require(fixture['path']==BROWSER_FIXTURE and fixture['after']==oid(BROWSER_FIXTURE)
                    and fixture['before']=='6e10bd732b9bd9b7ec1dd231ee4c3a4835bee1cd'
                    and fixture['after']=='777eb1bf9f7006eb35787621360daab5065ff777','Unexpected browser fixture change')
            fixture_changes[BROWSER_FIXTURE]=fixture['before']
        require(set(additional['inputs'])==set(regression['inputs']) and
                all((backend_before_changes(entries,fixture_changes) if path=='backend' and fixture_changes else oid(path))==ref
                    for path,ref in additional['inputs'].items()),'Latest test inputs changed')
        previous_backend=backend_before_changes(entries,{**fixture_changes,LEGACY_TEST:None})
        require(additional['previousBackend']==previous_backend and
                additional['summaries']['RefundDecisionLegacyCallerIT']['source']==LEGACY_TEST and
                additional['newTests']==sum(s['executed'] for s in additional['summaries'].values()),
                'Invalid compatibility regression provenance')
    else:
        previous_backend=oid('backend')
    require(c4['backendTree'] == regression['inputs']['backend'] == previous_backend, 'Backend differs from the measured source')
    for path, object_id in regression['inputs'].items():
        if path!='backend':require(oid(path) == object_id, 'Test input changed: '+path)
    groups = {}
    for task in ('LEDGER','METRIC'):
        block = spec.decode().split('## '+task+' ·',1)[1].split('\n## ',1)[0]
        selectors, = re.findall(r"(?m)^- Hồi quy[^\n]*?'[-]Dtest=([\w,]+)' test",block)
        groups[task] = selectors.split(',')
    require(groups == regression['planned'], 'Regression suites differ from the task contracts')
    all_named = set(groups['LEDGER']+groups['METRIC'])
    reused = regression['reused']
    require(reused['catalog']==C4 and reused['tree']==c4['testedTree'] and
            set(reused['suites'])==all_named.intersection(c4['summaries']) and
            set(regression['summaries'])==all_named-set(reused['suites']), 'Invalid source for named regression results')
    require(regression['newTests']==sum(item['executed'] for item in regression['summaries'].values()) and
            regression['reusedTests']==sum(c4['summaries'][name]['executed'] for name in set(reused['suites'])),
            'Regression totals do not match individual suites')
    profiles = {
        C4: (c4, 'c4/junit.zip', c4['summaries']),
        REGRESSION: (regression, 'regression/ledger-metric-junit.zip', regression['summaries']),
    }
    if additional:
        profiles[EXPLICIT]=(additional,'regression/explicit-backend-junit.zip',additional['summaries'])
    if 'rollReplayCatalog' in ledger:
        require(ledger['rollReplayCatalog']==REPLAY,'Unexpected refund replay catalog')
        result=json.loads(read(REPLAY))
        cls='vn.unicom.thi360.operations.OperationsUpgradeReplayIT'
        method='signedRefundLosesAckAndCashRestartPreservesSourceIds'
        require(result['method']==cls+'#'+method and result['inputs']==regression['inputs']
                and result['tests']==1 and all(result[k]==0 for k in ('mavenExit','failures','errors','skipped'))
                and result['externalReceived']==1 and result['apiRequestsWith201']==3
                and result['sourceVnd']==400000 and result['refundVnd']==80000,'Invalid refund replay receipt')
        require(result['junit']=='roll-lost-ack-junit.xml' and digest(read(result['junit']))==result['junitSha256'],
                'Changed refund replay JUnit')
        item=dict(source='backend/src/test/java/'+cls.replace('.','/')+'.java',sourceBlob=result['testBlob'],
                  cases=[method],executed=1,log='TEST-'+cls+'.xml',logSha256=result['junitSha256'])
        profiles[REPLAY]=(dict(testedTree=result['candidate'],command=result['command'],run=result['run']),
                          'roll-replay-junit.zip',{'OperationsUpgradeReplayIT':item})
    inspect_cache, archives, commands = {}, {}, {}
    def inspect_suite(catalog, suite):
        key = (catalog, suite)
        if key not in inspect_cache:
            source, archive, summaries = profiles[catalog]
            item = summaries[suite]
            tree = source['testedTree']
            require(oid(item['source']) == item['sourceBlob'], 'Test source changed: '+suite)
            require(isinstance(source['command'],list) and source['command'], 'Missing run command')
            # A passing report from an unrelated invocation is not evidence of this run.
            selectors = {entry for arg in source['command'] if arg.startswith(('-Dtest=','-Dit.test='))
                         for entry in arg.split('=',1)[1].split(',')}
            require(suite in selectors, 'Suite missing from recorded selectors: '+suite)
            if archive not in archives:
                archives[archive] = zipfile.ZipFile(io.BytesIO(read(archive)))
                names = archives[archive].namelist()
                require(len(set(names)) == len(names),'Duplicate JUnit entries: '+archive)
            raw = archives[archive].read(item['log'])
            require(digest(raw) == item['logSha256'], 'JUnit checksum mismatch: '+suite)
            xml = ElementTree.fromstring(raw)
            cls = xml.get('name','')
            cases = xml.findall('testcase')
            require(cls.rsplit('.',1)[-1] == suite and item['log'] == 'TEST-'+cls+'.xml', 'Wrong JUnit suite: '+suite)
            require([x.get('name') for x in cases] == item['cases'] and
                    int(xml.attrib['tests']) == len(cases) == item['executed'] > 0,'Wrong test count/methods: '+suite)
            require(all(int(xml.attrib[k]) == 0 for k in ('failures','errors','skipped')) and
                    all(c.get('classname') == cls and all(c.find(k) is None for k in ('error','failure','skipped')) for c in cases),
                    'Non-passing JUnit suite: '+suite)
            summary = archives[archive].read('maven-summary.log').decode().splitlines()
            require('[INFO] BUILD SUCCESS' in summary and any(re.fullmatch(
                r'\[INFO\] Tests run: '+str(len(cases))+r', Failures: 0, Errors: 0, Skipped: 0,.* -- in '+re.escape(cls),s)
                for s in summary),'Missing Maven suite result: '+suite)
            commands[catalog] = dict(testedTree=tree,command=source['command'],run=source['run'])
            inspect_cache[key] = dict(suite=suite,tests=len(cases),catalog=catalog,
                                      log=archive+'#'+item['log'],sha256=item['logSha256'])
        return inspect_cache[key]

    if 'inputs' in c4:
        criteria={}
        for line in spec.decode().splitlines():
            if not re.match(r'^\| R-\d / AC-\d+ \|',line):continue
            _,key,owner,_,requirement,names,_=line.split('|')
            require(key.strip() not in criteria,'Duplicate C4 criterion')
            criteria[key.strip()]=(re.search(r'\[(\w+)\]',owner)[1],requirement.strip(),
                                   re.findall(r'\b[A-Z]\w+(?:Tests?|IT)\b',names))
        recorded=[row['spec'] for row in c4['criteria']]
        require(len(recorded)==len(set(recorded))==len(criteria)==18 and set(recorded)==set(criteria),'Incomplete C4 criteria')
        named={s for _,_,suites in criteria.values() for s in suites}
        require(named==set(c4['summaries']) and c4['javaSuites']==len(named)==29,'Incomplete C4 selector coverage')
        actual=sum(inspect_suite(C4,s)['tests'] for s in named)
        require(actual==c4['uniqueTestsExecuted'],'C4 total differs from its JUnit cases')
        for row in c4['criteria']:
            require((row['owner'],row['requirement'],row['suites'])==criteria[row['spec']],'Wrong C4 criterion mapping')
            require(row['namedTestsExecuted']==sum(inspect_suite(C4,s)['tests'] for s in row['suites']),
                    'C4 criterion count differs from its JUnit cases')
    rows = []
    covered = {task:set() for task in groups}
    for row in ledger['rows']:
        key = row['id']
        require((row['subject'], row['owner'], row['requiredTaskACs']) == planned[key],'Wrong contract/owner: '+key)
        require(row['finalVerified'] is False,'Unexpected final sign-off: '+key)
        junit, other = [], []
        for item in row['partialEvidence']:
            if 'suite' in item:
                catalog = item.get('catalog', C4)
                result = inspect_suite(catalog,item['suite'])
                require(item['log'] == result['log'] and item['suiteCases'] == result['tests'] and
                        item['tree'] == commands[catalog]['testedTree'],'Wrong log/count/tree: '+key+'/'+item['suite'])
                junit.append(result)
            else:
                path = item['artifact']
                data = read(path)
                require(data and item['label'], 'Empty reference: '+path)
                if path.endswith('.json'):
                    json.loads(data)
                other.append(dict(artifact=path,label=item['label'],sha256=digest(data)))
        if additional and key in additional['byImpact']:
            require(set(additional['byImpact'][key]) <= {x['suite'] for x in junit}, 'Missing explicit regression for '+key)
        if key=='ROLL-I1' and REPLAY in profiles:
            require({(REPLAY,'OperationsUpgradeReplayIT'),(C4,'DirectAuditLookupArchiveIT'),(C4,'PublishedScoreCorrectionIT')}
                    <= {(x['catalog'],x['suite']) for x in junit}, 'Missing refund, archive or grade results for ROLL-I1')
        task = key.split('-I')[0]
        if key in regression['byImpact']:
            names = regression['byImpact'][key]
            require(task in covered and set(names) <= {j['suite'] for j in junit} and
                    set(names) <= set(groups[task]), 'Missing named regression evidence: '+key)
            covered[task].update(names)
        rows.append(dict(id=key,owner=row['owner'],requiredTaskACs=row['requiredTaskACs'],junit=junit,
                         references=other,state='JUNIT_CHECKED' if junit else 'REFERENCES_ONLY' if other else 'NO_REFERENCE'))
    require(set(regression['byImpact'])=={'LEDGER-I1','LEDGER-I2','METRIC-I1','METRIC-I2'} and
            all(covered[t] == set(groups[t]) for t in groups),'Incomplete regression selector coverage')
    # Only explicit Maven selectors in regression bullets are counted here; a class
    # absent from these two JUnit archives may have been run elsewhere.
    sections = re.split(r'^## ([A-Z]+) ·[^\n]*',spec.decode(),flags=re.M)
    backend_selectors = {}
    for task,body in zip(sections[1::2],sections[2::2]):
        tests = body.partition('**Test plan:**')[2].split('**Design / references:**',1)[0]
        requested = set()
        for line in tests.splitlines():
            if line.startswith('- Hồi quy'):
                for selector in re.findall(r'-D(?:it\.)?test=([\w,#*+.-]+)',line):
                    requested.update(selector.split(','))
        if requested:
            matched = {}
            for name in sorted(requested):
                for catalog,(_,_,index) in profiles.items():
                    if name in index:
                        matched[name]=inspect_suite(catalog,name)
                        break
            backend_selectors[task]=dict(verified=matched,notInTheseArchives=sorted(requested-matched.keys()))
    if additional:
        wanted={name for group in backend_selectors.values() for name in group['verified']}
        expected=wanted-set(c4['summaries'])-set(regression['summaries'])
        expected_by_task={task:sorted(g['verified'].keys() & expected) for task,g in backend_selectors.items()}
        require(all(not group['notInTheseArchives'] for group in backend_selectors.values()) and
                set(additional['summaries'])==expected and
                additional['planned']==expected_by_task and
                expected <= {s for suites in additional['byImpact'].values() for s in suites},'Incomplete explicit Maven regressions')
    for file in archives.values():
        file.close()
    counts = {state:sum(r['state']==state for r in rows) for state in ('JUNIT_CHECKED','REFERENCES_ONLY','NO_REFERENCE')}
    return dict(scope='Local evidence consistency; linked receipts alone do not prove a row, and no row is signed on a final PR.',
                counts=counts,commands=commands,rows=rows,explicitBackendRegressionBullets=backend_selectors,
                scopedBackendRevalidation=order_delta)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--tree',default='HEAD',help='Commit or tree containing both product source and QA ledger')
    p.add_argument('--json',action='store_true')
    args = p.parse_args()
    def git(*argv):
        return subprocess.check_output(['git','-C',str(ROOT),*argv])
    tree = git('rev-parse','--verify','--end-of-options',args.tree+'^{tree}').decode().strip()
    from functools import cache
    @cache
    def blob(path):return git('show',tree+':'+path)
    @cache
    def oid(path):return git('rev-parse','--verify',tree+':'+path).decode().strip()
    @cache
    def entries(path):return git('ls-tree','-z',tree+':'+path)
    data = check(blob,oid,entries)
    if args.json:print(json.dumps(dict(tree=tree,**data),ensure_ascii=True,indent=2))
    else:print(tree,len(data['rows']),'impact rows;',data['counts'],'(pre-PR, no sign-off)')


if __name__=='__main__':
    main()
