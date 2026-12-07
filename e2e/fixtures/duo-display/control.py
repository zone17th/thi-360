"""One real open/close check on a new, disposable Duo; no app acceptance claim."""
import hashlib,json,os,struct,subprocess as sp,tempfile,time,uuid
from pathlib import Path
from bind_primary import bind
d=Path('evidence');d.mkdir()
def call(*args,timeout=90):
 # A GUI service can outlive xcrun. Read the command's output only after
 # the command exits, without waiting for an inherited pipe to close.
 with tempfile.TemporaryFile() as out:
  sp.run(list(map(str,args)),stdin=sp.DEVNULL,stdout=out,timeout=timeout,check=True)
  out.seek(0);return out.read()
def store(n,j):(d/n).write_text(json.dumps(j,indent=2)+'\n')
def cli(*a):return call('xcrun','simctl',*a).decode().strip()
def display_rows():
 output=d/'last-devicectl.json'
 end=time.monotonic()+80;attempt=0
 while time.monotonic()<end:
  attempt+=1
  try:
   output.unlink(missing_ok=True)
   call('xcrun','devicectl','device','info','displays','--device',dev,'--timeout','15','--json-output',output,timeout=28)
   return json.loads(output.read_bytes())['result']['displays']
  except (sp.TimeoutExpired,sp.CalledProcessError,KeyError,OSError,ValueError) as e:
   store('last-display-error.json',{'type':type(e).__name__,'attempt':attempt,'device':dev})
   time.sleep(1)
 raise RuntimeError('CoreDevice did not return display state for the allocated simulator')
assert '27A9275' in call('xcodebuild','-version').decode()
dev=cli('create','UNI3032 Private Inner Display','com.apple.CoreSimulator.SimDeviceType.iPhone-Duo','com.apple.CoreSimulator.SimRuntime.iOS-27-1')
assert str(uuid.UUID(dev))==dev.lower()
def check(tag,i):
 end=time.monotonic()+26;v=None
 while time.monotonic()<end:
  v=display_rows()
  primary=[row for row in v if row['primary']]
  if len(primary)==1 and primary[0]['displayId']==i and primary[0]['active'] and primary[0]['backlightState']=='activeOn':break
  time.sleep(1)
 else:
  store(tag+'-unmatched.json',v)
  raise RuntimeError('Incorrect active display: '+tag)
 store(tag+'-before.json',v)
 path=d/(tag+'.png');cli('io',dev,'screenshot','--display='+str(i),'--type=png','--mask=ignored',str(path))
 after=display_rows()
 store(tag+'-after.json',after)
 assert v==after,'Primary display changed while capturing '+tag
 raw=path.read_bytes();size=list(struct.unpack('>II',raw[16:24]))
 assert raw[:8]==b'\x89PNG\r\n\x1a\n' and raw[-8:-4]==b'IEND' and size==primary[0]['nativeSize']=={1:[1398,2034],3:[2007,2853]}[i]
 return {'display':i,'size':size,'imageSha256':hashlib.sha256(raw).hexdigest()}
try:
 store('station.json',{'platform':'isolated GitHub-hosted runner','xcode':'27.1','udid':dev,'automation':call('/usr/bin/automationmodetool').decode().splitlines()})
 xc=['xcodebuild','-project','HostedDuo.xcodeproj','-scheme','MacPose','-destination','platform=macOS','-derivedDataPath','dd','-parallel-testing-enabled','NO','-jobs','1']
 sp.run([*xc,'build-for-testing'],check=True)
 primary=bind('dd',d)
 cli('boot',dev);call('xcrun','simctl','bootstatus',dev,'-b',timeout=360)
 library=Path(os.environ['DEVELOPER_DIR']).parent/'Applications'
 call('open','-a',library/'DeviceHub.app')
 # Keep the real foreground screen awake for the control after host compilation.
 # This job uses Settings; product acceptance uses the signed editor instead.
 # Settings is only an optional wake-up for this isolated hinge control.
 # A missing launch acknowledgement cannot prove or disprove the posture.
 # CoreDevice and each original framebuffer remain mandatory.
 try:call('xcrun','simctl','launch',dev,'com.apple.Preferences',timeout=60)
 except (sp.TimeoutExpired,sp.CalledProcessError) as e:
  store('wake-diagnostic.json',{'operation':'launch Settings','error':type(e).__name__})
 try:initial=display_rows();store('foreground-displays.json',initial)
 except RuntimeError:initial=[]
 active=[x for x in initial if x['primary'] and x['active']]
 if len(active)==1 and active[0]['displayId']==3:
  sp.run([*primary,'-only-testing:MacPose/HubAction/testClose','-resultBundlePath',str(d/'InitialClose.xcresult'),'test-without-building'],check=True,timeout=180)
 result={}
 try:result['cover']=check('cover',1)
 except (RuntimeError,sp.SubprocessError):pass  # still collect the Mac UI hierarchy; the result cannot pass without a cover.
 for name,i in [('Open',3),('Close',1)]:
  path=d/(name+'.xcresult')
  sp.run([*primary,'-only-testing:MacPose/HubAction/test'+name,'-resultBundlePath',str(path),'test-without-building'],check=True,timeout=180)
  summary=json.loads(call('xcrun','xcresulttool','get','test-results','summary','--path',path))
  assert [summary.get(k) for k in ('passedTests','failedTests','skippedTests')]==[1,0,0]
  store(name.lower()+'-xctest.json',summary)
  result[name]=check(name.lower(),i)
finally:
 sp.run(['xcrun','simctl','shutdown',dev],check=False);sp.run(['xcrun','simctl','delete',dev],check=True)
assert set(result)=={'cover','Open','Close'},'Missing a verified display state'
store('result.json',{'verified':True,'released':True,'applicationAcceptance':False,**result})
