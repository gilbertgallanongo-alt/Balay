import mysql from 'mysql2/promise';
import { randomBytes } from 'node:crypto';
import { readFile, writeFile, access } from 'node:fs/promises';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';

// Administrator credentials stay in memory. Never save them in the app's .env.
async function passwordPrompt() {
  if (!process.stdin.isTTY) throw Error('Run npm run db:setup in an interactive terminal.');
  let hide = false;
  const output = new Writable({ write(chunk, encoding, callback) {
    if (!hide) process.stdout.write(chunk, encoding);
    callback();
  } });
  const input = createInterface({ input: process.stdin, output, terminal: true });
  process.stdout.write('MySQL administrator password (hidden): ');
  hide = true;
  try { return await input.question(''); }
  finally { input.close(); process.stdout.write('\n'); }
}

const host = process.env.MYSQL_ADMIN_HOST || '127.0.0.1';
const port = Number(process.env.MYSQL_ADMIN_PORT || 3307);
const user = process.env.MYSQL_ADMIN_USER || 'root';
let connection;
try {
  // Never replace an existing configuration or change an existing user's password.
  try {
    await access('.env');
    throw Error('.env already exists. Keep it and configure that database manually; this setup will not overwrite it.');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const password = process.env.MYSQL_ADMIN_PASSWORD ?? await passwordPrompt();
  connection = await mysql.createConnection({ host, port, user, password, connectTimeout: 5000 });
  const schema = await readFile(new URL('../schema.sql', import.meta.url), 'utf8');
  for (const statement of schema.split(';').map(item => item.trim()).filter(Boolean)) {
    await connection.query(statement);
  }
  const appUser = 'balay_' + randomBytes(4).toString('hex');
  const appPassword = randomBytes(24).toString('hex');
  await connection.query("CREATE USER ?@'localhost' IDENTIFIED BY ?", [appUser, appPassword]);
  await connection.query("GRANT SELECT, INSERT, UPDATE, DELETE ON cs10.* TO ?@'localhost'", [appUser]);
  const template = await readFile(new URL('../.env.example', import.meta.url), 'utf8');
  const env = template.replace(/^DB_HOST=.*$/m, 'DB_HOST=' + host)
    .replace(/^DB_PORT=.*$/m, 'DB_PORT=' + port)
    .replace(/^DB_USER=.*$/m, 'DB_USER=' + appUser)
    .replace(/^DB_PASSWORD=.*$/m, 'DB_PASSWORD=' + appPassword)
    .replace(/^DB_ALLOW_PUBLIC_KEY_RETRIEVAL=.*$/m,
      'DB_ALLOW_PUBLIC_KEY_RETRIEVAL=' + (['127.0.0.1', '::1'].includes(host) && process.env.NODE_ENV !== 'production'));
  await writeFile('.env', env, { flag: 'wx', mode: 0o600 });
  console.log('Database and private .env ready. Administrator credentials were not saved.');
  console.log('Next: npm run seed, then restart npm run dev.');
} catch (error) {
  console.error(error.code === 'ER_ACCESS_DENIED_ERROR'
    ? 'MySQL denied access. Check the administrator account and password; no password was changed.'
    : 'Database setup failed: ' + error.message);
  process.exitCode = 1;
} finally {
  await connection?.end();
}
