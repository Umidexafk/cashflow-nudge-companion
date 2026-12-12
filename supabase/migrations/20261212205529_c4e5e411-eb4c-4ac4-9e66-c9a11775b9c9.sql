ALTER TABLE public.agent_settings ADD COLUMN ai_daily_limit integer NOT NULL DEFAULT 40 CHECK (ai_daily_limit BETWEEN 0 AND 40), ADD COLUMN style_notes text NOT NULL DEFAULT '';
ALTER TABLE public.messages ADD COLUMN source text, ADD COLUMN regeneration_count integer NOT NULL DEFAULT 0, ADD COLUMN ai_request_id uuid;
CREATE TABLE public.ai_requests (id uuid NOT NULL, user_id uuid NOT NULL, invoice_ids uuid[] NOT NULL DEFAULT '{}', message_id uuid, use_template boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id,id));
GRANT SELECT ON public.ai_requests TO authenticated; GRANT ALL ON public.ai_requests TO service_role;
ALTER TABLE public.ai_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read own AI requests" ON public.ai_requests FOR SELECT TO authenticated USING (user_id=auth.uid());
CREATE TABLE public.ai_usage (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, request_id uuid NOT NULL, invoice_id uuid NOT NULL REFERENCES public.invoices(id), function text NOT NULL, model text NOT NULL, source text NOT NULL DEFAULT 'ai', latency_ms integer NOT NULL DEFAULT 0, status text NOT NULL DEFAULT 'running', input_fields text[] NOT NULL DEFAULT '{}', reason text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(user_id,request_id,invoice_id,function));
GRANT SELECT ON public.ai_usage TO authenticated; GRANT ALL ON public.ai_usage TO service_role;
ALTER TABLE public.ai_usage ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read own AI usage" ON public.ai_usage FOR SELECT TO authenticated USING(user_id=auth.uid());
CREATE INDEX ai_usage_owner_date ON public.ai_usage(user_id,created_at); CREATE INDEX ai_usage_invoice ON public.ai_usage(invoice_id);
CREATE FUNCTION public.stamp_ai_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN NEW.updated_at:=now(); RETURN NEW; END $$;
CREATE TRIGGER stamp_ai_usage BEFORE UPDATE ON public.ai_usage FOR EACH ROW EXECUTE FUNCTION public.stamp_ai_updated_at();
CREATE TRIGGER stamp_ai_requests BEFORE UPDATE ON public.ai_requests FOR EACH ROW EXECUTE FUNCTION public.stamp_ai_updated_at();
CREATE FUNCTION public.reserve_ai_attempt(p_user_id uuid,p_request_id uuid,p_invoice_id uuid,p_function text,p_model text,p_input_fields text[],p_message_id uuid DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE lim integer; zone text; used integer; attempt uuid; m public.messages%ROWTYPE;
BEGIN
PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text,0));
IF NOT EXISTS(SELECT 1 FROM public.invoices WHERE id=p_invoice_id AND user_id=p_user_id) THEN RAISE EXCEPTION 'Invoice not found'; END IF;
IF EXISTS(SELECT 1 FROM public.ai_usage WHERE user_id=p_user_id AND request_id=p_request_id AND invoice_id=p_invoice_id AND function=p_function) THEN RETURN NULL; END IF;
SELECT ai_daily_limit,timezone INTO lim,zone FROM public.agent_settings WHERE user_id=p_user_id; lim:=coalesce(lim,40); zone:=coalesce(zone,'UTC');
SELECT count(*) INTO used FROM public.ai_usage WHERE user_id=p_user_id AND created_at >= ((now() AT TIME ZONE zone)::date::timestamp AT TIME ZONE zone);
IF used >= lim THEN RETURN NULL; END IF;
IF p_message_id IS NOT NULL THEN SELECT * INTO m FROM public.messages WHERE id=p_message_id AND user_id=p_user_id AND invoice_id=p_invoice_id FOR UPDATE; IF NOT FOUND OR m.status <> 'pending_approval' OR m.regeneration_count >= 3 THEN RAISE EXCEPTION 'This draft cannot be regenerated'; END IF; UPDATE public.messages SET regeneration_count=regeneration_count+1,ai_request_id=p_request_id WHERE id=m.id; END IF;
INSERT INTO public.ai_usage(user_id,request_id,invoice_id,function,model,input_fields) VALUES(p_user_id,p_request_id,p_invoice_id,p_function,p_model,p_input_fields) RETURNING id INTO attempt;
RETURN attempt;
END $$;
REVOKE ALL ON FUNCTION public.reserve_ai_attempt(uuid,uuid,uuid,text,text,text[],uuid) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.reserve_ai_attempt(uuid,uuid,uuid,text,text,text[],uuid) TO service_role;
CREATE FUNCTION public.save_ai_draft(p_user_id uuid,p_request_id uuid,p_invoice_id uuid,p_step integer,p_amount numeric,p_due_date date,p_subject text,p_body text,p_template text,p_source text,p_reason text,p_message_id uuid DEFAULT NULL) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE i public.invoices%ROWTYPE; r public.ai_requests%ROWTYPE; m public.messages%ROWTYPE; chosen text; chosen_source text;
BEGIN
SELECT * INTO r FROM public.ai_requests WHERE user_id=p_user_id AND id=p_request_id FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'AI request not found'; END IF;
IF NOT (p_invoice_id=ANY(r.invoice_ids)) THEN RAISE EXCEPTION 'Invoice not in request'; END IF;
SELECT * INTO i FROM public.invoices WHERE id=p_invoice_id AND user_id=p_user_id FOR UPDATE;
IF NOT FOUND OR i.status NOT IN ('open','promised') OR i.promised_date >= current_date OR i.reminders_sent <> p_step OR i.amount <> p_amount OR i.due_date <> p_due_date THEN RETURN false; END IF;
chosen:=CASE WHEN r.use_template THEN p_template ELSE p_body END; chosen_source:=CASE WHEN r.use_template THEN 'template' ELSE p_source END;
IF p_message_id IS NOT NULL THEN
 SELECT * INTO m FROM public.messages WHERE id=p_message_id AND user_id=p_user_id AND invoice_id=i.id FOR UPDATE;
 IF NOT FOUND OR m.status<>'pending_approval' OR m.ai_request_id IS DISTINCT FROM p_request_id THEN RETURN false; END IF;
 UPDATE public.messages SET subject=p_subject,body=chosen,source=chosen_source,risk_reason=p_reason WHERE id=m.id;
ELSE
 SELECT * INTO m FROM public.messages WHERE invoice_id=i.id AND user_id=p_user_id AND direction='outbound' AND status IN ('pending_approval','approved','queued','scheduled','draft') LIMIT 1;
 IF FOUND THEN
  IF m.ai_request_id=p_request_id AND m.status='pending_approval' AND r.use_template AND m.source='ai' THEN UPDATE public.messages SET body=p_template,source='template',risk_reason='Template chosen by you' WHERE id=m.id;
  ELSE RETURN false; END IF;
 ELSE
  INSERT INTO public.messages(user_id,invoice_id,direction,channel,subject,body,status,source,ai_request_id,risk_reason) VALUES(p_user_id,i.id,'outbound','email',p_subject,chosen,'pending_approval',chosen_source,p_request_id,p_reason);
 END IF;
END IF;
INSERT INTO public.agent_actions(user_id,invoice_id,actor,action,details) VALUES(p_user_id,i.id,'agent','drafted_reminder',i.invoice_number || ': ' || chosen_source || ' draft saved for approval. ' || coalesce(p_reason,''));
RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.save_ai_draft(uuid,uuid,uuid,integer,numeric,date,text,text,text,text,text,uuid) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.save_ai_draft(uuid,uuid,uuid,integer,numeric,date,text,text,text,text,text,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.record_invoice_reply(p_invoice_id uuid,p_text text,p_category text,p_summary text,p_check_date date DEFAULT NULL) RETURNS text LANGUAGE plpgsql SET search_path=public AS $$
DECLARE i public.invoices%ROWTYPE; cat text; next_status text;
BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
cat:=CASE p_category WHEN 'paid' THEN 'already_paid' WHEN 'need_more_time' THEN 'needs_more_time_or_payment_plan' WHEN 'other' THEN 'unclear' ELSE p_category END;
IF cat NOT IN ('promise_to_pay','already_paid','dispute','wrong_person','needs_more_time_or_payment_plan','asks_for_copy_or_payment_details','stop_contact_request','legal_threat_or_angry','out_of_office','unclear','unrelated_to_invoice') OR length(trim(p_text))=0 OR length(p_text)>5000 THEN RAISE EXCEPTION 'Invalid reply'; END IF;
SELECT * INTO i FROM public.invoices WHERE id=p_invoice_id AND user_id=auth.uid() FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Invoice not found'; END IF;
next_status:=CASE WHEN i.status IN ('paid','stopped') THEN i.status WHEN cat='already_paid' THEN 'possibly_paid' WHEN cat IN ('dispute','legal_threat_or_angry') THEN 'disputed' WHEN cat='wrong_person' THEN 'wrong_contact' WHEN cat='stop_contact_request' THEN 'stopped' ELSE 'promised' END;
INSERT INTO public.messages(user_id,invoice_id,direction,body,status,classification) VALUES(auth.uid(),i.id,'inbound',p_text,'received',p_category);
UPDATE public.invoices SET status=next_status,promised_date=CASE WHEN i.status IN ('paid','stopped') THEN i.promised_date WHEN next_status='promised' THEN coalesce(p_check_date,current_date+7) ELSE NULL END,notes=concat_ws(E'\n',i.notes,current_date::text || ': ' || p_summary) WHERE id=i.id;
IF i.status NOT IN ('paid','stopped') THEN UPDATE public.messages SET status='cancelled - reply' WHERE invoice_id=i.id AND user_id=auth.uid() AND direction='outbound' AND status IN ('pending_approval','approved','scheduled','queued','draft'); END IF;
INSERT INTO public.agent_actions(user_id,invoice_id,actor,action,details) VALUES(auth.uid(),i.id,'agent','classified_reply',i.invoice_number || ': reply sorted as ' || replace(cat,'_',' ') || '. ' || p_summary || CASE WHEN i.status IN ('paid','stopped') THEN ' Closed status preserved.' ELSE ' Reminders paused for review.' END);
RETURN next_status;
END $$;
CREATE FUNCTION public.confirm_reply_date(p_invoice_id uuid,p_date date) RETURNS void LANGUAGE plpgsql SET search_path=public AS $$ DECLARE i public.invoices%ROWTYPE; BEGIN IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF; SELECT * INTO i FROM public.invoices WHERE id=p_invoice_id AND user_id=auth.uid() FOR UPDATE; IF NOT FOUND OR i.status<>'promised' OR p_date<current_date THEN RAISE EXCEPTION 'Choose a current or future date on a paused reply'; END IF; UPDATE public.invoices SET promised_date=p_date WHERE id=i.id; INSERT INTO public.agent_actions(user_id,invoice_id,actor,action,details) VALUES(auth.uid(),i.id,'you','confirmed_reply_date',i.invoice_number || ': you confirmed check date ' || p_date); END $$;
REVOKE ALL ON FUNCTION public.confirm_reply_date(uuid,date) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.confirm_reply_date(uuid,date) TO authenticated;
CREATE FUNCTION public.clear_edited_ai_request() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN IF current_user <> 'service_role' AND NEW.body IS DISTINCT FROM OLD.body THEN NEW.ai_request_id:=NULL; END IF; RETURN NEW; END $$;
CREATE TRIGGER clear_edited_ai_request BEFORE UPDATE ON public.messages FOR EACH ROW EXECUTE FUNCTION public.clear_edited_ai_request();