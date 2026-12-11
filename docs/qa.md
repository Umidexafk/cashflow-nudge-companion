# PaidUp — design and control QA

## Result

The shared design now covers the app shell, dashboard, invoice lists and drawer, import wizard, approvals, digest, late payers, activity and agent rules. Existing routes and tables remain; owner-scoped database functions were added for the requested safety audit.

**Verification:** 48 tests passed. Lint: zero errors, one pre-existing warning in the generated empty Drizzle schema. Latest preview check: build OK. Public browser checks at widths 375, 592, 768 and 1280 found no horizontal overflow, page errors or failed network requests.

**Important limit:** This user-managed Supabase project cannot issue a test session through Lovable. Authenticated screens and real save/payment/email flows were reviewed in code, but not verified with a signed-in user. They are not reported as end-to-end passed.

| Page | Element | Expected result | Actual result | Fixed or not |
|---|---|---|---|---|
| Homepage | Pricing, sign-in and pilot links | Open the correct page | Pricing and protected-page redirect tested in browser; sign-in page loads | Fixed; public checks passed |
| Homepage | FAQ accordion | Expand and collapse answers | Opens the selected answer at all four widths | Added; browser passed |
| Homepage | Reply demo | Show category, paused follow-up and owner action locally | Payment sample displays “Possibly paid”; no failed requests observed | Added; browser passed |
| Homepage / public pages | Mobile layout, Privacy, Terms, Contact | Readable layout and reachable pages | No horizontal overflow at tested widths; placeholder policy/contact pages created, real contact address not supplied | Layout passed; legal/contact copy incomplete |
| App shell | Sidebar, top bar, account menu, bottom navigation | Navigate all seven app pages and sign out | Implemented with existing routes; sign-out cancels queries, clears cache and replaces history | Changed; signed-in verification blocked |
| Dashboard | Needs you, four KPIs, most overdue, calls, digest and onboarding | Use the same saved invoices/messages/settings | Uses shared queries and deterministic helpers; completed onboarding checks come from saved data | Changed; signed-in verification blocked |
| Invoices | Active/Paid/All counts, search, status filter | Filter shared saved invoice list | Implemented on desktop table and mobile cards; stopped invoices excluded from Active | Fixed in code; rule tests passed; UI verification blocked |
| Invoices | Row drawer, contacts, message timeline, schedule | Show selected invoice and its saved messages | Right-side drawer includes client/AP email, PO, history and completed/upcoming steps | Added; signed-in verification blocked |
| Invoices | Skip, Edit, Review, Send now | Skip next step or edit saved draft; never pretend to send | Atomic Skip and draft-edit actions added; Review opens Approvals; Send now disabled and clearly labeled because email is not connected | Fixed in code; delivery blocked |
| Invoices | Mark paid, partial payment, 10-second Undo, Reopen | Cancel waiting notes, reduce balances, preserve already-sent steps | Existing atomic payment control retained, loading/Retry added; paid re-upload protection and partial-payment calculations covered by tests | Fixed in code; real payment/Undo verification blocked |
| Invoices | Log reply, Pause, Stop, Resume | Save status and audit; stop or pause waiting notes | Owner-scoped atomic controls and reply-saving function added; paid/stopped state preserved during replies | Fixed in code; rule tests passed; signed-in verification blocked |
| Import | Sample CSV, Add one, Paste rows, CSV/Excel upload and sheet picker | Read all distinct invoices and allow review before saving | Existing entry methods retained; manual save has loading/error feedback; sheet selection retained | Reviewed/updated; signed-in verification blocked |
| Import | Match columns, Preview, Import | Four-step workflow, editable mapping, row problems and changes | Mapping and preview implemented; duplicate numbers and row errors listed; zero usable rows cannot flag existing invoices missing | Added; parser/mapping tests passed; real import verification blocked |
| Import | Smart re-upload | Never reopen paid invoices; flag missing open invoices for confirmation | Existing paid guard retained; missing-update path restricted to open/promised; uploaded “paid” claims now become Possibly paid until confirmed | Fixed; rule tests passed; real save verification blocked |
| Approvals | Still-unpaid check, edited note, Approve, Reject | Server validates current invoice and logs the action | Editable cards use atomic owner-scoped review; paid/paused/stopped notes cannot be approved or sent; double-click controls disabled during request | Fixed in code; signed-in verification blocked |
| Approvals | Copy and “I sent this email” | Copy after confirmation and record owner-sent mail truthfully | Clipboard action has loading, success and Retry; recording sent requires approved state and fresh confirmation | Fixed in code; clipboard/signed-in verification blocked |
| Digest | Upload, call script, call outcomes, unpaid confirmation, approvals link | Use shared data; log decisions and refresh lists | Existing controls retained; bulk confirmation uses audited invoice control; paid outcome still uses shared payment dialog; Retry added | Updated; calculations tested; signed-in verification blocked |
| Digest / Settings | Weekly sending and test digest | Send through a verified provider | No sending domain/provider configured; send controls are disabled and explicitly labeled | Not delivered; sender setup required |
| Late payers | Separate report, table/mobile cards and empty state | Paid-only payment history and clear terms suggestions | Separate page retained; responsive client cards and single-action empty state added; paid-history calculations tested | Updated; tests passed; signed-in verification blocked |
| Activity | Readable sentences, actor/search/date filters | Show audit entries and filter them | Filters and readable audit list implemented; empty state links to invoices | Added; signed-in verification blocked |
| Agent rules | Sender, tone, approvals, digest, Save/Discard | Validate, save, show unsaved changes and log updates | Sender email added; labeled controls; timezone/amount validation; sticky bar, pending state and Retry | Fixed in code; actual save verification blocked |
| Authentication | Protected redirect and return | Redirect signed-out users to sign-in with safe destination | /invoices redirects to /auth with invoice destination; allowlist tested against external redirects | Browser and tests passed |
| Authentication | Sign-in/sign-up/forgot modes | Show correct forms and confirmation handling | All modes tested in browser; existing email actions retained with pending feedback | Forms passed; actual email/login verification blocked |
| Authentication | Google sign-in | Complete provider sign-in and return | Existing direct Supabase Google call retained with destination; provider configuration cannot be verified here | Not verified; external Google configuration required |
| Authentication | Password reset | Require recovery link before password change | Normal visit shows request-fresh-link state; recovery form added with pending/Retry | Public guard passed; email recovery flow not verified |
| Shared data | More than 1000 invoices and cross-page refresh | No silent truncation; refresh affected lists after mutations | Paginated reads return 1101 test rows; shared query invalidation used throughout | Fixed; tests passed; live multi-page verification blocked |
| Security | Owner-only changes and server checks | Enforce RLS and prevent closed-invoice reminders | Existing owner RLS retained; new RPCs authenticate and lock owner invoice rows; anonymous execution revoked | Applied; live cross-account testing not available |
| Console / network | Public-page requests | No app errors or failed requests | None observed in four-width public browser checks | Passed publicly; authenticated/provider requests unverified |

## Remaining checks and setup

- A signed-in owner should verify real imports, approvals, call logging, settings saves, payment/Undo/Reopen and immediate cross-page counts; this report does not imply these were exercised live.
- Direct email, scheduled digests and test sending still require verified sender/provider setup; disabled controls make this limitation explicit.
- Google sign-in needs the Supabase provider configuration and allowed redirect URLs checked externally.
- Privacy/Terms are pilot placeholders. Contact has no invented email address.
- Supabase reports a pre-existing warning: leaked-password protection is disabled. No authentication security setting was silently changed.
- Imports still consist of several database operations rather than one transaction; a partial network failure needs review before retrying, so retry-safe all-or-nothing import remains an audit limitation.
