export interface WhisperAudioOptions {
  pan: number; // -1 (left) to +1 (right)
  distanceFactor: number; // 0.1 to 1.0
  isForward: boolean;
  isMisleading: boolean;
}

export class HorrorAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private ambienceRunning = false;
  private ambienceNodes: AudioNode[] = [];
  private distantGroanTimer: number | null = null;
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public init(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.78;
      this.masterGain.connect(this.ctx.destination);

      this.ambienceGain = this.ctx.createGain();
      this.ambienceGain.gain.value = 0.28;
      this.ambienceGain.connect(this.masterGain);

      this.noiseBuffer = this.createPinkNoiseBuffer(this.ctx, 3);
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.78, now, 0.04);
    }
  }

  public toggleMute(): boolean {
    this.init();
    this.setMuted(!this.muted);
    return this.muted;
  }

  public startAmbience(): void {
    this.init();
    if (!this.ctx || !this.ambienceGain || this.ambienceRunning) return;
    this.ambienceRunning = true;

    const now = this.ctx.currentTime;

    // Deep horror sub-drone (detuned pair)
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const droneFilter = this.ctx.createBiquadFilter();
    const droneGain = this.ctx.createGain();

    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(44, now);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(46.5, now);

    droneFilter.type = 'lowpass';
    droneFilter.frequency.setValueAtTime(115, now);

    droneGain.gain.setValueAtTime(0.24, now);

    osc1.connect(droneFilter);
    osc2.connect(droneFilter);
    droneFilter.connect(droneGain);
    droneGain.connect(this.ambienceGain);

    osc1.start(now);
    osc2.start(now);

    // Cold corridor air draft
    if (this.noiseBuffer) {
      const airSrc = this.ctx.createBufferSource();
      airSrc.buffer = this.noiseBuffer;
      airSrc.loop = true;

      const airFilter = this.ctx.createBiquadFilter();
      airFilter.type = 'bandpass';
      airFilter.frequency.setValueAtTime(340, now);
      airFilter.Q.setValueAtTime(1.8, now);

      const airGain = this.ctx.createGain();
      airGain.gain.setValueAtTime(0.14, now);

      airSrc.connect(airFilter);
      airFilter.connect(airGain);
      airGain.connect(this.ambienceGain);
      airSrc.start(now);

      this.ambienceNodes.push(airSrc, airFilter, airGain);
    }

    this.ambienceNodes.push(osc1, osc2, droneFilter, droneGain);

    // Occasional distant corridor echoes
    const scheduleGroan = () => {
      if (!this.ambienceRunning) return;
      this.playDistantCorridorSound();
      this.distantGroanTimer = window.setTimeout(
        scheduleGroan,
        5500 + Math.random() * 7500
      );
    };
    this.distantGroanTimer = window.setTimeout(scheduleGroan, 3500);
  }

  public stopAmbience(): void {
    this.ambienceRunning = false;
    if (this.distantGroanTimer !== null) {
      window.clearTimeout(this.distantGroanTimer);
      this.distantGroanTimer = null;
    }
    for (const node of this.ambienceNodes) {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // Ignore already stopped nodes
      }
    }
    this.ambienceNodes = [];
  }

  public playDirectionalWhisper(options: WhisperAudioOptions): void {
    if (!this.ctx || !this.masterGain || this.muted || !this.noiseBuffer) return;
    if (this.ctx.state === 'suspended') return;

    const now = this.ctx.currentTime;
    const { pan, distanceFactor, isForward, isMisleading } = options;
    const clampedPan = Math.max(-1, Math.min(1, pan));
    const gainLevel = Math.max(0.06, Math.min(0.62, distanceFactor * 0.56));

    const panner = this.ctx.createStereoPanner();
    panner.pan.setValueAtTime(clampedPan, now);
    panner.connect(this.masterGain);

    // Two-syllable breathy whisper envelope ("hss-hhh")
    const syllables = isMisleading ? [0, 0.24, 0.44] : [0, 0.34];

    syllables.forEach((offset, idx) => {
      if (!this.ctx || !this.noiseBuffer) return;
      const start = now + offset;
      const duration = isMisleading ? 0.22 : idx === 0 ? 0.28 : 0.42;

      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      // Formant 1 (airy breath)
      const f1 = this.ctx.createBiquadFilter();
      f1.type = 'bandpass';
      const baseFreq = isMisleading
        ? 1100 + idx * 450
        : isForward
          ? 1650 + idx * 320
          : 780 + idx * 140;
      f1.frequency.setValueAtTime(baseFreq, start);
      f1.frequency.exponentialRampToValueAtTime(
        isMisleading ? baseFreq * 0.72 : baseFreq * 1.15,
        start + duration
      );
      f1.Q.setValueAtTime(isMisleading ? 7.5 : 4.2, start);

      // Forward/backward brightness cue
      const toneFilter = this.ctx.createBiquadFilter();
      toneFilter.type = 'lowpass';
      toneFilter.frequency.setValueAtTime(isForward ? 3800 : 1250, start);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(
        gainLevel * (idx === 1 ? 0.95 : 0.7),
        start + duration * 0.25
      );
      env.gain.exponentialRampToValueAtTime(0.0001, start + duration);

      src.connect(f1);
      f1.connect(toneFilter);
      toneFilter.connect(env);
      env.connect(panner);

      src.start(start, Math.random() * 1.2, duration + 0.05);
      src.stop(start + duration + 0.06);
    });

    // Subtle eerie tonal ghost undertone for True Whispers vs discordant rasp for False
    const ghostOsc = this.ctx.createOscillator();
    const ghostGain = this.ctx.createGain();
    ghostOsc.type = isMisleading ? 'sawtooth' : 'sine';
    ghostOsc.frequency.setValueAtTime(
      isMisleading ? 295 : isForward ? 415 : 262,
      now
    );
    if (isMisleading) {
      ghostOsc.frequency.linearRampToValueAtTime(248, now + 0.55);
    } else {
      ghostOsc.frequency.linearRampToValueAtTime(isForward ? 440 : 246, now + 0.7);
    }

    ghostGain.gain.setValueAtTime(0.0001, now);
    ghostGain.gain.linearRampToValueAtTime(gainLevel * 0.075, now + 0.16);
    ghostGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.78);

    ghostOsc.connect(ghostGain);
    ghostGain.connect(panner);
    ghostOsc.start(now);
    ghostOsc.stop(now + 0.8);
  }

  public playFootstep(inPuddle = false): void {
    if (!this.ctx || !this.masterGain || this.muted || !this.noiseBuffer) return;
    if (this.ctx.state === 'suspended') return;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(
      inPuddle ? 950 + Math.random() * 350 : 260 + Math.random() * 120,
      now
    );
    filter.Q.setValueAtTime(inPuddle ? 2.4 : 1.5, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(inPuddle ? 0.16 : 0.11, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (inPuddle ? 0.14 : 0.09));

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    src.start(now, Math.random() * 1.5, 0.16);
    src.stop(now + 0.17);
  }

  public playDoorCreak(isTrueExit: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(isTrueExit ? 135 : 95, now);
    osc.frequency.exponentialRampToValueAtTime(isTrueExit ? 245 : 68, now + 0.55);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.Q.setValueAtTime(6, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.68);
  }

  public playLightFlicker(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(120, now);
    gain.gain.setValueAtTime(0.025, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playSuspenseStinger(heavy = false): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const freqs = heavy ? [110, 116.5, 311] : [220, 233];
    freqs.forEach((f) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.88, now + 0.85);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(heavy ? 1800 : 1100, now);
      filter.frequency.exponentialRampToValueAtTime(220, now + 0.9);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(heavy ? 0.19 : 0.1, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.98);
    });
  }

  public playDamageHit(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Sub impact
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.3);
    gain.gain.setValueAtTime(0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.35);

    this.playSuspenseStinger(true);
  }

  public playVictoryChime(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [293.66, 349.23, 440.0, 587.33]; // D minor -> open fifth relief
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.11;
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.16, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 1.25);
    });
  }

  public playCardPickup(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.08;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.18, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  public playSwitchClick(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.05);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playBatteryPickup(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [392, 587.33].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.07;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.16, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.27);
    });
  }

  public playLowBatteryWarning(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [0, 0.14].forEach((offset) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      const t = now + offset;
      osc.frequency.setValueAtTime(220, t);
      osc.frequency.exponentialRampToValueAtTime(145, t + 0.09);
      gain.gain.setValueAtTime(0.07, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.11);
    });
  }

  public playPowerRestore(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(55, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.9);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(480, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.15);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 1.25);
  }

  public playMonsterStep(pan: number, proximity: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const panner = this.ctx.createStereoPanner();
    panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), now);
    panner.connect(this.masterGain);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(72, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.22);
    const level = Math.max(0.04, Math.min(0.42, proximity * 0.42));
    gain.gain.setValueAtTime(level, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    osc.connect(gain);
    gain.connect(panner);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playMonsterAlert(isChase: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = isChase ? [185, 198, 415] : [98, 104];
    freqs.forEach((f) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(isChase ? f * 1.35 : f * 0.72, now + 0.65);
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(isChase ? 1100 : 380, now);
      filter.Q.setValueAtTime(3.2, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(isChase ? 0.22 : 0.14, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.75);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.78);
    });
  }

  public playJumpScare(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [130, 138, 390, 587].forEach((f) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.65, now + 0.52);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.58);
    });
  }

  public playHospitalFlatline(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(988, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.065, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 1.2);
  }

  public playHeartbeat(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [0, 0.16].forEach((offset, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + offset;
      osc.frequency.setValueAtTime(idx === 0 ? 58 : 48, t);
      osc.frequency.exponentialRampToValueAtTime(30, t + 0.12);
      gain.gain.setValueAtTime(idx === 0 ? 0.28 : 0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.14);
    });
  }

  private playDistantCorridorSound(): void {
    if (!this.ctx || !this.ambienceGain || this.muted) return;
    const now = this.ctx.currentTime;

    const panner = this.ctx.createStereoPanner();
    panner.pan.setValueAtTime(Math.random() * 1.6 - 0.8, now);
    panner.connect(this.ambienceGain);

    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    const startF = 75 + Math.random() * 65;
    osc.frequency.setValueAtTime(startF, now);
    osc.frequency.exponentialRampToValueAtTime(startF * 0.65, now + 1.4);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(280, now);
    filter.Q.setValueAtTime(5, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.5);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(panner);
    osc.start(now);
    osc.stop(now + 1.55);
  }

  private createPinkNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const output = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
      b6 = white * 0.115926;
    }
    return buffer;
  }
}
