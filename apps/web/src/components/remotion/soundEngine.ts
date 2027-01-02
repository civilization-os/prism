/**
 * Procedural Web Audio Micro-SFX Engine for Prism Remotion Explainer
 * Zero external audio files required; ultra-restrained, low-volume tactile cues
 * inspired by Apple / Linear product demos.
 */

export type MicroSfxKind = "act_transition" | "guard_reject" | "commit_chime";

class PrismSoundEngine {
  private ctx: AudioContext | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock() {
    this.ensureContext();
  }

  public play(kind: MicroSfxKind) {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== "running") return;

    const now = ctx.currentTime;

    if (kind === "act_transition") {
      // Soft two-note ascending sine shimmer (C5 -> G5, very quiet)
      this.tone(ctx, 523.25, now, 0.14, 0.032, "sine");
      this.tone(ctx, 783.99, now + 0.055, 0.18, 0.026, "sine");
      return;
    }

    if (kind === "guard_reject") {
      // Crisp, damped low wooden/ceramic knock (210Hz -> 135Hz)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(125, now + 0.11);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.048, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.13);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.14);
      return;
    }

    if (kind === "commit_chime") {
      // Warm major triad completion chime (C5 - E5 - G5)
      this.tone(ctx, 523.25, now, 0.24, 0.028, "sine");
      this.tone(ctx, 659.25, now + 0.06, 0.26, 0.025, "sine");
      this.tone(ctx, 783.99, now + 0.12, 0.34, 0.024, "sine");
    }
  }

  private tone(
    ctx: AudioContext,
    freq: number,
    startAt: number,
    duration: number,
    peakGain: number,
    type: OscillatorType,
  ) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startAt);
    gain.gain.setValueAtTime(0.0008, startAt);
    gain.gain.linearRampToValueAtTime(peakGain, startAt + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0008, startAt + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startAt);
    osc.stop(startAt + duration + 0.02);
  }
}

export const prismSoundEngine = new PrismSoundEngine();
