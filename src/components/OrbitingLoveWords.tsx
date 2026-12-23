import { useEffect, useRef } from 'react';
import { LOVE_PHRASES } from '../lib/constants';
import { computeOrbitPlacements } from '../lib/heartMath';

interface OrbitingLoveWordsProps {
  visible: boolean;
  reducedMotion: boolean;
}

export function OrbitingLoveWords({ visible, reducedMotion }: OrbitingLoveWordsProps) {
  const itemRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const visibleRef = useRef(visible);
  const reducedRef = useRef(reducedMotion);

  useEffect(() => {
    visibleRef.current = visible;
  }, [visible]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    let rafId = 0;
    let angle = 0.25;
    let lastTime = performance.now();

    const update = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (!reducedRef.current && visibleRef.current) {
        angle += dt * 0.21;
      }

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const placements = computeOrbitPlacements(LOVE_PHRASES.length, angle, vw, vh);

      for (let i = 0; i < placements.length; i++) {
        const el = itemRefs.current[i];
        if (!el) continue;
        const p = placements[i];
        el.style.transform = `translate3d(calc(-50% + ${p.x.toFixed(1)}px), calc(-50% + ${p.y.toFixed(1)}px), 0) scale(${p.scale.toFixed(3)})`;
        el.style.opacity = visibleRef.current ? p.opacity.toFixed(3) : '0';
        el.style.zIndex = p.z > 0 ? '24' : '14';
      }

      if (!reducedRef.current) {
        rafId = requestAnimationFrame(update);
      }
    };

    rafId = requestAnimationFrame(update);
    const onResize = () => update(performance.now());
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-700 ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      {LOVE_PHRASES.map((phrase, idx) => (
        <span
          key={phrase}
          ref={(el) => {
            itemRefs.current[idx] = el;
          }}
          className="font-romantic absolute top-1/2 left-1/2 whitespace-nowrap text-[13px] font-medium tracking-[0.03em] text-[#F9D6E2] will-change-transform sm:text-[15px]"
          style={{
            textShadow: '0 2px 10px rgba(9,6,11,0.9), 0 0 14px rgba(225,29,72,0.55)',
          }}
        >
          {phrase}
        </span>
      ))}
    </div>
  );
}
