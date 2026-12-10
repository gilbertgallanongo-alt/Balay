import {readFile} from 'node:fs/promises';
import { pool } from './db.js';

if (process.env.NODE_ENV === 'production') throw Error('Demo data is for local development only.');
if (!['localhost','127.0.0.1','::1'].includes(process.env.DB_HOST)) throw Error('Use a local demo database only.');
if (!process.env.DB_NAME) throw Error('Configure .env first with npm run db:setup.');

const houses = [
  ['Amber Student House', 'University Road, Campus District', 2500, 'Wi-Fi, Water, Study area', 3],
  ['Blue Haven Boarding House', 'Campus Lane, Campus District', 3200, 'Wi-Fi, Private bathroom, Kitchen', 2],
  ['Sunrise Residence', 'Garden Street, Campus District', 1800, 'Water, Kitchen, Laundry area', 5],
  ['Quiet Corner Rooms', 'Library Avenue, Campus District', 2800, 'Wi-Fi, Study area, Gated entry', 1],
  ['Golden Nest', 'College Street, Campus District', 4000, 'Wi-Fi, Air conditioning, Private bathroom', 0],
  ['Home Base Dormitory', 'Market Lane, Campus District', 2200, 'Water, Kitchen, Gated entry', 4],
];
const extraNames = ['Acacia Rooms','Bamboo Residence','Cedar Student Lodge','Dahlia Rooms','Elm Boarding House','Fern Residence','Garden View Rooms','Hibiscus Lodge','Ilang-Ilang House','Jasmine Residence','Kamuning Rooms','Lotus Student House','Maple Lodge','Narra Residence'];
const areas = ['Poblacion','Maniboc','Pangapisan North','Tonton','Libsong East','Pangapisan South'];
for (const [i,name] of extraNames.entries()) houses.push([name,`${areas[i%6]}, Lingayen, Pangasinan, Philippines (illustrative area)`,1800+i*150,'Wi-Fi, Water, Study area',2+i%4]);
let connection;
try {
  connection = await pool.getConnection();
  await connection.beginTransaction();
  const keys = ['amber','blue','sunrise','quiet','golden','home'];
  let added = 0;
  for (const [i, [name]] of houses.entries()) {
    const [rows] = await connection.execute(`SELECT l.id FROM listings l JOIN users u ON u.id=l.landlord_id WHERE u.email=? AND l.name=? AND l.archived=0 FOR UPDATE`, [`landlord${i+1}@example.invalid`, name]);
    if (rows.length !== 1) { console.log(`Skipped ${name}: expected one demo listing`); continue; }
    const id = rows[0].id;
    const [[count]] = await connection.execute('SELECT COUNT(*) AS n FROM listing_photos WHERE listing_id=?',[id]);
    if (Number(count.n)) {const [[cover]]=await connection.execute('SELECT COUNT(*) AS n FROM listing_photos WHERE listing_id=? AND cover=1',[id]);if(!Number(cover.n))await connection.execute('UPDATE listing_photos SET cover=1 WHERE listing_id=? ORDER BY id LIMIT 1',[id]);continue;}
    const key = keys[i % keys.length];
    for (const [suffix,label] of [['','Exterior'],['-bedroom','Bedroom'],['-bathroom','Bathroom'],['-kitchen','Kitchen'],['-common','Common area']]) {
      const data = await readFile(new URL(`../public/assets/properties/${!suffix && i>=6 && i<14 ? `demo-${i+1}` : `${key}${suffix}`}.jpg`,import.meta.url));
      await connection.execute('INSERT INTO listing_photos(listing_id,label,mime,data,cover) VALUES(?,?,?,?,?)',[id,i<6?label:`Sample ${label}`,'image/jpeg',data,suffix==='']);
      added++;
    }
    console.log(`Restored ${name}`);
    if (i>=6) await connection.execute("UPDATE listings SET description=CONCAT(COALESCE(description,''), ' Photos are illustrative and reused from demo assets, not actual property photos.') WHERE id=? AND COALESCE(description,'') NOT LIKE '%Photos are illustrative%'",[id]);
  }
  await connection.commit();
  console.log(`Added ${added} demo photos. Existing galleries preserved.`);
} catch (error) {
  await connection?.rollback();
  console.error('Photo repair failed:',error.message);
  process.exitCode=1;
} finally {
  connection?.release();
  await pool.end();
}
