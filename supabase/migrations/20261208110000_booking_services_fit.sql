-- Rekordo · Booking page lists only services that fit into an opening day.
-- (A 15-hour ceramic job can't be booked into a 10-hour day; the studio books those itself.)
-- What the booking page shows.
CREATE OR REPLACE FUNCTION public.booking_page(_slug text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  b booking_settings := booking_org(_slug);
  o organizations;
  ns notification_settings;
BEGIN
  IF b.org_id IS NULL THEN RETURN NULL; END IF;
  SELECT * INTO o FROM organizations WHERE id = b.org_id;
  SELECT * INTO ns FROM notification_settings WHERE org_id = b.org_id;
  RETURN jsonb_build_object(
    'studio',   o.name,
    'currency', o.currency,
    'timezone', o.timezone,
    'today',    (now() AT TIME ZONE o.timezone)::date,
    'intro',    b.intro,
    'address',  ns.studio_address,
    'phone',    ns.studio_phone,
    'hours',    b.hours,
    'max_days_ahead', b.max_days_ahead,
    'services', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
               'id', s.id, 'name', s.name, 'description', s.description, 'category', s.category,
               'duration', COALESCE(NULLIF(s.duration_minutes, 0), 60),
               'price', CASE WHEN b.show_prices THEN s.price END)
             ORDER BY s.category NULLS LAST, s.name)
        FROM services s
       WHERE s.org_id = b.org_id AND s.is_active AND s.online_bookable
         -- only services that fit into the longest opening day
         AND COALESCE(NULLIF(s.duration_minutes, 0), 60) <= (
               SELECT COALESCE(max(extract(epoch FROM ((v ->> 1)::time - (v ->> 0)::time)) / 60), 0)
                 FROM jsonb_each(b.hours) h(k, v)
                WHERE jsonb_typeof(v) = 'array' AND jsonb_array_length(v) >= 2)), '[]'::jsonb)
  );
END $$;

