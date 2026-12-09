// Golden files for the lab's flatness mirror (issue F5): `spec/fixtures/extra/flatness/<name>.cro`
// is compiled to `<name>.graph.json` and judged by `analyzeFlatness` into `<name>.flatness.json`
// (class, shape, e_min, e_max, e, rho, r per round, floats to 6 decimals, and the rule); the lab's
// `tests/test_flatness.py::test_lab_parity_*` reads the same graph files and asserts the same numbers
// from `crolab.flatness.analyse`. The set covers what the 7 canonical fixtures do not: crowded chain
// rings (v0.4.3), polygons (squares, hexagons, octagons, declared and detected; squaring, base and
// plain rounds; v0.4.2 side packing; a star judged as a circle; a stadium rectangle; cup and ruffle
// corners) and the per-version corner threshold (M12: `<name>.half.flatness.json` at `corners: 'half'`).
// Rule v0.4.4 (audit 2026-12-08 §4.1) has its own goldens, `<name>.v044.flatness.json`, for every file;
// the default-rule files stay those of v0.4.3. The v0.4.4 cases: an over-crowded chain ring
// (`ring_overcrowded`), a round of points over too many stitches (`points_crowded`), a granny square
// whose first corner is split at the join seam (`granny_split_seam`).
// The files are checked, never silently rewritten: UPDATE_LAB_PARITY=1 npx vitest run labparity writes them.
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { analyzeFlatness, type CornerShare, type FlatnessOptions } from './index';
import { paramsFor } from '../params';
import { compilePattern } from '../notation';
import { stableJson } from '../graph/json';
import type { Pattern } from '../graph/types';

const dir = fileURLToPath(new URL('../../../../spec/fixtures/extra/flatness/', import.meta.url));
const update = process.env.UPDATE_LAB_PARITY === '1';
const r6 = (x: number) => (Number.isFinite(x) ? Math.round(x * 1e6) / 1e6 + 0 : x);

/** files judged also at `corners: 'half'` (their declared corners are in fewer than half their rounds) */
const HALF = new Set(['octagon_corners_third']);

function record(name: string, p: Pattern, corners?: CornerShare, rule?: FlatnessOptions['rule']) {
  const rep = analyzeFlatness(p.graph, paramsFor(p), { ...(corners ? { corners } : {}), ...(rule ? { rule } : {}) });
  return {
    name, ...(corners ? { corners } : {}), ...(rule ? { version: rule } : {}), rule: rep.rule,
    rounds: rep.rounds.map((r) => ({ round: r.round, class: r.class, shape: r.shape, e_min: r6(r.eMin), e_max: r6(r.eMax), e: r6(r.e), rho: r6(r.rho), r: r6(r.r) })),
  };
}

function check(path: string, json: string) {
  if (update) { writeFileSync(path, json); return; }
  expect(existsSync(path), `${path} missing — UPDATE_LAB_PARITY=1`).toBe(true);
  expect(readFileSync(path, 'utf8'), path).toBe(json);
}

describe('lab parity references (spec/fixtures/extra/flatness)', () => {
  const names = readdirSync(dir).filter((f) => f.endsWith('.cro')).map((f) => f.replace(/\.cro$/, '')).sort();
  it('has the cases it is meant to cover', () => {
    expect(names.length).toBeGreaterThanOrEqual(10);
  });
  for (const name of names) {
    it(name, () => {
      const r = compilePattern(readFileSync(dir + `${name}.cro`, 'utf8'));
      expect(r.diagnostics.filter((d) => d.severity === 'error').map((d) => d.message), name).toEqual([]);
      const p = r.pattern!;
      check(dir + `${name}.graph.json`, stableJson(p));
      check(dir + `${name}.flatness.json`, stableJson(record(name, p)));
      if (HALF.has(name)) check(dir + `${name}.half.flatness.json`, stableJson(record(name, p, 'half')));
      check(dir + `${name}.v044.flatness.json`, stableJson(record(name, p, undefined, 'v0.4.4')));
    });
  }
  it('covers crowded rings, polygons (polygon, star, plain, packed) and the half threshold', () => {
    if (update) return;
    const rec = (n: string, half = false) => JSON.parse(readFileSync(dir + `${n}${half ? '.half' : ''}.flatness.json`, 'utf8'));
    expect(rec('fringe_wheel').rounds[0].class).toBe('flat');
    expect(rec('ridged_square').rule).toMatchObject({ shape: 'polygon' });
    expect(rec('lady_star').rounds.every((x: { shape: string }) => x.shape !== 'polygon')).toBe(true);
    expect(rec('octagon_corners_third').rule).toMatchObject({ shape: 'polygon', source: 'declared' });
    expect(rec('octagon_corners_third', true).rule).toMatchObject({ shape: 'circle', source: 'default' });
  });
  it('v0.4.4 goldens: the over-crowded ring ruffles, the crowded points ruffle, the split seam reads as one corner', () => {
    if (update) return;
    const v = (n: string) => JSON.parse(readFileSync(dir + `${n}.v044.flatness.json`, 'utf8'));
    const d = (n: string) => JSON.parse(readFileSync(dir + `${n}.flatness.json`, 'utf8'));
    expect([d('ring_overcrowded').rounds[0].class, v('ring_overcrowded').rounds[0].class]).toEqual(['flat', 'ruffle']);
    expect([d('points_crowded').rounds[1].class, v('points_crowded').rounds[1].class]).toEqual(['flat', 'ruffle']);
    expect(v('granny_split_seam').rounds.every((x: { shape: string }) => x.shape === 'polygon')).toBe(true);
    expect(d('granny_split_seam').rounds[1].shape).toBe('circle');
    expect(v('fringe_wheel').rounds[0].class).toBe('flat');
  });
});
