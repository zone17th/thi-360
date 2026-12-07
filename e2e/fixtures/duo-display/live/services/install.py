"""Stage native services on a clean Darwin arm64 GitHub runner."""
import hashlib,json,os,platform,shutil,subprocess as sp,sys,tarfile,tempfile,urllib.request
from pathlib import Path
from pathlib import PurePosixPath

def run(*a,**kw):return sp.run(list(map(str,a)),check=True,**kw)
def install(dest):
    if platform.system()!='Darwin' or platform.machine()!='arm64' or os.geteuid()==0:raise RuntimeError('Use a non-root native Darwin arm64 runner')
    dest=Path(dest).resolve();dest.mkdir(parents=True,exist_ok=True)
    if any(dest.iterdir()):raise ValueError('Expected an empty tool directory')
    run('brew','install','postgresql@16','redis','openssl@3','go')
    def brew(name):return Path(sp.check_output(['brew','--prefix',name],text=True).strip())/'bin'
    def release(repo,tag,name,sha):
        path=dest/name
        url='https://github.com/'+repo+'/releases/download/'+tag+'/'+name
        with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Thi360-duo-fixture'}),timeout=160) as f,path.open('xb') as o:shutil.copyfileobj(f,o)
        with path.open('rb') as f:assert hashlib.file_digest(f,'sha256').hexdigest()==sha
        with tarfile.open(path) as t:
            for m in t:
                p=PurePosixPath(m.name)
                if p.is_absolute() or '..' in p.parts:raise ValueError('Unsafe archive name')
            t.extractall(dest,filter='data')
        path.unlink()
    release('keycloak/keycloak','26.4.7','keycloak-26.4.7.tar.gz','aca60ab72ae4d67adc6b8fe7fca5e08d16a6bb5e4a4f2ebb54050e3f5503fd2b')
    release('axllent/mailpit','v1.27.8','mailpit-darwin-arm64.tar.gz','3ffbea2fdb07ce0a6edbe270dc020ab89898025298d0ae98f95eee19f8c791e8')
    mail,=[p for p in dest.rglob('mailpit') if p.is_file()]
    with tempfile.TemporaryDirectory(dir=dest) as td:
        rev='07c3a429bfed433e49018cb0f78a52145d4bedeb'
        run('git','init','-q',td);run('git','-C',td,'fetch','--depth=1','https://github.com/minio/minio.git',rev);run('git','-C',td,'checkout','-q','--detach','FETCH_HEAD')
        assert sp.check_output(['git','-C',td,'rev-parse','HEAD'],text=True).strip()==rev
        # Retain the service binary only; the ephemeral build and module caches
        # must not compete for disk with simulator containers and Xcode products.
        run(brew('go')/'go','build','-p','2','-mod=readonly','-o',dest/'minio','.',cwd=td,env={**os.environ,'GOWORK':'off','CGO_ENABLED':'0','GOMAXPROCS':'2','GOMODCACHE':str(Path(td)/'.modules'),'GOCACHE':str(Path(td)/'.build-cache'),'GOFLAGS':'-modcacherw'})
    tools=dict(pg=str(brew('postgresql@16')),redis=str(brew('redis')/'redis-server'),ssl=str(brew('openssl@3')/'openssl'),
               kc=str(dest/'keycloak-26.4.7'),mailpit=str(mail),minio=str(dest/'minio'))
    for v in tools.values():assert Path(v).exists()
    (dest/'tools.json').write_text(json.dumps(tools,indent=2))
if __name__=='__main__':install(sys.argv[1])
