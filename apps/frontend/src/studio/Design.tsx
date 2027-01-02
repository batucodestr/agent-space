/** The design menu: montage and photo editor, one at a time or next to each other. Both keep their work when the person leaves the page. */
import { useEffect } from "react";
import { create } from "zustand";
import type { Media } from "./media";
import Photo from "./photo/Photo";
import * as E from "./photo/engine";
import Montage from "./video/Montage";
import { receive, useMontage } from "./video/store";

type Tab = "montage" | "photo" | "both";
const useDesign = create<{ tab: Tab; from: string | null }>(() => ({ tab: (["montage", "photo", "both"] as Tab[]).find((t) => t === localStorage.getItem("design-tab")) ?? "montage", from: null }));
const show = (tab: Tab) => { localStorage.setItem("design-tab", tab); useDesign.setState({ tab }); };
const ask = (e: BeforeUnloadEvent) => { if (useMontage.getState().dirty || E.usePhoto.getState().dirty) e.preventDefault(); };
addEventListener("beforeunload", ask);

export default function Design() {
  const tab = useDesign((s) => s.tab); useEffect(() => () => { const s = E.usePhoto.getState(); if (s.msg) s.set({ msg: null }); }, []);
  const beside = () => { if (useDesign.getState().tab === "montage") show("photo"); };
  const fresh = () => !E.usePhoto.getState().dirty; // an unsaved picture is never thrown away: the new one joins it as a layer
  const toPhoto = async (m: Media, clip: string) => { const clean = fresh(); await E.openMedia(m, !clean); useDesign.setState({ from: clean ? clip : null }); beside(); };
  const frameToPhoto = async (b: Blob, name: string) => { await E.openImage(b, name, !fresh()); useDesign.setState({ from: null }); beside(); };
  const toMontage = async (m: Media) => { await receive(m, useDesign.getState().from); if (useDesign.getState().tab === "photo") show("montage"); };
  return <div className="design">
    <div className="dtabs"><div className="seg" role="tablist">{([["montage", "Montaj"], ["photo", "Fotoğraf"], ["both", "Yan yana"]] as const).map(([k, n]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => show(k)}>{n}</button>)}</div></div>
    <div className={`dpanes ${tab}`}>{tab !== "photo" && <Montage toPhoto={toPhoto} frameToPhoto={frameToPhoto} />}{tab !== "montage" && <Photo toMontage={toMontage} />}</div>
  </div>;
}
