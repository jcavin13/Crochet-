/** A picture file as squares: read on the device, made small, and laid on a grid of the size and technique that is open. */
import type { ParamSet } from '@/core/params';
import { imageToRectGrid, imageToRoundGrid, type PixelGrid } from '@/core/pixel';
import { asMosaic } from './mosaicEdit';
import { switchTechniqueWithNotice, updateGridOptions } from './state';

export interface ImageWishes { dither: boolean; despeckle: boolean; maxColors: number; invert: boolean }

/** `current`: the grid at the moment the picture has been read, which can take a while. */
export async function imageOnGrid(file: File, current: () => PixelGrid, params: ParamSet, wish: ImageWishes): Promise<{ grid: PixelGrid; note?: string }> {
  const url = URL.createObjectURL(file);
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode image file'));
    el.src = url;
  }).finally(() => URL.revokeObjectURL(url));

  const scale = Math.min(1, 256 / Math.max(img.naturalWidth, img.naturalHeight, 1));
  const w = Math.max(1, Math.round(img.naturalWidth * scale)), h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable in this browser');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  const rgba = ctx.getImageData(0, 0, w, h).data;

  const cur = current(), mosaic = asMosaic(cur), title = file.name.replace(/\.[^.]+$/, '');
  const wishes = { mode: cur.mode, params, baseStitch: cur.baseStitch, maxColors: mosaic ? 2 : wish.maxColors, dither: wish.dither, despeckle: wish.despeckle, invertFilet: wish.invert, title };
  if (cur.shape === 'round') return { grid: imageToRoundGrid(rgba, w, h, { ...wishes, rings: cur.rings, startSectors: cur.plan[0]?.sectors, leanRemedy: cur.leanRemedy, finishingRound: cur.finishingRound }) };
  const grid = imageToRectGrid(rgba, w, h, { ...wishes, width: cur.width, height: cur.height, c2c: cur.c2c, filetMeshWidth: cur.filetMeshWidth });
  if (!mosaic) return { grid };
  const made = switchTechniqueWithNotice(grid, 'rect-mosaic', params);
  return mosaic.fringe ? { ...made, grid: updateGridOptions(made.grid, params, { fringe: true }) } : made;
}
