import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const isSites = process.env.VERCEL !== '1' && existsSync(new URL('../.openai/hosting.json', import.meta.url));
const result = spawnSync('npm', ['run', isSites ? 'build:sites' : 'build:vercel'], { stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
