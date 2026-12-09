import type { ChatClient, ChatMsg } from "./chat";
import { readWhen } from "./suggest";

/**
 * Reads the conversation together with the client's visits and guesses what the client needs now,
 * so the chat can offer ready replies. Works without the AI; the AI button can add its own drafts.
 */

type Appt = ChatClient["appointments"][number];
export type Protection = "ceramic" | "ppf";
const rx = (s: string) => new RegExp(s, "iu");

const CERAMIC = rx("керамик|кераміч|кераміц|ceramic|keramik|coating");
const PPF = rx("ppf|плёнк|пленк|плівк|folie|wrap|stealth|xpel");
const WASH_Q = rx("мыть|помыть|смыть|смывать|мойк|помити|змити|мийк|wash|rinse|waschen|abwaschen|помёт|помет|птиц|bird|vogel|пятн|пляму|fleck");
const QUESTION = rx("\\?|можно|ли |уже|когда|чи |можна|can i|may i|should|kann|darf");
const YES = rx("(?<![\\p{L}])(да|давайте|давай|запиш\\p{L}*|у вас|к вам|хочу|конечно|так|звісно|до вас|yes|sure|book|please|ja|gerne|bei ihnen)(?![\\p{L}])");
const ASK_BOOK = rx("записат|запишем|записать|запис|у нас|к нам|book|termin|bei uns|до нас");
const THANKS = rx("спасибо|благодар|дякую|thank|thx|danke");
const STATUS_Q = rx("готов|забрать|забирать|когда закончите|ready|pick up|fertig|abholen|готова|готове");
export const WASH_SERVICE = rx("мойк|мийк|wash|wäsche|waschen");

export type Intent =
  | { kind: "aftercare"; prot: Protection; days: number; wait: number; service: string | null }
  | { kind: "wantsBooking"; serviceHint: "wash" | null }
  | { kind: "thanks" }
  | { kind: "status"; appt: Appt }
  | null;

export interface Context { lastDone: { appt: Appt; days: number } | null; prot: { prot: Protection; at: string; service: string | null } | null }

const daysSince = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / 864e5);
const WAIT: Record<Protection, number> = { ceramic: 7, ppf: 7 };

/** Last finished visit, and the last protection job (ceramic or film) — from bookings, or from our own aftercare message in the chat. */
export function contextOf(c: ChatClient): Context {
  const done = c.appointments.filter((a) => a.status === "completed" && a.start_time).sort((a, b) => (b.end_time ?? b.start_time!).localeCompare(a.end_time ?? a.start_time!));
  const lastDone = done[0] ? { appt: done[0], days: daysSince(done[0].end_time ?? done[0].start_time!) } : null;
  let prot: Context["prot"] = null;
  const pa = done.find((a) => CERAMIC.test(a.service_type ?? "") || PPF.test(a.service_type ?? ""));
  if (pa) prot = { prot: CERAMIC.test(pa.service_type ?? "") ? "ceramic" : "ppf", at: pa.end_time ?? pa.start_time!, service: pa.service_type };
  const msgs = c.custom_fields?.chat ?? [];
  const note = [...msgs].reverse().find((m) => m.dir === "out" && (CERAMIC.test(m.text) || PPF.test(m.text)) && WASH_Q.test(m.text));
  if (note && (!prot || note.at > prot.at)) prot = { prot: CERAMIC.test(note.text) ? "ceramic" : "ppf", at: note.at, service: prot?.service ?? null };
  return { lastDone, prot };
}

/** What the client's last message is about. */
export function intentOf(c: ChatClient, ctx: Context): Intent {
  const msgs = (c.custom_fields?.chat ?? []).filter((m) => m.dir !== "event");
  const last = msgs[msgs.length - 1];
  if (!last || last.dir !== "in") return null;
  const prevOut = [...msgs].slice(0, -1).reverse().find((m) => m.dir === "out");
  const text = last.text;

  if (prevOut && ASK_BOOK.test(prevOut.text) && YES.test(text) && !readWhen(text, new Date(last.at))?.time)
    return { kind: "wantsBooking", serviceHint: WASH_SERVICE.test(prevOut.text) || WASH_Q.test(prevOut.text) ? "wash" : null };
  if (ctx.prot && WASH_Q.test(text) && QUESTION.test(text) && daysSince(ctx.prot.at) <= 120)
    return { kind: "aftercare", prot: ctx.prot.prot, days: daysSince(ctx.prot.at), wait: WAIT[ctx.prot.prot], service: ctx.prot.service };
  if (STATUS_Q.test(text) && QUESTION.test(text)) {
    const today = new Date().toDateString();
    const a = c.appointments.find((x) => x.start_time && new Date(x.start_time).toDateString() === today && !["canceled", "cancelled", "no_show"].includes(x.status ?? ""))
      ?? c.appointments.filter((x) => x.start_time && new Date(x.start_time).getTime() > Date.now() && !["canceled", "cancelled", "no_show", "requested"].includes(x.status ?? "")).sort((a, b) => a.start_time!.localeCompare(b.start_time!))[0];
    if (a) return { kind: "status", appt: a };
  }
  if (THANKS.test(text) && text.length < 80) return { kind: "thanks" };
  return null;
}

/** Messages for the assistant: what it should know to draft a reply. */
export function aiContext(c: ChatClient, ctx: Context, free: string[], lang: string) {
  const msgs: ChatMsg[] = (c.custom_fields?.chat ?? []).slice(-20);
  return {
    client: c.name, language: lang,
    cars: c.vehicles.map((v) => `${v.brand} ${v.model} ${v.license_plate ?? ""}`.trim()),
    visits: c.appointments.filter((a) => a.start_time).sort((a, b) => b.start_time!.localeCompare(a.start_time!)).slice(0, 8)
      .map((a) => ({ service: a.service_type, date: a.start_time, status: a.status })),
    last_protection: ctx.prot ? { type: ctx.prot.prot, days_ago: daysSince(ctx.prot.at) } : null,
    free_times: free.slice(0, 8),
    conversation: msgs.map((m) => ({ from: m.dir === "in" ? "client" : m.dir === "out" ? "studio" : "event", at: m.at, channel: m.ch, text: m.dir === "event" ? `${m.kind}: ${m.text}` : m.text })),
  };
}
