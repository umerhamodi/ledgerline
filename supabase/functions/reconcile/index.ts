import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { reconcile, ReconciliationInputError } from './core.mjs';

const limit = 5_500_000;
const origin = Deno.env.get('SITE_ORIGIN') || 'https://umerhamodi.github.io';
const common = { 'Cache-Control':'no-store', 'Access-Control-Allow-Origin':origin, 'Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods':'POST, OPTIONS', 'Vary':'Origin' };
const json = (status: number, value: unknown) => Response.json(value, {status,headers:common});
const MAX_ROWS_IN_REPORT = 1500;
async function bodyWithin(req: Request) {
 if (Number(req.headers.get('content-length') || 0) > limit || !req.body) throw new RangeError();
 const reader=req.body.getReader(); let bytes=0; const decoder=new TextDecoder('utf-8',{fatal:true}); let data='';
 for(;;) {
   const {done,value}=await reader.read(); if(done) break;
   bytes+=value.byteLength;
   if(bytes>limit) { await reader.cancel(); throw new RangeError(); }
   data+=decoder.decode(value,{stream:true});
 }
 return JSON.parse(data+decoder.decode());
}
Deno.serve(async (req) => {
 const requestOrigin=req.headers.get('origin');
 if(requestOrigin && requestOrigin!==origin) return json(403,{error:'Origin not allowed.'});
 if(req.method==='OPTIONS') return new Response(null,{status:204,headers:common});
 if(req.method!=='POST') return json(405,{error:'Use POST.'});
 if(!req.headers.get('content-type')?.startsWith('application/json')) return json(415,{error:'Use JSON.'});
 const token=req.headers.get('Authorization')?.match(/^Bearer ([^ ]+)$/i)?.[1];
 if(!token) return json(401,{error:'Sign in before running an audit.'});
 const dbUrl=Deno.env.get('SUPABASE_URL'), serviceKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 if(!dbUrl||!serviceKey) return json(503,{error:'Audit service is not configured.'});
 const admin=createClient(dbUrl,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error:authError}=await admin.auth.getUser(token);
 if(authError||!user) return json(401,{error:'Session expired. Sign in and retry.'});
 const {data:allowed,error:quotaError}=await admin.rpc('consume_audit_quota',{p_owner:user.id});
 if(quotaError) return json(503,{error:'Audit service unavailable. Try again shortly.'});
 if(!allowed) return json(429,{error:'You have reached the five-audit hourly limit. Try later.'});
 let input;
 try { input=await bodyWithin(req); } catch(error) {
   return json(error instanceof RangeError ? 413 : 400, {error:'Send valid UTF-8 JSON under 5.5 MB.'});
 }
 if (!input || !['ticketsCsv','refundsCsv','costsCsv','periodStart','periodEnd'].every(k=>typeof input[k]==='string')) return json(400,{error:'Supply three CSVs and both audit dates.'});
 const {ticketsCsv,refundsCsv,costsCsv,periodStart,periodEnd}=input;
 const dateOnly=/^\d{4}-\d{2}-\d{2}$/;
 if(!dateOnly.test(periodStart)||!dateOnly.test(periodEnd)||periodEnd<=periodStart) return json(422,{error:'Use a valid start date and an exclusive end date.'});
 let report;
 try { report=reconcile({ticketsCsv,refundsCsv,costsCsv,periodStart,periodEnd}); }
 catch (error) {
   if (error instanceof ReconciliationInputError) return json(422,{error:error.message});
   return json(500,{error:'The audit could not be generated. Retry or contact the workspace administrator.'});
 }
 const rawRows=Array.isArray(report.flaggedTickets)?report.flaggedTickets:[];
 if(rawRows.length>MAX_ROWS_IN_REPORT) report={...report,flaggedTickets:rawRows.slice(0,MAX_ROWS_IN_REPORT),flaggedTicketsShown:MAX_ROWS_IN_REPORT,flaggedTicketsTotal:rawRows.length};
 const {data,error}=await admin.from('audits').insert({owner_id:user.id,period_start:periodStart,period_end:periodEnd,schema_version:String(report.schemaVersion),report}).select('id,created_at,period_start,period_end,report').single();
 if(error) return json(503,{error:'The audit could not be saved. Retry without reselecting your files.'});
 return json(201,data);
});
