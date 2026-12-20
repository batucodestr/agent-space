import type { Department } from "../types";

/** The office is a 3x3 grid of rooms. gx grows to the lower-right of the screen, gy to the lower-left. */
export const CW = 9, CH = 8; // room size in tiles (along gx, along gy)
export const COLS = 3, ROWS = 3;
export const WALL_H = 30, PART_H = 10;

export interface Room {
  id: string; label: string; c: number; r: number; gx0: number; gy0: number; department?: Department;
  accent: string; floorA: string; floorB: string; wall: string; blurb: string;
}
const R = (id: string, label: string, c: number, r: number, accent: string, floorA: string, floorB: string, wall: string, blurb: string, department?: Department): Room =>
  ({ id, label, c, r, gx0: c * CW, gy0: r * CH, accent, floorA, floorB, wall, blurb, department });
export const ROOMS: Room[] = [
  R("dev", "Yazılım", 0, 0, "#4aa3ff", "#1b2640", "#1e2a46", "#23365a", "Kod, inceleme, derleme", "development"),
  R("research", "Araştırma", 1, 0, "#a78bfa", "#221e3c", "#272243", "#372f64", "Kaynaklar ve raporlar", "research"),
  R("design", "Tasarım", 2, 0, "#ff7ab8", "#2d1f33", "#33233a", "#522e4c", "Görsel ve medya", "design"),
  R("qa", "Kalite Laboratuvarı", 0, 1, "#34d399", "#142f2a", "#183630", "#1d4a3e", "Test ve kontroller", "qa"),
  R("command", "Komuta Merkezi", 1, 1, "#f5b942", "#2e2a20", "#352f24", "#53472c", "Planlama ve görev dağıtımı", "management"),
  R("ops", "Operasyon", 2, 1, "#2dd4bf", "#13302f", "#173735", "#1e4f4c", "Sunucular ve yayınlar", "operations"),
  R("server", "Sunucu Odası", 0, 2, "#7aa2d6", "#151a23", "#1a202b", "#2a3446", "Bağlı makineler"),
  R("meeting", "Toplantı Odası", 1, 2, "#fb923c", "#2b2418", "#31291b", "#4c3a25", "Ajan görüşmeleri"),
  R("lounge", "Dinlenme Alanı", 2, 2, "#94a3b8", "#1d2230", "#222838", "#333c52", "Yedek masalar ve dinlenme"),
];
export const room = (id: string) => ROOMS.find((r) => r.id === id)!;
export const roomOfDept = (d: Department) => ROOMS.find((r) => r.department === d) ?? room("lounge");
export const roomAt = (gx: number, gy: number) => ROOMS.find((r) => gx >= r.gx0 && gx < r.gx0 + CW && gy >= r.gy0 && gy < r.gy0 + CH) ?? room("command");
export const aisleY = (r: Room) => r.gy0 + 4;   // the east-west aisle used by every route
export const sideX = (r: Room) => r.gx0 + 1.1;  // the north-south aisle used to change rows
export const WORLD_W = COLS * CW, WORLD_H = ROWS * CH;

export interface Station { deskGx: number; deskGy: number; seat: [number, number] }
/** Workstation i of a room: two columns (along gy) and up to three rows (along gx). The agent sits on the +gx side facing the monitor. */
export function station(r: Room, i: number): Station {
  const row = Math.floor(i / 2), col = i % 2;
  const deskGx = r.gx0 + 2.0 + row * 2.2, deskGy = r.gy0 + (col === 0 ? 0.8 : 5.2);
  return { deskGx, deskGy, seat: [deskGx + 1.55, deskGy + 0.62] };
}
export const MAX_STATIONS = 6;
/** Standing places in front of the server racks (agents running a command on a connected server). */
export const serverSpot = (k: number): [number, number] => { const r = room("server"); return [r.gx0 + 1.9, r.gy0 + 1.2 + (k % 7) * 0.9]; };
/** Places around the meeting table. */
export const meetingSpot = (k: number): [number, number] => {
  const r = room("meeting"); const s: [number, number][] = [[2.0, 5.4], [2.0, 6.7], [7.0, 5.4], [7.0, 6.7], [3.4, 4.4], [5.6, 4.4], [7.8, 4.4], [1.2, 4.6]];
  const p = s[k % s.length]; return [r.gx0 + p[0], r.gy0 + p[1]];
};
export const loungeSpot = (k: number): [number, number] => { const r = room("lounge"); return [r.gx0 + 3.0 + (k % 4) * 1.4, r.gy0 + 2.2 + Math.floor(k / 4) * 1.5]; };

/** Waypoints from p to q along the aisle network: never through desks or partitions. */
export function route(p: [number, number], q: [number, number]): [number, number][] {
  const a = roomAt(p[0], p[1]), b = roomAt(q[0], q[1]); const out: [number, number][] = [];
  const ay = aisleY(a), by = aisleY(b);
  if (Math.abs(p[1] - ay) > 0.05) out.push([p[0], ay]);
  if (a.r !== b.r) {
    out.push([sideX(a), ay]);            // to the side aisle of the current room column
    out.push([sideX(a), by]);            // along it (through the door partitions) to the target row
  }
  out.push([q[0], by]);
  out.push(q);
  return out;
}
