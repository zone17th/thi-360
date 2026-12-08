from pathlib import Path
import hashlib,json,os,plistlib,re,shutil,subprocess as sp,tarfile
src=Path(os.environ['GITHUB_WORKSPACE']);a=Path(__file__).resolve().parent;ios=src/'apps/ios';work=Path(os.environ['RUNNER_TEMP'])/'duo-exact-product';work.mkdir()
def run(*args,cwd=src):return sp.check_output([str(k) for k in args],cwd=cwd).decode().strip()
def digest(f):
 with f.open('rb') as h:return hashlib.file_digest(h,'sha256').hexdigest()
pin=json.loads((a/'inputs.json').read_bytes())
for path,oid in pin['sourceObjects'].items():assert run('git','rev-parse','HEAD:'+path)==oid==run('git','rev-parse',pin['product']+':'+path)
assert '27A9275' in run('xcodebuild','-version') and not run('git','status','--porcelain','--','apps/ios')
cfg=ios/'Thi360/Resources/NativeEnrollment.plist';unit=ios/'Thi360Tests/Support/HolderPreflightTests.swift';assert not cfg.exists() and not unit.exists()
cfg.write_bytes(plistlib.dumps(pin['enrollment']));unit.write_bytes((a/'Holder.swift').read_bytes());assert digest(unit)==pin['testSha256']
lock=ios/'Thi360.xcodeproj/project.xcworkspace/xcshareddata/swiftpm/Package.resolved';lockpin=digest(lock)
run('xcodegen','generate',cwd=ios);assert digest(lock)==lockpin and not run('git','diff','--name-only','--','apps/ios/Thi360')
dd=work/'dd';build=work/'build.xcresult'
args=['xcodebuild','-project','Thi360.xcodeproj','-scheme','Thi360Dev','-configuration','DevDebug','-destination','generic/platform=iOS Simulator','-jobs','3','-derivedDataPath',dd,'-onlyUsePackageVersionsFromResolvedFile','-skipPackagePluginValidation','-resultBundlePath',build,'ARCHS=arm64','ONLY_ACTIVE_ARCH=YES','COMPILER_INDEX_STORE_ENABLE=NO','-only-testing:Thi360Tests/HolderPreflightTests/testAppCanSignWithExactlyThePinnedSimulatorIdentity','build-for-testing']
with (work/'build.log').open('wb') as l:q=sp.run(list(map(str,args)),cwd=ios,stdout=l,stderr=sp.STDOUT)
if q.returncode:
 errors=[v for v in (work/'build.log').read_text(errors='replace').splitlines() if 'error:' in v];raise RuntimeError('; '.join(errors[-8:]) or 'xcodebuild failed')
assert (build/'Info.plist').is_file()
products=dd/'Build/Products';app=products/'DevDebug-iphonesimulator/Thi360.app';test=app/'PlugIns/Thi360Tests.xctest'
for path in (app,test):run('codesign','--verify','--strict','--deep',path)
assert plistlib.loads((app/'NativeEnrollment.plist').read_bytes())==pin['enrollment']
assert plistlib.loads((app/'Info.plist').read_bytes())['CFBundleIdentifier']=='vn.unicom.thi360'
assert run('lipo','-archs',app/'Thi360')=='arm64' and 'testAppCanSignWithExactlyThePinnedSimulatorIdentity' in run('nm',test/'Thi360Tests')
sig=sp.run(['codesign','-dv','--verbose=4',str(app)],capture_output=True,check=True).stderr.decode();cdhash=re.search(r'^CDHash=([0-9a-f]+)$',sig,re.M)[1]
orig,=products.glob('*.xctestrun');a0=plistlib.loads(orig.read_bytes());sel='HolderPreflightTests/testAppCanSignWithExactlyThePinnedSimulatorIdentity'
if 'TestConfigurations' in a0:
 rows=[t for c in a0['TestConfigurations'] for t in c['TestTargets'] if t['BlueprintName']=='Thi360Tests'];assert len(rows)==1
 a0['TestConfigurations']=a0['TestConfigurations'][:1];a0['TestConfigurations'][0]['TestTargets']=rows;row=rows[0]
else:row=a0['Thi360Tests'];a0={k:v for k,v in a0.items() if k in ('Thi360Tests','__xctestrun_metadata__')}
assert not row.get('IsUITestBundle',False) and 'Thi360.app' in row['TestHostPath'] and 'Thi360Tests.xctest' in row['TestBundlePath'];row['OnlyTestIdentifiers']=[sel]
row.pop('SkipTestIdentifiers',None)
xct=products/'OriginalDuoHolder.xctestrun';xct.write_bytes(plistlib.dumps(a0))
out=a/'sealed';out.mkdir()
record={'product':pin['product'],'sourceObjects':pin['sourceObjects'],'workflowSource':run('git','rev-parse','HEAD'),'workflow':'https://github.com/'+os.environ['GITHUB_REPOSITORY']+'/actions/runs/'+os.environ['GITHUB_RUN_ID'],'xcode':run('xcodebuild','-version'),'device':pin['device'],'enrollment':pin['enrollment'],'codeHash':cdhash,'packageLockSha256':lockpin,'nativePlistSha256':digest(app/'NativeEnrollment.plist'),'appBinarySha256':digest(app/'Thi360'),'appDebugDylibSha256':digest(app/'Thi360.debug.dylib'),'unitBinarySha256':digest(test/'Thi360Tests'),'testSourceSha256':digest(unit),'xctestrunSha256':digest(xct),'selector':'Thi360Tests/'+sel,'buildOnly':True,'simulatorAccessed':False,'holderLiveVerified':False}
payload=work/'original-duo.tgz'
with tarfile.open(payload,'w:gz',compresslevel=2) as t:t.add(app,arcname=str(app.relative_to(products)));t.add(xct,arcname=xct.name)
record['archiveSha256']=digest(payload)
sealed=out/'original-duo.cms';openssl=Path(run('brew','--prefix','openssl@3'))/'bin/openssl'
run(openssl,'cms','-encrypt','-aes-256-cbc','-binary','-in',payload,'-outform','DER','-out',sealed,a/'recipient.pem')
record['encryptedSha256']=digest(sealed)
(out/'build.json').write_text(json.dumps(record,indent=2)+'\n')
print('Built and verified signed exact product and original Duo preflight; no simulator or fixture used.')
