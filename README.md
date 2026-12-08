# Ledgerline
React validation page, signed-in audit workspace and private Launch HQ for Shopify AI support economics. The reconciliation engine is deterministic. The public preview status is visible on the website; there is no payment checkout.

## Local preview
Node 24 recommended. Run `npm ci`, then `npm run dev`. Run `npm run build` to check the production build. The public project configuration includes only the publishable key. To avoid live writes during local UI tests, set the two VITE_SUPABASE variables to a mock endpoint and test key; when all public configuration is empty, signup is disabled.

## Live signup
1. Create a dedicated Supabase project on the free plan. Do not reuse a project for unrelated data.
2. Run `supabase/lead_capture.sql` in SQL Editor (check the project Data API is enabled). Inspect the `leads` table privileges: browser roles have INSERT on email/source/pricing tier only, no SELECT, UPDATE, or DELETE. The server generates IDs/timestamps. No secret or service role key belongs in the frontend.
3. Copy the project URL and **publishable** key into a local .env or GitHub repository actions variables `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. The confirmation includes a direct checklist download. Delete test data after verification.
4. In GitHub repo Settings → Pages → Source choose **GitHub Actions**. Run the **Build and deploy Ledgerline** workflow. Verify the URL from the deployment job.
5. Submit a test address you control, check field values in the private Supabase dashboard, and verify that an anonymous client cannot read records. Also test the pricing modal, a bot-field submission, and a 375px viewport. Primary CTA, example, final, and pricing set distinct sources; pricing adds the tier.

Example figures are illustrative, not customer results. Raw customer and order records are not accepted on the landing page.

## Stage 2–5 implementation
- [Product brief](docs/PRODUCT.docx), [PRD](PRD.md), [reconciliation spec](SPEC.md), and [ad drafts](docs/AD-CREATIVE.md).
- /app/ is the audit workspace; /app/history/ lists your prior runs. /admin/ is the private Launch HQ and is not linked by the public site.
- Apply `supabase/lead_capture.sql` then `supabase/product.sql`. Only browser inserts to leads are public; a deliberately assigned Launch HQ owner may read leads. All users can only select/delete their own audits, and only the authenticated Edge Function writes computed results.
- Deploy the `reconcile` Edge Function with its core module. Its server-side `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are the project's built-in secrets. Leave `SITE_ORIGIN` unset for the standard GitHub Pages origin, or set it to the exact production origin. No data is sent to an AI model.
- Configure the Google provider in the Supabase Auth dashboard. In Google Cloud, add the exact Supabase Auth callback URL shown in the provider panel to the OAuth web client; paste its client ID and secret only in the Supabase dashboard. Set Site URL to https://umerhamodi.github.io/ledgerline/ and allow exact redirect URLs ending /ledgerline/app/ and /ledgerline/admin/. Do not paste secrets into GitHub or chat. Once configured and verified, set the GitHub Actions variable `GOOGLE_ENABLED` to `true` and rebuild to reveal workspace sign-in.
- After the owner signs in once, use the Auth user list to verify their email and UID. As the trusted project admin, provision that one UUID into the `launch_owner.owner_id` column. There is no public owner-claim endpoint.
- Use `npm test` for core tests. Use `npm ci && PAGES_BASE_PATH=/ledgerline/ npm run build` for a deployment build. For Node/local preview leave the base variable unset. The workflow creates direct-entry pages for the signed-in routes (no GitHub Pages 404 redirect needed).
- Browser signup testing and RLS testing are separate from Google OAuth testing. Payments are not wired. The launch assets are copy-only drafts and have not been posted or sent.
