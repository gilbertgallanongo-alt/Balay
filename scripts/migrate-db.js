import mysql from 'mysql2/promise';
import {readFile} from 'node:fs/promises';
const db=process.env.DB_NAME;
if(!db)throw Error('DB_NAME required');
const c=await mysql.createConnection({host:process.env.DB_HOST,port:Number(process.env.DB_PORT||3306),user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:db,ssl:process.env.DB_SSL==='true'?{rejectUnauthorized:true,...(process.env.DB_CA?{ca:process.env.DB_CA.replace(/\\n/g,'\n')}: {})}:undefined});
try{const sql=await readFile(new URL('../schema.sql',import.meta.url),'utf8');for(const s of sql.split(';').map(s=>s.trim()).filter(s=>s&&!/^(CREATE DATABASE|USE )/i.test(s)))await c.query(s);const [columns]=await c.query("SHOW COLUMNS FROM listing_photos LIKE 'label'");if(!columns.length)await c.query("ALTER TABLE listing_photos ADD COLUMN label VARCHAR(80) NOT NULL DEFAULT 'Property photo'");for(const name of ['google_maps_url','google_maps_embed']){const [found]=await c.query('SHOW COLUMNS FROM listings LIKE ?',[name]);if(!found.length)await c.query('ALTER TABLE listings ADD COLUMN '+name+' TEXT');}console.log('Tables ready');}finally{await c.end();}
