import hosted from './hosted-public.json';
import React,{useEffect,useState} from 'react';
import {Link,Navigate,Outlet,useLocation,useNavigate} from 'react-router-dom';
import {createClient} from '@supabase/supabase-js';
import LaunchHQ from './LaunchHQ.jsx';
const base=import.meta.env.BASE_URL;
const host=import.meta.env.VITE_SUPABASE_URL||hosted.url;
const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||hosted.publishableKey;
const googleReady=import.meta.env.VITE_GOOGLE_ENABLED==='true';
export const configured=Boolean(host?.startsWith('https://')&&key?.startsWith('sb_publishable_'));
export const client=configured?createClient(host,key,{auth:{flowType:'pkce',detectSessionInUrl:true}}):null;
export function event(kind){if(!client)return;void client.from('validation_events').insert({kind}).then(()=>{},()=>{});}
const pathFor=(p)=>new URL(base+p,location.origin).href;
export function useAuth(){
 const [state,set]=useState({loading:Boolean(client),user:null,error:''});
 useEffect(()=>{if(!client)return;let active=true;
 const {data:{subscription}}=client.auth.onAuthStateChange((_event,session)=>{if(active)set({loading:false,user:session?.user||null,error:''});});
 client.auth.getSession().then(({data,error})=>{if(active)set({loading:false,user:data?.session?.user||null,error:error?'Unable to verify sign-in. Reload and try again.':''});});
 return ()=>{active=false;subscription.unsubscribe();};},[]);return state;
}
function Shell({area,user,children,withTabs=false}){
 const [err,setErr]=useState('');const [pending,setPending]=useState(false); const nav=useNavigate(); const where=useLocation();
 async function signOut(){setPending(true);setErr('');try{const {error}=await client.auth.signOut();if(error)throw error;nav('/',{replace:true});}catch{setErr('Could not sign out. Try again.');}finally{setPending(false);}}
 return <div className="workspace"><header className="work-header"><div className="wrap work-bar"><Link className="brand" to="/"><img src={base+'ledger.svg'} width="30" height="30" alt=""/>Ledgerline</Link><span>{area}</span>{user&&<button className="text-button" disabled={pending} onClick={signOut}>{pending?'Signing out…':'Sign out'}</button>}</div></header>
 <main className="work-width" id="workspace-content">{withTabs&&<nav className="work-tabs" aria-label="Audit tools"><Link aria-current={where.pathname.replace(/\/$/,'')==='/app'?'page':undefined} to="/app/">New audit</Link><Link aria-current={where.pathname.replace(/\/$/,'')==='/app/history'?'page':undefined} to="/app/history/">Audit history</Link></nav>}{err&&<p className="notice" role="alert">{err}</p>}{children}</main></div>;
}
function SetupNotice(){return <div className="work-card"><h1>Workspace setup</h1><p>Google sign-in and the audit database are not connected on this deployment yet. No files or customer data can be submitted.</p><Link className="btn secondary" to="/">Back to Ledgerline</Link></div>}
export function Gate({auth,admin=false}) {
 if(!configured||!googleReady)return <Shell area="Preview"><SetupNotice/></Shell>;
 if(auth.loading)return <Shell area={admin?'Launch HQ':'Audit workspace'}><p role="status">Checking your session…</p></Shell>;
 if(auth.error)return <Shell area="Sign in"><p role="alert">{auth.error}</p></Shell>;
 if(!auth.user)return <Navigate to={admin?'/sign-in/?next=admin':'/sign-in/'} replace/>;
 return <Shell area={admin?'Launch HQ':'Audit workspace'} user={auth.user} withTabs={!admin}>{admin?<OwnerPanel user={auth.user}/>:<Outlet/>}</Shell>;
}
export function SignIn({auth}){
 const current=useLocation();
 const admin=new URLSearchParams(current.search).get('next')==='admin';
 const [sending,setSending]=useState(false);const [err,setErr]=useState('');
 if(auth.user)return <Navigate to={admin?'/admin/':'/app/'} replace/>;
 async function signIn(){setSending(true);setErr('');try{const {error}=await client.auth.signInWithOAuth({provider:'google',options:{redirectTo:pathFor(admin?'admin/':'app/')}});if(error)throw error;}catch{setErr('Google sign-in did not start. Try again or ask the workspace administrator to check configuration.');setSending(false);}}
 return <Shell area="Sign in">{configured&&googleReady?<section className="work-card"><h1>Sign in to Ledgerline</h1><p>Continue with Google to access your private {admin?'Launch HQ':'audit workspace'}.</p><button className="btn" onClick={signIn} disabled={sending||auth.loading}>{sending?'Opening Google…':'Continue with Google'}</button>{err&&<p className="notice" role="alert">{err}</p>}</section>:<SetupNotice/>}</Shell>;
}
function OwnerPanel({user}){
 const [status,set]=useState('loading');
 useEffect(()=>{let ok=true;client.from('launch_owner').select('owner_id').eq('owner_id',user.id).maybeSingle().then(({data,error})=>{if(ok)set(error?'error':data?'owner':'denied');},()=>{if(ok)set('error');});return()=>{ok=false;};},[user.id]);
 if(status==='loading')return <p role="status">Checking Launch HQ access…</p>;
 if(status!=='owner')return <div className="work-card"><h1>Private Launch HQ</h1><p role={status==='error'?'alert':undefined}>{status==='error'?'Could not verify your access. Reload and try again.':'This Google account is not the assigned Ledgerline owner. No lead data has been loaded.'}</p><Link to="/app/">Back to audit workspace</Link></div>;
 return <LaunchHQ client={client} user={user}/>;
}
const templates={
 tickets:['Helpdesk tickets','ticket_id,customer_id,issue_key,order_id,closed_at,ai_resolved,reopened_at,human_minutes,opened_at'],
 refunds:['Shopify refunds','refund_id,order_id,refunded_at,amount'],
 costs:['Invoice and labor','ai_invoice_amount,hourly_rate,currency,tickets_observed_through,refunds_observed_through']
};
function downloadHeader(kind){const url=URL.createObjectURL(new Blob([templates[kind][1]+'\n'],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=kind+'-template.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
export function AuditNew(){
 const [status,set]=useState({busy:false,error:'',audit:null});
 async function run(e){e.preventDefault();const form=new FormData(e.currentTarget);const parts=['tickets','refunds','costs'];const files=parts.map(k=>form.get(k));set({busy:true,error:'',audit:null});
 try{
   if(files.some(f=>!(f instanceof File)||!f.size||!f.name.toLowerCase().endsWith('.csv'))) throw Error('Select three non-empty .csv files.');
   if(files.reduce((n,f)=>n+f.size,0)>4_000_000) throw Error('The three CSVs must total less than 4 MB.');
   const periodStart=String(form.get('periodStart')),periodEnd=String(form.get('periodEnd'));
   if(periodEnd<=periodStart)throw Error('The exclusive end date must be after the start date.');
   const [ticketsCsv,refundsCsv,costsCsv]=await Promise.all(files.map(f=>f.text()));
   const {data:{session}}=await client.auth.getSession();
   if(!session?.access_token)throw Error('Session expired. Sign in again to run the audit.');
   const response=await fetch(host.replace(/\/$/,'')+'/functions/v1/reconcile',{method:'POST',headers:{'content-type':'application/json',apikey:key,Authorization:'Bearer '+session.access_token},body:JSON.stringify({ticketsCsv,refundsCsv,costsCsv,periodStart,periodEnd}),signal:AbortSignal.timeout(25_000)});
   const value=await response.json().catch(()=>null);
   if(!response.ok||!value?.report)throw Error(value?.error||'No audit was returned. Check your connection and retry.');
   set({busy:false,error:'',audit:value});
 }catch(err){set({busy:false,error:err.name==='TimeoutError'?'The audit timed out. Check Audit history before retrying.':err.message,audit:null});}}
 return <div className="work-stack"><div><p className="eyebrow">RECONCILIATION WORKSPACE</p><h1>Run a new audit</h1><p>Use redacted exports. Prepare stable pseudonymous IDs, ISO timestamps and seven days of follow-up. Raw CSVs are processed in memory and not stored by the audit service.</p></div><form className="work-card work-stack no-print" onSubmit={run}>
 <div className="work-grid"><label>Start date<input type="date" name="periodStart" required/></label><label>End date <small>(exclusive)</small><input type="date" name="periodEnd" required/></label></div>
 {Object.entries(templates).map(([k,[label,cols]])=><div className="import-row" key={k}><label>{label}<input type="file" accept=".csv,text/csv" name={k} required/></label><button type="button" className="text-button" onClick={()=>downloadHeader(k)}>Download CSV header</button><p className="small columns">{cols.replaceAll(',',', ')}</p></div>)}
 <p className="small">Use one currency per audit. Enter export coverage dates in the cost file. Replace raw personal identifiers before upload.</p>
 <div><button className="btn" disabled={status.busy}>{status.busy?'Running reconciliation…':'Run and save audit'}</button>{status.error&&<p className="notice" role="alert">{status.error}</p>}</div>
 </form>{status.audit&&<AuditReport entry={status.audit}/>}</div>;
}
const asMoney=(n,currency)=>Number.isFinite(n)?new Intl.NumberFormat('en',{style:'currency',currency:/^[A-Z]{3}$/.test(currency||'')?currency:'USD'}).format(n/100):'Not available';
const asRate=(n)=>Number.isFinite(n)?(n*100).toFixed(1)+'%':'Not available';
function AuditReport({entry,baseline}){
 const r=entry.report||{},m=r.metrics||{},currency=m.currency||r.currency||r.period?.currency;
 const coverageComplete=r.coverage?.complete === true;
 const notes=Array.isArray(r.methodology)?r.methodology:Object.entries(r.methodology||{}).map(([k,v])=>k+': '+(typeof v==='string'?v:JSON.stringify(v)));
 const delta=m.costPerGenuineCompletionCents-baseline?.report?.metrics?.costPerGenuineCompletionCents;
 return <div className="work-stack"><article className="work-card audit-report" id="audit-print"><p className="eyebrow">LEDGERLINE · EXECUTIVE REPORT</p><h2>AI support economics</h2><p>{entry.period_start} to {entry.period_end} (end date excluded)</p>
 {!coverageComplete&&<p className="notice">Check export coverage before relying on this figure. A cohort without a verified seven-day follow-up is provisional.</p>}
 <dl className="audit-metrics">{[['AI invoice',asMoney(m.aiInvoiceCents,currency)],['Human rework labor',asMoney(m.humanReworkCents,currency)],['Refund exposure (separate)',asMoney(m.refundExposureCents,currency)],['AI-marked resolved',m.aiResolved??'Not available'],['Genuine completions',m.genuineCompletions??'Not available'],['Repeat contacts',m.repeatContacts??'Not available'],['False-resolution rate',asRate(m.falseResolutionRate)],['True cost per completion',asMoney(m.costPerGenuineCompletionCents,currency)]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
 {baseline&&Number.isFinite(delta)&&<p>Cost per completion change vs. {baseline.period_start}: <strong>{asMoney(delta,currency)}</strong>.</p>}
 <p className="small">The reported cost excludes refund exposure. Association does not establish that AI caused a refund.</p>
 <button className="btn secondary no-print" onClick={()=>window.print()}>Print / save PDF</button></article>
 <details className="work-card no-print"><summary>Method and export coverage</summary>{notes.length>0&&<ul>{notes.map((x,i)=><li key={i}>{typeof x==='string'?x:JSON.stringify(x)}</li>)}</ul>}<pre>{JSON.stringify({coverage:r.coverage,quality:r.quality},null,2)}</pre></details>
 <details className="work-card no-print"><summary>Flagged tickets ({r.flaggedTicketsTotal??r.flaggedTickets?.length??0})</summary>
 {r.flaggedTicketsTotal>r.flaggedTicketsShown&&<p>First {r.flaggedTicketsShown} displayed. Aggregate metrics include all matches.</p>}
 {r.flaggedTickets?.length?<div className="audit-table"><table><thead><tr><th scope="col">Ticket</th><th scope="col">Order</th><th scope="col">Evidence</th></tr></thead><tbody>{r.flaggedTickets.map((t,i)=><tr key={i}><td>{t.ticketId??t.ticket_id??'—'}</td><td>{t.orderId??t.order_id??'—'}</td><td>{Array.isArray(t.flags)?t.flags.join(', '):JSON.stringify(t.flags??t.reasons??t)}</td></tr>)}</tbody></table></div>:<p>No flagged ticket rows in this result.</p>}</details></div>;
}
export function AuditHistory(){
 const [state,set]=useState({loading:true,items:[],error:''});const [selected,select]=useState('');const [confirming,confirm]=useState(false);
 useEffect(()=>{let active=true;client.from('audits').select('id,created_at,period_start,period_end,report').order('created_at',{ascending:false}).limit(20).then(({data,error})=>{if(active){set({loading:false,items:data??[],error:error?'Could not load your audits. Reload and try again.':''});select(data?.[0]?.id||'');}},()=>{if(active)set({loading:false,items:[],error:'Could not load your audit history.'});});return()=>{active=false;};},[]);
 const entry=state.items.find(x=>x.id===selected);const currency=x=>x?.report?.metrics?.currency??x?.report?.currency??x?.report?.period?.currency;
 const baseline=entry&&currency(entry)&&state.items.find(x=>x.id!==entry.id&&x.period_end<=entry.period_start&&currency(x)===currency(entry)&&x.report?.schemaVersion===entry.report?.schemaVersion);
 async function drop(){if(!entry)return;const {error}=await client.from('audits').delete().eq('id',entry.id);if(error){set({...state,error:'Deletion failed. Retry.'});return;}const items=state.items.filter(x=>x.id!==entry.id);set({items,loading:false,error:''});select(items[0]?.id||'');confirm(false);}
 return <div className="work-stack"><h1 className="no-print">Audit history</h1>{state.loading&&<p role="status">Loading saved audits…</p>}{state.error&&<p className="notice" role="alert">{state.error}</p>}
 {!state.loading&&!state.error&&!state.items.length&&<div className="work-card"><h2>No saved audits</h2><p>Your results appear here after a successful run.</p><Link className="btn" to="/app/">Run your first audit</Link></div>}
 {entry&&<><div className="work-card no-print"><label>Saved audit<select value={selected} onChange={e=>{select(e.target.value);confirm(false)}}>{state.items.map(i=><option value={i.id} key={i.id}>{i.period_start} to {i.period_end} · {new Date(i.created_at).toLocaleDateString()}</option>)}</select></label>{confirming?<p>Delete this saved result? <button className="text-button" onClick={drop}>Yes, delete</button> <button className="text-button" onClick={()=>confirm(false)}>Cancel</button></p>:<button className="text-button" onClick={()=>confirm(true)}>Delete saved result</button>}</div><AuditReport entry={entry} baseline={baseline}/></>}
 </div>;
}
