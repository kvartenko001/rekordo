import { db } from "@/shared/api/db";
import { supabase } from "@/shared/api/supabase/client";
import { stepsOf, stepsToText, type Service, type Step } from "./service";
import { libraryContent, type LibEntry } from "./library";

/**
 * Services are shown in the interface language. Each service keeps translations next to its own text
 * (cost_breakdown.i18n[lang]); the studio's demo services are covered by the table below, anything else
 * is translated by the assistant the first time it is opened in another language.
 */
export interface ServiceText { name: string; description: string; steps: { title: string; text: string }[] }
type Tr = { ru: string; de: string; uk: string };

// demo catalogue (seed) — names, descriptions and the generic steps
const KNOWN: Record<string, Tr> = {
  "Signature Hand Wash": { ru: "Фирменная ручная мойка", de: "Signature-Handwäsche", uk: "Фірмова ручна мийка" },
  "Premium Wash & Interior": { ru: "Премиум-мойка и салон", de: "Premium-Wäsche & Innenraum", uk: "Преміум-мийка й салон" },
  "Interior Deep Clean": { ru: "Химчистка салона", de: "Innenraum-Tiefenreinigung", uk: "Хімчистка салону" },
  "Leather Restoration": { ru: "Восстановление кожи", de: "Lederrestaurierung", uk: "Відновлення шкіри" },
  "One-Step Polish": { ru: "Полировка в один шаг", de: "Einstufige Politur", uk: "Полірування в один крок" },
  "Paint Correction (2-step)": { ru: "Коррекция лака (2 этапа)", de: "Lackkorrektur (2-stufig)", uk: "Корекція лаку (2 етапи)" },
  "Ceramic Coating 3 years": { ru: "Керамика · 3 года", de: "Keramikversiegelung · 3 Jahre", uk: "Кераміка · 3 роки" },
  "Ceramic Coating 5 years": { ru: "Керамика · 5 лет", de: "Keramikversiegelung · 5 Jahre", uk: "Кераміка · 5 років" },
  "PPF Front (bonnet, bumper, mirrors)": { ru: "PPF перед (капот, бампер, зеркала)", de: "PPF Front (Haube, Stoßstange, Spiegel)", uk: "PPF перед (капот, бампер, дзеркала)" },
  "PPF Full Body": { ru: "PPF на весь кузов", de: "PPF Vollfolierung", uk: "PPF на весь кузов" },
  "Ceramic Maintenance": { ru: "Обслуживание керамики", de: "Keramik-Wartung", uk: "Обслуговування кераміки" },
  "Wheel Ceramic & Calipers": { ru: "Керамика дисков и суппортов", de: "Felgen- & Bremssattel-Keramik", uk: "Кераміка дисків і супортів" },
  "Window Tint (rear)": { ru: "Тонировка задних стёкол", de: "Scheibentönung hinten", uk: "Тонування задніх стекол" },
  "Engine Bay Detail": { ru: "Детейлинг подкапотного пространства", de: "Motorraumreinigung", uk: "Детейлінг підкапотного простору" },
  "Pre-Sale / Handover Prep": { ru: "Предпродажная подготовка", de: "Verkaufs- / Übergabevorbereitung", uk: "Передпродажна підготовка" },
  "Headlight Restoration": { ru: "Восстановление фар", de: "Scheinwerferaufbereitung", uk: "Відновлення фар" },
  "Two-bucket hand wash, wheels & arches, snow foam, hand dry, tyre dressing": { ru: "Ручная мойка двумя вёдрами, диски и арки, пена, сушка вручную, чернение шин", de: "Zwei-Eimer-Handwäsche, Felgen und Radkästen, Vorschaum, Handtrocknung, Reifenpflege", uk: "Ручна мийка двома відрами, диски й арки, піна, сушіння вручну, чорніння шин" },
  "Hand wash plus full interior vacuum, leather wipe-down, glass, trims": { ru: "Ручная мойка плюс пылесос всего салона, протирка кожи, стёкла и пластик", de: "Handwäsche plus Innenraum saugen, Leder abwischen, Scheiben und Verkleidungen", uk: "Ручна мийка плюс пилосос усього салону, протирання шкіри, скло й пластик" },
  "Steam cleaning, shampoo carpets, leather cleaning & conditioning, odour treatment": { ru: "Пар, шампунь для ковров, чистка и питание кожи, удаление запахов", de: "Dampfreinigung, Teppichshampoo, Lederreinigung und -pflege, Geruchsbehandlung", uk: "Пара, шампунь для килимів, чистка й живлення шкіри, видалення запахів" },
  "Leather deep clean, repair of wear, recolour and protective sealant": { ru: "Глубокая чистка кожи, ремонт потёртостей, покраска и защитный состав", de: "Leder-Tiefenreinigung, Reparatur von Abrieb, Nachfärben und Schutzversiegelung", uk: "Глибока чистка шкіри, ремонт потертостей, фарбування й захисний склад" },
  "Decontamination and single-stage machine polish for gloss": { ru: "Деконтаминация и машинная полировка в один шаг для блеска", de: "Dekontamination und einstufige Maschinenpolitur für Glanz", uk: "Деконтамінація й машинне полірування в один крок для блиску" },
  "Two-stage correction removing swirls and holograms, panel wipe": { ru: "Двухэтапная коррекция: убираем голограммы и риски, обезжиривание", de: "Zweistufige Korrektur gegen Swirls und Hologramme, Entfettung", uk: "Двоетапна корекція: прибираємо голограми й риски, знежирення" },
  "Correction + 9H ceramic coating, 3-year warranty, wheels & glass": { ru: "Коррекция + керамика 9H, гарантия 3 года, диски и стёкла", de: "Korrektur + 9H-Keramik, 3 Jahre Garantie, Felgen und Scheiben", uk: "Корекція + кераміка 9H, гарантія 3 роки, диски й скло" },
  "Full correction + multi-layer ceramic, 5-year warranty": { ru: "Полная коррекция + многослойная керамика, гарантия 5 лет", de: "Vollkorrektur + Mehrschicht-Keramik, 5 Jahre Garantie", uk: "Повна корекція + багатошарова кераміка, гарантія 5 років" },
  "Self-healing PPF on high-impact zones": { ru: "Самовосстанавливающаяся плёнка PPF на ударные зоны", de: "Selbstheilende PPF auf exponierten Zonen", uk: "Самовідновна плівка PPF на ударні зони" },
  "Full body self-healing paint protection film, invisible edges": { ru: "Самовосстанавливающаяся защитная плёнка на весь кузов, незаметные края", de: "Selbstheilende Lackschutzfolie auf der ganzen Karosserie, unsichtbare Kanten", uk: "Самовідновна захисна плівка на весь кузов, непомітні краї" },
  "Safe wash + coating top-up for coated vehicles": { ru: "Бережная мойка и обновление покрытия для машин с керамикой", de: "Schonende Wäsche + Auffrischung für versiegelte Fahrzeuge", uk: "Дбайлива мийка й оновлення покриття для авто з керамікою" },
  "Wheels off, deep clean, ceramic on faces & barrels, calipers": { ru: "Снятие колёс, глубокая чистка, керамика на лицевую и внутреннюю часть дисков, суппорты", de: "Räder ab, Tiefenreinigung, Keramik auf Felgenfront und -innenseite, Bremssättel", uk: "Зняття коліс, глибока чистка, кераміка на лицьову й внутрішню частину дисків, супорти" },
  "Premium nano-ceramic tint for rear windows": { ru: "Премиальная нанокерамическая тонировка задних стёкол", de: "Premium-Nanokeramik-Tönung für die hinteren Scheiben", uk: "Преміальне нанокерамічне тонування задніх стекол" },
  "Safe degrease, steam, dressing of plastics": { ru: "Бережное обезжиривание, пар, консервация пластика", de: "Schonendes Entfetten, Dampf, Kunststoffpflege", uk: "Дбайливе знежирення, пара, консервація пластику" },
  "Full refresh before sale or delivery, photos included": { ru: "Полное освежение перед продажей или выдачей, с фотографиями", de: "Komplette Auffrischung vor Verkauf oder Übergabe, inklusive Fotos", uk: "Повне освіження перед продажем або видачею, з фото" },
  "Sanding, polishing and UV sealing of headlights": { ru: "Шлифовка, полировка и УФ-защита фар", de: "Schleifen, Polieren und UV-Versiegelung der Scheinwerfer", uk: "Шліфування, полірування й УФ-захист фар" },
  "Inspect and photograph the car": { ru: "Осмотреть и сфотографировать машину", de: "Auto prüfen und fotografieren", uk: "Оглянути й сфотографувати авто" },
  "Prepare and protect sensitive areas": { ru: "Подготовить и защитить чувствительные зоны", de: "Empfindliche Bereiche vorbereiten und schützen", uk: "Підготувати й захистити чутливі зони" },
  "Quality check under inspection lights": { ru: "Проверка качества под лампами", de: "Qualitätskontrolle unter Inspektionslicht", uk: "Перевірка якості під лампами" },
  "After photos, handover": { ru: "Фото после и выдача", de: "Fotos danach, Übergabe", uk: "Фото після й видача" },
};
const PERFORM: Tr = { ru: "Выполнить", de: "Ausführen", uk: "Виконати" };

function known(text: string, lang: string): string | null {
  if (lang === "en" || !text) return null;
  const hit = KNOWN[text.trim()];
  if (hit) return hit[lang as keyof Tr] ?? null;
  const m = text.match(/^Perform:\s*(.+)$/);
  if (m) { const inner = known(m[1], lang); if (inner) return `${PERFORM[lang as keyof Tr]}: ${inner.charAt(0).toLowerCase()}${inner.slice(1)}`; }
  return null;
}

type I18n = Partial<Record<string, ServiceText>>;
const baseLang = (s: Service) => (s.cost_breakdown as { lang?: string } | null)?.lang ?? "en";
const stored = (s: Service, lang: string) => ((s.cost_breakdown as { i18n?: I18n } | null)?.i18n ?? {})[lang];

/** Name, description and steps (with their photos) in the given language, as far as we have them. */
export function localized(s: Service, lang: string): { name: string; description: string | null; steps: Step[]; translated: boolean; missing: boolean } {
  const steps = stepsOf(s);
  if (lang === baseLang(s)) return { name: s.name, description: s.description, steps, translated: false, missing: false };
  const t = stored(s, lang);
  if (t) {
    return {
      name: t.name || s.name, description: t.description || s.description, translated: true, missing: false,
      steps: steps.map((st, i) => ({ ...st, title: t.steps?.[i]?.title || st.title, text: t.steps?.[i]?.text ?? st.text })),
    };
  }
  // demo catalogue
  const name = known(s.name, lang), desc = s.description ? known(s.description, lang) : null;
  const tsteps = steps.map((st) => ({ ...st, title: known(st.title, lang) ?? st.title, text: (st.text && known(st.text, lang)) || st.text }));
  const allSteps = steps.every((st, i) => !st.title || tsteps[i].title !== st.title);
  const covered = !!name && (!s.description || !!desc) && allSteps;
  return { name: name ?? s.name, description: desc ?? s.description, steps: tsteps, translated: covered, missing: !covered };
}

/** Name only, for lists and booking pickers. */
export const localName = (s: Service, lang: string) => localized(s, lang).name;

/** Asks the assistant to translate the service and keeps the result on it; false if the assistant is not connected. */
export async function translateService(s: Service, lang: string): Promise<boolean> {
  const steps = stepsOf(s);
  try {
    const { data, error } = await supabase.functions.invoke("ai-agent", {
      body: { task: "translate_service", lang, text: { name: s.name, description: s.description ?? "", steps: steps.map((x) => ({ title: x.title, text: x.text })) } },
    });
    if (error || !data?.steps) return false;
    const cb = (s.cost_breakdown ?? {}) as Record<string, unknown>;
    const i18n = { ...((cb.i18n as I18n) ?? {}), [lang]: { name: String(data.name ?? s.name), description: String(data.description ?? ""), steps: data.steps } };
    const up = await db.from("services").update({ cost_breakdown: { ...cb, lang: baseLang(s), i18n } }).eq("id", s.id);
    return !up.error;
  } catch { return false; }
}

/** Puts a library procedure on a service: steps with photos, description and all translations. Price, time, materials and costs stay. */
export async function applyLibrary(s: Service, e: LibEntry) {
  const c = libraryContent(e);
  const cb = (s.cost_breakdown ?? {}) as Record<string, unknown>;
  // keep the studio's own name in every language unless the demo table knows a translation
  const i18n = Object.fromEntries(Object.entries(c.i18n).map(([l, v]) => [l, { ...v, name: l === "en" ? s.name : known(s.name, l) ?? v.name }]));
  const up = await db.from("services").update({
    description: c.description, step_instructions: stepsToText(c.base),
    cost_breakdown: { ...cb, steps: c.base, media: [c.cover], lang: "en", i18n, library: e.key },
  }).eq("id", s.id);
  if (up.error) throw up.error;
}
