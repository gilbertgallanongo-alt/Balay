import {readFile,writeFile,copyFile} from 'node:fs/promises';
import {pool} from '../src/db.js';
import {geocode,distance} from '../src/maps.js';
const names=['Amber Student House','Blue Haven Boarding House','Sunrise Residence','Quiet Corner Rooms','Golden Nest','Home Base Dormitory','Acacia Rooms','Bamboo Residence','Cedar Student Lodge','Dahlia Rooms','Elm Boarding House','Fern Residence','Garden View Rooms','Hibiscus Lodge','Ilang-Ilang House','Jasmine Residence','Kamuning Rooms','Lotus Student House','Maple Lodge','Narra Residence'];
const areas=['Poblacion','Maniboc','Pangapisan North','Tonton','Libsong East','Pangapisan South'];
const campusAddresses=['University Road, Campus District','Campus Lane, Campus District','Garden Street, Campus District','Library Avenue, Campus District','College Street, Campus District','Market Lane, Campus District'];
let conn;
try {
 const production=process.env.NODE_ENV==='production';
 if(!process.env.DATABASE_URL) throw Error('DATABASE_URL required.');
 if(production&&process.env.ALLOW_DEMO_LOCATION_SEED!== 'true') throw Error('Set ALLOW_DEMO_LOCATION_SEED=true to update production demo locations.');
 const campus=await geocode('Pangasinan State University, Lingayen, Pangasinan, Philippines');
 console.log('Campus geocoding result (verify against campus map):',campus);
 const points=new Map();
 for(const area of areas){
   try {points.set(area,await geocode(`${area}, Lingayen, Pangasinan, Philippines`));}
   catch(e){console.log(`${area}: skipped — ${e.message}`);}
 }
 if(!points.has('Pangapisan South')){
  try {points.set('Pangapisan South',await geocode('Pangapisan, Lingayen, Pangasinan, Philippines'));}
  catch(e){console.log(`Pangapisan South fallback skipped — ${e.message}`);}
 }
 if(!points.size) throw Error('No area coordinates returned; no changes made.');
 let updated;
 if(!production){
  const env=await readFile('.env','utf8');
  await copyFile('.env','.env.osrm-backup',1).catch(e=>{if(e.code!=='EEXIST')throw e;});
  updated=env;
 }
 for(const [key,value] of Object.entries({CAMPUS_LAT:campus.lat,CAMPUS_LON:campus.lon})){
   if(!production){
    const re=new RegExp(`^${key}=.*$`,'m');
    updated=re.test(updated)?updated.replace(re,`${key}=${value}`):updated+`\n${key}=${value}\n`;
   }
   process.env[key]=String(value);
 }
 conn=await pool.getConnection();await conn.beginTransaction();
 let count=0, first;
 for(const [i,name] of names.entries()){
   const area=areas[i%6],p=points.get(area);
   if(!p)continue;
   const address=i<6?`${campusAddresses[i]}, Lingayen, Pangasinan, Philippines`:`${area}, Lingayen, Pangasinan, Philippines (illustrative area)`;
   const [rows]=await conn.execute("SELECT l.id FROM listings l JOIN users u ON u.id=l.landlord_id WHERE u.email=$1 AND u.role='landlord' AND l.name=$2 AND l.address=$3 AND l.archived=false AND l.lat IS NULL AND l.lon IS NULL FOR UPDATE",Object.values({email:`landlord${i+1}@example.com`,name,address}));
   if(rows.length!==1)continue;
   await conn.execute('UPDATE listings SET lat=$1,lon=$2 WHERE id=$3 AND lat IS NULL AND lon IS NULL',[p.lat,p.lon,rows[0].id]);
   first??={id:rows[0].id,...p};count++;
 }
 if(!production)await writeFile('.env',updated);
 await conn.commit();
 console.log(`Updated ${count} fictional listings with approximate area coordinates. Existing coordinates preserved.`);
 if(first){try{console.log('OSRM live result:',first.id,await distance(first.lat,first.lon));}catch(e){console.log('OSRM live test failed:',e.message);}}
 console.log(production?'Production demo locations updated.':'Restart server. Check campus and approximate area pins before presentation.');
}catch(e){await conn?.rollback();console.error(e.message);process.exitCode=1;}finally{conn?.release();await pool.end();}
