import {q} from './db.js';
import {monthlyDate} from "./monthly-date.js";
export async function generateRents(){const today=new Date(Date.now()+8*3600000).toISOString().slice(0,10);const plans=await q('SELECT * FROM rent_plans WHERE active=true');for(const p of plans){for(let i=0;i<1200;i++){const due=monthlyDate(p.start_due,i);if(due>today||due>p.end_due)break;await q('INSERT INTO rents(listing_id,student_id,due,amount) VALUES($1,$2,$3,$4) ON CONFLICT (listing_id,student_id,due) DO NOTHING',[p.listing_id,p.student_id,due,p.amount]);}}}
