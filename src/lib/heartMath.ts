import type { HeartMorphMode, PhotoPhase } from './constants';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface OrbitPlacement {
  index: number;
  x: number;
  y: number;
  z: number;
  scale: number;
  opacity: number;
  depth: number;
}

/** Deterministic fast PRNG (Mulberry32). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function easeOutCubic(t: number): number {
  const c = clamp(t, 0, 1);
  return 1 - Math.pow(1 - c, 3);
}

export function easeInOutCubic(t: number): number {
  const c = clamp(t, 0, 1);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

export function easeOutQuart(t: number): number {
  const c = clamp(t, 0, 1);
  return 1 - Math.pow(1 - c, 4);
}

export function easeInCubic(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * c;
}

/**
 * Samples a sculpted 3D heart point using the classic parametric heart curve
 * inflated smoothly into a lush 3D volume (thicker in center, tapered at edges).
 */
export function sampleHeartPoint(
  rand: () => number,
  scale = 1,
  shellBias = 0.84
): Vec3 {
  const t = rand() * Math.PI * 2;
  const sinT = Math.sin(t);
  const cosT = Math.cos(t);

  const hx = 16 * sinT * sinT * sinT;
  const hy =
    13 * cosT -
    5 * Math.cos(2 * t) -
    2 * Math.cos(3 * t) -
    Math.cos(4 * t);

  // Strongly bias points toward the crisp heart contour while keeping a velvet inner volume
  const u = rand();
  const r = u < shellBias ? 0.86 + Math.pow(rand(), 0.35) * 0.14 : 0.35 + Math.cbrt(rand()) * 0.54;

  // Compute smooth 3D pillow thickness that tapers sharply at the rim
  const radialFalloff = Math.sqrt(Math.max(0.02, 1 - r * r * 0.90));
  const lobeFactor = 0.68 + 0.32 * Math.sin(t * 2 + Math.PI * 0.5);
  const zMax = 5.4 * radialFalloff * (0.76 + 0.24 * Math.abs(sinT)) * lobeFactor;
  const zSign = rand() < 0.5 ? -1 : 1;
  const zDepth = Math.pow(rand(), 0.58) * zMax * zSign;

  const norm = 0.095 * scale;
  return {
    x: hx * r * norm,
    y: (hy + 1.8) * r * norm,
    z: zDepth * norm,
  };
}

/**
 * Realistic double-beat cardiac envelope (lub-dub + calm rest pause).
 * Cycle length: ~1.35 seconds (~44 bpm slow romantic heartbeat, or ~52 bpm).
 * Returns value in [0, 1].
 */
export function heartbeatPulse(elapsedSeconds: number): number {
  const period = 1.28;
  const p = ((elapsedSeconds % period) + period) % period;

  // Primary "lub" beat around p = 0.14s
  const lub = Math.exp(-Math.pow((p - 0.14) / 0.068, 2));
  // Secondary "dub" beat around p = 0.33s (slightly softer)
  const dub = 0.72 * Math.exp(-Math.pow((p - 0.33) / 0.058, 2));

  return clamp(Math.max(lub, dub), 0, 1);
}

/**
 * Computes expanding light wave radius progress [0..1] triggered on each lub-dub peak.
 */
export function heartbeatWaveProgress(elapsedSeconds: number): number {
  const period = 1.28;
  const p = ((elapsedSeconds % period) + period) % period;
  if (p < 0.12) return 0;
  return clamp((p - 0.12) / 0.96, 0, 1);
}

/**
 * Determines the Scene 2 heart morph phase from seconds elapsed since opening the envelope.
 * - 0.0s .. 3.4s: scattered particles gather into the 3D heart
 * - 3.4s .. 6.2s: beating heart showcase
 * - 6.2s .. 8.1s: morph heart -> "MAFTUNA"
 * - 8.1s .. 11.4s: hold "MAFTUNA"
 * - 11.4s .. 13.3s: morph "MAFTUNA" -> heart
 * - > 13.3s: settled beating heart
 */
export function computeHeartMorphState(secondsSinceOpen: number): {
  mode: HeartMorphMode;
  scatterFactor: number; // 1 = fully scattered, 0 = gathered
  nameFactor: number;    // 0 = heart, 1 = MAFTUNA text
} {
  const t = Math.max(0, secondsSinceOpen);

  if (t < 3.4) {
    const p = easeOutCubic(t / 3.4);
    return { mode: 'gather', scatterFactor: 1 - p, nameFactor: 0 };
  }
  if (t < 6.2) {
    return { mode: 'heart', scatterFactor: 0, nameFactor: 0 };
  }
  if (t < 8.1) {
    const p = easeInOutCubic((t - 6.2) / 1.9);
    return { mode: 'toName', scatterFactor: 0, nameFactor: p };
  }
  if (t < 11.4) {
    return { mode: 'name', scatterFactor: 0, nameFactor: 1 };
  }
  if (t < 13.3) {
    const p = easeInOutCubic((t - 11.4) / 1.9);
    return { mode: 'toHeart', scatterFactor: 0, nameFactor: 1 - p };
  }
  return { mode: 'settled', scatterFactor: 0, nameFactor: 0 };
}

/**
 * Computes Scene 3 heart -> spin -> spiral -> photo -> golden frame timeline.
 * Total animated duration before full reveal: 6.4s (with photo forming over 3.0s!).
 */
export function computePhotoTimeline(secondsInPhoto: number): {
  phase: PhotoPhase;
  spinSpeed: number;
  spinAngleBoost: number;
  spiralFactor: number;     // 0 -> 1 -> 0
  photoFormFactor: number;  // 0 = heart/spiral, 1 = exact photo pixels
  photoOverlayAlpha: number;// 0 = particles only, 1 = crisp photo in gold frame
} {
  const t = Math.max(0, secondsInPhoto);

  // 0.0 -> 2.0s: slow spin accelerating rapidly around vertical axis
  if (t < 2.0) {
    const p = t / 2.0;
    const accel = p * p;
    return {
      phase: 'spinning',
      spinSpeed: lerp(0.8, 9.5, accel),
      spinAngleBoost: 0.8 * t + (9.5 - 0.8) * (t * p * p) / 3,
      spiralFactor: 0,
      photoFormFactor: 0,
      photoOverlayAlpha: 0,
    };
  }

  // 2.0 -> 3.4s: shatter into spiral outward
  if (t < 3.4) {
    const p = easeOutCubic((t - 2.0) / 1.4);
    return {
      phase: 'spiral',
      spinSpeed: lerp(9.5, 4.2, p),
      spinAngleBoost: 7.4 + (t - 2.0) * lerp(9.5, 4.2, p * 0.5),
      spiralFactor: p,
      photoFormFactor: p * 0.12,
      photoOverlayAlpha: 0,
    };
  }

  // 3.4 -> 6.4s: EXACT 3.0s reassembly into the portrait photo!
  if (t < 6.4) {
    const p = easeInOutCubic((t - 3.4) / 3.0);
    return {
      phase: 'forming',
      spinSpeed: lerp(4.2, 0, p),
      spinAngleBoost: 0,
      spiralFactor: 1 - p,
      photoFormFactor: lerp(0.12, 1, p),
      photoOverlayAlpha: 0,
    };
  }

  // 6.4 -> 7.6s: crisp real photo softly fades in over particles and golden frame glows
  if (t < 7.6) {
    const p = easeOutCubic((t - 6.4) / 1.2);
    return {
      phase: 'revealed',
      spinSpeed: 0,
      spinAngleBoost: 0,
      spiralFactor: 0,
      photoFormFactor: 1,
      photoOverlayAlpha: p,
    };
  }

  return {
    phase: 'revealed',
    spinSpeed: 0,
    spinAngleBoost: 0,
    spiralFactor: 0,
    photoFormFactor: 1,
    photoOverlayAlpha: 1,
  };
}

/**
 * Computes a 3D spiral offset for a particle index during the Scene 3 shatter.
 */
export function computeSpiralOffset(
  baseX: number,
  baseY: number,
  baseZ: number,
  randAngle: number,
  randRadius: number,
  spiralAmount: number,
  elapsed: number
): Vec3 {
  const swirl = spiralAmount * (3.6 + randRadius * 2.2) + elapsed * 1.4;
  const baseAngle = Math.atan2(baseZ, baseX) + randAngle * 0.9;
  const angle = baseAngle + swirl;
  const dist = (Math.hypot(baseX, baseZ) * 1.4 + 1.8 + randRadius * 2.8) * spiralAmount;
  const lift = Math.sin(randAngle * 3 + spiralAmount * 4) * (1.2 + randRadius * 1.1) * spiralAmount;

  return {
    x: lerp(baseX, Math.cos(angle) * dist, spiralAmount),
    y: lerp(baseY, baseY * 0.55 + lift, spiralAmount),
    z: lerp(baseZ, Math.sin(angle) * dist, spiralAmount),
  };
}

/**
 * Computes evenly spaced orbiting positions for "Seni sevaman" phrases around the heart.
 * Strictly clamped inside safe viewport margins so no phrase ever clips outside the screen
 * on narrow 360px phones or overlaps its neighbors.
 */
export function computeOrbitPlacements(
  count: number,
  angleOffset: number,
  viewportWidth: number,
  viewportHeight: number
): OrbitPlacement[] {
  const isCompact = viewportWidth < 520;
  // Reserve generous horizontal padding for half a phrase label width so text never clips.
  const labelHalfReserve = isCompact ? 54 : 72;
  const safeHalfWidth = Math.max(80, viewportWidth / 2 - labelHalfReserve);

  const rx = isCompact
    ? Math.min(safeHalfWidth, viewportWidth * 0.35)
    : Math.min(safeHalfWidth, Math.min(365, viewportWidth * 0.28));

  // Tilted elliptical orbit framing the heart vertically without crowding the headline/hint.
  const ry = isCompact
    ? Math.min(176, viewportHeight * 0.24)
    : Math.min(188, viewportHeight * 0.23);

  const placements: OrbitPlacement[] = [];
  for (let i = 0; i < count; i++) {
    const theta = angleOffset + (i / count) * Math.PI * 2;
    const rawX = Math.cos(theta) * rx;
    const rawY = Math.sin(theta) * ry;
    const z = Math.sin(theta); // -1 back, +1 front
    const depth = (z + 1) * 0.5; // 0 back .. 1 front

    const clampedX = clamp(rawX, -safeHalfWidth, safeHalfWidth);
    const scale = lerp(0.82, 1.0, depth);

    const edgeFactor = isCompact ? 1 - Math.pow(Math.abs(rawX) / (rx + 0.001), 4) * 0.08 : 1;
    const opacity = clamp(lerp(0.46, 0.96, depth) * edgeFactor, 0.38, 0.98);

    placements.push({
      index: i,
      x: clampedX,
      y: rawY,
      z,
      scale,
      opacity,
      depth,
    });
  }

  return placements;
}

/**
 * Computes responsive aspect-preserving dimensions for the golden portrait frame
 * so Maftuna's photo is never stretched and fits comfortably inside 360px+ screens.
 */
export function computePortraitFrameSize(
  naturalWidth: number,
  naturalHeight: number,
  viewportWidth: number,
  viewportHeight: number
): { width: number; height: number } {
  const safeAspect =
    naturalWidth > 0 && naturalHeight > 0 ? naturalWidth / naturalHeight : 9 / 16;

  // Frame bezel + caption + breathing space reserve
  const maxWidth = Math.min(viewportWidth - 52, 340);
  const maxHeight = Math.min(viewportHeight * 0.58, 520);

  let width = maxWidth;
  let height = width / safeAspect;

  if (height > maxHeight) {
    height = maxHeight;
    width = height * safeAspect;
  }

  return {
    width: Math.max(180, Math.round(width)),
    height: Math.max(240, Math.round(height)),
  };
}

/**
 * Returns the recommended particle counts per user spec:
 * - Heart: 3,500 on mobile, 12,000 on desktop
 * - Photo: 12,000 on mobile, 30,000 on desktop
 */
export function getParticleCounts(isMobile: boolean): {
  heartCount: number;
  photoCount: number;
} {
  return isMobile
    ? { heartCount: 3500, photoCount: 12000 }
    : { heartCount: 12000, photoCount: 30000 };
}
