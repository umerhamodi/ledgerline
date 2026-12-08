# Reconciliation engine
As a CX operator, I want to compare vendor-reported resolutions with later contacts, refunds and rework so I can defend a cost figure with evidence.

## Acceptance
- Accept UTF-8 CSVs shaped by the sample headers, a start date and an exclusive end date. Reject ambiguous dates, conflicting IDs, ill-formed costs and oversized inputs.
- Check a seven-day follow-up window using pseudonymous customer and issue identifiers. Separate refunds that occurred after a close from claims of causation. Attribute conservatively and show unresolved matches.
- Count flagged IDs once for the denominator, separate observed refunds from the operational cost calculation, use cents, and show “not available” if a divisor is zero. A report without sufficient export coverage is provisional.
- Save only the structured report and pseudonymous drill-down IDs to the signed-in owner’s history. The server validates auth and limits attempts. Never send CSVs to an LLM or retain raw exports.
- Export the executive page through the browser print-to-PDF flow. Keep the drill-down available separately.

**Implementation:** deterministic matching rather than model-generated arithmetic; Supabase Auth, Edge Function and row policies protect the service. A named admin UID is provisioned deliberately, never assigned to the first visitor.
