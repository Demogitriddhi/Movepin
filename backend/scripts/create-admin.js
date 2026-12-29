// Usage: npm run admin:create -- --email you@example.com --name "Your Name" [--role super_admin]
//        npm run admin:init      Creates the first super admin once. Safe to repeat: it changes nothing if any admin exists.
// The email may come from ADMIN_EMAIL. The password is asked for, or read from ADMIN_PASSWORD, and only its bcrypt hash is stored.
import { parseArgs } from 'node:util';
import readline from 'node:readline';
import bcrypt from 'bcryptjs';
import { one, pool, query } from '../src/config/db.js';
import { ROLE_PERMISSIONS } from '../src/config/constants.js';
import { record, SYSTEM } from '../src/services/activityService.js';
import { email as emailSchema, newPassword, personName } from '../src/validators/common.js';

const { values } = parseArgs({ options: { email: { type: 'string' }, name: { type: 'string' }, role: { type: 'string', default: 'super_admin' }, initial: { type: 'boolean', default: false } } });

function askHidden(prompt) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    process.stdout.write(prompt);
    rl._writeToOutput = () => {};
    rl.question('', (answer) => { rl.close(); process.stdout.write('\n'); resolve(answer); });
  });
}

const check = (schema, value) => {
  const result = schema.safeParse(value);
  if (!result.success) throw new Error(result.error.issues[0].message);
  return result.data;
};

let conn;
try {
  conn = await pool.getConnection();
  // Two setups started together must not both see an empty table.
  if (!(await one("SELECT GET_LOCK('parknudge_admin', 20) AS ok", [], conn)).ok) throw new Error('Another admin setup is running.');
  if (values.initial && (await one('SELECT id FROM admin_users LIMIT 1', [], conn))) {
    console.log('An admin account already exists. Nothing was changed.');
  } else {
    const name = check(personName('Name', 120), values.name ?? (values.initial ? 'ParkNudge Admin' : undefined));
    const email = check(emailSchema, values.email ?? process.env.ADMIN_EMAIL);
    const role = values.initial ? 'super_admin' : values.role;
    if (!Object.hasOwn(ROLE_PERMISSIONS, role)) throw new Error(`--role must be one of: ${Object.keys(ROLE_PERMISSIONS).join(', ')}`);
    const password = check(newPassword, process.env.ADMIN_PASSWORD ?? (await askHidden('Password: ')));
    const { insertId } = await query('INSERT INTO admin_users (full_name, email, password_hash, role) VALUES (?,?,?,?)', [name, email, await bcrypt.hash(password, 12), role], conn);
    await record({ ...SYSTEM, action: 'admin.created', entityType: 'admin', entityId: insertId, metadata: { role } }, conn);
    console.log(`Created ${role} ${email}`);
  }
} catch (error) {
  console.error(error.code === 'ER_DUP_ENTRY' ? 'An admin with this email already exists.' : error.message);
  process.exitCode = 1;
} finally {
  conn?.release();
  await pool.end();
}
