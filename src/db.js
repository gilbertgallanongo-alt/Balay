if(!process.env.DB_NAME){try{process.loadEnvFile();}catch{}}
import mysql from 'mysql2/promise';
import {localDatabaseSecurity} from './db-security.js';
export const pool = mysql.createPool({host:process.env.DB_HOST,
 port:Number(process.env.DB_PORT||3306),user:process.env.DB_USER,
 password:process.env.DB_PASSWORD,database:process.env.DB_NAME,
 connectionLimit:10,dateStrings:true,...localDatabaseSecurity(),ssl:process.env.DB_SSL==='true'?{rejectUnauthorized:true,...(process.env.DB_CA?{ca:process.env.DB_CA.replace(/\\n/g,'\n')}: {})}:undefined});
export async function q(sql, params=[]) {
 const [rows]=await pool.execute(sql,params); return rows;
}
