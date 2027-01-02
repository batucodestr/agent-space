/** Wall board between the door and the lounge window: the real task queue (counts and the latest titles), redrawn when it changes. */
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { translate, useLocale } from '../../i18n/index.ts';
import { useOfficeStore, type Board } from '../../state/store.ts';
import { LEFT_WALL, PLACES } from '../layout.ts';
import { BRAND, PALETTE } from '../materials.ts';
import { MONO, SANS } from '../textures.ts';
import type { Lang } from '../../../i18n/index.ts';

const W = 1024;
const H = 704;
const COLOR: Record<string, string> = { queued: '#ffd166', running: '#7fb8ff', done: BRAND, failed: '#ff6b6b', cancelled: '#8a918a' };

function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  let s = text;
  while (s.length > 1 && ctx.measureText(s === text ? s : `${s}…`).width > max) s = s.slice(0, -1);
  return s === text ? s : `${s}…`;
}

function draw(ctx: CanvasRenderingContext2D, lang: Lang, b: Board | null) {
  const t = (k: string) => translate(lang, k);
  ctx.fillStyle = '#151a17';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = BRAND;
  ctx.fillRect(0, 0, W, 10);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.font = `700 62px ${SANS}`;
  ctx.fillText(t('board.title'), 52, 100);
  ctx.textAlign = 'right';
  ctx.font = `500 28px ${MONO}`;
  ctx.fillStyle = '#9aa29a';
  ctx.fillText(t('board.live'), W - 52, 96);
  const cols = ['queued', 'running', 'done', 'failed'] as const;
  cols.forEach((c, i) => {
    const x = 52 + i * 232;
    ctx.fillStyle = '#1f2622';
    ctx.fillRect(x, 136, 216, 150);
    ctx.fillStyle = COLOR[c];
    ctx.fillRect(x, 136, 216, 6);
    ctx.textAlign = 'left';
    ctx.font = `700 76px ${SANS}`;
    ctx.fillText(String(b?.[c] ?? 0), x + 20, 226);
    ctx.font = `500 25px ${SANS}`;
    ctx.fillStyle = '#c4cac4';
    ctx.fillText(t(`board.${c}`), x + 20, 266);
  });
  if (!b?.recent.length) {
    ctx.font = `500 34px ${SANS}`;
    ctx.fillStyle = '#858d85';
    ctx.fillText(t('board.empty'), 52, 370);
  }
  b?.recent.slice(0, 5).forEach((r, i) => {
    const y = 350 + i * 68;
    ctx.fillStyle = COLOR[r.status] ?? '#858d85';
    ctx.beginPath();
    ctx.arc(66, y - 11, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `600 34px ${SANS}`;
    ctx.fillStyle = '#eef1ee';
    ctx.fillText(fit(ctx, r.title, 600), 96, y);
    ctx.textAlign = 'right';
    ctx.font = `500 25px ${MONO}`;
    ctx.fillStyle = '#9aa29a';
    ctx.fillText(fit(ctx, r.who, 250), W - 52, y);
    ctx.textAlign = 'left';
  });
}

export function TaskBoard() {
  const lang = useLocale();
  const board = useOfficeStore((s) => s.board);
  const b = PLACES.taskBoard;
  const m = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    return { ctx: canvas.getContext('2d')!, map, face: new THREE.MeshStandardMaterial({ map, roughness: 0.8 }), frame: new THREE.MeshStandardMaterial({ color: PALETTE.walnut, roughness: 0.6 }) };
  }, []);
  useEffect(() => () => { m.map.dispose(); m.face.dispose(); m.frame.dispose(); }, [m]);
  useEffect(() => {
    const paint = () => { draw(m.ctx, lang, board); m.map.needsUpdate = true; };
    paint();
    void document.fonts?.ready.then(paint);
  }, [m, lang, board]);
  return (
    <group name="task-board" position={[LEFT_WALL.x, b.y, b.z]}>
      <mesh position={[0.02, 0, 0]} material={m.frame} receiveShadow>
        <boxGeometry args={[0.04, b.h + 0.08, b.w + 0.08]} />
      </mesh>
      <mesh position={[0.042, 0, 0]} rotation={[0, Math.PI / 2, 0]} material={m.face} receiveShadow>
        <planeGeometry args={[b.w, b.h]} />
      </mesh>
    </group>
  );
}
