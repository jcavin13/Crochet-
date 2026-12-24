/**
 * The loop the solver spends most of its time in, in WebAssembly: `d += c·u` and then `w·d`, over lists of some thousand numbers, forty times a
 * step. It takes two numbers at a time but adds the products one after the other, in the order of the list, as the plain loop does. So the result is
 * the same to the last bit (the numbers are IEEE doubles in both), in about half the time (0.19 instead of 0.38 ms a step of 2500 stitches in
 * Chromium 158). Where there is no WebAssembly with SIMD (Safari before 16.4), the solver goes on with its own loop.
 *
 *   (module (import "m" "m" (memory 1))
 *     (func (export "p") (param $d i32) (param $u i32) (param $w i32) (param $end i32) (param $c f64) (result f64)
 *       (local $sum f64) (local $cc v128) (local $v v128) (local $q v128)
 *       (local.set $cc (f64x2.splat (local.get $c)))
 *       (loop
 *         (v128.store (local.get $d) (local.tee $v (f64x2.add (v128.load (local.get $d)) (f64x2.mul (v128.load (local.get $u)) (local.get $cc)))))
 *         (local.set $q (f64x2.mul (v128.load (local.get $w)) (local.get $v)))
 *         (local.set $sum (f64.add (f64.add (local.get $sum) (f64x2.extract_lane 0 (local.get $q))) (f64x2.extract_lane 1 (local.get $q))))
 *         … $u, $w and $d go on by 16 bytes …
 *         (br_if 0 (i32.lt_u (local.get $d) (local.get $end))))
 *       (local.get $sum)))
 */
const CODE = 'AGFzbQEAAAABCgFgBX9/f398AXwCCAEBbQFtAgABAwIBAAcFAQFwAAAKZAFiAgF8A3sgBP0UIQYDQCAAIAD9AAMAIAH9AAMAIAb98gH98AEiB/0LAwAgBSAC/QADACAH/fIBIgj9IQCgIAj9IQGgIQUgAUEQaiEBIAJBEGohAiAAQRBqIgAgA0kNAAsgBQs=';

/** Lists of `n` numbers that the fast loop can reach. */
export interface Vectors {
  make(): Float64Array;
  /** d += c·u, then w·d, summed in the order of the list. All three from `make`. */
  pass(d: Float64Array, u: Float64Array, w: Float64Array, c: number): number;
  /** Lets go of the memory: none of the lists may be used after this. */
  free(): void;
}

const PAGE = 65536;
type Works = { memory: WebAssembly.Memory; p: (d: number, u: number, w: number, end: number, c: number) => number };
let works: Works | null | undefined, taken = false;
function start(): Works | null {
  try {
    const bytes = Uint8Array.from(atob(CODE), (c) => c.charCodeAt(0));
    if (!WebAssembly.validate(bytes)) return null;
    const memory = new WebAssembly.Memory({ initial: 1 });
    return { memory, p: new WebAssembly.Instance(new WebAssembly.Module(bytes), { m: { m: memory } }).exports.p as Works['p'] };
  } catch { return null; }
}

/**
 * Room for up to `count` lists of `n` numbers, or null: no WebAssembly here, or the room is taken. There is one room only, used by one solver after the
 * other: memory once taken by WebAssembly is not given back, and phones have little.
 */
export function vectors(n: number, count: number): Vectors | null {
  if (taken || !n) return null;
  if (works === undefined) works = start();
  if (!works) return null;
  // (an even number of places in each; one too many stays 0 and adds nothing)
  const { memory, p } = works, places = n + (n & 1), size = 8 * places, need = Math.ceil((size * count) / PAGE) - memory.buffer.byteLength / PAGE;
  if (need > 0) { try { memory.grow(need); } catch { return null; } }
  taken = true;
  const buffer = memory.buffer; let made = 0;
  return {
    make: () => { if (made >= count) throw new Error('No room for another list.'); const all = new Float64Array(buffer, size * made++, places); all.fill(0); return all.subarray(0, n); },
    pass: (d, u, w, c) => p(d.byteOffset, u.byteOffset, w.byteOffset, d.byteOffset + size, c),
    free: () => { taken = false; },
  };
}
