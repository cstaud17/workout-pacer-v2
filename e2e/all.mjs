// Builds once, then runs the end-to-end suites side by side. Each prints when it is done.
import { execSync, spawn } from 'node:child_process';

execSync('npm run build', { stdio: 'inherit' });
const suite = (file, ...args) => new Promise((resolve) => {
  const p = spawn(process.execPath, [`e2e/${file}`, ...args]);
  let out = '';
  p.stdout.on('data', (d) => (out += d));
  p.stderr.on('data', (d) => (out += d));
  p.on('close', (code) => {
    console.log(`\n== ${file}\n${out}`);
    resolve(code ?? 1);
  });
});
const codes = await Promise.all([suite('run.mjs', '--no-build'), suite('gym.mjs'), suite('touch.mjs')]);
process.exit(codes.some(Boolean) ? 1 : 0);
