ALTER TABLE public.invoices DROP CONSTRAINT IF EXISTS invoices_status_check;
ALTER TABLE public.invoices ADD CONSTRAINT invoices_status_check CHECK (status IN ('open','paid','disputed','promised','wrong_contact','handed_off','possibly_paid'));
CREATE UNIQUE INDEX IF NOT EXISTS invoices_user_number_idx ON public.invoices(user_id, invoice_number);