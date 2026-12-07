import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {assertLegacyCold} from './cold-result.mjs';
import {assertReconciliation} from './reconciliation-result.mjs';
import {verifyInputs} from './verify-inputs.mjs';

test('real upgrade, interrupted ledger replay and recovery of both backups', {timeout: 3_600_000}, async t => {
  const required = key => { assert.ok(process.env[key], 'Set '+key); return resolve(process.env[key]); };
  const output=required('ROLL_OUTPUT');
  const command=[ '-B',fileURLToPath(new URL('cutover.py',import.meta.url)),
    '--old',required('ROLL_OLD_JAR'),'--new',required('ROLL_NEW_JAR'),'--output',output ];
  if(process.env.ROLL_READER_JAR) command.push('--rollback-reader',required('ROLL_READER_JAR'));
  if(process.env.ROLL_BOOTSTRAP_STOCK) command.push('--bootstrap-stock',required('ROLL_BOOTSTRAP_STOCK'));
  if(process.env.ROLL_CHECK_CANDIDATE_READ==='1') command.push('--check-candidate-read');
  let rc;
  if(process.env.ROLL_VERIFY_EXISTING!=='1'){
    const child=spawn(process.env.ROLL_PYTHON || (process.platform==='win32'?'python':'python3'),command,{stdio:'inherit',windowsHide:true});
    rc=await new Promise((yes,no)=>{child.once('error',no);child.once('close',yes)});
    t.diagnostic('cutover.py exit: '+rc);
    assert.ok(rc===0 || rc===3,'rehearsal failed before collecting all evidence; see '+output);
  }
  const r=JSON.parse(await readFile(join(output,'measurement.json'),'utf8'));
  const artifacts=JSON.parse(await readFile(join(output,'artifacts.json'),'utf8'));
  await verifyInputs(output,r,artifacts);
  assert.deepEqual(r.history.new.slice(0,r.history.old.length),r.history.old);
  const legacy=r.legacyRecovery.sources, recovered=r.candidateRecovery.sources;
  assert.equal(r.legacyRecovery.containsNewWork,false);
  assert.equal(r.candidateRecovery.interruptedExit,75);
  assert.equal(r.candidateRecovery.unchangedReplays,2);
  assert.deepEqual(recovered.archived,legacy.archived);
  assert.equal(recovered.revisions[0].attempt_id,legacy.grades[0].id);
  assert.equal(recovered.tickets[0].source_id,null);
  assert.ok(recovered.files.every(f=>f.ticket===recovered.tickets[0].id));
  const retained=recovered.files.filter(f=>f.state==='READY');
  const revoked=recovered.files.filter(f=>f.state==='REVOKED');
  assert.equal(retained.length,1);
  assert.equal(revoked.length,2);
  assert.equal(recovered.erasureQueue.length,1);
  const queued=recovered.erasureQueue[0].file_id;
  assert.ok(revoked.some(f=>f.file===queued));
  assert.equal(retained[0].byte_count,r.candidateRecovery.objectBytes);
  assert.equal(r.objectRecovery.sourceStopped,true);
  assert.equal(r.objectRecovery.initialBuckets,0);
  assert.notEqual(r.objectRecovery.sourceVolume,r.objectRecovery.restoredVolume);
  assert.equal(r.objectRecovery.dumpSha256,r.candidateDumpSha256);
  assert.deepEqual(r.objectRecovery.objects,retained.map(f=>({key:'support/'+f.file,bytes:f.byte_count,sha256:f.sha256})));
  assert.deepEqual(r.objectRecovery.sourceKeys,['support/'+retained[0].file,'support/'+queued].sort());
  assert.deepEqual(r.objectRecovery.restoredKeys,['support/'+retained[0].file]);
  assert.ok(recovered.cursor[0].watermark>0);
  const clocks=r.restoredGrantClocks;
  assert.equal(clocks['ROLL-CLOCK-KNOWN'].state,'GRANTED_LATE');
  assert.equal(clocks['ROLL-CLOCK-KNOWN'].dueAt,'2027-01-08T10:00:00Z');
  assert.equal(clocks['ROLL-CLOCK-MISSING'].missingYear,2028);
  assert.equal(clocks['ROLL-108'].receivedAt,null);
  assertReconciliation(r,await readFile(join(output,'ledger.log'),'utf8'),await readFile(join(output,'pending-refunds.json')),artifacts.project);
  if(r.candidateRead || process.env.ROLL_CHECK_CANDIDATE_READ==='1')
    assert.deepEqual(r.candidateRead,{database:'candidate_copy',dbRole:'roll_api',
      api:{status:200,version:37,mode:'dark'},sourcesUnchanged:true,ledger:r.fence.ledger});
  assert.equal(r.warmRetry.restoredRowsUnchanged,true);
  assert.equal(r.warmRetry.ledger,r.fence.ledger);
  if(process.env.ROLL_READER_JAR){
    assert.deepEqual(r.rollbackReader.coldApiRead,{status:200,version:37,mode:'dark'});
    assert.equal(r.rollbackReader.coldWorkerDeniedOrder,r.warmRetry.order);
    assert.equal(r.rollbackReader.ledger,r.fence.ledger);
    assert.equal(r.rollbackReader.releaseDecision,'KEEP_CLOSED');
  }
  assertLegacyCold(r);
  if(rc!==undefined) assert.equal(rc,0,'collector and cold-start evidence disagree');
});
