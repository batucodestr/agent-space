/** Which part of the design menu is open. Its own small file, so the command palette can switch it without loading the editors. */
import { create } from "zustand";
export type Tab = "montage" | "photo" | "both";
export const useDesign = create<{ tab: Tab; from: string | null }>(() => ({ tab: (["montage", "photo", "both"] as Tab[]).find((t) => t === localStorage.getItem("design-tab")) ?? "montage", from: null }));
export const showTab = (tab: Tab) => { localStorage.setItem("design-tab", tab); useDesign.setState({ tab }); };
