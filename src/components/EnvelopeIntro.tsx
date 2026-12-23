import { useState } from 'react';
import { COPY } from '../lib/constants';

interface EnvelopeIntroProps {
  onOpen: () => void;
}

export function EnvelopeIntro({ onOpen }: EnvelopeIntroProps) {
  const [opening, setOpening] = useState(false);

  const handleOpen = () => {
    if (opening) return;
    setOpening(true);
    window.setTimeout(() => {
      onOpen();
    }, 880);
  };

  return (
    <section
      id="scene-intro"
      data-scene="intro"
      aria-label="Kirish sahnasi"
      className={`fixed inset-0 z-40 flex flex-col items-center justify-center px-6 transition-all duration-700 ${
        opening ? 'pointer-events-none opacity-0 scale-105' : 'opacity-100 scale-100'
      }`}
    >
      {/* Subtle warm radial glow behind the envelope */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute h-[320px] w-[320px] rounded-full sm:h-[400px] sm:w-[400px]"
        style={{
          background:
            'radial-gradient(circle, rgba(225,29,72,0.22) 0%, rgba(245,197,99,0.10) 38%, rgba(9,6,11,0) 72%)',
        }}
      />

      <div className="relative z-10 flex w-full max-w-[340px] flex-col items-center text-center">
        {/* Interactive Wax-Sealed Envelope Button */}
        <button
          type="button"
          onClick={handleOpen}
          aria-label="Maktubni ochish"
          className="envelope-perspective group relative mb-9 flex h-[176px] w-[264px] cursor-pointer items-center justify-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C563]/70 focus-visible:ring-offset-4 focus-visible:ring-offset-[#09060B] sm:h-[196px] sm:w-[296px]"
        >
          {/* Envelope outer shadow + body */}
          <div
            className="relative h-full w-full overflow-hidden rounded-xl border border-[#F5C563]/28 transition-transform duration-500 group-hover:scale-[1.025] group-active:scale-[0.98]"
            style={{
              background: 'linear-gradient(155deg, #241222 0%, #160A17 55%, #1E0D1D 100%)',
              boxShadow:
                '0 22px 54px rgba(0,0,0,0.72), 0 0 38px rgba(225,29,72,0.22), inset 0 1px 0 rgba(255,228,175,0.22)',
            }}
          >
            {/* Letter slip rising slightly on open */}
            <div
              className={`envelope-letter-slip absolute inset-x-4 top-3 bottom-3 rounded-lg border border-[#F5C563]/35 opacity-80 ${
                opening ? 'is-open' : ''
              }`}
              style={{
                background: 'linear-gradient(180deg, #FDF1E4 0%, #F2DFCF 100%)',
              }}
            >
              <div className="flex h-full flex-col items-center justify-start pt-5">
                <span className="font-romantic text-xl italic text-[#7A183B]">
                  Maftuna
                </span>
                <span className="mt-2 h-[1px] w-16 bg-[#C99736]/55" />
                <span className="mt-2 h-[1px] w-10 bg-[#C99736]/35" />
              </div>
            </div>

            {/* Bottom & side envelope folds (clean SVG for razor-sharp diagonals) */}
            <svg
              viewBox="0 0 296 196"
              fill="none"
              className="pointer-events-none absolute inset-0 h-full w-full"
              aria-hidden="true"
            >
              <path d="M0 0L148 112L0 196V0Z" fill="url(#leftFold)" />
              <path d="M296 0L148 112L296 196V0Z" fill="url(#rightFold)" />
              <path d="M0 196L148 96L296 196H0Z" fill="url(#bottomFold)" />
              <path
                d="M0 196L148 96L296 196"
                stroke="rgba(245,197,99,0.24)"
                strokeWidth="1"
              />
              <defs>
                <linearGradient id="leftFold" x1="0" y1="0" x2="148" y2="196" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#261325" />
                  <stop offset="1" stopColor="#170A18" />
                </linearGradient>
                <linearGradient id="rightFold" x1="296" y1="0" x2="148" y2="196" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#2A1529" />
                  <stop offset="1" stopColor="#160917" />
                </linearGradient>
                <linearGradient id="bottomFold" x1="148" y1="96" x2="148" y2="196" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#2F172D" />
                  <stop offset="1" stopColor="#1A0B1B" />
                </linearGradient>
              </defs>
            </svg>
          </div>

          {/* Top Flap (opens with 3D perspective) */}
          <div
            className={`envelope-flap pointer-events-none absolute inset-x-0 top-0 h-[112px] ${
              opening ? 'is-open' : ''
            }`}
          >
            <svg viewBox="0 0 296 112" fill="none" className="h-full w-full" aria-hidden="true">
              <path d="M0 0H296L148 110L0 0Z" fill="url(#topFlap)" />
              <path
                d="M2 1L148 109L294 1"
                stroke="rgba(245,197,99,0.34)"
                strokeWidth="1.2"
              />
              <defs>
                <linearGradient id="topFlap" x1="148" y1="0" x2="148" y2="112" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#3B1A33" />
                  <stop offset="1" stopColor="#220E20" />
                </linearGradient>
              </defs>
            </svg>
          </div>

          {/* Crimson & Gold Wax Seal */}
          <div
            className={`pointer-events-none absolute top-[54%] left-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-[#F5C563]/75 transition-all duration-500 ${
              opening ? 'scale-125 opacity-0' : 'scale-100 opacity-100 group-hover:scale-105'
            }`}
            style={{
              background:
                'radial-gradient(circle at 35% 30%, #F43F5E 0%, #BE123C 58%, #6D0C2A 100%)',
              boxShadow:
                '0 8px 22px rgba(0,0,0,0.6), 0 0 24px rgba(225,29,72,0.5), inset 0 1px 2px rgba(255,228,175,0.55)',
            }}
          >
            <span className="font-romantic text-2xl font-semibold tracking-wide text-[#FFE9B8]">
              M
            </span>
          </div>
        </button>

        {/* Required Intro Copy */}
        <h1 className="font-romantic text-glow-rose text-[30px] leading-[1.2] font-medium tracking-[0.01em] text-[#FFF1F5] text-balance sm:text-[36px]">
          {COPY.introHeadline}
        </h1>

        <button
          type="button"
          onClick={handleOpen}
          className="mt-6 cursor-pointer border-b border-[#F5C563]/45 pb-1 text-sm font-medium tracking-[0.06em] text-[#F5C563] transition-colors duration-200 hover:border-[#FFE5A3] hover:text-[#FFE5A3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C563]/70"
        >
          {COPY.introHint}
        </button>
      </div>
    </section>
  );
}
