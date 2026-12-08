import hosted from './hosted-public.json';
import React,{useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import c from './copy.json';
import {BrowserRouter,Routes,Route,Link} from 'react-router-dom';
import {AuditNew,AuditHistory,Gate,SignIn,useAuth,configured,event} from './Workspace.jsx';
import './style.css';
const asset=import.meta.env.BASE_URL;
const url=(import.meta.env.VITE_SUPABASE_URL||hosted.url)?.replace(/\/$/,'');
const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||hosted.publishableKey;
const ready=Boolean(url?.startsWith('https://') && key?.startsWith('sb_publishable_'));
const call='Get my free reconciliation';
const privacy='No spam, no sharing your email. One launch note.';
const success="You're in as a founding user. Download the export checklist to prepare for your free reconciliation when we launch.";
const rowsA=[['Tickets handled by AI','6,200'],['Marked resolved by AI','4,400 (71%)'],['AI software invoice','$4,620'],['Implied cost per resolution','$1.05']];
const rowsB=[['Customers who contacted again within 7 days of an “AI-resolved” close','912 (20.7% false resolution rate)',1],['Refunds processed on “AI-resolved” tickets within 7 days','167 refunds · $9,840',1],['Tickets reopened and finished by a human agent','388 (≈9 min each · $28/hr) = $1,630 in uncounted labor'],['Genuinely completed issues','3,488']];
const icons=['M5 3h12l3 3v15H5z m3 10 3 3 5-6','M4 12a8 8 0 1 1 3 6 m-3 1v-6h6','M6 3h12v18l-3-2-3 2-3-2-3 2z M9 8h6m-6 4h6','M12 12V7m0 5 3 2 M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20','M4 15v5h16v-5 M12 16V4 m-5 5 5-5 5 5','M12 3v17 m-5 0h10 M4 7h16 M6 7l-4 8h8zm12 0-4 8h8z'];
function Icon({i}){return <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[i]}/></svg>}
function Form({source,tier,onSuccess}) {
 const [state,set]=useState(''); const busy=useRef(false);
 async function submit(e){e.preventDefault(); if(!ready||busy.current)return; const form=e.currentTarget;const v=new FormData(form); if(v.get('company_website'))return; busy.current=true;set('pending');
 try{const r=await fetch(url+'/rest/v1/leads',{method:'POST',headers:{apikey:key,'Content-Type':'application/json',Prefer:'return=minimal'},body:JSON.stringify({email:String(v.get('email')).trim().toLowerCase(),source,pricing_tier:tier??null}),signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error();form.reset();set('success');onSuccess?.();}catch{set('error');}finally{busy.current=false;}}
 return <form className="capture" onSubmit={submit}>
 <div className="form-row"><label className="sr" htmlFor={'email-'+source}>Work email</label><input id={'email-'+source} name="email" type="email" placeholder="you@yourbrand.com" autoComplete="email" maxLength={254} required disabled={!ready||state==='pending'}/><button className="btn" disabled={!ready||state==='pending'}>{state==='pending'?'Submitting…':call}</button></div>
 <div className="trap" aria-hidden="true"><label>Leave blank<input name="company_website" tabIndex={-1} autoComplete="off"/></label></div>
 <p className="small">{privacy}</p>
 {!ready&&<p className="small" role="status">Preview only. Signups are not open yet.</p>}
 <div aria-live="polite">{state==='success'&&<p className="notice">{success} <a href={asset+'export-checklist.txt'} download>Download checklist</a></p>}{state==='error'&&<p className="notice" role="alert">We couldn’t save your signup. Please try again.</p>}</div>
 </form>
}
function Report({mini=false}){return <div className={mini?'paper':'report-grid'}>{mini?<><div className="paper-head">LEDGERLINE <span>ILLUSTRATIVE REPORT</span></div><hr/><small>CX FINANCIAL RECONCILIATION · 30 DAYS</small><p className="paper-title">AI support, reconciled.</p><div className="paper-columns"><article><h3>Vendor dashboard</h3><dl>{rowsA.map(([l,v])=><div key={l}><dt>{l}</dt><dd>{v}</dd></div>)}</dl></article><article><h3>Reconciled outcomes</h3><dl><div><dt>Repeat contacts</dt><dd className="discrepancy"><s>912</s></dd></div><div><dt>Refund exposure</dt><dd>$9,840</dd></div><div><dt>Human rework</dt><dd>$1,630</dd></div><div><dt>Completed issues</dt><dd>3,488</dd></div></dl></article></div><div className="paper-total"><span>TRUE COST / COMPLETED ISSUE</span><strong>$1.79</strong></div></>:<>
 <article className="card"><h3>What the vendor dashboard reported</h3><dl>{rowsA.map(([l,v])=><div key={l}><dt>{l}</dt><dd>{v}</dd></div>)}</dl></article>
 <article className="card"><h3>What the reconciliation found</h3><dl>{rowsB.map(([l,v,x])=><div key={l}><dt>{l}</dt><dd className={x?'discrepancy':''}>{v}</dd></div>)}<div className="total"><dt>True cost per genuinely completed issue</dt><dd>$1.79</dd></div></dl><p className="small">That’s about 70% above the dashboard number, before counting the $9,840 in refund exposure.</p></article></>}</div>}
function App(){
 const dlg=useRef(null);const [choice,choose]=useState('');
 function reserve(t){event('checkout_clicked');choose(t);dlg.current.showModal();}
 React.useEffect(()=>{const el=document.getElementById('pricing');if(!el||!configured||!window.IntersectionObserver)return;const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){event('pricing_viewed');observer.disconnect();}},{threshold:.25});observer.observe(el);return ()=>observer.disconnect();},[]);
 return <>
 <a href="#main" className="skip">Skip to content</a>
 <header><nav className="wrap nav" aria-label="Main"><a className="brand" href="#top"><img src={asset+'ledger.svg'} alt="" width="33" height="33"/>Ledgerline</a><div className="navlinks"><a href="#how">How it works</a><a href="#pricing">Pricing</a><a href="#faq">FAQ</a></div>{configured&&import.meta.env.VITE_GOOGLE_ENABLED==='true'?<Link className="btn" to="/app/">Get my free reconciliation</Link>:<a className="btn" href="#signup">Get my free reconciliation</a>}</nav></header>
 <main id="main">
 <section id="top" className="wrap hero"><div className="hero-copy"><p className="eyebrow">FINANCIAL RECONCILIATION FOR CX TEAMS</p><h1>{c.hero}</h1><p className="sub">{c.sub}</p><Form source="hero"/></div><div className="hero-visual" aria-label="Illustrative reconciliation report"><Report mini/></div></section>
 <section className="band"><div className="wrap narrow"><h2>{c.problem}</h2><ul className="pains">{c.pains.map(x=><li key={x}>{x}</li>)}</ul></div></section>
 <section id="how" className="wrap"><h2>{c.how}</h2><div className="grid steps">{c.steps.map(([t,d],i)=><article key={t}><span className="index">0{i+1}</span><h3>{t}</h3><p>{d}</p></article>)}</div></section>
 <section className="band" id="example"><div className="wrap"><p className="eyebrow">THE WORKED EXAMPLE</p><h2>What the report looks like.</h2><p>Here’s what one page of reconciliation looks like — this is the format your report arrives in.</p><p className="small caption">Illustrative 30-day reconciliation. Hypothetical apparel brand, 6,200 monthly tickets, Gorgias AI.</p><Report/><div className="example-form"><Form source="example"/></div></div></section>
 <section className="wrap"><h2>{c.benefits}</h2><div className="grid">{c.cards.map(([t,d],i)=><article className="card" key={t}><Icon i={i}/><h3>{t}</h3><p>{d}</p></article>)}</div></section>
 <section id="pricing" className="band"><div className="wrap"><h2>{c.pricing}</h2><p>Launch pricing. Reserve interest without payment.</p><div className="grid tiers">{c.tiers.map((t,i)=><article className={'card tier '+(i===1?'recommended':'')} key={t.name}>{i===1&&<span className="badge">Recommended</span>}<h3>{t.name}</h3><p className="price">{t.price}</p><ul>{t.items.map(x=><li key={x}>{x}</li>)}</ul><p className="small"><strong>Best for:</strong> {t.best}</p><button className={'btn '+(i===1?'':'secondary')} onClick={()=>reserve(t.name)}>{t.button}</button></article>)}</div></div></section>
 <section className="wrap narrow" id="faq"><h2>Frequently asked questions</h2>{c.faq.map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}</section>
 <section id="signup" className="band final"><div className="wrap"><h2>Get your first reconciliation free.</h2><p>{c.value}</p><p className="small">{c.risk}</p><Form source="final"/></div></section>
 </main><footer><div className="wrap"><a className="brand" href="#top"><img src={asset+'ledger.svg'} alt="" width="25" height="25"/>Ledgerline</a><span className="small">Founding-user preview · Not affiliated with the platforms named here.</span></div></footer>
 <dialog ref={dlg} aria-labelledby="reserve-title" onClick={e=>{if(e.target===dlg.current)dlg.current.close()}}><div><button className="close" aria-label="Close" onClick={()=>dlg.current.close()}>×</button><h2 id="reserve-title">Reserve your {choice} spot</h2><p>No card, no commitment.</p>{choice&&<Form key={choice} source="pricing" tier={choice}/>}</div></dialog>
 </>}
function RoutesRoot(){const auth=useAuth();return <Routes><Route path="/" element={<App/>}/><Route path="/sign-in" element={<SignIn auth={auth}/>}/><Route path="/app" element={<Gate auth={auth}/>}><Route index element={<AuditNew/>}/><Route path="history" element={<AuditHistory/>}/></Route><Route path="/admin" element={<Gate auth={auth} admin/>}/><Route path="*" element={<main className="wrap"><section><h1>Page not found</h1><Link to="/">Back to Ledgerline</Link></section></main>}/></Routes>;}
createRoot(document.getElementById('root')).render(<BrowserRouter basename={asset.replace(/\/$/,'')||'/'}><RoutesRoot/></BrowserRouter>);
