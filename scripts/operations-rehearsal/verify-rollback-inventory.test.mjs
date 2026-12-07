import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

test('a matching API does not qualify a stale worker or replace missing restore evidence', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'roll-inventory-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const sha = s => createHash('sha256').update(s).digest('hex');
  const api = join(dir,'api.jar'), worker = join(dir,'worker.jar'), candidate = join(dir,'candidate.jar');
  await Promise.all([writeFile(api,'staged'), writeFile(worker,'stock'), writeFile(candidate,'candidate'),
    writeFile(join(dir,'artifacts.json'), JSON.stringify({ inputs: {old: sha('staged'), new: sha('candidate')} }))]);
  const program = fileURLToPath(new URL('verify-rollback-inventory.mjs', import.meta.url));
  const run = () => spawnSync(process.execPath, [program, '--api', api, '--worker', worker, '--candidate', candidate, '--evidence', dir],
    { encoding: 'utf8', windowsHide: true, timeout: 20_000 });
  const mixed = run();
  assert.equal(mixed.status, 1);
  assert.match(mixed.stderr, /worker JAR does not match the rehearsal/);
  assert.match(mixed.stderr, /KEEP_CLOSED/);
  assert.doesNotMatch(mixed.stdout, /TAP version/);
  await writeFile(worker,'staged');
  const incomplete = run();
  assert.equal(incomplete.status, 1);
  assert.match(incomplete.stderr, /Saved evidence did not pass both rollback checks/);
  assert.match(incomplete.stderr, /KEEP_CLOSED/);
  assert.doesNotMatch(incomplete.stdout, /Read-only rollback verified/);
});

test('a stock initialization can only be attributed to the artifact measured for that handover', async t => {
  const dir=await mkdtemp(join(tmpdir(),'roll-stock-inventory-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const sha=s=>createHash('sha256').update(s).digest('hex');
  const staged=join(dir,'staged.jar'),stock=join(dir,'original.jar'),candidate=join(dir,'candidate.jar');
  const inputs={old:sha('stage'),new:sha('upgrade'),bootstrapStock:sha('actual stock')};
  await Promise.all([writeFile(staged,'stage'),writeFile(stock,'different stock'),writeFile(candidate,'upgrade'),
    writeFile(join(dir,'artifacts.json'),JSON.stringify({inputs}))]);
  const program=fileURLToPath(new URL('verify-rollback-inventory.mjs',import.meta.url));
  const run=(...args)=>spawnSync(process.execPath,[program,'--api',staged,'--worker',staged,'--candidate',candidate,'--evidence',dir,...args],
    {encoding:'utf8',windowsHide:true,timeout:10000});
  const missing=run();assert.equal(missing.status,1);assert.match(missing.stderr,/Supply --bootstrap-stock/);
  const different=run('--bootstrap-stock',stock);assert.equal(different.status,1);assert.match(different.stderr,/Historical bootstrap JAR does not match/);
  assert.doesNotMatch(different.stdout,/rollback verified/);
  delete inputs.bootstrapStock;
  await writeFile(join(dir,'artifacts.json'),JSON.stringify({inputs}));
  const unrelated=run('--bootstrap-stock',stock);assert.equal(unrelated.status,1);
  assert.match(unrelated.stderr,/only for evidence of a staged handover/);
});
