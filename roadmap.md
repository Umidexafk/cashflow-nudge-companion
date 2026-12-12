# PaidUp roadmap
- [x] Homepage, pricing, sign-in, dashboard, invoices CSV upload, approvals, activity log, agent rules
- [x] AI reminder drafting and reply sorting
- [x] Core follow-up: fixed schedule, AP email + PO number, short drafts, reply pause, unpaid confirmation
- [x] New text style + light animations
- [ ] Verify signed-in core flow end to end (blocked: user-managed Supabase cannot issue a test session)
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
- [x] Shared theme, app shell, account menu and mobile navigation
- [x] Dashboard needs-you list, four KPIs and onboarding
- [x] Invoice filters, mobile cards and detail drawer
- [x] Four-step import wizard and problem preview
- [x] Editable approvals, activity filters and sticky settings save
- [x] Audit shared state, safety, auth and action feedback (remaining verification and limitations documented in QA)
- [x] Public FAQ and reply demo checks
- [x] Tests, lint, public browser checks and QA table
- [ ] Signed-in end-to-end QA (blocked: user-managed Supabase cannot issue a test session)
- [ ] Transactional retry-safe import (requires database import transaction; current partial-failure limitation recorded in QA)

## AI safety request
- [ ] Supabase usage reservations, daily cap, draft provenance and regeneration limits
- [ ] Privacy allowlist, placeholder validation and fixed template fallbacks
- [ ] Reply categories, confidence and owner-confirmed dates
- [ ] Slow-call template choice, Approvals labels and Settings usage
- [ ] Safety tests, lint, typecheck and honest verification report
