import { mulberry32 } from './heartMath';

/**
 * Renders the requested name (e.g. "MAFTUNA") onto an offscreen canvas
 * and samples 3D particle target coordinates so the heart can morph smoothly
 * into luminous lettering and back again.
 */
export function sampleTextPositions(
  text: string,
  count: number,
  worldWidth = 4.6
): Float32Array {
  const positions = new Float32Array(count * 3);
  if (typeof document === 'undefined') {
    return positions;
  }

  const canvas = document.createElement('canvas');
  const cw = 900;
  const ch = 260;
  canvas.width = cw;
  canvas.height = ch;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return positions;

  ctx.clearRect(0, 0, cw, ch);
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 154px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(text, cw / 2, ch / 2 + 6);

  const img = ctx.getImageData(0, 0, cw, ch).data;
  const litPixels: Array<[number, number]> = [];
  const step = 2;

  for (let y = 0; y < ch; y += step) {
    for (let x = 0; x < cw; x += step) {
      const alpha = img[(y * cw + x) * 4 + 3];
      if (alpha > 125) {
        litPixels.push([x, y]);
      }
    }
  }

  const rand = mulberry32(99173);
  if (litPixels.length === 0) {
    return positions;
  }

  const worldHeight = worldWidth * (ch / cw);

  for (let i = 0; i < count; i++) {
    const pick = litPixels[Math.floor(rand() * litPixels.length)];
    const px = pick[0] + (rand() - 0.5) * 2.2;
    const py = pick[1] + (rand() - 0.5) * 2.2;

    positions[i * 3] = (px / cw - 0.5) * worldWidth;
    positions[i * 3 + 1] = (0.5 - py / ch) * worldHeight;
    positions[i * 3 + 2] = (rand() - 0.5) * 0.24;
  }

  return positions;
}
