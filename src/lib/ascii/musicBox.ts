// Lightweight Web Audio API Music-Box player ("We Wish You a Merry Christmas")

const NOTES: Array<[number, number]> = [
  // [frequency Hz, beats]
  [392.0, 1], // G4
  [523.25, 1], // C5
  [523.25, 0.5],
  [587.33, 0.5], // D5
  [523.25, 0.5],
  [493.88, 0.5], // B4
  [440.0, 1], // A4
  [440.0, 1],
  [440.0, 1],
  [587.33, 1], // D5
  [587.33, 0.5],
  [659.25, 0.5], // E5
  [587.33, 0.5],
  [523.25, 0.5],
  [493.88, 1], // B4
  [392.0, 1], // G4
  [392.0, 1],
  [659.25, 1], // E5
  [659.25, 0.5],
  [698.46, 0.5], // F5
  [659.25, 0.5],
  [587.33, 0.5],
  [523.25, 1], // C5
  [440.0, 1], // A4
  [392.0, 0.5],
  [392.0, 0.5],
  [440.0, 1],
  [587.33, 1],
  [493.88, 1],
  [523.25, 2],
];

export class MusicBoxPlayer {
  private ctx: AudioContext | null = null;
  private timer: number | null = null;
  private step = 0;
  private playing = false;

  isPlaying() {
    return this.playing;
  }

  start() {
    if (this.playing) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }

    this.playing = true;
    this.step = 0;
    this.scheduleNext();
  }

  private scheduleNext() {
    if (!this.playing || !this.ctx) return;

    const [freq, beats] = NOTES[this.step % NOTES.length];
    this.playChime(freq);
    this.step++;

    const ms = beats * 420;
    this.timer = window.setTimeout(() => {
      this.scheduleNext();
    }, ms);
  }

  private playChime(freq: number) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const oscOver = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);

    oscOver.type = "triangle";
    oscOver.frequency.setValueAtTime(freq * 2, now);

    const overGain = this.ctx.createGain();
    overGain.gain.setValueAtTime(0.18, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 1.15);

    osc.connect(gain);
    oscOver.connect(overGain);
    overGain.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    oscOver.start(now);
    osc.stop(now + 1.2);
    oscOver.stop(now + 1.2);
  }

  stop() {
    this.playing = false;
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  dispose() {
    this.stop();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
