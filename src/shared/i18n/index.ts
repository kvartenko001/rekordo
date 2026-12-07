import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { LANGUAGES, resources, type LanguageCode } from "./locales";

const STORAGE_KEY = "rekordo.language";

function detectLanguage(): LanguageCode {
  const supported = LANGUAGES.map((l) => l.code) as string[];
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && supported.includes(saved)) return saved as LanguageCode;
  } catch {
    /* storage unavailable */
  }
  const browser = (navigator.language || "en").slice(0, 2);
  return (supported.includes(browser) ? browser : "en") as LanguageCode;
}

i18n.use(initReactI18next).init({
  resources,
  lng: detectLanguage(),
  fallbackLng: "en",
  interpolation: { escapeValue: false },
});

export function setLanguage(code: LanguageCode) {
  i18n.changeLanguage(code);
  try {
    localStorage.setItem(STORAGE_KEY, code);
  } catch {
    /* storage unavailable */
  }
  document.documentElement.lang = code;
}

export { LANGUAGES };
export type { LanguageCode };
export default i18n;
