import i18n from "i18next";
import { db } from "@/shared/api/db";
import { saveTeam } from "@/modules/appointments/components/TeamPicker";
import { clientLang, freeStarts } from "@/modules/appointments/lib/requests";
import { appendMessages, channelLink, newMsgId, type Channel, type Reach } from "@/modules/chats/lib/chat";
import { absentOn, ymd, type Absence } from "@/modules/payroll/lib/absence";

const CLOSED = ["canceled", "cancelled", "no_show", "completed"];

export interface CoverBooking {
  id: number; start_time: string; end_time: string | null; status: string | null; service_type: string | null;
  staff_id: number | null; custom_fields: Record<string, unknown> | null;
  clients: (Reach & { id: number; name: string; communication_language: string | null }) | null;
  vehicles: { brand: string; model: string; license_plate: string | null } | null;
  appointment_staff: { staff_id: number; created_at: string }[] | null;
}

/** One way to deal with a booking whose person is out. The first plan of an item is the suggested one. */
export type Plan =
  | { type: "keep"; team: number[] }                                   // the rest of the team carries on
  | { type: "reassign"; to: number; team: number[]; done: number; free: true } // someone free takes over
  | { type: "move"; slots: string[] }                                  // ask the client to come another day
  | { type: "cancel" };

export interface CoverItem {
  b: CoverBooking; absence: Absence; team: number[]; out: number[]; plans: Plan[];
  asked?: string;          // when the client was offered another time
}

const teamOf = (b: CoverBooking) => {
  const ids = [...(b.appointment_staff ?? [])].sort((x, y) => x.created_at.localeCompare(y.created_at)).map((r) => Number(r.staff_id));
  return ids.length ? ids : b.staff_id ? [Number(b.staff_id)] : [];
};
const endOf = (b: { start_time: string; end_time: string | null }) =>
  b.end_time ? new Date(b.end_time).getTime() : new Date(b.start_time).getTime() + 3600e3;
const minutesOf = (b: CoverBooking) => Math.max(30, Math.round((endOf(b) - new Date(b.start_time).getTime()) / 60_000));

/**
 * Bookings that lose a person because of these absences, each with plans:
 * keep the rest of the team → hand it to someone free (the one who did this service most often first)
 * → offer the client another time → cancel.
 */
export async function planCover(absences: Absence[], staff: { id: number; name: string }[]): Promise<CoverItem[]> {
  if (!absences.length) return [];
  const from = absences.reduce((m, a) => (a.starts_on < m ? a.starts_on : m), absences[0].starts_on);
  const to = absences.reduce((m, a) => (a.ends_on > m ? a.ends_on : m), absences[0].ends_on);
  const start = new Date(from + "T00:00:00"), end = new Date(to + "T00:00:00"); end.setDate(end.getDate() + 1);
  const since = new Date(Date.now() - 180 * 864e5).toISOString();
  const [ap, hist, allAbs] = await Promise.all([
    db.from("appointments")
      .select("id, start_time, end_time, status, service_type, staff_id, custom_fields, clients(id, name, phone, email, messenger_app, messenger_username, communication_language), vehicles(brand, model, license_plate), appointment_staff(staff_id, created_at)")
      .gte("start_time", start.toISOString()).lt("start_time", end.toISOString()).order("start_time"),
    db.from("appointments").select("service_type, staff_id, appointment_staff(staff_id, created_at)")
      .eq("status", "completed").gte("start_time", since).limit(2000),
    // everyone who is out in that period, not only the people being planned for
    db.from("staff_absences").select("id, staff_id, kind, starts_on, ends_on").eq("status", "active").lte("starts_on", to).gte("ends_on", from),
  ]);
  if (ap.error) throw ap.error;
  const bookings = ((ap.data ?? []) as unknown as CoverBooking[]).filter((b) => b.start_time && !CLOSED.includes(b.status ?? ""));
  const outRows = ((allAbs.data ?? []) as Absence[]).concat(absences);

  // how many times each person did each service
  const done = new Map<string, number>();
  for (const h of (hist.data ?? []) as unknown as CoverBooking[]) {
    for (const s of teamOf(h)) {
      const k = `${s}|${(h.service_type ?? "").toLowerCase()}`;
      done.set(k, (done.get(k) ?? 0) + 1);
    }
  }

  const items: CoverItem[] = [];
  const taken = new Map<number, { s: number; e: number }[]>(); // planned hand-overs, so one person isn't given two cars at once
  for (const b of bookings) {
    const day = ymd(new Date(b.start_time));
    const outToday = absentOn(outRows, day);
    const team = teamOf(b);
    const out = team.filter((id) => outToday.has(id));
    const mine = absences.find((a) => out.includes(Number(a.staff_id)) && a.starts_on <= day && a.ends_on >= day);
    if (!out.length || !mine) continue;
    const rest = team.filter((id) => !out.includes(id));
    const s = new Date(b.start_time).getTime(), e = endOf(b);
    const busy = (id: number) =>
      bookings.some((x) => x.id !== b.id && teamOf(x).includes(id) && new Date(x.start_time).getTime() < e && endOf(x) > s)
      || (taken.get(id) ?? []).some((r) => r.s < e && r.e > s);
    const svc = (b.service_type ?? "").toLowerCase();
    const free = staff
      .filter((p) => !team.includes(p.id) && !outToday.has(p.id) && !busy(p.id))
      .map((p) => ({ id: p.id, done: done.get(`${p.id}|${svc}`) ?? 0 }))
      .sort((x, y) => y.done - x.done);

    const plans: Plan[] = [];
    if (rest.length) plans.push({ type: "keep", team: rest });
    for (const p of free.slice(0, 3)) {
      const lead = out.includes(team[0]);
      plans.push({ type: "reassign", to: p.id, done: p.done, free: true, team: lead ? [p.id, ...rest] : [...rest, p.id] });
    }
    plans.push({ type: "move", slots: [] });
    plans.push({ type: "cancel" });
    const first = plans[0];
    if (first.type === "reassign") taken.set(first.to, [...(taken.get(first.to) ?? []), { s, e }]);
    const cover = (b.custom_fields?.cover ?? null) as { absence?: number; asked?: string } | null;
    items.push({ b, absence: mine, team, out, plans, asked: cover?.absence === mine.id ? cover.asked : undefined });
  }
  return items.sort((x, y) => x.b.start_time.localeCompare(y.b.start_time));
}

/** First free starts after the absence for this booking's length (3 of them, on different days where possible). */
export async function moveSlots(item: CoverItem) {
  const after = new Date(item.absence.ends_on + "T12:00:00");
  const base = after.getTime() < Date.now() ? new Date() : after;
  const days = Array.from({ length: 10 }, (_, i) => { const d = new Date(base); d.setDate(d.getDate() + i + 1); d.setHours(0, 0, 0, 0); return d; });
  const res = await freeStarts(days, minutesOf(item.b), item.b.id);
  const pick: string[] = [];
  for (const d of res) if (d.starts.length && pick.length < 3) pick.push(d.starts.find((x) => new Date(x).getHours() >= 9) ?? d.starts[0]);
  return pick;
}

/** Applies "keep" or "reassign": the team changes and the new person gets the usual "assigned" notice. */
export async function applyTeam(item: CoverItem, team: number[]) {
  await saveTeam(item.b.id, team);
  const { error } = await db.from("appointments").update({ staff_id: team[0] ?? null }).eq("id", item.b.id);
  if (error) throw error;
}

const car = (b: CoverBooking) => (b.vehicles ? `${b.vehicles.brand} ${b.vehicles.model}` : "");
const short = (iso: string, lang: string) => new Date(iso).toLocaleString(({ ru: "ru-RU", de: "de-AT", en: "en-GB", uk: "uk-UA" } as Record<string, string>)[lang] ?? "en-GB",
  { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Message to the client in their language: offer of new times, or the cancellation. */
export function clientText(item: CoverItem, kind: "move" | "cancel", slots: string[], studio: string) {
  const lang = clientLang(item.b.clients as never);
  const t = i18n.getFixedT(lang);
  const first = (item.b.clients?.name ?? "").split(/\s+/)[0];
  return t(kind === "move" ? "abs.msg.move" : "abs.msg.cancel", {
    name: first, car: car(item.b) || t("abs.msg.yourCar"), service: item.b.service_type ?? "",
    when: short(item.b.start_time, lang), slots: slots.map((s) => short(s, lang)).join(", "), studio,
  });
}

/** Opens the channel with the text, writes it into the client's chat, and records what was done. */
export async function tellClient(item: CoverItem, kind: "move" | "cancel", ch: Channel, text: string, studio: string) {
  const c = item.b.clients;
  const link = c ? channelLink(ch, c, text, studio) : null;
  if (link) window.open(link, "_blank", "noopener");
  else await navigator.clipboard?.writeText(text).catch(() => undefined);
  const at = new Date().toISOString();
  if (c) await appendMessages(c.id, [{ id: newMsgId(), at, dir: "out", ch, text, appt: item.b.id, kind: kind === "move" ? "moved" : "declined" }]);
  const cf = { ...(item.b.custom_fields ?? {}), cover: { absence: item.absence.id, asked: at, action: kind } };
  const patch = kind === "cancel" ? { status: "canceled", custom_fields: cf } : { custom_fields: cf };
  const { error } = await db.from("appointments").update(patch).eq("id", item.b.id);
  if (error) throw error;
  return !!link;
}
