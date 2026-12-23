import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const children = [];

function run(label, command, args, env) {
  const child = spawn(command, args, {
    cwd: ROOT,
    env: { ...process.env, ...env },
    stdio: 'inherit',
  });
  child.on('exit', (code) => {
    console.log(`[dev] ${label} exited with code ${code}`);
    stopAll();
  });
  children.push(child);
  return child;
}

function stopAll() {
  for (const child of children) {
    if (!child.killed) {
      child.kill();
    }
  }
  process.exit(0);
}

process.on('SIGINT', stopAll);
process.on('SIGTERM', stopAll);

console.log('[dev] Starting API on :3000 and Vite on :5173');
run('api', process.execPath, ['server/index.js'], { PORT: '3000' });
run('vite', process.execPath, [path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js')], {});
