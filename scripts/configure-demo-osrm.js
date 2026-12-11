import {readFile,writeFile,copyFile} from 'node:fs/promises';
import {pool} from '../src/db.js';
import {distance} from '../src/maps.js';
const names=['Amber Student House','Blue Haven Boarding House','Sunrise Residence','Quiet Corner Rooms','Golden Nest','Home Base Dormitory','Acacia Rooms','Bamboo Residence','Cedar Student Lodge','Dahlia Rooms','Elm Boarding House','Fern Residence','Garden View Rooms','Hibiscus Lodge','Ilang-Ilang House','Jasmine Residence','Kamuning Rooms','Lotus Student House','Maple Lodge','Narra Residence'];
const areas=['Poblacion','Maniboc','Pangapisan North','Tonton','Libsong East','Pangapisan South'];
const campusAddresses=['University Road, Campus District','Campus Lane, Campus District','Garden Street, Campus District','Library Avenue, Campus District','College Street, Campus District','Market Lane, Campus District'];
const campus={lat:16.0320787,lon:120.2297916};
const areaPoints=new Map([
 ['Poblacion',{lat:16.026726,lon:120.229842}],
 ['Maniboc',{lat:16.031192,lon:120.220947}],
 ['Pangapisan North',{lat:16.031882,lon:120.215294}],
 ['Tonton',{lat:16.026271,lon:120.249163}],
 ['Libsong East',{lat:16.034312,lon:120.248580}],
 ['Pangapisan South',{lat:16.029975,lon:120.210540}]
]);
let conn;
try {
 const production=process.env.NODE_ENV==='production';
 if(!process.env.DATABASE_URL) throw Error('DATABASE_URL required.');
 if(production&&process.env.ALLOW_DEMO_LOCATION_SEED!== 'true') throw Error('Set ALLOW_DEMO_LOCATION_SEED=true to update production demo locations.');
 console.log('Campus geocoding result (verify against campus map):',campus);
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
   const area=areas[i%6],p=areaPoints.get(area);
   if(!p)continue;
   const address=i<6?campusAddresses[i]:`${area}, Lingayen, Pangasinan, Philippines (illustrative area)`;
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
