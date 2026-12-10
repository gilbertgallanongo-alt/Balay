import {readFile} from 'node:fs/promises';
import {pool} from './db.js';
const names=['Acacia Rooms','Bamboo Residence','Cedar Student Lodge','Dahlia Rooms','Elm Boarding House','Fern Residence','Garden View Rooms','Hibiscus Lodge'];
const keys=['amber','blue','sunrise','quiet','golden','home'];
let c;
try {
 if(process.env.NODE_ENV==='production'||!['localhost','127.0.0.1','::1'].includes(process.env.DB_HOST)) throw Error('Local demo database only');
 c=await pool.getConnection(); await c.beginTransaction();
 for(const [j,name] of names.entries()) {
 const i=j+6;
 const [rows]=await c.execute('SELECT l.id,p.id AS photo_id,p.data FROM listings l JOIN users u ON u.id=l.landlord_id JOIN listing_photos p ON p.listing_id=l.id AND p.cover=1 WHERE u.email=? AND l.name=? AND l.archived=0 FOR UPDATE',[`landlord${i+1}@example.invalid`,name]);
 if(rows.length!==1){console.log('Skipped',name);continue;}
 const old=await readFile(new URL(`../public/assets/properties/${keys[i%6]}.jpg`,import.meta.url));
 const data=await readFile(new URL(`../public/assets/properties/demo-${i+1}.jpg`,import.meta.url));
 if(!rows[0].data.equals(old)){console.log('Preserved existing cover:',name);continue;}
 await c.execute('UPDATE listing_photos SET data=?,mime=?,label=? WHERE id=?',[data,'image/jpeg','AI-generated illustrative exterior',rows[0].photo_id]);
 console.log('Updated',name);
 }
 await c.commit();
} catch(e){await c?.rollback();console.error(e.message);process.exitCode=1;} finally{c?.release();await pool.end();}
