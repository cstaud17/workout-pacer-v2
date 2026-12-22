// Builds once, then runs the end-to-end suites side by side. Each prints when it is done.
import { execSync, spawn } from 'node:child_process';

execSync('npm run build', { stdio: 'inherit' });
const suite = (file, ...args) => new Promise((resolve) => {
  const p = spawn(process.execPath, [`e2e/${file}`, ...args]);
  const from = Date.now();
  let out = '';
  p.stdout.on('data', (d) => (out += d));
  p.stderr.on('data', (d) => (out += d));
  p.on('close', (code) => {
    console.log(`\n== ${[file, ...args].join(' ')}, ${((Date.now() - from) / 1000).toFixed(0)} s\n${out}`);
    resolve(code ?? 1);
  });
});
// Parts that don't depend on each other run at once. The check of the bar's smoothness times real frames, so it runs alone.
const codes = await Promise.all([
  suite('run.mjs', 'log', '--no-build'), suite('run.mjs', 'change', '--no-build'), suite('touch.mjs'),
  suite('gym.mjs', 'layout', 'removing'), suite('gym.mjs', 'buttons'), suite('gym.mjs', 'templates', 'sheet'),
  suite('review.mjs', 'sheet'), suite('review.mjs', 'after'),
]);
codes.push(await suite('gym.mjs', 'smooth'));
process.exit(codes.some(Boolean) ? 1 : 0);
