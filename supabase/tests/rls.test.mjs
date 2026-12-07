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
CREATE TABLE storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text, name text);
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA public, auth, storage, extensions TO authenticated, anon;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA auth TO authenticated, anon;
`;
const grants = `
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
REVOKE UPDATE ON public.organizations FROM authenticated;
GRANT UPDATE (name, enabled_modules, client_profile_level, currency, locale, timezone, settings) ON public.organizations TO authenticated;
REVOKE ALL ON public.org_secrets FROM authenticated;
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

console.log(failures ? `\n${failures} FAILED` : "\nall checks passed");
process.exit(failures ? 1 : 0);
