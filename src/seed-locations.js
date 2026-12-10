import { pool } from './db.js';
if (process.env.NODE_ENV === 'production' || !process.env.DB_NAME || !['localhost','127.0.0.1','::1'].includes(process.env.DB_HOST)) {
 await pool.end(); throw new Error('Run only against your local demonstration database with .env configured.');
}
const areas = [
 ['Amber Student House','University Road, Campus District','Poblacion'],
 ['Blue Haven Boarding House','Campus Lane, Campus District','Maniboc'],
 ['Sunrise Residence','Garden Street, Campus District','Pangapisan North'],
 ['Quiet Corner Rooms','Library Avenue, Campus District','Tonton'],
 ['Golden Nest','College Street, Campus District','Libsong East'],
 ['Home Base Dormitory','Market Lane, Campus District','Pangapisan South']
];
let conn;
try {
 conn=await pool.getConnection(); await conn.beginTransaction();
 for(const [name,oldAddress,area] of areas){
  const destination=`${area}, Lingayen, Pangasinan, Philippines`;
  const url='https://www.google.com/maps/search/?'+new URLSearchParams({api:'1',query:destination});
  const [result]=await conn.execute(`UPDATE listings l JOIN users u ON u.id=l.landlord_id SET l.address=?,l.google_maps_url=? WHERE u.email=? AND u.role='landlord' AND l.name=? AND l.address=? AND l.archived=0 AND l.lat IS NULL AND l.lon IS NULL AND COALESCE(l.google_maps_url,'')='' AND COALESCE(l.google_maps_embed,'')=''`,[`${destination} (illustrative area)`,url,'landlord1@example.invalid',name,oldAddress]);
  console.log(`${name}: ${result.affectedRows ? 'demonstration area added' : 'skipped (existing location or record not matched)'}`);
 }
 await conn.commit();
}catch(e){await conn?.rollback();console.error(e.code||e.message);process.exitCode=1;}finally{conn?.release();await pool.end();}
