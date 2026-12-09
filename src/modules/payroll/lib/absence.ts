import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { db } from "@/shared/api/db";

/** Why someone is out. "sick" can carry a doctor's note (Krankmeldung). */
export type AbsenceKind = "sick" | "emergency" | "day_off" | "vacation" | "other";
export const ABSENCE_KINDS: AbsenceKind[] = ["sick", "emergency", "day_off", "vacation", "other"];
/** Kinds that need a written reason, so the owner can judge it. */
export const NEEDS_REASON: AbsenceKind[] = ["emergency", "day_off", "other"];

export interface Absence {
  id: number; staff_id: number; kind: AbsenceKind; starts_on: string; ends_on: string;
  reason: string | null; document_path: string | null; document_name: string | null;
  status: "active" | "canceled"; seen_at: string | null; handled_at: string | null; created_at: string;
  staff?: { name: string } | null;
}

const BUCKET = "absence-documents";
export const ABSENCE_SQL_URL = "https://supabase.com/dashboard/project/jrdfvxvqdwxhcjlkalmo/sql/new";

/** The table is added by a database update; until it runs, the screens say so instead of failing. */
export const notReady = (e: { code?: string; message?: string } | null | undefined) =>
  !!e && (e.code === "PGRST205" || e.code === "42P01" || /staff_absences/.test(e.message ?? ""));

export const ymd = (d: Date) => format(d, "yyyy-MM-dd");
export const covers = (a: Pick<Absence, "starts_on" | "ends_on">, day: string) => a.starts_on <= day && a.ends_on >= day;
export const daysOf = (a: Pick<Absence, "starts_on" | "ends_on">) =>
  Math.round((new Date(a.ends_on + "T12:00:00").getTime() - new Date(a.starts_on + "T12:00:00").getTime()) / 864e5) + 1;

/** Active absences that overlap [from, to] (yyyy-MM-dd). `ready: false` until the database update has run. */
export function useAbsences(from: string, to: string, enabled = true) {
  return useQuery({
    queryKey: ["absences", from, to],
    enabled,
    staleTime: 30_000,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await db.from("staff_absences")
        .select("id, staff_id, kind, starts_on, ends_on, reason, document_path, document_name, status, seen_at, handled_at, created_at, staff(name)")
        .eq("status", "active").lte("starts_on", to).gte("ends_on", from)
        .order("starts_on");
      if (notReady(error)) return { ready: false, rows: [] as Absence[] };
      if (error) throw error;
      return { ready: true, rows: (data ?? []) as unknown as Absence[] };
    },
  });
}

/** Who is out on a given day: staff id → absence. */
export function absentOn(rows: Absence[] | undefined, day: string) {
  const m = new Map<number, Absence>();
  for (const a of rows ?? []) if (covers(a, day)) m.set(Number(a.staff_id), a);
  return m;
}

export interface NewAbsence {
  orgId: string; staffId: number; kind: AbsenceKind; from: string; to: string; reason: string; file: File | null;
}

/** Saves the absence (and the note, privately). Everyone sees it; owners and managers are alerted in the app. */
export async function addAbsence(n: NewAbsence) {
  let document_path: string | null = null;
  if (n.file) {
    const ext = (n.file.name.split(".").pop() ?? "pdf").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "pdf";
    document_path = `${n.orgId}/${n.staffId}/${Date.now()}.${ext}`;
    const up = await db.storage.from(BUCKET).upload(document_path, n.file, { contentType: n.file.type || undefined });
    if (up.error) throw up.error;
  }
  const { error } = await db.from("staff_absences").insert({
    staff_id: n.staffId, kind: n.kind, starts_on: n.from, ends_on: n.to,
    reason: n.reason.trim() || null, document_path, document_name: n.file?.name ?? null,
  });
  if (error) throw error;
}

export async function cancelAbsence(id: number) {
  const { error } = await db.from("staff_absences").update({ status: "canceled" }).eq("id", id);
  if (error) throw error;
}

export async function markAbsences(ids: number[], field: "seen_at" | "handled_at") {
  if (!ids.length) return;
  await db.from("staff_absences").update({ [field]: new Date().toISOString() }).in("id", ids);
}

/** Short-lived link to the doctor's note (the bucket is private). */
export async function noteUrl(path: string) {
  const { data, error } = await db.storage.from(BUCKET).createSignedUrl(path, 600);
  if (error) throw error;
  return data.signedUrl;
}
