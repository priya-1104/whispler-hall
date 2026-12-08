import type { AudioSettings } from './types';

export interface WhisperAudioOptions {
  pan: number; // -1 (left) to +1 (right)
  distanceFactor: number; // 0.1 to 1.0
  isForward: boolean;
  isMisleading: boolean;
}

export interface BreathingAudioOptions {
  pan?: number;
  intensity?: number; // 0..1
  kind?: 'player_panicked' | 'stalker_ragged';
}

export type SuddenHorrorEventKind =
  | 'metallic_slam'
  | 'dissonant_chord'
  | 'vent_bang'
  | 'whisper_shriek';

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  muted: false,
  masterVolume: 0.8,
  musicVolume: 0.65,
  sfxVolume: 0.85,
  whispersEnabled: true,
  ambienceEnabled: true,
  musicEnabled: true,
  suddenEventsEnabled: true,
};

const STORAGE_KEY = 'whisper_hall_audio_settings_v1';
const MAX_CONCURRENT_VOICES = 14;

export class HorrorAudioEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private whisperGain: GainNode | null = null;
  private echoInput: DelayNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private ambienceRunning = false;
  private currentLevelId = 1;
  private ambienceNodes: AudioNode[] = [];
  private envTimer: number | null = null;
  private musicNoteTimer: number | null = null;
  private musicStep = 0;

  // Continuous enemy proximity tension bed
  private proximityNodes: AudioNode[] = [];
  private proximityGain: GainNode | null = null;
  private proximityPanner: StereoPannerNode | null = null;
  private proximityFilter: BiquadFilterNode | null = null;

  // Dynamic environmental weather beds (exterior rain & broken-window wind draft)
  private rainGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windPanner: StereoPannerNode | null = null;
  private windFilter: BiquadFilterNode | null = null;

  // Anti-overlap voice tracking & cooldowns
  private activeVoices = 0;
  private cooldowns = new Map<string, number>();

  private settings: AudioSettings = this.loadSettings();

  private loadSettings(): AudioSettings {
    if (typeof window === 'undefined') return { ...DEFAULT_AUDIO_SETTINGS };
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_AUDIO_SETTINGS };
      const parsed = JSON.parse(raw) as Partial<AudioSettings>;
      return {
        muted: Boolean(parsed.muted ?? DEFAULT_AUDIO_SETTINGS.muted),
        masterVolume: this.clamp01(
          parsed.masterVolume ?? DEFAULT_AUDIO_SETTINGS.masterVolume
        ),
        musicVolume: this.clamp01(
          parsed.musicVolume ?? DEFAULT_AUDIO_SETTINGS.musicVolume
        ),
        sfxVolume: this.clamp01(
          parsed.sfxVolume ?? DEFAULT_AUDIO_SETTINGS.sfxVolume
        ),
        whispersEnabled:
          parsed.whispersEnabled ?? DEFAULT_AUDIO_SETTINGS.whispersEnabled,
        ambienceEnabled:
          parsed.ambienceEnabled ?? DEFAULT_AUDIO_SETTINGS.ambienceEnabled,
        musicEnabled:
          parsed.musicEnabled ?? DEFAULT_AUDIO_SETTINGS.musicEnabled,
        suddenEventsEnabled:
          parsed.suddenEventsEnabled ??
          DEFAULT_AUDIO_SETTINGS.suddenEventsEnabled,
      };
    } catch {
      return { ...DEFAULT_AUDIO_SETTINGS };
    }
  }

  private saveSettings(): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // Ignore storage quota / privacy errors
    }
  }

  private clamp01(val: number): number {
    if (!Number.isFinite(val)) return 0.8;
    return Math.max(0, Math.min(1, val));
  }

  public getSettings(): AudioSettings {
    return { ...this.settings };
  }

  public isMuted(): boolean {
    return this.settings.muted;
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

      // Gentle master limiter/compressor prevents clipping or distortion during intense scenes
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-16, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(18, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.004, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.18, this.ctx.currentTime);
      this.compressor.connect(this.ctx.destination);

      this.masterGain = this.ctx.createGain();
      this.masterGain.connect(this.compressor);

      this.musicGain = this.ctx.createGain();
      this.musicGain.connect(this.masterGain);

      this.ambienceGain = this.ctx.createGain();
      this.ambienceGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.connect(this.masterGain);

      this.whisperGain = this.ctx.createGain();
      this.whisperGain.connect(this.masterGain);

      // Subtle dark hall slapback echo bus shared by whispers & distant sounds
      this.echoInput = this.ctx.createDelay(0.6);
      this.echoInput.delayTime.setValueAtTime(0.19, this.ctx.currentTime);
      const echoFeedback = this.ctx.createGain();
      echoFeedback.gain.setValueAtTime(0.24, this.ctx.currentTime);
      const echoFilter = this.ctx.createBiquadFilter();
      echoFilter.type = 'lowpass';
      echoFilter.frequency.setValueAtTime(1250, this.ctx.currentTime);
      const echoOut = this.ctx.createGain();
      echoOut.gain.setValueAtTime(0.28, this.ctx.currentTime);

      this.echoInput.connect(echoFilter);
      echoFilter.connect(echoFeedback);
      echoFeedback.connect(this.echoInput);
      echoFilter.connect(echoOut);
      echoOut.connect(this.masterGain);

      this.noiseBuffer = this.createPinkNoiseBuffer(this.ctx, 3);
      this.applySettingsToGains();
      this.initProximityBed();
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private applySettingsToGains(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const muted = this.settings.muted;

    if (this.masterGain) {
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : this.settings.masterVolume * 0.92,
        now,
        0.04
      );
    }
    if (this.musicGain) {
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setTargetAtTime(
        this.settings.musicEnabled ? this.settings.musicVolume * 0.36 : 0,
        now,
        0.08
      );
    }
    if (this.ambienceGain) {
      this.ambienceGain.gain.cancelScheduledValues(now);
      this.ambienceGain.gain.setTargetAtTime(
        this.settings.ambienceEnabled ? this.settings.sfxVolume * 0.34 : 0,
        now,
        0.08
      );
    }
    if (this.sfxGain) {
      this.sfxGain.gain.cancelScheduledValues(now);
      this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume, now, 0.04);
    }
    if (this.whisperGain) {
      this.whisperGain.gain.cancelScheduledValues(now);
      this.whisperGain.gain.setTargetAtTime(
        this.settings.whispersEnabled ? Math.max(0.2, this.settings.sfxVolume) : 0,
        now,
        0.04
      );
    }
  }

  public updateSettings(partial: Partial<AudioSettings>): AudioSettings {
    this.settings = {
      ...this.settings,
      ...partial,
      masterVolume: this.clamp01(
        partial.masterVolume ?? this.settings.masterVolume
      ),
      musicVolume: this.clamp01(
        partial.musicVolume ?? this.settings.musicVolume
      ),
      sfxVolume: this.clamp01(partial.sfxVolume ?? this.settings.sfxVolume),
    };
    this.saveSettings();
    this.init();
    this.applySettingsToGains();
    if (this.settings.muted || !this.settings.ambienceEnabled) {
      if (this.settings.muted) {
        this.setEnemyProximity(0, 0, false);
      }
      this.setStormAmbience(0, 0);
      this.setWindowWind(0, 0);
    }
    return this.getSettings();
  }

  public resetSettings(): AudioSettings {
    return this.updateSettings({ ...DEFAULT_AUDIO_SETTINGS });
  }

  public setMuted(muted: boolean): void {
    this.updateSettings({ muted });
  }

  public toggleMute(): boolean {
    this.init();
    const next = !this.settings.muted;
    this.setMuted(next);
    return next;
  }

  private canTrigger(key: string, minGapMs: number, critical = false): boolean {
    if (!this.ctx || this.settings.muted) return false;
    if (this.ctx.state === 'suspended') return false;
    if (!critical && this.activeVoices >= MAX_CONCURRENT_VOICES) return false;
    const nowMs = performance.now();
    const last = this.cooldowns.get(key) ?? -Infinity;
    if (nowMs - last < minGapMs) return false;
    this.cooldowns.set(key, nowMs);
    return true;
  }

  private reserveVoice(durationSec: number): void {
    this.activeVoices += 1;
    window.setTimeout(
      () => {
        this.activeVoices = Math.max(0, this.activeVoices - 1);
      },
      Math.max(80, Math.ceil(durationSec * 1000))
    );
  }

  // ==================== CONTINUOUS ATMOSPHERE & MUSIC ====================

  public startAmbience(levelId = 1): void {
    this.init();
    this.currentLevelId = levelId;
    if (!this.ctx || !this.ambienceGain || !this.musicGain) return;
    if (this.ambienceRunning) {
      // Refresh level mood if restarted on another level
      this.stopAmbience();
    }
    this.ambienceRunning = true;

    const now = this.ctx.currentTime;

    // 1. Deep evolving psychological horror sub-drone & harmonic pad
    const rootHz = levelId === 3 ? 36.71 : levelId === 2 ? 41.2 : 43.65; // D1 / E1 / F1
    const oscSub = this.ctx.createOscillator();
    const oscFifth = this.ctx.createOscillator();
    const oscGhost = this.ctx.createOscillator();
    const padFilter = this.ctx.createBiquadFilter();
    const padLfo = this.ctx.createOscillator();
    const padLfoGain = this.ctx.createGain();
    const padGain = this.ctx.createGain();

    oscSub.type = 'sawtooth';
    oscSub.frequency.setValueAtTime(rootHz, now);

    oscFifth.type = 'triangle';
    oscFifth.frequency.setValueAtTime(rootHz * 1.498, now); // slightly dark fifth

    oscGhost.type = 'sine';
    oscGhost.frequency.setValueAtTime(rootHz * (levelId === 3 ? 2.83 : 2.38), now); // eerie tritone/minor third overtone

    padFilter.type = 'lowpass';
    padFilter.frequency.setValueAtTime(145, now);
    padFilter.Q.setValueAtTime(2.2, now);

    padLfo.type = 'sine';
    padLfo.frequency.setValueAtTime(0.09, now); // slow 11s dread breathing swell
    padLfoGain.gain.setValueAtTime(65, now);
    padLfo.connect(padLfoGain);
    padLfoGain.connect(padFilter.frequency);

    padGain.gain.setValueAtTime(0.001, now);
    padGain.gain.linearRampToValueAtTime(0.32, now + 2.2);

    oscSub.connect(padFilter);
    oscFifth.connect(padFilter);
    oscGhost.connect(padFilter);
    padFilter.connect(padGain);
    padGain.connect(this.musicGain);

    oscSub.start(now);
    oscFifth.start(now);
    oscGhost.start(now);
    padLfo.start(now);
    this.ambienceNodes.push(
      oscSub,
      oscFifth,
      oscGhost,
      padFilter,
      padLfo,
      padLfoGain,
      padGain
    );

    // 2. Cold corridor air draft on Ambience Bus
    if (this.noiseBuffer) {
      const airSrc = this.ctx.createBufferSource();
      airSrc.buffer = this.noiseBuffer;
      airSrc.loop = true;

      const airFilter = this.ctx.createBiquadFilter();
      airFilter.type = 'bandpass';
      airFilter.frequency.setValueAtTime(levelId === 3 ? 290 : 350, now);
      airFilter.Q.setValueAtTime(1.6, now);

      const airGain = this.ctx.createGain();
      airGain.gain.setValueAtTime(0.18, now);

      airSrc.connect(airFilter);
      airFilter.connect(airGain);
      airGain.connect(this.ambienceGain);
      airSrc.start(now);

      this.ambienceNodes.push(airSrc, airFilter, airGain);

      // 2b. Heavy storm rain outside the building (low-passed indoors, brighter near windows)
      const rainSrc = this.ctx.createBufferSource();
      rainSrc.buffer = this.noiseBuffer;
      rainSrc.loop = true;

      const rainFilter = this.ctx.createBiquadFilter();
      rainFilter.type = 'lowpass';
      rainFilter.frequency.setValueAtTime(620, now);
      rainFilter.Q.setValueAtTime(0.8, now);

      const rainGain = this.ctx.createGain();
      rainGain.gain.setValueAtTime(0.001, now);
      rainGain.gain.linearRampToValueAtTime(0.16, now + 1.8);

      rainSrc.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(this.ambienceGain);
      rainSrc.start(now, 0.4);

      this.rainFilter = rainFilter;
      this.rainGain = rainGain;
      this.ambienceNodes.push(rainSrc, rainFilter, rainGain);

      // 2c. Broken-window howling cold wind draft (swells near shattered windows)
      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = this.noiseBuffer;
      windSrc.loop = true;

      const windFilter = this.ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.setValueAtTime(520, now);
      windFilter.Q.setValueAtTime(4.8, now);

      const windLfo = this.ctx.createOscillator();
      const windLfoGain = this.ctx.createGain();
      windLfo.type = 'sine';
      windLfo.frequency.setValueAtTime(0.28, now);
      windLfoGain.gain.setValueAtTime(160, now);
      windLfo.connect(windLfoGain);
      windLfoGain.connect(windFilter.frequency);

      const windPanner = this.ctx.createStereoPanner();
      windPanner.pan.setValueAtTime(0, now);

      const windGain = this.ctx.createGain();
      windGain.gain.setValueAtTime(0, now);

      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(windPanner);
      windPanner.connect(this.ambienceGain);

      windSrc.start(now, 1.1);
      windLfo.start(now);

      this.windFilter = windFilter;
      this.windPanner = windPanner;
      this.windGain = windGain;
      this.ambienceNodes.push(windSrc, windFilter, windLfo, windLfoGain, windGain, windPanner);
    }

    // 3. Generative haunted piano / bowed-glass background score
    this.musicStep = 0;
    const scheduleMusicNote = () => {
      if (!this.ambienceRunning) return;
      this.playMusicMotifNote();
      const delayMs =
        this.currentLevelId === 3
          ? 3600 + Math.random() * 3200
          : 4200 + Math.random() * 3600;
      this.musicNoteTimer = window.setTimeout(scheduleMusicNote, delayMs);
    };
    this.musicNoteTimer = window.setTimeout(scheduleMusicNote, 1800);

    // 4. Non-overlapping distant environmental audio scheduler (footsteps, hospital rooms, groans)
    const scheduleEnvLayer = () => {
      if (!this.ambienceRunning) return;
      const roll = Math.random();
      if (roll < 0.34) {
        this.playDistantFootsteps(Math.random() * 1.6 - 0.8, 0.35 + Math.random() * 0.35);
      } else if (this.currentLevelId === 3 && roll < 0.72) {
        this.playHospitalEnvironmentSound(Math.random() * 1.6 - 0.8);
      } else {
        this.playDistantCorridorSound();
      }
      this.envTimer = window.setTimeout(
        scheduleEnvLayer,
        5400 + Math.random() * 5800
      );
    };
    this.envTimer = window.setTimeout(scheduleEnvLayer, 3200);
  }

  public stopAmbience(): void {
    this.ambienceRunning = false;
    if (this.envTimer !== null) {
      window.clearTimeout(this.envTimer);
      this.envTimer = null;
    }
    if (this.musicNoteTimer !== null) {
      window.clearTimeout(this.musicNoteTimer);
      this.musicNoteTimer = null;
    }
    for (const node of this.ambienceNodes) {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // Ignore stopped nodes
      }
    }
    this.ambienceNodes = [];
    this.rainGain = null;
    this.rainFilter = null;
    this.windGain = null;
    this.windPanner = null;
    this.windFilter = null;
    this.setEnemyProximity(0, 0, false);
  }

  private playMusicMotifNote(): void {
    if (
      !this.ctx ||
      !this.musicGain ||
      this.settings.muted ||
      !this.settings.musicEnabled
    ) {
      return;
    }
    if (!this.canTrigger('music_note', 2400)) return;

    const now = this.ctx.currentTime;
    // Sparse minor / diminished intervals per level
    const scales: Record<number, number[]> = {
      1: [220.0, 261.63, 293.66, 329.63, 392.0, 440.0], // A minor cold drift
      2: [196.0, 233.08, 261.63, 277.18, 349.23, 392.0], // G minor + b5 dread
      3: [146.83, 174.61, 207.65, 220.0, 261.63, 277.18], // D minor + Ab / C# clinical isolation
    };
    const pool = scales[this.currentLevelId] ?? scales[1];
    const freq = pool[(this.musicStep + Math.floor(Math.random() * 2)) % pool.length];
    this.musicStep += 1;

    this.reserveVoice(3.4);

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    const panner = this.ctx.createStereoPanner();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 1.003, now); // haunting detune

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1150, now);
    filter.frequency.exponentialRampToValueAtTime(340, now + 3.1);

    panner.pan.setValueAtTime((Math.random() - 0.5) * 0.7, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.2);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(panner);
    panner.connect(this.musicGain);
    if (this.echoInput) {
      panner.connect(this.echoInput);
    }

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 3.3);
    osc2.stop(now + 3.3);
  }

  // ==================== CONTINUOUS ENEMY PROXIMITY ====================

  private initProximityBed(): void {
    if (!this.ctx || !this.sfxGain || this.proximityNodes.length > 0) return;
    const now = this.ctx.currentTime;

    const oscLow = this.ctx.createOscillator();
    const oscGrowl = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    const panner = this.ctx.createStereoPanner();

    oscLow.type = 'sine';
    oscLow.frequency.setValueAtTime(48, now);
    oscGrowl.type = 'sawtooth';
    oscGrowl.frequency.setValueAtTime(64, now);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(3.2, now);
    lfoGain.gain.setValueAtTime(18, now);
    lfo.connect(lfoGain);
    lfoGain.connect(oscGrowl.frequency);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(140, now);

    gain.gain.setValueAtTime(0, now);
    panner.pan.setValueAtTime(0, now);

    oscLow.connect(filter);
    oscGrowl.connect(filter);
    filter.connect(gain);
    gain.connect(panner);
    panner.connect(this.sfxGain);

    oscLow.start(now);
    oscGrowl.start(now);
    lfo.start(now);

    this.proximityGain = gain;
    this.proximityPanner = panner;
    this.proximityFilter = filter;
    this.proximityNodes.push(oscLow, oscGrowl, lfo, lfoGain, filter, gain, panner);
  }

  public setEnemyProximity(
    proximity: number, // 0..1
    pan: number,
    isChasing: boolean
  ): void {
    if (!this.ctx || !this.proximityGain || !this.proximityPanner || !this.proximityFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    const clampedProx =
      this.settings.muted || !this.ambienceRunning
        ? 0
        : Math.max(0, Math.min(1, proximity));
    const targetGain =
      clampedProx <= 0.02
        ? 0
        : clampedProx * clampedProx * (isChasing ? 0.24 : 0.14);

    this.proximityGain.gain.setTargetAtTime(targetGain, now, 0.12);
    this.proximityPanner.pan.setTargetAtTime(
      Math.max(-0.95, Math.min(0.95, pan)),
      now,
      0.1
    );
    this.proximityFilter.frequency.setTargetAtTime(
      isChasing ? 290 + clampedProx * 260 : 120 + clampedProx * 120,
      now,
      0.15
    );
  }

  // ==================== DIRECTIONAL WHISPERS ====================

  public playDirectionalWhisper(options: WhisperAudioOptions): void {
    if (!this.settings.whispersEnabled) return;
    const key = options.isMisleading ? 'whisper_false' : 'whisper_true';
    if (!this.canTrigger(key, options.isMisleading ? 1150 : 850, true)) return;
    if (!this.ctx || !this.whisperGain || !this.noiseBuffer) return;

    const now = this.ctx.currentTime;
    const { pan, distanceFactor, isForward, isMisleading } = options;
    const clampedPan = Math.max(-1, Math.min(1, pan));
    const gainLevel = Math.max(0.08, Math.min(0.64, distanceFactor * 0.56));

    this.reserveVoice(0.85);

    const panner = this.ctx.createStereoPanner();
    panner.pan.setValueAtTime(clampedPan, now);
    panner.connect(this.whisperGain);
    if (this.echoInput) {
      const whisperSend = this.ctx.createGain();
      whisperSend.gain.setValueAtTime(0.28, now);
      panner.connect(whisperSend);
      whisperSend.connect(this.echoInput);
    }

    const syllables = isMisleading ? [0, 0.22, 0.44] : [0, 0.34];
    syllables.forEach((offset, idx) => {
      if (!this.ctx || !this.noiseBuffer) return;
      const start = now + offset;
      const duration = isMisleading ? 0.22 : idx === 0 ? 0.28 : 0.42;

      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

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
      f1.Q.setValueAtTime(isMisleading ? 7.5 : 4.4, start);

      const toneFilter = this.ctx.createBiquadFilter();
      toneFilter.type = 'lowpass';
      toneFilter.frequency.setValueAtTime(isForward ? 3900 : 1280, start);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(
        gainLevel * (idx === 1 ? 0.95 : 0.72),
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

    // Subtle ghostly formant resonance
    const ghostOsc = this.ctx.createOscillator();
    const ghostGain = this.ctx.createGain();
    ghostOsc.type = isMisleading ? 'sawtooth' : 'sine';
    ghostOsc.frequency.setValueAtTime(
      isMisleading ? 295 : isForward ? 415 : 262,
      now
    );
    ghostOsc.frequency.linearRampToValueAtTime(
      isMisleading ? 248 : isForward ? 440 : 246,
      now + 0.7
    );

    ghostGain.gain.setValueAtTime(0.0001, now);
    ghostGain.gain.linearRampToValueAtTime(gainLevel * 0.075, now + 0.16);
    ghostGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.78);

    ghostOsc.connect(ghostGain);
    ghostGain.connect(panner);
    ghostOsc.start(now);
    ghostOsc.stop(now + 0.8);
  }

  // ==================== FOOTSTEPS & DISTANT FOOTSTEPS ====================

  public playFootstep(inPuddle = false, isSprinting = false): void {
    if (!this.canTrigger('player_step', isSprinting ? 120 : 170)) return;
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;

    const now = this.ctx.currentTime;
    this.reserveVoice(0.18);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(
      inPuddle
        ? 950 + Math.random() * 350
        : isSprinting
          ? 340 + Math.random() * 140
          : 260 + Math.random() * 120,
      now
    );
    filter.Q.setValueAtTime(inPuddle ? 2.4 : 1.5, now);

    const peak = inPuddle
      ? isSprinting
        ? 0.22
        : 0.17
      : isSprinting
        ? 0.15
        : 0.11;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (inPuddle ? 0.14 : 0.09));

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    src.start(now, Math.random() * 1.5, 0.16);
    src.stop(now + 0.17);
  }

  public playDistantFootsteps(pan = 0, intensity = 0.55): void {
    if (!this.settings.ambienceEnabled) return;
    if (!this.canTrigger('distant_footsteps', 3600)) return;
    if (!this.ctx || !this.ambienceGain || !this.noiseBuffer) return;

    const now = this.ctx.currentTime;
    const steps = 3 + Math.floor(Math.random() * 2); // 3-4 echoing corridor steps
    this.reserveVoice(steps * 0.45);

    const panner = this.ctx.createStereoPanner();
    panner.pan.setValueAtTime(Math.max(-0.95, Math.min(0.95, pan)), now);
    panner.connect(this.ambienceGain);
    if (this.echoInput) {
      panner.connect(this.echoInput);
    }

    const level = Math.max(0.05, Math.min(0.24, intensity * 0.22));
    for (let i = 0; i < steps; i++) {
      const t = now + i * (0.38 + Math.random() * 0.08);
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(340 - i * 25, t);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(level * (1 - i * 0.12), t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(panner);

      src.start(t, Math.random() * 1.4, 0.16);
      src.stop(t + 0.17);
    }
  }

  // ==================== SCARY BREATHING SOUNDS ====================

  public playScaryBreathing(options: BreathingAudioOptions = {}): void {
    const kind = options.kind ?? 'player_panicked';
    if (!this.canTrigger(`breathing_${kind}`, 2300)) return;
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;

    const now = this.ctx.currentTime;
    const pan = Math.max(-0.95, Math.min(0.95, options.pan ?? 0));
    const intensity = Math.max(0.2, Math.min(1, options.intensity ?? 0.65));

    this.reserveVoice(1.4);

    const panner = this.ctx.createStereoPanner();
    panner.pan.setValueAtTime(pan, now);
    panner.connect(this.sfxGain);

    // Inhale followed by shaky exhale
    const phases =
      kind === 'stalker_ragged'
        ? [
            { offset: 0, dur: 0.45, fStart: 320, fEnd: 540, gain: 0.14 * intensity },
            { offset: 0.52, dur: 0.72, fStart: 460, fEnd: 210, gain: 0.19 * intensity },
          ]
        : [
            { offset: 0, dur: 0.34, fStart: 540, fEnd: 820, gain: 0.11 * intensity },
            { offset: 0.4, dur: 0.54, fStart: 690, fEnd: 340, gain: 0.13 * intensity },
          ];

    phases.forEach((ph) => {
      if (!this.ctx || !this.noiseBuffer) return;
      const t = now + ph.offset;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(ph.fStart, t);
      filter.frequency.exponentialRampToValueAtTime(ph.fEnd, t + ph.dur);
      filter.Q.setValueAtTime(kind === 'stalker_ragged' ? 4.8 : 3.2, t);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(ph.gain, t + ph.dur * 0.28);
      env.gain.exponentialRampToValueAtTime(0.0001, t + ph.dur);

      src.connect(filter);
      filter.connect(env);
      env.connect(panner);

      src.start(t, Math.random() * 1.1, ph.dur + 0.05);
      src.stop(t + ph.dur + 0.06);
    });

    // Subtle guttural throat rasp for creature breathing
    if (kind === 'stalker_ragged') {
      const osc = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(92, now + 0.52);
      osc.frequency.linearRampToValueAtTime(70, now + 1.2);

      lfo.frequency.setValueAtTime(8, now + 0.52);
      lfoGain.gain.setValueAtTime(14, now + 0.52);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(280, now + 0.52);

      gain.gain.setValueAtTime(0.0001, now + 0.52);
      gain.gain.linearRampToValueAtTime(0.09 * intensity, now + 0.68);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.24);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(panner);

      osc.start(now + 0.52);
      lfo.start(now + 0.52);
      osc.stop(now + 1.26);
      lfo.stop(now + 1.26);
    }
  }

  // ==================== DOOR CREAKS ====================

  public playDoorCreak(isTrueExit: boolean, pan = 0): void {
    if (!this.canTrigger('door_creak', 350, true)) return;
    if (!this.ctx || !this.sfxGain) return;

    const now = this.ctx.currentTime;
    this.reserveVoice(0.8);

    const panner = this.ctx.createStereoPanner();
    panner.pan.setValueAtTime(Math.max(-0.95, Math.min(0.95, pan)), now);
    panner.connect(this.sfxGain);
    if (this.echoInput) {
      panner.connect(this.echoInput);
    }

    // Metallic latch click transient
    if (this.noiseBuffer) {
      const clickSrc = this.ctx.createBufferSource();
      clickSrc.buffer = this.noiseBuffer;
      const clickFilter = this.ctx.createBiquadFilter();
      clickFilter.type = 'highpass';
      clickFilter.frequency.setValueAtTime(1600, now);
      const clickGain = this.ctx.createGain();
      clickGain.gain.setValueAtTime(0.18, now);
      clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
      clickSrc.connect(clickFilter);
      clickFilter.connect(clickGain);
      clickGain.connect(panner);
      clickSrc.start(now, Math.random(), 0.06);
      clickSrc.stop(now + 0.07);
    }

    // Stick-slip rusty hinge groan (dual detuned oscillators + wobble LFO)
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const wobbleLfo = this.ctx.createOscillator();
    const wobbleGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    const startFreq = isTrueExit ? 142 : 96;
    const endFreq = isTrueExit ? 260 : 66;
    osc1.frequency.setValueAtTime(startFreq, now + 0.03);
    osc1.frequency.exponentialRampToValueAtTime(endFreq, now + 0.62);
    osc2.frequency.setValueAtTime(startFreq * 1.48, now + 0.03);
    osc2.frequency.exponentialRampToValueAtTime(endFreq * 1.41, now + 0.62);

    wobbleLfo.frequency.setValueAtTime(14, now);
    wobbleGain.gain.setValueAtTime(12, now);
    wobbleLfo.connect(wobbleGain);
    wobbleGain.connect(osc1.frequency);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(560, now);
    filter.frequency.linearRampToValueAtTime(420, now + 0.65);
    filter.Q.setValueAtTime(5.5, now);

    gain.gain.setValueAtTime(0.0001, now + 0.03);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.11);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(panner);

    osc1.start(now + 0.03);
    osc2.start(now + 0.03);
    wobbleLfo.start(now + 0.03);
    osc1.stop(now + 0.75);
    osc2.stop(now + 0.75);
    wobbleLfo.stop(now + 0.75);
  }

  // ==================== ENVIRONMENTAL HOSPITAL SOUNDS ====================

  public playHospitalEnvironmentSound(pan = 0): void {
    if (!this.settings.ambienceEnabled) return;
    if (!this.canTrigger('hospital_env', 4200)) return;
    if (!this.ctx || !this.ambienceGain) return;

    const now = this.ctx.currentTime;
    const panner = this.ctx.createStereoPanner();
    panner.pan.setValueAtTime(Math.max(-0.95, Math.min(0.95, pan)), now);
    panner.connect(this.ambienceGain);
    if (this.echoInput) {
      panner.connect(this.echoInput);
    }

    const motif = Math.floor(Math.random() * 4);
    this.reserveVoice(1.8);

    if (motif === 0) {
      // 1. Dripping faucet water drops in tiled ward
      [0, 0.55, 1.12].forEach((off) => {
        if (!this.ctx) return;
        const t = now + off;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1180 + Math.random() * 140, t);
        osc.frequency.exponentialRampToValueAtTime(1890, t + 0.06);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.11, t + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
        osc.connect(gain);
        gain.connect(panner);
        osc.start(t);
        osc.stop(t + 0.1);
      });
    } else if (motif === 1) {
      // 2. Rusty gurney wheel squeak rolling slightly in the dark
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(860, now);
      osc.frequency.linearRampToValueAtTime(920, now + 0.18);
      osc.frequency.linearRampToValueAtTime(790, now + 0.42);
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(900, now);
      filter.Q.setValueAtTime(9, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.075, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(panner);
      osc.start(now);
      osc.stop(now + 0.5);
    } else if (motif === 2) {
      // 3. Distant double EKG clinical monitor pulse
      [0, 0.68].forEach((off) => {
        if (!this.ctx) return;
        const t = now + off;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1046, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.06, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
        osc.connect(gain);
        gain.connect(panner);
        osc.start(t);
        osc.stop(t + 0.2);
      });
    } else {
      // 4. Heavy metal elevator / pipe groan
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(68, now);
      osc.frequency.exponentialRampToValueAtTime(49, now + 1.4);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(220, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.25);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.55);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(panner);
      osc.start(now);
      osc.stop(now + 1.6);
    }
  }

  public playHospitalFlatline(): void {
    if (!this.canTrigger('hospital_flatline', 3500)) return;
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.reserveVoice(1.25);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(988, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.07, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    if (this.echoInput) {
      gain.connect(this.echoInput);
    }
    osc.start(now);
    osc.stop(now + 1.2);
  }

  // ==================== SUDDEN HORROR AUDIO EVENTS ====================

  public playSuddenHorrorEvent(
    kind?: SuddenHorrorEventKind,
    pan = 0
  ): void {
    if (!this.settings.suddenEventsEnabled) return;
    if (!this.canTrigger('horror_event', 4200, true)) return;
    if (!this.ctx || !this.sfxGain) return;

    const chosen: SuddenHorrorEventKind =
      kind ??
      (['metallic_slam', 'dissonant_chord', 'vent_bang', 'whisper_shriek'][
        Math.floor(Math.random() * 4)
      ] as SuddenHorrorEventKind);

    const now = this.ctx.currentTime;
    this.reserveVoice(1.1);

    const panner = this.ctx.createStereoPanner();
    panner.pan.setValueAtTime(Math.max(-0.95, Math.min(0.95, pan)), now);
    panner.connect(this.sfxGain);
    if (this.echoInput) {
      panner.connect(this.echoInput);
    }

    if (chosen === 'metallic_slam' || chosen === 'vent_bang') {
      // Heavy jarring impact + resonant metal clang
      const sub = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(chosen === 'metallic_slam' ? 118 : 165, now);
      sub.frequency.exponentialRampToValueAtTime(34, now + 0.36);
      subGain.gain.setValueAtTime(0.32, now);
      subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      sub.connect(subGain);
      subGain.connect(panner);
      sub.start(now);
      sub.stop(now + 0.44);

      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(980, now);
        filter.Q.setValueAtTime(4.5, now);
        const nGain = this.ctx.createGain();
        nGain.gain.setValueAtTime(0.24, now);
        nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
        src.connect(filter);
        filter.connect(nGain);
        nGain.connect(panner);
        src.start(now, Math.random(), 0.5);
        src.stop(now + 0.52);
      }
    } else if (chosen === 'whisper_shriek') {
      // Sharp phantom shriek breath
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1400, now);
        filter.frequency.exponentialRampToValueAtTime(3100, now + 0.25);
        filter.Q.setValueAtTime(6.5, now);
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.25, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(panner);
        src.start(now, 0.2, 0.65);
        src.stop(now + 0.68);
      }
    } else {
      // Dissonant psychological piano/string cluster
      [155.56, 164.81, 311.13, 466.16].forEach((f) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 0.94, now + 0.85);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1600, now);
        filter.frequency.exponentialRampToValueAtTime(260, now + 0.9);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.11, now + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.92);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(panner);
        osc.start(now);
        osc.stop(now + 0.95);
      });
    }
  }

  // ==================== STANDARD GAMEPLAY & CREATURE SFX ====================

  public playLightFlicker(): void {
    if (!this.canTrigger('flicker', 1400)) return;
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.reserveVoice(0.1);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(120, now);
    gain.gain.setValueAtTime(0.025, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playSuspenseStinger(heavy = false): void {
    if (heavy && !this.settings.suddenEventsEnabled) return;
    if (!this.canTrigger('stinger', heavy ? 1200 : 2800, heavy)) return;
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.reserveVoice(1.0);

    const freqs = heavy ? [110, 116.5, 311] : [220, 233];
    freqs.forEach((f) => {
      if (!this.ctx || !this.sfxGain) return;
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
      gain.gain.linearRampToValueAtTime(heavy ? 0.18 : 0.095, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.98);
    });
  }

  public playDamageHit(): void {
    if (!this.canTrigger('damage', 250, true)) return;
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.reserveVoice(0.4);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.3);
    gain.gain.setValueAtTime(0.42, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.35);

    this.playSuspenseStinger(true);
  }

  public playVictoryChime(): void {
    if (!this.canTrigger('victory', 800, true)) return;
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.reserveVoice(1.4);

    const notes = [293.66, 349.23, 440.0, 587.33];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.11;
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.16, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 1.25);
    });
  }

  public playCardPickup(): void {
    if (!this.canTrigger('card_pickup', 200, true)) return;
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.reserveVoice(0.45);

    [523.25, 659.25].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.08;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.18, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  public playSwitchClick(): void {
    if (!this.canTrigger('switch_click', 80, true)) return;
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.reserveVoice(0.08);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.05);
    gain.gain.setValueAtTime(0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playBatteryPickup(): void {
    if (!this.canTrigger('battery_pickup', 200, true)) return;
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.reserveVoice(0.32);

    [392, 587.33].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.07;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.16, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.27);
    });
  }

  public playLowBatteryWarning(): void {
    if (!this.canTrigger('low_battery', 2000, true)) return;
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.reserveVoice(0.25);

    [0, 0.14].forEach((offset) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      const t = now + offset;
      osc.frequency.setValueAtTime(220, t);
      osc.frequency.exponentialRampToValueAtTime(145, t + 0.09);
      gain.gain.setValueAtTime(0.07, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.11);
    });
  }

  public playPowerRestore(): void {
    if (!this.canTrigger('power_restore', 800, true)) return;
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.reserveVoice(1.3);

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
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 1.25);
  }

  public playElectricalArc(pan = 0): void {
    if (!this.canTrigger('electrical_arc', 450, true)) return;
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    this.reserveVoice(0.35);

    const panner = this.ctx.createStereoPanner();
    panner.pan.setValueAtTime(Math.max(-0.95, Math.min(0.95, pan)), now);
    panner.connect(this.sfxGain);

    // High-voltage arc crackle
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2600, now);
    bp.frequency.exponentialRampToValueAtTime(950, now + 0.24);
    bp.Q.setValueAtTime(3.2, now);

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, now);
    nGain.gain.linearRampToValueAtTime(0.22, now + 0.015);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    src.connect(bp);
    bp.connect(nGain);
    nGain.connect(panner);
    src.start(now, Math.random() * 0.8, 0.28);
    src.stop(now + 0.29);

    // 120Hz transformer buzz burst
    const osc = this.ctx.createOscillator();
    const oGain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(120, now);
    oGain.gain.setValueAtTime(0.11, now);
    oGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.connect(oGain);
    oGain.connect(panner);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playBreakerTrip(pan = 0): void {
    if (!this.canTrigger('breaker_trip', 450, true)) return;
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.reserveVoice(0.45);

    const panner = this.ctx.createStereoPanner();
    panner.pan.setValueAtTime(Math.max(-0.95, Math.min(0.95, pan)), now);
    panner.connect(this.sfxGain);

    // Heavy solenoid clack + power drop
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(185, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.34);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
    osc.connect(gain);
    gain.connect(panner);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  public playBackupEngage(active: boolean): void {
    if (!this.canTrigger('backup_engage', 350, true)) return;
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.reserveVoice(0.55);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(active ? 85 : 195, now);
    osc.frequency.exponentialRampToValueAtTime(active ? 195 : 75, now + 0.42);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.48);
  }

  public playMonsterStep(pan: number, proximity: number): void {
    if (!this.canTrigger('monster_step', 220)) return;
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.reserveVoice(0.28);

    const panner = this.ctx.createStereoPanner();
    panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), now);
    panner.connect(this.sfxGain);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(72, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.22);
    const level = Math.max(0.04, Math.min(0.4, proximity * 0.4));
    gain.gain.setValueAtTime(level, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    osc.connect(gain);
    gain.connect(panner);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playMonsterAlert(isChase: boolean): void {
    if (!this.canTrigger('monster_alert', isChase ? 1800 : 2500, isChase)) return;
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.reserveVoice(0.8);

    const freqs = isChase ? [185, 198, 415] : [98, 104];
    freqs.forEach((f) => {
      if (!this.ctx || !this.sfxGain) return;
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
      gain.gain.linearRampToValueAtTime(isChase ? 0.21 : 0.13, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.75);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.78);
    });
  }

  public playJumpScare(): void {
    if (!this.settings.suddenEventsEnabled) return;
    if (!this.canTrigger('jump_scare', 3500, true)) return;
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.reserveVoice(0.65);

    [130, 138, 390, 587].forEach((f) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.65, now + 0.52);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.58);
    });
  }

  public playHeartbeat(): void {
    if (!this.canTrigger('heartbeat', 420)) return;
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.reserveVoice(0.32);

    [0, 0.16].forEach((offset, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + offset;
      osc.frequency.setValueAtTime(idx === 0 ? 58 : 48, t);
      osc.frequency.exponentialRampToValueAtTime(30, t + 0.12);
      gain.gain.setValueAtTime(idx === 0 ? 0.25 : 0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.14);
    });
  }

  public playPuzzleKeyBeep(isError = false): void {
    if (!this.canTrigger('puzzle_beep', 50, true)) return;
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.reserveVoice(0.2);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = isError ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(isError ? 175 : 740, now);
    if (isError) {
      osc.frequency.linearRampToValueAtTime(120, now + 0.16);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(isError ? 0.14 : 0.1, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (isError ? 0.18 : 0.08));
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playPuzzleSolved(): void {
    if (!this.canTrigger('puzzle_solved', 300, true)) return;
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.reserveVoice(0.75);

    [440, 554.37, 659.25].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.08;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.16, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }

  public playKeyPickup(): void {
    if (!this.canTrigger('key_pickup', 200, true)) return;
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.reserveVoice(0.35);

    [880, 1174.66].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.055;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.22);
    });
  }

  public playRecoveryPickup(kind: 'bandage' | 'painkiller' | 'adrenaline'): void {
    if (!this.canTrigger('recovery_pickup', 200, true)) return;
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.reserveVoice(0.42);

    const notes =
      kind === 'adrenaline'
        ? [493.88, 659.25, 880]
        : kind === 'painkiller'
          ? [392, 523.25]
          : [349.23, 440];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = kind === 'adrenaline' ? 'triangle' : 'sine';
      const t = now + i * 0.065;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.15, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playEvidencePickup(): void {
    if (!this.canTrigger('evidence_pickup', 250, true)) return;
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.reserveVoice(0.5);

    [523.25, 659.25, 987.77].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.07;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.34);
    });
  }

  public playCluePing(): void {
    if (!this.canTrigger('clue_ping', 550, true)) return;
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.reserveVoice(0.3);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1046.5, now);
    osc.frequency.exponentialRampToValueAtTime(1318.5, now + 0.14);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playEndingCue(
    endingId: 'NORMAL_ESCAPE' | 'SECRET_ESCAPE' | 'BAD_ENDING' | 'TRUE_ENDING'
  ): void {
    if (!this.canTrigger('ending_cue', 400, true)) return;
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    this.reserveVoice(2.4);

    const chord =
      endingId === 'TRUE_ENDING'
        ? [261.63, 329.63, 392.0, 523.25, 659.25]
        : endingId === 'SECRET_ESCAPE'
          ? [220.0, 261.63, 329.63, 493.88]
          : endingId === 'BAD_ENDING'
            ? [110.0, 116.54, 155.56]
            : [196.0, 246.94, 293.66, 392.0];

    chord.forEach((freq, idx) => {
      if (!this.ctx || !this.musicGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = endingId === 'BAD_ENDING' ? 'sawtooth' : 'triangle';
      const t = now + idx * (endingId === 'BAD_ENDING' ? 0.18 : 0.12);
      osc.frequency.setValueAtTime(freq, t);
      if (endingId === 'BAD_ENDING') {
        osc.frequency.linearRampToValueAtTime(freq * 0.88, t + 1.4);
      }
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(endingId === 'BAD_ENDING' ? 0.1 : 0.12, t + 0.15);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 2.1);
      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start(t);
      osc.stop(t + 2.15);
    });
  }

  // ==================== DYNAMIC WEATHER AUDIO ====================

  public setStormAmbience(
    rainIntensity: number,
    nearWindowFactor: number
  ): void {
    if (!this.ctx || !this.rainGain || !this.rainFilter) return;
    const now = this.ctx.currentTime;
    const active =
      this.ambienceRunning &&
      !this.settings.muted &&
      this.settings.ambienceEnabled;
    const clampedRain = active ? Math.max(0, Math.min(1, rainIntensity)) : 0;
    const clampedWindow = Math.max(0, Math.min(1, nearWindowFactor));

    const targetGain = clampedRain * (0.14 + clampedWindow * 0.22);
    const targetCutoff = 540 + clampedRain * 380 + clampedWindow * 1450;

    this.rainGain.gain.setTargetAtTime(targetGain, now, 0.22);
    this.rainFilter.frequency.setTargetAtTime(targetCutoff, now, 0.22);
  }

  public setWindowWind(proximity: number, pan: number): void {
    if (!this.ctx || !this.windGain || !this.windPanner || !this.windFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    const active =
      this.ambienceRunning &&
      !this.settings.muted &&
      this.settings.ambienceEnabled;
    const clamped = active ? Math.max(0, Math.min(1, proximity)) : 0;

    this.windGain.gain.setTargetAtTime(clamped * clamped * 0.42, now, 0.14);
    this.windPanner.pan.setTargetAtTime(
      Math.max(-0.95, Math.min(0.95, pan)),
      now,
      0.12
    );
    this.windFilter.frequency.setTargetAtTime(420 + clamped * 340, now, 0.18);
  }

  public playWaterDrip(pan = 0, distanceFactor = 0.6): void {
    if (!this.settings.ambienceEnabled) return;
    if (!this.canTrigger('water_drip', 210)) return;
    if (!this.ctx || !this.ambienceGain) return;

    const now = this.ctx.currentTime;
    const level = Math.max(0.02, Math.min(0.16, distanceFactor * 0.15));
    this.reserveVoice(0.14);

    const panner = this.ctx.createStereoPanner();
    panner.pan.setValueAtTime(Math.max(-0.95, Math.min(0.95, pan)), now);
    panner.connect(this.ambienceGain);
    if (this.echoInput) {
      panner.connect(this.echoInput);
    }

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const baseHz = 1080 + Math.random() * 320;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseHz, now);
    osc.frequency.exponentialRampToValueAtTime(baseHz * 1.72, now + 0.055);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(level, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    osc.connect(gain);
    gain.connect(panner);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playThunder(pan = 0, strength = 0.85): void {
    if (!this.settings.ambienceEnabled) return;
    if (!this.canTrigger('thunder', 2800, true)) return;
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;

    const now = this.ctx.currentTime;
    const s = Math.max(0.3, Math.min(1, strength));
    this.reserveVoice(2.9);

    const panner = this.ctx.createStereoPanner();
    panner.pan.setValueAtTime(Math.max(-0.9, Math.min(0.9, pan)), now);
    panner.connect(this.sfxGain);
    if (this.echoInput) {
      panner.connect(this.echoInput);
    }

    // 1. Sub-bass pressure boom
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(68, now);
    sub.frequency.exponentialRampToValueAtTime(26, now + 1.15);
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(0.32 * s, now + 0.04);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);
    sub.connect(subGain);
    subGain.connect(panner);
    sub.start(now);
    sub.stop(now + 1.4);

    // 2. Rolling storm noise rumble
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520 * s + 180, now);
    filter.frequency.exponentialRampToValueAtTime(95, now + 2.6);

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, now);
    nGain.gain.linearRampToValueAtTime(0.42 * s, now + 0.08);
    nGain.gain.linearRampToValueAtTime(0.24 * s, now + 0.75);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.75);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(panner);
    noise.start(now, Math.random() * 0.3, 2.8);
    noise.stop(now + 2.85);
  }

  public playObjectDrop(pan = 0): void {
    if (!this.canTrigger('object_drop', 220, true)) return;
    if (!this.ctx || !this.sfxGain) return;

    const now = this.ctx.currentTime;
    this.reserveVoice(0.65);

    const panner = this.ctx.createStereoPanner();
    panner.pan.setValueAtTime(Math.max(-0.95, Math.min(0.95, pan)), now);
    panner.connect(this.sfxGain);
    if (this.echoInput) {
      panner.connect(this.echoInput);
    }

    const bounces = [
      { delay: 0, gain: 0.32, freq: 1380, endFreq: 860 },
      { delay: 0.095, gain: 0.19, freq: 1520, endFreq: 980 },
      { delay: 0.195, gain: 0.1, freq: 1640, endFreq: 1120 },
    ];

    bounces.forEach((b) => {
      if (!this.ctx) return;
      const t = now + b.delay;

      // Sharp glass/metal clink
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(b.freq, t);
      osc.frequency.exponentialRampToValueAtTime(b.endFreq, t + 0.085);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(b.gain, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);

      osc.connect(g);
      g.connect(panner);
      osc.start(t);
      osc.stop(t + 0.12);

      // Brittle impact crack transient
      if (this.noiseBuffer) {
        const noise = this.ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2150, t);
        bp.Q.setValueAtTime(2.6, t);
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.0001, t);
        ng.gain.linearRampToValueAtTime(b.gain * 0.72, t + 0.003);
        ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);

        noise.connect(bp);
        bp.connect(ng);
        ng.connect(panner);
        noise.start(t, Math.random() * 0.2, 0.07);
        noise.stop(t + 0.08);
      }
    });
  }

  private playDistantCorridorSound(): void {
    if (!this.settings.ambienceEnabled) return;
    if (!this.canTrigger('distant_corridor', 4200)) return;
    if (!this.ctx || !this.ambienceGain) return;

    const now = this.ctx.currentTime;
    this.reserveVoice(1.6);

    const panner = this.ctx.createStereoPanner();
    panner.pan.setValueAtTime(Math.random() * 1.6 - 0.8, now);
    panner.connect(this.ambienceGain);
    if (this.echoInput) {
      panner.connect(this.echoInput);
    }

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
    gain.gain.linearRampToValueAtTime(0.2, now + 0.35);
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
