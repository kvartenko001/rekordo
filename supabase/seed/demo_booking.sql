-- Rekordo Detail — demo for online booking, client reminders and teams on a booking.
-- Run after demo_detail.sql, in SQL Editor as postgres. Safe to re-run.
DO $$
DECLARE
  org uuid := (SELECT id FROM organizations ORDER BY created_at LIMIT 1);
  r record;
  helper bigint;
  svc bigint;
  t timestamptz;
  d date;
  n int := 0;
  who text[][] := ARRAY[
    ['Sanne de Jong','+43 660 410 2231','sanne.dejong@example.com','Porsche','Taycan 4S','W-TAY-41','Interior and wheels, please'],
    ['Pieter van Dam','+43 664 220 9184','','Range Rover','Sport SV','W-RR-208',''],
    ['Mia Lehner','+43 699 771 5402','mia.lehner@example.com','BMW','M4 Competition','W-M4-777','Small stone chip on the bonnet']];
BEGIN
  -- booking page: /book/rekordo-demo
  INSERT INTO booking_settings (org_id, enabled, slug, capacity, min_notice_hours, max_days_ahead, intro)
  VALUES (org, true, 'rekordo-demo', 3, 2, 60,
          'Book detailing, ceramic, PPF or a hand wash. We confirm every booking personally.')
  ON CONFLICT (org_id) DO UPDATE SET enabled = true, slug = EXCLUDED.slug, capacity = EXCLUDED.capacity;

  INSERT INTO notification_settings (org_id, studio_phone)
  VALUES (org, '+43 1 234 56 78')
  ON CONFLICT (org_id) DO NOTHING;

  -- teams: a second person on the bigger upcoming jobs (ceramic, PPF, full detail)
  FOR r IN
    SELECT a.id, a.staff_id FROM appointments a
     WHERE a.org_id = org AND a.staff_id IS NOT NULL AND a.start_time > now()
       AND a.status NOT IN ('canceled','no_show')
       AND (a.service_type ILIKE '%ceramic%' OR a.service_type ILIKE '%ppf%' OR a.service_type ILIKE '%full%' OR a.service_type ILIKE '%wrap%')
  LOOP
    SELECT s.id INTO helper FROM staff s
     WHERE s.org_id = org AND s.id <> r.staff_id AND COALESCE(s.role, '') <> 'owner'
     ORDER BY md5(r.id::text || s.id::text) LIMIT 1;
    IF helper IS NOT NULL THEN
      INSERT INTO appointment_staff (org_id, appointment_id, staff_id) VALUES (org, r.id, helper)
      ON CONFLICT DO NOTHING;
    END IF;
  END LOOP;

  -- three online requests waiting in the calendar
  IF NOT EXISTS (SELECT 1 FROM appointments WHERE org_id = org AND source = 'online' AND status = 'requested') THEN
    SELECT id INTO svc FROM services WHERE org_id = org AND online_bookable AND is_active
     ORDER BY (name ILIKE '%wash%') DESC, duration_minutes NULLS LAST LIMIT 1;
    d := (now() AT TIME ZONE 'Europe/Vienna')::date + 2;
    WHILE n < 3 AND d < (now() AT TIME ZONE 'Europe/Vienna')::date + 20 LOOP
      SELECT x INTO t FROM booking_free_starts(org, svc, d) x ORDER BY x OFFSET 2 LIMIT 1;
      IF t IS NOT NULL THEN
        n := n + 1;
        PERFORM booking_create('rekordo-demo', svc, t, who[n][1], who[n][2], who[n][3],
                               who[n][4], who[n][5], who[n][6], who[n][7], true);
      END IF;
      d := d + 2;
    END LOOP;
  END IF;
END $$;
