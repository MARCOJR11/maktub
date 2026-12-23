import { useEffect, useState } from 'react';
import { COPY } from '../lib/constants';

interface LetterSceneProps {
  active: boolean;
  reducedMotion: boolean;
}

export function LetterScene({ active, reducedMotion }: LetterSceneProps) {
  const fullText = COPY.letterText;
  const [charCount, setCharCount] = useState(reducedMotion ? fullText.length : 0);

  useEffect(() => {
    if (reducedMotion) {
      setCharCount(fullText.length);
      return;
    }
    if (!active) return;
    if (charCount >= fullText.length) return;

    const timer = window.setInterval(() => {
      setCharCount((prev) => {
        if (prev >= fullText.length) {
          window.clearInterval(timer);
          return prev;
        }
        return prev + 1;
      });
    }, 34);

    return () => window.clearInterval(timer);
  }, [active, reducedMotion, fullText.length, charCount]);

  const isTyping = charCount < fullText.length;

  return (
    <section
      id="scene-letter"
      data-scene="letter"
      aria-label="Sevgi maktubi"
      className="relative z-20 flex min-h-[100svh] w-full flex-col items-center justify-center px-5 py-16"
    >
      <article
        onClick={() => {
          if (isTyping) setCharCount(fullText.length);
        }}
        className="relative w-full max-w-[540px] cursor-pointer rounded-[22px] border border-[#F5C563]/22 px-7 py-10 sm:px-11 sm:py-12"
        style={{
          background:
            'linear-gradient(160deg, rgba(28, 13, 28, 0.86) 0%, rgba(15, 8, 18, 0.90) 100%)',
          boxShadow:
            '0 24px 64px rgba(0, 0, 0, 0.56), 0 0 40px rgba(225, 29, 72, 0.12)',
        }}
      >
        {/* Minimal gold corner ornaments */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-4 left-4 h-5 w-5 border-t border-l border-[#F5C563]/45"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-4 right-4 h-5 w-5 border-t border-r border-[#F5C563]/45"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-4 left-4 h-5 w-5 border-b border-l border-[#F5C563]/45"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-4 right-4 h-5 w-5 border-b border-r border-[#F5C563]/45"
        />

        <p className="font-romantic mb-6 text-center text-[15px] italic tracking-[0.06em] text-[#F5C563]/85">
          Senga yuragimdan
        </p>

        {/* Screen-reader full text for accessibility while typing */}
        <span className="sr-only">{fullText}</span>

        <p
          aria-hidden="true"
          className="font-romantic min-h-[218px] text-[24px] leading-[1.62] font-normal text-[#FFF2F6] sm:min-h-[168px] sm:text-[28px]"
        >
          {fullText.slice(0, charCount)}
          {isTyping && (
            <span className="animate-caret ml-1 inline-block h-[1.05em] w-[2px] translate-y-[0.12em] bg-[#F5C563]" />
          )}
        </p>

        <div className="mt-8 flex items-center justify-end gap-3">
          <span className="h-[1px] w-10 bg-[#F5C563]/40" aria-hidden="true" />
          <span className="font-romantic text-xl italic text-[#F5C563]">
            Seni sevuvchi
          </span>
        </div>
      </article>
    </section>
  );
}
