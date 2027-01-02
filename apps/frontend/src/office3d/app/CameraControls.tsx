/** Camera buttons (adapted from agent-office-3d, MIT). They dispatch the commands the 3D camera rig listens to. */
import type { ReactNode } from 'react';
import { useT } from '../i18n/index.ts';
import { useOfficeStore, type CameraCommandType } from '../state/store.ts';

const Svg = ({ children }: { children: ReactNode }) => <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>;
const PAD: [CameraCommandType, string, ReactNode][] = [
  ['panUp', 'app.camera.panUp', <path d="m6 15 6-6 6 6" />], ['panLeft', 'app.camera.panLeft', <path d="m15 6-6 6 6 6" />], ['reset', 'app.camera.reset', <><circle cx="12" cy="12" r="3.5" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3" /></>],
  ['panRight', 'app.camera.panRight', <path d="m9 6 6 6-6 6" />], ['panDown', 'app.camera.panDown', <path d="m6 9 6 6 6-6" />],
];
const COL: [CameraCommandType, string, ReactNode][] = [
  ['zoomIn', 'app.camera.zoomIn', <path d="M12 5v14M5 12h14" />], ['zoomOut', 'app.camera.zoomOut', <path d="M5 12h14" />],
  ['rotateLeft', 'app.camera.rotateLeft', <path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v4.5h4.5" />], ['rotateRight', 'app.camera.rotateRight', <path d="M20 12a8 8 0 1 1-2.6-5.9M20 4v4.5h-4.5" />],
];

export function CameraControls() {
  const t = useT();
  const camera = useOfficeStore((s) => s.camera);
  const selected = useOfficeStore((s) => s.selectedKey);
  const following = useOfficeStore((s) => s.followKey !== null);
  const follow = useOfficeStore((s) => s.follow);
  const btn = ([cmd, label, icon]: (typeof PAD)[number]) => <button key={cmd} className={`tool-btn c-${cmd}`} title={t(label)} aria-label={t(label)} onClick={() => camera(cmd)}><Svg>{icon}</Svg></button>;
  const fl = following ? t('app.camera.unfollow') : selected ? t('app.camera.follow') : t('app.camera.followDisabled');
  return (
    <div className="o3-cam" role="toolbar" aria-label={t('app.camera.label')}>
      <div className="o3-pad">{PAD.map(btn)}</div>
      <div className="o3-col">
        {COL.map(btn)}
        <button className={`tool-btn${following ? ' on' : ''}`} aria-pressed={following} disabled={!following && !selected} title={fl} aria-label={fl} onClick={() => follow(following ? null : selected)}><Svg><path d="M2.5 12S6 5.5 12 5.5 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12Z" /><circle cx="12" cy="12" r="2.800" /></Svg></button>
      </div>
    </div>
  );
}
