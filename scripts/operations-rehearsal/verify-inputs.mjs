import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';

async function digest(path) {
  const hash=createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}

export async function verifyInputs(out, report, artifacts) {
  assert.equal(report.firstFailure,undefined,'The collector recorded an incomplete measurement');
  assert.equal(report.projectClean,true);
  assert.notEqual(artifacts.inputs.old,artifacts.inputs.new);
  for(const [key,variable] of [['old','ROLL_OLD_JAR'],['new','ROLL_NEW_JAR'],['rollbackReader','ROLL_READER_JAR'],['bootstrapStock','ROLL_BOOTSTRAP_STOCK']]) {
    if(['bootstrapStock','rollbackReader'].includes(key) && !artifacts.inputs[key] && !process.env[variable]) continue;
    assert.ok(process.env[variable],'Set '+variable);
    assert.equal(await digest(process.env[variable]),artifacts.inputs[key],variable+' does not match the collection');
  }
  for(const name of ['old','candidate'])
    assert.equal(await digest(join(out,name+'.dump')),report[name+'DumpSha256'],name+' dump does not match the collection');
  assert.equal(await digest(join(out,'candidate-objects.zip')),report.objectRecovery.archiveSha256);
  assert.equal(report.objectRecovery.dumpSha256,report.candidateDumpSha256);
  const b=report.preUpgradeCompatibility;
  assert.equal(Boolean(b),Boolean(artifacts.inputs.bootstrapStock),'missing or unexpected pre-upgrade handover');
  if(b) {
    const {old:staged,new:candidate,bootstrapStock:stock}=artifacts.inputs;
    assert.equal(new Set([stock,staged,candidate]).size,3);
    assert.equal(b.stockJar,stock);assert.equal(b.newJar,candidate);
    assert.equal(b.stockRoleClosed,true);assert.match(b.sourceDatabase,/^\d+\|\d+$/);
    assert.equal(report['bootstrap-stockBoot'],true);assert.equal(report.oldBoot,true);assert.equal(report['prestage-workerBoot'],true);
    assert.match(b.before,/^[0-9a-f]{64}$/);
    for(const role of ['api','worker']){
      assert.deepEqual(b[role],{jar:staged,after:b.before,dbRole:'roll_'+role,drained:true});
      assert.equal(report['restored-'+role].mountedJar,staged);
    }
    const pending=report.legacyRecovery.sources.refunds.filter(row=>row.state==='UNKNOWN');
    assert.equal(pending.length,1);
    assert.equal(b.ledger,'200 '+pending[0].vnp_request_id+' '+pending[0].amount_vnd);
    assert.deepEqual(b.apiRead,{status:200,version:37,mode:'dark'});
    assert.equal(b.workerDeniedOrder,report.warmRetry.order);
    const windows=report.retryWindows;
    assert.deepEqual(Object.keys(windows).sort(),['restored','warm_cycle']);
    for (const row of Object.values(windows)) {
      assert.equal(row.order,b.workerDeniedOrder);
      assert.equal(row.paidAt,windows.restored.paidAt,'the restored payment time changed');
      const age=(Date.parse(row.sampledAt)-Date.parse(row.paidAt))/1000;
      assert.ok(Number.isFinite(row.ageSeconds) && row.ageSeconds>=0 && row.ageSeconds<1800 &&
        Math.abs(row.ageSeconds-age)<0.002,'order was outside the ordinary fulfillment retry window');
    }
    const apiLog=await readFile(join(out,'old.log'),'utf8'), workerLog=await readFile(join(out,'prestage-worker.log'),'utf8');
    assert.ok(apiLog.split('\n').some(line=>line.includes('GET /api/v1/appearance') && /"status":200\b/.test(line)));
    assert.ok(workerLog.split('\n').some(line=>[b.workerDeniedOrder,'FulfillmentRetryWorker.retryPendingFulfillments','permission denied for table purchase_order'].every(part=>line.includes(part))));
  }
}
