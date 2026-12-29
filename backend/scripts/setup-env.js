import crypto from 'node:crypto';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const target = fileURLToPath(new URL('../.env', import.meta.url));
if (fs.existsSync(target)) {
  console.log('.env already exists; nothing changed.');
} else {
  const example = fs.readFileSync(fileURLToPath(new URL('../.env.example', import.meta.url)), 'utf8');
  const secret = () => crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(target, example.replace(/^(QR_ENCRYPTION_KEY|HASH_SECRET)=.*$/gm, (_m, name) => `${name}=${secret()}`), { mode: 0o600 });
  console.log('Created .env with new random secrets. Fill in the database and provider values.');
}
