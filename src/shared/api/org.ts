import { supabase } from "@/shared/api/supabase/client";

/**
 * The organization (business) the signed-in user is working in.
 * The database fills org_id on inserts by itself; the client only needs it for Storage paths.
 */
let cached: { userId: string; orgId: string } | null = null;

export async function getCurrentOrgId(): Promise<string> {
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) throw new Error("Not authenticated");
  if (cached?.userId === userId) return cached.orgId;

  const { data, error } = await supabase.rpc("current_org_id");
  if (error) throw error;
  if (!data) throw new Error("No organization for this account yet");
  cached = { userId, orgId: data as string };
  return cached.orgId;
}

/** Call after switching organization or signing out. */
export function resetCurrentOrg() {
  cached = null;
}

/** Storage path inside the current organization's folder: "<org_id>/<file>". */
export async function orgFilePath(fileName: string): Promise<string> {
  return `${await getCurrentOrgId()}/${fileName}`;
}

/** Signed URL for files in private buckets (staff documents, warehouse photos). */
export async function signedUrl(bucket: string, path: string, seconds = 60 * 60): Promise<string | null> {
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, seconds);
  return error ? null : data.signedUrl;
}
