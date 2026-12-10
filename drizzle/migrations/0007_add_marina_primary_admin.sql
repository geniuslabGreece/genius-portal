CREATE OR REPLACE FUNCTION public.is_primary_portal_admin_email(_email text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT lower(coalesce(_email,'')) IN ('john.zontos@gmail.com','johnz@geniusnet.gr','marina@geniusnet.gr')
$$;

CREATE OR REPLACE FUNCTION public.keep_portal_admin_unbound()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  IF public.is_primary_portal_admin_email(NEW.email) THEN NEW.customer_id := NULL; END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.protect_primary_portal_admin_roles()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  IF EXISTS (SELECT 1 FROM auth.users WHERE id = OLD.user_id AND public.is_primary_portal_admin_email(email))
     AND OLD.role IN ('admin'::public.app_role, 'customer_admin'::public.app_role) THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'The primary portal administrator roles cannot be removed or changed';
    ELSIF NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'The primary portal administrator roles cannot be removed or changed';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.restore_primary_portal_admin_on_auth_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  IF NEW.email_confirmed_at IS NULL OR NOT public.is_primary_portal_admin_email(NEW.email) THEN
    RETURN NEW;
  END IF;
  INSERT INTO public.profiles (id, email, full_name, avatar_url, customer_id, provider)
  VALUES (NEW.id, NEW.email,
    coalesce(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    NEW.raw_user_meta_data->>'avatar_url', NULL,
    coalesce(NEW.raw_app_meta_data->>'provider', 'email'))
  ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, customer_id = NULL;
  INSERT INTO public.user_roles (user_id, role)
  SELECT NEW.id, role FROM unnest(ARRAY['admin'::public.app_role,'customer_admin'::public.app_role,'customer_user'::public.app_role]) AS role
  ON CONFLICT (user_id, role) DO NOTHING;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.restore_primary_portal_admin_on_auth_change() FROM PUBLIC, anon, authenticated;

-- Apply now if the account already exists and is verified
INSERT INTO public.user_roles (user_id, role)
SELECT u.id, r FROM auth.users u, unnest(ARRAY['admin'::public.app_role,'customer_admin'::public.app_role,'customer_user'::public.app_role]) r
WHERE public.is_primary_portal_admin_email(u.email) AND u.email_confirmed_at IS NOT NULL
ON CONFLICT (user_id, role) DO NOTHING;
UPDATE public.profiles SET customer_id = NULL WHERE public.is_primary_portal_admin_email(email);