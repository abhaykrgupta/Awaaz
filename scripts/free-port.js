import 'dotenv/config';
import { execSync } from 'node:child_process';

const port = process.env.PORT || 8080;

let pids = [];
try {
  pids = execSync(`lsof -ti :${port}`, { encoding: 'utf-8' }).trim().split('\n').filter(Boolean);
} catch {
  // lsof exits non-zero when nothing is listening on the port — nothing to free.
}

for (const pid of pids) {
  console.log(`[free-port] Port ${port} is in use by pid ${pid} — stopping it so the server can bind.`);
  try {
    process.kill(Number(pid), 'SIGTERM');
  } catch (err) {
    console.warn(`[free-port] Could not stop pid ${pid}: ${err.message}`);
  }
}

if (pids.length) execSync('sleep 0.3');
