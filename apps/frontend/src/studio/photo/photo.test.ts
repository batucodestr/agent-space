import { describe, expect, it } from "vitest";
import { NEUTRAL, adjust, blur, filter, flood, outline } from "./pixels";
import { apply, cropRect, dragRect, invert, matrix, toLocal, trimHistory } from "./model";

const px = (...c: number[][]) => new Uint8ClampedArray(c.flat());
const L = (p = {}) => ({ x: 100, y: 50, scale: 1, rot: 0, flipX: false, flipY: false, c: { width: 200, height: 100 }, ...p });

describe("geometry", () => {
  it("paints under the pointer on a scaled, turned and mirrored layer", () => {
    const l = L({ scale: 0.5, rot: 30, flipX: true, x: 320, y: 210 }); const p = toLocal(l, 300, 200); const back = apply(matrix(l), p.x, p.y);
    expect(back.x).toBeCloseTo(300, 6); expect(back.y).toBeCloseTo(200, 6);
    expect(toLocal(L({ scale: 2 }), 100, 50)).toEqual({ x: 100, y: 50 }); // the centre stays the centre
    expect(toLocal(L({ scale: 2 }), 120, 50).x).toBeCloseTo(110); // 20 document pixels are 10 layer pixels
    const m = matrix(l); const id = apply(invert(m), ...Object.values(apply(m, 7, 9)) as [number, number]); expect(id.x).toBeCloseTo(7); expect(id.y).toBeCloseTo(9);
  });
  it("keeps a crop inside the picture and refuses an empty one", () => {
    expect(cropRect({ x: -20, y: 5, w: 500, h: 20 }, 100, 50)).toEqual({ x: 0, y: 5, w: 100, h: 20 });
    expect(cropRect({ x: 10, y: 10, w: 0.2, h: 30 }, 100, 50)).toBeNull(); expect(cropRect({ x: 200, y: 0, w: 10, h: 10 }, 100, 50)).toBeNull();
    expect(dragRect(50, 50, 10, 40, 1)).toEqual({ x: 10, y: 10, w: 40, h: 40 });
  });
  it("drops the oldest undo steps when their pixels are too many, never the newest", () => {
    const step = () => ({ layers: [{ c: { width: 1000, height: 1000 }, mask: null }] }); const all = Array.from({ length: 10 }, step);
    expect(trimHistory(all, 40, 3.5e6)).toEqual(all.slice(-3)); expect(trimHistory(all, 40, 1).length).toBe(1);
    const shared = step(); expect(trimHistory(Array(10).fill(shared), 40, 2e6).length).toBe(10);
  });
});

describe("pixels", () => {
  it("leaves a neutral picture and every alpha value alone", () => {
    const d = px([10, 120, 250, 77]); adjust(d, NEUTRAL); expect([...d]).toEqual([10, 120, 250, 77]);
    adjust(d, { ...NEUTRAL, brightness: 50, contrast: 20, hue: 90, saturation: 40 }); expect(d[3]).toBe(77);
  });
  it("removes colour at saturation -100 and brightens with brightness", () => {
    const d = px([200, 40, 90, 255]); adjust(d, { ...NEUTRAL, saturation: -100 }); expect(Math.max(d[0], d[1], d[2]) - Math.min(d[0], d[1], d[2])).toBeLessThanOrEqual(1);
    const e = px([100, 100, 100, 255]); adjust(e, { ...NEUTRAL, brightness: 20 }); expect(e[0]).toBeGreaterThan(120);
  });
  it("blurs without darkening towards transparency", () => {
    const d = px([255, 0, 0, 255], [255, 0, 0, 255], [0, 0, 0, 0], [0, 0, 0, 0]); blur(d, 4, 1, 2);
    expect(d[4 * 2 + 3]).toBeGreaterThan(0); expect(d[4 * 2]).toBe(255);
  });
  it("inverts twice back to the original", () => { const d = px([1, 2, 3, 200]); filter("invert", d, 1, 1); expect([...d]).toEqual([254, 253, 252, 200]); filter("invert", d, 1, 1); expect([...d]).toEqual([1, 2, 3, 200]); });
  it("selects only what touches the clicked pixel, or all of that colour", () => {
    const A = [255, 255, 255, 255], B = [0, 0, 0, 255]; const d = px(A, B, A, A, B, A, A, A, A); // 3x3
    expect([...flood(d, 3, 3, 0, 0, 10)]).toEqual([255, 0, 255, 255, 0, 255, 255, 255, 255]);
    const e = px(A, B, A); expect([...flood(e, 3, 1, 0, 0, 10)]).toEqual([255, 0, 0]); expect([...flood(e, 3, 1, 0, 0, 10, true)]).toEqual([255, 0, 255]); expect(flood(e, 3, 1, 9, 9, 10).some(Boolean)).toBe(false);
  });
  it("outlines a mask with merged segments", () => { const a = new Uint8Array(16); for (const i of [5, 6, 9, 10]) a[i] = 255; expect(outline(a, 4, 4).sort()).toEqual([[1, 1, 3, 1], [1, 3, 3, 3], [1, 1, 1, 3], [3, 1, 3, 3]].sort()); });
});
