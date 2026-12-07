"""Upload no raw XCTest bundle, private application state or credentials."""
import hashlib,json,os,shutil,subprocess as sp,tarfile
from pathlib import Path
a=Path(__file__).resolve().parent;p=Path(os.environ['RUNNER_TEMP'])/'duo-private';d=a/'evidence';d.mkdir(exist_ok=True)
if not p.is_dir():raise SystemExit(0)
locale=os.environ['POSE_LOCALE'];assert locale in ('vi','en')
def digest(f):
 with f.open('rb') as z:return hashlib.file_digest(z,'sha256').hexdigest()
paths=[f for f in p.iterdir() if (f.name.endswith('.xcresult') and f.is_dir()) or (f.suffix in ('.log','.json') and f.is_file())]
service=p/'services/service-result.json'
if service.exists():paths.append(service)
if not paths:raise SystemExit(0)
# Make native failure summaries and the Device Hub accessibility tree readable
# by the recipient without another Mac. They stay inside the encrypted bundle.
for xc in [f for f in paths if f.suffix=='.xcresult' and (f/'Info.plist').is_file()]:
 r=sp.run(['xcrun','xcresulttool','get','test-results','summary','--path',str(xc)],capture_output=True)
 if r.returncode==0:
  summary=p/(xc.stem+'-summary.json');summary.write_bytes(r.stdout);paths.append(summary)
 if xc.stem in ('Open','Close') and not (p/'capture.json').exists():
  target=p/(xc.stem+'-attachments')
  r=sp.run(['xcrun','xcresulttool','export','attachments','--path',str(xc),'--output-path',str(target)],capture_output=True)
  if r.returncode==0 and target.is_dir():paths.append(target)
bundle=p/'originals.tgz'
with tarfile.open(bundle,'w:gz',compresslevel=1) as t:
 for f in sorted(paths):t.add(f,arcname=str(f.relative_to(p)))
target=d/(locale+'-originals.cms')
openssl=os.environ.get('DUO_ARCHIVE_OPENSSL','/usr/bin/openssl')
sp.run([openssl,'cms','-encrypt','-aes-256-cbc','-binary','-in',str(bundle),'-outform','DER','-out',str(target),str(a/'archive-recipient.pem')],check=True)
(d/(locale+'-archive.json')).write_text(json.dumps(dict(archiveSha256=digest(bundle),encryptedSha256=digest(target),names=[str(f.relative_to(p)) for f in paths]),indent=2))
bundle.unlink()
