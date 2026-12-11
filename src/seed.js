import bcrypt from 'bcryptjs';
import {readFile} from 'node:fs/promises';
import { pool } from './db.js';

if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_SEED !== 'true') {
 throw Error('Set ALLOW_DEMO_SEED=true to seed a production database.');
}
if (!process.env.DATABASE_URL) throw Error('Configure .env first with npm run db:setup.');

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
  const landlords = ['Maria Santos','Antonio Ramos','Elena Cruz','Roberto Garcia','Lourdes Reyes','Ramon Flores','Celia Bautista','Jose Aquino','Rosa Castillo','Emilio Torres','Lina Navarro','Victor Reyes','Teresa Lim','Oscar Diaz','Mila Perez','Felix Tan','Ana Rivera','Ruben Lopez','Grace Dela Cruz','Mario Mendoza'];
  const owners = [];
  for (const [index, name] of landlords.entries()) {
    const email = `landlord${index+1}@example.invalid`;
    const [rows] = await connection.execute('SELECT id,role FROM users WHERE email=$1', [email]);
    if (rows.length && rows[0].role !== 'landlord') throw Error('Reserved landlord email has unexpected role');
    if (rows.length) owners.push(rows[0].id);
    else {
      const [created] = await connection.execute('INSERT INTO users(name,email,password,role) VALUES($1,$2,$3,$4) RETURNING id', [name,email,await bcrypt.hash('DemoOnly123!',12),'landlord']);
      owners.push(created.id);
    }
  }
  await connection.execute("UPDATE users SET name='Maria Santos' WHERE id=$1 AND name='Demo Landlord'", [owners[0]]);
  const descriptions = [
    'Comfortable student accommodation with shared study space and essential utilities.',
    'Student rooms with private bathrooms, kitchen access and Wi-Fi.',
    'Affordable accommodation with shared kitchen and laundry facilities.',
    'Quiet rooms with a study area, Wi-Fi and gated entrance.',
    'Air-conditioned rooms with private bathrooms and Wi-Fi.',
    'Practical student accommodation with kitchen access and gated entry.'
  ];
  let added = 0;
  let updated = 0;
  for (const [index, [name, address, price, amenities, available]] of houses.entries()) {
    const description = descriptions[index] || 'Fictional sample listing for student accommodation; not an actual rental offer.';
    const landlordId = owners[index];
    if (index > 0 && index < 6) {
      const [old] = await connection.execute('SELECT id FROM listings WHERE landlord_id=$1 AND name IN ($2,$3) FOR UPDATE', [owners[0],name,`Demo: ${name}`]);
      const [target] = await connection.execute('SELECT id FROM listings WHERE landlord_id=$1 AND name IN ($2,$3) FOR UPDATE', [landlordId,name,`Demo: ${name}`]);
      if (old.length > 1 || target.length > 1 || (old.length && target.length)) throw Error(`Ambiguous demo listing: ${name}`);
      if (old.length) await connection.execute('UPDATE listings SET landlord_id=$1 WHERE id=$2', [landlordId,old[0].id]);
    }
    const [changed] = await connection.execute("UPDATE listings SET name=$1, address=$2, description=$3 WHERE landlord_id=$4 AND name=$5 AND description LIKE $6", [name, address, description, landlordId, `Demo: ${name}`, "Fictional sample listing%"]);
    updated += changed.affectedRows;
    const [rows] = await connection.execute('SELECT id FROM listings WHERE landlord_id=$1 AND name=$2', [landlordId, name]);
    if (rows.length) continue;
    await connection.execute('INSERT INTO listings(landlord_id,name,address,price,amenities,description,available) VALUES($1,$2,$3,$4,$5,$6,$7)',
      [landlordId, name, address, price, amenities,
        description, available]);
    added++;
  }
  // Populate all fictional demo properties; preserve existing galleries.
  for (const [i] of houses.entries()) {
    const key=['amber','blue','sunrise','quiet','golden','home'][i%6];
    const [rows]=await connection.execute('SELECT id FROM listings WHERE landlord_id=$1 AND name=$2 AND archived=false',[owners[i],houses[i][0]]);
    if(!rows.length) continue;
    const id=rows[0].id;
    const [[count]]=await connection.execute('SELECT COUNT(*) AS n FROM listing_photos WHERE listing_id=$1',[id]);
    if(Number(count.n)) {
      await connection.execute('UPDATE listing_photos SET cover=true WHERE listing_id=$1 AND id=(SELECT MIN(id) FROM listing_photos WHERE listing_id=$1) AND NOT EXISTS (SELECT 1 FROM listing_photos WHERE listing_id=$1 AND cover=true)',[id]);
      continue;
    }
    for(const [suffix,label] of [['','Exterior'],['-bedroom','Bedroom'],['-bathroom','Bathroom'],['-kitchen','Kitchen'],['-common','Common area']]) {
      const data=await readFile(new URL(`../public/assets/properties/${!suffix && i>=6 && i<14 ? `demo-${i+1}` : `${key}${suffix}`}.jpg`,import.meta.url));
      await connection.execute('INSERT INTO listing_photos(listing_id,label,mime,data,cover) VALUES($1,$2,$3,$4,$5)',[id,i<6?label:`Illustrative sample ${label}`,'image/jpeg',data,suffix==='']);
    }
  }
  // Local-only demonstration accounts and linked records; preserve existing rows.
  const students = [
    ['Andrea Mendoza', 'student1@example.invalid', 0],
    ['Miguel Ramos', 'student2@example.invalid', 1],
    ['Sofia Villanueva', 'student3@example.invalid', 2],
    ['Daniel Reyes', 'student@example.invalid', 3],
    ['Camille Flores','student4@example.invalid',0],
    ['Joshua Lim','student5@example.invalid',1],
    ['Patricia Cruz','student6@example.invalid',2],
    ['Nathan Garcia','student7@example.invalid',3]
  ];
  const extraStudents = ['Isabel Torres','Paolo Bautista','Lea Aquino','Marco Castillo','Julia Navarro','Luis Diaz','Bea Perez','Carlo Tan','Mia Rivera','Noel Lopez','Ella Dela Cruz','Ivan Mendoza'];
  for (const [i,name] of extraStudents.entries()) students.push([name,`student${i+8}@example.invalid`,i+4]);
  students.push(['Alyssa Santos','student20@example.invalid',16],['Gabriel Cruz','student21@example.invalid',17],['Rina Flores','student22@example.invalid',18],['Leo Garcia','student23@example.invalid',19]);
  let inquiryCount = 0, rentCount = 0;
  for (const [name, email, index] of students) {
    let [users] = await connection.execute('SELECT id,role FROM users WHERE email=$1', [email]);
    let studentId = users[0]?.id;
    if (users.length && users[0].role !== 'student') throw Error('Reserved student email has unexpected role');
    if (!studentId) {
      const [created] = await connection.execute('INSERT INTO users(name,email,password,role) VALUES($1,$2,$3,$4) RETURNING id', [name,email,await bcrypt.hash('DemoOnly123!',12),'student']);
      studentId = created.id;
    }
    if (email === 'student@example.invalid') await connection.execute("UPDATE users SET name=$1 WHERE id=$2 AND name='Test Student'",[name,studentId]);
    const [properties] = await connection.execute('SELECT id,price FROM listings WHERE landlord_id=$1 AND name=$2 AND archived=false', [owners[index],houses[index][0]]);
    if (!properties.length) continue;
    const listing = properties[0];
    const messages = ['Is a room available for the semester?', 'Does the monthly rent include Wi-Fi?', 'Can I use the shared kitchen?', 'Is the study area available in the evening?'];
    const replies = ['Yes, a room is available. We can arrange a viewing.', 'Yes, Wi-Fi is included.', 'Yes, tenants can use the shared kitchen.', null];
    const [inquiries] = await connection.execute('SELECT id FROM inquiries WHERE listing_id=$1 AND student_id=$2 AND message=$3', [listing.id,studentId,messages[index%4]]);
    if (!inquiries.length) {
      await connection.execute('INSERT INTO inquiries(listing_id,student_id,message,reply) VALUES($1,$2,$3,$4)',[listing.id,studentId,messages[index%4],replies[index%4]]);
      inquiryCount++;
    }
    await connection.execute(`INSERT INTO rent_plans(listing_id,student_id,start_due,end_due,amount,active) VALUES($1,$2,'2026-01-01','2026-12-01',$3,false) ON CONFLICT (listing_id,student_id,start_due) DO NOTHING`,[listing.id,studentId,listing.price]);
    // Fixed monthly dates make repeated runs safe. Existing transactions are not overwritten.
    for (const [monthOffset, paid] of [[-2,true],[-1,index!==1],[0,false],[1,false]]) {
      const [result] = await connection.execute(`INSERT INTO rents(listing_id,student_id,due,amount,paid_at)
        SELECT $1,$2,d.due,$3,CASE WHEN $4=1 THEN d.due ELSE NULL END FROM
        (SELECT (DATE_TRUNC('month',CURRENT_DATE) + ($5 * INTERVAL '1 month'))::date AS due) d
        WHERE NOT EXISTS (SELECT 1 FROM rents WHERE listing_id=$6 AND student_id=$7 AND due=d.due)
        ON CONFLICT (listing_id,student_id,due) DO NOTHING`,
        [listing.id,studentId,listing.price,paid?1:0,monthOffset,listing.id,studentId]);
      rentCount += result.affectedRows;
    }
  }
  // Simulated historical payments are explicitly distinct from provider invoices.
  for (const [name,email,index] of students) {
    const [rows] = await connection.execute(`SELECT r.id FROM rents r JOIN users u ON u.id=r.student_id JOIN listings l ON l.id=r.listing_id WHERE u.email=$1 AND l.landlord_id=$2 AND l.name=$3 AND r.paid_at IS NOT NULL ORDER BY r.due LIMIT 1`,[email,owners[index],houses[index][0]]);
    if(rows.length) await connection.execute("INSERT INTO payments(rent_id,external_id,status) VALUES($1,$2,'SIMULATED') ON CONFLICT (rent_id) DO NOTHING",[rows[0].id,`demo-history-${rows[0].id}`]);
  }
  await connection.commit();
  console.log(`Added ${added} listings; updated ${updated} listings; added ${inquiryCount} inquiries and ${rentCount} rent records.`);
} catch (error) {
  await connection?.rollback();
  console.error('Demo seed failed:', error.message);
  process.exitCode = 1;
} finally {
  connection?.release();
  await pool.end();
}
