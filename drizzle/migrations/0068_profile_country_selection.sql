-- Persist the optional country selected during account creation.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  base text;
  candidate text;
  n int := 0;
  country text;
BEGIN
  base := lower(regexp_replace(coalesce(new.raw_user_meta_data->>'username', split_part(new.email,'@',1)), '[^a-zA-Z0-9_]', '', 'g'));
  IF char_length(base) < 3 THEN base := base || 'lifter'; END IF;
  base := left(base, 16);
  candidate := base;
  WHILE EXISTS (SELECT 1 FROM public.profiles WHERE username = candidate) LOOP
    n := n + 1;
    candidate := base || n::text;
  END LOOP;
  country := upper(nullif(new.raw_user_meta_data->>'country_code', ''));
  IF country !~ '^[A-Z]{2}$' THEN country := NULL; END IF;
  INSERT INTO public.profiles (id, username, display_name, country_code)
  VALUES (new.id, candidate, left(coalesce(new.raw_user_meta_data->>'display_name', candidate), 40), country);
  INSERT INTO public.user_roles (user_id, role) VALUES (new.id, 'user');
  RETURN new;
END;
$function$;
