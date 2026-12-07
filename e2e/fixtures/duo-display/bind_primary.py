"""Set only the documented primary UI-test target on an isolated macOS xctestrun."""
from pathlib import Path
import hashlib,json,os,plistlib,subprocess as sp
HUB="com.apple.dt.Devices"
def check(v,msg):
 if not v:raise ValueError(msg)
def change(doc,hub):
 version=doc.get("__xctestrun_metadata__",{}).get("FormatVersion")
 if version==1:
  targets=[v for k,v in doc.items() if k!="__xctestrun_metadata__"]
 elif version==2:
  cfg=doc.get("TestConfigurations",[])
  check(len(cfg)==1 and cfg[0].get("IsEnabled",True),"Expected one enabled configuration")
  targets=cfg[0].get("TestTargets",[])
 else:raise ValueError("Unknown xctestrun format")
 check(len(targets)==1,"Expected exactly one test target")
 t=targets[0];check(t.get("BlueprintName")=="MacPose" and t.get("IsUITestBundle") is True,"Wrong UI test")
 check(not t.get("UseDestinationArtifacts",False) and not t.get("UITargetAppBundleIdentifier"),"Ambiguous destination target")
 check(Path(t["TestBundlePath"]).name=="MacPose.xctest" and Path(t["TestHostPath"]).name=="MacPose-Runner.app","Wrong runner")
 old=t["UITargetAppPath"];check(old.startswith("__TESTROOT__/") and Path(old).name=="MacAnchor.app","Not an anchor plan")
 t["UITargetAppPath"]=str(hub)
 t["UITargetAppEnvironmentVariables"]={};t["UITargetAppCommandLineArguments"]=[]
 return old,version
def bind(dd,evidence):
 hub=(Path(os.environ["DEVELOPER_DIR"]).parent/"Applications/DeviceHub.app").resolve(strict=True)
 check(hub==Path("/Applications/Xcode_27.1.app/Contents/Applications/DeviceHub.app").resolve(strict=True),"Wrong installed bundle")
 info=plistlib.loads((hub/"Contents/Info.plist").read_bytes());check(info["CFBundleIdentifier"]==HUB,"Wrong identity")
 sp.run(["/usr/bin/codesign","--verify","--strict","-R",'=anchor apple and identifier "com.apple.dt.Devices"',str(hub)],check=True)
 products=(Path(dd)/"Build/Products").resolve(strict=True)
 plans=[x for x in products.glob("*.xctestrun") if x.name!="DeviceHubPrimary.xctestrun"]
 check(len(plans)==1,"Ambiguous build products");src=plans[0];raw=src.read_bytes();doc=plistlib.loads(raw)
 old,version=change(doc,hub);data=plistlib.dumps(doc);dest=products/"DeviceHubPrimary.xctestrun"
 # Keep __TESTROOT__ identical to the original; do not modify Xcode or the source plan.
 if dest.exists():check(dest.read_bytes()==data,"Stale target plan")
 else:
  with dest.open("xb") as f:f.write(data)
 report={"formatVersion":version,"sourcePlanSha256":hashlib.sha256(raw).hexdigest(),"boundPlanSha256":hashlib.sha256(data).hexdigest(),"sourceTarget":old,"targetPath":str(hub),"bundleID":HUB,"appleSignatureVerified":True}
 (Path(evidence)/"primary-target.json").write_text(json.dumps(report,indent=2)+"\n")
 return ["xcodebuild","-xctestrun",str(dest),"-destination","platform=macOS","-parallel-testing-enabled","NO"]
