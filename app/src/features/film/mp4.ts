// A tiny MP4 writer: one video track of ready-made H.264 or VP9 frames, one after the other, the index before the pictures so that a
// phone or a messenger can begin to play at once. Boxes after ISO/IEC 14496-12 and -15, and the VP9 binding of the WebM project.
export interface Frame { data: Uint8Array; /** microseconds */ at: number; key: boolean }
export interface Track { codec: 'avc1' | 'vp09'; /** H.264: the decoder's record (avcC) as the encoder gives it */ record?: Uint8Array; /** the full codec text, e.g. vp09.00.40.08 */ text: string; width: number; height: number; fps: number; /** as the encoder says the colours are written */ colour?: VideoColorSpaceInit | null }

type Part = Uint8Array | number[] | string;
const u16 = (v: number) => [(v >> 8) & 255, v & 255], u32 = (v: number) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
function join(parts: readonly Part[]): Uint8Array {
  const all = parts.map((p) => (typeof p === 'string' ? Uint8Array.from(p, (c) => c.charCodeAt(0)) : p instanceof Uint8Array ? p : Uint8Array.from(p)));
  const out = new Uint8Array(all.reduce((s, a) => s + a.length, 0));
  let o = 0;
  for (const a of all) { out.set(a, o); o += a.length; }
  return out;
}
const box = (name: string, ...parts: Part[]) => { const b = join(parts); return join([u32(b.length + 8), name, b]); };
const full = (name: string, version: number, flags: number, ...parts: Part[]) => box(name, [version, (flags >> 16) & 255, (flags >> 8) & 255, flags & 255], ...parts);
const zeros = (n: number) => new Uint8Array(n);
const MATRIX = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].flatMap(u32);

const PRIMARIES: Record<string, number> = { bt709: 1, bt470bg: 5, smpte170m: 6, bt2020: 9, smpte432: 12 };
const TRANSFER: Record<string, number> = { bt709: 1, smpte170m: 6, linear: 8, 'iec61966-2-1': 13, pq: 16, hlg: 18 };
const SPACE: Record<string, number> = { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6, 'bt2020-ncl': 9 };

/** The parts of the file, to be put into a Blob (the frames are not copied). */
export function mp4(t: Track, frames: readonly Frame[]): Uint8Array[] {
  const per = 1000, scale = per * t.fps, n = frames.length, long = n * per;
  const size = frames.reduce((s, f) => s + f.data.length, 0);
  const c = t.colour, colr = c?.primaries && c.transfer && c.matrix && PRIMARIES[c.primaries] && TRANSFER[c.transfer] && SPACE[c.matrix] !== undefined
    ? box('colr', 'nclx', u16(PRIMARIES[c.primaries]), u16(TRANSFER[c.transfer]), u16(SPACE[c.matrix]), [c.fullRange ? 128 : 0]) : zeros(0);
  let config: Uint8Array;
  if (t.codec === 'avc1') config = box('avcC', t.record ?? zeros(0));
  else {
    const [, profile = '0', level = '40', depth = '8'] = t.text.split('.');
    config = full('vpcC', 1, 0, [Number(profile), Number(level), (Number(depth) << 4) | (1 << 1) | (c?.fullRange ? 1 : 0), PRIMARIES[c?.primaries ?? ''] ?? 2, TRANSFER[c?.transfer ?? ''] ?? 2, SPACE[c?.matrix ?? ''] ?? 2, 0, 0]);
  }
  const entry = box(t.codec, zeros(6), u16(1), zeros(16), u16(t.width), u16(t.height), u32(0x480000), u32(0x480000), u32(0), u16(1), zeros(32), u16(24), [255, 255], config, colr);
  // the frames come in the order they are decoded; an encoder that looks ahead shows them in another one
  const shown = frames.map((f) => Math.round((f.at * t.fps) / 1e6)), moved = shown.some((v, k) => v !== k);
  const ctts = moved ? [full('ctts', 1, 0, u32(n), join(shown.flatMap((v, k) => [u32(1), u32((v - k) * per)])))] : [];
  const keys = frames.flatMap((f, k) => (f.key ? [k + 1] : []));
  const ftyp = box('ftyp', 'isom', u32(512), 'isom', 'iso2', t.codec === 'avc1' ? 'avc1' : 'vp09', 'mp41');
  const moov = (start: number) => box('moov',
    full('mvhd', 0, 0, u32(0), u32(0), u32(scale), u32(long), u32(0x10000), u16(0x100), zeros(10), MATRIX, zeros(24), u32(2)),
    box('trak',
      full('tkhd', 0, 3, u32(0), u32(0), u32(1), u32(0), u32(long), zeros(8), u16(0), u16(0), u16(0), u16(0), MATRIX, u32(t.width * 65536), u32(t.height * 65536)),
      box('mdia',
        full('mdhd', 0, 0, u32(0), u32(0), u32(scale), u32(long), u16(0x55c4), u16(0)),
        full('hdlr', 0, 0, u32(0), 'vide', zeros(12), 'Video\0'),
        box('minf', full('vmhd', 0, 1, zeros(8)), box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))),
          box('stbl',
            full('stsd', 0, 0, u32(1), entry),
            full('stts', 0, 0, u32(1), u32(n), u32(per)),
            ...ctts,
            full('stss', 0, 0, u32(keys.length), join(keys.map(u32))),
            full('stsc', 0, 0, u32(1), u32(1), u32(n), u32(1)),
            full('stsz', 0, 0, u32(0), u32(n), join(frames.map((f) => u32(f.data.length)))),
            full('stco', 0, 0, u32(1), u32(start)))))));
  const head = ftyp.length + moov(0).length + 8;
  return [ftyp, moov(head), join([u32(size + 8), 'mdat']), ...frames.map((f) => f.data)];
}
