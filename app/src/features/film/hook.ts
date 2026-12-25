// A crochet hook, true to scale beside the yarn: about 14 cm long, its head as thick as the yarn asks for. The mouth of the hook lies at
// the origin, the shaft runs along +y.
import * as THREE from 'three';

export function hookMesh(strand: number): THREE.Group {
  const r = 1.55 * strand, long = Math.max(105, 60 * strand), g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0xc9a25c, roughness: 0.32, metalness: 0.35 }), grip = new THREE.MeshStandardMaterial({ color: 0xa3412a, roughness: 0.55, metalness: 0 });
  // throat, shaft, and the thicker grip with a rounded end
  const shaft = new THREE.Mesh(new THREE.LatheGeometry([[0, -1.1 * r], [0.42 * r, -0.9 * r], [0.5 * r, 0.6 * r], [0.62 * r, 2 * r], [r, 5 * r], [r, 0.42 * long]].map(([x, y]) => new THREE.Vector2(x, y)), 14), steel);
  const fat = Math.max(1.35 * r, 3.2), y0 = 0.4 * long, y1 = long;
  const handle = new THREE.Mesh(new THREE.LatheGeometry([[0.9 * r, y0], [0.92 * fat, y0 + 1.2 * fat], [fat, y0 + 4 * fat], [fat, y1 - 3 * fat], [0.86 * fat, y1 - 1.1 * fat], [0.5 * fat, y1 - 0.25 * fat], [0, y1]].map(([x, y]) => new THREE.Vector2(x, y)), 18), grip);
  // the head: round at the tip, and its lip bent back over the mouth
  const lip = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0.4, 0], [0, -0.9, -0.05], [0, -1.75, 0.25], [0, -1.7, 1.0], [0, -0.85, 1.35]].map((p) => new THREE.Vector3(p[0] * r, p[1] * r, p[2] * r))), 18, 0.52 * r, 10), steel);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.52 * r, 12, 8), steel); tip.position.set(0, -0.85 * r, 1.35 * r);
  g.add(shaft, handle, lip, tip);
  return g;
}
