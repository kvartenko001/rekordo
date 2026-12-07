/** Owner always first, then by staff number (0001, 0002…), then by name. */
export function orderStaff<T extends { role?: string | null; staff_code?: string | null; name: string }>(list: T[]): T[] {
  const isOwner = (s: T) => (s.role || "").toLowerCase() === "owner";
  return [...list].sort((a, b) =>
    Number(isOwner(b)) - Number(isOwner(a)) ||
    (a.staff_code ?? "9999").localeCompare(b.staff_code ?? "9999") ||
    a.name.localeCompare(b.name),
  );
}

export const isOwnerStaff = (s: { role?: string | null }) => (s.role || "").toLowerCase() === "owner";
