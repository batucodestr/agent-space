import { create } from "zustand";
import { en } from "./en";
import { tr, type Key } from "./tr";

export type Lang = "tr" | "en";
const DICTS: Record<Lang, Record<Key, string>> = { tr, en };
const saved = (typeof localStorage !== "undefined" && localStorage.getItem("as_lang")) as Lang | null;

export const useLang = create<{ lang: Lang; setLang: (l: Lang) => void }>((set) => ({
  lang: saved === "en" ? "en" : "tr",
  setLang: (lang) => { localStorage.setItem("as_lang", lang); document.documentElement.lang = lang; set({ lang }); },
}));

/** Translate a key. A missing translation falls back to Turkish, then to the key itself, so the UI never shows a blank. */
export function translate(lang: Lang, key: Key, vars?: Record<string, string | number>): string {
  let s: string = DICTS[lang][key] ?? tr[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

/** Hook for components: re-renders when the language changes. */
export function useT() {
  const lang = useLang((s) => s.lang);
  return (key: Key, vars?: Record<string, string | number>) => translate(lang, key, vars);
}
export type { Key };
