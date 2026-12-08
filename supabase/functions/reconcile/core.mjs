// Ledgerline reconciliation: no upload storage or external calls.
const DAY=86_400_000;
const FOLLOWUP=7*DAY;
const LIMIT=40_000;
const MAX_BYTES=5_000_000;
const MAX_CELL=4096;
const MAX_FIELDS=64;
const CURRENCIES=new Set(['USD','CAD','EUR','GBP','AUD','NZD','CHF','SGD','HKD','AED','SAR','PKR','INR','MXN','BRL','ZAR','SEK','NOK','DKK','PLN']);

export class ReconciliationInputError extends Error {
  constructor(message){super(message);this.name='ReconciliationInputError';}
}
const bad=(message)=>{throw new ReconciliationInputError(message);};

function parseCsv(input,source,required) {
  if(typeof input!=='string'||input.length===0)bad(source+' CSV is required.');
  if(input.length>MAX_BYTES||new TextEncoder().encode(input).length>MAX_BYTES)bad(source+' CSV exceeds 5 MB.');
  const data=input.replace(/^\uFEFF/,'');
  if(data.includes('\u0000'))bad(source+' CSV contains an invalid character.');
  let current=[], cell='', records=[], quoted=false, endedQuote=false, position=1;
  const error=(s)=>bad(source+' CSV record '+position+': '+s);
  const pushCell=()=>{
    if(cell.length>MAX_CELL)error('field exceeds 4,096 characters.');
    current.push(cell.trim());
    if(current.length>MAX_FIELDS)error('more than 64 columns.');
    cell='';endedQuote=false;
  };
  const pushRow=()=>{
    pushCell();
    if(current.length>1||current.some(Boolean))records.push({cells:current,position});
    if(records.length>LIMIT+1)bad(source+' CSV exceeds 40,000 data rows.');
    position++;current=[];
  };
  for(let i=0;i<data.length;i++){
    const ch=data[i];
    if(quoted){
      if(ch==='"'){
        if(data[i+1]==='"'){cell+='"';i++;}
        else{quoted=false;endedQuote=true;}
      }else cell+=ch;
    }else if(ch===',')pushCell();
    else if(ch==='\r'||ch==='\n'){
      pushRow();if(ch==='\r'&&data[i+1]==='\n')i++;
    }else if(ch==='"'){
      if(cell!==''||endedQuote)error('unexpected quote.');
      quoted=true;
    }else if(endedQuote){
      if(ch!==' '&&ch!=='\t')error('unexpected character after a quoted field.');
    }else cell+=ch;
    if(cell.length>MAX_CELL)error('field exceeds 4,096 characters.');
  }
  if(quoted)error('quoted field is not closed.');
  if(cell!==''||current.length||endedQuote)pushRow();
  if(!records.length)bad(source+' CSV needs a header row.');
  const headings=records.shift().cells.map(x=>x.toLowerCase());
  if(headings.some(x=>!x)||new Set(headings).size!==headings.length)bad(source+' CSV has an empty or duplicate column heading.');
  const missing=required.filter(x=>!headings.includes(x));
  if(missing.length)bad(source+' CSV is missing: '+missing.join(', ')+'.');
  return records.map(({cells,position})=>{
    if(cells.length!==headings.length)bad(source+' CSV record '+position+': column count does not match the header.');
    return {fields:Object.fromEntries(headings.map((h,i)=>[h,cells[i]])),position};
  });
}
const daysInMonth=(year,month)=>new Date(Date.UTC(year,month,0)).getUTCDate();
function timestamp(value,label,{optional=false,dateAllowed=false}={}){
  if((value===''||value==null)&&optional)return null;
  if(typeof value!=='string')bad(label+' must be a date or a timestamp with a timezone.');
  const m=value.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2}))?$/);
  if(!m||(!m[4]&&!dateAllowed))bad(label+' must use ISO format with an explicit timezone.');
  const [year,month,day]=m.slice(1,4).map(Number);
  if(year<1900||year>2200||month<1||month>12||day<1||day>daysInMonth(year,month))bad(label+' is not a valid date.');
  if(m[4]&&(+m[4]>23||+m[5]>59||(m[6]&&+m[6]>59)||(m[7]!=='Z'&&(+m[7].slice(1,3)>14||+m[7].slice(4)>59||(+m[7].slice(1,3)===14&&+m[7].slice(4)!==0)))))bad(label+' is not a valid timestamp.');
  const result=Date.parse(m[4]?value:value+'T00:00:00Z');
  if(!Number.isFinite(result))bad(label+' is not a valid timestamp.');
  return result;
}
function id(value,label,optional=false){
  if(!value&&optional)return '';
  if(!/^[A-Za-z0-9#][A-Za-z0-9#._:/-]{0,127}$/.test(value))bad(label+' must be an ID, not an email address or free text.');
  return value;
}
function issue(value,label){
  if(value.length>128||/[\u0000-\u001F\u007F]/.test(value))bad(label+' must be a short issue label.');
  return value;
}
function boolean(value,label){
  if(/^(true|1|yes)$/i.test(value))return true;
  if(/^(false|0|no)$/i.test(value))return false;
  bad(label+' must be true/false, yes/no, or 1/0.');
}
function scaled(value,label,{max,allowBlank=false}){
  if(value===''&&allowBlank)return null;
  if(!/^\d{1,10}(?:\.\d{1,2})?$/.test(value))bad(label+' must be a non-negative number with at most two decimal places.');
  const [major,fraction='']=value.split('.');
  const n=Number(major)*100+Number(fraction.padEnd(2,'0'));
  if(n>max)bad(label+' exceeds the supported limit.');
  return n;
}
const asIso=x=>x==null?null:new Date(x).toISOString();
function dedup(rows,key,source){
  const seen=new Map();
  let duplicates=0;
  for(const row of rows){
    const existing=seen.get(row[key]);
    if(existing){
      if(JSON.stringify(existing)!==JSON.stringify(row))bad(source+' CSV includes a conflicting duplicate ID. Resolve the duplicate and retry.');
      duplicates++;
    }else seen.set(row[key],row);
  }
  return {rows:[...seen.values()],duplicates};
}
function add(map,key,row){
  const bucket=map.get(key);
  if(bucket)bucket.push(row);
  else map.set(key,[row]);
}
// Find the first time >= target, or > target when strict is set.
function lower(rows,target,strict=false){
  let lo=0,hi=rows.length;
  while(lo<hi){const mid=(lo+hi)>>>1;if(rows[mid].at<target||(strict&&rows[mid].at===target))lo=mid+1;else hi=mid;}
  return lo;
}
const costCols=['ai_invoice_amount','hourly_rate','currency'];
const ticketCols=['ticket_id','customer_id','issue_key','order_id','closed_at','ai_resolved','reopened_at','human_minutes'];
const refundCols=['refund_id','order_id','refunded_at','amount'];

export function reconcile(input){
  if(!input||typeof input!=='object'||Array.isArray(input))bad('Provide the three CSV exports and audit period.');
  const {ticketsCsv,refundsCsv,costsCsv,periodStart,periodEnd}=input;
  const start=timestamp(periodStart,'Period start',{dateAllowed:true});
  const end=timestamp(periodEnd,'Period end',{dateAllowed:true});
  if(end<=start||end-start>62*DAY)bad('Period end must follow the start, with at most 62 days in one audit.');
  const costRows=parseCsv(costsCsv,'Costs',costCols);
  if(costRows.length!==1)bad('Costs CSV must contain exactly one row for the selected audit period.');
  const cost=costRows[0].fields;
  const invoice=scaled(cost.ai_invoice_amount,'Costs ai_invoice_amount',{max:1_000_000_000});
  const hourly=scaled(cost.hourly_rate,'Costs hourly_rate',{max:1_000_000});
  const currency=cost.currency.toUpperCase();
  if(!CURRENCIES.has(currency))bad('Costs currency must be a supported two-decimal ISO currency code.');
  const sourceMeta=(source,key)=>timestamp(cost[key],source+' observed-through date',{optional:true,dateAllowed:true});
  const ticketThrough=sourceMeta('Ticket','tickets_observed_through');
  const refundThrough=sourceMeta('Refund','refunds_observed_through');
  const closeMode={created:0,closedProxy:0};
  const tickets=dedup(parseCsv(ticketsCsv,'Tickets',ticketCols).map(({fields:f,position})=>{
    const l='Tickets record '+position+' ';
    const at=timestamp(f.closed_at,l+'closed_at');
    const openedAt=timestamp(f.opened_at,l+'opened_at',{optional:true});
    const reopen=timestamp(f.reopened_at,l+'reopened_at',{optional:true});
    if(openedAt!=null&&openedAt>at)bad(l+'opened_at cannot be after closed_at.');
    if(reopen!=null&&reopen<=at)bad(l+'reopened_at must be after closed_at.');
    return {
      id:id(f.ticket_id,l+'ticket_id'),customer:id(f.customer_id,l+'customer_id',true),issue:issue(f.issue_key,l+'issue_key'),
      order:id(f.order_id,l+'order_id',true),at,openedAt,reopen,ai:boolean(f.ai_resolved,l+'ai_resolved'),
      minutesHundredths:scaled(f.human_minutes,l+'human_minutes',{max:4_320_000,allowBlank:true})
    };
  }),'id','Tickets');
  if(tickets.rows.length===0)bad('Tickets CSV contains no ticket rows.');
  const refunds=dedup(parseCsv(refundsCsv,'Refunds',refundCols).map(({fields:f,position})=>{
    const l='Refunds record '+position+' ';
    const amount=scaled(f.amount,l+'amount',{max:1_000_000_000});
    if(amount===0)bad(l+'amount must be greater than zero.');
    if(f.currency&&f.currency.toUpperCase()!==currency)bad(l+'currency does not match the costs currency.');
    return {id:id(f.refund_id,l+'refund_id'),order:id(f.order_id,l+'order_id'),at:timestamp(f.refunded_at,l+'refunded_at'),amount};
  }),'id','Refunds');

  const baseline=tickets.rows.filter(t=>t.at>=start&&t.at<end);
  if(!baseline.length)bad('No ticket closes fall inside the selected audit period.');
  const cohort=baseline.filter(t=>t.ai);
  const issues=new Map(),orders=new Map();
  const issueKey=t=>t.customer+'\u001f'+t.issue;
  for(const t of tickets.rows){
    if(t.customer&&t.issue){
      if(t.openedAt==null)closeMode.closedProxy++;else closeMode.created++;
      add(issues,issueKey(t),{at:t.openedAt??t.at});
    }
    if(t.ai&&t.order)add(orders,t.order,t);
  }
  for(const map of [issues,orders])for(const rows of map.values())rows.sort((a,b)=>a.at-b.at);
  const findings=new Map(cohort.map(t=>[t.id,{ticketId:t.id,orderId:t.order||null,closedAt:asIso(t.at),reasons:[],refundCount:0,refundExposureCents:0,humanMinutes:null}]));
  let repeatContacts=0, humanReopened=0, humanReworked=0, missingReworkMinutes=0, reworkMinutes=0, missingOrder=0, missingIssue=0, undatedLabor=0;
  let ticketCensored=0,refundCensored=0;
  for(const t of cohort){
    const f=findings.get(t.id);
    if(ticketThrough!=null&&t.at+FOLLOWUP>=ticketThrough)ticketCensored++;
    if(refundThrough!=null&&t.at+FOLLOWUP>=refundThrough)refundCensored++;
    if(!t.order)missingOrder++;
    if(t.customer&&t.issue){
      const b=issues.get(issueKey(t));
      const follow=b[lower(b,t.at,true)];
      if(follow&&follow.at<=t.at+FOLLOWUP){repeatContacts++;f.reasons.push('repeat_contact');}
    }else missingIssue++;
    if(t.reopen&&t.reopen<=t.at+FOLLOWUP){
      humanReopened++;
      f.reasons.push('reopened');
      if(t.minutesHundredths==null)missingReworkMinutes++;
      else if(t.minutesHundredths>0){humanReworked++;reworkMinutes+=t.minutesHundredths;f.humanMinutes=t.minutesHundredths/100;f.reasons.push('human_rework');}
    }else if(t.reopen==null&&t.minutesHundredths>0)undatedLabor++;
  }
  let refundExposure=0,matchedRefunds=0,refundedTickets=0,ambiguousRefunds=0,ambiguousRefundCents=0,unmatchedRefunds=0,unmatchedRefundCents=0;
  for(const r of refunds.rows){
    if(r.at<start||r.at>=end+FOLLOWUP)continue;
    const b=orders.get(r.order)??[];
    const lo=lower(b,r.at-FOLLOWUP);
    const hi=lower(b,r.at);
    if(lo===hi){unmatchedRefunds++;unmatchedRefundCents+=r.amount;continue;}
    if(hi-lo>1){ambiguousRefunds++;ambiguousRefundCents+=r.amount;continue;}
    const f=findings.get(b[lo].id);
    if(!f)continue; // Match belongs to an out-of-period AI close.
    if(f.refundCount===0){refundedTickets++;f.reasons.push('post_close_refund');}
    f.refundCount++;f.refundExposureCents+=r.amount;
    matchedRefunds++;refundExposure+=r.amount;
  }
  const laborCents=Number((BigInt(reworkMinutes)*BigInt(hourly)+3000n)/6000n);
  const flaggedTickets=[...findings.values()].filter(f=>f.reasons.length)
    .sort((a,b)=>a.closedAt.localeCompare(b.closedAt)||a.ticketId.localeCompare(b.ticketId));
  const genuinelyCompleted=cohort.length-flaggedTickets.length;
  const quality={
    duplicateTickets:tickets.duplicates,duplicateRefunds:refunds.duplicates,
    missingOrderId:missingOrder,missingRepeatKeys:missingIssue,missingReworkMinutes,undatedLabor,
    ambiguousRefunds,ambiguousRefundExposureCents:ambiguousRefundCents,
    unmatchedRefunds,unmatchedRefundExposureCents:unmatchedRefundCents,
    openedAtRows:closeMode.created,closedAtProxyRows:closeMode.closedProxy,
  };
  const measureThrough=end+FOLLOWUP;
  const coverage={
    followUpDays:7,neededThrough:asIso(measureThrough),ticketsObservedThrough:asIso(ticketThrough),refundsObservedThrough:asIso(refundThrough),
    ticketCensoredAiCloses:ticketThrough===null?null:ticketCensored,refundCensoredAiCloses:refundThrough===null?null:refundCensored,
    complete:ticketThrough!==null&&refundThrough!==null&&ticketThrough>=measureThrough&&refundThrough>=measureThrough,
    warnings:[]
  };
  if(!coverage.complete)coverage.warnings.push('Seven-day follow-up is not verified for both exports. Supply tickets_observed_through and refunds_observed_through in Costs; totals are provisional.');
  if(closeMode.closedProxy)coverage.warnings.push('Rows without opened_at use closed_at as an imperfect proxy for repeat-contact timing.');
  if(missingOrder||missingIssue)coverage.warnings.push('Missing order or repeat keys prevent some findings from being checked.');
  if(missingReworkMinutes||undatedLabor)coverage.warnings.push('Some labor lacks recorded minutes or reopen timestamps and is not costed.');
  if(ambiguousRefunds)coverage.warnings.push('Refunds with multiple possible ticket matches are excluded from attributed exposure.');
  const metrics={
    ticketsInPeriod:baseline.length,aiResolved:cohort.length,aiResolutionRate:cohort.length/baseline.length,
    flaggedUniqueTickets:flaggedTickets.length,genuineCompletions:genuinelyCompleted,
    repeatContacts,repeatContactRate:cohort.length?repeatContacts/cohort.length:null,
    humanReopened,humanReworked,humanReworkMinutes:reworkMinutes/100,matchedRefunds,refundedTickets,
    refundExposureCents:refundExposure,aiInvoiceCents:invoice,hourlyRateCents:hourly,humanReworkCents:laborCents,
    impliedCostPerResolutionCents:cohort.length?Math.round(invoice/cohort.length):null,
    costPerGenuineCompletionCents:genuinelyCompleted?Math.round((invoice+laborCents)/genuinelyCompleted):null,
    falseResolutionRate:cohort.length?flaggedTickets.length/cohort.length:null
  };
  return {
    schemaVersion:1,period:{start:asIso(start),end:asIso(end),currency},metrics,coverage,quality,flaggedTickets,
    methodology:[
      'The audit cohort contains AI-marked closures in the selected period (start inclusive, end exclusive). Counts refer to distinct tickets, not customer counts.',
      'A repeat is a different ticket from the same pseudonymous customer with the same issue key within seven elapsed days. Opened timestamps are preferred; a closed timestamp is a proxy.',
      'A previously AI-marked ticket is flagged once when any repeat, reopen, or unambiguously matched post-close refund is observed. The remaining tickets have no observed flags; this is not proof of resolution.',
      'A refund links by exact order ID to a unique AI close strictly before and at most seven days earlier. Refunds are exposure, not proof the AI caused a loss.',
      'Cost per genuine completion is (allocated AI invoice plus observed reopened-ticket labor) divided by unflagged AI closures. Refund exposure is reported separately.',
      'Money is summed in minor units and labor is rounded to the nearest minor unit once after aggregation. Zero denominators return null.'
    ]
  };
}

