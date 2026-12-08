# PaidUp roadmap
- [x] Homepage, pricing, sign-in, dashboard, invoices CSV upload, approvals, activity log, agent rules
- [x] AI reminder drafting and reply sorting
- [x] Core follow-up: fixed schedule, AP email + PO number, short drafts, reply pause, unpaid confirmation
- [x] New text style + light animations
- [x] Verify core flow end to end in the browser
- [ ] Direct email after owner approval (blocked: no sender domain configured)
- [x] Weekly Monday digest page
- [x] Digest page v2: overdue summary, call today + call log, attention, promised, top 5
- [x] Digest schedule settings + digest_runs table
- [ ] Weekly digest email, hourly job, test-send button (blocked: sender domain setup)
- [x] Chronic late payers report with actual payment history
- [ ] Paddle payment links + subscription billing (needs user confirmation to enable)
- [ ] WhatsApp / SMS channel (deferred by user; not in current scope)
- [ ] Write-back to accounting software (QuickBooks/Xero integration)

## Current changes
- [x] Fresh color/font theme and signed-in public links
- [x] Separate late-payer report with paid history and balances
- [x] Atomic payment cancellation, audit, partial payment, Undo, Reopen
- [x] Paid invoice exclusions across active screens and safe re-upload
- [x] Rule tests, lint, and desktop/mobile public-page verification
- [ ] Signed-in payment verification (blocked: user-managed Supabase cannot provide a test session)

## Design and control audit
- [ ] Shared theme, app shell, account menu and mobile navigation
- [ ] Dashboard needs-you list, four KPIs and onboarding
- [ ] Invoice filters, mobile cards and detail drawer
- [ ] Four-step import wizard and problem preview
- [ ] Editable approvals, activity filters and sticky settings save
- [ ] Audit shared state, safety, auth and action feedback
- [ ] Public FAQ and reply demo checks
- [ ] Tests, lint, browser checks and QA table
