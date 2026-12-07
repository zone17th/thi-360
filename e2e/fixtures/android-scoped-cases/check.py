from pathlib import Path
import hashlib,json,sys,subprocess as sp,xml.etree.ElementTree as E,shutil
kind=sys.argv[1];out=Path('qa-android-report');out.mkdir();root=Path('apps/android/app/build')
expected={'unit': ['vn.unicom.thi360.core.brand.BrandNameScanTest', 'vn.unicom.thi360.feature.history.HistoryFilterTest', 'vn.unicom.thi360.feature.result.ResultRepositoryTest', 'vn.unicom.thi360.feature.result.ResultNavigationTest', 'vn.unicom.thi360.core.network.ContractFixturesTest', 'vn.unicom.thi360.testing.ContractFixtureIndexTest'], 'emulator': ['vn.unicom.thi360.AppLaunchInstrumentedTest', 'vn.unicom.thi360.ShellNavigationInstrumentedTest', 'vn.unicom.thi360.core.storage.AccountScopedStoreInstrumentedTest', 'vn.unicom.thi360.feature.lock.RecentsPrivacyInstrumentedTest', 'vn.unicom.thi360.feature.player.PlayerProcessDeathInstrumentedTest', 'vn.unicom.thi360.feature.result.ReviewAssetCleanupInstrumentedTest']}[kind];rows=[];used={}
for file in sorted((root/('outputs/androidTest-results' if kind=='emulator' else 'test-results/testDevDebugUnitTest')).rglob('*.xml')):
 tree=E.parse(file); raw=file.read_bytes();sha=hashlib.sha256(raw).hexdigest()
 for c in tree.iter('testcase'):
  cls=c.attrib['classname'];name=c.attrib['name'];outcome='fail' if c.find('failure') is not None or c.find('error') is not None else 'skip' if c.find('skipped') is not None else 'pass'
  rows.append({'class':cls,'case':name,'outcome':outcome,'junitSha256':sha})
  if sha not in used:shutil.copyfile(file,out/(sha+'.xml'));used[sha]=True
actual={r['class'] for r in rows};passed=bool(rows) and set(expected)==actual and all(r['outcome']=='pass' for r in rows) and len(rows)==len({(r['class'],r['case']) for r in rows})
data={'scope':kind,'expectedClasses':expected,'actualCount':len(rows),'rows':rows,'commit':sp.check_output(['git','rev-parse','HEAD']).decode().strip(),'passed':passed}
(out/'summary.json').write_text(json.dumps(data,indent=2))
print(kind,'cases',len(rows),'classes',len(actual),'passed',passed);assert passed
