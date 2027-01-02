/** A glowing arc with a travelling dot between two agents while one really hands work or a message to the other. */
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useOfficeStore } from '../../state/store.ts';
import { animationsOn, useScene } from '../runtime.ts';

const SEG = 32;
const COLOR = { message: '#7fb8ff', task: '#ffd166' } as const;

function Arc({ from, to, kind }: { from: string; to: string; kind: 'message' | 'task' }) {
  const { crowd } = useScene();
  const ball = useRef<THREE.Mesh>(null);
  const line = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SEG + 1) * 3), 3));
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: COLOR[kind], transparent: true, opacity: 0.75, toneMapped: false }));
    l.frustumCulled = false;
    return l;
  }, [kind]);
  useFrame(({ clock }) => {
    const a = crowd.get(from), b = crowd.get(to);
    line.visible = !!(a && b);
    if (ball.current) ball.current.visible = line.visible;
    if (!a || !b) return;
    const p = line.geometry.attributes.position as THREE.BufferAttribute;
    const at = (u: number): [number, number, number] => [a.x + (b.x - a.x) * u, 1.35 + Math.sin(Math.PI * u) * 1.1, a.z + (b.z - a.z) * u];
    for (let i = 0; i <= SEG; i++) p.setXYZ(i, ...at(i / SEG));
    p.needsUpdate = true;
    ball.current?.position.set(...at(animationsOn() ? (clock.elapsedTime * 0.7) % 1 : 1));
  });
  return (
    <>
      <primitive object={line} />
      <mesh ref={ball}>
        <sphereGeometry args={[0.07, 12, 12]} />
        <meshBasicMaterial color={COLOR[kind]} toneMapped={false} />
      </mesh>
    </>
  );
}

export function Links() {
  const links = useOfficeStore((s) => s.links);
  return <group name="links">{links.map((l) => <Arc key={l.id} from={l.from} to={l.to} kind={l.kind} />)}</group>;
}
