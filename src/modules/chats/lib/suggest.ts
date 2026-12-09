import type { ChatClient, ChatMsg } from "./chat";

/* ------------------------------------------------------------------ */
/* Reading dates and times out of messages (ru, uk, de, en)            */
/* ------------------------------------------------------------------ */

const L = "(?<![\\p{L}])", R = "(?![\\p{L}])";
// ISO weekday 1..7 → patterns (full words may have endings: четверг/четверга, пятницу…)
const WEEKDAYS: [number, string][] = [
  [1, `понедельн\\p{L}*|понеділ\\p{L}*|montag\\p{L}*|monday|mon|пн`],
  [2, `вторник\\p{L}*|вівтор\\p{L}*|dienstag\\p{L}*|tuesday|tue|вт`],
  [3, `сред[ауые]|середу|середа|mittwoch\\p{L}*|wednesday|wed|ср`],
  [4, `четверг\\p{L}*|четвер\\p{L}*|donnerstag\\p{L}*|thursday|thu|чт`],
  [5, `пятниц\\p{L}*|п'ятниц\\p{L}*|пʼятниц\\p{L}*|freitag\\p{L}*|friday|fri|пт`],
  [6, `суббот\\p{L}*|субот\\p{L}*|samstag\\p{L}*|saturday|sat|сб`],
  [7, `воскресен\\p{L}*|неділ\\p{L}*|sonntag\\p{L}*|sunday|sun|вс|нд`],
];
const MONTHS: [number, string][] = [
  [0, "январ|січ|jan"], [1, "феврал|лют|feb"], [2, "март|берез|mär|mar"], [3, "апрел|квіт|apr"], [4, "мая|май|трав|mai|may"], [5, "июн|черв|jun"],
  [6, "июл|лип|jul"], [7, "август|серп|aug"], [8, "сентябр|верес|sep"], [9, "октябр|жовт|okt|oct"], [10, "ноябр|листоп|nov"], [11, "декабр|груд|dez|dec"],
];
const rx = (s: string) => new RegExp(s, "iu");

export interface When { date: Date; time: string | null; at: number }

/** Finds the first day (weekday, today/tomorrow, 17.12, 17 декабря) and time (10:00, в 10, at 9) in a text, relative to when it was written. */
export function readWhen(text: string, base: Date, skipFrom = true): When | null {
  let t = text.toLowerCase();
  // drop "from Monday / с понедельника / von Montag" so the target day wins
  if (skipFrom) t = t.replace(rx(`${L}(с|со|з|from|von|vom)\\s+(${WEEKDAYS.map((w) => w[1]).join("|")})${R}`), " ");
  let date: Date | null = null, at = Infinity;
  const set = (d: Date, i: number) => { if (i < at) { date = d; at = i; } };

  for (const [wd, p] of WEEKDAYS) {
    const m = rx(`${L}(${p})${R}`).exec(t);
    if (m) {
      const d = new Date(base); d.setHours(0, 0, 0, 0);
      const cur = ((d.getDay() + 6) % 7) + 1;
      d.setDate(d.getDate() + (((wd - cur + 7) % 7) || 7));
      set(d, m.index);
    }
  }
  const rel: [string, number][] = [["послезавтра|післязавтра|übermorgen|day after tomorrow", 2], ["завтра|tomorrow|morgen", 1], ["сегодня|сьогодні|heute|today", 0]];
  for (const [p, add] of rel) {
    const m = rx(`${L}(${p})${R}`).exec(t);
    if (m) { const d = new Date(base); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + add); set(d, m.index); break; }
  }
  const dm = /(?<!\d)(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?(?![\d:])/.exec(t);
  if (dm) {
    const d = new Date(base.getFullYear(), Number(dm[2]) - 1, Number(dm[1]));
    if (d.getTime() < base.getTime() - 864e5) d.setFullYear(d.getFullYear() + 1);
    set(d, dm.index);
  }
  for (const [mo, p] of MONTHS) {
    const m = rx(`(?<!\\d)(\\d{1,2})\\.?\\s+(${p})\\p{L}*`).exec(t);
    if (m) { const d = new Date(base.getFullYear(), mo, Number(m[1])); if (d.getTime() < base.getTime() - 864e5) d.setFullYear(d.getFullYear() + 1); set(d, m.index); }
  }

  let time: string | null = null;
  const tm = /(?<![\d.])([01]?\d|2[0-3])[:.]([0-5]\d)(?!\d)/.exec(t);
  if (tm) time = `${tm[1].padStart(2, "0")}:${tm[2]}`;
  else {
    const m = rx(`${L}(?:в|о|на|к|до|at|um|by)\\s+(\\d{1,2})(?!\\d)\\s*(утра|вечера|дня|ранку|вечора|am|pm|uhr|h)?`).exec(t);
    if (m) {
      let h = Number(m[1]);
      if (/вечер|дня|вечор|pm/.test(m[2] ?? "") && h < 12) h += 12;
      if (h >= 6 && h <= 22) time = `${String(h).padStart(2, "0")}:00`;
    }
  }
  if (!date && !time) return null;
  return { date: date ?? (() => { const d = new Date(base); d.setHours(0, 0, 0, 0); return d; })(), time, at: at === Infinity ? 0 : at };
}

/** Weekday a message moves away from ("с понедельника", "from Monday"). */
export function readFromDay(text: string): number | null {
  const t = text.toLowerCase();
  for (const [wd, p] of WEEKDAYS) if (rx(`${L}(с|со|з|from|von|vom)\\s+(${p})${R}`).test(t)) return wd;
  return null;
}

const MOVE = rx(`${L}(перенест\\p{L}*|перенес\\p{L}*|перенос\\p{L}*|перенесіть|перенести|переписат\\p{L}*|сдвинут\\p{L}*|поменять время|move|moved|reschedul\\p{L}*|postpone|verschieb\\p{L}*|verlegen)${R}`);
const YES = rx(`${L}(давайте|давай|подходит|подойдёт|подойдет|устраивает|ок|окей|хорошо|да|згода|підходить|works|okay|ok|sure|let's|lets|passt|gerne|ja)${R}`);

export const toLocalIso = (d: Date, time: string) => { const [h, m] = time.split(":").map(Number); const x = new Date(d); x.setHours(h, m, 0, 0); return x.toISOString(); };

/* ------------------------------------------------------------------ */
/* What the conversation asks the team to do                           */
/* ------------------------------------------------------------------ */

export type Suggestion =
  | { key: string; kind: "move"; apptId: number; service: string | null; from: string; to: string }
  | { key: string; kind: "book"; to: string; serviceId: number | null; service: string | null; vehicleId: number | null };

type Appt = ChatClient["appointments"][number] & { end_time?: string | null; service_id?: number | null; vehicle_id?: number | null };
const live = (a: Appt) => !["canceled", "cancelled", "no_show", "completed"].includes(a.status ?? "");

/**
 * Looks at the last messages and suggests the step the team may forget:
 * the client asked to move a booking and it was agreed → move it; the client picked one of the offered times → book it.
 */
export function suggestFor(c: ChatClient, done: string[] = []): Suggestion | null {
  const msgs = c.custom_fields?.chat ?? [];
  const tail = msgs.slice(-8);
  const now = Date.now();
  const appts = (c.appointments as Appt[]).filter((a) => a.start_time);

  // 1) a move: the client asked to move, then someone named the new day/time
  const askIdx = tail.map((m, i) => (m.dir === "in" && MOVE.test(m.text) ? i : -1)).filter((i) => i >= 0).pop();

  if (askIdx != null) {
    const ask = tail[askIdx];
    const after = tail.slice(askIdx + 1).filter((m) => m.dir !== "event");
    const sources: ChatMsg[] = [...after.filter((m) => m.dir === "out"), ask, ...after.filter((m) => m.dir === "in")];
    let target: When | null = null;
    for (const m of sources) { const w = readWhen(m.text, new Date(m.at)); if (w?.time) { target = w; break; } if (w && !target) target = w; }
    if (target) {
      const fromWd = readFromDay(ask.text);
      const upcoming = appts.filter((a) => live(a) && a.status !== "requested" && new Date(a.start_time!).getTime() > new Date(ask.at).getTime() - 864e5)
        .sort((a, b) => a.start_time!.localeCompare(b.start_time!));
      const appt = upcoming.find((a) => fromWd && ((new Date(a.start_time!).getDay() + 6) % 7) + 1 === fromWd) ?? upcoming[0];
      const time = target.time ?? (appt ? new Date(appt.start_time!).toTimeString().slice(0, 5) : null);
      if (time) {
        const to = toLocalIso(target.date, time);
        const key = `move:${ask.id}:${to}`;
        if (new Date(to).getTime() > now && !done.includes(key)) {
          if (appt && Math.abs(new Date(appt.start_time!).getTime() - new Date(to).getTime()) > 60_000)
            return { key, kind: "move", apptId: appt.id, service: appt.service_type ?? null, from: appt.start_time!, to };
          if (!appt) return { key, kind: "book", to, serviceId: null, service: null, vehicleId: c.vehicles[0]?.id ?? null };
        }
      }
    }
  }

  // 2) a booking: the studio offered times (or declined a request) and the client named one
  const last = tail[tail.length - 1];
  if (last?.dir === "in" && !MOVE.test(last.text)) {

    const prev = tail.slice(0, -1).reverse();
    const offered = prev.find((m) => m.dir === "out" || m.kind === "declined");
    const w = readWhen(last.text, new Date(last.at));

    if (offered && w?.time && (YES.test(last.text) || last.text.length < 60)) {
      const to = toLocalIso(w.date, w.time);
      const key = `book:${last.id}:${to}`;
      const has = appts.some((a) => live(a) && Math.abs(new Date(a.start_time!).getTime() - new Date(to).getTime()) < 60_000);
      if (!has && new Date(to).getTime() > now && !done.includes(key)) {
        const declined = prev.find((m) => m.kind === "declined" && m.appt);
        const src = (declined?.appt ? appts.find((a) => a.id === declined.appt) : null) ?? [...appts].sort((a, b) => b.start_time!.localeCompare(a.start_time!))[0];
        return { key, kind: "book", to, serviceId: src?.service_id ?? null, service: src?.service_type ?? null, vehicleId: src?.vehicle_id ?? c.vehicles[0]?.id ?? null };
      }
    }
  }

  return null;
}
