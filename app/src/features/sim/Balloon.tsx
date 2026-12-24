// The balloon a lace ball is stiffened on: a plain, faintly shining ball round the origin, where the solver puts the lace.
import { useMemo, useLayoutEffect } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';

export function Balloon({ radius, color }: { radius: number; color: string }) {
  const invalidate = useThree((s) => s.invalidate), geo = useMemo(() => new THREE.SphereGeometry(radius, 64, 48), [radius]);
  useLayoutEffect(() => { invalidate(); return () => { geo.dispose(); invalidate(); }; }, [geo, color, invalidate]);
  return (
    <mesh geometry={geo} receiveShadow castShadow>
      <meshStandardMaterial color={color} roughness={0.42} metalness={0} />
    </mesh>
  );
}
