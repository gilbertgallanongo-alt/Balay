import {q,pool} from '../src/db.js';
try {
 console.table(await q("SELECT role, COUNT(*) AS total FROM users GROUP BY role"));
 for(const table of ['listings','inquiries','rents','payments','rent_plans','listing_photos','payment_attempts','sessions']) console.log(table,(await q(`SELECT COUNT(*) AS total FROM ${table}`))[0].total);
 console.table(await q('SELECT status,COUNT(*) AS total FROM payments GROUP BY status'));
} finally {await pool.end();}
