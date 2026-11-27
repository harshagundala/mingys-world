// A brushed rail rhythm, a muted upright bass and a few notes of dining-car piano.
const chords = [
  [48, 55, 60, 64, 67, 71],
  [45, 52, 57, 60, 64, 67],
  [50, 57, 62, 65, 69, 72],
  [43, 50, 59, 62, 65, 69],
];
const beats = [0, 0.63, 1.02, 1.61];
class DiningCarSound {
  ctx: AudioContext | null = null;
  private output: GainNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private bar = 0;
  enabled = true;
  private prepare() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.output = this.ctx.createGain();
      this.output.gain.value = 0.45;
      this.output.connect(this.ctx.destination);
    }
    return this.ctx;
  }
  start() {
    if (!this.enabled || document.hidden) return;
    try {
      const ctx = this.prepare();
      void ctx.resume().catch(() => {});
      if (this.timer !== null) return;
      this.timer = setInterval(() => this.playBar(), 3320);
      this.playBar();
    } catch {
      /* Audio is optional on restricted browsers. */
    }
  }
  pause() {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    if (this.ctx) void this.ctx.suspend().catch(() => {});
  }
  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (enabled) this.start();
    else this.pause();
  }
  private note(
    midi: number,
    when: number,
    duration: number,
    amplitude: number,
    type: OscillatorType = "sine",
  ) {
    const ctx = this.ctx;
    if (!ctx || !this.output) return;
    const oscillator = ctx.createOscillator(),
      volume = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    volume.gain.setValueAtTime(0.0001, when);
    volume.gain.exponentialRampToValueAtTime(amplitude, when + 0.016);
    volume.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    oscillator.connect(volume).connect(this.output);
    oscillator.start(when);
    oscillator.stop(when + duration + 0.03);
    oscillator.onended = () => {
      oscillator.disconnect();
      volume.disconnect();
    };
  }
  private playBar() {
    const ctx = this.ctx;
    if (!ctx || document.hidden || !this.enabled) return;
    const when = ctx.currentTime + 0.03;
    const chord = chords[this.bar++ % chords.length];
    this.note(chord[0] - 12, when, 1.35, 0.13, "triangle");
    this.note(chord[1] - 12, when + 1.66, 1.1, 0.09, "triangle");
    for (let i = 2; i < 5; i++)
      this.note(chord[i], when + 0.55 + i * 0.018, 1.6, 0.025, "triangle");
    this.note(chord[5], when + (this.bar % 2 ? 2.35 : 2.68), 1.37, 0.028);
    for (const beat of beats) {
      this.note(40, when + beat, 0.046, 0.041, "triangle");
      this.note(44, when + 1.66 + beat, 0.048, 0.035, "triangle");
    }
  }
  cue = (event: Event) => {
    if (
      !this.enabled ||
      document.hidden ||
      !this.ctx ||
      this.ctx.state !== "running"
    )
      return;
    const when = this.ctx.currentTime + 0.005;
    const kind: string = (event as CustomEvent).detail;
    if (kind === "bell-low" || kind === "bell-high") {
      const pitch = kind === "bell-low" ? 67 : 79;
      this.note(pitch, when, 1.08, 0.17);
      this.note(pitch + 19.1, when, 0.52, 0.047);
      this.note(pitch + 27.2, when, 0.29, 0.035);
      return;
    }
    const notes =
      kind === "serve"
        ? [67, 72, 76]
        : kind === "arrive"
          ? [72, 69, 67, 72]
          : kind === "bell"
            ? [84, 91]
            : kind === "pass"
              ? [62, 69]
              : kind === "pour"
                ? [64, 67]
                : [kind === "chop" ? 34 : 52];
    notes.forEach((n, i) =>
      this.note(
        n,
        when + i * 0.09,
        notes.length > 1 ? 0.55 : 0.1,
        0.09,
        kind === "chop" ? "triangle" : "sine",
      ),
    );
  };
}
export const trainSound = new DiningCarSound();
