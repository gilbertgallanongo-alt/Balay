import pg from 'pg';
import { readFile, writeFile, access } from 'node:fs/promises';

if (!process.env.DATABASE_URL) throw Error('DATABASE_URL required');

let client;
try {
  try {
    await access('.env');
    throw Error('.env already exists. Keep it and configure that database manually; this setup will not overwrite it.');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  client = new pg.Client({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.PGSSLMODE === 'require'
      ? { rejectUnauthorized: false }
      : false
  });
  await client.connect();
  const schema = await readFile(new URL('../schema.sql', import.meta.url), 'utf8');
  await client.query(schema);
  const template = await readFile(new URL('../.env.example', import.meta.url), 'utf8');
  const env = template.replace(/^DATABASE_URL=.*$/m, 'DATABASE_URL=' + process.env.DATABASE_URL);
  await writeFile('.env', env, { flag: 'wx', mode: 0o600 });
  console.log('Database and private .env ready.');
  console.log('Next: npm run seed, then restart npm run dev.');
} catch (error) {
  console.error('Database setup failed: ' + error.message);
  process.exitCode = 1;
} finally {
  await client?.end();
}
