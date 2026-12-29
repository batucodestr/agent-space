import { describe, expect, it } from "vitest";
import { markFor, runtimeName } from "./ProviderLogo";

describe("provider marks", () => {
  it("tells local servers apart by their address", () => {
    expect(markFor("openai_compat", "http://localhost:11434/v1")).toBe("ollama");
    expect(markFor("openai_compat", "http://127.0.0.1:1234/v1")).toBe("lmstudio");
    expect(markFor("openai_compat", "http://127.0.0.1:9999/v1")).toBe("openai_compat");
    expect(markFor("openai_compat")).toBe("openai_compat");
  });
  it("names every runtime in words", () => {
    expect(runtimeName("unconfigured")).toBe("ayarlanmamış"); expect(runtimeName("claude_account")).toBe("Claude hesabı"); expect(runtimeName("something")).toBe("something");
  });
});
