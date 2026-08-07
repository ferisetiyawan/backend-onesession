// Membuat backend/.env dari .env.example + generate JWT_SECRET & ENCRYPTION_KEY acak.
import fs from 'node:fs';
import crypto from 'node:crypto';

const envPath = new URL('../.env', import.meta.url);

if (fs.existsSync(envPath)) {
  console.log('backend/.env sudah ada — dilewati.');
  process.exit(0);
}

const example = fs.readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
const jwtSecret = crypto.randomBytes(32).toString('hex');
const encryptionKey = crypto.randomBytes(32).toString('hex');

const filled = example
  .replace(/^JWT_SECRET=.*$/m, `JWT_SECRET="${jwtSecret}"`)
  .replace(/^ENCRYPTION_KEY=.*$/m, `ENCRYPTION_KEY="${encryptionKey}"`);

fs.writeFileSync(envPath, filled);
console.log('✓ Membuat backend/.env dengan JWT_SECRET & ENCRYPTION_KEY acak.');
