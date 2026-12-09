-- How the owner pays each day someone was out: in full, part of it (percent or a fixed amount), or not at all.
-- Decided per day when the month's pay is checked; only owners and managers write it. Safe to run more than once.
CREATE TABLE IF NOT EXISTS public.staff_absence_pay (
  org_id      uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  absence_id  bigint NOT NULL REFERENCES public.staff_absences(id) ON DELETE CASCADE,
  staff_id    bigint NOT NULL REFERENCES public.staff(id) ON DELETE CASCADE,
  day         date NOT NULL,
  mode        text NOT NULL CHECK (mode IN ('full','percent','amount','none')),
  percent     numeric(5,2) CHECK (percent IS NULL OR (percent >= 0 AND percent <= 100)),
  amount      numeric(10,2) CHECK (amount IS NULL OR amount >= 0),
  note        text,
  decided_by  uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  decided_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (absence_id, day)
);
CREATE INDEX IF NOT EXISTS staff_absence_pay_staff_day ON public.staff_absence_pay (org_id, staff_id, day);
ALTER TABLE public.staff_absence_pay ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS absence_pay_select ON public.staff_absence_pay;
DROP POLICY IF EXISTS absence_pay_write ON public.staff_absence_pay;
CREATE POLICY absence_pay_select ON public.staff_absence_pay FOR SELECT TO authenticated
  USING (public.has_org_role(org_id, '{owner,manager}') OR staff_id = public.my_staff_id(org_id));
CREATE POLICY absence_pay_write ON public.staff_absence_pay FOR ALL TO authenticated
  USING (public.has_org_role(org_id, '{owner,manager}'))
  WITH CHECK (public.has_org_role(org_id, '{owner,manager}') AND public.org_has_access(org_id));
