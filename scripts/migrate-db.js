import pg from 'pg';
import { readFile } from 'node:fs/promises';

if (!process.env.DATABASE_URL) throw Error('DATABASE_URL required');

const client = new pg.Client({
 connectionString: process.env.DATABASE_URL,
 ssl: process.env.PGSSLMODE === 'require'
   ? { rejectUnauthorized: false }
   : false
});

try {
 await client.connect();
 await client.query('BEGIN');
 await client.query('SELECT pg_advisory_xact_lock(182749, 1)');
 const sql = await readFile(new URL('../schema.sql', import.meta.url), 'utf8');
 await client.query(sql);
 await client.query('COMMIT');
 console.log('Tables ready');
} finally {
 await client.end();
}
