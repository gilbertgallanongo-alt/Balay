import express from 'express';
import {q} from './db.js';
import {role} from './auth.js';
import {text,integer,money,date,fail} from './validation.js';
export const inquiries=express.Router();
inquiries.get('/inquiries',role(),async(req,res)=>{const col=req.user.role==='student'?'i.student_id':'l.landlord_id';res.json(await q(`SELECT i.*,l.name,u.name AS student FROM inquiries i JOIN listings l ON l.id=i.listing_id JOIN users u ON u.id=i.student_id WHERE ${col}=? ORDER BY i.id DESC`,[req.user.id]));});
inquiries.post('/inquiries',role('student'),async(req,res)=>{const r=await q('INSERT INTO inquiries(listing_id,student_id,message) SELECT id,?,? FROM listings WHERE id=? AND archived=0',[req.user.id,text(req.body.message,2000),integer(req.body.listing_id)]);if(!r.affectedRows)fail('Listing not found',404);res.status(201).json({id:r.insertId});});
inquiries.put('/inquiries/:id',role('landlord'),async(req,res)=>{const r=await q('UPDATE inquiries i JOIN listings l ON l.id=i.listing_id SET i.reply=? WHERE i.id=? AND l.landlord_id=?',[text(req.body.reply,2000),integer(req.params.id),req.user.id]);if(!r.affectedRows)fail('Inquiry not found',404);res.json({message:'Reply saved'});});
