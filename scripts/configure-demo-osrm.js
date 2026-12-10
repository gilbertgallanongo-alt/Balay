import {readFile,writeFile,copyFile} from 'node:fs/promises';
import {pool} from '../src/db.js';
import {geocode,distance} from '../src/maps.js';
const names=['Amber Student House','Blue Haven Boarding House','Sunrise Residence','Quiet Corner Rooms','Golden Nest','Home Base Dormitory','Acacia Rooms','Bamboo Residence','Cedar Student Lodge','Dahlia Rooms','Elm Boarding House','Fern Residence','Garden View Rooms','Hibiscus Lodge','Ilang-Ilang House','Jasmine Residence','Kamuning Rooms','Lotus Student House','Maple Lodge','Narra Residence'];
const areas=['Poblacion','Maniboc','Pangapisan North','Tonton','Libsong East','Pangapisan South'];
let conn;
try {
 if(process.env.NODE_ENV==='production'||!['localhost','127.0.0.1','::1'].includes(process.env.DB_HOST)||!process.env.DB_NAME) throw Error('Local demo database only.');
 const campus=await geocode('Pangasinan State University, Lingayen, Pangasinan, Philippines');
 console.log('Campus geocoding result (verify against campus map):',campus);
 const points=new Map();
 for(const area of areas){
   try {points.set(area,await geocode(`${area}, Lingayen, Pangasinan, Philippines`));}
   catch(e){console.log(`${area}: skipped — ${e.message}`);}
 }
 if(!points.size) throw Error('No area coordinates returned; no changes made.');
 const env=await readFile('.env','utf8');
 await copyFile('.env','.env.osrm-backup',1).catch(e=>{if(e.code!=='EEXIST')throw e;});
 let updated=env;
 for(const [key,value] of Object.entries({CAMPUS_LAT:campus.lat,CAMPUS_LON:campus.lon})){
   const re=new RegExp(`^${key}=.*$`,'m');
   updated=re.test(updated)?updated.replace(re,`${key}=${value}`):updated+`\n${key}=${value}\n`;
   process.env[key]=String(value);
 }
 conn=await pool.getConnection();await conn.beginTransaction();
 let count=0, first;
 for(const [i,name] of names.entries()){
   const area=areas[i%6],p=points.get(area);
   if(!p)continue;
   const address=`${area}, Lingayen, Pangasinan, Philippines (illustrative area)`;
   const [rows]=await conn.execute("SELECT l.id FROM listings l JOIN users u ON u.id=l.landlord_id WHERE u.email=? AND u.role='landlord' AND l.name=? AND l.address=? AND l.archived=0 AND l.lat IS NULL AND l.lon IS NULL FOR UPDATE",[`landlord${i+1}@example.invalid`,name,address]);
   if(rows.length!==1)continue;
   await conn.execute('UPDATE listings SET lat=?,lon=? WHERE id=? AND lat IS NULL AND lon IS NULL',[p.lat,p.lon,rows[0].id]);
   first??={id:rows[0].id,...p};count++;
 }
 await writeFile('.env',updated);
 await conn.commit();
 console.log(`Updated ${count} fictional listings with approximate area coordinates. Existing coordinates preserved.`);
 if(first){try{console.log('OSRM live result:',first.id,await distance(first.lat,first.lon));}catch(e){console.log('OSRM live test failed:',e.message);}}
 console.log('Restart server. Check campus and approximate area pins before presentation.');
}catch(e){await conn?.rollback();console.error(e.message);process.exitCode=1;}finally{conn?.release();await pool.end();}
