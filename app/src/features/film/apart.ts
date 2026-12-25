// The time-lapse, step 2: the parts of an animal lie round the middle while they are made, none in front of another, and come together
// at the end. Pure: a shift for every part, in the plane of the picture (x to the right, y up) of a viewer in front of the finished piece.
export interface Ball { x: number; y: number; z: number; r: number }

/**
 * `balls`: a ball round every part where it sits in the finished piece. Each part is moved straight away from the largest one until nothing
 * touches; parts exactly in front of or behind it go down, where there is room, and the two of a pair lie opposite each other. Returns x, y, z per part; the largest stays.
 */
export function apart(balls: readonly Ball[], gap: number): [number, number, number][] {
  const n = balls.length, out = balls.map((): [number, number, number] => [0, 0, 0]);
  if (n < 2) return out;
  let main = 0;
  balls.forEach((b, k) => { if (b.r > balls[main].r) main = k; });
  const m = balls[main], at = balls.map((b) => [b.x, b.y]);
  // the way each goes: as it sits; one exactly in front or behind goes down and to a side
  const way = balls.map((b, k) => { let x = b.x - m.x, y = b.y - m.y; if (Math.hypot(x, y) < 0.22 * m.r) { x += 0.12 * m.r * (k % 2 ? 1 : -1); y -= 0.25 * m.r; } const d = Math.hypot(x, y); return [x / d, y / d]; });
  // the large ones first, then the pairs, then what sits in the middle: so the picture stays the same on both sides
  const side = (k: number) => Math.abs(balls[k].x - m.x) > 0.12 * m.r, rank = (k: number) => (side(k) ? 1 : balls[k].r > 0.6 * m.r && Math.abs(balls[k].z - m.z) < 0.6 * m.r ? 0 : 2);
  const order = balls.map((_, k) => k).filter((k) => k !== main).sort((a, b) => rank(a) - rank(b) || (Math.abs(balls[b].r - balls[a].r) > 0.04 * m.r ? balls[b].r - balls[a].r : a - b)), set = [main];
  const free = (k: number, x: number, y: number) => set.every((j) => Math.hypot(x - at[j][0], y - at[j][1]) > balls[k].r + balls[j].r + 0.9 * gap);
  for (const k of order) {
    let best: [number, number] = [0, 0], far = Infinity;
    // the other one of a pair goes to the mirrored place
    const twin = side(k) ? set.find((j) => side(j) && Math.abs(balls[j].r - balls[k].r) < 0.08 * m.r && Math.abs(balls[j].x + balls[k].x - 2 * m.x) < 0.15 * m.r && Math.abs(balls[j].y - balls[k].y) < 0.15 * m.r) : undefined;
    if (twin !== undefined) { const x = 2 * m.x - at[twin][0], y = at[twin][1]; if (free(k, x, y)) { at[k] = [x, y]; set.push(k); continue; } }
    // straight out, or a little to one side of it, whichever comes to rest nearest
    for (const turn of [0, 0.3, -0.3, 0.6, -0.6, 0.95, -0.95, 1.4, -1.4]) {
      const c = Math.cos(turn), s = Math.sin(turn), dx = way[k][0] * c - way[k][1] * s, dy = way[k][0] * s + way[k][1] * c;
      if (side(k) && dx * way[k][0] <= 0) continue;
      let d = 0;
      for (let tries = 0; tries < 60; tries++) {
        let more = 0;
        for (const j of set) { const x = m.x + dx * d - at[j][0], y = m.y + dy * d - at[j][1], need = balls[k].r + balls[j].r + gap, has = Math.hypot(x, y); if (has < need - 1e-6) more = Math.max(more, need - has); }
        if (!more) break;
        d += Math.max(0.05 * gap, more);
      }
      const cost = d * (1 + 0.25 * Math.abs(turn));
      if (cost < far) { far = cost; best = [m.x + dx * d, m.y + dy * d]; }
    }
    at[k] = best; set.push(k);
  }
  return balls.map((b, k) => [at[k][0] - b.x, at[k][1] - b.y, k === main ? 0 : m.z - b.z]);
}
