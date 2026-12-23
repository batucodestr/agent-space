export const getToken = () => sessionStorage.getItem("as_token") ?? "";
export const setToken = (t: string) => sessionStorage.setItem("as_token", t.trim());
export const clearToken = () => sessionStorage.removeItem("as_token");

export async function api<T = any>(path: string, opts: RequestInit = {}): Promise<T> {
  const r = await fetch(path, { ...opts, headers: { "content-type": "application/json", "X-Agent-Space-Token": getToken(), ...(opts.headers ?? {}) } });
  const j = await r.json().catch(() => null);
  if (r.status === 401) { clearToken(); sessionStorage.setItem("as_token_rejected", "1"); location.reload(); }
  if (!r.ok) throw new Error(errorText(j?.detail) || r.statusText);
  return j as T;
}
/** FastAPI sends a string, or for validation errors a list of {loc, msg}: turn either into one readable line. */
function errorText(d: unknown): string {
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((e: any) => (e?.loc ? `${e.loc.filter((x: unknown) => x !== "body").join(".")}: ` : "") + (e?.msg ?? JSON.stringify(e))).join("; ");
  return d ? JSON.stringify(d) : "";
}
export const post = <T = any>(p: string, body?: unknown) => api<T>(p, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });
export const q = (o: Record<string, string | number | boolean | undefined>) =>
  "?" + Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join("&");
