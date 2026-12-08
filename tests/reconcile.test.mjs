import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcile, ReconciliationInputError} from '../supabase/functions/reconcile/core.mjs';

const ticketHeader='ticket_id,customer_id,issue_key,order_id,closed_at,ai_resolved,reopened_at,human_minutes,opened_at';
const refundHeader='refund_id,order_id,refunded_at,amount,currency';
const costHeader='ai_invoice_amount,hourly_rate,currency,tickets_observed_through,refunds_observed_through';
const CSV=(header,...rows)=>[header,...rows].join('\r\n')+'\r\n';
const t=(id,customer,issue,order,closed,ai='true',reopened='',minutes='',opened='')=>[id,customer,issue,order,closed,ai,reopened,minutes,opened].join(',');
const z=(day,hour=0)=>'2026-01-'+String(day).padStart(2,'0')+'T'+String(hour).padStart(2,'0')+':00:00Z';
const base={
  periodStart:'2026-01-01',periodEnd:'2026-01-31',
  costsCsv:CSV(costHeader,'100.00,30.00,USD,2026-02-07,2026-02-07'),
  refundsCsv:CSV(refundHeader)
};
test('attributes observed refund, rework and repeat without double-counting a ticket',()=>{
  const first=t('T1','C1','returns','O1',z(2),'true',z(3),'15');
  const result=reconcile({...base,
    ticketsCsv:CSV(ticketHeader,first,first,t('T2','C1','returns','O1',z(4),'false','','',z(3,4)),t('T3','C2','shipping','O2',z(3)),t('T4','C3','shipping','O3',z(3))),
    refundsCsv:CSV(refundHeader,'R1,O1,2026-01-04T02:00:00Z,12.45,USD','R1,O1,2026-01-04T02:00:00Z,12.45,USD')
  });
  assert.equal(result.coverage.complete,true);
  assert.equal(result.metrics.ticketsInPeriod,4);
  assert.equal(result.metrics.aiResolved,3);
  assert.equal(result.metrics.genuineCompletions,2);
  assert.equal(result.metrics.flaggedUniqueTickets,1);
  assert.equal(result.metrics.repeatContacts,1);
  assert.equal(result.metrics.humanReworked,1);
  assert.equal(result.metrics.matchedRefunds,1);
  assert.equal(result.metrics.refundExposureCents,1245);
  assert.equal(result.metrics.humanReworkCents,750);
  assert.equal(result.metrics.impliedCostPerResolutionCents,3333);
  assert.equal(result.metrics.costPerGenuineCompletionCents,5375);
  assert.equal(result.metrics.falseResolutionRate,1/3);
  assert.equal(result.quality.duplicateTickets,1);
  assert.equal(result.quality.duplicateRefunds,1);
  assert.equal(result.flaggedTickets[0].ticketId,'T1');
  assert.equal(result.flaggedTickets[0].orderId,'O1');
  assert.deepEqual(result.flaggedTickets[0].reasons,['repeat_contact','reopened','human_rework','post_close_refund']);
  assert.equal(JSON.stringify(result).includes('"customer"'),false);
  assert.deepEqual(JSON.parse(JSON.stringify(result)),result);
});
test('requires a unique refund match and retains ambiguous exposure separately',()=>{
  const result=reconcile({...base,ticketsCsv:CSV(ticketHeader,t('T1','C1','shipping','O1',z(2)),t('T2','C1','returns','O1',z(3)),t('T3','C2','shipping','',z(8))),
    refundsCsv:CSV(refundHeader,'R1,O1,2026-01-04T00:00:00Z,14.00,USD','R2,O44,2026-01-04T00:00:00Z,0.50,USD')});
  assert.equal(result.metrics.refundExposureCents,0);
  assert.equal(result.quality.ambiguousRefunds,1);
  assert.equal(result.quality.ambiguousRefundExposureCents,1400);
  assert.equal(result.quality.unmatchedRefundExposureCents,50);
  assert.equal(result.quality.missingOrderId,1);
  assert.equal(result.metrics.repeatContacts,0);
  assert.equal(result.coverage.warnings.length,3);
});
test('sees the seven-day boundary but not the audit-period upper boundary',()=>{
  const result=reconcile({...base,periodEnd:'2026-01-03',ticketsCsv:CSV(ticketHeader,
    t('T1','C1','shipping','O1',z(2)), t('T2','C1','shipping','O1',z(9),'false','','',z(9)),
    t('T3','C3','shipping','O3',z(3)),t('T4','C4','returns','O4',z(2))),
    refundsCsv:CSV(refundHeader,'R1,O4,2026-01-09T00:00:01Z,14.00,USD')
  });
  assert.equal(result.metrics.ticketsInPeriod,2);
  assert.equal(result.metrics.repeatContacts,1);
  assert.equal(result.metrics.matchedRefunds,0);
});
test('BOM, quoted RFC 4180 fields, and close-time repeat proxy',()=>{
  const result=reconcile({...base,ticketsCsv:'\uFEFF'+CSV(ticketHeader,
    t('T1','C1','"refund, ""late"""','O1',z(4)),
    t('T2','C1','"refund, ""late"""','O1',z(5),'false'))});
  assert.equal(result.metrics.repeatContacts,1);
  assert.equal(result.quality.closedAtProxyRows,2);
});
test('details censored cohorts, missing labor, and null denominators',()=>{
  const result=reconcile({...base,
    costsCsv:CSV(costHeader,'100,30,USD,2026-01-08,'),
    ticketsCsv:CSV(ticketHeader,t('T1','C1','Shipping','O1',z(2),'true',z(3)),t('T2','C2','Shipping','O2',z(3),'true',z(4),'0'))
  });
  assert.equal(result.coverage.complete,false);
  assert.equal(result.coverage.ticketCensoredAiCloses,2);
  assert.equal(result.coverage.refundCensoredAiCloses,null);
  assert.equal(result.quality.missingReworkMinutes,1);
  assert.equal(result.metrics.genuineCompletions,0);
  assert.equal(result.metrics.costPerGenuineCompletionCents,null);
  const noAi=reconcile({...base,ticketsCsv:CSV(ticketHeader,t('T1','C1','refund','O1',z(2),'false'))});
  assert.equal(noAi.metrics.impliedCostPerResolutionCents,null);
  assert.equal(noAi.metrics.falseResolutionRate,null);
  assert.equal(noAi.metrics.aiResolved,0);
});
test('timezone normalization and report-level labor rounding',()=>{
  const result=reconcile({...base,costsCsv:CSV(costHeader,'0,33.33,USD,2026-02-07,2026-02-07'),
    ticketsCsv:CSV(ticketHeader,t('T1','C1','returns','O1','2026-01-01T03:00:00+03:00','true',z(2),'0.01'),t('T2','C2','returns','O2',z(2),'true',z(3),'0.01'),t('T3','C3','returns','O3',z(3)))});
  assert.equal(result.metrics.humanReworkMinutes,.02);
  assert.equal(result.metrics.humanReworkCents,1);
  assert.equal(result.metrics.costPerGenuineCompletionCents,1);
});
test('validates empty, conflicting, malformed, oversized, unsafe ID, and mixed currency inputs',()=>{
  const defaultTicket=t('T1','C1','refund','O1',z(2));
  const valid={...base,ticketsCsv:CSV(ticketHeader,defaultTicket)};
  for(const [patched,error] of [
    [{ticketsCsv:CSV(ticketHeader)},/no ticket rows/],
    [{ticketsCsv:CSV('ticket_id,time','T1,x')},/missing/],
    [{ticketsCsv:CSV(ticketHeader,defaultTicket,t('T1','C2','refund','O1',z(2)))},/conflicting duplicate/],
    [{ticketsCsv:CSV(ticketHeader,t('T1','C1','refund','O1','2026-02-30T00:00:00Z'))},/valid date/],
    [{ticketsCsv:CSV(ticketHeader,t('T1','C1','refund','O1','2026-01-02T00:00:00'))},/explicit timezone/],
    [{ticketsCsv:CSV(ticketHeader,t('=1+1','C1','refund','O1',z(2)))},/must be an ID/],
    [{ticketsCsv:CSV(ticketHeader,t('T1','private@example.invalid','refund','O1',z(2)))},/must be an ID/],
    [{ticketsCsv:CSV(ticketHeader,'T1,"broken')},/not closed/],
    [{ticketsCsv:CSV(ticketHeader+',ticket_id',defaultTicket+',T1')},/duplicate column/],
    [{ticketsCsv:'x'.repeat(5_000_001)},/exceeds 5 MB/],
    [{refundsCsv:CSV(refundHeader,'R1,O1,2026-01-04T00:00:00Z,14.00,EUR')},/currency does not match/],
    [{refundsCsv:CSV(refundHeader,'R1,O1,2026-01-04T00:00:00Z,-1,USD')},/non-negative/],
    [{periodEnd:'2026-01-01'},/must follow/]
  ]){
    assert.throws(()=>reconcile({...valid,...patched}),e=>e instanceof ReconciliationInputError&&error.test(e.message));
  }
});

