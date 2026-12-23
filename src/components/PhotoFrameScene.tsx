import { COPY, PHOTO_SRC, type PhotoPhase } from '../lib/constants';

interface PhotoFrameSceneProps {
  photoPhase: PhotoPhase;
  overlayAlpha: number;
  frameWidth: number;
  frameHeight: number;
  reducedMotion: boolean;
  onReplay: () => void;
}

const SPARKLES = [
  { top: '-10px', left: '12%', dur: '2.9s', delay: '0.1s', size: 6 },
  { top: '8%', right: '-11px', dur: '3.4s', delay: '0.7s', size: 7 },
  { bottom: '14%', left: '-12px', dur: '2.7s', delay: '1.2s', size: 5 },
  { bottom: '-10px', right: '16%', dur: '3.2s', delay: '0.4s', size: 6 },
  { top: '-8px', right: '28%', dur: '2.5s', delay: '1.6s', size: 4 },
];

export function PhotoFrameScene({
  photoPhase,
  overlayAlpha,
  frameWidth,
  frameHeight,
  reducedMotion,
  onReplay,
}: PhotoFrameSceneProps) {
  const isRevealed = photoPhase === 'revealed' && overlayAlpha > 0.08;
  const frameOpacity = photoPhase === 'revealed' ? Math.min(1, overlayAlpha) : 0;

  return (
    <section
      id="scene-photo"
      data-scene="photo"
      data-photo-phase={photoPhase}
      aria-label="Mening eng go‘zal manzaram"
      className="relative z-20 flex min-h-[100svh] w-full flex-col items-center justify-center px-5 py-14"
    >
      {/* Frame Slot matching exact natural aspect ratio & ParticleStage world projection */}
      <div
        className={`relative flex items-center justify-center ${
          isRevealed && !reducedMotion ? 'animate-frame-sway' : ''
        }`}
        style={{
          width: `${frameWidth}px`,
          height: `${frameHeight}px`,
          marginTop: '-28px',
        }}
      >
        {/* Warm aura behind golden frame */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-8 rounded-[32px] transition-opacity duration-1000"
          style={{
            opacity: frameOpacity * 0.85,
            background:
              'radial-gradient(ellipse at center, rgba(245,197,99,0.28) 0%, rgba(225,29,72,0.16) 45%, rgba(9,6,11,0) 72%)',
          }}
        />

        {/* Twinkling golden sparkles around the frame */}
        {SPARKLES.map((s, idx) => (
          <span
            key={idx}
            aria-hidden="true"
            className="animate-sparkle pointer-events-none absolute rounded-full bg-[#FFE8B3]"
            style={{
              top: s.top,
              right: s.right,
              bottom: s.bottom,
              left: s.left,
              width: `${s.size}px`,
              height: `${s.size}px`,
              opacity: frameOpacity,
              boxShadow: '0 0 12px 2px rgba(245,197,99,0.85)',
              ['--sparkle-dur' as string]: s.dur,
              ['--sparkle-delay' as string]: s.delay,
            }}
          />
        ))}

        {/* Clickable Portrait Button (replays scatter -> heart -> photo!) */}
        <button
          type="button"
          onClick={onReplay}
          aria-label="Rasmni zarrachalarga sochib qaytadan ko‘rish"
          className="golden-frame-outer group relative h-full w-full cursor-pointer overflow-hidden rounded-[22px] p-[6px] transition-opacity duration-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C563] focus-visible:ring-offset-4 focus-visible:ring-offset-[#09060B]"
          style={{
            opacity: frameOpacity,
          }}
        >
          <div className="golden-frame-inner relative h-full w-full overflow-hidden rounded-[16px]">
            <img
              src={PHOTO_SRC}
              alt="Maftuna portreti — mening eng go‘zal manzaram"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-center transition-transform duration-700 group-hover:scale-[1.02]"
            />

            {/* Soft vignette inside glass bezel */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(ellipse at center, rgba(0,0,0,0) 62%, rgba(9,6,11,0.34) 100%)',
              }}
            />

            {/* Subtle traveling gold shimmer glint */}
            <div
              aria-hidden="true"
              className="gold-shimmer-bar pointer-events-none absolute inset-y-0 w-1/3"
              style={{
                background:
                  'linear-gradient(90deg, rgba(255,240,196,0) 0%, rgba(255,240,196,0.32) 50%, rgba(255,240,196,0) 100%)',
              }}
            />
          </div>
        </button>
      </div>

      {/* Caption & discreet replay hint */}
      <div
        className={`mt-7 flex flex-col items-center text-center transition-all duration-700 ${
          isRevealed ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'
        }`}
      >
        <h2 className="font-romantic text-glow-gold text-[28px] leading-snug font-medium text-[#FFECC1] text-balance sm:text-[34px]">
          {COPY.photoCaption}
        </h2>
        <button
          type="button"
          onClick={onReplay}
          className="mt-2 cursor-pointer text-xs tracking-[0.04em] text-[#F9D6E2]/65 transition-colors hover:text-[#FFECC1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C563]/60"
        >
          {COPY.photoReplayHint}
        </button>
      </div>
    </section>
  );
}
