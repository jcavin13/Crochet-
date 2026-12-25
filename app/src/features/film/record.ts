// Makes the film on the device: picture by picture through the browser's own video encoder (WebCodecs), so that it runs evenly however
// slow the device is; where there is none, by filming the canvas while it plays (MediaRecorder); where there is neither, not at all.
import { mp4, type Frame } from './mp4';

export interface FilmPlan {
  width: number; height: number; fps: number; seconds: number;
  /** paints the picture for a moment on `canvas` */
  paint(t: number): void;
  canvas: HTMLCanvasElement;
  progress(part: number): void;
  signal: AbortSignal;
}
export interface Film { blob: Blob; type: 'mp4' | 'webm'; seconds: number; /** frame by frame: every picture is there */ steady: boolean }

/** No film is larger than about this (bytes). */
export const MOST = 13e6;
const rate = (p: FilmPlan) => Math.round(Math.min(p.width * p.height > 1.5e6 ? 6.5e6 : 5e6, (MOST * 8) / p.seconds));

/** H.264 first, for every phone and messenger plays it; the widest profile first. */
const CODECS = ['avc1.640028', 'avc1.4D0028', 'avc1.42E028', 'vp09.00.40.08'];

export async function chooseCodec(width: number, height: number, fps: number, bitrate: number): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return null;
  for (const codec of CODECS) {
    const config: VideoEncoderConfig = { codec, width, height, bitrate, framerate: fps, latencyMode: 'quality', ...(codec.startsWith('avc1') ? { avc: { format: 'avc' } } : {}) };
    try { if ((await VideoEncoder.isConfigSupported(config)).supported) return config; } catch { /* the next one */ }
  }
  return null;
}

const LIVE = ['video/mp4;codecs=avc1.42E028', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
const liveType = () => (typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement === 'undefined' || !HTMLCanvasElement.prototype.captureStream ? undefined : LIVE.find((t) => MediaRecorder.isTypeSupported(t)));

/** Whether this browser can make a film at all, and how. */
export async function filmWay(width = 1080, height = 1080): Promise<'steady' | 'live' | 'none'> {
  return (await chooseCodec(width, height, 30, 4e6)) ? 'steady' : liveType() ? 'live' : 'none';
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** Lets the page answer, also in a tab that is not looked at, where timers are held back. */
const breathe = () => new Promise<void>((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
const stopped = (s: AbortSignal) => { if (s.aborted) throw new DOMException('stopped', 'AbortError'); };

async function steady(p: FilmPlan, config: VideoEncoderConfig): Promise<Film> {
  const frames: Frame[] = [], n = Math.round(p.seconds * p.fps);
  let failed: unknown, record: Uint8Array | undefined, colour: VideoColorSpaceInit | null = null;
  const enc = new VideoEncoder({
    output: (chunk, meta) => {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      frames.push({ data, at: chunk.timestamp, key: chunk.type === 'key' });
      const d = meta?.decoderConfig;
      if (d?.description && !record) record = ArrayBuffer.isView(d.description) ? new Uint8Array(d.description.buffer, d.description.byteOffset, d.description.byteLength).slice() : new Uint8Array(d.description as ArrayBuffer).slice();
      if (d?.colorSpace) colour = d.colorSpace;
    },
    error: (e) => { failed = e; },
  });
  try {
    enc.configure(config);
    for (let k = 0; k < n; k++) {
      stopped(p.signal);
      if (failed) throw failed;
      p.paint(k / p.fps);
      const f = new VideoFrame(p.canvas, { timestamp: Math.round((k * 1e6) / p.fps), duration: Math.round(1e6 / p.fps) });
      enc.encode(f, { keyFrame: k % (2 * p.fps) === 0 });
      f.close();
      p.progress((k + 1) / n);
      await breathe();
      while (enc.encodeQueueSize > 6 && !failed) await wait(4);
    }
    await enc.flush();
    if (failed) throw failed;
  } finally { if (enc.state !== 'closed') enc.close(); }
  const avc = config.codec.startsWith('avc1');
  if (frames.length !== n || (avc && !record)) throw new Error('the encoder left something out');
  const parts = mp4({ codec: avc ? 'avc1' : 'vp09', record, text: config.codec, width: p.width, height: p.height, fps: p.fps, colour }, frames);
  return { blob: new Blob(parts as BlobPart[], { type: 'video/mp4' }), type: 'mp4', seconds: n / p.fps, steady: true };
}

async function live(p: FilmPlan, type: string): Promise<Film> {
  p.paint(0);
  const stream = p.canvas.captureStream(p.fps), rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: rate(p) }), bits: Blob[] = [];
  const done = new Promise<void>((ok, no) => { rec.onstop = () => ok(); rec.onerror = () => no(new Error('the recorder stopped')); });
  rec.ondataavailable = (e) => { if (e.data.size) bits.push(e.data); };
  rec.start(1000);
  const t0 = performance.now();
  try {
    for (;;) {
      stopped(p.signal);
      const t = (performance.now() - t0) / 1000;
      p.paint(Math.min(t, p.seconds)); p.progress(Math.min(1, t / p.seconds));
      if (t >= p.seconds) break;
      await new Promise<void>((r) => requestAnimationFrame(() => r()));
    }
  } finally { if (rec.state !== 'inactive') rec.stop(); stream.getTracks().forEach((t) => t.stop()); }
  await done;
  const mp = type.startsWith('video/mp4');
  return { blob: new Blob(bits, { type: mp ? 'video/mp4' : 'video/webm' }), type: mp ? 'mp4' : 'webm', seconds: p.seconds, steady: false };
}

export async function makeFilm(p: FilmPlan): Promise<Film> {
  const config = await chooseCodec(p.width, p.height, p.fps, rate(p));
  if (config) {
    try { return await steady(p, config); } catch (e) { if ((e as Error)?.name === 'AbortError' || !liveType()) throw e; }
  }
  const type = liveType();
  if (!type) throw new Error('no way to make a film');
  return live(p, type);
}
