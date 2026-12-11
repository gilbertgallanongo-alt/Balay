import express from 'express';
import {mapUrl} from '../public/map-links.js';
import {q,pool} from './db.js';
import {mime} from './photos.js';
import {role} from './access.js';
import {text,num,integer,money,fail} from './validation.js';
import {geocode,distance} from './maps.js';
export function createListings({query:q, geocodeAddress:geocode, campusDistance:distance, createWithCover=insertWithCover}) {
const listings=express.Router();
const likePattern = value => `%${value.replace(/[!%_]/g, c => '!' + c)}%`;
listings.get('/', async (req, res) => {
  const s = String(req.query.search || '').slice(0, 100);
  const a = String(req.query.amenity || '').slice(0, 100);
  const max = req.query.max ? money(req.query.max) : 99999999;
  res.json(await q(`SELECT listings.*,
    (SELECT id FROM listing_photos WHERE listing_id=listings.id
     ORDER BY cover DESC,id LIMIT 1) AS cover_photo_id
    FROM listings WHERE archived=0
    AND (name LIKE ? ESCAPE '!' OR address LIKE ? ESCAPE '!')
    AND amenities LIKE ? ESCAPE '!' AND price<=?
    ORDER BY id DESC LIMIT 200`,
    [likePattern(s), likePattern(s), likePattern(a), max]));
});
listings.get('/mine',role('landlord'),async(req,res)=>res.json(await q('SELECT listings.*, (SELECT id FROM listing_photos WHERE listing_id=listings.id ORDER BY cover DESC,id LIMIT 1) AS cover_photo_id FROM listings WHERE landlord_id=? AND archived=0',[req.user.id])));
listings.get('/geocode',role('landlord'),async(req,res)=>res.json(await geocode(req.query.address)));
async function get(id){const [r]=await q('SELECT listings.*, (SELECT id FROM listing_photos WHERE listing_id=listings.id ORDER BY cover DESC,id LIMIT 1) AS cover_photo_id FROM listings WHERE id=? AND archived=0',[integer(id)]);if(!r)fail('Listing not found',404);return r;}
listings.get('/:id',async(req,res)=>res.json(await get(req.params.id)));
listings.get('/:id/distance',async(req,res)=>{const r=await get(req.params.id);res.json(await distance(r.lat,r.lon));});
function values(b){
 if(!b||typeof b!=='object')fail('Listing details required');
 const lat=b.lat===''||b.lat==null?null:num(b.lat,-90,90);
 const lon=b.lon===''||b.lon==null?null:num(b.lon,-180,180);
 if((lat===null)!==(lon===null))fail('Provide both latitude and longitude');
 const link=mapUrl(b.google_maps_url),embed=mapUrl(b.google_maps_embed,true);
 if((b.google_maps_url&&!link)||(b.google_maps_embed&&!embed))fail('Invalid Google Maps URL');
 return [text(b.name,120),text(b.address),money(b.price),text(b.amenities,500),text(b.description,4000),integer(b.available,0,10000),lat,lon,link||null,embed||null];
}
listings.post('/',role('landlord'),async(req,res)=>{const fields=values(req.body);const photo=req.body.cover_photo;if(!photo||typeof photo.data!=='string'||photo.data.length>6990508||! /^[A-Za-z0-9+/]+={0,2}$/.test(photo.data))fail('Please upload a cover photo before publishing your listing.');const data=Buffer.from(photo.data,'base64');const type=mime(data);if(!type||type!==photo.mime||data.length>5*1024*1024)fail('Choose a valid JPG, PNG or WebP cover photo (maximum 5 MB)');const result=await createWithCover(fields,req.user.id,{data,type,label:text(photo.label||'Cover photo',80)});res.status(201).json(result);});
listings.put('/:id',role('landlord'),async(req,res)=>{const r=await get(req.params.id);if(r.landlord_id!==req.user.id)fail('Access denied',403);await q('UPDATE listings SET name=?,address=?,price=?,amenities=?,description=?,available=?,lat=?,lon=?,google_maps_url=?,google_maps_embed=? WHERE id=? AND landlord_id=?',[...values(req.body),r.id,req.user.id]);res.json({id:r.id});});
listings.delete('/:id',role('landlord'),async(req,res)=>{const r=await get(req.params.id);if(r.landlord_id!==req.user.id)fail('Access denied',403);await q('UPDATE listings SET archived=1 WHERE id=? AND landlord_id=?',[r.id,req.user.id]);res.status(204).end();});
return listings;
}
async function insertWithCover(fields,owner,photo){const c=await pool.getConnection();try{await c.beginTransaction();const [r]=await c.execute('INSERT INTO listings(name,address,price,amenities,description,available,lat,lon,google_maps_url,google_maps_embed,landlord_id) VALUES(?,?,?,?,?,?,?,?,?,?,?)',[...fields,owner]);const [p]=await c.execute('INSERT INTO listing_photos(listing_id,mime,data,cover,label) VALUES(?,?,?,?,?)',[r.insertId,photo.type,photo.data,1,photo.label]);await c.commit();return {id:r.insertId,cover_photo_id:p.insertId};}catch(e){await c.rollback();throw e;}finally{c.release();}}
export const listings=createListings({query:q,geocodeAddress:geocode,campusDistance:distance});
