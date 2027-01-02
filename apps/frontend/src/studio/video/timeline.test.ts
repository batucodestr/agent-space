import { describe, expect, it } from "vitest";
import { add, empty, end, follower, get, makeClip, move, place, ripple, setFps, setSpeed, snap, split, trimEnd, trimStart, type Project } from "./timeline";

const vid = (id: string, from: number, dur: number, o = {}) => ({ ...makeClip({ type: "video" as const, track: "v1", name: id, mediaId: "m", src: 300, from, dur }), id, ...o });
const of = (...c: ReturnType<typeof vid>[]): Project => ({ ...empty(), clips: c });
const clear = (p: Project) => { const l = p.clips.filter((c) => c.track === "v1").sort((a, b) => a.from - b.from); return l.every((c, i) => c.dur >= 1 && (!i || end(l[i - 1]) <= c.from)); };

describe("timeline", () => {
  it("splits without losing or repeating a frame, also at another speed", () => {
    const { p, right } = split(of(vid("a", 10, 100, { trim: 20, speed: 2 })), "a", 40); const a = get(p, "a")!, b = get(p, right)!;
    expect([a.from, a.dur, b.from, b.dur, b.trim]).toEqual([10, 30, 40, 70, 80]);
  });
  it("never makes an empty clip", () => {
    const p = of(vid("a", 10, 30)); for (const at of [10, 40, 0, 99]) expect(split(p, "a", at).right).toBeNull();
    expect(get(trimEnd(p, "a", 0), "a")!.dur).toBe(1); const s = get(trimStart(p, "a", 500), "a")!; expect([s.from, s.dur]).toEqual([39, 1]);
  });
  it("trims only as far as the footage and the neighbours allow", () => {
    const p = of(vid("a", 50, 100, { trim: 30 }), vid("b", 200, 50)); expect(get(trimEnd(p, "a", 999), "a")!.dur).toBe(150); expect(get(trimStart(p, "a", 0), "a")).toMatchObject({ from: 20, trim: 0, dur: 130 });
    expect(get(trimEnd(of(vid("a", 0, 100, { trim: 250 })), "a", 999), "a")!.dur).toBe(50);
  });
  it("moves into the nearest free place instead of over another clip", () => {
    const p = of(vid("a", 0, 50), vid("b", 50, 50), vid("c", 130, 40)); const q = move(p, "c", 20); expect(clear(q)).toBe(true); expect(get(q, "c")!.from).toBe(100);
    expect(place(p, "v1", 105, 30)).toBe(100); expect(clear(add(p, vid("d", 60, 25)))).toBe(true); expect(get(move(p, "a", 0, "a1"), "a")!.track).toBe("v1");
  });
  it("closes the gap on a ripple delete", () => { const q = ripple(of(vid("a", 0, 50), vid("b", 50, 50), vid("c", 120, 10)), "a"); expect(q.clips.map((c) => c.from)).toEqual([0, 70]); });
  it("changes speed inside the free room", () => {
    const p = of(vid("a", 0, 100), vid("b", 120, 50)); expect(get(setSpeed(p, "a", 2), "a")).toMatchObject({ dur: 50, speed: 2 }); expect(get(setSpeed(p, "a", 0.5), "a")!.dur).toBe(120);
  });
  it("snaps to edges and the playhead", () => { const p = of(vid("a", 0, 50)); expect(snap(p, 47, 5, null, 90)).toBe(50); expect(snap(p, 88, 5, null, 90)).toBe(90); expect(snap(p, 70, 5, null, 90)).toBe(70); });
  it("keeps neighbours touching when the frame rate changes", () => { const q = setFps(of(vid("a", 0, 31), vid("b", 31, 33)), 24); expect(follower(q, get(q, "a")!)?.id).toBe("b"); expect(clear(q)).toBe(true); });
});
