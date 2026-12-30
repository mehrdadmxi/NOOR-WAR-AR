import { RenderWeaponType } from '../three/weaponBuilder';

class ProceduralWeaponAudio {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public playFire(weapon: RenderWeaponType) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const pitchJitter = 0.94 + Math.random() * 0.12;

    const osc = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    filter.type = 'bandpass';
    filter.Q.value = 2.2;

    switch (weapon) {
      case 'M4':
        osc.type = 'sawtooth';
        sub.type = 'triangle';
        osc.frequency.setValueAtTime(920 * pitchJitter, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.11);
        sub.frequency.setValueAtTime(220, now);
        sub.frequency.exponentialRampToValueAtTime(65, now + 0.12);
        filter.frequency.setValueAtTime(2400, now);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        break;

      case 'AK47':
        osc.type = 'sawtooth';
        sub.type = 'square';
        osc.frequency.setValueAtTime(680 * pitchJitter, now);
        osc.frequency.exponentialRampToValueAtTime(95, now + 0.15);
        sub.frequency.setValueAtTime(160, now);
        sub.frequency.exponentialRampToValueAtTime(48, now + 0.16);
        filter.frequency.setValueAtTime(1650, now);
        gain.gain.setValueAtTime(0.22, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
        break;

      case 'Sniper':
        osc.type = 'sawtooth';
        sub.type = 'sine';
        osc.frequency.setValueAtTime(1550 * pitchJitter, now);
        osc.frequency.exponentialRampToValueAtTime(75, now + 0.34);
        sub.frequency.setValueAtTime(260, now);
        sub.frequency.exponentialRampToValueAtTime(38, now + 0.36);
        filter.frequency.setValueAtTime(3600, now);
        gain.gain.setValueAtTime(0.28, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
        break;

      case 'KAR98':
        osc.type = 'triangle';
        sub.type = 'sawtooth';
        osc.frequency.setValueAtTime(1240 * pitchJitter, now);
        osc.frequency.exponentialRampToValueAtTime(85, now + 0.28);
        sub.frequency.setValueAtTime(190, now);
        sub.frequency.exponentialRampToValueAtTime(42, now + 0.3);
        filter.frequency.setValueAtTime(2900, now);
        gain.gain.setValueAtTime(0.25, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
        // Bolt cycle click after 0.25s
        this.scheduleClick(ctx, now + 0.26, 780, 0.06);
        this.scheduleClick(ctx, now + 0.38, 920, 0.06);
        break;

      case 'UZI':
        osc.type = 'square';
        sub.type = 'triangle';
        osc.frequency.setValueAtTime(1320 * pitchJitter, now);
        osc.frequency.exponentialRampToValueAtTime(260, now + 0.075);
        sub.frequency.setValueAtTime(340, now);
        sub.frequency.exponentialRampToValueAtTime(90, now + 0.08);
        filter.frequency.setValueAtTime(3200, now);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        break;

      case 'Pistol':
        osc.type = 'sawtooth';
        sub.type = 'triangle';
        osc.frequency.setValueAtTime(1120 * pitchJitter, now);
        osc.frequency.exponentialRampToValueAtTime(185, now + 0.09);
        sub.frequency.setValueAtTime(280, now);
        sub.frequency.exponentialRampToValueAtTime(75, now + 0.1);
        filter.frequency.setValueAtTime(2650, now);
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        break;
    }

    osc.connect(filter);
    sub.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    sub.start(now);
    osc.stop(now + 0.42);
    sub.stop(now + 0.42);
  }

  public playReload() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.scheduleClick(ctx, now, 520, 0.08);
    // Energy cell charge sweep
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(260, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.68);
    gain.gain.setValueAtTime(0.001, now + 0.14);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + 0.14);
    osc.stop(now + 0.75);
    this.scheduleClick(ctx, now + 0.76, 860, 0.09);
  }

  public playSwitch() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.scheduleClick(ctx, now, 640, 0.07);
    this.scheduleClick(ctx, now + 0.06, 940, 0.06);
  }

  public playImpact(shieldHit: boolean) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = shieldHit ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(shieldHit ? 1480 : 420, now);
    osc.frequency.exponentialRampToValueAtTime(shieldHit ? 640 : 110, now + 0.12);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playElimination() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(540, now);
    osc.frequency.exponentialRampToValueAtTime(60, now + 0.28);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playEmpty() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.scheduleClick(ctx, ctx.currentTime, 310, 0.08);
  }

  public playOverheat() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.linearRampToValueAtTime(320, now + 0.45);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.5);
  }

  public playPickup() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.scheduleClick(ctx, now, 740, 0.08);
    this.scheduleClick(ctx, now + 0.07, 1180, 0.09);
  }

  public playPlayerHit() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.15);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playExplosion() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.42);
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.45);
  }

  private scheduleClick(ctx: AudioContext, startTime: number, freq: number, vol: number) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.45, startTime + 0.045);
    gain.gain.setValueAtTime(vol, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.05);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + 0.055);
  }
}

export const weaponAudio = new ProceduralWeaponAudio();
