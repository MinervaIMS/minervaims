CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $f$ SELECT (_user_id = auth.uid() OR auth.uid() IS NULL) AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $f$;

CREATE OR REPLACE FUNCTION public.is_staff(_user_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $f$ SELECT (_user_id = auth.uid() OR auth.uid() IS NULL) AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role NOT IN ('member','pending','candidate')) $f$;

CREATE OR REPLACE FUNCTION public.is_full_access(_user_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $f$ SELECT (_user_id = auth.uid() OR auth.uid() IS NULL) AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('admin','president','vice_president','head_of_asset_management')) $f$;

CREATE OR REPLACE FUNCTION public.is_board_member(_user_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $f$
  SELECT (_user_id = auth.uid() OR auth.uid() IS NULL) AND (
    (SELECT email FROM auth.users WHERE id = _user_id) = 'as.minerva@unibocconi.it'
    OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id
      AND role IN ('admin','president','vice_president','head_of_asset_management',
                   'head_of_division','head_of_media','head_of_operations',
                   'head_of_equity','head_of_investment','head_of_macro','head_of_portfolio','head_of_quant')))
$f$;

DROP POLICY IF EXISTS "Events readable when signed in" ON public.events;
CREATE POLICY "Events readable when signed in" ON public.events FOR SELECT TO authenticated
USING (
  public.is_staff((select auth.uid()))
  OR (event_type <> 'alumni_call' AND (show_on_website OR registration_enabled))
  OR (event_type <> 'alumni_call' AND registration_audience = 'members' AND public.has_role((select auth.uid()), 'member'))
);

CREATE OR REPLACE FUNCTION public.sync_applicant_role()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $f$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = NEW.user_id AND u.email_confirmed_at IS NOT NULL) THEN
    RETURN NEW;
  END IF;
  DELETE FROM public.user_roles WHERE user_id = NEW.user_id AND role IN ('member','pending');
  INSERT INTO public.user_roles (user_id, role, division)
  VALUES (NEW.user_id, 'candidate'::app_role, NULL::org_division)
  ON CONFLICT (user_id, role) DO NOTHING;
  RETURN NEW;
END;
$f$;

CREATE OR REPLACE FUNCTION public.application_email_to_newsletter()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $f$
BEGIN
  IF NEW.email IS NOT NULL AND NEW.email <> ''
     AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id = NEW.user_id AND u.email_confirmed_at IS NOT NULL) THEN
    INSERT INTO public.newsletter_subscribers (email, consent, source)
    VALUES (lower(trim(NEW.email)), true, 'application')
    ON CONFLICT (email) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$f$;

CREATE OR REPLACE FUNCTION public.assign_applicant_role_on_confirm()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $f$
BEGIN
  IF NEW.email_confirmed_at IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM public.applications a WHERE a.user_id = NEW.id)
       AND NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = NEW.id AND ur.role NOT IN ('member','pending','candidate')) THEN
      DELETE FROM public.user_roles WHERE user_id = NEW.id AND role IN ('member','pending');
      IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = NEW.id AND role = 'candidate') THEN
        INSERT INTO public.user_roles (user_id, role, division) VALUES (NEW.id, 'candidate', NULL);
      END IF;
    END IF;
    INSERT INTO public.newsletter_subscribers (email, consent, source)
    SELECT DISTINCT lower(trim(a.email)), true, 'application' FROM public.applications a
     WHERE a.user_id = NEW.id AND coalesce(a.email,'') <> ''
    ON CONFLICT (email) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$f$;

CREATE OR REPLACE FUNCTION public.event_registration_link_member()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $f$
DECLARE r record;
BEGIN
  IF NEW.member_link IN ('manual', 'none') THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND NEW.member_id IS NOT NULL
     AND NEW.user_id IS NOT DISTINCT FROM OLD.user_id
     AND lower(btrim(coalesce(NEW.email, ''))) = lower(btrim(coalesce(OLD.email, ''))) THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' AND NEW.member_id IS NOT NULL THEN
    NEW.member_link := coalesce(NEW.member_link, 'manual');
    RETURN NEW;
  END IF;
  -- Without a signed-in account the typed address proves nothing: staff link it.
  IF NEW.user_id IS NULL THEN
    NEW.member_id := NULL; NEW.member_link := NULL; RETURN NEW;
  END IF;
  SELECT * INTO r FROM public.match_member(NEW.user_id, NULL, NULL);
  IF r.member_id IS NOT NULL AND NOT r.ambiguous THEN
    NEW.member_id := r.member_id; NEW.member_link := r.how;
  ELSE
    NEW.member_id := NULL; NEW.member_link := NULL;
  END IF;
  RETURN NEW;
END;
$f$;