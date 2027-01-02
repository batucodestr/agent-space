import { expect, it } from "vitest";
import { rank } from "./rank";
const L = ["Ofis", "Görevler", "İçerik Stüdyosu", "Fotoğraf düzenle", "Ajanlar"].map((label) => ({ label, hint: label === "Ajanlar" ? "Çalışma alanı" : "Üretim" }));
const f = (t: string) => rank(L, t).map((x) => x.label);
it("finds Turkish names typed without accents, in any case", () => { expect(f("gorev")).toEqual(["Görevler"]); expect(f("ICERIK")).toEqual(["İçerik Stüdyosu"]); expect(f("icerik")).toEqual(["İçerik Stüdyosu"]); expect(f("fotograf duz")).toEqual(["Fotoğraf düzenle"]); });
it("puts names before hints, needs every word and shows all for an empty search", () => { expect(f("calisma")).toEqual(["Ajanlar"]); expect(f("ofis xyz")).toEqual([]); expect(f(" ")).toHaveLength(5); });
