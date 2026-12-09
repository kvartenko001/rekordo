import { readLocal, writeLocal } from "@/shared/api/orgSettings";

/** Notice kinds the database creates (see staff_notifications.kind). */
export const NOTICE_KINDS = [
  { id: "assigned", label: "New job for you", hint: "Someone put you on a booking." },
  { id: "tomorrow", label: "Tomorrow's cars", hint: "The evening before, a list of what you have tomorrow." },
  { id: "rescheduled", label: "Booking moved", hint: "A job of yours got a new date or time." },
  { id: "canceled", label: "Booking cancelled", hint: "A job of yours was cancelled." },
  { id: "unassigned", label: "Taken off a job", hint: "You're no longer on a booking." },
  { id: "new_request", label: "New online booking", hint: "A client booked through your booking page or the map." },
] as const;

export interface NoticePrefs { off: string[]; sound: boolean; popup: boolean }
const KEY = "rk.noticePrefs";
const DEFAULTS: NoticePrefs = { off: [], sound: true, popup: true };

export const getNoticePrefs = (reset = false): NoticePrefs => (reset ? DEFAULTS : readLocal(KEY, DEFAULTS));
export const setNoticePrefs = (p: NoticePrefs) => {
  writeLocal(KEY, p);
  window.dispatchEvent(new Event("rk-notice-prefs"));
};

/** A short two-note chime, made in the browser so no sound file is needed. */
export function playNoticeSound() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [880, 1320].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; o.frequency.value = f;
      const t0 = ctx.currentTime + i * 0.14;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.18, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
      o.connect(g).connect(ctx.destination);
      o.start(t0); o.stop(t0 + 0.25);
    });
    setTimeout(() => ctx.close(), 800);
  } catch { /* audio blocked */ }
}
