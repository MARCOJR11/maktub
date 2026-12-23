import { mulberry32 } from './heartMath';

export interface SampledPhotoData {
  count: number;
  positions: Float32Array; // target x,y,z centered at (0,0,0) in world units
  colors: Float32Array;    // sRGB-to-linear-safe RGB [0..1]
  sizes: Float32Array;     // particle size multiplier
  naturalWidth: number;
  naturalHeight: number;
  worldWidth: number;
  worldHeight: number;
}

/**
 * Loads the uploaded portrait photo and samples pixel-accurate (x, y, r, g, b)
 * particle coordinates matching the photo's exact natural aspect ratio.
 *
 * Uses a high-resolution offscreen canvas and stratifies sampling across the full
 * image with subtle extra clarity in the central face region so Maftuna's features
 * are sharply recognizable at 12,000 (mobile) or 30,000 (desktop) particles.
 */
export function loadAndSamplePhoto(
  src: string,
  targetCount: number,
  worldHeight = 4.3
): Promise<SampledPhotoData> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';

    img.onload = () => {
      try {
        const natW = img.naturalWidth || 1080;
        const natH = img.naturalHeight || 1920;
        const aspect = natW / natH;
        const worldWidth = worldHeight * aspect;

        // Compute sampling grid dimensions that preserve exact aspect ratio
        // and match targetCount seamlessly with crisp pixel coverage.
        const cols = Math.max(40, Math.round(Math.sqrt(targetCount * aspect)));
        const rows = Math.max(40, Math.round(targetCount / cols));

        const off = document.createElement('canvas');
        off.width = cols;
        off.height = rows;
        const ctx = off.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          reject(new Error('Canvas 2D context unavailable'));
          return;
        }

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, cols, rows);
        const imageData = ctx.getImageData(0, 0, cols, rows).data;

        const positions = new Float32Array(targetCount * 3);
        const colors = new Float32Array(targetCount * 3);
        const sizes = new Float32Array(targetCount);
        const rand = mulberry32(20260823);

        const totalCells = cols * rows;
        const stepX = worldWidth / cols;
        const stepY = worldHeight / rows;

        for (let i = 0; i < targetCount; i++) {
          let gx: number;
          let gy: number;

          if (i < totalCells) {
            gx = i % cols;
            gy = Math.floor(i / cols);
          } else {
            // Extra density focused on the portrait upper-center (face & eyes area)
            const bias = rand();
            if (bias < 0.72) {
              const cx = cols * 0.56;
              const cy = rows * 0.44;
              gx = Math.min(cols - 1, Math.max(0, Math.floor(cx + (rand() - 0.5) * cols * 0.56)));
              gy = Math.min(rows - 1, Math.max(0, Math.floor(cy + (rand() - 0.5) * rows * 0.46)));
            } else {
              gx = Math.floor(rand() * cols);
              gy = Math.floor(rand() * rows);
            }
          }

          const idx = (gy * cols + gx) * 4;
          const r = imageData[idx] / 255;
          const g = imageData[idx + 1] / 255;
          const b = imageData[idx + 2] / 255;

          // Subtle sub-pixel jitter eliminates rigid Moiré grid artifacts
          const jitterX = (rand() - 0.5) * stepX * 0.28;
          const jitterY = (rand() - 0.5) * stepY * 0.28;

          const x = (gx + 0.5) / cols * worldWidth - worldWidth * 0.5 + jitterX;
          const y = worldHeight * 0.5 - (gy + 0.5) / rows * worldHeight + jitterY;
          // Gentle depth relief based on luminance gives the portrait subtle living dimension
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          const z = (lum - 0.5) * 0.08;

          positions[i * 3] = x;
          positions[i * 3 + 1] = y;
          positions[i * 3 + 2] = z;

          // Keep true, faithful natural RGB colors (NO additive wash-out!)
          colors[i * 3] = r;
          colors[i * 3 + 1] = g;
          colors[i * 3 + 2] = b;

          // Slightly fuller discs on darker/background regions so portrait reads solidly
          sizes[i] = 0.92 + (1 - lum * 0.25) * 0.26;
        }

        resolve({
          count: targetCount,
          positions,
          colors,
          sizes,
          naturalWidth: natW,
          naturalHeight: natH,
          worldWidth,
          worldHeight,
        });
      } catch (err) {
        reject(err);
      }
    };

    img.onerror = () => reject(new Error(`Failed to load portrait image: ${src}`));
    img.src = src;
  });
}
