if (!process.env.DATABASE_URL) {
 try { process.loadEnvFile(); } catch {}
}

import pg from 'pg';

const { Pool } = pg;

function sqlWithParameters(sql, params) {
 let index = 0;
 return sql.replace(/\?/g, () => `$${++index}`);
}

function normalizeResult(result) {
 const rows = result.rows;
 rows.affectedRows = result.rowCount ?? 0;
 rows.insertId = result.rows[0]?.id;
 return rows;
}

function normalizeExecuteResult(result) {
 if (result.command === 'SELECT') {
  return [result.rows, result];
 }

 return [{
  ...result.rows[0],
  affectedRows: result.rowCount ?? 0,
  insertId: result.rows[0]?.id
 }, result];
}

const pool = new Pool({
 connectionString: process.env.DATABASE_URL,
 max: 10,
 types: {
  getTypeParser(oid, format) {
   // PostgreSQL DATE is a calendar day, independent of the server timezone.
   if (oid === pg.types.builtins.DATE && format === 'text') return value => value;
   return pg.types.getTypeParser(oid, format);
  }
 },
 ssl: process.env.PGSSLMODE === 'require'
   ? { rejectUnauthorized: false }
   : false
});

function wrapClient(client) {
 return {
  async execute(sql, params = []) {
    const result = await client.query(sqlWithParameters(sql, params), params);
    return normalizeExecuteResult(result);
  },
  async query(sql, params = []) {
    return (await client.query(sqlWithParameters(sql, params), params)).rows;
  },
  beginTransaction: () => client.query('BEGIN'),
  commit: () => client.query('COMMIT'),
  rollback: () => client.query('ROLLBACK'),
  release: () => client.release()
 };
}

pool.getConnection = async () => wrapClient(await pool.connect());

export { pool };

export async function q(sql, params = []) {
 const result = await pool.query(sqlWithParameters(sql, params), params);
 return normalizeResult(result);
}
