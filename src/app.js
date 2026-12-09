import express from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { getCandidate, getRegistration, getThresholds, leaderboard, rankFor, registerCandidate, updateRegistration } from './queries.js';

const categories = ['GEN','EWS','SEBC','SC','ST'];
const registrationSchema = z.object({ seatNumber: z.string().trim().min(1).max(80), category: z.enum(categories), gender: z.enum(['Male','Female']) });
const seatSchema = z.string().trim().min(1).max(80);
const parseSeat = value => { const result = seatSchema.safeParse(value); if (!result.success) { const e = new Error('Invalid seat number'); e.status = 400; throw e; } return result.data; };
const notFound = () => { const e = new Error('Seat number not found'); e.status = 404; return e; };

export function createApp(pool, env = process.env) {
  const app = express();
  const allowedOrigin = env.CORS_ORIGIN || '*';
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Admin-Secret');
    if (req.method === 'OPTIONS') return res.status(204).end();
    next();
  });
  app.use(express.json({ limit: '20kb' })); app.use(rateLimit({ windowMs: Number(env.RATE_LIMIT_WINDOW_MS || 60000), limit: Number(env.RATE_LIMIT_MAX || 120), standardHeaders: 'draft-7', legacyHeaders: false }));
  app.get('/api/health', async (_req,res) => { try { await pool.query('SELECT 1'); res.json({ status:'ok' }); } catch { res.status(503).json({ status:'unavailable' }); } });
  app.post('/api/candidates/verify', async (req,res,next) => { try { const seat = parseSeat(req.body?.seatNumber); const candidate=await getCandidate(pool,seat); if (!candidate) throw notFound(); res.json({ officialMarks: candidate, categoryAndGender: 'not provided by official PDF; self-declared at registration' }); } catch(e) { next(e); } });
  app.post('/api/candidates/register', async (req,res,next) => { try { const input=registrationSchema.parse(req.body); const candidate=await getCandidate(pool,input.seatNumber); if (!candidate) throw notFound(); if (await getRegistration(pool,candidate.id)) { const e=new Error('Candidate is already registered; public changes are not allowed'); e.status=409; throw e; } const registration=await registerCandidate(pool,candidate.id,input.category,input.gender); res.status(201).json({ candidate: candidate.seat_number, officialMarks: candidate, registration, ranks: await rankFor(pool,candidate,registration) }); } catch(e) { next(e); } });
  app.get('/api/candidates/:seatNumber', async (req,res,next) => { try { const candidate=await getCandidate(pool,parseSeat(req.params.seatNumber)); if(!candidate) throw notFound(); res.json({ officialMarks:candidate, registration:await getRegistration(pool,candidate.id) }); } catch(e){next(e);} });
  app.get('/api/candidates/:seatNumber/rank', async (req,res,next) => { try { const candidate=await getCandidate(pool,parseSeat(req.params.seatNumber)); if(!candidate) throw notFound(); const registration=await getRegistration(pool,candidate.id); res.json({ officialMarks:candidate, ranks:await rankFor(pool,candidate,registration), rankBasis: registration ? 'estimated from registered candidates for category scopes; overall is calculated from complete imported PDF' : 'overall only; category ranks require registration' }); } catch(e){next(e);} });
  app.get('/api/leaderboard', async (req,res,next) => { try { const category=req.query.category; const gender=req.query.gender; if(category && !categories.includes(category)) throw Object.assign(new Error('Invalid category'),{status:400}); if(gender && !['Male','Female'].includes(gender)) throw Object.assign(new Error('Invalid gender'),{status:400}); const page=Math.max(1,Number(req.query.page||1)); const limit=Math.min(100,Math.max(1,Number(req.query.limit||20))); if(!Number.isInteger(page)||!Number.isInteger(limit)) throw Object.assign(new Error('Invalid page or limit'),{status:400}); res.json(await leaderboard(pool,{category,gender,qualifiedOnly:req.query.qualifiedOnly==='true',page,limit,thresholds:await getThresholds(pool)})); } catch(e){next(e);} });
  app.get('/api/statistics', async (req,res,next) => { try { const category=req.query.category; const gender=req.query.gender; const result=await leaderboard(pool,{category,gender,qualifiedOnly:false,page:1,limit:1,thresholds:await getThresholds(pool)}); const q=await leaderboard(pool,{category,gender,qualifiedOnly:true,page:1,limit:1,thresholds:await getThresholds(pool)}); res.json({ ...result, qualifiedCount:q.total, thresholds:await getThresholds(pool), marksAre:'official PDF marks; category/gender scope is self-declared unless present in source' }); } catch(e){next(e);} });
  app.patch('/api/admin/candidates/:seatNumber/registration', async(req,res,next)=>{ try { if(req.get('x-admin-secret')!==env.ADMIN_SECRET) throw Object.assign(new Error('Admin secret required'),{status:401}); const input=registrationSchema.pick({category:true,gender:true}).parse(req.body); const candidate=await getCandidate(pool,parseSeat(req.params.seatNumber)); if(!candidate) throw notFound(); const updated=await updateRegistration(pool,candidate.id,input.category,input.gender); if(!updated) throw Object.assign(new Error('Registration not found'),{status:404}); res.json({updated}); }catch(e){next(e);} });
  app.put('/api/admin/settings/thresholds', async(req,res,next)=>{ try { if(req.get('x-admin-secret')!==env.ADMIN_SECRET) throw Object.assign(new Error('Admin secret required'),{status:401}); const body=z.object({partAMin:z.number(),partBMin:z.number()}).parse(req.body); await pool.query("INSERT INTO app_settings(key,value) VALUES ('part_a_min',$1),('part_b_min',$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value",[String(body.partAMin),String(body.partBMin)]); res.json({thresholds:await getThresholds(pool)}); }catch(e){next(e);} });
  app.use((err,_req,res,_next)=>{ const status=err.name==='ZodError'?400:(err.status||500); res.status(status).json({error:err.message||'Internal server error'}); });
  return app;
}
