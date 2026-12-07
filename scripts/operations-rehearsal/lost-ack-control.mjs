// Exercise the rollback verifier against the actual disposable PSP. Nothing is published on a host port.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { assertReconciliation } from './reconciliation-result.mjs';

// Executed inside a fresh container with only loopback and a fresh in-memory /ledger.
async function exercise(provider, refs, retry) {
  const assert = require('node:assert/strict'), http = require('node:http');
  const { spawn } = require('node:child_process'), { randomUUID } = require('node:crypto');
  const send = randomUUID(), query = randomUUID(), base = 'http://127.0.0.1:8737';
  const child = spawn(process.execPath, ['-e', provider], {env:{ROLL_LEDGER_KEY:send, ROLL_QUERY_KEY:query},stdio:['ignore','pipe','inherit']});
  let log = ''; child.stdout.setEncoding('utf8').on('data', s => { log += s; });
  const stopped = new Promise(resolve => child.once('close', resolve));
  const req = (path, key, method='GET') => fetch(base+path, {method, headers:{authorization:key}, signal:AbortSignal.timeout(2500)});
  const command = id => req('/commands/'+id, send, 'POST');
  const lookup = id => req('/receipts/'+id, query);
  let relay;
  try {
    for (let n=0; ; n++) {
      try { if ((await req('/health',query)).status===200) break; } catch {}
      if (n>=99 || child.exitCode!==null) throw Error('disposable receiver did not start');
      await new Promise(r=>setTimeout(r,50));
    }
    const [original,late] = refs;
    assert.equal((await req('/commands/'+original,query,'POST')).status,403);
    assert.equal((await lookup(original)).status,404);
    assert.equal(await (await req('/commands',send)).text(),'');
    // Forward the command once. Only after the PSP returns 201 do we drop the caller's connection.
    let providerStatus;
    relay=http.createServer(async (_request,reply)=>{
      try { providerStatus=(await command(original)).status; } finally { reply.destroy(); }
    });
    await new Promise((yes,no)=>relay.once('error',no).listen(0,'127.0.0.1',yes));
    const clientError=await new Promise((yes,no)=>{
      const r=http.request({host:'127.0.0.1',port:relay.address().port,method:'POST',path:'/',agent:false,timeout:5000},
        res=>{res.resume();no(Error('caller unexpectedly received an acknowledgement'));});
      r.once('timeout',()=>r.destroy(Error('relay timeout'))).once('error',err=>yes(err.code)).end();
    });
    assert.equal(clientError,'ECONNRESET'); assert.equal(providerStatus,201);
    if (retry) assert.equal((await command(original)).status,201);
    assert.equal((await command(late)).status,201);
    assert.equal((await req('/fence',send,'POST')).status,204);
    assert.equal((await command(original)).status,403);
    const reads=[];
    for (const _copy of ['restored','candidate_copy']) {
      for (const id of refs) {
        const res=await lookup(id);
        reads.push(res.status);
        if(res.ok) { const body=await res.json(); assert.equal(body.requestId,id); }
      }
    }
    const ledger=(await (await req('/commands',send)).text()).trimEnd();
    child.kill(); await stopped;
    return {providerStatus,clientError,reads,ledger,log};
  } finally {
    if(relay) await new Promise(resolve=>relay.close(resolve));
    child.kill(); await stopped;
  }
}

const [folder]=process.argv.slice(2);
assert.ok(folder && process.argv.length===3,'Usage: node lost-ack-control.mjs <completed rehearsal directory>');
const file=name=>readFile(join(resolve(folder),name));
const [measurement,artifacts,queue,provider]=await Promise.all([file('measurement.json'),file('artifacts.json'),file('pending-refunds.json'),readFile(new URL('ledger108.cjs',import.meta.url),'utf8')]);
const r=JSON.parse(measurement), a=JSON.parse(artifacts), refs=JSON.parse(queue).commands.map(c=>c.vnp_request_id);
assert(r.projectClean && !r.firstFailure);assert.match(a.images.probe,/^sha256:[a-f0-9]{64}$/);
assert.deepEqual(refs,['10800000000040008000000000000006','10800000000040008000000000000036']);
const observed={};
const run='uni3037-ack-'+randomUUID();
for(const [kind,retry] of [['red',true],['green',false]]){
  const input='('+exercise.toString()+')('+[provider,refs,retry].map(v=>JSON.stringify(v)).join(',')+').then(r=>console.log(JSON.stringify(r))).catch(e=>{console.error(e);process.exitCode=1})';
  const p=spawnSync('docker',['run','--rm','-i','--name',run+'-'+kind,'--label','uni3037.ack-control='+run,'--pull=never','--network','none','--read-only','--tmpfs','/ledger:rw,noexec,nosuid,size=1m',a.images.probe,'node','--input-type=commonjs','-'],{input,encoding:'utf8',timeout:30000,windowsHide:true});
  if(p.error) throw p.error;
  assert.equal(p.status,0,p.stderr);
  const {providerStatus,clientError,reads,log,ledger}=JSON.parse(p.stdout);
  const count=ledger.split('\n').filter(x=>x===refs[0]+' 10000').length;
  assert.equal(count,retry?2:1);
  assert.deepEqual(reads,retry?[409,200,409,200]:[200,200,200,200]);
  const check=()=>assertReconciliation({...r,fence:{...r.fence,ledger:'200 '+ledger}},log,queue,a.project);
  if(retry) assert.throws(check,/Both original references must be read for each restore/); else check();
  observed[kind]={providerStatus,clientError,originalReceipts:count,lookupStatus:reads,accepted:!retry};
}
const hash=b=>createHash('sha256').update(b).digest('hex');
const left=spawnSync('docker',['ps','-aq','--filter','label=uni3037.ack-control='+run],{encoding:'utf8',windowsHide:true});
assert.equal(left.status,0,left.stderr);assert.equal(left.stdout.trim(),'');
console.log(JSON.stringify({run,sourceProject:a.project,image:a.images.probe,providerSha256:hash(provider),queueSha256:hash(queue),measurementSha256:hash(measurement),observed,containersRemoved:true},null,2));
