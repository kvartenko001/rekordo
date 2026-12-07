/**
 * UI strings. Start: navigation, statuses, niche terms, common actions.
 * Screens are translated module by module — add keys here as each screen moves to t().
 */
const ru = {
  nav: {
    dashboard: "Главная",
    calendar: "Календарь",
    chats: "Чаты",
    clients: "Клиенты",
    vehicles: "Автомобили",
    loyalty: "Карты и сертификаты",
    staff: "Сотрудники",
    shifts: "Смены",
    salary: "Зарплата",
    services: "Услуги",
    payments: "Платежи",
    finance: "Финансы",
    inventory: "Склад",
    reports: "Отчёты",
    ai: "AI-ассистент",
    settings: "Настройки",
    home: "Главная",
  },
  status: {
    readiness: {
      not_started: "Не начато",
      in_progress: "В работе",
      ready_for_pickup: "Готово к выдаче",
      completed: "Выдано",
    },
  },
  terms: {
    member: "Участник",
    members: "Участники",
    trainer: "Тренер",
    master: "Мастер",
    testDrive: "Тест-драйв",
  },
  common: {
    language: "Язык",
    loading: "Загрузка…",
    comingSoon: "Скоро",
    financeSoon: "Финансовые отчёты появятся здесь.",
  },
};

type Dict = typeof ru;

const de: Dict = {
  nav: {
    dashboard: "Übersicht",
    calendar: "Kalender",
    chats: "Chats",
    clients: "Kunden",
    vehicles: "Fahrzeuge",
    loyalty: "Karten & Gutscheine",
    staff: "Mitarbeiter",
    shifts: "Schichten",
    salary: "Lohn",
    services: "Leistungen",
    payments: "Zahlungen",
    finance: "Finanzen",
    inventory: "Lager",
    reports: "Berichte",
    ai: "KI-Assistent",
    settings: "Einstellungen",
    home: "Start",
  },
  status: {
    readiness: {
      not_started: "Nicht begonnen",
      in_progress: "In Arbeit",
      ready_for_pickup: "Abholbereit",
      completed: "Übergeben",
    },
  },
  terms: {
    member: "Mitglied",
    members: "Mitglieder",
    trainer: "Trainer",
    master: "Stylist",
    testDrive: "Probefahrt",
  },
  common: {
    language: "Sprache",
    loading: "Wird geladen…",
    comingSoon: "Demnächst",
    financeSoon: "Finanzberichte erscheinen hier.",
  },
};

const en: Dict = {
  nav: {
    dashboard: "Dashboard",
    calendar: "Calendar",
    chats: "Chats",
    clients: "Clients",
    vehicles: "Vehicles",
    loyalty: "Cards & certificates",
    staff: "Staff",
    shifts: "Work shifts",
    salary: "Salary",
    services: "Services",
    payments: "Payments",
    finance: "Finance",
    inventory: "Warehouse",
    reports: "Reports",
    ai: "AI assistant",
    settings: "Settings",
    home: "Home",
  },
  status: {
    readiness: {
      not_started: "Not started",
      in_progress: "In progress",
      ready_for_pickup: "Ready for pickup",
      completed: "Handed over",
    },
  },
  terms: {
    member: "Member",
    members: "Members",
    trainer: "Trainer",
    master: "Stylist",
    testDrive: "Test drive",
  },
  common: {
    language: "Language",
    loading: "Loading…",
    comingSoon: "Coming soon",
    financeSoon: "Financial reports will appear here.",
  },
};

const uk: Dict = {
  nav: {
    dashboard: "Головна",
    calendar: "Календар",
    chats: "Чати",
    clients: "Клієнти",
    vehicles: "Автомобілі",
    loyalty: "Картки та сертифікати",
    staff: "Співробітники",
    shifts: "Зміни",
    salary: "Зарплата",
    services: "Послуги",
    payments: "Платежі",
    finance: "Фінанси",
    inventory: "Склад",
    reports: "Звіти",
    ai: "AI-асистент",
    settings: "Налаштування",
    home: "Головна",
  },
  status: {
    readiness: {
      not_started: "Не розпочато",
      in_progress: "В роботі",
      ready_for_pickup: "Готово до видачі",
      completed: "Видано",
    },
  },
  terms: {
    member: "Учасник",
    members: "Учасники",
    trainer: "Тренер",
    master: "Майстер",
    testDrive: "Тест-драйв",
  },
  common: {
    language: "Мова",
    loading: "Завантаження…",
    comingSoon: "Незабаром",
    financeSoon: "Фінансові звіти з'являться тут.",
  },
};

export const LANGUAGES = [
  { code: "ru", label: "Русский" },
  { code: "de", label: "Deutsch" },
  { code: "en", label: "English" },
  { code: "uk", label: "Українська" },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]["code"];

export const resources = {
  ru: { translation: ru },
  de: { translation: de },
  en: { translation: en },
  uk: { translation: uk },
};
