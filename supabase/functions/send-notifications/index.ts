// Sends due client messages by email (Resend) and marks them in the outbox.
// Runs every few minutes from pg_cron (see README in this folder). Messages without an email
// address stay in the CRM under "Client messages" for one-tap WhatsApp / SMS.
//
// Secrets: RESEND_API_KEY, NOTIFY_FROM ("Rekordo <messages@your-domain>"), CRON_SECRET.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
import { createClient } from "npm:@supabase/supabase-js@2";

interface Due { id: number; org_id: string; studio: string; reply_to: string | null; email: string; subject: string; body: string }

const html = (studio: string, body: string) => `<!doctype html><html><body style="margin:0;background:#f4f4f5;font-family:-apple-system,Segoe UI,Inter,Arial,sans-serif">
<div style="max-width:520px;margin:24px auto;background:#fff;border-radius:14px;padding:28px 28px 22px;color:#18181b">
<div style="font-weight:700;font-size:16px;margin-bottom:16px">${esc(studio)}</div>
<div style="font-size:15px;line-height:1.6;white-space:pre-wrap">${esc(body)}</div>
<div style="margin-top:26px;font-size:11px;color:#a1a1aa">Sent with Rekordo</div></div></body></html>`;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

Deno.serve(async (req) => {
  const secret = Deno.env.get("CRON_SECRET");
  if (!secret || req.headers.get("x-cron-secret") !== secret) return new Response("forbidden", { status: 403 });

  const key = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("NOTIFY_FROM");
  if (!key || !from) return Response.json({ sent: 0, note: "RESEND_API_KEY / NOTIFY_FROM not set" });

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data, error } = await sb.rpc("notifications_due_email", { _limit: 50 });
  if (error) return Response.json({ error: error.message }, { status: 500 });

  let sent = 0, failed = 0;
  for (const m of (data ?? []) as Due[]) {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: from.replace(/^[^<]*</, `${m.studio.replace(/[<>"]/g, "")} <`),
        to: [m.email], subject: m.subject, text: m.body, html: html(m.studio, m.body),
        ...(m.reply_to ? { reply_to: m.reply_to } : {}),
      }),
    });
    if (r.ok) {
      sent++;
      await sb.from("notifications").update({ status: "sent", sent_via: "email", sent_at: new Date().toISOString() }).eq("id", m.id);
    } else {
      failed++;
      const text = (await r.text()).slice(0, 300);
      const { data: row } = await sb.from("notifications").select("attempts").eq("id", m.id).single();
      const attempts = (row?.attempts ?? 0) + 1;
      await sb.from("notifications").update({ attempts, error: text, status: attempts >= 3 ? "failed" : "pending" }).eq("id", m.id);
    }
  }
  return Response.json({ sent, failed });
});
