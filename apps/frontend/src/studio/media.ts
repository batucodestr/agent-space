/** The media library shared by the montage and photo panels (backend: /api/studio/media). */
import { create } from "zustand";
import { api, getToken, q } from "../api";

export interface Media { id: string; name: string; kind: "image" | "video" | "audio"; mime: string; bytes: number; source: string; created: number; url: string; width?: number; height?: number; duration?: number; has_audio?: boolean }

interface Lib { list: Media[]; loaded: boolean; busy: number; error: string | null; load(): Promise<void>; add(files: Iterable<File | Blob>, name?: string, source?: "upload" | "photo"): Promise<Media[]>; remove(id: string, force?: boolean): Promise<void>; setError(e: string | null): void }

export const useMedia = create<Lib>((set, get) => ({
  list: [], loaded: false, busy: 0, error: null,
  setError: (error) => set({ error }),
  load: () => api<Media[]>("/api/studio/media").then((list) => set({ list, loaded: true })).catch((e) => set({ error: e.message })),
  add: async (files, name, source = "upload") => {
    const out: Media[] = []; const all = [...files]; set({ busy: get().busy + all.length, error: null });
    for (const f of all) {
      const n = name ?? (f as File).name ?? "dosya";
      try { const m = await api<Media>("/api/studio/media" + q({ name: n, source }), { method: "POST", body: f, headers: { "content-type": "application/octet-stream" } }); out.push(m); set({ list: [m, ...get().list] }); }
      catch (e: any) { set({ error: `${n}: ${e.message}` }); }
      finally { set({ busy: get().busy - 1 }); }
    }
    return out;
  },
  remove: async (id, force) => { await api(`/api/studio/media/${id}` + q({ force }), { method: "DELETE" }); set({ list: get().list.filter((m) => m.id !== id) }); },
}));

export const seconds = (s: number) => { const m = Math.floor(s / 60); return `${m}:${(s - m * 60).toFixed(1).padStart(4, "0")}`; };

/** Saves a blob to the person's own disk. */
export function saveBlob(b: Blob, name: string) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export const authed = (path: string, o: RequestInit = {}) => fetch(path, { ...o, headers: { "X-Agent-Space-Token": getToken(), ...(o.headers ?? {}) } });
