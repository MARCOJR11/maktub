import { useEffect, useRef } from 'react';
import { mulberry32, clamp } from '../lib/heartMath';

interface AmbientBackdropProps {
  celebrating: boolean;
  reducedMotion: boolean;
}

interface Star {
  x: number;
  y: number;
  r: number;
  baseAlpha: number;
  speed: number;
  phase: number;
  gold: boolean;
}

interface RisingHeart {
  x: number;
  y: number;
  size: number;
  speedY: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  alpha: number;
  color: string;
}

interface RosePetal {
  x: number;
  y: number;
  w: number;
  h: number;
  speedY: number;
  speedX: number;
  rot: number;
  rotSpeed: number;
  swayPhase: number;
  alpha: number;
  color: string;
}

function drawMiniHeart(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.3);
  ctx.bezierCurveTo(x, y, x - s * 0.55, y - s * 0.15, x - s * 0.55, y + s * 0.25);
  ctx.bezierCurveTo(x - s * 0.55, y + s * 0.62, x, y + s * 0.85, x, y + s);
  ctx.bezierCurveTo(x, y + s * 0.85, x + s * 0.55, y + s * 0.62, x + s * 0.55, y + s * 0.25);
  ctx.bezierCurveTo(x + s * 0.55, y - s * 0.15, x, y, x, y + s * 0.3);
  ctx.closePath();
  ctx.fill();
}

export function AmbientBackdrop({ celebrating, reducedMotion }: AmbientBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const celebRef = useRef(celebrating);
  const reducedRef = useRef(reducedMotion);

  useEffect(() => {
    celebRef.current = celebrating;
  }, [celebrating]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rand = mulberry32(1314520);
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const starCount = width < 600 ? 75 : 130;
    const stars: Star[] = Array.from({ length: starCount }, () => ({
      x: rand() * width,
      y: rand() * height,
      r: 0.55 + rand() * 1.45,
      baseAlpha: 0.2 + rand() * 0.65,
      speed: 0.7 + rand() * 1.8,
      phase: rand() * Math.PI * 2,
      gold: rand() < 0.26,
    }));

    const heartCount = width < 600 ? 12 : 20;
    const heartColors = ['#E11D48', '#F472B6', '#FB7185', '#F5C563'];
    const risingHearts: RisingHeart[] = Array.from({ length: heartCount }, () => ({
      x: rand() * width,
      y: rand() * height,
      size: 6 + rand() * 9,
      speedY: 12 + rand() * 20,
      swayAmp: 12 + rand() * 24,
      swayFreq: 0.5 + rand() * 0.8,
      phase: rand() * Math.PI * 2,
      alpha: 0.09 + rand() * 0.16,
      color: heartColors[Math.floor(rand() * heartColors.length)],
    }));

    const petalCount = width < 600 ? 28 : 52;
    const petalColors = ['#E11D48', '#BE123C', '#F43F5E', '#FB7185', '#FDA4AF'];
    const petals: RosePetal[] = Array.from({ length: petalCount }, () => ({
      x: rand() * width,
      y: -rand() * height * 1.2 - 30,
      w: 7 + rand() * 9,
      h: 11 + rand() * 12,
      speedY: 42 + rand() * 58,
      speedX: (rand() - 0.5) * 28,
      rot: rand() * Math.PI * 2,
      rotSpeed: (rand() - 0.5) * 2.4,
      swayPhase: rand() * Math.PI * 2,
      alpha: 0.62 + rand() * 0.34,
      color: petalColors[Math.floor(rand() * petalColors.length)],
    }));

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const draw = (now: number) => {
      const dt = clamp((now - lastTime) / 1000, 0, 0.05);
      lastTime = now;
      elapsed += dt;

      ctx.clearRect(0, 0, width, height);

      // 1. Twinkling stars
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        const twinkle = reducedRef.current
          ? 0.85
          : 0.45 + 0.55 * Math.sin(elapsed * s.speed + s.phase);
        const a = s.baseAlpha * twinkle;
        ctx.fillStyle = s.gold
          ? `rgba(245, 209, 128, ${a.toFixed(3)})`
          : `rgba(255, 240, 246, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Slowly rising tiny translucent hearts
      for (let i = 0; i < risingHearts.length; i++) {
        const h = risingHearts[i];
        if (!reducedRef.current) {
          h.y -= h.speedY * dt;
          if (h.y < -28) {
            h.y = height + 24;
            h.x = ((i + 0.5) / risingHearts.length + (rand() - 0.5) * 0.14) * width;
          }
        }
        const swayX = reducedRef.current
          ? 0
          : Math.sin(elapsed * h.swayFreq + h.phase) * h.swayAmp;
        ctx.save();
        ctx.globalAlpha = h.alpha;
        ctx.fillStyle = h.color;
        drawMiniHeart(ctx, clamp(h.x + swayX, 10, width - 10), h.y, h.size);
        ctx.restore();
      }

      // 3. Falling rose petals during final celebration
      if (celebRef.current && !reducedRef.current) {
        for (let i = 0; i < petals.length; i++) {
          const p = petals[i];
          p.y += p.speedY * dt;
          p.x += (p.speedX + Math.sin(elapsed * 1.4 + p.swayPhase) * 26) * dt;
          p.rot += p.rotSpeed * dt;

          if (p.y > height + 36) {
            p.y = -30 - rand() * 80;
            p.x = rand() * width;
          }
          if (p.x < -30) p.x = width + 24;
          if (p.x > width + 30) p.x = -24;

          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(0, -p.h * 0.55);
          ctx.bezierCurveTo(p.w * 0.72, -p.h * 0.4, p.w * 0.65, p.h * 0.42, 0, p.h * 0.58);
          ctx.bezierCurveTo(-p.w * 0.65, p.h * 0.42, -p.w * 0.72, -p.h * 0.4, 0, -p.h * 0.55);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      if (!reducedRef.current) {
        rafId = requestAnimationFrame(draw);
      }
    };

    rafId = requestAnimationFrame(draw);
    window.addEventListener('resize', resize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      <div className="nebula-layer absolute inset-0" />
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}
