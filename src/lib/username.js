// Normalizes a raw name or handle into a URL-safe blog username slug
// (e.g. "Mary Jane " -> "mary-jane", "José María" -> "jose-maria").
export function normalizeUsername(raw) {
  return String(raw ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}
