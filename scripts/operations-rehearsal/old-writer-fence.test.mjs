import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {assertLegacyCold} from './cold-result.mjs';
import {assertReconciliation} from './reconciliation-result.mjs';
import {verifyInputs} from './verify-inputs.mjs';

test('legacy writers remain fenced on cold start and after a live worker reconnects', {timeout:3_600_000}, async()=>{
  for(const key of ['ROLL_OUTPUT','ROLL_OLD_JAR','ROLL_NEW_JAR']) assert.ok(process.env[key], 'Set '+key);
  const out=resolve(process.env.ROLL_OUTPUT);
  let collectedExit;
  if(process.env.ROLL_VERIFY_EXISTING!=='1'){
    const p=spawn(process.env.ROLL_PYTHON || (process.platform==='win32'?'python':'python3'),
      ['-B',fileURLToPath(new URL('cutover.py',import.meta.url)),'--old',process.env.ROLL_OLD_JAR,
       '--new',process.env.ROLL_NEW_JAR,'--output',out,
       ...(process.env.ROLL_READER_JAR?['--rollback-reader',process.env.ROLL_READER_JAR]:[]),
       ...(process.env.ROLL_BOOTSTRAP_STOCK?['--bootstrap-stock',process.env.ROLL_BOOTSTRAP_STOCK]:[]),
       ...(process.env.ROLL_CHECK_CANDIDATE_READ==='1'?['--check-candidate-read']:[])],{stdio:'inherit',windowsHide:true});
    collectedExit=await new Promise((ok,fail)=>{p.once('error',fail);p.once('close',ok)});
    assert.ok(collectedExit===0 || collectedExit===3,'rehearsal failed before collecting all evidence: '+collectedExit);
  }
  const json=async name=>JSON.parse(await readFile(join(out,name),'utf8'));
  const r=await json('measurement.json'), artifacts=await json('artifacts.json');
  await verifyInputs(out,r,artifacts);
  assert.ok(r.projectClean && r.oldBoot && r.newBoot && r['warm-workerBoot']);
  const order=r.legacyRecovery.sources.payments.find(p=>!p.is_duplicate).order_id;
  assert.equal(r.warmRetry.order,order);
  const warmLog=await readFile(join(out,'warm-worker.log'),'utf8');
  assert.ok(warmLog.split('\n').some(line=>[order,'FulfillmentRetryWorker.retryPendingFulfillments',
    'permission denied for table purchase_order'].every(part=>line.includes(part))));
  for(const role of ['api','worker']){
    const result=r['restored-'+role];
    const log=await readFile(join(out,'restored-'+role+'.log'),'utf8');
    if(!result.ready){
      for(const token of ['Application run failed','permission denied for table system_setting',
          'PermissionCatalogSync.upgradeContentAdminDefaultsOnce']) assert.ok(log.includes(token));
    } else {
      assert.ok(log.includes('Started Thi360Application'));
      if(role==='worker') assert.ok(log.split('\n').some(line=>[order,'FulfillmentRetryWorker.retryPendingFulfillments',
          'permission denied for table purchase_order'].every(part=>line.includes(part))));
      else assert.ok(log.split('\n').some(line=>line.includes('GET /api/v1/appearance') && /"status":200\b/.test(line)));
    }
    assert.equal(r['restored-'+role].railProbe,r.probeRailTCP);
    assert.ok(['ENETUNREACH','EHOSTUNREACH','ETIMEDOUT','TimeoutError'].includes(r.probeRailTCP));
    for(const db of ['source','restored','candidate_copy','warm_cycle']){
      assert.deepEqual(r[db+role+'Acl'],{dmlDenied:5,sqlstate:'42501',effectiveTableWriters:0,callableAppSecurityDefiners:0});
      assert.deepEqual(r[db+role+'NarrowAcl'],{writableColumnsTables:0,writableSequences:0});
    }
  }
  assert.equal(r.warmRetry.ledger,r.fence.ledger);
  assert.equal(r.warmRetry.restoredRowsUnchanged,true);
  assertReconciliation(r,await readFile(join(out,'ledger.log'),'utf8'),await readFile(join(out,'pending-refunds.json')),artifacts.project);
  if(r.candidateRead || process.env.ROLL_CHECK_CANDIDATE_READ==='1'){
    assert.deepEqual(r.candidateRead,{database:'candidate_copy',dbRole:'roll_api',
      api:{status:200,version:37,mode:'dark'},sourcesUnchanged:true,ledger:r.fence.ledger});
    const log=await readFile(join(out,'candidate-read-api.log'),'utf8');
    assert.ok(log.split('\n').some(line=>line.includes('GET /api/v1/appearance') && /"status":200\b/.test(line)));
    assert.ok(!log.includes('EvidenceRetention.lambda$sweep'),'API-only candidate dispatched the retention job');
  }
  if(artifacts.inputs.rollbackReader || process.env.ROLL_READER_JAR){
    assert.ok(process.env.ROLL_READER_JAR,'set ROLL_READER_JAR to verify the qualified reader');
    assert.ok(r['reader-apiBoot'] && r['reader-workerBoot']);
    assert.deepEqual(r.rollbackReader.coldApiRead,{status:200,version:37,mode:'dark'});
    assert.equal(r.rollbackReader.coldWorkerDeniedOrder,order);
    assert.equal(r.rollbackReader.ledger,r.fence.ledger);
    const coldLog=await readFile(join(out,'reader-worker.log'),'utf8');
    assert.ok(coldLog.split('\n').some(line=>[order,'FulfillmentRetryWorker.retryPendingFulfillments',
      'permission denied for table purchase_order'].every(part=>line.includes(part))));
    assert.equal(r.rollbackReader.releaseDecision,'KEEP_CLOSED');
  }
  assertLegacyCold(r);
  if(collectedExit!==undefined) assert.equal(collectedExit,0,'collector and cold-start evidence disagree');
});
