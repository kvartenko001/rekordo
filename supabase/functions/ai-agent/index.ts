// Rekordo AI assistant.
// Runs as the signed-in user (every read goes through RLS, so it only ever sees that studio).
// The model gets a set of read-only tools over the studio's data and answers with text, optional
// charts / a PDF report, and "actions": cards the app can open (client, car, booking, staff, certificate…).
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// deno-lint-ignore no-explicit-any
type DB = SupabaseClient<any>;
type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec => (v && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});
const num = (v: unknown) => Number(v ?? 0) || 0;
const day = (d: Date) => d.toISOString().slice(0, 10);
const jobValue = (a: Rec) => num(a.actual_cost ?? a.price ?? a.estimated_cost);
const teamOf = (a: Rec) => {
  const t = Array.isArray(a.appointment_staff) ? (a.appointment_staff as Rec[]).map((x) => num(x.staff_id)) : [];
  return t.length ? t : a.staff_id ? [num(a.staff_id)] : [];
};

/* ------------------------------------------------------------------ */
/* Tools                                                               */
/* ------------------------------------------------------------------ */

const READABLE = [
  "clients", "vehicles", "appointments", "appointment_staff", "services", "staff", "shifts", "payments",
  "client_cards", "client_certificates", "client_visits_archive", "warehouse_items", "booking_settings", "staff_documents",
];
const JOB_SELECT =
  "id, start_time, end_time, status, readiness_status, service_type, price, estimated_cost, actual_cost, payment_method, special_instructions, custom_fields, client_id, vehicle_id, staff_id, " +
  "clients(id, name, phone), vehicles(id, brand, model, license_plate), services(name), appointment_staff(staff_id), payments(amount, payment_method, payment_date)";

const TOOLS = [
  {
    name: "find",
    description:
      "Search the studio by any text: client name/phone/email, car plate/brand/model/VIN, staff name, service name, certificate number. Use this first whenever the user names a person, car, plate or number. Returns ids for get_* tools and for actions.",
    parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] },
  },
  {
    name: "get_client",
    description: "Everything about one client: contact, preferences, notes, cars, loyalty card, gift certificates, visits with money and payment, total spent.",
    parameters: { type: "object", properties: { id: { type: "number" } }, required: ["id"] },
  },
  {
    name: "get_vehicle",
    description: "Everything about one car: owner, details, protection, mileage, every visit with price, team, odometer and payment.",
    parameters: { type: "object", properties: { id: { type: "number" } }, required: ["id"] },
  },
  {
    name: "get_appointment",
    description: "One booking in full: client, car, service, time, status, team, price, payments, notes.",
    parameters: { type: "object", properties: { id: { type: "number" } }, required: ["id"] },
  },
  {
    name: "list_appointments",
    description: "Bookings in a date range (inclusive from, exclusive to, YYYY-MM-DD). Optional filters. Use for 'today', 'tomorrow', 'this week', schedules, who works on what, unpaid jobs.",
    parameters: {
      type: "object",
      properties: {
        from: { type: "string" }, to: { type: "string" },
        status: { type: "string", description: "requested | scheduled | confirmed | in_progress | completed | canceled | no_show" },
        staff_id: { type: "number" }, client_id: { type: "number" }, vehicle_id: { type: "number" },
        unpaid_only: { type: "boolean" }, limit: { type: "number" },
      },
      required: ["from", "to"],
    },
  },
  {
    name: "money",
    description: "Revenue from payments in a date range, grouped by day | month | method | service | staff | client. Use for any revenue / income / turnover / 'how much did we earn' question.",
    parameters: {
      type: "object",
      properties: { from: { type: "string" }, to: { type: "string" }, group_by: { type: "string", enum: ["day", "month", "method", "service", "staff", "client"] } },
      required: ["from", "to", "group_by"],
    },
  },
  {
    name: "staff_overview",
    description: "The team: every person (or one) with role, contacts, pay terms (rate, type, percent of jobs), shifts and hours, cars done and value of their jobs in a date range, and pay for the range.",
    parameters: { type: "object", properties: { from: { type: "string" }, to: { type: "string" }, staff_id: { type: "number" } }, required: ["from", "to"] },
  },
  {
    name: "studio",
    description: "The studio itself: name, business details, opening hours, bays, services with prices and durations, loyalty tiers, warehouse items running low, gift certificate totals.",
    parameters: { type: "object", properties: {} },
  },
  {
    name: "select_rows",
    description:
      "Generic read for anything the other tools don't cover. Tables: " + READABLE.join(", ") +
      ". filters: [{column, op: eq|neq|gt|gte|lt|lte|ilike|in|is, value}]. Embeds like 'clients(name)' allowed in select.",
    parameters: {
      type: "object",
      properties: {
        table: { type: "string" }, select: { type: "string" },
        filters: { type: "array", items: { type: "object", properties: { column: { type: "string" }, op: { type: "string" }, value: {} } } },
        order: { type: "string" }, desc: { type: "boolean" }, limit: { type: "number" },
      },
      required: ["table"],
    },
  },
];

async function orgSettings(db: DB) {
  const { data: orgId } = await db.rpc("current_org_id");
  const { data } = await db.from("organizations").select("name, currency, settings").eq("id", orgId).maybeSingle();
  return rec(data);
}

async function runTool(db: DB, name: string, a: Rec): Promise<unknown> {
  const lim = (n: unknown, d = 50) => Math.min(200, Math.max(1, num(n) || d));
  switch (name) {
    case "find": {
      const q = String(a.query ?? "").trim();
      if (!q) return [];
      const like = `%${q.replace(/[%,()]/g, " ")}%`;
      const plate = `%${q.replace(/[\s\-]/g, "").replace(/[%,()]/g, "")}%`;
      const [cl, ve, ve2, st, sv, ce] = await Promise.all([
        db.from("clients").select("id, name, phone, email").or(`name.ilike.${like},phone.ilike.${like},email.ilike.${like},customer_id.ilike.${like}`).limit(10),
        db.from("vehicles").select("id, brand, model, license_plate, year, color, owner_id, clients(name)").or(`license_plate.ilike.${like},brand.ilike.${like},model.ilike.${like},vin.ilike.${like}`).limit(10),
        db.from("vehicles").select("id, brand, model, license_plate, owner_id, clients(name)").limit(400),
        db.from("staff").select("id, name, job_position, phone").ilike("name", like).limit(10),
        db.from("services").select("id, name, price, duration_minutes").ilike("name", like).limit(10),
        db.from("client_certificates").select("id, certificate_number, amount, client_id, clients(name)").ilike("certificate_number", like).limit(10),
      ]);
      // plates are often typed without spaces or dashes
      const loose = (ve2.data ?? []).filter((v: Rec) => String(v.license_plate ?? "").replace(/[\s\-]/g, "").toLowerCase().includes(plate.slice(1, -1).toLowerCase()));
      const cars = [...(ve.data ?? []), ...loose.filter((v: Rec) => !(ve.data ?? []).some((x: Rec) => x.id === v.id))].slice(0, 10);
      return { clients: cl.data ?? [], vehicles: cars, staff: st.data ?? [], services: sv.data ?? [], certificates: ce.data ?? [] };
    }
    case "get_client": {
      const id = num(a.id);
      const [c, cars, card, certs, jobs, arch] = await Promise.all([
        db.from("clients").select("*").eq("id", id).maybeSingle(),
        db.from("vehicles").select("id, brand, model, year, color, license_plate, mileage, body_protection").eq("owner_id", id),
        db.from("client_cards").select("card_type, discount_percentage, created_at").eq("client_id", id).maybeSingle(),
        db.from("client_certificates").select("id, certificate_number, amount, created_at").eq("client_id", id),
        db.from("appointments").select(JOB_SELECT).eq("client_id", id).order("start_time", { ascending: false }).limit(40),
        db.from("client_visits_archive").select("visit_date, service_type, cost").eq("client_id", id).limit(40),
      ]);
      const done = (jobs.data ?? []).filter((j: Rec) => j.status === "completed");
      const paid = (jobs.data ?? []).flatMap((j: Rec) => (j.payments as Rec[]) ?? []).reduce((s: number, p: Rec) => s + num(p.amount), 0);
      return { client: c.data, cars: cars.data, loyalty_card: card.data, certificates: certs.data, visits: jobs.data, archive: arch.data, completed_visits: done.length, total_paid: paid };
    }
    case "get_vehicle": {
      const id = num(a.id);
      const [v, jobs] = await Promise.all([
        db.from("vehicles").select("*, clients(id, name, phone)").eq("id", id).maybeSingle(),
        db.from("appointments").select(JOB_SELECT).eq("vehicle_id", id).order("start_time", { ascending: false }).limit(40),
      ]);
      return { vehicle: v.data, visits: jobs.data };
    }
    case "get_appointment": {
      const { data } = await db.from("appointments").select(JOB_SELECT).eq("id", num(a.id)).maybeSingle();
      return data;
    }
    case "list_appointments": {
      let q = db.from("appointments").select(JOB_SELECT).gte("start_time", `${a.from}T00:00:00`).lt("start_time", `${a.to}T00:00:00`).order("start_time").limit(lim(a.limit, 100));
      if (a.status) q = q.eq("status", String(a.status));
      if (a.client_id) q = q.eq("client_id", num(a.client_id));
      if (a.vehicle_id) q = q.eq("vehicle_id", num(a.vehicle_id));
      const { data, error } = await q;
      if (error) return { error: error.message };
      let rows = (data ?? []) as Rec[];
      if (a.staff_id) rows = rows.filter((r) => teamOf(r).includes(num(a.staff_id)));
      if (a.unpaid_only) rows = rows.filter((r) => r.status === "completed" && !((r.payments as Rec[]) ?? []).length);
      return rows;
    }
    case "money": {
      const { data } = await db.from("payments")
        .select("amount, payment_method, payment_date, appointments(id, service_type, client_id, staff_id, clients(name), appointment_staff(staff_id))")
        .gte("payment_date", `${a.from}T00:00:00`).lt("payment_date", `${a.to}T00:00:00`).limit(5000);
      const rows = (data ?? []) as Rec[];
      const staff = a.group_by === "staff" ? ((await db.from("staff").select("id, name")).data ?? []) as Rec[] : [];
      const groups: Record<string, { amount: number; count: number }> = {};
      for (const p of rows) {
        const ap = rec(p.appointments);
        const keys =
          a.group_by === "day" ? [String(p.payment_date).slice(0, 10)]
          : a.group_by === "month" ? [String(p.payment_date).slice(0, 7)]
          : a.group_by === "method" ? [String(p.payment_method ?? "other")]
          : a.group_by === "service" ? [String(ap.service_type ?? "—")]
          : a.group_by === "client" ? [String(rec(ap.clients).name ?? "—")]
          : teamOf(ap).map((id) => String(staff.find((s) => s.id === id)?.name ?? id));
        for (const k of keys.length ? keys : ["—"]) {
          groups[k] = groups[k] ?? { amount: 0, count: 0 };
          groups[k].amount += num(p.amount) / (a.group_by === "staff" ? Math.max(1, keys.length) : 1);
          groups[k].count += 1;
        }
      }
      const total = rows.reduce((s, p) => s + num(p.amount), 0);
      return { total, payments: rows.length, groups: Object.entries(groups).map(([k, v]) => ({ key: k, ...v })).sort((x, y) => y.amount - x.amount) };
    }
    case "staff_overview": {
      const org = await orgSettings(db);
      const terms = rec(rec(org.settings).pay_terms);
      let sq = db.from("staff").select("id, name, role, job_position, phone, email, payment_type, hourly_rate, daily_rate, monthly_salary, skills, date_of_employment");
      if (a.staff_id) sq = sq.eq("id", num(a.staff_id));
      const [st, sh, jobs] = await Promise.all([
        sq,
        db.from("shifts").select("staff_id, shift_date, start_time, end_time").gte("shift_date", String(a.from)).lt("shift_date", String(a.to)),
        db.from("appointments").select("id, status, price, actual_cost, estimated_cost, staff_id, start_time, appointment_staff(staff_id)")
          .eq("status", "completed").gte("start_time", `${a.from}T00:00:00`).lt("start_time", `${a.to}T00:00:00`),
      ]);
      const hours = (s: Rec) => { const [h1, m1] = String(s.start_time).split(":").map(Number), [h2, m2] = String(s.end_time).split(":").map(Number); return ((h2 * 60 + m2 - h1 * 60 - m1 + 1440) % 1440) / 60; };
      return ((st.data ?? []) as Rec[]).map((p) => {
        const mine = ((sh.data ?? []) as Rec[]).filter((s) => s.staff_id === p.id);
        const h = mine.reduce((x, s) => x + hours(s), 0);
        const js = ((jobs.data ?? []) as Rec[]).filter((j) => teamOf(j).includes(num(p.id)));
        const share = js.reduce((x, j) => x + jobValue(j) / Math.max(1, teamOf(j).length), 0);
        const pct = num(rec(terms[String(p.id)]).percent);
        const type = String(p.payment_type ?? "hourly");
        const base = type === "hourly" ? num(p.hourly_rate) * h : type === "daily" ? num(p.daily_rate) * mine.length : mine.length ? num(p.monthly_salary) : 0;
        return { ...p, percent_of_jobs: pct, shifts: mine.length, hours: Math.round(h * 10) / 10, cars_done: js.length, value_of_their_jobs: Math.round(share), pay_base: Math.round(base), pay_percent: Math.round(share * pct / 100), pay_total_estimate: Math.round(base + share * pct / 100) };
      });
    }
    case "studio": {
      const org = await orgSettings(db);
      const s = rec(org.settings);
      const [svc, bs, wh, cards, certs] = await Promise.all([
        db.from("services").select("name, category, price, duration_minutes, is_active").order("name"),
        db.from("booking_settings").select("hours, capacity, slot_minutes, enabled, slug").maybeSingle(),
        db.from("warehouse_items").select("name, quantity, unit, min_stock_level, low_stock_at").limit(300),
        db.from("client_cards").select("card_type, discount_percentage"),
        db.from("client_certificates").select("amount"),
      ]);
      const low = ((wh.data ?? []) as Rec[]).filter((i) => num(i.quantity) <= Math.max(num(i.min_stock_level), num(i.low_stock_at)));
      const tiers: Record<string, number> = {};
      for (const c of (cards.data ?? []) as Rec[]) tiers[String(c.card_type)] = (tiers[String(c.card_type)] ?? 0) + 1;
      return {
        name: org.name, currency: org.currency, business: s.business, opening_hours: rec(bs.data).hours, bays: rec(bs.data).capacity,
        online_booking: { enabled: rec(bs.data).enabled, slug: rec(bs.data).slug }, services: svc.data, low_stock: low,
        loyalty_members_by_tier: tiers, certificates_sold_total: ((certs.data ?? []) as Rec[]).reduce((x, c) => x + num(c.amount), 0),
      };
    }
    case "select_rows": {
      const table = String(a.table ?? "");
      if (!READABLE.includes(table)) return { error: `Unknown table ${table}` };
      // deno-lint-ignore no-explicit-any
      let q: any = db.from(table).select(String(a.select || "*")).limit(lim(a.limit));
      for (const f of (Array.isArray(a.filters) ? a.filters : []) as Rec[]) {
        const col = String(f.column ?? ""), op = String(f.op ?? "eq"), v = f.value;
        if (!col) continue;
        q = op === "in" ? q.in(col, Array.isArray(v) ? v : [v]) : op === "is" ? q.is(col, v) : q[op]?.(col, v) ?? q;
      }
      if (a.order) q = q.order(String(a.order), { ascending: !a.desc });
      const { data, error } = await q;
      return error ? { error: error.message } : data;
    }
  }
  return { error: `Unknown tool ${name}` };
}

/* ------------------------------------------------------------------ */
/* Answer shape                                                        */
/* ------------------------------------------------------------------ */

const ACTION_TYPES = ["client", "vehicle", "appointment", "staff", "certificate", "service", "calendar_day", "new_booking", "page"];
function normalize(raw: string) {
  const text = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/i, "").trim();
  let o: Rec = {};
  try { o = rec(JSON.parse(text)); } catch {
    const s = text.indexOf("{"), e = text.lastIndexOf("}");
    if (s >= 0 && e > s) { try { o = rec(JSON.parse(text.slice(s, e + 1))); } catch { /* plain text */ } }
  }
  if (!("content" in o)) return { role: "assistant", content: raw };
  const actions = (Array.isArray(o.actions) ? o.actions : []).map(rec)
    .filter((x) => ACTION_TYPES.includes(String(x.type)))
    .slice(0, 8)
    .map((x) => ({ type: String(x.type), id: x.id ?? null, label: String(x.label ?? ""), sub: x.sub ? String(x.sub) : undefined, client_id: x.client_id ?? undefined, vehicle_id: x.vehicle_id ?? undefined, date: x.date ?? undefined, path: x.path ?? undefined }));
  const charts = (Array.isArray(o.charts) ? o.charts : []).map(rec).slice(0, 3).map((c) => ({
    title: String(c.title ?? ""), type: c.type === "pie" ? "pie" : c.type === "line" ? "line" : "bar",
    data: (Array.isArray(c.data) ? c.data : []).map(rec).slice(0, 31).map((d) => ({ name: String(d.name ?? d.label ?? ""), value: num(d.value) })),
  })).filter((c) => c.data.length);
  const pdf = rec(o.pdfReport);
  return {
    role: "assistant",
    content: String(o.content ?? ""),
    actions: actions.length ? actions : undefined,
    charts: charts.length ? charts : undefined,
    pdfReport: Object.keys(pdf).length ? pdf : undefined,
    transcript: o.transcript ? String(o.transcript) : undefined,
  };
}

/* ------------------------------------------------------------------ */
/* Claude, through the native Messages API                             */
/* ------------------------------------------------------------------ */

async function runClaude(o: { url: string; key: string; model: string; system: string; messages: Rec[]; db: DB }) {
  // OpenAI-style messages (with an optional data-URL image) → Claude content blocks.
  const toBlocks = (content: unknown) => {
    if (typeof content === "string") return [{ type: "text", text: content || "…" }];
    return (Array.isArray(content) ? content : []).map(rec).map((p) => {
      if (p.type === "image_url") {
        const url = String(rec(p.image_url).url ?? "");
        const m = url.match(/^data:(image\/[a-z+]+);base64,(.+)$/);
        return m ? { type: "image", source: { type: "base64", media_type: m[1], data: m[2] } } : { type: "image", source: { type: "url", url } };
      }
      return { type: "text", text: String(p.text ?? "") || "…" };
    });
  };
  const msgs: Rec[] = [];
  for (const m of o.messages) {
    const role = m.role === "assistant" ? "assistant" : "user";
    const prev = msgs[msgs.length - 1];
    if (prev && prev.role === role) (prev.content as Rec[]).push(...toBlocks(m.content)); // Claude wants alternating turns
    else msgs.push({ role, content: toBlocks(m.content) });
  }
  if (msgs[0]?.role !== "user") msgs.unshift({ role: "user", content: [{ type: "text", text: "…" }] });
  const tools = TOOLS.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters }));

  for (let step = 0; step < 8; step++) {
    const r = await fetch(o.url, {
      method: "POST",
      headers: { "x-api-key": o.key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: o.model, max_tokens: 2500, system: o.system, tools, messages: msgs }),
    });
    if (!r.ok) {
      const t = await r.text();
      console.error("Claude", r.status, t);
      return { error: r.status === 429 ? "Too many requests, try again in a minute" : r.status === 401 ? "The Anthropic API key is not valid" : r.status === 400 && /credit/i.test(t) ? "Anthropic credits are used up" : `Claude error ${r.status}` };
    }
    const res = rec(await r.json());
    const content = (Array.isArray(res.content) ? res.content : []).map(rec);
    msgs.push({ role: "assistant", content });
    const uses = content.filter((b) => b.type === "tool_use");
    if (!uses.length) return normalize(content.filter((b) => b.type === "text").map((b) => String(b.text ?? "")).join("\n"));
    const results: Rec[] = [];
    for (const u of uses) {
      let out: unknown;
      try { out = await runTool(o.db, String(u.name), rec(u.input)); } catch (e) { out = { error: e instanceof Error ? e.message : String(e) }; }
      results.push({ type: "tool_result", tool_use_id: u.id, content: JSON.stringify(out).slice(0, 60000) });
    }
    msgs.push({ role: "user", content: results });
  }
  return { role: "assistant", content: "I looked through a lot of data but could not finish. Try a narrower question." };
}

/* ------------------------------------------------------------------ */

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const body = rec(await req.json());
    const messages = Array.isArray(body.messages) ? (body.messages as Rec[]) : [];
    const image = typeof body.image === "string" ? body.image : null;
    const lang = typeof body.lang === "string" ? body.lang : "";
    const page = typeof body.page === "string" ? body.page.slice(0, 200) : "";
    const API_KEY = Deno.env.get("AI_API_KEY");
    // An Anthropic key (sk-ant-…) talks to Claude directly; anything else to an OpenAI-compatible endpoint (OpenRouter by default).
    const CLAUDE = (API_KEY ?? "").startsWith("sk-ant-") || Deno.env.get("AI_PROVIDER") === "anthropic";
    // A Google AI Studio key (AIza…) talks to Gemini directly; its free tier is enough to try the assistant.
    const GOOGLE = !CLAUDE && ((API_KEY ?? "").startsWith("AIza") || Deno.env.get("AI_PROVIDER") === "google");
    const API_URL = Deno.env.get("AI_API_URL") ?? (CLAUDE ? "https://api.anthropic.com/v1/messages"
      : GOOGLE ? "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
      : "https://openrouter.ai/api/v1/chat/completions");
    const MODEL = Deno.env.get("AI_MODEL") ?? (CLAUDE ? "claude-haiku-5-5" : GOOGLE ? "gemini-3.5-flash" : "google/gemini-2.5-flash");
    if (!API_KEY) return json({ error: "AI_API_KEY is not set for the ai-agent function" }, 500);
    // Warehouse helper: products a detailing studio stocks for a brand and category
    if (body.task === "warehouse_suggest") {
      const a = req.headers.get("Authorization");
      if (!a || !(await createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: a } } }).auth.getUser()).data.user) return json({ error: "Not authenticated" }, 401);
      const sys = `You help a car detailing studio fill its stock list. List real, currently sold products of the brand "${String(body.brand ?? "").slice(0, 60)}" in the category "${String(body.category ?? "")}" (wash = shampoos, foams, prewash, wheel and iron cleaners; coating = ceramic coatings, sealants, waxes, toppers; compound = cutting and finishing polishes; pads = polishing pads; film = PPF, wrap and window film; interior = leather, textile, plastic care; towels = microfibre and consumables; tools = machines and equipment). Only products you are confident exist; no invented names. Return ONE JSON object: {"products":[{"name":"...","unit":"bottle|canister|pcs|roll|l|ml|kg|m|pack","volume":"500 ml"}]} with up to 20 items.`;
      let out = "";
      if (CLAUDE) {
        const r = await fetch(API_URL, { method: "POST", headers: { "x-api-key": API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
          body: JSON.stringify({ model: MODEL, max_tokens: 1500, system: sys, messages: [{ role: "user", content: "List them." }] }) });
        if (!r.ok) return json({ error: `AI provider error ${r.status}` }, 502);
        out = ((await r.json()).content ?? []).filter((b: Rec) => b.type === "text").map((b: Rec) => String(b.text ?? "")).join("");
      } else {
        const r = await fetch(API_URL, { method: "POST", headers: { Authorization: `Bearer ${API_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({ model: MODEL, messages: [{ role: "system", content: sys }, { role: "user", content: "List them." }] }) });
        if (!r.ok) return json({ error: `AI provider error ${r.status}` }, 502);
        out = String(rec(rec((await r.json()).choices?.[0]).message).content ?? "");
      }
      try {
        const m = out.match(/\{[\s\S]*\}/);
        const p = rec(JSON.parse(m ? m[0] : out));
        const products = (Array.isArray(p.products) ? p.products : []).map((x: unknown) => rec(x))
          .map((x: Rec) => ({ name: String(x.name ?? "").slice(0, 80), unit: String(x.unit ?? "bottle"), volume: String(x.volume ?? "") })).filter((x: Rec) => x.name);
        return json({ products });
      } catch { return json({ error: "Could not read the list" }, 502); }
    }
    // Translate a service (name, description, steps) into the interface language
    if (body.task === "translate_service") {
      const a = req.headers.get("Authorization");
      if (!a || !(await createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: a } } }).auth.getUser()).data.user) return json({ error: "Not authenticated" }, 401);
      const src = JSON.stringify(body.text ?? {}).slice(0, 15000);
      const sys = `Translate this car detailing service (JSON with name, description, steps[].title, steps[].text) into the language with code "${lang}". Keep product and brand names, numbers and units. Use the natural trade terms detailers use in that language. Keep the same number and order of steps. Return ONE JSON object only with the same shape.`;
      let out = "";
      if (CLAUDE) {
        const r = await fetch(API_URL, { method: "POST", headers: { "x-api-key": API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
          body: JSON.stringify({ model: MODEL, max_tokens: 4000, system: sys, messages: [{ role: "user", content: src }] }) });
        if (!r.ok) return json({ error: `AI provider error ${r.status}` }, 502);
        out = ((await r.json()).content ?? []).filter((b: Rec) => b.type === "text").map((b: Rec) => String(b.text ?? "")).join("");
      } else {
        const r = await fetch(API_URL, { method: "POST", headers: { Authorization: `Bearer ${API_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({ model: MODEL, messages: [{ role: "system", content: sys }, { role: "user", content: src }] }) });
        if (!r.ok) return json({ error: `AI provider error ${r.status}` }, 502);
        out = String(rec(rec((await r.json()).choices?.[0]).message).content ?? "");
      }
      try {
        const m = out.match(/\{[\s\S]*\}/);
        const p = rec(JSON.parse(m ? m[0] : out));
        const steps = (Array.isArray(p.steps) ? p.steps : []).map((x: unknown) => rec(x)).map((x: Rec) => ({ title: String(x.title ?? ""), text: String(x.text ?? "") }));
        return json({ name: String(p.name ?? ""), description: String(p.description ?? ""), steps });
      } catch { return json({ error: "Could not read the translation" }, 502); }
    }
    // Draft replies for a chat with a client, from the conversation, their visits and free times
    if (body.task === "chat_reply") {
      const a = req.headers.get("Authorization");
      if (!a || !(await createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: a } } }).auth.getUser()).data.user) return json({ error: "Not authenticated" }, 401);
      const ctx = JSON.stringify(body.context ?? {}).slice(0, 12000);
      const sys = `You help the team of the car detailing studio "${String(body.studio ?? "")}" answer a client in a chat. You get JSON with the client, cars, recent visits, the last protection job (ceramic or PPF and how many days ago), free times in the calendar and the conversation.
Read the whole conversation and the visits, understand what the client needs now, and write 2 or 3 different reply drafts in the client's language (${lang || "the language of the conversation"}).
Know detailing aftercare: after ceramic or PPF the car should not be washed for 7 days; bird droppings and insects are acidic, soften them with a wet microfibre and lift them off without rubbing; the studio's first wash after ceramic is free if the team said so in the chat.
If the client may want to come in, offer concrete free times from free_times (never invent times) or ask when suits them. Keep each draft 1-4 short sentences, friendly and specific, no markdown, at most one emoji, and don't promise anything not in the data.
Return ONE JSON object only: {"drafts":[{"label":"2-4 words saying what the draft does, in ${lang || "the user's language"}","text":"the message"}]}`;
      let out = "";
      if (CLAUDE) {
        const r = await fetch(API_URL, { method: "POST", headers: { "x-api-key": API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
          body: JSON.stringify({ model: MODEL, max_tokens: 1200, system: sys, messages: [{ role: "user", content: ctx }] }) });
        if (!r.ok) return json({ error: `AI provider error ${r.status}` }, 502);
        out = ((await r.json()).content ?? []).filter((b: Rec) => b.type === "text").map((b: Rec) => String(b.text ?? "")).join("");
      } else {
        const r = await fetch(API_URL, { method: "POST", headers: { Authorization: `Bearer ${API_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({ model: MODEL, messages: [{ role: "system", content: sys }, { role: "user", content: ctx }] }) });
        if (!r.ok) return json({ error: `AI provider error ${r.status}` }, 502);
        out = String(rec(rec((await r.json()).choices?.[0]).message).content ?? "");
      }
      try {
        const m = out.match(/\{[\s\S]*\}/);
        const p = rec(JSON.parse(m ? m[0] : out));
        const drafts = (Array.isArray(p.drafts) ? p.drafts : []).map((x: unknown) => rec(x)).map((x: Rec) => ({ label: String(x.label ?? "").slice(0, 40), text: String(x.text ?? "").trim() })).filter((x: { text: string }) => x.text);
        return json({ drafts });
      } catch { return json({ error: "Could not read the drafts" }, 502); }
    }
    // Polish a reply to a client (online request answers)
    if (body.task === "polish_reply") {
      const text = String(body.text ?? "").slice(0, 4000).trim();
      if (!text) return json({ error: "No text" }, 400);
      const a = req.headers.get("Authorization");
      if (!a || !(await createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: a } } }).auth.getUser()).data.user) return json({ error: "Not authenticated" }, 401);
      const sys = `You polish a message a car detailing studio sends to its client about their booking request. Keep the language (${lang || "same as the text"}), every date, time, service, price, name and offered time exactly. Make it friendly, clear and natural, 2-5 short sentences, no markdown, at most one emoji. Return only the message text.`;
      let out = "";
      if (CLAUDE) {
        const r = await fetch(API_URL, { method: "POST", headers: { "x-api-key": API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
          body: JSON.stringify({ model: MODEL, max_tokens: 600, system: sys, messages: [{ role: "user", content: text }] }) });
        if (!r.ok) return json({ error: `AI provider error ${r.status}` }, 502);
        out = ((await r.json()).content ?? []).filter((b: Rec) => b.type === "text").map((b: Rec) => String(b.text ?? "")).join("");
      } else {
        const r = await fetch(API_URL, { method: "POST", headers: { Authorization: `Bearer ${API_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({ model: MODEL, messages: [{ role: "system", content: sys }, { role: "user", content: text }] }) });
        if (!r.ok) return json({ error: `AI provider error ${r.status}` }, 502);
        out = String(rec(rec((await r.json()).choices?.[0]).message).content ?? "");
      }
      return json({ text: out.trim() });
    }
    // Dictated service → description and steps (used by the service form)
    if (body.task === "service_steps") {
      const text = String(body.text ?? "").slice(0, 12000).trim();
      if (!text) return json({ error: "No text" }, 400);
      const a = req.headers.get("Authorization");
      if (!a) return json({ error: "Not authenticated" }, 401);
      const who = await createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: a } } }).auth.getUser();
      if (!who.data.user) return json({ error: "Not authenticated" }, 401);
      const sys = `You turn a dictated description of a car detailing service into a clear work instruction for the studio's team.
Keep the language of the dictation (${lang || "same as the text"}). Fix speech-recognition mistakes, drop filler words, keep every real detail (products, times, temperatures, amounts, warnings).
Return ONE JSON object only: {"name":"short service name if it is said, else empty","description":"1-2 sentences for the client about what the service is","steps":[{"title":"3-7 words, starts with a verb","text":"how exactly to do it, 1-3 short sentences"}]}
Order the steps as they are done. Merge tiny fragments, split long ones; usually 3-12 steps.`;
      let out = "";
      if (CLAUDE) {
        const r = await fetch(API_URL, { method: "POST", headers: { "x-api-key": API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
          body: JSON.stringify({ model: MODEL, max_tokens: 2000, system: sys, messages: [{ role: "user", content: text }] }) });
        if (!r.ok) { console.error("AI provider", r.status, await r.text()); return json({ error: `AI provider error ${r.status}` }, 502); }
        out = ((await r.json()).content ?? []).filter((b: Rec) => b.type === "text").map((b: Rec) => String(b.text ?? "")).join("");
      } else {
        const r = await fetch(API_URL, { method: "POST", headers: { Authorization: `Bearer ${API_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({ model: MODEL, messages: [{ role: "system", content: sys }, { role: "user", content: text }] }) });
        if (!r.ok) { console.error("AI provider", r.status, await r.text()); return json({ error: `AI provider error ${r.status}` }, 502); }
        out = String(rec(rec((await r.json()).choices?.[0]).message).content ?? "");
      }
      const m = out.match(/\{[\s\S]*\}/);
      try {
        const p = rec(JSON.parse(m ? m[0] : out));
        const steps = (Array.isArray(p.steps) ? p.steps : []).map((x: unknown) => rec(x)).map((x: Rec) => ({ title: String(x.title ?? "").trim(), text: String(x.text ?? "").trim() })).filter((x: { title: string; text: string }) => x.title || x.text);
        return json({ name: String(p.name ?? "").trim(), description: String(p.description ?? "").trim(), steps });
      } catch { return json({ error: "Could not read the steps" }, 502); }
    }
    if (!messages.length) return json({ error: "No messages" }, 400);

    const auth = req.headers.get("Authorization");
    if (!auth) return json({ error: "Not authenticated" }, 401);
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: u } = await db.auth.getUser();
    if (!u.user) return json({ error: "Not authenticated" }, 401);
    const org = await orgSettings(db);

    const now = new Date();
    const system = `You are the assistant inside Rekordo, the CRM of the car detailing studio "${org.name ?? ""}". You know everything in its database and help the owner and team run the studio.
Today is ${day(now)} (${now.toLocaleDateString("en-GB", { weekday: "long" })}). Currency: ${org.currency ?? "EUR"}. ${page ? `The user is on the screen: ${page}.` : ""}
Reply in the user's language (${lang || "the language of their last message"}), short and concrete, like a sharp studio manager. Use plain text with line breaks; no markdown tables.

How to work:
- Never guess data: use the tools. For a named person, car, plate, phone or certificate number, call find first, then get_client / get_vehicle / get_appointment.
- Money questions use money (payments are the source of truth for revenue). Schedules use list_appointments. Team, hours and pay use staff_overview. Studio setup, services, prices, stock, loyalty tiers use studio. Anything else: select_rows.
- If an image is attached: read all text in it (OCR) and say what it is. If it shows a car or a plate, read the plate and look it up with find. If it is a document or note, extract the useful facts.
- If nothing matches, say so plainly and suggest what to try.
- Dates in answers: readable (e.g. 12 Dec, 14:00). Money: with the currency.

Answer as ONE JSON object, nothing else:
{"content":"answer text",
 "actions":[{"type":"client|vehicle|appointment|staff|certificate|service|calendar_day|new_booking|page","id":123,"label":"what the button says","sub":"short detail","client_id":1,"vehicle_id":2,"date":"YYYY-MM-DD","path":"/payments"}],
 "charts":[{"title":"…","type":"bar|line|pie","data":[{"name":"…","value":1}]}],
 "pdfReport":{"title":"…","subtitle":"…","metrics":[{"label":"…","value":"…"}],"additionalData":[{"headers":["…"],"rows":[["…"]]}],"filename":"…"}}
- ALWAYS add actions for every client, car, booking, staff member, certificate or service (type service, id = services.id: opens its steps, PDF and video) you talk about, so the user can open the card in one tap (label = name / car + plate / booking time + car). For "make a booking" add new_booking with client_id and vehicle_id. calendar_day opens a day in the calendar (date). page opens a screen (path: /dashboard /calendar /clients /vehicles /staff /salary-calculation /payments /finance /reports /certificates /membership-cards /warehouse /services /settings).
- Add charts only when numbers over time or shares help. Add pdfReport only when the user asks for a report, PDF or export (PDF text in English).`;

    const convo: Rec[] = [{ role: "system", content: system }, ...messages.slice(-20).map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content ?? "") }))];
    if (image) {
      const last = convo[convo.length - 1];
      last.content = [{ type: "text", text: String(last.content || "What is in this photo?") }, { type: "image_url", image_url: { url: image } }];
    }

    if (CLAUDE) return json(await runClaude({ url: API_URL, key: API_KEY, model: MODEL, system, messages: convo.slice(1), db }));

    const tools = TOOLS.map((t) => ({ type: "function", function: t }));
    for (let step = 0; step < 8; step++) {
      const r = await fetch(API_URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model: MODEL, messages: convo, tools }),
      });
      if (!r.ok) {
        const t = await r.text();
        console.error("AI provider", r.status, t);
        return json({ error: r.status === 429 ? "Too many requests, try again in a minute" : r.status === 402 ? "AI credits are used up" : `AI provider error ${r.status}` }, 502);
      }
      const msg = rec(rec((await r.json()).choices?.[0]).message);
      convo.push(msg);
      const calls = Array.isArray(msg.tool_calls) ? (msg.tool_calls as Rec[]) : [];
      if (!calls.length) return json(normalize(String(msg.content ?? "")));
      for (const c of calls) {
        const fn = rec(c.function);
        let args: Rec = {};
        try { args = rec(JSON.parse(String(fn.arguments ?? "{}"))); } catch { /* empty */ }
        let result: unknown;
        try { result = await runTool(db, String(fn.name), args); } catch (e) { result = { error: e instanceof Error ? e.message : String(e) }; }
        convo.push({ role: "tool", tool_call_id: c.id, content: JSON.stringify(result).slice(0, 60000) });
      }
    }
    return json({ role: "assistant", content: "I looked through a lot of data but could not finish. Try a narrower question." });
  } catch (e) {
    console.error(e);
    return json({ error: e instanceof Error ? e.message : "Unknown error" }, 500);
  }
});
