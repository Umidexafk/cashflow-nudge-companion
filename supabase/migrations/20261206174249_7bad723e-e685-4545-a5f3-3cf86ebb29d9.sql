ALTER TABLE public.agent_settings
  ADD COLUMN digest_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN digest_day int NOT NULL DEFAULT 1 CHECK (digest_day BETWEEN 0 AND 6),
  ADD COLUMN digest_hour int NOT NULL DEFAULT 8 CHECK (digest_hour BETWEEN 0 AND 23),
  ADD COLUMN timezone text NOT NULL DEFAULT 'UTC';

CREATE TABLE public.digest_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  week date NOT NULL,
  status text NOT NULL DEFAULT 'sent',
  sent_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, week)
);
GRANT SELECT ON public.digest_runs TO authenticated;
GRANT ALL ON public.digest_runs TO service_role;
ALTER TABLE public.digest_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read own digest runs" ON public.digest_runs FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE INDEX ON public.messages(invoice_id);
CREATE INDEX ON public.agent_actions(invoice_id);