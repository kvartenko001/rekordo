import { supabase } from "@/shared/api/supabase/client";
import { orgFilePath } from "@/shared/api/org";

/** A photo or video attached to a step or to the service. */
export interface Media { url: string; type: string; name: string }
/** One step of the procedure: what to do, how, and a photo or video showing it. */
export interface Step { id: string; title: string; text: string; media: Media[] }
export interface Material { name: string; quantity: string; unit_cost: number; total_cost: number }

export interface Service {
  id: number;
  name: string;
  category: string | null;
  price: number | null;
  duration_minutes: number | null;
  description: string | null;
  created_at: string;
  is_active?: boolean | null;
  step_instructions?: string | null;
  materials?: Material[] | null;
  cost_breakdown?: {
    material_cost?: number; labor_cost?: number; overhead?: number; total_cost?: number; profit_margin?: number;
    media?: Media[]; steps?: Step[];
  } | null;
}

export const CATEGORIES = ["Exterior", "Interior", "Protection", "Paint", "Wheels", "Engine", "Wrap", "Maintenance", "Upgrade"] as const;
export const newId = () => Math.random().toString(36).slice(2, 10);
export const isVideo = (m: Media) => m.type.startsWith("video/") || /\.(mp4|mov|webm|m4v)$/i.test(m.url);

/** Steps of a service: the structured blocks if it has them, otherwise the old numbered text split into steps. */
export function stepsOf(s: Pick<Service, "cost_breakdown" | "step_instructions">): Step[] {
  const saved = s.cost_breakdown?.steps;
  if (Array.isArray(saved) && saved.length) return saved.map((x) => ({ id: x.id || newId(), title: x.title ?? "", text: x.text ?? "", media: x.media ?? [] }));
  return (s.step_instructions ?? "").split("\n").map((l) => l.replace(/^\s*\d+[.)]\s*/, "").trim()).filter(Boolean).map((l) => {
    const [title, ...rest] = l.split(/\s+[—–-]\s+/);
    return { id: newId(), title: title.trim(), text: rest.join(" — ").trim(), media: [] };
  });
}

/** Plain numbered text of the steps, kept next to the blocks for search, the assistant and older screens. */
export const stepsToText = (steps: Step[]) => steps.filter((x) => x.title.trim() || x.text.trim())
  .map((x, i) => `${i + 1}. ${x.title.trim()}${x.text.trim() ? ` — ${x.text.trim().replace(/\s*\n+\s*/g, " ")}` : ""}`).join("\n");

/** First picture of the service: its cover, else the first photo of a step. */
export function coverOf(s: Service): string | null {
  const all = [...(s.cost_breakdown?.media ?? []), ...stepsOf(s).flatMap((x) => x.media)];
  return all.find((m) => !isVideo(m))?.url ?? null;
}

export function costOf(s: Service) {
  const cb = s.cost_breakdown ?? {};
  const materials = (s.materials ?? []).reduce((a, m) => a + Number(m.total_cost || 0), 0) || Number(cb.material_cost ?? 0);
  const labor = Number(cb.labor_cost ?? 0), overhead = Number(cb.overhead ?? 0);
  const total = materials + labor + overhead || Number(cb.total_cost ?? 0);
  const price = Number(s.price ?? 0);
  return { materials, labor, overhead, total, profit: price - total, margin: price ? ((price - total) / price) * 100 : 0 };
}

/** Uploads a step photo or video to the studio's service media folder and returns its link. */
export async function uploadMedia(file: File): Promise<Media> {
  const path = await orgFilePath(`services/${Date.now()}-${file.name.replace(/[^\w.-]+/g, "_")}`);
  const up = await supabase.storage.from("service-photos").upload(path, file, { contentType: file.type });
  if (up.error) throw up.error;
  return { url: supabase.storage.from("service-photos").getPublicUrl(path).data.publicUrl, type: file.type || "image/jpeg", name: file.name };
}

/* ---------------- dictation → steps ---------------- */

export interface Structured { name?: string; description?: string; steps: { title: string; text: string }[] }

/** Asks the assistant to turn a dictated text into a description and steps; returns null if the assistant is not connected. */
export async function structureWithAI(transcript: string, lang: string): Promise<Structured | null> {
  try {
    const { data, error } = await supabase.functions.invoke("ai-agent", { body: { task: "service_steps", text: transcript, lang } });
    if (error || !data || data.error || !Array.isArray(data.steps)) return null;
    return { name: data.name || undefined, description: data.description || undefined, steps: (data.steps as Structured["steps"]).filter((x) => x && (x.title || x.text)) };
  } catch { return null; }
}

const MARKERS = [
  "шаг номер", "шаг", "этап", "во-первых", "во-вторых", "в-третьих", "сначала", "первым делом", "после этого", "после чего", "потом", "затем", "далее", "дальше", "в конце", "наконец", "напоследок",
  "крок", "спочатку", "після цього", "потім", "далі", "наприкінці", "нарешті",
  "step", "first of all", "firstly", "first", "after that", "afterwards", "then", "next", "finally", "lastly",
  "schritt", "zuerst", "zunächst", "als nächstes", "danach", "anschließend", "dann", "zum schluss", "schließlich",
];
const esc = (m: string) => m.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&");
const MARK = MARKERS.map(esc).join("|");
const NUM = "(?:\\d+|один|одна|два|две|три|четыре|пять|шесть|семь|восемь|девять|десять|первый|второй|третий|четв[её]ртый|пятый|шестой|седьмой|восьмой|девятый|десятый|one|two|three|four|five|six|seven|eight|nine|ten|eins|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn)";
const LEAD = new RegExp(`^(?:(?:${MARK})(?:\\s+${NUM})?|${NUM}\\s+(?:шаг|этап|step|schritt|крок))(?=[\\s,.:;—-]|$)[\\s,.:;—-]*`, "i");
const NOUNS = /^(шаг|этап|step|schritt|крок)/i;
const SEQ = MARKERS.filter((m) => !NOUNS.test(m)).map(esc).join("|");
// "step / шаг" starts a new part only after punctuation; "then / потом" also mid-sentence.
const SPLIT = new RegExp(`(?:[.!?;]\\s+|,\\s+)(?=(?:${MARK})(?=[\\s,.:;—-]|$))|\\s(?=(?:${SEQ})(?=[\\s,.:;—-]|$))`, "gi");
const letters = (p: string) => (p.match(/[\p{L}\p{N}]/gu) ?? []).length;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const strip = (s: string) => { let x = s.trim(); for (let i = 0; i < 3 && LEAD.test(x); i++) x = x.replace(LEAD, "").trim(); return x.replace(/[.,;\s]+$/, ""); };

/** Without the assistant: splits a dictated text into steps by words like "first / then / step two / finally" or by sentences. */
export function structureLocally(transcript: string): Structured {
  const text = transcript.replace(/\s+/g, " ").trim();
  if (!text) return { steps: [] };
  let parts = text.split(SPLIT).map((p) => p.trim()).filter((p) => letters(p) > 2);
  let description: string | undefined;
  if (parts.length < 2) parts = text.split(/(?<=[.!?])\s+/).map((p) => p.trim()).filter(Boolean);
  else if (!new RegExp(`^(?:${MARK})`, "i").test(parts[0])) description = cap(parts.shift()!.replace(/[,;\s]+$/, ""));
  const steps = parts.map(strip).filter(Boolean).map((p) => {
    const m = p.match(/^(.{3,60}?)(?:[.:;!?]\s+|,\s+|\s+[—–-]\s+)(.+)$/);
    if (m && m[1].split(/\s+/).length <= 8) return { title: cap(m[1].trim()), text: cap(m[2].trim()) };
    const words = p.split(/\s+/);
    return words.length <= 8 ? { title: cap(p), text: "" } : { title: cap(words.slice(0, 5).join(" ")), text: cap(p) };
  });
  return { description, steps };
}

/* ---------------- starting templates ---------------- */

type L = Record<"ru" | "en" | "de" | "uk", string>;
interface Tpl { key: string; category: string; price: number; minutes: number; name: L; description: L; steps: [L, L][]; materials: Material[] }
const tr = (l: L, lang: string) => l[(lang as keyof L)] ?? l.en;

export const TEMPLATES: Tpl[] = [
  {
    key: "wash", category: "Exterior", price: 89, minutes: 90,
    name: { ru: "Ручная мойка", en: "Hand wash", de: "Handwäsche", uk: "Ручна мийка" },
    description: { ru: "Бесконтактная пена, мойка двумя вёдрами, диски и сушка без разводов.", en: "Snow foam, two-bucket wash, wheels and a streak-free dry.", de: "Snow Foam, Zwei-Eimer-Wäsche, Felgen und streifenfreies Trocknen.", uk: "Безконтактна піна, миття двома відрами, диски й сушіння без розводів." },
    steps: [
      [{ ru: "Осмотр и фото", en: "Inspect and photograph", de: "Prüfen und fotografieren", uk: "Огляд і фото" }, { ru: "Обойти машину, сфотографировать сколы и царапины до работы.", en: "Walk around the car and photograph chips and scratches before you start.", de: "Rund ums Auto gehen, Steinschläge und Kratzer vorher fotografieren.", uk: "Обійти авто, сфотографувати сколи й подряпини до роботи." }],
      [{ ru: "Диски и арки", en: "Wheels and arches", de: "Felgen und Radkästen", uk: "Диски й арки" }, { ru: "Очиститель дисков, щётки, смыть до основной мойки.", en: "Wheel cleaner and brushes, rinse before the main wash.", de: "Felgenreiniger und Bürsten, vor der Hauptwäsche abspülen.", uk: "Очисник дисків, щітки, змити до основного миття." }],
      [{ ru: "Пена", en: "Snow foam", de: "Vorschaum", uk: "Піна" }, { ru: "Нанести пену на сухой кузов, выдержать 5 минут, смыть сверху вниз.", en: "Foam the dry body, leave 5 minutes, rinse top to bottom.", de: "Schaum auf die trockene Karosserie, 5 Minuten wirken lassen, von oben nach unten abspülen.", uk: "Нанести піну на сухий кузов, витримати 5 хвилин, змити згори донизу." }],
      [{ ru: "Контактная мойка", en: "Two-bucket wash", de: "Zwei-Eimer-Wäsche", uk: "Контактне миття" }, { ru: "Два ведра с сепараторами, рукавица, прямые движения, панель за панелью.", en: "Two buckets with grit guards, a mitt, straight lines, panel by panel.", de: "Zwei Eimer mit Grit Guard, Handschuh, gerade Bahnen, Teil für Teil.", uk: "Два відра з сепараторами, рукавиця, прямі рухи, панель за панеллю." }],
      [{ ru: "Сушка и выдача", en: "Dry and hand over", de: "Trocknen und übergeben", uk: "Сушіння й видача" }, { ru: "Сушильное полотенце и воздух, проверить при свете, фото после.", en: "Drying towel and air, check under the lights, after photos.", de: "Trockentuch und Luft, unter Licht prüfen, Fotos danach.", uk: "Сушильний рушник і повітря, перевірити при світлі, фото після." }],
    ],
    materials: [{ name: "Snow foam", quantity: "100 ml", unit_cost: 0.65, total_cost: 0.65 }, { name: "Shampoo", quantity: "50 ml", unit_cost: 0.3, total_cost: 0.3 }, { name: "Microfibre towels", quantity: "4", unit_cost: 1, total_cost: 4 }],
  },
  {
    key: "polish", category: "Paint", price: 690, minutes: 480,
    name: { ru: "Полировка в 2 шага", en: "Two-step polish", de: "Zweistufige Politur", uk: "Полірування у 2 кроки" },
    description: { ru: "Абразивная и финишная полировка: убираем голограммы и мелкие царапины, возвращаем глубину цвета.", en: "Cut and finish: removes swirls and light scratches and brings back depth of colour.", de: "Schleif- und Finishpolitur: entfernt Hologramme und feine Kratzer, bringt Farbtiefe zurück.", uk: "Абразивне й фінішне полірування: прибираємо голограми й дрібні подряпини, повертаємо глибину кольору." },
    steps: [
      [{ ru: "Мойка и деконтаминация", en: "Wash and decontaminate", de: "Wäsche und Dekontamination", uk: "Мийка й деконтамінація" }, { ru: "Мойка, очиститель от железа, глина.", en: "Wash, iron remover, clay.", de: "Wäsche, Flugrostentferner, Knete.", uk: "Мийка, очисник від заліза, глина." }],
      [{ ru: "Замер ЛКП и оклейка", en: "Paint depth and masking", de: "Lackschichtmessung und Abkleben", uk: "Заміри ЛФП і обклеювання" }, { ru: "Толщиномер по всем деталям, записать слабые места, заклеить резину и пластик.", en: "Measure every panel, note thin spots, mask rubber and plastics.", de: "Jedes Teil messen, dünne Stellen notieren, Gummi und Kunststoff abkleben.", uk: "Товщиномір по всіх деталях, записати слабкі місця, заклеїти гуму й пластик." }],
      [{ ru: "Абразивная полировка", en: "Cutting stage", de: "Schleifpolitur", uk: "Абразивне полірування" }, { ru: "Тестовый участок, затем деталь за деталью, контроль под лампой.", en: "Test spot first, then panel by panel, check under the lamp.", de: "Erst Testfläche, dann Teil für Teil, Kontrolle unter der Lampe.", uk: "Тестова ділянка, потім деталь за деталлю, контроль під лампою." }],
      [{ ru: "Финишная полировка", en: "Finishing stage", de: "Finishpolitur", uk: "Фінішне полірування" }, { ru: "Мягкий пад и финишная паста до глубокого блеска.", en: "Soft pad and finishing polish to a deep gloss.", de: "Weiches Pad und Finish bis zum Tiefenglanz.", uk: "М'який пад і фінішна паста до глибокого блиску." }],
      [{ ru: "Обезжиривание и проверка", en: "Panel wipe and check", de: "Entfetten und prüfen", uk: "Знежирення й перевірка" }, { ru: "IPA, осмотр при разном свете, фото до/после.", en: "IPA wipe, inspect in different light, before/after photos.", de: "IPA, bei verschiedenem Licht prüfen, Vorher/Nachher-Fotos.", uk: "IPA, огляд при різному світлі, фото до/після." }],
    ],
    materials: [{ name: "Cutting compound", quantity: "150 ml", unit_cost: 6, total_cost: 6 }, { name: "Finishing polish", quantity: "100 ml", unit_cost: 5, total_cost: 5 }, { name: "Pads", quantity: "3", unit_cost: 4, total_cost: 12 }],
  },
  {
    key: "ceramic", category: "Protection", price: 1450, minutes: 720,
    name: { ru: "Керамическое покрытие", en: "Ceramic coating", de: "Keramikversiegelung", uk: "Керамічне покриття" },
    description: { ru: "Подготовка, лёгкая полировка и керамика на кузов: блеск и защита на годы.", en: "Prep, light polish and a ceramic coating on the body: gloss and protection for years.", de: "Vorbereitung, leichte Politur und Keramik auf die Karosserie: Glanz und Schutz für Jahre.", uk: "Підготовка, легке полірування й кераміка на кузов: блиск і захист на роки." },
    steps: [
      [{ ru: "Мойка и деконтаминация", en: "Wash and decontaminate", de: "Wäsche und Dekontamination", uk: "Мийка й деконтамінація" }, { ru: "Полная мойка, железо, глина, сушка.", en: "Full wash, iron remover, clay, dry.", de: "Komplette Wäsche, Flugrost, Knete, trocknen.", uk: "Повна мийка, залізо, глина, сушіння." }],
      [{ ru: "Лёгкая полировка", en: "Light polish", de: "Leichte Politur", uk: "Легке полірування" }, { ru: "Одношаговая полировка, чтобы керамика легла на чистый лак.", en: "One-step polish so the coating bonds to clean paint.", de: "Einstufige Politur, damit die Keramik auf sauberem Lack haftet.", uk: "Однокрокове полірування, щоб кераміка лягла на чистий лак." }],
      [{ ru: "Обезжиривание", en: "Panel wipe", de: "Entfetten", uk: "Знежирення" }, { ru: "IPA или спец. очиститель по всем деталям, в перчатках.", en: "IPA or prep spray on every panel, with gloves on.", de: "IPA oder Prep-Spray auf jedes Teil, mit Handschuhen.", uk: "IPA або спецочисник по всіх деталях, у рукавичках." }],
      [{ ru: "Нанесение керамики", en: "Apply the coating", de: "Keramik auftragen", uk: "Нанесення кераміки" }, { ru: "Участки 50×50 см крест-накрест, выдержка по инструкции, снять излишки.", en: "50×50 cm sections in a cross pattern, flash time as per the bottle, level off.", de: "Felder 50×50 cm kreuzweise, Ablüftzeit laut Hersteller, abnehmen.", uk: "Ділянки 50×50 см навхрест, витримка за інструкцією, зняти надлишки." }],
      [{ ru: "Отверждение и выдача", en: "Cure and hand over", de: "Aushärten und übergeben", uk: "Затвердіння й видача" }, { ru: "ИК-лампы или 12 часов в боксе; рассказать клиенту про уход, фото после.", en: "IR lamps or 12 hours indoors; explain aftercare to the client, after photos.", de: "IR-Lampen oder 12 Stunden in der Halle; Pflege erklären, Fotos danach.", uk: "ІЧ-лампи або 12 годин у боксі; розповісти клієнту про догляд, фото після." }],
    ],
    materials: [{ name: "Ceramic coating 30 ml", quantity: "1", unit_cost: 90, total_cost: 90 }, { name: "IPA panel wipe", quantity: "200 ml", unit_cost: 3, total_cost: 3 }, { name: "Applicators and towels", quantity: "set", unit_cost: 12, total_cost: 12 }],
  },
  {
    key: "interior", category: "Interior", price: 290, minutes: 240,
    name: { ru: "Химчистка салона", en: "Interior deep clean", de: "Innenraum-Tiefenreinigung", uk: "Хімчистка салону" },
    description: { ru: "Пылесос, чистка сидений и ковров, пластик, стёкла и запах.", en: "Vacuum, seats and carpets, plastics, glass and odour.", de: "Saugen, Sitze und Teppiche, Kunststoffe, Scheiben und Geruch.", uk: "Пилосос, чищення сидінь і килимів, пластик, скло й запах." },
    steps: [
      [{ ru: "Вынуть всё лишнее", en: "Empty the car", de: "Auto leeren", uk: "Дістати все зайве" }, { ru: "Вещи клиента в коробку с номером машины, коврики наружу.", en: "Client's things into a box with the plate, mats out.", de: "Sachen des Kunden in eine Box mit Kennzeichen, Matten raus.", uk: "Речі клієнта в коробку з номером авто, килимки назовні." }],
      [{ ru: "Пылесос и продувка", en: "Vacuum and blow out", de: "Saugen und ausblasen", uk: "Пилосос і продування" }, { ru: "Сверху вниз, щели и швы — воздухом.", en: "Top to bottom, seams and gaps with air.", de: "Von oben nach unten, Fugen mit Luft.", uk: "Згори донизу, щілини й шви — повітрям." }],
      [{ ru: "Сиденья и ковры", en: "Seats and carpets", de: "Sitze und Teppiche", uk: "Сидіння й килими" }, { ru: "Химия по типу материала, щётка, экстрактор.", en: "Cleaner for the material, brush, extractor.", de: "Reiniger je nach Material, Bürste, Sprühextraktion.", uk: "Хімія за типом матеріалу, щітка, екстрактор." }],
      [{ ru: "Пластик и стёкла", en: "Plastics and glass", de: "Kunststoffe und Scheiben", uk: "Пластик і скло" }, { ru: "Матовый очиститель для пластика, стёкла без разводов.", en: "Matte interior cleaner, streak-free glass.", de: "Matter Innenreiniger, streifenfreie Scheiben.", uk: "Матовий очисник пластику, скло без розводів." }],
      [{ ru: "Проверка и запах", en: "Check and scent", de: "Kontrolle und Duft", uk: "Перевірка й запах" }, { ru: "Проверить при свете, вернуть вещи, аромат по желанию клиента.", en: "Check under the lights, put things back, scent if the client wants it.", de: "Unter Licht prüfen, Sachen zurück, Duft nach Wunsch.", uk: "Перевірити при світлі, повернути речі, аромат за бажанням клієнта." }],
    ],
    materials: [{ name: "Interior cleaner", quantity: "200 ml", unit_cost: 2, total_cost: 2 }, { name: "Fabric cleaner", quantity: "300 ml", unit_cost: 4, total_cost: 4 }, { name: "Microfibre towels", quantity: "6", unit_cost: 1, total_cost: 6 }],
  },
];

const MAT: Record<string, L> = {
  "Snow foam": { ru: "Активная пена", en: "Snow foam", de: "Vorschaum", uk: "Активна піна" },
  "Shampoo": { ru: "Шампунь", en: "Shampoo", de: "Shampoo", uk: "Шампунь" },
  "Microfibre towels": { ru: "Микрофибра", en: "Microfibre towels", de: "Mikrofasertücher", uk: "Мікрофібра" },
  "Cutting compound": { ru: "Абразивная паста", en: "Cutting compound", de: "Schleifpaste", uk: "Абразивна паста" },
  "Finishing polish": { ru: "Финишная паста", en: "Finishing polish", de: "Finish-Politur", uk: "Фінішна паста" },
  "Pads": { ru: "Полировальные пады", en: "Pads", de: "Polierpads", uk: "Полірувальні пади" },
  "Ceramic coating 30 ml": { ru: "Керамика 30 мл", en: "Ceramic coating 30 ml", de: "Keramik 30 ml", uk: "Кераміка 30 мл" },
  "IPA panel wipe": { ru: "Обезжириватель IPA", en: "IPA panel wipe", de: "IPA-Entfetter", uk: "Знежирювач IPA" },
  "Applicators and towels": { ru: "Аппликаторы и салфетки", en: "Applicators and towels", de: "Applikatoren und Tücher", uk: "Аплікатори й серветки" },
  "Interior cleaner": { ru: "Очиститель салона", en: "Interior cleaner", de: "Innenraumreiniger", uk: "Очисник салону" },
  "Fabric cleaner": { ru: "Очиститель ткани", en: "Fabric cleaner", de: "Textilreiniger", uk: "Очисник тканини" },
};

export function fromTemplate(tp: Tpl, lang: string) {
  return {
    name: tr(tp.name, lang), category: tp.category, price: String(tp.price), minutes: String(tp.minutes), description: tr(tp.description, lang),
    steps: tp.steps.map(([a, b]) => ({ id: newId(), title: tr(a, lang), text: tr(b, lang), media: [] as Media[] })),
    materials: tp.materials.map((m) => ({ ...m, name: MAT[m.name] ? tr(MAT[m.name], lang) : m.name, quantity: lang === "ru" || lang === "uk" ? m.quantity.replace(" ml", " мл").replace("set", lang === "ru" ? "набор" : "набір") : m.quantity })),
  };
}
export const templateName = (tp: Tpl, lang: string) => tr(tp.name, lang);
