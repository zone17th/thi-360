import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

async function sha256(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}

// Compare copies from both running roles. The drill mounts one old JAR for both;
// checking the API alone would miss a worker that still uses an earlier build.
async function main() {
  const names = ['api', 'worker', 'candidate', 'evidence'];
  const { values } = parseArgs({ options: Object.fromEntries([...names,'bootstrap-stock'].map(k => [k, { type: 'string' }])) });
  if (names.some(k => !values[k])) throw new Error('Supply --api --worker --candidate --evidence');
  const out = resolve(values.evidence);
  const { inputs } = JSON.parse(await readFile(join(out, 'artifacts.json'), 'utf8'));
  if (inputs.rollbackReader) throw new Error('Use a two-JAR rehearsal; an alternate reader is not the running predecessor');
  if (Boolean(inputs.bootstrapStock)!==Boolean(values['bootstrap-stock'])) throw new Error('Supply --bootstrap-stock only for evidence of a staged handover');
  for (const [role, expected] of [['api', inputs.old], ['worker', inputs.old], ['candidate', inputs.new]]) {
    if (!/^[0-9a-f]{64}$/.test(expected) || await sha256(values[role]) !== expected)
      throw new Error(role + ' JAR does not match the rehearsal');
  }
  const env = { ...process.env, ROLL_OUTPUT: out, ROLL_OLD_JAR: resolve(values.api),
    ROLL_NEW_JAR: resolve(values.candidate), ROLL_VERIFY_EXISTING: '1', ROLL_CHECK_CANDIDATE_READ: '1' };
  delete env.ROLL_READER_JAR;
  delete env.ROLL_BOOTSTRAP_STOCK;
  if (inputs.bootstrapStock) {
    if (await sha256(values['bootstrap-stock'])!==inputs.bootstrapStock) throw new Error('Historical bootstrap JAR does not match the handover');
    env.ROLL_BOOTSTRAP_STOCK=resolve(values['bootstrap-stock']);
  }
  // node --test otherwise suppresses a nested test run and can exit zero without checking either archive.
  delete env.NODE_TEST_CONTEXT;
  const checks = ['rehearsal.test.mjs', 'old-writer-fence.test.mjs'].map(n => fileURLToPath(new URL(n, import.meta.url)));
  const verify = spawnSync(process.execPath, ['--test', '--test-reporter=tap', ...checks], { env, encoding: 'utf8', windowsHide: true });
  if (verify.error) throw verify.error;
  process.stdout.write(verify.stdout);
  process.stderr.write(verify.stderr);
  const summary = new Set(verify.stdout.split(/\r?\n/));
  if (verify.status !== 0 || !['# tests 2', '# pass 2', '# fail 0', '# skipped 0', '# todo 0'].every(line => summary.has(line)))
    throw new Error('Saved evidence did not pass both rollback checks');
  console.log('The supplied API and worker copies match the rehearsed predecessor. Read-only rollback verified. Business writes: KEEP_CLOSED.');
}

main().catch(error => {
  console.error('Rollback not qualified: ' + error.message + '. Business writes: KEEP_CLOSED.');
  process.exitCode = 1;
});
