import { useEffect, useRef, useState } from "react";
import i18n from "i18next";

/* eslint-disable @typescript-eslint/no-explicit-any -- the Web Speech API has no TypeScript types in this setup */
type Rec = { lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void; onresult: ((e: any) => void) | null; onend: (() => void) | null; onerror: ((e: any) => void) | null };
const Ctor = (): (new () => Rec) | null => (typeof window === "undefined" ? null : (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition ?? null);

const UI_TO_VOICE: Record<string, string> = { ru: "ru-RU", uk: "uk-UA", de: "de-DE", en: "en-US" };
export const voiceLang = () => {
  try { const v = JSON.parse(localStorage.getItem("rk.ai.voice") ?? "null"); if (v?.l) return String(v.l); } catch { /* ignore */ }
  return UI_TO_VOICE[i18n.language] ?? "ru-RU";
};
export const canDictate = () => !!Ctor();

/**
 * Speech to text in the browser. start(base) keeps `base` and appends what is said; onText gets the live text.
 * The language is the one picked in the assistant, else the interface language.
 */
export function useDictation(onText: (text: string) => void, onError?: (code: string) => void) {
  const [listening, setListening] = useState(false);
  const rec = useRef<Rec | null>(null);
  const cb = useRef(onText); cb.current = onText;
  useEffect(() => () => rec.current?.stop(), []);

  const start = (base = "") => {
    const C = Ctor();
    if (!C) { onError?.("unsupported"); return; }
    rec.current?.stop();
    const r = new C();
    r.lang = voiceLang(); r.continuous = true; r.interimResults = true;
    const head = base.trim() ? `${base.trim()} ` : "";
    r.onresult = (e) => {
      let fin = "", tmp = "";
      for (let i = 0; i < e.results.length; i++) { const x = e.results[i]; if (x.isFinal) fin += x[0].transcript; else tmp += x[0].transcript; }
      cb.current(head + fin + tmp);
    };
    r.onerror = (e) => { if (e?.error !== "aborted" && e?.error !== "no-speech") onError?.(String(e?.error ?? "error")); };
    r.onend = () => { if (rec.current === r) { rec.current = null; setListening(false); } };
    rec.current = r; r.start(); setListening(true);
  };
  const stop = () => rec.current?.stop();
  return { listening, start, stop, toggle: (base = "") => (listening ? stop() : start(base)) };
}
