CREATE TABLE public.invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  invoice_number text NOT NULL,
  customer_name text NOT NULL,
  contact_name text,
  contact_email text,
  contact_phone text,
  amount numeric(12,2) NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'USD',
  due_date date NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','paid','disputed','promised','wrong_contact','handed_off')),
  promised_date date,
  paid_at timestamptz,
  notes text,
  reminders_sent int NOT NULL DEFAULT 0,
  last_reminded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  ap_email text, po_number text, pdf_url text, confirmed_unpaid_at timestamptz, issued_date date
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.invoices TO authenticated;
GRANT ALL ON public.invoices TO service_role;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own invoices" ON public.invoices FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  direction text NOT NULL CHECK (direction IN ('outbound','inbound')),
  channel text NOT NULL DEFAULT 'email',
  subject text,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'pending_approval' CHECK (status IN ('pending_approval','approved','sent','rejected','received')),
  risk_reason text,
  classification text CHECK (classification IN ('paid','dispute','need_more_time','wrong_person','other')),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.messages TO authenticated;
GRANT ALL ON public.messages TO service_role;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own messages" ON public.messages FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE TABLE public.agent_settings (
  user_id uuid PRIMARY KEY DEFAULT auth.uid(),
  company_name text NOT NULL DEFAULT 'My company',
  tone text NOT NULL DEFAULT 'friendly' CHECK (tone IN ('friendly','firm','formal')),
  first_reminder_days int NOT NULL DEFAULT 1,
  repeat_every_days int NOT NULL DEFAULT 7,
  max_reminders int NOT NULL DEFAULT 4,
  require_approval boolean NOT NULL DEFAULT true,
  handoff_amount numeric(12,2) NOT NULL DEFAULT 5000,
  updated_at timestamptz NOT NULL DEFAULT now(),
  owner_name text NOT NULL DEFAULT '',
  sender_email text NOT NULL DEFAULT ''
);
GRANT SELECT, INSERT, UPDATE ON public.agent_settings TO authenticated;
GRANT ALL ON public.agent_settings TO service_role;
ALTER TABLE public.agent_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own settings" ON public.agent_settings FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE TABLE public.agent_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  invoice_id uuid REFERENCES public.invoices(id) ON DELETE SET NULL,
  actor text NOT NULL DEFAULT 'agent',
  action text NOT NULL,
  details text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.agent_actions TO authenticated;
GRANT ALL ON public.agent_actions TO service_role;
ALTER TABLE public.agent_actions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read own log" ON public.agent_actions FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "write own log" ON public.agent_actions FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

CREATE INDEX ON public.invoices(user_id, status);
CREATE INDEX ON public.messages(user_id, status);
CREATE INDEX ON public.agent_actions(user_id, created_at DESC);