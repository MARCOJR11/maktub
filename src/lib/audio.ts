import { AUDIO_SRC } from './constants';

class LoveAudioManager {
  private audio: HTMLAudioElement | null = null;
  private fadeTimer: number | null = null;
  private targetVolume = 0.68;
  private muted = false;
  private started = false;

  private ensureAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (!this.audio) {
      const el = new Audio(AUDIO_SRC);
      el.loop = true;
      el.preload = 'metadata';
      el.volume = 0;
      el.setAttribute('playsinline', 'true');
      this.audio = el;
    }
    return this.audio;
  }

  public startGentleFadeIn(): void {
    const el = this.ensureAudio();
    if (!el) return;
    this.started = true;
    el.muted = this.muted;

    const playPromise = el.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Browser may block autoplay without direct gesture; toggle button allows retry.
      });
    }

    if (this.fadeTimer !== null) {
      window.clearInterval(this.fadeTimer);
    }

    const startTime = performance.now();
    const durationMs = 2600;
    const fromVol = el.volume;
    const toVol = this.muted ? 0 : this.targetVolume;

    this.fadeTimer = window.setInterval(() => {
      const progress = Math.min(1, (performance.now() - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      if (this.audio) {
        this.audio.volume = fromVol + (toVol - fromVol) * eased;
      }
      if (progress >= 1 && this.fadeTimer !== null) {
        window.clearInterval(this.fadeTimer);
        this.fadeTimer = null;
      }
    }, 60);
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    const el = this.ensureAudio();
    if (!el) return this.muted;

    if (this.fadeTimer !== null) {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }

    el.muted = this.muted;
    if (this.muted) {
      el.volume = 0;
    } else {
      el.volume = this.targetVolume;
      if (el.paused && this.started) {
        el.play().catch(() => {
          // Ignore rejected play call safely
        });
      } else if (el.paused) {
        this.startGentleFadeIn();
      }
    }
    return this.muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public dispose(): void {
    if (this.fadeTimer !== null) {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    if (this.audio) {
      this.audio.pause();
      this.audio.src = '';
      this.audio = null;
    }
  }
}

export const loveAudio = new LoveAudioManager();
