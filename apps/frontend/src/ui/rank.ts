/** Lower-case without accents, so "gorevler" finds "Görevler" and "icerik" finds "İçerik". */
export const plain = (s: string) => s.toLocaleLowerCase("tr").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i");
/** Best matches first: name starts with the text, a word starts with it, it appears somewhere, then only in the hint. Every typed word must match. */
export function rank<T extends { label: string; hint: string }>(items: T[], text: string): T[] {
  const words = plain(text).split(/\s+/).filter(Boolean); if (!words.length) return items; const out: { i: T; s: number }[] = [];
  for (const i of items) { const l = plain(i.label), h = plain(i.hint); let s = 0; for (const w of words) { const k = l.startsWith(w) ? 0 : l.includes(" " + w) ? 1 : l.includes(w) ? 2 : h.includes(w) ? 3 : -1; if (k < 0) { s = -1; break; } s += k; } if (s >= 0) out.push({ i, s }); }
  return out.sort((a, b) => a.s - b.s).map((x) => x.i);
}
