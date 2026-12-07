import hashlib,json,os,re,subprocess as sp,sys,xml.etree.ElementTree as ET
from pathlib import Path
group=sys.argv[1]
expect=json.loads((Path(__file__).with_name('expected.json')).read_bytes())[group]
methods={}
for name in expect:
 cls,m=name.rsplit('.',1); methods.setdefault(cls,set()).add(m.split('(')[0])
sel=','.join(k+'#'+'+'.join(sorted(v)) for k,v in sorted(methods.items()))
args=['./mvnw','-B','-ntp','-Dit.test='+sel,'-Dspring.test.context.cache.maxSize=2','test-compile','failsafe:integration-test','failsafe:verify']
log=Path(os.environ['RUNNER_TEMP'])/'maven.log'
with log.open('wb') as f:p=sp.run(args,stdout=f,stderr=sp.STDOUT)
rows=[]
for file in sorted(Path('target/failsafe-reports').glob('TEST-*.xml')):
 root=ET.parse(file).getroot()
 for x in root.findall('testcase'):
  fail=next((n for n in x if n.tag in ('skipped','error','failure')),None)
  rows.append(dict(case=x.attrib['classname']+'.'+x.attrib['name'],status=('passed' if fail is None else fail.tag),errorType=(None if fail is None else fail.get('type')),seconds=x.get('time')))
ok=p.returncode==0 and sorted(r['case'] for r in rows)==sorted(expect) and all(r['status']=='passed' for r in rows)
report=dict(workflow=os.environ['GITHUB_RUN_ID'],head=os.environ['GITHUB_SHA'],group=group,selector=sel,expected=len(expect),actual=len(rows),mavenExit=p.returncode,verified=ok,rows=rows,logSha256=hashlib.file_digest(log.open('rb'),'sha256').hexdigest())
Path('qa-original-37.json').write_text(json.dumps(report,indent=2)+'\n')
print(group,len(rows),'of',len(expect),'reported, verified:',ok,flush=True)
if not ok:
 print('Missing',sorted(set(expect)-{r['case'] for r in rows})); print('Unexpected',sorted({r['case'] for r in rows}-set(expect)));print('Failed',[(r['case'],r['status'],r['errorType']) for r in rows if r['status']!='passed'])
 sys.exit(1)
