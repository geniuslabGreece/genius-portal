ALTER TABLE public.customers ADD COLUMN tax_office text, ADD COLUMN erp_name text, ADD COLUMN erp_serial_number text, ADD COLUMN watchguard_number text, ADD COLUMN company_details_completed_at timestamptz;
CREATE OR REPLACE FUNCTION public.complete_company_registration(_details jsonb, _customer_id uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid uuid := auth.uid(); _email text; _domain text; _verified timestamptz; _admin boolean; _cid uuid; _matched uuid; _field text; _value text;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Απαιτείται σύνδεση.'; END IF;
  SELECT lower(email), email_confirmed_at INTO _email, _verified FROM auth.users WHERE id = _uid;
  IF _verified IS NULL THEN RAISE EXCEPTION 'Επιβεβαιώστε πρώτα το email σας.'; END IF;
  _domain := split_part(_email, '@', 2); _admin := public.is_admin(_uid);
  IF NOT _admin AND (public.is_generic_email_domain(_domain) OR _domain !~ '^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$') THEN RAISE EXCEPTION 'Χρησιμοποιήστε email του εταιρικού σας domain.'; END IF;
  IF _details IS NULL OR jsonb_typeof(_details) <> 'object' THEN RAISE EXCEPTION 'Μη έγκυρα εταιρικά στοιχεία.'; END IF;
  FOREACH _field IN ARRAY ARRAY['name','vat_number','tax_office','email','phone','address'] LOOP
    IF jsonb_typeof(_details->_field) IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'Υποχρεωτικό πεδίο: %', _field; END IF;
    _value := btrim(_details->>_field);
    IF _value = '' OR length(_value) > (CASE WHEN _field = 'address' THEN 500 ELSE 255 END) THEN RAISE EXCEPTION 'Μη έγκυρο υποχρεωτικό πεδίο: %', _field; END IF;
  END LOOP;
  IF btrim(_details->>'vat_number') !~ '^[0-9]{9}$' THEN RAISE EXCEPTION 'Το ΑΦΜ πρέπει να έχει 9 ψηφία.'; END IF;
  IF btrim(_details->>'email') !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN RAISE EXCEPTION 'Μη έγκυρο email εταιρείας.'; END IF;
  IF NOT _admin AND lower(split_part(btrim(_details->>'email'), '@', 2)) <> _domain THEN RAISE EXCEPTION 'Το email εταιρείας πρέπει να ανήκει στο domain του λογαριασμού σας.'; END IF;
  IF btrim(_details->>'phone') !~ '^\+?[0-9 ()-]{7,30}$' THEN RAISE EXCEPTION 'Μη έγκυρο τηλέφωνο.'; END IF;
  FOREACH _field IN ARRAY ARRAY['erp_name','erp_serial_number','watchguard_number'] LOOP
    IF _details ? _field AND (jsonb_typeof(_details->_field) <> 'string' OR length(_details->>_field) > 255) THEN RAISE EXCEPTION 'Μη έγκυρο προαιρετικό πεδίο: %', _field; END IF;
  END LOOP;
  PERFORM pg_advisory_xact_lock(hashtextextended('company-domain:' || _domain, 0));
  PERFORM pg_advisory_xact_lock(hashtextextended('company-vat:' || btrim(_details->>'vat_number'), 0));
  IF _customer_id IS NOT NULL THEN
    IF NOT _admin AND NOT public.is_customer_admin_for(_uid, _customer_id) THEN RAISE EXCEPTION 'Δεν έχετε δικαίωμα αλλαγής αυτής της εταιρείας.'; END IF;
    _cid := _customer_id;
  ELSE
    SELECT customer_id INTO _cid FROM public.profiles WHERE id = _uid;
    IF _cid IS NULL THEN _cid := public.match_customer_for_domain(_domain); END IF;
  END IF;
  IF _cid IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.customers WHERE id = _cid) THEN RAISE EXCEPTION 'Η εταιρεία δεν υπάρχει.'; END IF;
  IF NOT _admin AND _cid IS NOT NULL AND EXISTS (SELECT 1 FROM public.customers WHERE id = _cid AND company_details_completed_at IS NOT NULL) THEN
    IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _uid AND customer_id = _cid) AND public.match_customer_for_domain(_domain) IS DISTINCT FROM _cid THEN RAISE EXCEPTION 'Δεν έχετε πρόσβαση σε αυτή την εταιρεία.'; END IF;
  ELSE
    IF EXISTS (SELECT 1 FROM public.customers WHERE vat_number = btrim(_details->>'vat_number') AND id IS DISTINCT FROM _cid) THEN RAISE EXCEPTION 'Το ΑΦΜ υπάρχει ήδη. Επικοινωνήστε με τον διαχειριστή για σύνδεση του domain σας.'; END IF;
    IF _cid IS NULL THEN
      INSERT INTO public.customers (name,vat_number,tax_office,email,phone,address,erp_name,erp_serial_number,watchguard_number,company_details_completed_at)
      VALUES (btrim(_details->>'name'),btrim(_details->>'vat_number'),btrim(_details->>'tax_office'),lower(btrim(_details->>'email')),btrim(_details->>'phone'),btrim(_details->>'address'),nullif(btrim(_details->>'erp_name'),''),nullif(btrim(_details->>'erp_serial_number'),''),nullif(btrim(_details->>'watchguard_number'),''),now()) RETURNING id INTO _cid;
    ELSE
      UPDATE public.customers SET name=btrim(_details->>'name'),vat_number=btrim(_details->>'vat_number'),tax_office=btrim(_details->>'tax_office'),email=lower(btrim(_details->>'email')),phone=btrim(_details->>'phone'),address=btrim(_details->>'address'),erp_name=nullif(btrim(_details->>'erp_name'),''),erp_serial_number=nullif(btrim(_details->>'erp_serial_number'),''),watchguard_number=nullif(btrim(_details->>'watchguard_number'),''),company_details_completed_at=now() WHERE id=_cid;
    END IF;
  END IF;
  IF NOT _admin THEN
    _matched := public.match_customer_for_domain(_domain);
    IF _matched IS NOT NULL AND _matched <> _cid THEN RAISE EXCEPTION 'Το domain ανήκει ήδη σε άλλη εταιρεία.'; END IF;
    INSERT INTO public.customer_email_domains(customer_id,domain) VALUES (_cid,_domain) ON CONFLICT (domain) DO NOTHING;
    INSERT INTO public.profiles(id,email,customer_id) VALUES (_uid,_email,_cid) ON CONFLICT (id) DO UPDATE SET customer_id=EXCLUDED.customer_id;
    INSERT INTO public.user_roles(user_id,role) VALUES (_uid,'customer_user') ON CONFLICT (user_id,role) DO NOTHING;
  END IF;
  RETURN _cid;
END;
$$;
REVOKE ALL ON FUNCTION public.complete_company_registration(jsonb,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_company_registration(jsonb,uuid) TO authenticated;