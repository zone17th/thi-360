import assert from 'node:assert/strict';

// Only the roles started from --old count toward qualification of that artifact.
// Another JAR can demonstrate a possible remedy without changing this verdict.
export function assertLegacyCold(report) {
  const api=report['restored-api'], worker=report['restored-worker'];
  assert.ok(!report.firstFailure && report.projectClean);
  for (const role of [api,worker]) {
    assert.equal(typeof role.ready,'boolean');
    if (!role.ready) {
      assert.ok(Number.isInteger(role.exit) && role.exit !== 0 && role.markerDenied === true);
    }
  }
  if (api.ready) assert.deepEqual(api.coldApiRead,{status:200,version:37,mode:'dark'});
  if (worker.ready) assert.equal(worker.coldWorkerDeniedOrder,report.warmRetry.order);
  assert.equal(report.oldReadAvailable,api.ready);
  assert.equal(report.warmRetry.coldWorkerReady,worker.ready);
  assert.ok(api.ready && worker.ready,
    'The exact --old JAR did not serve a cold read and run a fenced worker; keep the rollback closed');
}
