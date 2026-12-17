// Studio-rendered Web Audio sound engine for Blue Truck Blast.
// Features a 4-station GTA-style in-truck FM radio (Synthwave, Vaporwave,
// Holiday Jingle, 80s Arena Rock) plus realistic diesel delivery truck engine,
// tire screech, air brakes, kraft-paper grocery bag foley, and crash samples.

export type RadioStationId = 'vice' | 'vaporwave' | 'xmas' | 'rock';

export interface RadioStation {
  id: RadioStationId;
  name: string;
  subtitle: string;
  color: string;
}

export const RADIO_STATIONS: RadioStation[] = [
  { id: 'vice', name: 'VICE FM', subtitle: '80S SYNTHWAVE', color: '#22e6ff' },
  { id: 'vaporwave', name: 'PALM WAVE', subtitle: 'SUNSET VAPORWAVE', color: '#ff7eb3' },
  { id: 'xmas', name: 'HOLIDAY 104', subtitle: 'SLEIGH BELL CRUISE', color: '#4ade80' },
  { id: 'rock', name: 'TURBO ROCK', subtitle: '80S ARENA ROCK', color: '#ffd166' },
];

type SoundKey =
  | 'radio_vice'
  | 'radio_vaporwave'
  | 'radio_xmas'
  | 'radio_rock'
  | 'radioTune'
  | 'engine'
  | 'screech'
  | 'horn'
  | 'airBrake'
  | 'toss'
  | 'porchHit'
  | 'bullseye'
  | 'splat'
  | 'crash';

const BASE = import.meta.env.BASE_URL;

const AUDIO_URLS: Record<SoundKey, string> = {
  radio_vice: `${BASE}audio/vice-palm-cruise.mp3`,
  radio_vaporwave: `${BASE}audio/miami-vaporwave.mp3`,
  radio_xmas: `${BASE}audio/miami-xmas-jingle.mp3`,
  radio_rock: `${BASE}audio/miami-80s-rock.mp3`,
  radioTune: `${BASE}audio/radio-tune.mp3`,
  engine: `${BASE}audio/truck-engine-loop.mp3`,
  screech: `${BASE}audio/tire-screech-loop.mp3`,
  horn: `${BASE}audio/truck-horn.mp3`,
  airBrake: `${BASE}audio/air-brake.mp3`,
  toss: `${BASE}audio/bag-toss.mp3`,
  porchHit: `${BASE}audio/bag-porch-hit.mp3`,
  bullseye: `${BASE}audio/bag-bullseye.mp3`,
  splat: `${BASE}audio/bag-splat.mp3`,
  crash: `${BASE}audio/truck-crash.mp3`,
};

function stationKey(id: RadioStationId): SoundKey {
  return `radio_${id}` as SoundKey;
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;

  private buffers = new Map<SoundKey, AudioBuffer>();
  private loadingStarted = false;

  // Continuous loops
  private musicSrc: AudioBufferSourceNode | null = null;
  private musicWantsPlay = false;
  private stationIndex = 0;

  private engineSrc: AudioBufferSourceNode | null = null;
  private engineGain: GainNode | null = null;

  private screechSrc: AudioBufferSourceNode | null = null;
  private screechGain: GainNode | null = null;

  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;

  private lastAirBrakeAt = 0;

  muted = false;
  musicEnabled = true;

  getStation(): RadioStation {
    return RADIO_STATIONS[this.stationIndex];
  }

  private ensure(): AudioContext | null {
    if (!this.ctx && typeof window !== 'undefined') {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      const ctx = new AC();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.85;
      master.connect(ctx.destination);
      this.master = master;

      const sfxBus = ctx.createGain();
      sfxBus.gain.value = 0.95;
      sfxBus.connect(master);
      this.sfxBus = sfxBus;

      const musicBus = ctx.createGain();
      musicBus.gain.value = this.musicEnabled ? 0.36 : 0;
      musicBus.connect(master);
      this.musicBus = musicBus;

      const turboOsc = ctx.createOscillator();
      turboOsc.type = 'sine';
      turboOsc.frequency.value = 1650;
      const turboGain = ctx.createGain();
      turboGain.gain.value = 0;
      turboOsc.connect(turboGain).connect(sfxBus);
      turboOsc.start();
      this.turboOsc = turboOsc;
      this.turboGain = turboGain;

      this.preloadAll(ctx);
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private preloadAll(ctx: AudioContext) {
    if (this.loadingStarted) return;
    this.loadingStarted = true;

    (Object.entries(AUDIO_URLS) as [SoundKey, string][]).forEach(([key, url]) => {
      fetch(url)
        .then((r) => r.arrayBuffer())
        .then((arr) => ctx.decodeAudioData(arr))
        .then((buf) => {
          this.buffers.set(key, buf);
          if (key === 'engine') this.startEngineLoop(ctx, buf);
          if (key === 'screech') this.startScreechLoop(ctx, buf);
          if (
            key === stationKey(this.getStation().id) &&
            this.musicWantsPlay &&
            this.musicEnabled &&
            !this.muted
          ) {
            this.startMusicLoop(ctx, buf);
          }
        })
        .catch(() => {
          // Ignore individual load failures gracefully
        });
    });
  }

  private startEngineLoop(ctx: AudioContext, buf: AudioBuffer) {
    if (this.engineSrc || !this.sfxBus) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(gain).connect(this.sfxBus);
    src.start();
    this.engineSrc = src;
    this.engineGain = gain;
  }

  private startScreechLoop(ctx: AudioContext, buf: AudioBuffer) {
    if (this.screechSrc || !this.sfxBus) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(gain).connect(this.sfxBus);
    src.start();
    this.screechSrc = src;
    this.screechGain = gain;
  }

  private stopCurrentMusicSource() {
    if (this.musicSrc) {
      try {
        this.musicSrc.stop();
      } catch {
        // already stopped
      }
      this.musicSrc.disconnect();
      this.musicSrc = null;
    }
  }

  private startMusicLoop(ctx: AudioContext, buf: AudioBuffer) {
    this.stopCurrentMusicSource();
    if (!this.musicBus) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(this.musicBus);
    src.start();
    this.musicSrc = src;
  }

  setMuted(m: boolean) {
    this.muted = m;
    const ctx = this.ctx;
    if (this.master && ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.85, ctx.currentTime, 0.04);
    }
  }

  toggleMusic(): boolean {
    this.musicEnabled = !this.musicEnabled;
    const ctx = this.ensure();
    if (this.musicBus && ctx) {
      this.musicBus.gain.setTargetAtTime(this.musicEnabled ? 0.36 : 0, ctx.currentTime, 0.08);
    }
    if (this.musicEnabled && this.musicWantsPlay) {
      this.startMusic();
    }
    return this.musicEnabled;
  }

  /** Cycles to the next FM radio station with a brief static tuning blip! */
  nextStation(): RadioStation {
    this.stationIndex = (this.stationIndex + 1) % RADIO_STATIONS.length;
    const station = this.getStation();
    this.musicEnabled = true;
    const ctx = this.ensure();
    this.playSample('radioTune', 0.42, 0.96 + Math.random() * 0.08);
    if (ctx && this.musicBus) {
      this.musicBus.gain.setTargetAtTime(0.36, ctx.currentTime, 0.06);
      if (this.musicWantsPlay) {
        const buf = this.buffers.get(stationKey(station.id));
        if (buf) this.startMusicLoop(ctx, buf);
        else this.stopCurrentMusicSource();
      }
    }
    return station;
  }

  startMusic() {
    this.musicWantsPlay = true;
    const ctx = this.ensure();
    if (!ctx) return;
    if (this.musicBus) {
      this.musicBus.gain.setTargetAtTime(this.musicEnabled ? 0.36 : 0, ctx.currentTime, 0.12);
    }
    const buf = this.buffers.get(stationKey(this.getStation().id));
    if (buf && !this.musicSrc) {
      this.startMusicLoop(ctx, buf);
    }
  }

  stopMusic() {
    this.musicWantsPlay = false;
    this.stopCurrentMusicSource();
  }

  /** Smoothly modulates diesel delivery truck RPM, turbo spool, and tire screech per frame. */
  updateDriving(speedNorm: number, throttleOn: boolean, boosting: boolean, slipNorm: number, active: boolean) {
    const ctx = this.ctx;
    if (this.muted || !ctx) return;
    const t = ctx.currentTime;
    const s = Math.max(0, Math.min(1.4, speedNorm));

    if (this.engineSrc && this.engineGain) {
      const gearPitch = 0.78 + s * 0.92 + (boosting ? 0.28 : 0);
      this.engineSrc.playbackRate.setTargetAtTime(gearPitch, t, 0.06);
      const engVol = active ? (boosting ? 0.42 : throttleOn ? 0.32 : 0.17) : 0;
      this.engineGain.gain.setTargetAtTime(engVol, t, 0.08);
    }

    if (this.screechSrc && this.screechGain) {
      const skidTarget = active && slipNorm > 0.24 ? Math.min(0.26, (slipNorm - 0.24) * 0.35) : 0;
      this.screechGain.gain.setTargetAtTime(skidTarget, t, 0.06);
      this.screechSrc.playbackRate.setTargetAtTime(0.92 + Math.min(0.3, s * 0.22), t, 0.08);
    }

    if (this.turboOsc && this.turboGain) {
      const turboVol = active && boosting ? 0.045 : 0;
      this.turboGain.gain.setTargetAtTime(turboVol, t, 0.09);
      this.turboOsc.frequency.setTargetAtTime(1500 + s * 1100, t, 0.08);
    }
  }

  private playSample(key: SoundKey, gain = 0.75, rate = 1.0) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx || !this.sfxBus) return;
    const buf = this.buffers.get(key);
    if (!buf) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(g).connect(this.sfxBus);
    src.start();
  }

  private tone(freq: number, endFreq: number, duration: number, type: OscillatorType = 'sine', gainPeak = 0.14, delay = 0) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx || !this.sfxBus) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + duration);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainPeak, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(g).connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  horn() {
    this.playSample('horn', 0.55, 0.98 + Math.random() * 0.04);
  }

  airBrake() {
    const now = performance.now();
    if (now - this.lastAirBrakeAt < 1800) return;
    this.lastAirBrakeAt = now;
    this.playSample('airBrake', 0.38, 0.95 + Math.random() * 0.1);
  }

  toss() {
    this.playSample('toss', 0.36, 0.93 + Math.random() * 0.14);
  }

  delivery(combo: number) {
    const rate = 1.0 + Math.min(combo, 7) * 0.04;
    this.playSample('porchHit', 0.42, rate);
  }

  bullseye(combo: number) {
    const rate = 1.0 + Math.min(combo, 7) * 0.035;
    this.playSample('bullseye', 0.48, rate);
  }

  splat() {
    this.playSample('splat', 0.36, 0.95 + Math.random() * 0.1);
  }

  crash() {
    this.playSample('crash', 0.85, 0.94 + Math.random() * 0.12);
  }

  bark() {
    // Punchy double watchdog bark!
    this.tone(360, 175, 0.11, 'sawtooth', 0.16, 0);
    this.tone(410, 190, 0.12, 'sawtooth', 0.16, 0.15);
  }

  restock() {
    // Satisfying warehouse reload chime
    this.tone(440, 554, 0.1, 'triangle', 0.16, 0);
    this.tone(554, 659, 0.1, 'triangle', 0.16, 0.08);
    this.tone(659, 880, 0.18, 'sine', 0.18, 0.16);
  }

  emptyBuzz() {
    this.tone(155, 120, 0.14, 'square', 0.1, 0);
  }

  countdownBeep(final = false) {
    this.tone(final ? 880 : 660, final ? 880 : 660, final ? 0.25 : 0.09, 'square', 0.1);
  }

  shiftEnd() {
    this.stopMusic();
    this.tone(523, 523, 0.14, 'triangle', 0.16, 0);
    this.tone(659, 659, 0.14, 'triangle', 0.16, 0.12);
    this.tone(784, 784, 0.16, 'triangle', 0.16, 0.24);
    this.tone(1046, 1046, 0.35, 'sine', 0.18, 0.38);
  }
}

export const sfx = new SoundEngine();
