/** Ctrl/⌘ + K: go to any screen, agent or design panel by typing a few letters. */
import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "../store";
import { useT, type Key } from "../i18n";
import { showTab } from "../studio/tab";
import { Icon, type IconName } from "./icons";
import { NAV } from "./Shell";
import { rank } from "./rank";

interface Item { id: string; label: string; hint: string; icon: IconName; run: () => void }

export default function Palette() {
  const [open, setOpen] = useState(false); const [text, setText] = useState(""); const [at, setAt] = useState(0); const t = useT(); const agents = useStore((s) => s.agents); const box = useRef<HTMLDialogElement>(null); const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const show = () => { setText(""); setAt(0); setOpen(true); };
    const key = (e: KeyboardEvent) => { if (e.key.toLowerCase() !== "k" || !(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return; if (!e.metaKey && (e.target as Element)?.closest?.(".xterm")) return; e.preventDefault(); setOpen((o) => { if (!o) { setText(""); setAt(0); } return !o; }); };
    addEventListener("keydown", key); addEventListener("palette", show); return () => { removeEventListener("keydown", key); removeEventListener("palette", show); };
  }, []);
  useEffect(() => { const d = box.current; if (!d) return; open ? d.showModal() : d.open && d.close(); }, [open]);
  const items = useMemo<Item[]>(() => {
    if (!open) return []; const { setView, select } = useStore.getState(); const go = (v: Parameters<typeof setView>[0]) => () => setView(v);
    return [...NAV.flatMap((g) => g.items.map((i) => ({ id: "v:" + i.id, label: t(`nav.${i.id}` as Key), hint: t(g.group), icon: i.icon, run: go(i.id) }))),
      ...([["montage", "palette.montage"], ["photo", "palette.photo"], ["both", "palette.both"]] as const).map(([tab, k]) => ({ id: "d:" + tab, label: t(k), hint: t("nav.design"), icon: "layers" as IconName, run: () => { showTab(tab); setView("design"); } })),
      ...Object.values(agents).map((a) => ({ id: "a:" + a.id, label: a.display_name || a.name, hint: a.role, icon: "users" as IconName, run: () => { setView("office"); select(a.id); } }))];
  }, [open, agents, t]);
  const found = useMemo(() => rank(items, text).slice(0, 40), [items, text]); const pick = (i: Item | undefined) => { if (!i) return; setOpen(false); i.run(); };
  useEffect(() => { list.current?.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest" }); }, [at, text]);
  return (
    <dialog ref={box} className="pal" aria-label={t("palette.title")} onClose={() => setOpen(false)} onClick={(e) => e.target === box.current && setOpen(false)}>
      {open && <div className="pal-in"><input autoFocus role="combobox" aria-expanded aria-controls="pal-list" aria-activedescendant={found[at] ? `pal-${at}` : undefined} aria-label={t("palette.title")} placeholder={t("palette.placeholder")} value={text} onChange={(e) => { setText(e.target.value); setAt(0); }} onKeyDown={(e) => {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (found.length) setAt((at + (e.key === "ArrowDown" ? 1 : found.length - 1)) % found.length); } else if (e.key === "Enter") { e.preventDefault(); pick(found[at]); } }} />
        <div ref={list} id="pal-list" role="listbox" aria-label={t("palette.title")}>{found.map((i, n) => <button key={i.id} id={`pal-${n}`} role="option" aria-selected={n === at} tabIndex={-1} onMouseMove={() => n !== at && setAt(n)} onClick={() => pick(i)}><Icon name={i.icon} size={16} /><span>{i.label}</span><small>{i.hint}</small></button>)}{!found.length && <div className="empty">{t("palette.none")}</div>}</div></div>}
    </dialog>
  );
}
