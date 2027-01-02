/** Looks of the office. Same layout, desks and paths in all of them: only the dressing changes. */
export type ThemeId = 'office' | 'castle' | 'space';

export const THEMES: readonly ThemeId[] = ['office', 'castle', 'space'];
export const DEFAULT_THEME: ThemeId = 'office';

export function isThemeId(v: unknown): v is ThemeId {
  return typeof v === 'string' && (THEMES as readonly string[]).includes(v);
}
