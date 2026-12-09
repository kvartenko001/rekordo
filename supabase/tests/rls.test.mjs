// Run the Rekordo baseline migration on PGlite with Supabase-like stubs, then check access rules.
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

// Accepts one .sql file or the migrations folder (all files applied in order).
const target = process.argv[2];
const migration = statSync(target).isDirectory()
  ? readdirSync(target).filter((f) => f.endsWith(".sql")).sort().map((f) => readFileSync(join(target, f), "utf8")).join("\n")
  : readFileSync(target, "utf8");
const db = new PGlite({ extensions: { pgcrypto } });

const stubs = `
CREATE SCHEMA extensions;
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, raw_user_meta_data jsonb);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
  $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE SCHEMA storage;
CREATE TABLE storage.buckets (id text PRIMARY KEY, name text, public boolean);
CREATE TABLE storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text, name text, owner uuid DEFAULT auth.uid());
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA public, auth, storage, extensions TO authenticated, anon;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA auth TO authenticated, anon;
-- like Supabase: new tables in public are granted to the API roles; migrations take away what they must
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated;
`;
const grants = `
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO authenticated;
GRANT SELECT ON auth.users TO postgres;
`;

let failures = 0;
const ok = (cond, msg) => { console.log(`${cond ? "PASS" : "FAIL"}  ${msg}`); if (!cond) failures++; };

async function as(uid, fn) {
  await db.exec(`SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '${uid}', false);`);
  try { return await fn(); } finally { await db.exec(`RESET ROLE; SELECT set_config('request.jwt.claim.sub', '', false);`); }
}
async function fails(p) { try { await p; return false; } catch { return true; } }

await db.exec(stubs);
await db.exec(migration);
await db.exec(grants);
console.log("migration applied");

const A = "11111111-1111-1111-1111-111111111111";
const B = "22222222-2222-2222-2222-222222222222";
const S = "33333333-3333-3333-3333-333333333333";
await db.exec(`INSERT INTO auth.users VALUES
  ('${A}','a@studio.at','{"business_name":"Studio A","niche":"detail"}'),
  ('${B}','b@studio.at','{"business_name":"Studio B","niche":"beauty"}');`);

const orgs = (await db.query(`SELECT o.name, o.niche, m.role FROM organizations o JOIN organization_members m ON m.org_id=o.id ORDER BY o.name`)).rows;
ok(orgs.length === 2 && orgs.every((r) => r.role === "owner"), "sign-up creates one organization per owner");
const orgA = (await db.query(`SELECT org_id FROM organization_members WHERE user_id='${A}'`)).rows[0].org_id;

// Studio A adds a client without sending org_id
await as(A, () => db.exec(`INSERT INTO clients (name, hobbies, favorite_tea) VALUES ('Mr. Rolls', '{golf,yachts}', 'Earl Grey')`));
const aSees = await as(A, () => db.query(`SELECT name, org_id FROM clients`));
ok(aSees.rows.length === 1 && aSees.rows[0].org_id === orgA, "org_id filled automatically from current_org_id()");
const bSees = await as(B, () => db.query(`SELECT * FROM clients`));
ok(bSees.rows.length === 0, "Studio B cannot see Studio A clients");
ok(await as(B, () => fails(db.exec(`INSERT INTO clients (name, org_id) VALUES ('spy', '${orgA}')`))), "Studio B cannot write into Studio A");

// AI SQL runs as the caller
const aiB = await as(B, () => db.query(`SELECT execute_sql('select count(*) as n from clients') AS r`));
ok(Number(aiB.rows[0].r[0].n) === 0, "AI execute_sql is limited by RLS");
ok(await as(A, () => fails(db.query(`SELECT execute_sql('delete from clients')`))), "AI execute_sql rejects writes");
ok(await as(A, () => fails(db.query(`SELECT execute_sql('select 1; select 2')`))), "AI execute_sql rejects multiple statements");

// Billing columns are not editable by the owner
ok(await as(A, () => fails(db.exec(`UPDATE organizations SET subscription_status='active'`))), "owner cannot flip subscription status");
await as(A, () => db.exec(`UPDATE organizations SET name='Studio A Premium'`));
ok((await db.query(`SELECT name FROM organizations WHERE id='${orgA}'`)).rows[0].name === "Studio A Premium", "owner can rename the organization");

// Invite a staff member
const token = await as(A, async () => {
  await db.exec(`INSERT INTO organization_invites (org_id, email, role) VALUES ('${orgA}', 'staff@studio.at', 'staff')`);
  return (await db.query(`SELECT token FROM organization_invites`)).rows[0].token;
});
await db.exec(`INSERT INTO auth.users VALUES ('${S}','staff@studio.at','{"invited":true}')`);
ok((await db.query(`SELECT count(*)::int n FROM organization_members WHERE user_id='${S}'`)).rows[0].n === 0, "invited sign-up does not create its own organization");
ok(await as(B, () => fails(db.query(`SELECT accept_invite('${token}')`))), "invite cannot be used by another email");
await as(S, () => db.query(`SELECT accept_invite('${token}')`));
const sSees = await as(S, () => db.query(`SELECT name FROM clients`));
ok(sSees.rows.length === 1, "staff sees the studio clients after accepting the invite");
ok(await as(S, async () => { await db.exec(`DELETE FROM clients`); return (await db.query(`SELECT count(*)::int n FROM clients`)).rows[0].n === 1; }), "staff cannot delete clients");
await as(A, () => db.exec(`INSERT INTO staff (name) VALUES ('Max')`));
const staffId = (await db.query(`SELECT id FROM staff LIMIT 1`)).rows[0].id;
await as(A, () => db.exec(`INSERT INTO staff_documents (staff_id, name, file_url) VALUES (${staffId}, 'contract.pdf', 'x')`));
ok((await as(S, () => db.query(`SELECT * FROM staff_documents`))).rows.length === 0, "staff cannot see staff documents");
ok((await as(A, () => db.query(`SELECT * FROM staff_documents`))).rows.length === 1, "owner sees staff documents");

// Storage: org folder decides access
await as(A, () => db.exec(`INSERT INTO storage.objects (bucket_id, name) VALUES ('vehicle-photos', '${orgA}/car1.jpg')`));
ok(await as(B, () => fails(db.exec(`INSERT INTO storage.objects (bucket_id, name) VALUES ('vehicle-photos', '${orgA}/hack.jpg')`))), "Studio B cannot upload into Studio A folder");
ok(await as(A, () => fails(db.exec(`INSERT INTO storage.objects (bucket_id, name) VALUES ('vehicle-photos', 'no-org/car.jpg')`))), "uploads outside an org folder are refused");
await as(A, () => db.exec(`INSERT INTO storage.objects (bucket_id, name) VALUES ('staff-documents', '${orgA}/passport.pdf')`));
ok((await as(S, () => db.query(`SELECT * FROM storage.objects WHERE bucket_id='staff-documents'`))).rows.length === 0, "staff cannot read staff document files");

// Stats view respects RLS
await as(A, async () => {
  const cid = (await db.query(`SELECT id FROM clients LIMIT 1`)).rows[0].id;
  await db.exec(`INSERT INTO appointments (client_id) VALUES (${cid})`);
  const aid = (await db.query(`SELECT id FROM appointments LIMIT 1`)).rows[0].id;
  await db.exec(`INSERT INTO payments (appointment_id, amount) VALUES (${aid}, 1200)`);
});
ok(Number((await as(A, () => db.query(`SELECT total_spent FROM client_stats`))).rows[0].total_spent) === 1200, "client_stats sums payments");
ok((await as(B, () => db.query(`SELECT * FROM client_stats`))).rows.length === 0, "client_stats hidden from other studios");

// Services: legacy duration_min mirrors duration_minutes
await as(A, () => db.exec(`INSERT INTO services (name, duration_minutes) VALUES ('Ceramic', 300)`));
ok((await as(A, () => db.query(`SELECT duration_min FROM services`))).rows[0].duration_min === 300, "duration_min mirrors duration_minutes");

// Trial expired: read yes, write no
await db.exec(`UPDATE organizations SET trial_ends_at = now() - interval '1 day' WHERE id='${orgA}'`);
ok((await as(A, () => db.query(`SELECT * FROM clients`))).rows.length === 1, "expired trial: data still readable");
ok(await as(A, () => fails(db.exec(`INSERT INTO clients (name) VALUES ('new')`))), "expired trial: new records blocked");
await db.exec(`UPDATE organizations SET subscription_status='active' WHERE id='${orgA}'`);
await as(A, () => db.exec(`INSERT INTO clients (name) VALUES ('after payment')`));
ok(true, "active subscription: writes work again");


// ---------- QR shift check-in ----------
await db.exec(`UPDATE organizations SET subscription_status='active'`);
const maxId = (await db.query(`SELECT id FROM staff WHERE name='Max'`)).rows[0].id;
// link the staff login S to Max's card
await db.exec(`UPDATE organization_members SET staff_id=${maxId} WHERE user_id='${S}'`);
ok(await as(A, () => fails(db.query(`SELECT * FROM org_secrets`))), "org secret is not readable through the API");
ok(await as(S, () => fails(db.query(`SELECT * FROM kiosk_codes()`))), "staff cannot open the kiosk");
const codes = await as(A, () => db.query(`SELECT * FROM kiosk_codes()`));
const maxCode = codes.rows.find((r) => Number(r.staff_id) === Number(maxId)).code;
ok(/^\d+\.\d+\.[0-9a-f]{20}$/.test(maxCode), "kiosk returns a signed code per employee");
ok(await as(A, () => fails(db.query(`SELECT staff_check('${maxCode}')`))), "owner cannot use Max's code");
const r1 = await as(S, () => db.query(`SELECT staff_check('${maxCode}') r`));
ok(r1.rows[0].r.action === "in", "employee checks in with his own code");
ok(await as(S, () => fails(db.query(`SELECT staff_check('${maxCode}')`))), "the same code cannot be used twice");
const [sid, slot, sig] = maxCode.split(".");
ok(await as(S, () => fails(db.query(`SELECT staff_check('${sid}.${Number(slot) - 5}.${sig}')`))), "an old code (photo from earlier) is refused");
ok(await as(S, () => fails(db.query(`SELECT staff_check('${sid}.${slot}.${"0".repeat(20)}')`))), "a forged signature is refused");
// next slot: compute a valid code for the previous window via kiosk is not possible; simulate time by using the next real code
await new Promise((r) => setTimeout(r, 10500));
const code2 = (await as(A, () => db.query(`SELECT code FROM kiosk_codes() WHERE staff_id=${maxId}`))).rows[0].code;
const r2 = await as(S, () => db.query(`SELECT staff_check('${code2}') r`));
ok(r2.rows[0].r.action === "out", "second scan checks out");
const shift = (await db.query(`SELECT * FROM shifts WHERE staff_id=${maxId} ORDER BY id DESC LIMIT 1`)).rows[0];
ok(shift.check_in_at && shift.check_out_at && shift.source === "qr", "shift has real check-in and check-out times");
ok((await as(S, () => db.query(`SELECT * FROM shift_checkins`))).rows.length === 2, "employee sees his own check-in log");
// self-service shifts
await as(S, () => db.exec(`INSERT INTO shifts (staff_id, shift_date, start_time, end_time, source) VALUES (${maxId}, current_date + 1, '09:00', '17:00', 'self')`));
ok(true, "employee can add his own shift");
await as(A, () => db.exec(`INSERT INTO staff (name) VALUES ('Anna')`));
const otherStaff = (await db.query(`SELECT id FROM staff WHERE name='Anna'`)).rows[0];
ok(await as(S, () => fails(db.exec(`INSERT INTO shifts (staff_id, shift_date, start_time, end_time) VALUES (${otherStaff.id}, current_date, '09:00', '17:00')`))), "employee cannot add shifts for colleagues");

// staff numbers
const codesList = (await db.query(`SELECT name, staff_code FROM staff ORDER BY staff_code`)).rows;
ok(codesList.every((r) => /^\d{4}$/.test(r.staff_code)), "every employee gets a 4-digit number");
await as(A, () => db.exec(`INSERT INTO staff (name) VALUES ('Newbie')`));
const nb = (await db.query(`SELECT staff_code FROM staff WHERE name='Newbie'`)).rows[0].staff_code;
ok(nb === String(codesList.filter((r) => r.staff_code).length + 1).padStart(4, "0"), "new employee gets the next number");
await as(A, () => db.exec(`UPDATE staff SET staff_code='0100' WHERE name='Newbie'`));
ok((await db.query(`SELECT staff_code FROM staff WHERE name='Newbie'`)).rows[0].staff_code === "0100", "number can be changed");
ok(await as(A, () => fails(db.exec(`UPDATE staff SET staff_code='0100' WHERE name='Max'`))), "numbers stay unique within a studio");


// ---------- online booking ----------
const asAnon = async (fn) => { await db.exec(`SET ROLE anon`); try { return await fn(); } finally { await db.exec(`RESET ROLE`); } };
await db.exec(`UPDATE organizations SET subscription_status='active'`);
await as(A, () => db.exec(`INSERT INTO booking_settings (slug, enabled, capacity, min_notice_hours) VALUES ('studio-a', true, 1, 0)`));
await as(A, () => db.exec(`INSERT INTO services (name, duration_minutes, price) VALUES ('Hand wash', 60, 80)`));
await as(A, () => db.exec(`INSERT INTO services (name, duration_minutes, price, online_bookable) VALUES ('Internal only', 60, 10, false)`));
await as(A, () => db.exec(`INSERT INTO services (name, duration_minutes, price) VALUES ('Ceramic 5 years', 900, 1890)`));
const washId = (await db.query(`SELECT id FROM services WHERE name='Hand wash'`)).rows[0].id;
const page = (await asAnon(() => db.query(`SELECT booking_page('Studio-A') p`))).rows[0].p;
ok(page && page.services.some((x) => x.name === "Hand wash") && !page.services.some((x) => x.name === "Internal only"), "booking page lists only bookable services, slug is case-insensitive");
ok(!page.services.some((x) => x.name === "Ceramic 5 years"), "a 15-hour job that can't fit into a day is not offered online");
ok((await asAnon(() => db.query(`SELECT booking_page('nope') p`))).rows[0].p === null, "unknown slug shows nothing");
ok(await asAnon(async () => { try { return (await db.query(`SELECT * FROM clients`)).rows.length === 0; } catch { return true; } }), "visitors cannot read clients");
ok(await asAnon(() => fails(db.query(`SELECT * FROM booking_settings`))), "visitors cannot read booking settings");
ok(await asAnon(() => fails(db.query(`SELECT * FROM notifications`))), "visitors cannot read the outbox");
// a Wednesday at least 3 days ahead, inside opening hours
const day = (await db.query(`SELECT d::text AS d FROM generate_series((now() AT TIME ZONE 'Europe/Vienna')::date + 3, (now() AT TIME ZONE 'Europe/Vienna')::date + 9, '1 day') d WHERE extract(isodow FROM d) = 3 LIMIT 1`)).rows[0].d;
const slots = (await asAnon(() => db.query(`SELECT booking_slots('studio-a', ${washId}, '${day}') s`))).rows[0].s;
ok(slots.length === 19 && slots[0].time === "08:00" && slots.at(-1).time === "17:00", "08:00–18:00, 60-min service, 30-min step → 19 start times");
const sundaySlots = (await asAnon(() => db.query(`SELECT booking_slots('studio-a', ${washId}, '${day}'::date + 4) s`))).rows[0].s;
ok(sundaySlots.length === 0, "closed on Sunday");
const book = (at, phone = "+31 6 1234 5678", email = "jan@example.nl", plate = "GV-482-R") => asAnon(() => db.query(
  `SELECT booking_create('studio-a', ${washId}, '${at}', 'Jan de Vries', '${phone}', '${email}', 'Porsche', '911 GT3', '${plate}', 'Please call', true) r`));
const res = (await book(slots[4].at)).rows[0].r;
ok(/^[0-9A-F]{6}$/.test(res.ref) && res.time === "10:00", "visitor books 10:00 and gets a reference");
const appt = (await db.query(`SELECT a.*, c.tags FROM appointments a JOIN clients c ON c.id=a.client_id WHERE a.booking_ref='${res.ref}'`)).rows[0];
ok(appt.status === "requested" && appt.source === "online" && appt.tags.includes("online booking"), "booking lands as a request from a new client");
ok(await fails(book(slots[4].at, "+31 6 9999 0000", "other@example.nl", "XX-1")), "the same time cannot be taken twice (capacity 1)");
ok(await fails(book(slots[5].at)), "a start overlapping a booked hour is refused");
ok(await asAnon(() => fails(db.query(`SELECT booking_create('studio-a', ${washId}, '${slots[8].at}', 'Jan', '+31611', '', 'Porsche', '911', '', '', false)`))), "booking without consent is refused");
const after = (await asAnon(() => db.query(`SELECT booking_slots('studio-a', ${washId}, '${day}') s`))).rows[0].s;
ok(!after.some((x) => x.time === "10:00" || x.time === "09:30" || x.time === "10:30"), "taken hour disappears from free times");
// second booking by the same person: reuses client and car
await book(slots[10].at, "0031 6 1234 5678");
ok((await db.query(`SELECT count(*)::int n FROM clients WHERE name='Jan de Vries'`)).rows[0].n === 1, "returning visitor is matched by phone, no duplicate client");
ok((await db.query(`SELECT count(*)::int n FROM vehicles WHERE license_plate='GV-482-R'`)).rows[0].n === 1, "and their car is matched by plate");
await book(slots[14].at);
ok(await fails(book(slots[16].at)), "more than 3 online requests a day from one phone are refused");

// ---------- reminders ----------
const n1 = (await db.query(`SELECT kind, status FROM notifications WHERE appointment_id=${appt.id}`)).rows;
ok(n1.length === 1 && n1[0].kind === "request_received", "a request queues the 'request received' message");
await as(A, () => db.exec(`UPDATE appointments SET status='scheduled' WHERE id=${appt.id}`));
const n2 = (await db.query(`SELECT kind, status, (scheduled_for AT TIME ZONE 'Europe/Vienna')::text AS local FROM notifications WHERE appointment_id=${appt.id} ORDER BY kind`)).rows;
const byKind = Object.fromEntries(n2.map((r) => [r.kind, r]));
ok(byKind.booking_confirmed?.status === "pending" && byKind.request_received?.status === "canceled", "confirming queues 'confirmed' and drops the unsent 'received'");
ok(byKind.day_before?.local.endsWith("17:00:00") && byKind.day_before.local.startsWith((await db.query(`SELECT ('${day}'::date - 1)::text d`)).rows[0].d), "day-before reminder is set for 17:00 the evening before");
const txt = (await as(A, () => db.query(`SELECT * FROM notification_render((SELECT id FROM notifications WHERE appointment_id=${appt.id} AND kind='day_before'))`))).rows[0];
ok(txt.body.startsWith("Hi Jan,") && txt.body.includes("10:00") && txt.body.includes("Porsche 911 GT3") && txt.email === "jan@example.nl", "message text uses name, time and car");
ok((await as(B, () => db.query(`SELECT * FROM notification_render((SELECT id FROM notifications WHERE appointment_id=${appt.id} AND kind='day_before'))`))).rows.length === 0, "another studio cannot read the message");
ok(await asAnon(() => fails(db.query(`SELECT * FROM notification_render(1)`))), "visitors cannot render messages");
await as(A, () => db.exec(`INSERT INTO notification_settings (templates) VALUES ('{"day_before":"Tot morgen {name}! {time}"}')`));
const txt2 = (await as(A, () => db.query(`SELECT body FROM notification_render((SELECT id FROM notifications WHERE appointment_id=${appt.id} AND kind='day_before'))`))).rows[0];
ok(txt2.body === "Tot morgen Jan! 10:00", "studio's own template is used");
await as(A, () => db.exec(`UPDATE appointments SET readiness_status='ready_for_pickup' WHERE id=${appt.id}`));
ok((await db.query(`SELECT 1 FROM notifications WHERE appointment_id=${appt.id} AND kind='ready' AND status='pending'`)).rows.length === 1, "car ready queues the pickup message");
ok(await as(S, async () => { await db.exec(`UPDATE notifications SET status='sent', sent_via='whatsapp', sent_at=now() WHERE appointment_id=${appt.id} AND kind='ready'`); return (await db.query(`SELECT status FROM notifications WHERE appointment_id=${appt.id} AND kind='ready'`)).rows[0].status === "sent"; }), "team member ticks a message off as sent");
ok(await as(S, () => fails(db.exec(`UPDATE notifications SET kind='day_before' WHERE appointment_id=${appt.id} AND kind='ready'`))), "but cannot change anything else");
ok(await as(S, () => fails(db.exec(`INSERT INTO notifications (org_id, appointment_id, kind) VALUES ('${orgA}', ${appt.id}, 'ready')`))), "nor create messages");
await as(A, () => db.exec(`UPDATE appointments SET status='canceled' WHERE id=${appt.id}`));
ok((await db.query(`SELECT status FROM notifications WHERE appointment_id=${appt.id} AND kind='day_before'`)).rows[0].status === "canceled", "cancelling drops the pending reminder");
const declined = (await db.query(`SELECT id FROM appointments WHERE status='requested' ORDER BY id LIMIT 1`)).rows[0].id;
await as(A, () => db.exec(`UPDATE appointments SET status='canceled' WHERE id=${declined}`));
ok((await db.query(`SELECT 1 FROM notifications WHERE appointment_id=${declined} AND kind='booking_declined'`)).rows.length === 1, "declining a request queues a polite 'not possible'");
await db.exec(`UPDATE organizations SET subscription_status='canceled', trial_ends_at=now() - interval '1 day' WHERE id='${orgA}'`);
ok((await asAnon(() => db.query(`SELECT booking_page('studio-a') p`))).rows[0].p === null, "booking page closes when the subscription ends");
await db.exec(`UPDATE organizations SET subscription_status='active' WHERE id='${orgA}'`);

const outbox = (await as(A, () => db.query(`SELECT * FROM notification_outbox('due')`))).rows;
ok(outbox.length > 0 && outbox.every((r) => r.body && r.kind), "studio sees its messages with text");
ok((await as(B, () => db.query(`SELECT * FROM notification_outbox('due')`))).rows.length === 0, "another studio's outbox is empty");
ok(await asAnon(() => fails(db.query(`SELECT * FROM notification_outbox('due')`))), "visitors have no outbox");

// ---------- several people on a booking ----------
const annaId = otherStaff.id;
await as(A, () => db.exec(`INSERT INTO appointments (client_id, service_id, start_time, end_time, scheduled_date, status)
  SELECT id, ${washId}, now() + interval '3 days', now() + interval '3 days 2 hours', now() + interval '3 days', 'scheduled' FROM clients WHERE name='Jan de Vries'`));
const job = (await db.query(`SELECT id FROM appointments ORDER BY id DESC LIMIT 1`)).rows[0].id;
await as(A, () => db.exec(`INSERT INTO appointment_staff (appointment_id, staff_id) VALUES (${job}, ${maxId}), (${job}, ${annaId})`));
ok(Number((await db.query(`SELECT staff_id FROM appointments WHERE id=${job}`)).rows[0].staff_id) === Number(maxId), "first person becomes the lead on the booking");
const maxNotes = (await as(S, () => db.query(`SELECT kind, scheduled_for > now() AS later FROM staff_notifications ORDER BY kind`))).rows;
ok(maxNotes.some((r) => r.kind === "assigned" && !r.later) && maxNotes.some((r) => r.kind === "tomorrow" && r.later), "Max gets 'assigned' now and 'tomorrow' for the evening before");
ok(!(await as(S, () => db.query(`SELECT staff_id FROM staff_notifications`))).rows.some((r) => Number(r.staff_id) === Number(annaId)), "Max does not see Anna's notices");
ok(await as(S, () => fails(db.exec(`INSERT INTO appointment_staff (appointment_id, staff_id) VALUES (${job}, ${annaId})`))), "an employee cannot assign people");
await as(A, () => db.exec(`UPDATE appointments SET start_time = start_time + interval '1 day', scheduled_date = scheduled_date + interval '1 day' WHERE id=${job}`));
ok((await as(S, () => db.query(`SELECT 1 FROM staff_notifications WHERE kind='rescheduled' AND appointment_id=${job}`))).rows.length === 1, "moving the booking tells the team");
await as(A, () => db.exec(`DELETE FROM appointment_staff WHERE appointment_id=${job} AND staff_id=${annaId}`));
ok((await db.query(`SELECT kind FROM staff_notifications WHERE staff_id=${annaId} AND appointment_id=${job}`)).rows.map((r) => r.kind).join() === "unassigned", "taking Anna off leaves her only an 'unassigned' notice");
await as(S, () => db.exec(`UPDATE staff_notifications SET read_at = now()`));
ok((await as(S, () => db.query(`SELECT count(*)::int n FROM staff_notifications WHERE read_at IS NULL`))).rows[0].n === 0, "Max marks his notices read");
ok(await as(S, () => fails(db.exec(`UPDATE staff_notifications SET kind='canceled'`))), "but cannot change them");
await as(A, () => db.exec(`UPDATE appointments SET status='canceled' WHERE id=${job}`));
const maxAfter = (await as(S, () => db.query(`SELECT kind FROM staff_notifications WHERE appointment_id=${job} ORDER BY kind`))).rows.map((r) => r.kind);
ok(maxAfter.includes("canceled") && !maxAfter.includes("tomorrow"), "cancelling tells Max and removes his 'tomorrow' notice");
await as(A, () => db.exec(`INSERT INTO appointments (client_id, service_id, staff_id, start_time, scheduled_date, status)
  SELECT id, ${washId}, ${annaId}, now() + interval '5 days', now() + interval '5 days', 'scheduled' FROM clients WHERE name='Jan de Vries'`));
ok((await db.query(`SELECT 1 FROM appointment_staff a JOIN appointments p ON p.id=a.appointment_id WHERE p.staff_id=${annaId} AND a.staff_id=${annaId} AND p.status='scheduled' AND p.start_time > now() + interval '4 days'`)).rows.length === 1, "older screens picking one person still add them to the team");

// ---------- absences: sick leave and days off ----------
await as(S, () => db.exec(`INSERT INTO staff_absences (staff_id, kind, starts_on, ends_on, reason) VALUES (${maxId}, 'sick', current_date, current_date + 1, 'fever')`));
ok((await as(A, () => db.query(`SELECT 1 FROM staff_absences WHERE staff_id=${maxId}`))).rows.length === 1, "an employee reports being sick and the owner sees it");
ok(await as(S, () => fails(db.exec(`INSERT INTO staff_absences (staff_id, kind, starts_on, ends_on) VALUES (${annaId}, 'day_off', current_date, current_date)`))), "an employee cannot report someone else as absent");
ok((await as(B, () => db.query(`SELECT 1 FROM staff_absences`))).rows.length === 0, "another studio does not see the absence");
await as(A, () => db.exec(`INSERT INTO staff_absences (staff_id, kind, starts_on, ends_on) VALUES (${annaId}, 'vacation', current_date + 7, current_date + 9)`));
ok((await as(S, () => db.query(`SELECT 1 FROM staff_absences`))).rows.length === 2, "everyone in the studio sees who is out");
ok(await as(S, async () => { await db.exec(`UPDATE staff_absences SET status='canceled' WHERE staff_id=${annaId}`); return (await db.query(`SELECT status FROM staff_absences WHERE staff_id=${annaId}`)).rows[0].status === "active"; }), "an employee cannot cancel someone else's absence");
await as(S, () => db.exec(`INSERT INTO storage.objects (bucket_id, name) VALUES ('absence-documents', '${orgA}/${maxId}/note.pdf')`));
ok((await as(A, () => db.query(`SELECT 1 FROM storage.objects WHERE bucket_id='absence-documents'`))).rows.length === 1, "the owner can open the doctor's note");
ok((await as(B, () => db.query(`SELECT 1 FROM storage.objects WHERE bucket_id='absence-documents'`))).rows.length === 0, "another studio cannot open the doctor's note");

const absId = (await db.query(`SELECT id FROM staff_absences WHERE staff_id=${maxId}`)).rows[0].id;
ok(await as(S, () => fails(db.exec(`INSERT INTO staff_absence_pay (absence_id, staff_id, day, mode) VALUES (${absId}, ${maxId}, current_date, 'full')`))), "an employee cannot decide pay for their own sick day");
await as(A, () => db.exec(`INSERT INTO staff_absence_pay (absence_id, staff_id, day, mode, percent) VALUES (${absId}, ${maxId}, current_date, 'percent', 80)`));
ok((await as(S, () => db.query(`SELECT percent FROM staff_absence_pay`))).rows.length === 1, "the owner decides the pay and the employee can see it");
ok((await as(B, () => db.query(`SELECT 1 FROM staff_absence_pay`))).rows.length === 0, "another studio does not see pay decisions");

console.log(failures ? `\n${failures} FAILED` : "\nall checks passed");
process.exit(failures ? 1 : 0);
