import { cpSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const from = path.resolve(here, '../../assets/fonts');
const to = path.resolve(here, 'public/fonts');
if (!existsSync(from)) {
  console.warn('fonts not found at', from);
  process.exit(0);
}
mkdirSync(to, { recursive: true });
cpSync(from, to, { recursive: true });
console.log('fonts synced to public/fonts');
