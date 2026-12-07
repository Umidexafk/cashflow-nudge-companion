ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS sent_at timestamptz;
CREATE OR REPLACE FUNCTION public.stamp_message_sent_at() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 IF NEW.status = 'sent' AND (TG_OP = 'INSERT' OR OLD.status <> 'sent') THEN NEW.sent_at := now(); END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER stamp_message_sent_at BEFORE INSERT OR UPDATE ON public.messages FOR EACH ROW EXECUTE FUNCTION public.stamp_message_sent_at();
REVOKE ALL ON FUNCTION public.stamp_message_sent_at() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.stamp_message_sent_at() TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.invoice_payment_after() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE n integer;
BEGIN
 IF NEW.status = 'paid' AND (TG_OP = 'INSERT' OR OLD.status <> 'paid') THEN
  UPDATE public.messages SET cancelled_from_status = status, status = 'cancelled - paid' WHERE invoice_id = NEW.id AND user_id = NEW.user_id AND direction = 'outbound' AND status IN ('pending_approval','approved','scheduled','queued','draft');
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO public.agent_actions(user_id, invoice_id, actor, action, details) VALUES (NEW.user_id,NEW.id,coalesce(NEW.paid_by_label,'Owner'),'marked_paid','Marked paid: ' || NEW.invoice_number || '. ' || n || ' queued messages cancelled.');
 ELSIF TG_OP = 'UPDATE' AND NEW.status <> 'paid' AND OLD.amount IS DISTINCT FROM NEW.amount THEN
  UPDATE public.messages SET status = 'cancelled - balance changed' WHERE invoice_id = NEW.id AND user_id = NEW.user_id AND direction = 'outbound' AND status IN ('pending_approval','approved','scheduled','queued','draft');
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n > 0 THEN
   INSERT INTO public.agent_actions(user_id,invoice_id,actor,action,details) VALUES(NEW.user_id,NEW.id,'you','cancelled_outdated_drafts',n || ' outdated queued messages cancelled for ' || NEW.invoice_number || '; next draft will use balance ' || NEW.amount);
  END IF;
 END IF;
 RETURN NEW;
END $$;