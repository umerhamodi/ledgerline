import React, {useCallback, useEffect, useState} from 'react';
import {launchEmails, launchPosts} from './launchMaterials.js';

const checklist = [
  ['page-live', 'Verify the public page and test signup'],
  ['reddit-shared', 'Share in the first community'],
  ['linkedin-shared', 'Share on LinkedIn'],
  ['support-shared', 'Share in the third community'],
  ['dms-sent', 'Send individual, relevant DMs'],
  ['hundred-visitors', 'Reach 100 visitors'],
  ['read-verdict', 'Review the validation verdict'],
];
const defaultSettings = {checked:[], visitors:0, live_url:''};
const sources = {hero:'Hero form', example:'Worked example', final:'Final CTA', pricing:'Pricing'};
const maxVisitors = 2147483647;
const day = 86_400_000;
const formatTime = new Intl.DateTimeFormat(undefined, {dateStyle:'medium', timeStyle:'short'});
const formatDay = new Intl.DateTimeFormat(undefined, {month:'short', day:'numeric', timeZone:'UTC'});
const formatInt = new Intl.NumberFormat();
const css = `
.hq-root{width:min(100%,800px);min-width:0;margin-inline:auto}
.hq-root .hq-area{padding:0;margin:0;display:grid;gap:var(--s16,16px)}
.hq-root .hq-area h2,.hq-root .hq-area p,.hq-root .hq-copy p,.hq-root .hq-copy h3{margin:0}
.hq-root .hq-stack{display:grid;gap:var(--s16,16px);min-width:0}
.hq-root .hq-top{display:flex;align-items:flex-start;justify-content:space-between;gap:var(--s16,16px);flex-wrap:wrap}
.hq-root .hq-neutral{background:var(--surface);border-color:var(--border);color:var(--ink)}
.hq-root .hq-totals{font-family:var(--mono);font-weight:500}
.hq-root .hq-days,.hq-root .hq-feed,.hq-root .hq-checks{list-style:none;margin:0;padding:0}
.hq-root .hq-days{display:grid;grid-template-columns:repeat(auto-fit,minmax(70px,1fr));gap:var(--s8,8px);font-variant-numeric:tabular-nums}
.hq-root .hq-days li{padding-block:var(--s4,4px);border-bottom:1px solid var(--border)}
.hq-root .hq-days strong,.hq-root .hq-lead-time,.hq-root .hq-lead-source{display:block}
.hq-root .hq-feed li{padding-block:var(--s8,8px);border-top:1px solid var(--border);overflow-wrap:anywhere}
.hq-root .hq-fields label{display:block;margin:0 0 var(--s8,8px);font-weight:600}
.hq-root .hq-fields input:not([type=checkbox]){width:100%;min-height:44px;padding:var(--s8,8px);font:var(--base);color:var(--ink);border:1px solid var(--border);border-radius:var(--radius);background:var(--surface)}
.hq-root .hq-fields input[aria-invalid=true]{outline:1px solid var(--ink);outline-offset:1px}
.hq-root .hq-field-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:var(--s8,8px)}
.hq-root .hq-checks label{display:flex;gap:var(--s8,8px);align-items:center;min-height:44px;cursor:pointer}
.hq-root .hq-checks input[type=checkbox]{margin:0;width:18px;height:18px;accent-color:var(--ink);flex:none}
.hq-root .hq-copy{min-width:0;display:grid;gap:var(--s16,16px)}
.hq-root .hq-copy .btn{justify-self:start}
.hq-root .hq-copy .hq-caption{text-transform:uppercase;letter-spacing:.07em;font-size:.7rem;color:var(--muted)}
.hq-root .hq-prose{max-width:75ch;white-space:pre-wrap;line-height:1.6;overflow-wrap:anywhere}
.hq-root .hq-verdict{color:var(--green);font-weight:700}
@media(hover:hover){.hq-root .hq-neutral:hover{background:var(--bg);border-color:var(--muted)}}
@media(max-width:480px){.hq-root .hq-field-row{grid-template-columns:minmax(0,1fr)}.hq-root .hq-neutral{min-width:44px}}
`;

function verifyUrl(value){
  const s = value.trim();
  if (!s || s.length > 500 || /\s/.test(s)) return '';
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' || u.username || u.password) return '';
    return u.href;
  } catch {return '';}
}
function listingDays(now = Date.now()){
  const d = new Date(now);
  const today = Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate());
  return Array.from({length:7},(_, i)=>({
    start:new Date(today-(6-i)*day).toISOString(),
    end:new Date(today-(5-i)*day).toISOString(),
  }));
}

function CopyCard({caption, body, enabled=true}){
  const [copy,setCopy] = useState('');
  useEffect(() => setCopy(''),[body]);
  const onCopy = async () => {
    if (!enabled) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(body);
      setCopy('Copied');
    } catch {
      setCopy('Clipboard unavailable. Select the text and copy it manually.');
    }
  };
  return <article className="work-card hq-copy">
    <p className="small hq-caption">{caption}</p>
    <p className="hq-prose">{body}</p>
    <button type="button" className="btn" onClick={onCopy} disabled={!enabled} aria-label={'Copy '+caption}>{copy==='Copied'?'Copied':'Copy'}</button>
    {copy && <span role="status" className="small">{copy}</span>}
  </article>;
}

export default function LaunchHQ({client,user}){
  return <OwnerHQ key={user?.id || 'signed-out'} client={client} user={user}/>;
}

function OwnerHQ({client,user}){
  const owner = user?.id;
  const [feed,setFeed] = useState({phase:'loading',latest:[],total:null,days:[],error:''});
  const [saved,setSaved] = useState(defaultSettings);
  const [phase,setPhase] = useState('loading');
  const [urlInput,setUrlInput] = useState('');
  const [visitorsInput,setVisitorsInput] = useState('');
  const [checked,setChecked] = useState([]);
  const [saving,setSaving] = useState('');
  const [message,setMessage] = useState({});

  const reloadSettings = useCallback(async()=>{
    if (!client || !owner) return;
    setPhase('loading');
    try {
      const {data,error} = await client.from('launch_settings').select('checked,visitors,live_url').eq('owner_id',owner).maybeSingle();
      if (error) throw error;
      const next = data || defaultSettings;
      setSaved(next);
      setChecked(Array.isArray(next.checked) ? next.checked.filter(x => checklist.some(([id]) => id===x)) : []);
      setVisitorsInput(Number.isSafeInteger(next.visitors) && next.visitors>0 ? String(next.visitors) : '');
      setUrlInput(verifyUrl(next.live_url || ''));
      setPhase('ready');
    } catch {setPhase('error');}
  },[client,owner]);

  const fetchFeed = useCallback(async(signal, manual=false)=>{
    if (!client || !owner || signal?.aborted) return;
    if (manual) setFeed(x=>({...x,phase:'loading',error:''}));
    const days = listingDays();
    const run = q=>signal ? q.abortSignal(signal) : q;
    const countLeads = () => client.from('leads').select('created_at',{count:'exact',head:true});
    try {
      const [latest,total,...counts] = await Promise.all([
        run(client.from('leads').select('email,created_at,source,pricing_tier').order('created_at',{ascending:false}).limit(25)),
        run(countLeads()),
        ...days.map(d=>run(countLeads().gte('created_at',d.start).lt('created_at',d.end))),
      ]);
      if (signal?.aborted) return;
      if (latest.error || total.error || counts.some(x=>x.error) || total.count===null || counts.some(x=>x.count===null)) throw new Error('Feed unavailable');
      setFeed({phase:'ready',latest:latest.data || [],total:total.count,days:days.map((d,i)=>({...d,count:counts[i].count})),error:''});
    } catch {
      if (!signal?.aborted) setFeed(x=>({...x,phase:'error',error:'Unable to refresh signups. Check access or your connection, then try again.'}));
    }
  },[client,owner]);

  useEffect(()=>{reloadSettings();},[reloadSettings]);
  useEffect(()=>{
    if (!client || !owner) return;
    const controller = new AbortController();
    fetchFeed(controller.signal,true);
    const timer=window.setInterval(()=>{
      if(document.visibilityState==='visible')fetchFeed(controller.signal);
    },45000);
    return()=>{controller.abort();window.clearInterval(timer);};
  },[client,owner,fetchFeed]);

  async function save(kind, patch){
    if (phase!=='ready' || saving) return;
    setSaving(kind);
    setMessage(old=>({...old,[kind]:null}));
    try {
      const {error}=await client.from('launch_settings').upsert({owner_id:owner,...patch},{onConflict:'owner_id'});
      if(error) throw error;
      setSaved(old=>({...old,...patch}));
      setMessage(old=>({...old,[kind]:{text:'Saved.'}}));
    } catch{
      setMessage(old=>({...old,[kind]:{error:true,text:'Unable to save these settings. Check access or your connection and try again.'}}));
    } finally{setSaving('');}
  }
  const announce = kind => message[kind] && <p className="small" role={message[kind].error?'alert':'status'}>{message[kind].text}</p>;
  const submitUrl = e=>{
    e.preventDefault();
    const live_url=verifyUrl(urlInput);
    if (!live_url) {
      setMessage(old=>({...old,url:{error:true,text:'Enter a valid HTTPS address, for example https://example.com/ledgerline/.'}}));
      return;
    }
    return save('url',{live_url});
  };
  const submitVisitors = e=>{
    e.preventDefault();
    const visitors=Number(visitorsInput);
    if(!/^\d+$/.test(visitorsInput)||!Number.isSafeInteger(visitors)||visitors<1||visitors>maxVisitors){
      setMessage(old=>({...old,visitors:{error:true,text:'Enter a whole number of visitors greater than zero.'}}));
      return;
    }
    return save('visitors',{visitors});
  };

  if (!client || !owner) return <p className="notice" role="alert">Launch HQ requires an owner account. Sign in with the account authorized for this project.</p>;
  const link=verifyUrl(saved.live_url || '');
  const copyBase=link ? new URL(link) : null;
  if (copyBase) {copyBase.search=''; copyBase.hash=''; if(!copyBase.pathname.endsWith('/')) copyBase.pathname+='/';}
  const checklistLink=copyBase ? new URL('export-checklist.txt',copyBase).href : '';
  const n=Number.isSafeInteger(saved.visitors) ? saved.visitors : 0;
  const rate = n>0 && feed.phase==='ready' && feed.total<=n ? feed.total/n : null;
  const verdict = rate===null ? '' : rate>=.10 ? 'Real interest. Build the full product.' : rate>=.03 ? 'There’s a pulse but the pitch is off. Change the headline or the offer and share again.' : 'Let this one go and grab the next idea. That’s the system working.';
  const controlsDisabled = phase!=='ready' || Boolean(saving);

  return <div className="hq-root work-stack">
    <style>{css}</style>
    <div>
      <h1>Launch HQ</h1>
      <p className="small">Owner only. Review signups and prepare launch materials. Nothing is sent from this dashboard.</p>
    </div>

    <section aria-labelledby="hq-signups" className="hq-area">
      <div className="hq-top">
        <div><h2 id="hq-signups">Signups</h2><p className="small">Newest first. Refreshes every 45 seconds while open.</p></div>
        <button type="button" className="btn hq-neutral" disabled={feed.phase==='loading'} onClick={()=>fetchFeed(undefined,true)}>Refresh</button>
      </div>
      {feed.phase==='loading' && <p className="notice" role="status">Loading signup records…</p>}
      {feed.error && <p className="notice" role="alert">{feed.error}</p>}
      {feed.total!==null && <>
        <p className="hq-totals">{formatInt.format(feed.total)} signups{feed.phase==='error'?' (last loaded)':''}</p>
        <p className="small">Signups per day · last seven calendar days (UTC)</p>
        <ol className="hq-days" aria-label="Signups per day">{feed.days.map(d=><li key={d.start}><time className="small" dateTime={d.start.slice(0,10)}>{formatDay.format(new Date(d.start))}</time><strong>{formatInt.format(d.count)}</strong></li>)}</ol>
        {feed.latest.length>0 ? <><p className="small">Latest {feed.latest.length} {feed.latest.length===1?'record':'records'} · timestamps shown in your local timezone</p><ul className="hq-feed">{feed.latest.map((r,i)=><li key={r.created_at+'-'+i}><strong>{r.email}</strong><time className="small hq-lead-time" dateTime={r.created_at}>{formatTime.format(new Date(r.created_at))}</time><span className="small hq-lead-source">{sources[r.source] || 'Unknown source'}{r.pricing_tier ? ' · '+r.pricing_tier : ''}</span></li>)}</ul></> : feed.phase==='ready' && <p className="notice">No signups yet. Run a controlled test signup once the public form is connected.</p>}
      </>}
    </section>

    <section aria-labelledby="hq-kit" className="hq-area">
      <h2 id="hq-kit">Launch kit</h2>
      {phase==='loading' && <p className="notice" role="status">Loading saved launch settings…</p>}
      {phase==='error' && <div className="notice"><p role="alert">Unable to load launch settings. Editing is paused so saved settings can’t be overwritten.</p><button type="button" className="btn hq-neutral" onClick={reloadSettings}>Retry settings</button></div>}
      <form className="hq-fields hq-stack" onSubmit={submitUrl}>
        <div><label htmlFor="hq-url">Your live URL</label><div className="hq-field-row"><input id="hq-url" type="url" className="hq-input" placeholder="https://example.com/ledgerline/" value={urlInput} onChange={e=>setUrlInput(e.target.value)} required maxLength={500} disabled={controlsDisabled} aria-invalid={Boolean(message.url?.error)}/><button disabled={controlsDisabled} className="btn hq-neutral">{saving==='url'?'Saving…':'Save URL'}</button></div></div>
        {announce('url')}
      </form>
      {!link && <p className="small">Save the public URL to fill the link in every post.</p>}
      <div className="hq-stack">{launchPosts.map(p=><CopyCard key={p.id} caption={p.caption} body={p.body.replaceAll('[YOUR LINK]', link || '[YOUR LINK]')} enabled={Boolean(link)}/>)}</div>
    </section>

    <section aria-labelledby="hq-emails" className="hq-area">
      <h2 id="hq-emails">Welcome emails</h2>
      <p className="small">Drafts only. Check what recipients opted into before sending, especially the day 2 and day 5 follow-ups.</p>
      <div className="hq-stack">{launchEmails.map(e=><CopyCard key={e.id} caption={e.caption} body={'Subject options:\n'+e.subjects.map((s,i)=>(i+1)+'. '+s).join('\n')+'\n\n'+e.body.replaceAll('[CHECKLIST LINK]',checklistLink || '[CHECKLIST LINK]')} enabled={e.id!=='welcome'||Boolean(checklistLink)}/>)}</div>
    </section>

    <section aria-labelledby="hq-checklist" className="hq-area">
      <h2 id="hq-checklist">Checklist</h2>
      <form className="hq-fields hq-stack" onSubmit={e=>{e.preventDefault();save('checklist',{checked});}}>
        <ul className="hq-checks">{checklist.map(([id,label])=><li key={id}><label><input type="checkbox" checked={checked.includes(id)} onChange={e=>{const flag=e.target.checked;setChecked(old=>flag ? [...old,id] : old.filter(x=>x!==id));}} disabled={controlsDisabled}/>{label}</label></li>)}</ul>
        <div><button className="btn hq-neutral" disabled={controlsDisabled}>{saving==='checklist'?'Saving…':'Save checklist'}</button></div>
        {announce('checklist')}
      </form>
    </section>

    <section aria-labelledby="hq-verdict" className="hq-area">
      <h2 id="hq-verdict">Validation verdict</h2>
      <p className="small">Compare signup records and approximate visitors from the same period. The thresholds guide what to test next; an email signup is not proof of willingness to pay.</p>
      <form className="hq-fields hq-stack" onSubmit={submitVisitors}>
        <div><label htmlFor="hq-visitors">Approximate visitors</label><div className="hq-field-row"><input id="hq-visitors" type="number" inputMode="numeric" min="1" step="1" max={maxVisitors} value={visitorsInput} onChange={e=>setVisitorsInput(e.target.value)} required disabled={controlsDisabled} aria-invalid={Boolean(message.visitors?.error)}/><button className="btn hq-neutral" disabled={controlsDisabled}>{saving==='visitors'?'Saving…':'Save visitors'}</button></div></div>
        {announce('visitors')}
      </form>
      {n===0 ? <p className="small">Enter a visitor count to see a verdict.</p> : feed.phase!=='ready' ? <p className="small">An up-to-date signup count is needed to show a verdict.</p> : rate===null ? <p className="notice">Signups exceed the visitor count. Check the date ranges and look for repeat test signups.</p> : <div aria-live="polite"><p className="hq-verdict">{(rate*100).toFixed(1)}% · {verdict}</p>{n<100 && <p className="small">Fewer than 100 visitors. Treat this result as preliminary.</p>}</div>}
    </section>
  </div>;
}
