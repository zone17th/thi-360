"""Probe only the public simulator hinge, not the product app."""
import hashlib,json,os,struct,subprocess as sp,tempfile,time,uuid
from pathlib import Path
out=Path('evidence');out.mkdir(exist_ok=False)
def run(*args,timeout=80):
 with tempfile.TemporaryFile() as f:
  sp.run(list(map(str,args)),stdout=f,stdin=sp.DEVNULL,check=True,timeout=timeout)
  f.seek(0);return f.read().decode().strip()
def put(name,obj):(out/name).write_text(json.dumps(obj,indent=2)+'\n')
def sim(*args,timeout=80):return run('xcrun','simctl',*args,timeout=timeout)
def displays(dev):
 f=out/'latest-display.json'
 f.unlink(missing_ok=True)
 run('xcrun','devicectl','device','info','displays','--device',dev,'--timeout','12','--json-output',f,timeout=19)
 return json.loads(f.read_bytes())['result']['displays']
def capture(tag,did):
 size={1:[1398,2034],3:[2007,2853]}[did]
 end=time.monotonic()+64
 while time.monotonic()<end:
  try:
   before=displays(dev);rows=[v for v in before if v['primary']]
   if len(rows)==1 and rows[0]['displayId']==did and rows[0]['active'] and rows[0]['backlightState']=='activeOn' and rows[0]['nativeSize']==size:break
  except (sp.SubprocessError,OSError,ValueError,KeyError):pass
  time.sleep(.7)
 else:raise RuntimeError('No expected active display at '+tag)
 put(tag+'-before.json',before);f=out/(tag+'.png')
 sim('io',dev,'screenshot','--display='+str(did),'--type=png','--mask=ignored',f)
 after=displays(dev);put(tag+'-after.json',after);assert after==before,tag
 raw=f.read_bytes();assert raw[:8]==b'\x89PNG\r\n\x1a\n' and list(struct.unpack('>II',raw[16:24]))==size and raw[-8:-4]==b'IEND'
 return {'id':did,'dimensions':size,'sha256':hashlib.sha256(raw).hexdigest()}
def wait_marker(tag):
 end=time.monotonic()+(175 if tag=='cover' else 25)
 while time.monotonic()<end:
  if proc.poll() is not None:raise RuntimeError('XCTest exited before '+tag)
  try:
   folder=Path(sim('get_app_container',dev,'vn.unicom.hinge.control.tests.xctrunner','data',timeout=8))
   assert dev.lower() in str(folder).lower() and folder.is_dir()
   box=folder/'Library'/'Caches'/('hinge-'+token);rec=box/(tag+'.json')
   if rec.is_file():
    doc=json.loads(rec.read_bytes());assert doc['token']==token and doc['stage']==tag
    return box,doc
  except (sp.SubprocessError,FileNotFoundError):pass
  time.sleep(.7)
 raise RuntimeError('Native XCTest did not announce '+tag)
version=run('xcodebuild','-version');assert version.splitlines()==['Xcode 27.2','Build version 27B52']
plat=Path(run('xcrun','--sdk','iphonesimulator','--show-sdk-platform-path'))
framework=plat/'Developer/Library/Frameworks/XCUIAutomation.framework'
headers={f.name:hashlib.sha256(f.read_bytes()).hexdigest() for f in (framework/'Headers').glob('*.h') if 'hinge' in f.read_text(errors='replace').lower()}
put('public-sdk.json',{'xcode':version,'sdk':run('xcrun','--sdk','iphonesimulator','--show-sdk-version'),'publicHingeHeaderDigests':headers})
basecmd=['xcodebuild','-project','NativeHinge.xcodeproj','-scheme','HingeControl','-derivedDataPath','dd','-parallel-testing-enabled','NO','-jobs','2']
with (out/'build.log').open('xb') as f:
 build=sp.run(basecmd+['-destination','generic/platform=iOS Simulator','ARCHS=arm64','ONLY_ACTIVE_ARCH=YES','build-for-testing'],stdout=f,stderr=sp.STDOUT,timeout=420)
if build.returncode:
 for line in (out/'build.log').read_text(errors='replace').splitlines():
  if 'error:' in line:print(line,flush=True)
 raise RuntimeError('Public-native-hinge build failed before creating a simulator: '+version)
dev=sim('create','UNI3032 angle control','com.apple.CoreSimulator.SimDeviceType.iPhone-Duo','com.apple.CoreSimulator.SimRuntime.iOS-27-1')
assert str(uuid.UUID(dev))==dev.lower();token=str(uuid.uuid4());xc=out/'native.xcresult'
cmd=['xcodebuild','-project','NativeHinge.xcodeproj','-scheme','HingeControl','-destination','platform=iOS Simulator,id='+dev,'-derivedDataPath','dd','-parallel-testing-enabled','NO','-jobs','2','-only-testing:HingeUITests/NativeHingeTests/testOpenAndRestore']
row={};proc=None
put('inputs.json',{'device':dev,'token':token,'xcode':version,'runtime':'iOS 27.1','deviceType':'iPhone Duo','selector':cmd[-1],'controlOnly':True})
try:
 sim('boot',dev);sim('bootstatus',dev,'-b',timeout=330)
 with (out/'xctest.log').open('xb') as f:
  proc=sp.Popen(cmd+['-resultBundlePath',str(xc),'test-without-building'],env=dict(os.environ,TEST_RUNNER_HINGE_TOKEN=token),stdout=f,stderr=sp.STDOUT)
  for tag,num in [('cover',1),('inner',3),('restored',1)]:
   box,record=wait_marker(tag);put(tag+'-angle.json',record);row[tag]=capture(tag,num);(box/(tag+'.captured')).touch(exist_ok=False)
  assert proc.wait(timeout=100)==0
 summary=json.loads(run('xcrun','xcresulttool','get','test-results','summary','--path',xc,timeout=110));put('summary.json',summary)
 assert [summary[k] for k in ('totalTestCount','passedTests','failedTests','skippedTests')]==[1,1,0,0]
 assert [v['device']['deviceId'].lower() for v in summary['devicesAndConfigurations']]==[dev.lower()]
finally:
 if proc and proc.poll() is None:proc.terminate();proc.wait(timeout=25)
 if (out/'xctest.log').exists():
  for line in (out/'xctest.log').read_text(errors='replace').splitlines():
   if 'error:' in line or 'failed - ' in line:print(line,flush=True)
 sp.run(['xcrun','simctl','shutdown',dev],check=False);sim('delete',dev)
 put('released.json',{'device':dev,'released':True})
put('result.json',dict(device=dev,released=True,frames=row,controlOnly=True))
