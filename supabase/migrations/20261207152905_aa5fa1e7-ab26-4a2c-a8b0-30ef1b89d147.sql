ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS cancelled_from_status text;
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS paid_previous_received numeric;
CREATE OR REPLACE FUNCTION public.invoice_payment_before() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 IF TG_OP = 'UPDATE' AND OLD.status = 'paid' AND NEW.status <> 'paid' AND coalesce(current_setting('paidup.reopen', true), '') <> 'yes' THEN RAISE EXCEPTION 'Use Reopen to reopen a paid invoice'; END IF;
 IF NEW.status = 'paid' AND (TG_OP = 'INSERT' OR OLD.status <> 'paid') THEN
  NEW.paid_at := coalesce(NEW.paid_at, now());
  NEW.paid_by := coalesce(auth.uid(), NEW.user_id);
  NEW.paid_by_label := coalesce(nullif(NEW.paid_by_label,''), auth.jwt()->>'email', 'Owner');
  IF TG_OP = 'UPDATE' THEN
   NEW.status_before_paid := OLD.status;
   NEW.paid_previous_received := OLD.amount_received;
   NEW.original_amount := coalesce(OLD.original_amount, OLD.amount);
   NEW.amount_received := OLD.amount_received + OLD.amount;
  ELSE
   NEW.original_amount := coalesce(NEW.original_amount, NEW.amount);
   NEW.amount_received := NEW.amount;
   NEW.paid_previous_received := 0;
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER invoice_payment_before BEFORE INSERT OR UPDATE ON public.invoices FOR EACH ROW EXECUTE FUNCTION public.invoice_payment_before();
CREATE OR REPLACE FUNCTION public.invoice_payment_after() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE n integer;
BEGIN
 IF NEW.status = 'paid' AND (TG_OP = 'INSERT' OR OLD.status <> 'paid') THEN
  UPDATE public.messages SET cancelled_from_status = status, status = 'cancelled - paid' WHERE invoice_id = NEW.id AND user_id = NEW.user_id AND direction = 'outbound' AND status IN ('pending_approval','approved','scheduled','queued','draft');
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO public.agent_actions(user_id, invoice_id, actor, action, details) VALUES (NEW.user_id,NEW.id,coalesce(NEW.paid_by_label,'Owner'),'marked_paid','Marked paid: ' || NEW.invoice_number || '. ' || n || ' queued messages cancelled.');
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER invoice_payment_after AFTER INSERT OR UPDATE ON public.invoices FOR EACH ROW EXECUTE FUNCTION public.invoice_payment_after();
CREATE OR REPLACE FUNCTION public.guard_paid_messages() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 PERFORM id FROM public.invoices WHERE id = NEW.invoice_id AND user_id = NEW.user_id FOR UPDATE;
 IF NEW.direction = 'outbound' AND NEW.status IN ('pending_approval','approved','scheduled','queued','draft','sent') AND EXISTS (SELECT 1 FROM public.invoices WHERE id = NEW.invoice_id AND user_id = NEW.user_id AND status = 'paid') THEN
  RAISE EXCEPTION 'Paid invoices cannot receive reminders';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_paid_messages BEFORE INSERT OR UPDATE ON public.messages FOR EACH ROW EXECUTE FUNCTION public.guard_paid_messages();
CREATE OR REPLACE FUNCTION public.invoice_payment(p_invoice_id uuid, p_mode text, p_received numeric DEFAULT NULL, p_confirmed boolean DEFAULT false) RETURNS integer LANGUAGE plpgsql SET search_path = public AS $$
DECLARE i public.invoices%ROWTYPE; n integer := 0; restored text;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
 SELECT * INTO i FROM public.invoices WHERE id = p_invoice_id AND user_id = auth.uid() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Invoice not found'; END IF;
 IF p_mode IN ('undo','reopen') THEN
  IF i.status <> 'paid' THEN RAISE EXCEPTION 'Invoice is not paid'; END IF;
  IF p_mode = 'undo' AND (i.paid_at IS NULL OR now() > i.paid_at + interval '10 seconds' OR i.paid_by <> auth.uid()) THEN RAISE EXCEPTION 'Undo expired. Use Reopen instead'; END IF;
  PERFORM set_config('paidup.reopen','yes',true);
  restored := coalesce(i.status_before_paid,'open');
  IF p_mode = 'reopen' THEN
   IF i.promised_date >= current_date THEN restored := 'promised';
   ELSIF restored IN ('paid','possibly_paid','promised') THEN restored := 'open'; END IF;
  END IF;
  UPDATE public.invoices SET status = restored, paid_at = NULL, paid_by = NULL, paid_by_label = NULL, status_before_paid = NULL, amount_received = coalesce(i.paid_previous_received,0), confirmed_unpaid_at = NULL WHERE id = i.id;
  IF p_mode = 'undo' THEN
   UPDATE public.messages SET status = cancelled_from_status, cancelled_from_status = NULL WHERE invoice_id = i.id AND user_id = auth.uid() AND status = 'cancelled - paid' AND cancelled_from_status IS NOT NULL;
   GET DIAGNOSTICS n = ROW_COUNT;
  END IF;
  INSERT INTO public.agent_actions(user_id,invoice_id,actor,action,details) VALUES(auth.uid(),i.id,'you',CASE WHEN p_mode = 'undo' THEN 'undo_paid' ELSE 'reopened' END,CASE WHEN p_mode = 'undo' THEN 'Undid Marked paid: ' ELSE 'Reopened: ' END || i.invoice_number || '. Previously sent steps preserved.');
 ELSIF p_mode = 'pay' THEN
  IF i.status = 'paid' THEN RAISE EXCEPTION 'Invoice is already paid'; END IF;
  IF p_received IS NOT NULL AND (p_received <= 0 OR p_received > i.amount) THEN RAISE EXCEPTION 'Enter a payment above zero and no larger than the balance'; END IF;
  IF NOT p_confirmed AND (i.promised_date IS NOT NULL OR EXISTS (SELECT 1 FROM public.messages m WHERE m.invoice_id = i.id AND m.direction = 'inbound' AND NOT EXISTS (SELECT 1 FROM public.messages o WHERE o.invoice_id = i.id AND o.direction = 'outbound' AND o.status = 'sent' AND o.created_at > m.created_at))) THEN RAISE EXCEPTION 'Confirm the payment despite the promise or unanswered reply'; END IF;
  IF p_received IS NULL OR p_received = i.amount THEN
   SELECT count(*) INTO n FROM public.messages WHERE invoice_id = i.id AND direction = 'outbound' AND status IN ('pending_approval','approved','scheduled','queued','draft');
   UPDATE public.invoices SET status = 'paid', paid_at = now(), paid_by_label = coalesce(auth.jwt()->>'email','Owner') WHERE id = i.id;
  ELSE
   UPDATE public.invoices SET amount = round(amount - p_received,2), original_amount = coalesce(original_amount,amount), amount_received = amount_received + p_received WHERE id = i.id;
   INSERT INTO public.agent_actions(user_id,invoice_id,actor,action,details) VALUES(auth.uid(),i.id,'you','partial_payment','Received ' || p_received || ' on ' || i.invoice_number || '; balance ' || (i.amount-p_received) || '. Follow-ups continue for the remainder.');
  END IF;
 ELSE RAISE EXCEPTION 'Unknown payment action'; END IF;
 RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.invoice_payment(uuid,text,numeric,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.invoice_payment(uuid,text,numeric,boolean) TO authenticated;
REVOKE ALL ON FUNCTION public.invoice_payment_before(), public.invoice_payment_after(), public.guard_paid_messages() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.invoice_payment_before(), public.invoice_payment_after(), public.guard_paid_messages() TO authenticated, service_role;