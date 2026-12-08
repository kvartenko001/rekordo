import { supabase } from "@/shared/api/supabase/client";

export interface CheckResult {
  action: "in" | "out";
  at: string;
  staff_name: string;
  start_time: string;
  end_time: string;
}

export const CHECK_ERRORS = ["invalid_code", "expired_code", "not_your_code", "code_already_used", "subscription_inactive", "no_organization"];

/** The kiosk QR holds a link …/checkin?c=<code>; accept the link or the bare code. */
export function codeFromScan(text: string): string | null {
  const raw = text.trim();
  try {
    const c = new URL(raw).searchParams.get("c");
    if (c) return c;
  } catch { /* not a link */ }
  return /^\d+\.\d+\.[0-9a-f]{10,}$/i.test(raw) ? raw : null;
}

/** Start or end the signed-in person's shift with a kiosk code. Throws an error key from CHECK_ERRORS. */
export async function runCheck(code: string): Promise<CheckResult> {
  const { data, error } = await supabase.rpc("staff_check" as never, { _code: code } as never);
  if (error) throw new Error(CHECK_ERRORS.find((k) => error.message.includes(k)) ?? error.message);
  return data as unknown as CheckResult;
}

export function workedMinutes(r: CheckResult) {
  const [sh, sm] = r.start_time.split(":").map(Number);
  const [eh, em] = r.end_time.split(":").map(Number);
  return Math.max(0, eh * 60 + em - (sh * 60 + sm));
}
