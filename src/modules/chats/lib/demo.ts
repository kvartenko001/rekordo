import { db as supabase } from "@/shared/api/db";
import { appendMessages, type Channel, type ChatClient, type ChatMsg } from "./chat";

/**
 * Example conversations and online requests so a new studio can see how Chats and Requests look.
 * Everything written here is marked demo and can be removed in one tap.
 */
type Line = [number, "in" | "out" | "event", string, ChatMsg["kind"]?];
const H = 3600e3, D = 24 * H;

function scripts(ru: boolean, name: string, car: string, plate: string, service: string): { ch: Channel; lines: Line[]; unread?: boolean }[] {
  const n = name.split(" ")[0];
  return ru ? [
    { ch: "whatsapp", lines: [
      [-6 * D - 3 * H, "in", `Здравствуйте! Сколько стоит керамика на ${car}? Машине 2 года, лак в нормальном состоянии.`],
      [-6 * D - 2.8 * H, "out", `Здравствуйте, ${n}! Для ${car} лёгкая полировка + керамика в 2 слоя — 1 450 €, работа 2 дня. Можем посмотреть машину бесплатно, займёт 15 минут.`],
      [-6 * D - 2.5 * H, "in", "Давайте. Во вторник утром можно?"],
      [-6 * D - 2.4 * H, "out", "Вторник 9:30 свободно, записал вас 👍"],
      [-1 * D - 20 * H, "event", "", "reminder"],
      [-3 * H, "event", `${car} ${plate}`, "ready"],
      [-3 * H + 60e3, "out", `${n}, ваша ${car} готова! Можно забирать до 19:00. Расскажем про уход за керамикой при выдаче.`],
      [-2.7 * H, "in", "Супер, спасибо! Заберу около 18:00"],
    ] },
    { ch: "instagram", unread: true, lines: [
      [-26 * H, "in", "Привет! Видела в сторис вашу оклейку Urus в мат — это полная? Сколько стоит такое на мой автомобиль?"],
      [-25 * H, "out", `Привет, ${n}! Да, полная мат-плёнка XPEL Stealth. На ${car} — от 5 900 €, 4–5 дней. Если пришлёте фото машины, скажу точнее 🙂`],
      [-40 * 60e3, "in", "Отправила фото в директ. А можно в субботу приехать посмотреть плёнку вживую?"],
    ] },
    { ch: "telegram", lines: [
      [-3 * D - 5 * H, "in", "Добрый день! Можно перенести мою запись с понедельника на четверг?"],
      [-3 * D - 4.6 * H, "out", "Добрый день! Четверг 10:00 свободно — перенёс. Ждём вас 🙌"],
      [-3 * D - 4.5 * H, "in", "Отлично, спасибо!"],
    ] },
    { ch: "app", lines: [
      [-2 * D - 6 * H, "event", service, "request"],
      [-2 * D - 5 * H, "event", "", "accepted"],
      [-2 * D - 5 * H + 60e3, "out", `Здравствуйте, ${n}! Подтверждаем запись: ${service}. Ждём вас и ${car}.`],
      [-2 * D - 4 * H, "in", "Подтверждаю, буду к 9 утра. Ключи оставлю на ресепшене"],
    ] },
    { ch: "whatsapp", unread: true, lines: [
      [-9 * D, "out", `${n}, спасибо, что выбрали нас! Через 7 дней после керамики можно первую мойку — лучше у нас, бесплатно.`],
      [-2 * H, "in", "Здравствуйте, на капоте пятно от птицы, уже можно аккуратно смыть или ждать?"],
    ] },
    { ch: "sms", lines: [
      [-1 * D - 2 * H, "out", `Напоминаем: завтра в 10:00 ${service} для ${car}. Если планы изменились — ответьте на это сообщение.`],
      [-1 * D - 1.5 * H, "in", "Ок, буду"],
    ] },
    { ch: "email", lines: [
      [-4 * D, "in", `Добрый день! Пришлите, пожалуйста, счёт на фирму за ${service} (${plate}). Реквизиты во вложении.`],
      [-4 * D + 2 * H, "out", "Добрый день! Отправили счёт на вашу почту. Спасибо!"],
    ] },
    { ch: "whatsapp", unread: true, lines: [
      [-20 * H, "event", "declined:no_slots", "declined"],
      [-20 * H + 60e3, "out", `Здравствуйте, ${n}! К сожалению, в субботу в 11:00 у нас нет свободного места. Можем предложить: пт 14:00 или пн 9:00.`],
      [-15 * 60e3, "in", "Давайте пятницу в 14:00"],
    ] },
  ] : [
    { ch: "whatsapp", lines: [
      [-6 * D - 3 * H, "in", `Hi! How much is a ceramic coating for a ${car}? It's 2 years old, paint is fine.`],
      [-6 * D - 2.8 * H, "out", `Hi ${n}! For the ${car}: light polish + 2-layer ceramic is €1,450, two days. Happy to look at the car first, 15 minutes.`],
      [-6 * D - 2.5 * H, "in", "Great. Tuesday morning?"],
      [-6 * D - 2.4 * H, "out", "Tuesday 9:30 is free, you're booked 👍"],
      [-1 * D - 20 * H, "event", "", "reminder"],
      [-3 * H, "event", `${car} ${plate}`, "ready"],
      [-3 * H + 60e3, "out", `${n}, your ${car} is ready! Pick it up any time before 7 pm.`],
      [-2.7 * H, "in", "Perfect, thanks! Around 6 then"],
    ] },
    { ch: "instagram", unread: true, lines: [
      [-26 * H, "in", "Hi! Saw the matte Urus wrap in your stories — is that full body? Price for my car?"],
      [-25 * H, "out", `Hi ${n}! Yes, full XPEL Stealth. For the ${car} from €5,900, 4–5 days. Send a photo and I'll be precise 🙂`],
      [-40 * 60e3, "in", "Sent you photos in DM. Can I come on Saturday to see the film?"],
    ] },
    { ch: "telegram", lines: [
      [-3 * D - 5 * H, "in", "Hello! Can I move my booking from Monday to Thursday?"],
      [-3 * D - 4.6 * H, "out", "Hello! Thursday 10:00 is free — moved. See you 🙌"],
      [-3 * D - 4.5 * H, "in", "Great, thanks!"],
    ] },
    { ch: "app", lines: [
      [-2 * D - 6 * H, "event", service, "request"],
      [-2 * D - 5 * H, "event", "", "accepted"],
      [-2 * D - 5 * H + 60e3, "out", `Hi ${n}! Your booking is confirmed: ${service}. See you and the ${car}.`],
      [-2 * D - 4 * H, "in", "Confirmed, I'll be there at 9. Keys at the front desk"],
    ] },
    { ch: "sms", lines: [
      [-1 * D - 2 * H, "out", `Reminder: tomorrow 10:00, ${service} for your ${car}. Reply if plans change.`],
      [-1 * D - 1.5 * H, "in", "Ok, see you"],
    ] },
    { ch: "whatsapp", unread: true, lines: [
      [-20 * H, "event", "declined:no_slots", "declined"],
      [-20 * H + 60e3, "out", `Hi ${n}! Sorry, Saturday 11:00 is full. We can offer Fri 14:00 or Mon 9:00.`],
      [-15 * 60e3, "in", "Friday 14:00 works"],
    ] },
  ];
}

export async function seedDemo(clients: ChatClient[], ru: boolean) {
  const withCar = clients.filter((c) => c.vehicles.length).slice(0, 8);
  const pool = withCar.length ? withCar : clients.slice(0, 8);
  const now = Date.now();
  const { data: svcs } = await supabase.from("services").select("id, name, price, duration_minutes").eq("is_active", true).order("price", { ascending: false }).limit(20);
  const services = (svcs ?? []) as { id: number; name: string; price: number | null; duration_minutes: number | null }[];

  for (let i = 0; i < pool.length; i++) {
    const c = pool[i];
    const v = c.vehicles[0];
    const car = v ? `${v.brand} ${v.model}` : ru ? "машина" : "car";
    const sc = scripts(ru, c.name, car, v?.license_plate ?? "", services[i % Math.max(1, services.length)]?.name ?? (ru ? "Мойка" : "Wash"));
    const s = sc[i % sc.length];
    const msgs: ChatMsg[] = s.lines.map(([dt, dir, text, kind], k) => ({ id: `demo-${c.id}-${k}`, at: new Date(now + dt).toISOString(), dir, ch: s.ch, text, kind, demo: true }));
    await appendMessages(c.id, msgs);
    if (!s.unread) await supabase.from("clients").update({ custom_fields: { ...(await cf(c.id)), chat_read: new Date().toISOString() } } as never).eq("id", c.id);
  }

  // three new online requests to answer
  const comments = ru
    ? ["Нужна керамика, машина новая, 600 км. Можно оставить на 2 дня?", "Сколы на капоте, хочу PPF на перед. Удобно с утра", "Салон после собаки 🙈 шерсть везде"]
    : ["Ceramic please, brand new car, 600 km. Can I leave it for 2 days?", "Chips on the bonnet, want PPF on the front. Mornings work", "Interior after the dog 🙈 hair everywhere"];
  // the first two pick the service their comment is about; the third picked the wrong one (to show the check)
  const pick = [/керам|ceramic|keramik/i, /ppf|пл[её]нк|film|folie/i, /ppf|пл[её]нк|film|folie/i];
  for (let i = 0; i < Math.min(3, pool.length, services.length || 3); i++) {
    const c = pool[(i + 3) % pool.length];
    const svc = services.find((s) => pick[i].test(s.name)) ?? services[i % Math.max(1, services.length)];
    const start = new Date(now + (i + 1) * D); start.setHours([10, 9, 13][i], [0, 30, 0][i], 0, 0);
    if (start.getDay() === 0) start.setDate(start.getDate() + 1);
    const mins = svc?.duration_minutes ?? 120;
    await supabase.from("appointments").insert({
      client_id: c.id, vehicle_id: c.vehicles[0]?.id ?? null, service_id: svc?.id ?? null, service_type: svc?.name ?? null,
      start_time: start.toISOString(), scheduled_date: start.toISOString(), end_time: new Date(start.getTime() + mins * 60e3).toISOString(),
      status: "requested", source: "online", booking_ref: `RK-${(4200 + i * 7).toString(36).toUpperCase()}`, price: svc?.price ?? null, estimated_cost: svc?.price ?? null,
      special_instructions: comments[i], custom_fields: { demo: true },
    } as never);
  }
}

async function cf(id: number) {
  const { data } = await supabase.from("clients").select("custom_fields").eq("id", id).single();
  return ((data as { custom_fields: Record<string, unknown> | null } | null)?.custom_fields ?? {}) as Record<string, unknown>;
}

/** Removes the example messages and requests. */
export async function clearDemo(clients: ChatClient[]) {
  for (const c of clients) {
    const chat = c.custom_fields?.chat ?? [];
    if (!chat.some((m) => m.demo)) continue;
    const cur = await cf(c.id);
    await supabase.from("clients").update({ custom_fields: { ...cur, chat: ((cur.chat as ChatMsg[]) ?? []).filter((m) => !m.demo) } } as never).eq("id", c.id);
  }
  await supabase.from("appointments").delete().eq("custom_fields->>demo", "true");
}
