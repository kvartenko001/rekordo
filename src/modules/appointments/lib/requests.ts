import i18n from "i18next";
import { supabase } from "@/shared/api/supabase/client";
import { db } from "@/shared/api/db";
import { appendMessages, newMsgId, type Channel } from "@/modules/chats/lib/chat";

export const REASONS = ["wrong_service", "no_slots", "no_staff", "closed", "inspection", "no_service", "other"] as const;
export type Reason = (typeof REASONS)[number];

/** What was decided on an online request, kept on the booking. */
export interface RequestInfo {
  decision: "accepted" | "declined" | "asked"; reason?: Reason; service_from?: string; note?: string; proposed?: string[];
  reply?: string; channel?: Channel; at: string; by?: string; moved_from?: string;
}

export interface RequestRow {
  id: number; start_time: string | null; end_time: string | null; status: string | null; source?: string | null; booking_ref?: string | null;
  service_type: string | null; service_id?: number | null; price: number | null; special_instructions: string | null; created_at?: string | null;
  custom_fields?: { request?: RequestInfo; demo?: boolean } & Record<string, unknown> | null;
  client_id: number | null; vehicle_id?: number | null;
  clients: { id?: number; name: string; phone: string | null; email: string | null; messenger_app?: string | null; messenger_username?: string | null; communication_language?: string | null } | null;
  vehicles: { brand: string; model: string; license_plate: string | null } | null;
  services: { name: string; duration_minutes: number | null } | null;
}

const LANGS = ["ru", "de", "en", "uk"];
/** The client's language if we know it, else the studio's interface language. */
export function clientLang(c: RequestRow["clients"]) {
  const l = (c?.communication_language ?? "").toLowerCase();
  const hit = LANGS.find((x) => l.startsWith(x) || (x === "ru" && l.includes("рус")) || (x === "de" && (l.includes("deutsch") || l.includes("germ"))) || (x === "en" && l.includes("engl")) || (x === "uk" && l.includes("укр")));
  return hit ?? (LANGS.includes(i18n.language) ? i18n.language : "en");
}
const tagOf = (lang: string) => ({ ru: "ru-RU", de: "de-AT", en: "en-GB", uk: "uk-UA" } as Record<string, string>)[lang] ?? "en-GB";
export const fmtDay = (iso: string, lang: string) => new Date(iso).toLocaleDateString(tagOf(lang), { weekday: "long", day: "numeric", month: "long" });
export const fmtTime = (iso: string, lang: string) => new Date(iso).toLocaleTimeString(tagOf(lang), { hour: "2-digit", minute: "2-digit" });
const fmtShort = (iso: string, lang: string) => new Date(iso).toLocaleString(tagOf(lang), { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export type Style = "std" | "short" | "warm";

/** The message to the client for the chosen answer, in their language and tone (standard, short or warm). */
export function replyText(o: { r: RequestRow; accept: boolean; start: string; reason?: Reason; proposals: string[]; note?: string; studio: string; lang: string; style?: Style; service?: string; topic?: string; suggested?: string }) {
  const t = i18n.getFixedT(o.lang);
  const style = o.style ?? "std";
  const name = (o.r.clients?.name ?? "").split(" ")[0];
  const car = o.r.vehicles ? `${o.r.vehicles.brand} ${o.r.vehicles.model}` : t("req.tpl.yourCar");
  const service = o.service ?? o.r.services?.name ?? o.r.service_type ?? "";
  const chosen = o.r.services?.name ?? o.r.service_type ?? "";
  const vars = { name, car, service, date: fmtDay(o.start, o.lang), time: fmtTime(o.start, o.lang), studio: o.studio };
  const asked = { ...vars, date: o.r.start_time ? fmtDay(o.r.start_time, o.lang) : vars.date, time: o.r.start_time ? fmtTime(o.r.start_time, o.lang) : vars.time };
  const list = o.proposals.map((p) => fmtShort(p, o.lang)).join(", ");
  const moved = o.accept && !!o.r.start_time && Math.abs(new Date(o.r.start_time).getTime() - new Date(o.start).getTime()) > 60_000;
  const lines: string[] = [];
  if (!o.accept && o.reason === "wrong_service") {
    const v = { ...asked, service: chosen, topic: t(`req.topic.${o.topic ?? "other"}`), suggested: o.suggested ?? "" };
    lines.push(t(style === "short" ? "req.tplS.wrong" : style === "warm" ? "req.tplW.hello" : "req.tpl.hello", v));
    if (style !== "short") lines.push(t(o.suggested ? "req.tpl.wrong" : "req.tpl.wrongNoSuggest", v));
    if (o.note?.trim()) lines.push(o.note.trim());
    lines.push(style === "short" ? o.studio : t("req.tpl.sign", vars));
    return lines.filter(Boolean).join(style === "short" ? " " : "\n");
  }
  if (style === "short") {
    if (o.accept) lines.push(t(moved ? "req.tplS.moved" : "req.tplS.accept", vars));
    else {
      lines.push(t("req.tplS.decline", { ...asked, reason: t(`req.reason.${o.reason ?? "other"}`).toLowerCase() }));
      lines.push(o.proposals.length ? t("req.tplS.offer", { list }) : t("req.tplS.other"));
    }
    if (o.note?.trim()) lines.push(o.note.trim());
    lines.push(o.studio);
    return lines.filter(Boolean).join(" ");
  }
  if (o.accept) lines.push(t(style === "warm" ? (moved ? "req.tplW.moved" : "req.tplW.accept") : moved ? "req.tpl.moved" : "req.tpl.accept", vars));
  else {
    lines.push(t(style === "warm" ? "req.tplW.hello" : "req.tpl.hello", vars));
    lines.push(t(`req.tpl.reason.${o.reason ?? "other"}`, asked));
    lines.push(o.proposals.length ? t("req.tpl.offer", { list }) : t("req.tpl.other"));
    if (style === "warm") lines.push(t("req.tplW.end"));
  }
  if (o.note?.trim()) lines.push(o.note.trim());
  lines.push(t("req.tpl.sign", vars));
  return lines.filter(Boolean).join("\n");
}

/** Asks the assistant to polish a reply; null if the assistant is not connected. */
export async function polishWithAI(text: string, lang: string): Promise<string | null> {
  try {
    const { data, error } = await supabase.functions.invoke("ai-agent", { body: { task: "polish_reply", text, lang } });
    if (error || !data?.text) return null;
    return String(data.text);
  } catch { return null; }
}

const VIA: Record<Channel, string> = { whatsapp: "whatsapp", sms: "sms", email: "email", telegram: "telegram", instagram: "other", app: "other" };

/** Accepts or declines an online request: updates the booking, closes the automatic message and writes the reply into the client's chat. */
export async function decide(o: {
  r: RequestRow; accept: boolean; start: string; minutes: number; reason?: Reason; note?: string; proposals: string[]; text: string; channel: Channel; by?: string;
  service?: Svc | null;
}) {
  const now = new Date().toISOString();
  const ask = !o.accept && o.reason === "wrong_service";
  const info: RequestInfo = {
    decision: o.accept ? "accepted" : ask ? "asked" : "declined", service_from: o.accept && o.service ? (o.r.services?.name ?? o.r.service_type ?? undefined) : undefined, reason: o.accept ? undefined : o.reason, note: o.note || undefined,
    proposed: o.proposals.length ? o.proposals : undefined, reply: o.text, channel: o.channel, at: now, by: o.by,
    moved_from: o.accept && o.r.start_time && o.r.start_time !== o.start ? o.r.start_time : undefined,
  };
  // asking which service they meant keeps the request open
  const patch: Record<string, unknown> = { custom_fields: { ...(o.r.custom_fields ?? {}), request: info } };
  if (!ask) patch.status = o.accept ? "scheduled" : "canceled";
  if (o.accept && o.service) {
    Object.assign(patch, { service_id: o.service.id, service_type: o.service.name, price: o.service.price, estimated_cost: o.service.price });
  }
  if (o.accept && (info.moved_from || o.service)) {
    patch.start_time = o.start; patch.scheduled_date = o.start;
    patch.end_time = new Date(new Date(o.start).getTime() + o.minutes * 60_000).toISOString();
  }
  const up = await supabase.from("appointments").update(patch as never).eq("id", o.r.id);
  if (up.error) throw up.error;
  // the automatic "confirmed / declined" message is replaced by this reply
  if (!ask) await db.from("notifications").update({ status: "sent", sent_via: VIA[o.channel], sent_at: now } as never)
    .eq("appointment_id", o.r.id).in("kind", ["booking_confirmed", "booking_declined"]).eq("status", "pending");
  if (o.r.client_id) {
    await appendMessages(o.r.client_id, [
      { id: newMsgId(), at: now, dir: "event", ch: o.channel, kind: o.accept ? "accepted" : ask ? "request" : "declined", appt: o.r.id, text: o.accept ? "accepted" : ask ? (o.r.services?.name ?? o.r.service_type ?? "") : `declined:${o.reason ?? "other"}` },
      { id: newMsgId(), at: new Date(Date.now() + 1000).toISOString(), dir: "out", ch: o.channel, text: o.text, by: o.by, appt: o.r.id },
    ]).catch(() => undefined);
  }
}

/* ---------------- free times to offer ---------------- */

interface Settings { hours: Record<string, [string, string] | null>; slot_minutes: number; capacity: number }
const DEFAULT: Settings = { hours: { 1: ["08:00", "18:00"], 2: ["08:00", "18:00"], 3: ["08:00", "18:00"], 4: ["08:00", "18:00"], 5: ["08:00", "18:00"], 6: ["09:00", "14:00"] } as never, slot_minutes: 30, capacity: 2 };

/** Starts on the given days where a job of `minutes` fits: inside opening hours and with fewer cars than the studio holds at once. */
export async function freeStarts(days: Date[], minutes: number, skipId?: number): Promise<{ day: Date; starts: string[] }[]> {
  const from = new Date(days[0]); from.setHours(0, 0, 0, 0);
  const to = new Date(days[days.length - 1]); to.setHours(24, 0, 0, 0);
  const [bs, ap] = await Promise.all([
    db.from("booking_settings").select("hours, slot_minutes, capacity").maybeSingle(),
    supabase.from("appointments").select("id, start_time, end_time, status").gte("start_time", new Date(from.getTime() - 864e5).toISOString()).lt("start_time", to.toISOString()),
  ]);
  const st = { ...DEFAULT, ...((bs.data as Partial<Settings>) ?? {}) };
  const busy = ((ap.data ?? []) as { id: number; start_time: string; end_time: string | null; status: string | null }[])
    .filter((a) => a.id !== skipId && a.start_time && !["canceled", "cancelled", "no_show"].includes(a.status ?? ""))
    .map((a) => ({ s: new Date(a.start_time).getTime(), e: new Date(a.end_time ?? a.start_time).getTime() || new Date(a.start_time).getTime() + 3600e3 }));
  const now = Date.now();
  return days.map((d) => {
    const wd = ((d.getDay() + 6) % 7) + 1;
    const h = st.hours?.[String(wd)];
    if (!h) return { day: d, starts: [] };
    const [oh, om] = h[0].split(":").map(Number), [ch, cm] = h[1].split(":").map(Number);
    const open = new Date(d); open.setHours(oh, om, 0, 0);
    const close = new Date(d); close.setHours(ch, cm, 0, 0);
    const starts: string[] = [];
    const len = minutes * 60_000, day = close.getTime() - open.getTime();
    // a job longer than the opening hours can only start at opening and runs into the next day
    const last = len > day ? open.getTime() : close.getTime() - len;
    for (let t = open.getTime(); t <= last; t += st.slot_minutes * 60_000) {
      if (t < now + 3600e3) continue;
      const e = t + Math.min(len, day);
      if (busy.filter((b) => b.s < e && b.e > t).length < st.capacity) starts.push(new Date(t).toISOString());
    }
    return { day: d, starts };
  });
}

/** Bookings that already take the requested time. */
export async function clashes(r: RequestRow) {
  if (!r.start_time) return { count: 0, capacity: DEFAULT.capacity, list: [] as { id: number; start_time: string; service_type: string | null; vehicles: { brand: string; model: string } | null }[] };
  const s = new Date(r.start_time), e = new Date(r.end_time ?? new Date(s.getTime() + 3600e3).toISOString());
  const [bs, ap] = await Promise.all([
    db.from("booking_settings").select("capacity").maybeSingle(),
    supabase.from("appointments").select("id, start_time, end_time, status, service_type, vehicles(brand, model)")
      .gte("start_time", new Date(s.getTime() - 864e5).toISOString()).lt("start_time", e.toISOString()),
  ]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const list = ((ap.data ?? []) as any[]).filter((a) => a.id !== r.id && !["canceled", "cancelled", "no_show", "requested"].includes(a.status ?? "")
    && new Date(a.start_time).getTime() < e.getTime() && new Date(a.end_time ?? a.start_time).getTime() > s.getTime());
  return { count: list.length, capacity: (bs.data as { capacity?: number } | null)?.capacity ?? DEFAULT.capacity, list };
}

/* ---------------- does the comment fit the chosen service? ---------------- */

export interface Svc { id: number; name: string; category: string | null; price: number | null; duration_minutes: number | null; is_active?: boolean | null }
const TOPICS: [string, RegExp][] = [
  ["interior", /салон|химчист|хімчист|шерст|сиден|сидін|ковр|килим|запах|обивк|interior|seat|upholster|carpet|dog hair|innenraum|sitze|polster|teppich/iu],
  ["ceramic", /керамик|кераміч|кераміц|ceramic|keramik|coating/iu],
  ["ppf", /пл[её]нк|плівк|оклей|обклей|ppf|скол|stone ?chip|steinschlag|folie|xpel/iu],
  ["polish", /полиров|поліру|царапин|подряпин|голограм|swirl|scratch|polish|polier|kratzer/iu],
  ["wash", /мойк|помыть|мийк|помити|wash|wäsche|waschen/iu],
  ["tint", /тонир|тонув|tint|tönung/iu],
  ["wheels", /диск|колёс|колес|wheel|rim|felge/iu],
  ["engine", /двигател|мотор|подкапот|двигун|engine|motor/iu],
];
const CAT_TOPIC: Record<string, string> = { Interior: "interior", Protection: "ceramic", Paint: "polish", Wheels: "wheels", Engine: "engine", Wrap: "ppf", Exterior: "wash" };
const topicsOf = (text: string) => TOPICS.filter(([, re]) => re.test(text)).map(([k]) => k);
const serviceTopics = (s: Pick<Svc, "name" | "category">) => {
  const t = topicsOf(s.name);
  return t.length ? t : s.category && CAT_TOPIC[s.category] ? [CAT_TOPIC[s.category]] : [];
};

/** If the client's comment is about something else than the service they picked: what it is about and which service fits it. */
export function serviceMismatch(r: RequestRow, services: Svc[]): { topic: string; suggested: Svc | null } | null {
  const note = r.special_instructions ?? "";
  const asked = topicsOf(note);
  if (!asked.length) return null;
  const chosen = serviceTopics({ name: r.services?.name ?? r.service_type ?? "", category: null });
  if (!chosen.length || asked.some((x) => chosen.includes(x))) return null;
  const topic = asked[0];
  const suggested = services.filter((s) => s.is_active !== false && s.id !== r.service_id).find((s) => serviceTopics(s).includes(topic)) ?? null;
  return { topic, suggested };
}
