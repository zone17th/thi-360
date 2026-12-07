import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const name = process.argv[2];
if (!['install', 'run'].includes(name)) {
  console.error('Usage: node index.mjs install|run [arguments]');
  process.exit(2);
}
const command = process.platform === 'win32' ? 'python' : 'python3';
const job = spawnSync(command, ['-B', fileURLToPath(new URL(name + '.py', import.meta.url)), ...process.argv.slice(3)], {stdio:'inherit'});
if (job.error) throw job.error;
process.exitCode = job.status ?? 1;
