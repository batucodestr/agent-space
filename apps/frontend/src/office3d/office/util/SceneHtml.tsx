import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { createRoot, type Root } from 'react-dom/client';
import * as THREE from 'three';

interface SceneHtmlProps {
  /** [closest, farthest] z-index, picked by the distance to the camera. */
  zIndexRange: readonly [number, number];
  children: ReactNode;
}

const EPS = 0.001;
const world = new THREE.Vector3();
const eye = new THREE.Vector3();
const forward = new THREE.Vector3();

/**
 * DOM content pinned to a point of the scene (name tags, speech balloons).
 *
 * Does what drei's <Html> does for that case, with one difference: every time the effect runs it
 * gets a new element and a new React root. drei keeps one element for the whole life of the
 * component, so when the effect runs again (Live → Demo does that) the second root empties the
 * element the first one is still unmounting from, and React logs a `removeChild` error (#19).
 */
export function SceneHtml({ zIndexRange, children }: SceneHtmlProps) {
  const gl = useThree((s) => s.gl);
  const connected = useThree((s) => s.events.connected as HTMLElement | undefined);
  const target = connected ?? gl.domElement.parentElement;
  const group = useRef<THREE.Group>(null);
  const mount = useRef<{ el: HTMLDivElement; root: Root } | null>(null);
  const last = useRef({ x: NaN, y: NaN, zoom: NaN, hidden: false });

  useLayoutEffect(() => {
    if (!target) return;
    const el = document.createElement('div');
    el.style.cssText = 'position:absolute;top:0;left:0;transform-origin:0 0;visibility:hidden';
    const root = createRoot(el);
    mount.current = { el, root };
    last.current = { x: NaN, y: NaN, zoom: NaN, hidden: false };
    target.appendChild(el);
    return () => {
      mount.current = null;
      el.remove();
      // React does not allow a root to be unmounted while another one is committing.
      setTimeout(() => root.unmount(), 0);
    };
  }, [target]);

  useLayoutEffect(() => {
    mount.current?.root.render(<div style={{ position: 'absolute' }}>{children}</div>);
  });

  useFrame(({ camera, size }) => {
    const g = group.current;
    const el = mount.current?.el;
    if (!g || !el) return;
    camera.updateMatrixWorld();
    g.updateWorldMatrix(true, false);
    world.setFromMatrixPosition(g.matrixWorld);
    eye.setFromMatrixPosition(camera.matrixWorld);
    const distance = eye.distanceTo(world);
    const behind = camera.getWorldDirection(forward).dot(world.clone().sub(eye)) < 0;
    world.project(camera);
    const x = (world.x * size.width) / 2 + size.width / 2;
    const y = -((world.y * size.height) / 2) + size.height / 2;
    const l = last.current;
    if (Math.abs(l.x - x) <= EPS && Math.abs(l.y - y) <= EPS && Math.abs(l.zoom - camera.zoom) <= EPS && l.hidden === behind) return;
    last.current = { x, y, zoom: camera.zoom, hidden: behind };
    const [near, far] = zIndexRange;
    const depth = THREE.MathUtils.clamp((distance - camera.near) / (camera.far - camera.near), 0, 1);
    el.style.visibility = 'visible';
    el.style.display = behind ? 'none' : 'block';
    el.style.zIndex = String(Math.round(near + (far - near) * depth));
    el.style.transform = `translate3d(${x}px,${y}px,0)`;
  });

  return <group ref={group} />;
}
