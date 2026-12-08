CREATE OR REPLACE FUNCTION public.restore_primary_portal_admin_on_auth_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.email_confirmed_at IS NULL
     OR lower(coalesce(NEW.email, '')) NOT IN ('john.zontos@gmail.com', 'johnz@geniusnet.gr') THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.profiles (id, email, full_name, avatar_url, customer_id, provider)
  VALUES (
    NEW.id, NEW.email,
    coalesce(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    NEW.raw_user_meta_data->>'avatar_url', NULL,
    coalesce(NEW.raw_app_meta_data->>'provider', 'email')
  )
  ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, customer_id = NULL;

  INSERT INTO public.user_roles (user_id, role)
  SELECT NEW.id, role FROM unnest(ARRAY[
    'admin'::public.app_role,
    'customer_admin'::public.app_role,
    'customer_user'::public.app_role
  ]) AS role
  ON CONFLICT (user_id, role) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.restore_primary_portal_admin_on_auth_change() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.restore_primary_portal_admin_on_auth_change() TO service_role;

DROP TRIGGER IF EXISTS zz_restore_primary_portal_admin ON auth.users;
CREATE TRIGGER zz_restore_primary_portal_admin
AFTER INSERT OR UPDATE OF email, email_confirmed_at ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.restore_primary_portal_admin_on_auth_change();

CREATE OR REPLACE FUNCTION public.protect_primary_portal_admin_roles()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Parent auth rows are already gone during ON DELETE CASCADE. Allow cleanup
  -- only then; a direct role removal for an existing administrator is blocked.
  IF EXISTS (
    SELECT 1 FROM auth.users
    WHERE id = OLD.user_id
      AND lower(email) IN ('john.zontos@gmail.com', 'johnz@geniusnet.gr')
  ) AND OLD.role IN ('admin'::public.app_role, 'customer_admin'::public.app_role) THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'The primary portal administrator roles cannot be removed or changed';
    ELSIF NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'The primary portal administrator roles cannot be removed or changed';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.protect_primary_portal_admin_roles() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.protect_primary_portal_admin_roles() TO service_role;