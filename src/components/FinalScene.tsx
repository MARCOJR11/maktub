import { COPY } from '../lib/constants';

interface FinalSceneProps {
  celebrating: boolean;
  onAccept: () => void;
}

export function FinalScene({ celebrating, onAccept }: FinalSceneProps) {
  return (
    <section
      id="scene-final"
      data-scene="final"
      data-celebrating={celebrating ? 'true' : 'false'}
      aria-label="Yakuniy savol"
      className="relative z-20 flex min-h-[100svh] w-full flex-col items-center justify-center px-6 py-16 text-center"
    >
      {!celebrating ? (
        <div className="flex w-full max-w-[420px] flex-col items-center transition-all duration-700">
          <h2 className="font-romantic text-glow-rose text-[34px] leading-[1.18] font-medium text-[#FFF2F6] text-balance sm:text-[44px]">
            {COPY.finalQuestion}
          </h2>

          <div className="mt-10 flex w-full max-w-[320px] flex-row items-center justify-center gap-4">
            <button
              type="button"
              onClick={onAccept}
              className="min-h-[48px] flex-1 cursor-pointer whitespace-nowrap rounded-full border border-[#F5C563]/55 px-6 py-3 text-[15px] font-semibold text-white transition-transform duration-200 hover:scale-[1.04] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C563] focus-visible:ring-offset-4 focus-visible:ring-offset-[#09060B]"
              style={{
                background:
                  'linear-gradient(135deg, #E11D48 0%, #BE123C 100%)',
                boxShadow:
                  '0 10px 30px rgba(225,29,72,0.42), inset 0 1px 0 rgba(255,228,175,0.35)',
              }}
            >
              {COPY.finalYes}
            </button>

            <button
              type="button"
              onClick={onAccept}
              className="min-h-[48px] flex-1 cursor-pointer whitespace-nowrap rounded-full border border-[#F5C563]/75 px-6 py-3 text-[15px] font-semibold text-[#1A0B14] transition-transform duration-200 hover:scale-[1.04] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C563] focus-visible:ring-offset-4 focus-visible:ring-offset-[#09060B]"
              style={{
                background:
                  'linear-gradient(135deg, #FCE3A1 0%, #F5C563 55%, #E0A943 100%)',
                boxShadow:
                  '0 10px 28px rgba(245,197,99,0.32), inset 0 1px 0 rgba(255,255,255,0.65)',
              }}
            >
              {COPY.finalOfCourse}
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-72 flex flex-col items-center sm:mt-80">
          <h2 className="font-romantic text-glow-gold text-[32px] leading-[1.16] font-semibold text-[#FFECC1] text-balance sm:text-[46px]">
            {COPY.celebrationTitle}
          </h2>
          <p className="font-romantic mt-3 text-[19px] italic text-[#F9D6E2]/90 sm:text-[23px]">
            {COPY.celebrationSub}
          </p>
        </div>
      )}
    </section>
  );
}
