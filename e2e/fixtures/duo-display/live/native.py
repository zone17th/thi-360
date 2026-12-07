"""Capture only the account support editor and keyboard on an actual open Duo."""
from pathlib import Path
from bind_primary import bind
import hashlib,json,os,plistlib,shutil,ssl,struct,subprocess as sp,sys,tempfile,time,uuid
A=Path(__file__).resolve().parent;ROOT=Path(os.environ['GITHUB_WORKSPACE']).resolve()
P=Path(os.environ['RUNNER_TEMP']).resolve()/'duo-private';PUB=A/'evidence'
api='http://127.0.0.1:24106';issuer='https://127.0.0.1:24842/presentation';name='UNI3032 Private Inner Display'
loc=os.environ['POSE_LOCALE'];assert loc in ('vi','en');theme={'vi':'light','en':'dark'}[loc]
cat='accessibility-extra-extra-extra-large'
def call(*args,cwd=None,timeout=100):
 # Xcode tools start background services. A pipe inherited by one of these
 # services must not keep a completed query waiting for EOF.
 argv=list(map(str,args))
 with tempfile.TemporaryFile() as out,tempfile.TemporaryFile() as err:
  p=sp.run(argv,cwd=cwd,stdin=sp.DEVNULL,stdout=out,stderr=err,timeout=timeout)
  if p.returncode:
   err.seek(0);raise sp.CalledProcessError(p.returncode,argv,stderr=err.read(6000))
  out.seek(0);return out.read()
def result_query(*args):
 for n in range(3):
  try:return call('xcrun','xcresulttool',*args,timeout=180)
  except (sp.TimeoutExpired,sp.CalledProcessError):
   if n==2:raise
   time.sleep(2)
def sim(*v):
 if v[0]!='get_app_container':return call('xcrun','simctl',*v).decode().strip()
 for attempt in range(3):
  try:return call('xcrun','simctl',*v,timeout=85).decode().strip()
  except sp.TimeoutExpired:
   if attempt==2:raise
   time.sleep(2)
def h(p):
 with Path(p).open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def put(file,obj):
 with file.open('x',encoding='utf8') as f:json.dump(obj,f,indent=2)
def private_log(argv,label,*,cwd=A,env=None,timeout=900):
 print('Starting '+label,flush=True)
 with (P/(label+'.log')).open('xb') as f:
  p=sp.run(list(map(str,argv)),cwd=cwd,env=env,stdout=f,stderr=sp.STDOUT,timeout=timeout)
 if p.returncode:raise RuntimeError(label+' exited '+str(p.returncode)+'; see encrypted diagnostic')
 print('Completed '+label,flush=True)
def counts(path,case,device=None):
 v=json.loads(result_query('get','test-results','summary','--path',path))
 assert [v.get(k) for k in ('totalTestCount','passedTests','failedTests','skippedTests')]==[1,1,0,0],case
 if device:assert v['devicesAndConfigurations'][0]['device']['deviceId'].lower()==device.lower()
 tests=result_query('get','test-results','tests','--path',path)
 assert case.encode() in tests
 return {'case':case,'passed':1,'failed':0,'skipped':0,'testListSha256':hashlib.sha256(tests).hexdigest()}
def xc(proj,scheme,dest,dd):
 return ['xcodebuild','-project',str(proj),'-scheme',scheme,'-destination',dest,'-derivedDataPath',str(dd),'-parallel-testing-enabled','NO','-jobs','2','COMPILER_INDEX_STORE_ENABLE=NO']
def display_rows(dev):
 file=P/'current-display-state.json'
 for n in range(3):
  try:
   file.unlink(missing_ok=True)
   call('xcrun','devicectl','device','info','displays','--device',dev,'--timeout','15','--json-output',file,timeout=32)
   return json.loads(file.read_bytes())['result']['displays']
  except (sp.TimeoutExpired,sp.CalledProcessError,OSError,KeyError,ValueError):
   if n==2:raise
   time.sleep(1)
def displays(dev,i):
 end=time.monotonic()+32
 while time.monotonic()<end:
  rows=display_rows(dev)
  prim=[x for x in rows if x['primary']]
  if len(prim)==1 and prim[0]['active'] and prim[0]['displayId']==i and prim[0]['backlightState']=='activeOn' and prim[0]['nativeSize']=={1:[1398,2034],3:[2007,2853]}[i]:return rows
  time.sleep(1)
 put(P/('unexpected-display-'+str(i)+'.json'),rows)
 raise RuntimeError('Expected original primary display '+str(i))
def enroll(dev):
 ios=ROOT/'apps/ios'; destination='platform=iOS Simulator,id='+dev
 private_log(['xcodegen','generate'],'holder-project',cwd=A/'enroll')
 provision=P/'provision.xcresult';provision_case='HolderEnrollmentTests/testEnrollInThisAppContainer'
 private_log(xc(A/'enroll/Holder.xcodeproj','Holder',destination,P/'holder-dd')+['-only-testing:HolderTests/'+provision_case,'-resultBundlePath',provision,'test'],'holder-enrollment')
 provision_result=counts(provision,provision_case,dev)
 # This is the public DER read inside the passing, UDID-bound enrollment test.
 # The real product still must find the private key on that same simulator and sign.
 export=P/'provision-export';call('xcrun','xcresulttool','export','attachments','--path',provision,'--output-path',export,timeout=300)
 candidates=[a for row in json.loads((export/'manifest.json').read_bytes()) for a in row['attachments']
             if a.get('suggestedHumanReadableName','').startswith('duo-public-holder') and a.get('deviceId','').lower()==dev.lower()]
 assert len(candidates)==1,'Expected exactly one public leaf in the device-bound enrollment test'
 der=export/candidates[0]['exportedFileName']
 assert der.resolve().parent==export.resolve() and der.is_file() and 0<der.stat().st_size<4096
 public=P/'holder.der';shutil.copyfile(der,public);call('openssl','x509','-in',public,'-inform','DER','-noout','-checkend','3600')
 test=ios/'Thi360Tests/Support/HolderPreflightTests.swift';config=ios/'Thi360/Resources/NativeEnrollment.plist'
 assert not test.exists() and not config.exists()
 test.write_text((A/'enroll/HolderPreflightTests.swift').read_text().replace('http://127.0.0.1:23106',api))
 config.write_bytes(plistlib.dumps(dict(apiOrigin=api,issuer=issuer,certificateSHA256=h(public))))
 private_log(['xcodegen','generate'],'app-project',cwd=ios)
 args=xc(ios/'Thi360.xcodeproj','Thi360Dev',destination,P/'app-dd')
 holder=P/'holder.xcresult';sel='HolderPreflightTests/testAppCanSignWithExactlyThePinnedSimulatorIdentity'
 private_log(args+['-configuration','DevDebug','-onlyUsePackageVersionsFromResolvedFile','-skipPackagePluginValidation','-resultBundlePath',holder,'-only-testing:Thi360Tests/'+sel,'test'],'app-signing',cwd=ios,timeout=1500)
 installed=Path(sim('get_app_container',dev,'vn.unicom.thi360','app'));call('codesign','--verify','--strict','--deep',installed)
 product,=(P/'app-dd/Build/Products').rglob('Thi360.app');files=['Thi360','Thi360.debug.dylib','NativeEnrollment.plist']
 assert dev.lower() in str(installed).lower() and all(h(installed/n)==h(product/n) for n in files)
 return dict(holder=h(public),productFiles={n:h(product/n) for n in files},test=counts(holder,sel,dev),provisionTest=provision_result)
def capture(dev,rid):
 ident=json.loads((P/'enrollment.json').read_bytes());assert ident['device']==dev and ident['run']==rid
 PROJECT=A/'PoseChecks.xcodeproj';dest='platform=iOS Simulator,id='+dev
 # Keep names/passwords out of the public output and never put them in argv.
 env=dict(os.environ,TEST_RUNNER_POSE_RUN=rid,TEST_RUNNER_POSE_LOCALE=loc,TEST_RUNNER_POSE_THEME=theme)
 for n in ('HT_A_USER','HT_A_PASSWORD'):env['TEST_RUNNER_'+n]=os.environ[n]
 assert os.environ['DUO_API_ORIGIN']==api and os.environ['DUO_ISSUER']==issuer and os.environ['POSE_RUN']==rid
 ca=P/'fixture-root.pem';ca.write_text(ssl.DER_cert_to_PEM_cert(Path(os.environ['DUO_TLS_CA_DER']).read_bytes()))
 sim('keychain',dev,'add-root-cert',ca);sim('ui',dev,'content_size',cat);sim('ui',dev,'appearance',theme)
 assert sim('ui',dev,'content_size')==cat and sim('ui',dev,'appearance')==theme
 call('open','-a',Path(os.environ['DEVELOPER_DIR']).parent/'Applications/DeviceHub.app')
 primary=bind(P/'mac-dd',P)
 def hinge(n,tag=None):
  label=tag or n;path=P/(label+'.xcresult');case='HubAction/test'+n
  private_log(primary+['-only-testing:MacPose/'+case,'-resultBundlePath',path,'test-without-building'],label,timeout=180)
  return counts(path,case)
 editor=P/'editor.xcresult';out={};test='EditorCapture/testAccountEditor'
 # Public foreground launch wakes a destination that idled during compilation.
 # If a fresh Duo starts open, fold it with the same genuine bezel control.
 sim('launch',dev,'com.apple.Preferences')
 initial=display_rows(dev)
 put(P/'starting-displays.json',initial)
 active_screens=[x for x in initial if x['primary'] and x['active']]
 if len(active_screens)==1 and active_screens[0]['displayId']==3:out['initialCloseTest']=hinge('Close','InitialClose')
 displays(dev,1)
 with (P/'editor.log').open('xb') as f:
  ui=sp.Popen(xc(PROJECT,'IOSPose',dest,P/'ios-dd')+['-only-testing:IOSPose/'+test,'-resultBundlePath',str(editor),'test-without-building'],cwd=A,env=env,stdout=f,stderr=sp.STDOUT)
  try:
   runner=None
   for phase,i in [('cover',1),('inner',3)]:
    if phase=='inner':out['openTest']=hinge('Open');displays(dev,3);(job/'inner-active').touch(exist_ok=False)
    expect=dict(run=rid,phase=phase,editor='support.editor.text',keyboard='visible',locale=loc,theme=theme)
    end=time.monotonic()+(200 if phase=='cover' else 45)
    while time.monotonic()<end:
     if ui.poll() is not None:raise RuntimeError('Editor exited before '+phase)
     try:
      if runner is None:runner=Path(sim('get_app_container',dev,'vn.unicom.pose.ios.tests.xctrunner','data'))
      job=runner/'Library/Caches'/('pose-'+rid);marker=job/(phase+'.json')
      if marker.exists() and json.loads(marker.read_bytes())==expect:break
     except sp.CalledProcessError:pass
     time.sleep(.5)
    else:raise RuntimeError('Editor or keyboard unavailable on '+phase)
    assert dev.lower() in str(job).lower()
    app=Path(sim('get_app_container',dev,'vn.unicom.thi360','app'));assert all(h(app/n)==v for n,v in ident['product']['productFiles'].items())
    before=displays(dev,i);png=PUB/(loc+'-'+phase+'.png')
    sim('io',dev,'screenshot','--display='+str(i),'--type=png','--mask=ignored',png)
    assert displays(dev,i)==before and sim('ui',dev,'content_size')==cat
    raw=png.read_bytes();dims=list(struct.unpack('>II',raw[16:24]))
    assert raw[:8]==b'\x89PNG\r\n\x1a\n' and raw[-8:-4]==b'IEND' and dims=={1:[1398,2034],3:[2007,2853]}[i]
    out[phase]={'beforeAndAfter':before,'pixels':dims,'pngSha256':h(png),'editorAndKeyboard':True}
    (job/(phase+'-captured')).touch(exist_ok=False)
   assert ui.wait(timeout=60)==0;out['editorTest']=counts(editor,test,dev)
   out['closeTest']=hinge('Close');displays(dev,1)
  finally:
   if ui.poll() is None:ui.terminate();ui.wait(timeout=25)
 out['ownerSha256']=hashlib.sha256(str(uuid.UUID(os.environ['DUO_OWNER_ID'])).encode()).hexdigest()
 put(P/'capture.json',out)
def main():
 assert os.environ.get('GITHUB_ACTIONS')=='true' and '27A9275' in call('xcodebuild','-version').decode()
 P.mkdir(mode=0o700);PUB.mkdir(exist_ok=True)
 rid=str(uuid.uuid4());device=sim('create',name,'com.apple.CoreSimulator.SimDeviceType.iPhone-Duo','com.apple.CoreSimulator.SimRuntime.iOS-27-1')
 assert str(uuid.UUID(device))==device.lower()
 try:
  sim('boot',device);call('xcrun','simctl','bootstatus',device,'-b',timeout=360)
  src=call('git','rev-parse','HEAD:apps/ios',cwd=ROOT).decode().strip();ident=dict(device=device,locale=loc,theme=theme,contentSize=cat,run=rid,iOSSourceTree=src,product=enroll(device))
  put(P/'enrollment.json',ident)
  private_log(['xcodegen','generate'],'drivers-project')
  for scheme,dest,dd in [('MacPose','platform=macOS','mac-dd'),('IOSPose','platform=iOS Simulator,id='+device,'ios-dd')]:
   private_log(xc(A/'PoseChecks.xcodeproj',scheme,dest,P/dd)+['build-for-testing'],'build-'+scheme)
  private_log([sys.executable,A/'services/run.py','--repo',ROOT,'--jar',os.environ['DUO_BACKEND_JAR'],'--holder',P/'holder.der','--run',rid,'--locale',loc,'--output',P/'services','--',sys.executable,__file__,'capture',device,rid],'fixture-and-capture',timeout=2100)
  captured=json.loads((P/'capture.json').read_bytes());assert 'closeTest' in captured and 'inner' in captured
  svc=json.loads((P/'services/service-result.json').read_bytes());assert all(svc.get(k) is True for k in ('serviceReady','callbackPassed','released','ownerMatched','ordinaryIntakeClosed','emptyEvidenceBucketPrivate')) and svc['locale']==loc and svc['runId']==rid and svc['holderSha256']==ident['product']['holder']
 finally:
  sp.run(['xcrun','simctl','shutdown',device],check=True);sp.run(['xcrun','simctl','delete',device],check=True)
 put(PUB/(loc+'-accepted.json'),dict(**ident,**captured,dbIdentitySha256=svc['dbIdentitySha256'],bucketIdentitySha256=svc['bucketIdentitySha256'],fixtureReleased=True,deviceReleased=True))
if __name__=='__main__':
 if len(sys.argv)==4 and sys.argv[1]=='capture':capture(sys.argv[2],sys.argv[3])
 else:main()
