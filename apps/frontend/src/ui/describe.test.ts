import { describe as group, expect, it } from "vitest";
import { describe, errorText } from "./describe";

group("errors in the user's language", () => {
  it("explains a provider's answer and keeps its own words", () => {
    expect(errorText("provider HTTP 503: service unavailable")).toBe("Sağlayıcı şu an yanıt veremiyor (provider HTTP 503: service unavailable)");
    expect(errorText("the provider rejected the API key (provider HTTP 401: bad)")).toMatch(/^Sağlayıcı anahtarı ya da oturumu kabul etmedi/);
    expect(errorText("provider HTTP 400: Your credit balance is too low")).toMatch(/^Sağlayıcı hesabında kredi/);
  });
  it("leaves our own Turkish messages alone", () => expect(errorText("başlamadan iptal edildi")).toBe("başlamadan iptal edildi"));
  it("does not report a retry twice", () => {
    const ev = { id: "1", ts: 0, type: "agent.status", source: "runtime", agent_id: "a", payload: { status: "working", task: "x · sağlayıcı yanıt vermedi, yeniden deneniyor (2/3)" } };
    expect(describe(ev, {})).toBeNull();
  });
});
