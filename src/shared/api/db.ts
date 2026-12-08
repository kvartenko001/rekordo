import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/shared/api/supabase/client";

/**
 * Untyped view of the Supabase client for tables and functions added after the generated types
 * (booking, reminders, team on a booking). Keep row types next to the code that reads them.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const db = supabase as unknown as SupabaseClient<any, "public", any>;

/** Text of an error raised by a database function, e.g. "slot_taken". */
export const dbErrorCode = (e: unknown) => {
  const msg = (e as { message?: string })?.message ?? "";
  return msg.replace(/^.*?:\s*/, "").trim().split(/\s/)[0] || msg;
};
