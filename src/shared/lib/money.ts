import i18n from "@/shared/i18n";

const LOCALES: Record<string, string> = { ru: "ru-RU", de: "de-AT", en: "en-GB", uk: "uk-UA" };

let orgCurrency = "EUR";

/** Called once the organization is loaded (see useMembership). */
export function setMoneyCurrency(currency: string | null | undefined) {
  if (currency) orgCurrency = currency;
}

/** Money in the organization's currency. */
export function formatMoney(value: number, currency = orgCurrency, fractionDigits = 2): string {
  return new Intl.NumberFormat(LOCALES[i18n.language] ?? "de-AT", {
    style: "currency",
    currency,
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value || 0);
}

/** Locale code for date-fns / Intl from the current UI language. */
export function currentLocaleTag(): string {
  return LOCALES[i18n.language] ?? "en-GB";
}
