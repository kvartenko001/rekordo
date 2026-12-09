import { db as supabase } from "@/shared/api/db";

/** Where a message went or came from. "app" is the client's Rekordo app (in-system chat). */
export type Channel = "whatsapp" | "instagram" | "telegram" | "app" | "sms" | "email";
export const CHANNELS: Channel[] = ["whatsapp", "instagram", "telegram", "app", "sms", "email"];

/** in = from the client, out = from the studio, event = something that happened (request, accepted, declined, reminder). */
export interface ChatMsg {
  id: string; at: string; dir: "in" | "out" | "event"; ch: Channel; text: string;
  by?: string; appt?: number; kind?: "request" | "accepted" | "declined" | "reminder" | "ready" | "moved" | "booked"; demo?: boolean;
}

export interface ChatClient {
  id: number; name: string; phone: string | null; email: string | null;
  messenger_app: string | null; messenger_username: string | null; communication_language?: string | null;
  custom_fields: { chat?: ChatMsg[]; chat_read?: string; chat_done?: string[] } | null;
  vehicles: { id: number; brand: string; model: string; license_plate: string | null }[];
  appointments: { id: number; start_time: string | null; end_time?: string | null; status: string | null; service_type: string | null; service_id?: number | null; vehicle_id?: number | null }[];
}

export const CH_META: Record<Channel, { label: string; color: string }> = {
  whatsapp: { label: "WhatsApp", color: "#25D366" },
  instagram: { label: "Instagram", color: "#E1306C" },
  telegram: { label: "Telegram", color: "#229ED9" },
  app: { label: "Rekordo", color: "hsl(84 100% 50%)" },
  sms: { label: "SMS", color: "#8E8E93" },
  email: { label: "Email", color: "#5B8DEF" },
};

export const newMsgId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const digits = (p?: string | null) => (p ?? "").replace(/^\+/, "").replace(/^00/, "").replace(/\D/g, "");
export type Reach = { phone?: string | null; email?: string | null; messenger_app?: string | null; messenger_username?: string | null };
const handle = (c: Reach) => (c.messenger_username ?? "").replace(/^@/, "").trim();

/** Channels this client can be reached on, the preferred one first. */
export function channelsOf(c: Reach): Channel[] {
  const app = (c.messenger_app ?? "").toLowerCase();
  const out: Channel[] = [];
  if (app.includes("whats") && digits(c.phone)) out.push("whatsapp");
  if (app.includes("insta") && handle(c)) out.push("instagram");
  if (app.includes("tele") && (handle(c) || digits(c.phone))) out.push("telegram");
  if (digits(c.phone) && !out.includes("whatsapp")) out.push("whatsapp");
  out.push("app");
  if (digits(c.phone)) out.push("sms");
  if (c.email) out.push("email");
  return out;
}

/** Link that opens the channel with the text ready (where the app allows it). */
export function channelLink(ch: Channel, c: Reach, text: string, subject = "") {
  const t = encodeURIComponent(text);
  switch (ch) {
    case "whatsapp": return digits(c.phone) ? `https://wa.me/${digits(c.phone)}${text ? `?text=${t}` : ""}` : null;
    case "telegram": return handle(c) ? `https://t.me/${handle(c)}` : digits(c.phone) ? `https://t.me/+${digits(c.phone)}` : null;
    case "instagram": return handle(c) ? `https://ig.me/m/${handle(c)}` : null;
    case "sms": return digits(c.phone) ? `sms:+${digits(c.phone)}${text ? `?&body=${t}` : ""}` : null;
    case "email": return c.email ? `mailto:${c.email}?subject=${encodeURIComponent(subject)}&body=${t}` : null;
    default: return null;
  }
}
/** Telegram and Instagram links can't carry text: the text is copied so it can be pasted there. */
export const channelTakesText = (ch: Channel) => ch === "whatsapp" || ch === "sms" || ch === "email";

/** Adds messages to a client's conversation (kept on the client) and, optionally, marks the chat as read. */
export async function appendMessages(clientId: number, msgs: ChatMsg[], markRead = false) {
  const { data, error } = await supabase.from("clients").select("custom_fields").eq("id", clientId).single();
  if (error) throw error;
  const cf = ((data as { custom_fields: Record<string, unknown> | null } | null)?.custom_fields ?? {}) as ChatClient["custom_fields"] & Record<string, unknown>;
  const chat = [...(cf?.chat ?? []), ...msgs].sort((a, b) => a.at.localeCompare(b.at)).slice(-500);
  const next = { ...cf, chat, ...(markRead ? { chat_read: new Date().toISOString() } : {}) };
  const up = await supabase.from("clients").update({ custom_fields: next } as never).eq("id", clientId);
  if (up.error) throw up.error;
}

export async function markRead(clientId: number, cf: ChatClient["custom_fields"]) {
  await supabase.from("clients").update({ custom_fields: { ...(cf ?? {}), chat_read: new Date().toISOString() } } as never).eq("id", clientId);
}

export const unreadOf = (c: ChatClient) => {
  const read = c.custom_fields?.chat_read ?? "";
  return (c.custom_fields?.chat ?? []).filter((m) => m.dir === "in" && m.at > read).length;
};

/** Remembers that a suggestion for this client was used or dismissed, so it isn't shown again. */
export async function markSuggestion(clientId: number, key: string) {
  const { data } = await supabase.from("clients").select("custom_fields").eq("id", clientId).single();
  const cf = ((data as { custom_fields: Record<string, unknown> | null } | null)?.custom_fields ?? {}) as Record<string, unknown>;
  const done = [...((cf.chat_done as string[]) ?? []), key].slice(-100);
  await supabase.from("clients").update({ custom_fields: { ...cf, chat_done: done } } as never).eq("id", clientId);
}
