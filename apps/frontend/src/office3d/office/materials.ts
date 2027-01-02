/**
 * Art direction: one palette per theme + shared materials.
 *  - office: cozy stylized office, warm woods, off-white walls, sage/teal accents (default)
 *  - castle: medieval castle by @jaredoxi (PR #28), stone, dark oak, crimson/royal blue, gold
 *  - space:  space station, light metal panels, blue fabrics, cyan light
 * The brand green (#77DD77) is used sparingly for LEDs and highlights.
 * Materials are module-level singletons (shared across meshes; three uploads them per renderer).
 */
import * as THREE from 'three';
import { DEFAULT_THEME, type ThemeId } from './themes.ts';

export const BRAND = '#77DD77';

const OFFICE = {
  floorWood: '#c49a6c',
  oak: '#d8b58a',
  oakLight: '#e6cba4',
  walnut: '#8b5e3f',
  walnutDark: '#5f3f2b',
  wall: '#ece6db',
  wallWarm: '#e4d9c8',
  wallSage: '#a9bca8',
  graphite: '#2b2f2c',
  graphiteSoft: '#3b403c',
  charcoal: '#1d201e',
  cream: '#f4eee2',
  sage: '#8fa98c',
  sageDark: '#5f7d64',
  teal: '#4e7f78',
  tealDark: '#3b625d',
  mustard: '#dba744',
  terracotta: '#c7714d',
  clay: '#b8674a',
  blush: '#e8a99a',
  metal: '#a9b0ad',
  chrome: '#d7dcda',
  plasticWhite: '#f2f1ec',
  stone: '#c9c1b3',
  stoneDark: '#8d877d',
  stoneLight: '#e4d9c8',
  torch: BRAND,
  gold: '#dba744',
  screenOff: '#0d100e',
  water: '#8fc7e8',
  foliage: ['#5f8f5a', '#6f9e5f', '#4f7d4f', '#7fae6a', '#57875f', '#8bb874'],
  books: ['#c7714d', '#dba744', '#4e7f78', '#8fa98c', '#e8a99a', '#7fb8ff', '#3b403c', '#f4eee2', '#b39dff', '#77DD77', '#ff8a8a', '#5f3f2b'],
  brand: BRAND,
};

type Widen<T> = { [K in keyof T]: T[K] extends readonly string[] ? readonly string[] : string };
export type Palette = Widen<typeof OFFICE>;

const CASTLE: Palette = {
  floorWood: '#8a6a48',
  oak: '#9c7148',
  oakLight: '#b88d5e',
  walnut: '#5a3a22',
  walnutDark: '#3b2414',
  wall: '#9a948a',
  wallWarm: '#a39a8c',
  wallSage: '#8d877d',
  stone: '#8f897f',
  stoneDark: '#6a645b',
  stoneLight: '#b3ac9f',
  graphite: '#2b2520',
  graphiteSoft: '#3d342c',
  charcoal: '#1d1814',
  cream: '#e6d8b8',
  sage: '#8b2a2a',
  sageDark: '#5e1b1b',
  teal: '#2f4c86',
  tealDark: '#22386a',
  mustard: '#c9a227',
  terracotta: '#9a3b26',
  clay: '#7d3d26',
  blush: '#c4916a',
  metal: '#6f6b66',
  chrome: '#b89a52',
  plasticWhite: '#d8caa8',
  screenOff: '#0d100e',
  water: '#6fa3c8',
  torch: '#ff9a3c',
  gold: '#d4af37',
  foliage: ['#4f7a45', '#5d874c', '#43693f', '#6d9655', '#4a7550', '#77a05f'],
  books: ['#7a2420', '#5a3a22', '#2f4c86', '#3b5a2e', '#8b5a2b', '#c9a227', '#3d342c', '#e6d8b8', '#5e1b1b', '#6b4a2a', '#8a3324', '#2b2520'],
  brand: BRAND,
};

const SPACE: Palette = {
  floorWood: '#7c8798',
  oak: '#c3ccd8',
  oakLight: '#dfe6ee',
  walnut: '#59657a',
  walnutDark: '#39435a',
  wall: '#d5dde8',
  wallWarm: '#c4cedb',
  wallSage: '#b3c0d1',
  stone: '#97a4b6',
  stoneDark: '#4a566c',
  stoneLight: '#dbe4ee',
  graphite: '#232a3a',
  graphiteSoft: '#35405a',
  charcoal: '#141925',
  cream: '#eef4fb',
  sage: '#5b6fb5',
  sageDark: '#394a86',
  teal: '#3c79b8',
  tealDark: '#26528a',
  mustard: '#ffb454',
  terracotta: '#ff7a59',
  clay: '#c85a48',
  blush: '#c9b6ff',
  metal: '#aab6c6',
  chrome: '#e3eaf2',
  plasticWhite: '#f3f7fc',
  screenOff: '#0a0f18',
  water: '#7fe0ff',
  torch: '#59d8ff',
  gold: '#59d8ff',
  foliage: ['#4fae8a', '#5fc59a', '#3f947a', '#74d6a8', '#4aa58c', '#8be3b8'],
  books: ['#3c79b8', '#ffb454', '#59d8ff', '#5b6fb5', '#c9b6ff', '#eef4fb', '#35405a', '#ff7a59', '#26528a', '#77DD77', '#b3c0d1', '#232a3a'],
  brand: BRAND,
};

const PALETTES: Record<ThemeId, Palette> = { office: OFFICE, castle: CASTLE, space: SPACE };
const BACKGROUNDS: Record<ThemeId, string> = { office: '#0a0b0a', castle: '#0b0d16', space: '#04050d' };

/**
 * Palette of the active theme. Mutated in place by applyTheme(), so read it while building the
 * scene (never copy its colors into module-level constants).
 */
export const PALETTE: Palette = { ...OFFICE };

let active: ThemeId = DEFAULT_THEME;

/** Theme the palette and the textures currently belong to. */
export const activeTheme = (): ThemeId => active;
export const themeBackground = (): string => BACKGROUNDS[active];

/** Switch the palette. The caller remounts the scene so everything is built again with it. */
export function applyTheme(id: ThemeId): ThemeId {
  active = id;
  Object.assign(PALETTE, PALETTES[id]);
  return id;
}

export type Finish = 'matte' | 'satin' | 'gloss' | 'metal' | 'fabric' | 'foliage' | 'ceramic' | 'glow';

const cache = new Map<Finish, THREE.Material>();

/** White-based materials: per-instance color comes from InstancedMesh.instanceColor. */
export function finishMaterial(f: Finish): THREE.Material {
  let m = cache.get(f);
  if (m) return m;
  switch (f) {
    case 'matte':
      m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.86, metalness: 0 });
      break;
    case 'satin':
      m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.55, metalness: 0.02 });
      break;
    case 'gloss':
      m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.28, metalness: 0.05 });
      break;
    case 'ceramic':
      m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35, metalness: 0 });
      break;
    case 'metal':
      m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35, metalness: 0.75 });
      break;
    case 'fabric':
      m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.97, metalness: 0 });
      break;
    case 'foliage':
      m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8, metalness: 0, flatShading: true });
      break;
    case 'glow':
      m = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
      break;
  }
  cache.set(f, m);
  return m;
}

/** Emissive boost: with post-processing (HDR + bloom) glowing things are pushed above 1.0. */
export function glowBoost(postFx: boolean): number {
  return postFx ? 2.4 : 1;
}
