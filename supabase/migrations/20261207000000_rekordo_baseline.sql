-- =====================================================================
-- Rekordo — baseline schema (v0.2)
-- Fresh Supabase project. Replaces the 54 Lovable migrations.
--
-- Model: organization (one business) → members with roles → all business data scoped by org_id.
-- Every business table gets org_id DEFAULT current_org_id(), so the app never has to send it.
-- Subscription: organizations carry plan / status / trial end; writes are blocked when access lapsed,
-- reads stay open so a business never loses sight of its data.
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- ---------- enums ----------
CREATE TYPE public.org_role AS ENUM ('owner', 'manager', 'staff');
CREATE TYPE public.subscription_status AS ENUM ('trialing', 'active', 'past_due', 'canceled');

-- ---------- organizations & members ----------
CREATE TABLE public.organizations (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name                text NOT NULL,
  niche               text NOT NULL DEFAULT 'detail'
                      CHECK (niche IN ('detail','beauty','fitness','auto-service','auto-dealer')),
  plan                text NOT NULL DEFAULT 'pro' CHECK (plan IN ('lite','pro')),
  subscription_status public.subscription_status NOT NULL DEFAULT 'trialing',
  trial_ends_at       timestamptz NOT NULL DEFAULT (now() + interval '14 days'),
  current_period_end  timestamptz,
  stripe_customer_id  text UNIQUE,
  -- null = use the niche's default module set
  enabled_modules     text[],
  -- 'lite' = name/phone/notes; 'full' = hospitality profile (interests, drinks, language…)
  client_profile_level text NOT NULL DEFAULT 'full' CHECK (client_profile_level IN ('lite','full')),
  currency            text NOT NULL DEFAULT 'EUR',
  locale              text NOT NULL DEFAULT 'de',
  timezone            text NOT NULL DEFAULT 'Europe/Vienna',
  settings            jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.profiles (
  id              uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name       text,
  phone           text,
  secondary_email text,
  locale          text,
  active_org_id   uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.organization_members (
  org_id     uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role       public.org_role NOT NULL DEFAULT 'staff',
  staff_id   bigint, -- link to the staff card (FK added after staff exists)
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, user_id)
);
CREATE INDEX ON public.organization_members (user_id);

CREATE TABLE public.organization_invites (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  email       text NOT NULL,
  role        public.org_role NOT NULL DEFAULT 'staff',
  staff_id    bigint,
  token       text NOT NULL UNIQUE DEFAULT encode(extensions.gen_random_bytes(24), 'hex'),
  invited_by  uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  expires_at  timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  accepted_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- ---------- access helpers (SECURITY DEFINER avoids RLS recursion) ----------
CREATE OR REPLACE FUNCTION public.is_org_member(_org uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM organization_members WHERE org_id = _org AND user_id = auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.has_org_role(_org uuid, _roles public.org_role[])
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM organization_members
                 WHERE org_id = _org AND user_id = auth.uid() AND role = ANY(_roles));
$$;

-- Organization the current user is working in: profile.active_org_id, else their first membership.
CREATE OR REPLACE FUNCTION public.current_org_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(
    (SELECT p.active_org_id FROM profiles p
      WHERE p.id = auth.uid()
        AND EXISTS (SELECT 1 FROM organization_members m
                    WHERE m.org_id = p.active_org_id AND m.user_id = auth.uid())),
    (SELECT m.org_id FROM organization_members m
      WHERE m.user_id = auth.uid() ORDER BY m.created_at LIMIT 1)
  );
$$;

-- Paid, or trial still running.
CREATE OR REPLACE FUNCTION public.org_has_access(_org uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM organizations o
    WHERE o.id = _org
      AND (o.subscription_status = 'active'
           OR (o.subscription_status = 'trialing' AND o.trial_ends_at > now())
           OR (o.subscription_status = 'past_due' AND o.current_period_end + interval '3 days' > now()))
  );
$$;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TRIGGER organizations_updated_at BEFORE UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =====================================================================
-- Business tables (columns kept compatible with the current app)
-- =====================================================================

-- ---------- clients: the client card ----------
CREATE TABLE public.clients (
  id                    bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  org_id                uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_by            uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  name                  text NOT NULL,
  phone                 text,
  email                 text,
  customer_id           text,
  tags                  text[],
  special_notes         text,
  -- contact
  messenger_app         text,
  messenger_username    text,
  communication_language text,
  preferred_time        text,
  payment_preferences   text,
  -- hospitality profile (shown when organizations.client_profile_level = 'full')
  profile_photo         text,
  date_of_birth         date,
  gender                text,
  nationality           text,
  city                  text,
  occupation            text,
  work_preferences      text,
  hobbies               text[],
  interests             text[],
  favorite_coffee       text,
  favorite_tea          text,
  favorite_water        text,
  preferred_music       text,
  preferred_temperature text,
  -- detailing
  car_delivery_time     text,
  -- anything a niche or studio adds on top
  custom_fields         jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at            timestamptz DEFAULT now(),
  UNIQUE (org_id, customer_id)
);

-- ---------- vehicles: client cars (detail, auto service, dealer) ----------
CREATE TABLE public.vehicles (
  id              bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  org_id          uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  owner_id        bigint REFERENCES public.clients(id) ON DELETE SET NULL,
  brand           text NOT NULL,
  model           text NOT NULL,
  license_plate   text NOT NULL,
  year            integer,
  color           text,
  vin             text,
  mileage         integer,
  fuel_type       text,
  transmission    text,
  body_protection text,
  photos          text[] DEFAULT '{}',
  notes           text,
  custom_fields   jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at      timestamptz DEFAULT now()
);

-- ---------- services catalog ----------
CREATE TABLE public.services (
  id                bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  org_id            uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  name              text NOT NULL,
  description       text,
  category          text,
  price             numeric(10,2),
  duration_minutes  integer,
  -- legacy alias still read by the service dialogs; to be removed once the UI uses duration_minutes only
  duration_min      integer GENERATED ALWAYS AS (duration_minutes) STORED,
  cost_breakdown    jsonb DEFAULT '{}'::jsonb,
  materials         jsonb DEFAULT '[]'::jsonb,
  step_instructions text,
  is_active         boolean NOT NULL DEFAULT true,
  created_at        timestamptz DEFAULT now()
);

-- ---------- staff cards ----------
CREATE TABLE public.staff (
  id                          bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  org_id                      uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  name                        text NOT NULL,
  phone                       text,
  email                       text,
  role                        text,
  position                    text,
  job_position                text,
  payment_type                text DEFAULT 'hourly',
  hourly_rate                 numeric(10,2),
  daily_rate                  numeric(10,2),
  monthly_salary              numeric(10,2),
  id_number                   text,
  skills                      text[],
  date_of_employment          date,
  address                     text,
  personality_traits_positive text[],
  personality_traits_negative text[],
  ambitions                   text,
  admin_comments              text,
  profile_photo               text,
  created_at                  timestamptz DEFAULT now()
);

ALTER TABLE public.organization_members
  ADD CONSTRAINT organization_members_staff_fk FOREIGN KEY (staff_id) REFERENCES public.staff(id) ON DELETE SET NULL;
ALTER TABLE public.organization_invites
  ADD CONSTRAINT organization_invites_staff_fk FOREIGN KEY (staff_id) REFERENCES public.staff(id) ON DELETE SET NULL;

CREATE TABLE public.staff_documents (
  id            bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  org_id        uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  staff_id      bigint NOT NULL REFERENCES public.staff(id) ON DELETE CASCADE,
  name          text NOT NULL,
  document_type text,
  file_url      text NOT NULL,
  file_path     text,
  mime_type     text,
  file_size     bigint,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- ---------- appointments: the calendar ----------
CREATE TABLE public.appointments (
  id                   bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  org_id               uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  client_id            bigint REFERENCES public.clients(id) ON DELETE SET NULL,
  vehicle_id           bigint REFERENCES public.vehicles(id) ON DELETE SET NULL,
  service_id           bigint REFERENCES public.services(id) ON DELETE SET NULL,
  staff_id             bigint REFERENCES public.staff(id) ON DELETE SET NULL,
  service_type         text,
  scheduled_date       timestamptz,
  start_time           timestamptz,
  end_time             timestamptz,
  status               text DEFAULT 'scheduled' CHECK (status IN ('scheduled','confirmed','in_progress','completed','canceled','no_show')),
  readiness_status     text DEFAULT 'not_started',
  estimated_cost       numeric(10,2),
  actual_cost          numeric(10,2),
  price                numeric(10,2),
  payment_method       text,
  car_protection       text DEFAULT 'none',
  special_instructions text,
  service_photos       text[] DEFAULT '{}',
  custom_fields        jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by           uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at           timestamptz DEFAULT now()
);

-- ---------- payments ----------
CREATE TABLE public.payments (
  id             bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  org_id         uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  appointment_id bigint REFERENCES public.appointments(id) ON DELETE SET NULL,
  amount         numeric(10,2),
  payment_method text,
  payment_date   timestamptz DEFAULT now(),
  created_at     timestamptz DEFAULT now()
);

-- ---------- payroll: shifts ----------
CREATE TABLE public.shifts (
  id         bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  org_id     uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  staff_id   bigint REFERENCES public.staff(id) ON DELETE CASCADE,
  shift_date date NOT NULL,
  start_time time NOT NULL,
  end_time   time NOT NULL,
  created_at timestamptz DEFAULT now()
);

-- ---------- loyalty ----------
CREATE TABLE public.client_cards (
  id                  bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  org_id              uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  client_id           bigint UNIQUE REFERENCES public.clients(id) ON DELETE CASCADE, -- one card per client
  card_type           text,
  discount_percentage integer,
  created_at          timestamptz DEFAULT now()
);

CREATE TABLE public.client_certificates (
  id                 bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  org_id             uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  client_id          bigint REFERENCES public.clients(id) ON DELETE CASCADE,
  certificate_number text,
  amount             numeric(10,2),
  appointments       integer DEFAULT 0,
  created_at         timestamptz DEFAULT now()
);

-- visits imported from paper / Airtable before Rekordo
CREATE TABLE public.client_visits_archive (
  id           bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  org_id       uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  client_id    bigint REFERENCES public.clients(id) ON DELETE CASCADE,
  visit_date   timestamptz,
  service_type text,
  cost         numeric(10,2),
  created_at   timestamptz DEFAULT now()
);

-- ---------- inventory ----------
CREATE TABLE public.warehouse_items (
  id              bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  org_id          uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  name            text NOT NULL,
  category        text,
  quantity        integer DEFAULT 0,
  unit            text,
  min_stock_level integer,
  low_stock_at    integer DEFAULT 0,
  cost_per_unit   numeric(10,2) DEFAULT 0,
  supplier        text,
  photo           text,
  created_at      timestamptz DEFAULT now()
);

CREATE TABLE public.stocktakings (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id                uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id               uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  stocktaking_date      date NOT NULL DEFAULT CURRENT_DATE,
  total_items_checked   integer NOT NULL DEFAULT 0,
  items_needing_restock integer NOT NULL DEFAULT 0,
  notes                 text,
  snapshot              jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at            timestamptz NOT NULL DEFAULT now()
);

-- ---------- indexes ----------
CREATE INDEX ON public.clients (org_id);
CREATE INDEX ON public.vehicles (org_id, owner_id);
CREATE INDEX ON public.services (org_id);
CREATE INDEX ON public.staff (org_id);
CREATE INDEX ON public.staff_documents (staff_id);
CREATE INDEX ON public.appointments (org_id, scheduled_date);
CREATE INDEX ON public.appointments (client_id);
CREATE INDEX ON public.appointments (vehicle_id);
CREATE INDEX ON public.payments (org_id, payment_date);
CREATE INDEX ON public.payments (appointment_id);
CREATE INDEX ON public.shifts (org_id, shift_date);
CREATE INDEX ON public.client_certificates (client_id);
CREATE INDEX ON public.client_visits_archive (client_id);
CREATE INDEX ON public.warehouse_items (org_id);
CREATE INDEX ON public.stocktakings (org_id);

-- ---------- client stats (respects RLS of the caller) ----------
CREATE VIEW public.client_stats WITH (security_invoker = true) AS
SELECT c.id, c.org_id, c.name, c.phone, c.email,
       COUNT(DISTINCT a.id)          AS total_appointments,
       COALESCE(SUM(p.amount), 0)    AS total_spent
FROM public.clients c
LEFT JOIN public.appointments a ON a.client_id = c.id
LEFT JOIN public.payments p     ON p.appointment_id = a.id
GROUP BY c.id;

-- =====================================================================
-- Row Level Security
-- =====================================================================
ALTER TABLE public.organizations        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_invites ENABLE ROW LEVEL SECURITY;

CREATE POLICY org_select ON public.organizations FOR SELECT TO authenticated
  USING (public.is_org_member(id));
-- Owners edit name/locale/settings; billing columns are changed only by the billing webhook (service role).
CREATE POLICY org_update ON public.organizations FOR UPDATE TO authenticated
  USING (public.has_org_role(id, '{owner}')) WITH CHECK (public.has_org_role(id, '{owner}'));
REVOKE UPDATE ON public.organizations FROM authenticated;
GRANT UPDATE (name, enabled_modules, client_profile_level, currency, locale, timezone, settings)
  ON public.organizations TO authenticated;

CREATE POLICY profile_self ON public.profiles FOR ALL TO authenticated
  USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE POLICY members_select ON public.organization_members FOR SELECT TO authenticated
  USING (public.is_org_member(org_id));
CREATE POLICY members_manage ON public.organization_members FOR ALL TO authenticated
  USING (public.has_org_role(org_id, '{owner}')) WITH CHECK (public.has_org_role(org_id, '{owner}'));

CREATE POLICY invites_manage ON public.organization_invites FOR ALL TO authenticated
  USING (public.has_org_role(org_id, '{owner,manager}'))
  WITH CHECK (public.has_org_role(org_id, '{owner,manager}') AND public.org_has_access(org_id));

-- Business tables: members read; members write while subscription is active; managers+ delete.
DO $$
DECLARE
  t text;
  tables text[] := ARRAY['clients','vehicles','services','staff','appointments','payments','shifts',
                         'client_cards','client_certificates','client_visits_archive',
                         'warehouse_items','stocktakings'];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY member_select ON public.%I FOR SELECT TO authenticated
                     USING (public.is_org_member(org_id))$p$, t);
    EXECUTE format($p$CREATE POLICY member_insert ON public.%I FOR INSERT TO authenticated
                     WITH CHECK (public.is_org_member(org_id) AND public.org_has_access(org_id))$p$, t);
    EXECUTE format($p$CREATE POLICY member_update ON public.%I FOR UPDATE TO authenticated
                     USING (public.is_org_member(org_id))
                     WITH CHECK (public.is_org_member(org_id) AND public.org_has_access(org_id))$p$, t);
    EXECUTE format($p$CREATE POLICY manager_delete ON public.%I FOR DELETE TO authenticated
                     USING (public.has_org_role(org_id, '{owner,manager}'))$p$, t);
  END LOOP;
END $$;

-- Staff documents (contracts, IDs): owners and managers only.
ALTER TABLE public.staff_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY staff_docs_managers ON public.staff_documents FOR ALL TO authenticated
  USING (public.has_org_role(org_id, '{owner,manager}'))
  WITH CHECK (public.has_org_role(org_id, '{owner,manager}') AND public.org_has_access(org_id));

-- =====================================================================
-- Sign-up, organizations, invites
-- =====================================================================

-- Every new user gets a profile. Users who sign up without an invite also get their own
-- organization (owner, 14-day trial). Niche and business name come from sign-up metadata.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  new_org uuid;
  meta jsonb := COALESCE(NEW.raw_user_meta_data, '{}'::jsonb);
BEGIN
  INSERT INTO profiles (id, full_name) VALUES (NEW.id, meta->>'full_name');

  IF COALESCE((meta->>'invited')::boolean, false) = false THEN
    INSERT INTO organizations (name, niche)
    VALUES (COALESCE(NULLIF(meta->>'business_name', ''), 'My business'),
            COALESCE(NULLIF(meta->>'niche', ''), 'detail'))
    RETURNING id INTO new_org;

    INSERT INTO organization_members (org_id, user_id, role) VALUES (new_org, NEW.id, 'owner');
    UPDATE profiles SET active_org_id = new_org WHERE id = NEW.id;
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Create an additional organization (e.g. a second studio) for the current user.
CREATE OR REPLACE FUNCTION public.create_organization(_name text, _niche text DEFAULT 'detail')
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE new_org uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  INSERT INTO organizations (name, niche) VALUES (_name, _niche) RETURNING id INTO new_org;
  INSERT INTO organization_members (org_id, user_id, role) VALUES (new_org, auth.uid(), 'owner');
  UPDATE profiles SET active_org_id = new_org WHERE id = auth.uid();
  RETURN new_org;
END; $$;

-- Switch the organization the user is working in.
CREATE OR REPLACE FUNCTION public.set_active_org(_org uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_org_member(_org) THEN RAISE EXCEPTION 'not a member'; END IF;
  UPDATE profiles SET active_org_id = _org WHERE id = auth.uid();
END; $$;

-- Staff member accepts an invite after signing in with the invited email.
CREATE OR REPLACE FUNCTION public.accept_invite(_token text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE inv organization_invites%ROWTYPE;
BEGIN
  SELECT * INTO inv FROM organization_invites
   WHERE token = _token AND accepted_at IS NULL AND expires_at > now()
   FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'invite not found or expired'; END IF;
  IF lower(inv.email) <> lower((SELECT email FROM auth.users WHERE id = auth.uid())) THEN
    RAISE EXCEPTION 'invite was sent to a different email';
  END IF;

  INSERT INTO organization_members (org_id, user_id, role, staff_id)
  VALUES (inv.org_id, auth.uid(), inv.role, inv.staff_id)
  ON CONFLICT (org_id, user_id) DO UPDATE SET role = EXCLUDED.role, staff_id = EXCLUDED.staff_id;

  UPDATE organization_invites SET accepted_at = now() WHERE id = inv.id;
  UPDATE profiles SET active_org_id = inv.org_id WHERE id = auth.uid();
  RETURN inv.org_id;
END; $$;

REVOKE ALL ON FUNCTION public.create_organization(text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_active_org(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.accept_invite(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_organization(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_active_org(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_invite(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_org_id() TO authenticated;

-- =====================================================================
-- AI assistant: read-only SQL that runs AS THE CALLER, so RLS limits it to their organization.
-- (The Lovable version ran with the service role and could read every account.)
-- =====================================================================
CREATE OR REPLACE FUNCTION public.execute_sql(query text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
SET statement_timeout = '5s'
AS $$
DECLARE
  result jsonb;
  lowered text;
BEGIN
  query := btrim(query);
  IF right(query, 1) = ';' THEN query := btrim(left(query, length(query) - 1)); END IF;
  lowered := lower(query);

  IF lowered !~ '^(select|with)\s' THEN
    RAISE EXCEPTION 'Only SELECT/WITH statements are allowed';
  END IF;
  IF lowered ~ '\m(insert|update|delete|drop|alter|truncate|create|grant|revoke|comment|vacuum|copy|call|do|set|reset|lock|pg_sleep|dblink)\M' THEN
    RAISE EXCEPTION 'Statement not allowed';
  END IF;
  IF position(';' in lowered) > 0 THEN
    RAISE EXCEPTION 'Multiple statements are not allowed';
  END IF;

  EXECUTE format('SELECT coalesce(jsonb_agg(t), ''[]''::jsonb) FROM (%s) t', query) INTO result;
  RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION public.execute_sql(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.execute_sql(text) TO authenticated;

-- =====================================================================
-- Storage. Path convention: <org_id>/<anything>. First folder decides access.
-- Photo buckets stay public-read (unguessable URLs, used in <img>), writes are org-scoped.
-- Staff documents and warehouse photos are private (signed URLs).
-- =====================================================================
-- Organization a storage object belongs to: first folder of its path, or NULL if that is not a uuid.
CREATE OR REPLACE FUNCTION public.storage_org(_name text)
RETURNS uuid LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
BEGIN
  RETURN (split_part(_name, '/', 1))::uuid;
EXCEPTION WHEN invalid_text_representation THEN
  RETURN NULL;
END; $$;

INSERT INTO storage.buckets (id, name, public) VALUES
  ('service-photos',   'service-photos',   true),
  ('vehicle-photos',   'vehicle-photos',   true),
  ('staff-photos',     'staff-photos',     true),
  ('warehouse-photos', 'warehouse-photos', false),
  ('staff-documents',  'staff-documents',  false)
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;

CREATE POLICY org_files_read ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id IN ('service-photos','vehicle-photos','staff-photos','warehouse-photos')
         AND public.is_org_member(public.storage_org(name)));

CREATE POLICY org_files_write ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id IN ('service-photos','vehicle-photos','staff-photos','warehouse-photos')
              AND public.is_org_member(public.storage_org(name))
              AND public.org_has_access(public.storage_org(name)));

CREATE POLICY org_files_update ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id IN ('service-photos','vehicle-photos','staff-photos','warehouse-photos')
         AND public.is_org_member(public.storage_org(name)));

CREATE POLICY org_files_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id IN ('service-photos','vehicle-photos','staff-photos','warehouse-photos')
         AND public.is_org_member(public.storage_org(name)));

CREATE POLICY staff_docs_files ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'staff-documents'
         AND public.has_org_role(public.storage_org(name), '{owner,manager}'))
  WITH CHECK (bucket_id = 'staff-documents'
              AND public.has_org_role(public.storage_org(name), '{owner,manager}'));
