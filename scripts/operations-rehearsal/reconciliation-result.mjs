import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

export function assertReconciliation(r, providerLog, queueBytes, project) {
  assert.deepEqual(r.pspQueryControl, {sendBeforeFence:403,lookupBeforeReceipt:404,commandsBeforeSeed:0},
    'No observation-only PSP control from before the fence');
  assert.equal(createHash('sha256').update(queueBytes).digest('hex'),r.fence.queueSha256);
  const queue=JSON.parse(queueBytes.toString('utf8'));
  assert.equal(queue.project,project);
  assert.equal(queue.format,1);
  assert.equal(queue.fencedAt,r.fence.utc);
  const pending=rows=>rows.filter(row=>['PROCESSING','UNKNOWN'].includes(row.state)).sort((a,b)=>a.id.localeCompare(b.id));
  const commands=pending(r.candidateRecovery.sources.refunds);
  assert.deepEqual(queue.commands,commands);
  assert.deepEqual(commands.map(c=>[c.state,c.amount_vnd]),[['UNKNOWN',10000],['PROCESSING',6000]]);
  assert.equal(new Set(commands.map(c=>c.vnp_request_id)).size,2);
  assert.deepEqual(pending(r.legacyRecovery.sources.refunds),commands.slice(0,1));
  for (const [db, restore] of [['restored',r.legacyRecovery],['candidate_copy',r.candidateRecovery]]) {
    assert.deepEqual(r.reconciliation[db],commands.map(c=>({
      refundId:c.id,paymentId:c.payment_id,requestId:c.vnp_request_id,amountVnd:c.amount_vnd,fencedState:c.state,
      restoredState:restore.sources.refunds.find(row=>row.id===c.id)?.state??null,
      presence:restore.sources.refunds.some(row=>row.id===c.id)?'BOTH':'FENCE_ONLY',
      providerObservation:'RECEIVED',decision:'KEEP_CLOSED',
    })));
  }
  const logs=providerLog.split(/\r?\n/).filter(line=>line.includes('{"lookup":')).map(line=>JSON.parse(line.slice(line.indexOf('{"lookup":'))));
  const reads=commands.map(c=>({lookup:c.vnp_request_id,matches:1,amountVnd:c.amount_vnd}));
  assert.deepEqual(logs,[
    {lookup:commands[0].vnp_request_id,matches:0,amountVnd:null},...reads,...reads,
  ],'Both original references must be read for each restore');
  assert.equal(r.fence.ledger,'200 '+commands.map(c=>c.vnp_request_id+' '+c.amount_vnd).join('\n'));
}
