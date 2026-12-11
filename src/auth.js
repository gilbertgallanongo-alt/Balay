import express from 'express';
import bcrypt from 'bcryptjs';
import {randomBytes,createHash} from 'node:crypto';
import {q} from './db.js';
import {fail,text} from './validation.js';
export const auth=express.Router();
const hash=t=>createHash('sha256').update(t).digest('hex');
export async function identity(req,res,next){
 const token=req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
 if(token){req.token=hash(token);[req.user]=await q('SELECT u.id,u.name,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=$1 AND s.expires>CURRENT_TIMESTAMP',[req.token]);}next();
}
export const role=(...roles)=>(req,res,next)=>{if(!req.user)fail('Sign in required',401);if(roles.length&&!roles.includes(req.user.role))fail('Access denied',403);next();};
auth.post('/register',async(req,res)=>{const {name,email,password,role:r}=req.body||{};
 if(!['student','landlord'].includes(r))fail('Invalid role');
 const e=text(email,190).toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))fail('Invalid email');
 if(typeof password!=='string'||password.length<8||Buffer.byteLength(password)>72)fail('Password must be 8 to 72 bytes');
 await q('INSERT INTO users(name,email,password,role) VALUES($1,$2,$3,$4)',[text(name,100),e,await bcrypt.hash(password,12),r]);res.status(201).json({message:'Account created'});});
auth.post('/login',async(req,res)=>{const {email,password}=req.body||{};
 const normalizedEmail=typeof email==='string'?email.trim():'';
 if(!normalizedEmail||normalizedEmail.length>190||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)||typeof password!=='string'||!password||Buffer.byteLength(password)>72)fail('Invalid credentials',401);
 const [u]=await q('SELECT * FROM users WHERE email=$1',[normalizedEmail.toLowerCase()]);
 if(!u||!await bcrypt.compare(password,u.password))fail('Invalid credentials',401);
 const token=randomBytes(32).toString('hex');await q('INSERT INTO sessions(token,user_id,expires) VALUES($1,$2,CURRENT_TIMESTAMP + INTERVAL \'12 hours\')',[hash(token),u.id]);res.json({token});});
auth.get('/me',(req,res)=>res.json(req.user||null));
auth.post('/logout',role(),async(req,res)=>{await q('DELETE FROM sessions WHERE token=$1',[req.token]);res.json({message:'Signed out'});});
