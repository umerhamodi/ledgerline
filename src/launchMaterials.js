export const launchPosts = [
  {
    id: 'reddit',
    caption: 'Reddit · r/ecommerce or r/shopify',
    body: 'For Shopify teams using AI support: when your bill is tied to resolutions, do you compare the helpdesk numbers with refunds and the tickets your team had to finish later? A same-thread reopening may already be handled by the vendor, but it’s harder to spot the same issue coming back in a new conversation. I put together a page for Ledgerline, a proposed 30-day reconciliation using the helpdesk export, Shopify refund data, and the AI invoice. Would an estimate of the cost per completed issue change a renewal decision, or is something else missing from your reporting? Honest feedback welcome. [YOUR LINK]',
  },
  {
    id: 'linkedin',
    caption: 'LinkedIn · ecommerce finance and operations',
    body: 'An AI support dashboard and a finance report answer different questions. The dashboard reports automation outcomes. Finance still needs to know what the company paid, where humans picked up the work, and which issues came back elsewhere. Ledgerline is a proposed way to bring the helpdesk export, Shopify refund data, and the AI invoice into one reconciliation. Refunds are reported as exposure, not assumed to be losses caused by AI. I put together a page with an illustrative report. If you own Shopify support economics, what would you need to verify before taking this number into a renewal meeting? [YOUR LINK]',
  },
  {
    id: 'support',
    caption: 'Support Driven Slack or r/CustomerService',
    body: 'For teams running Fin, Gorgias, or Zendesk AI: when finance asks whether AI support was worth its cost this month, what do you show them? I’m testing whether a separate view of repeat contacts, refunds after a close, and human rework helps. I put together a page with an illustrative one-page report for Ledgerline. I’d especially welcome examples of where this breaks down, such as order IDs missing from tickets or teams that already measure the same issue across channels. Is this something you’d use, or does your current workflow answer the question well enough? [YOUR LINK]',
  },
  {
    id: 'dm',
    caption: 'Direct message · CX or finance operator',
    body: 'I’m testing an idea for Shopify support teams that need to explain their AI bill to finance. Ledgerline would compare support outcomes against orders, refunds, and the AI invoice, with human rework separate from refund exposure. I put together a page with an illustrative result. Would you tell me whether the number would help at renewal? No files needed: [YOUR LINK]',
  },
];

export const launchEmails = [
  {
    id: 'welcome',
    caption: 'Welcome email · send after an opted-in signup',
    subjects: ['What happens next with your Ledgerline signup', 'Your Ledgerline signup and what comes next'],
    body: 'Hi,\n\nThanks for putting your name on the Ledgerline founding-user list. This email confirms your interest, not a paid order or an audit booking. We’ll let you know when founding-user access opens. The plan is for founding users to receive their first 30-day reconciliation free.\n\nWe’re starting with three places your team already knows: the helpdesk, Shopify, and the AI vendor invoice. We want to check what the AI closed, what came back, and where an agent still had to do the work. The public example shows the report format using illustrative data. It does not tell you what your brand will find.\n\nPlease don’t send customer records, invoices, or order exports in response to this message.\n\nDownload the export checklist: [CHECKLIST LINK]\n\nThe Ledgerline team',
  },
  {
    id: 'day2',
    caption: 'Day 2 email · draft; send only where consent permits',
    subjects: ['The repeat contact your dashboard may miss', 'What happens after an AI ticket closes'],
    body: 'Hi,\n\nA customer asks about a delayed order. The helpdesk closes the conversation after an automated answer. Three days later, the customer opens a new ticket about that same order, and an agent has to find the tracking details and finish the work. Depending on the vendor and whether the conversation is reopened or starts elsewhere, those events may not show up together. The close is still useful. It just answers a different question than whether the customer’s issue was finished.\n\nThat distinction is what we want to measure. A useful report separates repeat contact from human labor and keeps refund amounts visible without assuming the AI caused every refund.\n\nReply with the part of your support bill that’s hardest to explain to finance. A short description is enough; please don’t include customer details.\n\nThe Ledgerline team',
  },
  {
    id: 'day5',
    caption: 'Day 5 email · draft; send only where consent permits',
    subjects: ['What we need for a privacy-first audit', 'How a Ledgerline pilot handles your exports'],
    body: 'Hi,\n\nYou shouldn’t have to hand over a helpdesk inbox to find out whether an audit is worthwhile. The first step is a field check with no files. For any later pilot, we would agree on exactly which columns are needed and ask you to strip names, emails, addresses, and message bodies before sending a copy. Stable random IDs can preserve the ticket-to-order match without names. We would agree in writing on the approved transfer method, access, and deletion date before receiving a file. Those rules should cover both raw exports and identifiable results. We won’t ask for files by email.\n\nThis is the proposed pilot process, not a request for your data or an assertion about systems already in place.\n\nReply if you’d like to discuss a no-files readiness check.\n\nThe Ledgerline team',
  },
];
