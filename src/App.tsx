import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Volume2, VolumeX } from 'lucide-react';
import { AmbientBackdrop } from './components/AmbientBackdrop';
import { EnvelopeIntro } from './components/EnvelopeIntro';
import { FinalScene } from './components/FinalScene';
import { LetterScene } from './components/LetterScene';
import { OrbitingLoveWords } from './components/OrbitingLoveWords';
import { ParticleStage } from './components/ParticleStage';
import { PhotoFrameScene } from './components/PhotoFrameScene';
import { loveAudio } from './lib/audio';
import { COPY, type PhotoPhase, type SceneId } from './lib/constants';
import { computePortraitFrameSize } from './lib/heartMath';

export default function App() {
  const autoStart = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);

  const [opened, setOpened] = useState(autoStart);
  const [activeScene, setActiveScene] = useState<SceneId>(autoStart ? 'heart' : 'intro');
  const [muted, setMuted] = useState(false);
  const [celebrating, setCelebrating] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [photoPhase, setPhotoPhase] = useState<PhotoPhase>('idle');
  const [photoOverlayAlpha, setPhotoOverlayAlpha] = useState(0);
  const [photoReplayToken, setPhotoReplayToken] = useState(0);
  const [naturalPhotoSize, setNaturalPhotoSize] = useState({ width: 1080, height: 1920 });
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 360,
    height: typeof window !== 'undefined' ? window.innerHeight : 740,
  }));

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  // Listen for prefers-reduced-motion live
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Track viewport size for pixel-accurate portrait frame alignment
  useEffect(() => {
    const onResize = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Dispose audio cleanly on unmount
  useEffect(() => {
    return () => {
      loveAudio.dispose();
    };
  }, []);

  // Observe visible section on scroll for silky scene choreography
  useEffect(() => {
    if (!opened) return;
    const sectionIds: Array<{ id: string; scene: SceneId }> = [
      { id: 'scene-heart', scene: 'heart' },
      { id: 'scene-photo', scene: 'photo' },
      { id: 'scene-letter', scene: 'letter' },
      { id: 'scene-final', scene: 'final' },
    ];

    const observer = new IntersectionObserver(
      (entries) => {
        let bestEntry: IntersectionObserverEntry | null = null;
        for (const entry of entries) {
          if (entry.isIntersecting) {
            if (!bestEntry || entry.intersectionRatio > bestEntry.intersectionRatio) {
              bestEntry = entry;
            }
          }
        }
        if (bestEntry) {
          const matched = sectionIds.find((s) => s.id === bestEntry!.target.id);
          if (matched) {
            setActiveScene(matched.scene);
          }
        }
      },
      { threshold: [0.35, 0.55, 0.75] }
    );

    for (const s of sectionIds) {
      const el = document.getElementById(s.id);
      if (el) observer.observe(el);
    }

    return () => observer.disconnect();
  }, [opened]);

  const handleOpenEnvelope = useCallback(() => {
    loveAudio.startGentleFadeIn();
    setOpened(true);
    setActiveScene('heart');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleToggleAudio = useCallback(() => {
    const nextMuted = loveAudio.toggleMute();
    setMuted(nextMuted);
  }, []);

  const handleHeartBurst = useCallback(() => {
    window.dispatchEvent(new CustomEvent('sevgi:heart-burst'));
  }, []);

  const handlePhotoStateChange = useCallback((phase: PhotoPhase, alpha: number) => {
    setPhotoPhase(phase);
    setPhotoOverlayAlpha(alpha);
  }, []);

  const handlePhotoDimensions = useCallback((w: number, h: number) => {
    setNaturalPhotoSize((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
  }, []);

  const handlePhotoReplay = useCallback(() => {
    setPhotoPhase('spinning');
    setPhotoOverlayAlpha(0);
    setPhotoReplayToken((t) => t + 1);
  }, []);

  const handleScrollToPhoto = useCallback(() => {
    const el = document.getElementById('scene-photo');
    if (el) el.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
  }, [reducedMotion]);

  const handleAccept = useCallback(() => {
    setCelebrating(true);
    setActiveScene('final');
  }, []);

  const frameSize = useMemo(
    () =>
      computePortraitFrameSize(
        naturalPhotoSize.width,
        naturalPhotoSize.height,
        viewport.width,
        viewport.height
      ),
    [naturalPhotoSize.width, naturalPhotoSize.height, viewport.width, viewport.height]
  );

  // Align particle portrait Y center directly with PhotoFrameScene offset
  const photoBoxPx = useMemo(
    () => ({
      width: Math.max(120, frameSize.width - 12),
      height: Math.max(160, frameSize.height - 12),
      topOffsetPx: -42,
    }),
    [frameSize.width, frameSize.height]
  );

  return (
    <main
      ref={scrollContainerRef}
      data-active-scene={activeScene}
      data-opened={opened ? 'true' : 'false'}
      data-celebrating={celebrating ? 'true' : 'false'}
      className="relative min-h-[100svh] w-full overflow-x-clip bg-[#09060B] text-[#FDF5F7]"
    >
      {/* Persistent Starry Night, Nebula, Rising Tiny Hearts & Celebration Rose Petals */}
      <AmbientBackdrop celebrating={celebrating} reducedMotion={reducedMotion} />

      {/* Persistent Three.js 3D Particle Heart + Photo Morph Engine (with 2D Canvas Fallback) */}
      <ParticleStage
        activeScene={activeScene}
        opened={opened}
        celebrating={celebrating}
        reducedMotion={reducedMotion}
        photoReplayToken={photoReplayToken}
        photoBoxPx={photoBoxPx}
        onPhotoStateChange={handlePhotoStateChange}
        onPhotoDimensions={handlePhotoDimensions}
      />

      {/* Minimal Floating Audio Toggle (only visible after opening) */}
      {opened && (
        <button
          type="button"
          onClick={handleToggleAudio}
          aria-label={muted ? COPY.unmuteLabel : COPY.muteLabel}
          className="fixed top-4 right-4 z-50 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[#F5C563]/28 text-[#FFE8B3] transition-colors duration-200 hover:border-[#F5C563]/65 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C563]"
          style={{ backgroundColor: 'rgba(18, 9, 20, 0.72)' }}
        >
          {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
        </button>
      )}

      {/* Scene 1: Sealed Envelope Intro */}
      {!opened && <EnvelopeIntro onOpen={handleOpenEnvelope} />}

      {/* Main Scrollable Romantic Journey (Scenes 2 – 5) */}
      {opened && (
        <div className="relative z-20 w-full">
          {/* Scene 2: 3D Particle Heart + "MAFTUNA" Morph + Orbiting Love Ring */}
          <section
            id="scene-heart"
            data-scene="heart"
            aria-label="Zarrachali yurak sahnasi"
            className="relative flex min-h-[100svh] w-full flex-col items-center justify-end px-6 pb-10 pt-16"
          >
            {/* Interactive transparent tap zone over the heart center */}
            <button
              type="button"
              onClick={handleHeartBurst}
              aria-label="Yurakni portlatib qaytadan yig‘ish"
              className="absolute inset-x-4 top-[14%] bottom-[16%] z-20 cursor-pointer rounded-full bg-transparent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F5C563]/35"
            />

            {/* Multi-language "Seni sevaman" Orbiting Ring */}
            <OrbitingLoveWords
              visible={activeScene === 'heart'}
              reducedMotion={reducedMotion}
            />

            {/* Discreet scroll cue */}
            <button
              type="button"
              onClick={handleScrollToPhoto}
              aria-label="Keyingi sahnaga o‘tish"
              className="animate-scroll-hint relative z-30 flex cursor-pointer flex-col items-center gap-1 text-[#F9D6E2]/75 transition-colors hover:text-[#FFECC1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C563]/60"
            >
              <span className="text-[12px] font-medium tracking-[0.08em]">
                {COPY.heartScrollHint}
              </span>
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </button>
          </section>

          {/* Scene 3: Heart -> Spiral -> Pixel-Accurate Photo -> Golden Frame */}
          <PhotoFrameScene
            photoPhase={photoPhase}
            overlayAlpha={photoOverlayAlpha}
            frameWidth={frameSize.width}
            frameHeight={frameSize.height}
            reducedMotion={reducedMotion}
            onReplay={handlePhotoReplay}
          />

          {/* Scene 4: Typewriter Love Letter */}
          <LetterScene
            active={activeScene === 'letter' || activeScene === 'final'}
            reducedMotion={reducedMotion}
          />

          {/* Scene 5: Final Question & Fireworks Heart Celebration */}
          <FinalScene celebrating={celebrating} onAccept={handleAccept} />
        </div>
      )}
    </main>
  );
}
