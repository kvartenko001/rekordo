# Rekordo

CRM для сервисного бизнеса: одно ядро и нишевые версии поверх него.
Первая ниша — **Rekordo Detail** (детейлинг-студии). Следующие: Beauty, Fitness, Auto Service, Auto Dealer.

**Живая версия:** https://kvartenko001.github.io/rekordo/ — публикуется автоматически при каждом пуше в `main` (GitHub Actions → Pages).

## Запуск локально

```bash
npm install
cp .env.example .env        # вписать URL и ключ нового Supabase-проекта
npm run dev                 # http://localhost:3000
```

| Команда | Что делает |
|---|---|
| `npm run dev` | локальный сервер |
| `npm run build` | продакшн-сборка (PWA) |
| `npm run typecheck` | проверка типов |
| `npm run test:db` | проверка схемы БД и прав доступа (Postgres в памяти, без Supabase) |
| `npm run lint` | линтер |

## База данных (новый Supabase-проект)

```bash
supabase link --project-ref <ref>
supabase db push                                   # применяет supabase/migrations
supabase gen types typescript --linked > src/shared/api/supabase/types.ts
supabase secrets set AI_API_KEY=... AI_MODEL=google/gemini-2.5-flash \
  AI_API_URL=https://openrouter.ai/api/v1/chat/completions
supabase functions deploy ai-agent
```

При регистрации владельца автоматически создаётся организация с 14-дневным триалом.
Ниша и название бизнеса берутся из метаданных регистрации (`niche`, `business_name`).

## Структура

```
src/
  app/          роутинг, layout, navigation.tsx — единый реестр экранов
  core/         есть в любой нише: auth, dashboard, clients, staff, catalog, payments, finance, reports, ai, settings
  modules/      включаются по нише: appointments, vehicles, loyalty, payroll, inventory, chats
  niches/       конфиги ниш: какие модули включены, термины, статусы, шаблоны услуг, контекст для AI
  shared/       ui (shadcn), api (supabase, org), i18n (ru/de/en/uk), hooks, lib
supabase/
  migrations/   одна базовая схема
  functions/    ai-agent
  tests/        тесты прав доступа
docs/           архитектура и дорожная карта
```

Подробно: [docs/architecture.md](docs/architecture.md) · [docs/roadmap.md](docs/roadmap.md)
