const MAX_VOICES = 8;

export class StreetAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  // Voice limiting & cooldown tracking to prevent clipping on Android speakers
  private activeVoices = 0;
  private lastPlayMs = new Map<string, number>();

  // Persistent single looping node for smooth HOLD SPRINT energy whoosh (zero GC)
  private sprintNoiseSrc: AudioBufferSourceNode | null = null;
  private sprintFilter: BiquadFilterNode | null = null;
  private sprintGain: GainNode | null = null;
  private sprintActive = false;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, now, 0.02);
    }
    if (muted) {
      this.setSprintLoop(false, false);
    }
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-14, ctx.currentTime);
      compressor.knee.setValueAtTime(12, ctx.currentTime);
      compressor.ratio.setValueAtTime(6, ctx.currentTime);
      compressor.attack.setValueAtTime(0.004, ctx.currentTime);
      compressor.release.setValueAtTime(0.14, ctx.currentTime);

      const master = ctx.createGain();
      master.gain.setValueAtTime(this.muted ? 0 : 0.72, ctx.currentTime);

      master.connect(compressor);
      compressor.connect(ctx.destination);

      this.compressor = compressor;
      this.masterGain = master;
      this.createNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const length = Math.floor(this.ctx.sampleRate * 0.8);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  private ensureSprintLoop(): boolean {
    const ctx = this.readyRaw();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return false;
    if (this.sprintNoiseSrc && this.sprintFilter && this.sprintGain) {
      return true;
    }
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(480, ctx.currentTime);
    filter.Q.setValueAtTime(1.15, ctx.currentTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start();

    this.sprintNoiseSrc = src;
    this.sprintFilter = filter;
    this.sprintGain = gain;
    return true;
  }

  private readyRaw(): AudioContext | null {
    if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') {
      return null;
    }
    return this.ctx;
  }

  private acquireVoice(key: string, cooldownMs: number): AudioContext | null {
    const ctx = this.readyRaw();
    if (!ctx) return null;
    const nowMs = performance.now();
    const last = this.lastPlayMs.get(key) ?? 0;
    if (nowMs - last < cooldownMs) return null;
    if (this.activeVoices >= MAX_VOICES) return null;
    this.lastPlayMs.set(key, nowMs);
    return ctx;
  }

  private trackVoice(node: AudioScheduledSourceNode): void {
    this.activeVoices++;
    node.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    };
  }

  // ===== Continuous Hold-Sprint Energy Whoosh =====

  public setSprintLoop(active: boolean, isBurst: boolean): void {
    const shouldPlay = active && !this.muted;
    if (!shouldPlay) {
      if (this.sprintActive && this.ctx && this.sprintGain) {
        const now = this.ctx.currentTime;
        this.sprintGain.gain.cancelScheduledValues(now);
        this.sprintGain.gain.setTargetAtTime(0.0001, now, 0.045);
      }
      this.sprintActive = false;
      return;
    }
    if (!this.ensureSprintLoop() || !this.ctx || !this.sprintGain || !this.sprintFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    this.sprintActive = true;
    const targetGain = isBurst ? 0.115 : 0.058;
    const targetFreq = isBurst ? 1120 : 640;
    this.sprintGain.gain.setTargetAtTime(targetGain, now, 0.04);
    this.sprintFilter.frequency.setTargetAtTime(targetFreq, now, 0.06);
  }

  // ===== 1. Navigation / Tab Click (Neutral Glassy) =====

  public playNavClick(): void {
    const ctx = this.acquireVoice('nav', 48);
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1020, now);
    osc.frequency.exponentialRampToValueAtTime(1480, now + 0.035);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    osc.connect(gain);
    gain.connect(this.masterGain);
    this.trackVoice(osc);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  // ===== 2. Start Race Jingle / Sweep & Countdown Beeps =====

  public playStartRace(): void {
    const ctx = this.acquireVoice('start', 180);
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const notes = [330, 493.88, 659.25, 880];
    notes.forEach((freq, idx) => {
      if (!this.masterGain) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === notes.length - 1 ? 'triangle' : 'sine';
      const t0 = now + idx * 0.042;
      osc.frequency.setValueAtTime(freq, t0);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.03, t0 + 0.14);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.085, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.17);
      osc.connect(gain);
      gain.connect(this.masterGain);
      if (idx === notes.length - 1) this.trackVoice(osc);
      osc.start(t0);
      osc.stop(t0 + 0.19);
    });

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(360, now);
      filter.frequency.exponentialRampToValueAtTime(1650, now + 0.22);
      filter.Q.value = 1.4;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      this.trackVoice(src);
      src.start(now);
      src.stop(now + 0.26);
    }
  }

  public playCountdown(step: '3' | '2' | '1' | 'GAS!'): void {
    const ctx = this.acquireVoice('countdown', 80);
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    if (step === 'GAS!') {
      const freqs = [783.99, 1046.5, 1318.51];
      freqs.forEach((freq, i) => {
        if (!this.masterGain) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = i === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.04, now + 0.26);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(i === 0 ? 0.11 : 0.075, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        osc.connect(gain);
        gain.connect(this.masterGain);
        if (i === 0) this.trackVoice(osc);
        osc.start(now);
        osc.stop(now + 0.38);
      });
      return;
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const base = step === '1' ? 587.33 : step === '2' ? 493.88 : 392.0;
    osc.frequency.setValueAtTime(base, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(gain);
    gain.connect(this.masterGain);
    this.trackVoice(osc);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  // ===== 3. Gym Upgrade, Shop Coin-Ding, Equip & Low-Buzz Error =====

  public playUpgrade(): void {
    const ctx = this.acquireVoice('upgrade', 90);
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes = [440, 587.33, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      if (!this.masterGain) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx >= 2 ? 'triangle' : 'sine';
      const t0 = now + idx * 0.055;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.09, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
      osc.connect(gain);
      gain.connect(this.masterGain);
      if (idx === notes.length - 1) this.trackVoice(osc);
      osc.start(t0);
      osc.stop(t0 + 0.24);
    });
  }

  public playCoinBuy(): void {
    const ctx = this.acquireVoice('coin', 70);
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes = [1318.51, 1975.53];
    notes.forEach((freq, idx) => {
      if (!this.masterGain) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t0 = now + idx * 0.055;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(idx === 0 ? 0.1 : 0.09, t0 + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.26);
      osc.connect(gain);
      gain.connect(this.masterGain);
      if (idx === 1) this.trackVoice(osc);
      osc.start(t0);
      osc.stop(t0 + 0.28);
    });
  }

  public playEquip(): void {
    const ctx = this.acquireVoice('equip', 60);
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes = [659.25, 987.77];
    notes.forEach((freq, idx) => {
      if (!this.masterGain) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + idx * 0.04;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.08, t0 + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.12);
      osc.connect(gain);
      gain.connect(this.masterGain);
      if (idx === 1) this.trackVoice(osc);
      osc.start(t0);
      osc.stop(t0 + 0.14);
    });
  }

  public playErrorBuzz(): void {
    const ctx = this.acquireVoice('buzzer', 120);
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(142, now);
    osc.frequency.linearRampToValueAtTime(98, now + 0.13);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    this.trackVoice(osc);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  // ===== 4. Gym Pump / Drill Rhythmic Thud (pitch rises with charge/streak) =====

  public playPump(success: boolean, chargeStep = 0, isSetBonus = false): void {
    if (!success) {
      this.playErrorBuzz();
      return;
    }
    const ctx = this.acquireVoice('pump', 55);
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const step = Math.min(10, Math.max(0, chargeStep));

    // Punchy low training thud whose pitch rises slightly as streak/charge climbs
    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    const startFreq = 165 + step * 16;
    const endFreq = 68 + step * 6;
    thud.type = 'sine';
    thud.frequency.setValueAtTime(startFreq, now);
    thud.frequency.exponentialRampToValueAtTime(endFreq, now + 0.11);
    thudGain.gain.setValueAtTime(0.001, now);
    thudGain.gain.linearRampToValueAtTime(0.18, now + 0.008);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    thud.connect(thudGain);
    thudGain.connect(this.masterGain);
    this.trackVoice(thud);
    thud.start(now);
    thud.stop(now + 0.14);

    // Bright rhythmic charge ping layered delicately on top
    const ping = ctx.createOscillator();
    const pingGain = ctx.createGain();
    ping.type = 'triangle';
    const pingFreq = 392 + step * 44;
    ping.frequency.setValueAtTime(pingFreq, now);
    ping.frequency.exponentialRampToValueAtTime(pingFreq * 1.12, now + 0.09);
    pingGain.gain.setValueAtTime(0.001, now);
    pingGain.gain.linearRampToValueAtTime(0.065, now + 0.008);
    pingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    ping.connect(pingGain);
    pingGain.connect(this.masterGain);
    ping.start(now);
    ping.stop(now + 0.12);

    if (isSetBonus) {
      this.playCoinBuy();
    }
  }

  // ===== 5. Sprint / Burst, Release Tick, Footstep & Relay Handover =====

  public playFootstep(): void {
    const ctx = this.acquireVoice('footstep', 80);
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(92 + Math.random() * 14, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.045);
    gain.gain.setValueAtTime(0.032, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(this.masterGain);
    this.trackVoice(osc);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  public playBoost(): void {
    const ctx = this.acquireVoice('boost', 100);
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(590, now + 0.18);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.095, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(this.masterGain);
    this.trackVoice(osc);
    osc.start(now);
    osc.stop(now + 0.24);

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(340, now);
      filter.frequency.exponentialRampToValueAtTime(1950, now + 0.19);
      filter.Q.value = 1.2;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.001, now);
      ng.gain.linearRampToValueAtTime(0.09, now + 0.025);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      src.connect(filter);
      filter.connect(ng);
      ng.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.24);
    }
  }

  public playSprintRelease(): void {
    const ctx = this.acquireVoice('release', 75);
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(540, now);
    osc.frequency.exponentialRampToValueAtTime(270, now + 0.042);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.048);
    osc.connect(gain);
    gain.connect(this.masterGain);
    this.trackVoice(osc);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  public playHandoverReady(): void {
    const ctx = this.acquireVoice('ho_ready', 80);
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.06);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.085, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc.connect(gain);
    gain.connect(this.masterGain);
    this.trackVoice(osc);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  public playFatigue(): void {
    this.playErrorBuzz();
  }

  public playHandover(rating: 'perfect' | 'good' | 'miss'): void {
    if (rating === 'miss') {
      const ctx = this.acquireVoice('ho_miss', 120);
      if (!ctx || !this.masterGain) return;
      const now = ctx.currentTime;
      const freqs = [175, 118];
      freqs.forEach((f, i) => {
        if (!this.masterGain) return;
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        const t0 = now + i * 0.09;
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, t0);
        osc.frequency.linearRampToValueAtTime(f * 0.72, t0 + 0.08);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(380, t0);
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.linearRampToValueAtTime(0.11, t0 + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.095);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        if (i === 1) this.trackVoice(osc);
        osc.start(t0);
        osc.stop(t0 + 0.11);
      });
      return;
    }

    const ctx = this.acquireVoice('ho_ok', 100);
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes =
      rating === 'perfect' ? [587.33, 783.99, 1174.66, 1567.98] : [493.88, 739.99];
    notes.forEach((freq, idx) => {
      if (!this.masterGain) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + idx * 0.042;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(rating === 'perfect' ? 0.105 : 0.085, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.25);
      osc.connect(gain);
      gain.connect(this.masterGain);
      if (idx === notes.length - 1) this.trackVoice(osc);
      osc.start(t0);
      osc.stop(t0 + 0.27);
    });
  }

  // ===== 6. Finish Fanfare (Juara 1 Distinct From 2nd/3rd) =====

  public playFinish(rank: 1 | 2 | 3): void {
    const ctx = this.acquireVoice('finish', 250);
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const melody: Array<[number, number, number]> =
      rank === 1
        ? [
            [523.25, 0.0, 0.14],
            [659.25, 0.08, 0.14],
            [783.99, 0.16, 0.16],
            [1046.5, 0.24, 0.34],
            [1318.51, 0.31, 0.42],
          ]
        : rank === 2
          ? [
              [440, 0.0, 0.18],
              [554.37, 0.09, 0.2],
              [659.25, 0.18, 0.3],
            ]
          : [
              [392.0, 0.0, 0.18],
              [493.88, 0.1, 0.22],
              [587.33, 0.2, 0.28],
            ];

    melody.forEach(([freq, delay, dur], idx) => {
      if (!this.masterGain) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = rank === 1 && idx >= 3 ? 'sine' : 'triangle';
      const t0 = now + delay;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(rank === 1 ? 0.105 : 0.085, t0 + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(gain);
      gain.connect(this.masterGain);
      if (idx === melody.length - 1) this.trackVoice(osc);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    });
  }

  public dispose(): void {
    this.setSprintLoop(false, false);
    if (this.sprintNoiseSrc) {
      try {
        this.sprintNoiseSrc.stop();
      } catch {
        // Already stopped
      }
      this.sprintNoiseSrc.disconnect();
      this.sprintNoiseSrc = null;
    }
    this.sprintFilter?.disconnect();
    this.sprintGain?.disconnect();
    this.sprintFilter = null;
    this.sprintGain = null;
    this.masterGain?.disconnect();
    this.compressor?.disconnect();
    this.masterGain = null;
    this.compressor = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.noiseBuffer = null;
    this.lastPlayMs.clear();
    this.activeVoices = 0;
  }
}
