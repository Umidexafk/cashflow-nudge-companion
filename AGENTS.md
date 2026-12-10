<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.

<!-- LOVABLE:END -->

## Linting

The `lint` script runs ESLint, then Oxlint with the strict rule set in
`tools/oxlint/strict.ts`, which `oxlint.config.ts` loads. Run it after
changing code and fix each finding in the code: do not disable a rule, add an
ignore, or add a cast to make it pass. The set is stricter than a usual React
setup: no `as` casts, `any` or `console`; named imports, not `import * as`;
return types on exports; braces on every `if`; explicit conditions
(`value !== null`, not `value`). Some rules read types, so fix type errors
first. `oxlint.config.ts` turns off the rules the starter files and
`src/components/ui/` break as shipped: add nothing to those lists. Oxlint
skips the files Lovable Cloud and Lovable Auth generate under
`src/integrations/`. Both tools skip the Lovable Emails files
(`src/routes/lovable/email/`, `src/routes/email/unsubscribe.ts`,
`src/lib/email-templates/`), companion apps (`expo/`, `mobile/`, `desktop/`),
`.lovable/` and agent tooling folders. The script reports ESLint errors only;
formatting is a warning, which `bunx eslint .` shows and `bunx eslint --fix .`
applies. Oxlint runs only after ESLint passes. When Lovable reports a `lint`
build error, that is this script failing after your last edit. The rules
belong to this project, so change one only when the user asks for a different
standard. Only Oxlint loads `tools/oxlint/`, `@cloudflare/oxlint-config`,
`@oxlint/plugins` and `oxlint-tsgolint`, so keep them even when a tool reports
them unused.

## Project rules

- Agent rule logic (when to remind, approval risk, reply→status, CSV mapping) lives in pure `src/lib/rules.ts` with tests in `src/test/rules.test.ts`; why: business rules must stay testable.
- AI calls go through `askJson` in `src/lib/ai.server.ts` with a zod strict schema; why: one structured-output path.
- Signed-in app pages live under `src/routes/_authenticated/` with `ssr: false`; why: data is read with the browser client under RLS.
- `src/generated/**` and `src/ai-gateway.types.ts` are SDK-generated and skipped by Oxlint; why: generated output, like src/integrations.
- Every agent or user action on invoices writes a row to `agent_actions`; why: required audit log.
- Digest figures come from pure helpers in `src/lib/rules.ts` (overdueSummary, callTodayList, callResultUpdate), never AI; why: numbers must be exact and testable.
- Weekly digest emails are de-duplicated by `digest_runs` unique (user_id, week); why: never send twice.
- Re-uploads are matched by invoice number via `planReupload`; missing invoices become `possibly_paid`, never `paid`; why: avoid chasing or wrongly closing invoices.

- Invoice payments use the owner-scoped `invoice_payment` RPC and payment triggers; why: cancellation, balance changes and auditing must be atomic across all payment paths.
- Full and partial payment controls share `InvoicePayment`; why: invoice and call-result flows need identical confirmation and Undo behavior.
- Invoice controls, pasted replies and draft review use owner-scoped atomic RPCs in `invoice-controls`; why: state, cancellation and audit must succeed together.
- The app shell owns shared query loading/errors and all reads use paginated `queries`; why: every screen uses complete consistent data and never hides failed reads as empty lists.
- Invoice detail uses a shared drawer and status chip; why: desktop and mobile expose the same actions and safety states.
- Sign-in return paths use an explicit app-path allowlist; why: protected links return safely without external redirects.
- Public reply samples stay local in `ReplyDemo`; why: the demo must never send client text or invoke AI.
