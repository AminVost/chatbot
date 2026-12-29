import {spawnSync} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';import {join} from 'node:path';import {tmpdir} from 'node:os';
const opts={stdio:'inherit',timeout:180000};
const check=spawnSync('uv',['--version'],{stdio:'ignore'});
if(!check.error&&check.status===0){
 const r=spawnSync('uv',['run','--no-project','--python','3.12','--with-requirements','requirements.txt','python','scripts/smoke-lombalo.py'],opts);
 if(r.status!==0)throw Error('Persian Lombalo smoke failed: '+(r.error?.message||r.status));
}else{
 let python;for(const name of ['python3.12','python3','python']){const r=spawnSync(name,['-c','import sys; assert sys.version_info >= (3,12)'],{stdio:'ignore'});if(r.status===0){python=name;break}}
 if(!python)throw Error('Python 3.12+ required for Lombalo smoke');
 const tmp=await mkdtemp(join(tmpdir(),'vost-lombalo-smoke-'));
 try{
  const v=spawnSync(python,['-m','venv',tmp],opts);if(v.status!==0)throw Error('Cannot create smoke virtualenv');
  const exe=join(tmp,process.platform==='win32'?'Scripts/python.exe':'bin/python');
  const install=spawnSync(exe,['-m','pip','install','--only-binary=:all:','-r','requirements.txt'],opts);if(install.status!==0)throw Error('Cannot install smoke dependencies');
  const run=spawnSync(exe,['scripts/smoke-lombalo.py'],opts);if(run.status!==0)throw Error('Persian Lombalo smoke failed');
 }finally{await rm(tmp,{recursive:true,force:true})}
}
