import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { planetTexture } from '../textures.ts';
import { mulberry32 } from '../util/random.ts';

const STARS = 2600;

/** Stars, a ringed planet and a moon around the space station (space theme only). */
export function SpaceBackdrop() {
  const parts = useMemo(() => {
    const rng = mulberry32(21);
    const pos = new Float32Array(STARS * 3);
    for (let i = 0; i < STARS; i++) {
      // random direction on a shell well outside the diorama
      const u = rng() * 2 - 1;
      const a = rng() * Math.PI * 2;
      const r = 34 + rng() * 40;
      const s = Math.sqrt(1 - u * u);
      pos.set([Math.cos(a) * s * r, u * r, Math.sin(a) * s * r], i * 3);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return {
      starGeo,
      starMat: new THREE.PointsMaterial({ color: '#dfe8ff', size: 2.4, sizeAttenuation: false, transparent: true, opacity: 0.85, depthWrite: false }),
      planetGeo: new THREE.SphereGeometry(1, 48, 32),
      planetMat: new THREE.MeshBasicMaterial({ map: planetTexture('gas') }),
      moonMat: new THREE.MeshBasicMaterial({ map: planetTexture('moon') }),
      ringGeo: new THREE.RingGeometry(1.35, 1.9, 96),
      ringMat: new THREE.MeshBasicMaterial({ color: '#e8c9a0', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
    };
  }, []);
  // planetTexture() is cached with the other textures of the theme: only geometries and materials go.
  useEffect(() => () => Object.values(parts).forEach((p) => p.dispose()), [parts]);

  return (
    <group name="space-backdrop">
      <points geometry={parts.starGeo} material={parts.starMat} raycast={() => null} />
      <group position={[-34.9, -15.5, -18.3]} scale={2.5}>
        <mesh geometry={parts.planetGeo} material={parts.planetMat} rotation={[0.35, 0.6, 0.25]} raycast={() => null} />
        <mesh geometry={parts.ringGeo} material={parts.ringMat} rotation={[-1.15, 0.45, 0]} raycast={() => null} />
      </group>
      <mesh geometry={parts.planetGeo} material={parts.moonMat} position={[-15.5, -14.5, -37]} scale={1.3} raycast={() => null} />
    </group>
  );
}
