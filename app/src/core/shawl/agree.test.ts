/** The words, the blocking plan and the pins say the same: every premade design, and some hundred drawn ones. */
import { describe, expect, it } from 'vitest';
import { blockingPlan, planShawl, randomShawl, STYLES, type ShawlPlan } from './index';

/** The number before `cm` that follows (or is followed by) some words, in a text. */
const find = (re: RegExp, t: string, what: string): string => { const m = re.exec(t); if (!m) throw new Error(`no ${what}`); return m[1]; };

function agree(p: ShawlPlan, who: string): void {
  const text = p.text, svg = blockingPlan(p), { shape } = p.design, T = p.pins.targets, scale = p.size.span / (p.layout.qx[p.layout.ends[p.rows - 1][1]] - p.layout.qx[p.layout.ends[p.rows - 1][0]]);
  expect(svg, who).not.toMatch(/NaN|Infinity/);
  // width and depth: in the head, in the steps, in the drawing
  const width = find(/, about (\d+) cm from tip to tip/, text, 'width'), deep = find(/cm from tip to tip and (\d+) cm deep/, text, 'depth');
  expect(find(/>(\d+) cm from tip to tip</, svg, 'width in the plan'), who).toBe(width);
  expect(find(shape === 'crescent' ? /the tips (\d+) cm apart/ : /Lay it straight, (\d+) cm from tip to tip/, text, 'width in the steps'), who).toBe(width);
  expect(find(/(\d+) cm straight down from the middle/, text, 'depth in the steps'), who).toBe(deep);
  expect(svg, who).toContain(`>${deep} cm<`);
  // pins: as many circles as the plan says, and as many points as the steps have
  const said = find(/>(\d+) pins:/, svg, 'pins'), points = find(p.pins.pointed ? /, (\d+) points</ : /, (\d+) along the edge</, svg, 'points');
  expect(svg.match(/<circle /g), who).toHaveLength(Number(said));
  expect(Number(said), who).toBe(p.pins.points);
  expect(Number(points), who).toBe(p.pins.points - 2 - (shape === 'triangle' ? 1 : 0));
  if (p.pins.pointed) expect(find(/each of the (\d+) points/, text, 'points in the steps'), who).toBe(points);
  // from pin to pin: the same words, to the nearest half centimetre of what most neighbours have
  const apart = find(p.pins.pointed ? /lower edge, about ([\d.]+) cm apart/ : /lower edge every ([\d.]+) cm/, text, 'distance'), gaps = Array.from({ length: p.pins.points - 1 }, (_, k) => scale * Math.hypot(T[2 * k + 2] - T[2 * k], T[2 * k + 3] - T[2 * k + 1]));
  expect(svg, who).toContain(`>${apart} cm<`);
  if (p.pins.pointed) expect(gaps.filter((x) => Math.abs(x - Number(apart)) <= 0.3).length, who).toBeGreaterThan(0.6 * gaps.length);
  // a crescent's tips and its neck; the others have neither
  if (shape === 'crescent') {
    expect(svg, who).toContain(`>${find(/and (\d+) cm higher than the middle of the neck/, text, 'tips')} cm<`);
    const words = /the middle stands (\d+) cm above the lowest places/.exec(text), plan = /middle of the neck (\d+) cm above its lowest places/.exec(svg);
    expect(words?.[1], who).toBe(plan?.[1]);
    // … and it is so in the drawing the view starts from
    const y = p.layout.ends.map(([a, b]) => 0.5 * (p.layout.qy[a] + p.layout.qy[b]));
    expect(Math.abs((y[0] - Math.min(...y)) * scale - p.size.neck), who).toBeLessThan(0.01);
    expect(Math.abs((y[y.length - 1] - y[0]) * scale - p.size.rise), who).toBeLessThan(0.01);
  } else expect(text, who).not.toMatch(/higher than|lowest places/);
}

describe('words, plan and pins agree', () => {
  it('in every premade design', () => { for (const d of STYLES) agree(planShawl(d), d.title); }, 120_000);
  // (small ones, so that there can be many: the same words and the same drawing are made for all sizes)
  for (let part = 0; part < 4; part++) it(`in surprises ${60 * part + 1} to ${60 * part + 60}`, () => {
    for (let seed = 60 * part + 1; seed <= 60 * part + 60; seed++) agree(randomShawl(seed, { yarn: 'worsted', cm: 70 + (seed % 5) * 5 }), `seed ${seed}`);
  }, 240_000);
});
