# Ledgerline
Separate React landing page for validating demand for a finance-ready 30-day AI support reconciliation for Shopify brands. No checkout, exports upload, or reconciliation engine is implemented here.

## Local preview
Node 24 recommended. Run `npm ci`, then `npm run dev`. Run `npm run build` to check the production build. Without database configuration, the preview explicitly disables signup.

## Live signup
1. Create a dedicated Supabase project on the free plan. Do not reuse a project for unrelated data.
2. Run `supabase/lead_capture.sql` in SQL Editor (check the project Data API is enabled). Inspect the `leads` table privileges: browser roles have INSERT on email/source/pricing tier only, no SELECT, UPDATE, or DELETE. The server generates IDs/timestamps. No secret or service role key belongs in the frontend.
3. Copy the project URL and **publishable** key into a local .env or GitHub repository actions variables `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. The confirmation includes a direct checklist download. Delete test data after verification.
4. In GitHub repo Settings → Pages → Source choose **GitHub Actions**. Run the **Build and deploy Ledgerline** workflow. Verify the URL from the deployment job.
5. Submit a test address you control, check field values in the private Supabase dashboard, and verify that an anonymous client cannot read records. Also test the pricing modal, a bot-field submission, and a 375px viewport. Primary CTA, example, final, and pricing set distinct sources; pricing adds the tier.

Example figures are illustrative, not customer results. Raw customer and order records are not accepted on the landing page.
