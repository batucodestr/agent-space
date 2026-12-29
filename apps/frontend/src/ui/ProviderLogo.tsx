import anthropic from "../assets/providers/anthropic.svg";
import claude from "../assets/providers/claude.svg";
import gemini from "../assets/providers/googlegemini.svg";
import lmstudio from "../assets/providers/lmstudio.svg";
import ollama from "../assets/providers/ollama.svg";
import openrouter from "../assets/providers/openrouter.svg";

const PAPER = "#ebe6dc"; // these marks are black; on a dark tile they are shown in the paper colour
/** Marks from Simple Icons (CC0), bundled with the app. A provider without a mark we may use (OpenAI) gets its initials: see THIRD_PARTY_NOTICES.md. */
const MARKS: Record<string, { name: string; src?: string; color?: string; initials?: string }> = {
  openai: { name: "OpenAI", initials: "AI" },
  gemini: { name: "Google Gemini", src: gemini, color: "#a48fd0" },
  anthropic: { name: "Anthropic", src: anthropic, color: PAPER },
  claude_account: { name: "Claude hesabı", src: claude, color: "#d97757" },
  openrouter: { name: "OpenRouter", src: openrouter, color: "#94a3b8" },
  ollama: { name: "Ollama", src: ollama, color: PAPER },
  lmstudio: { name: "LM Studio", src: lmstudio, color: PAPER },
  openai_compat: { name: "OpenAI uyumlu", initials: "API" },
  cli: { name: "Harici CLI", initials: ">_" },
};

/** Local servers all speak the OpenAI format: tell them apart by their usual port. */
export function markFor(id: string, url?: string | null): string {
  if (id !== "openai_compat" || !url) return id;
  return url.includes(":11434") ? "ollama" : url.includes(":1234") ? "lmstudio" : url.includes("openrouter.ai") ? "openrouter" : id;
}
export const runtimeName = (id: string | null | undefined) => (!id || id === "unconfigured" ? "ayarlanmamış" : MARKS[id]?.name ?? id);

export function ProviderLogo({ id, url, size = 20 }: { id: string | null | undefined; url?: string | null; size?: number }) {
  if (!id || id === "unconfigured") return null;
  const m = MARKS[markFor(id, url)] ?? { name: id, initials: id.slice(0, 2).toUpperCase() };
  return (
    <span className="prov-logo" role="img" aria-label={m.name} title={m.name} style={{ width: size, height: size, fontSize: size * (m.initials && m.initials.length > 2 ? 0.34 : 0.42) }}>
      {m.src ? <i style={{ background: m.color, maskImage: `url("${m.src}")`, WebkitMaskImage: `url("${m.src}")` }} /> : m.initials}
    </span>
  );
}
