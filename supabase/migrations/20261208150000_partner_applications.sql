-- Rekordo Map: studios apply to be listed ("Become a partner").
-- Visitors never touch the table: partner_apply() is the only way in for anon.
CREATE TABLE IF NOT EXISTS public.partner_applications (
  id            bigserial PRIMARY KEY,
  created_at    timestamptz NOT NULL DEFAULT now(),
  studio        text NOT NULL,
  city          text NOT NULL,
  categories    text[] NOT NULL DEFAULT '{}',
  contact_name  text,
  email         text,
  phone         text,
  website       text,
  message       text,
  plan          text,
  status        text NOT NULL DEFAULT 'new'
);
ALTER TABLE public.partner_applications ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.partner_apply(
  _studio text, _city text, _categories text[], _contact text,
  _email text, _phone text, _website text, _message text, _plan text)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _id bigint;
BEGIN
  IF length(trim(coalesce(_studio, ''))) < 2 OR length(trim(coalesce(_city, ''))) < 2 THEN
    RAISE EXCEPTION 'missing_fields';
  END IF;
  IF coalesce(_email, '') !~ '\S+@\S+\.\S+' AND length(regexp_replace(coalesce(_phone, ''), '\D', '', 'g')) < 6 THEN
    RAISE EXCEPTION 'missing_contact';
  END IF;
  IF (SELECT count(*) FROM partner_applications WHERE created_at > now() - interval '1 hour') >= 30 THEN
    RAISE EXCEPTION 'too_many_requests';
  END IF;
  INSERT INTO partner_applications (studio, city, categories, contact_name, email, phone, website, message, plan)
  VALUES (left(trim(_studio), 120), left(trim(_city), 80), coalesce(_categories[1:10], '{}'),
          left(_contact, 120), left(_email, 160), left(_phone, 40), left(_website, 200),
          left(_message, 1000), left(_plan, 20))
  RETURNING id INTO _id;
  RETURN _id;
END $$;
REVOKE ALL ON FUNCTION public.partner_apply(text, text, text[], text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.partner_apply(text, text, text[], text, text, text, text, text, text) TO anon, authenticated;
