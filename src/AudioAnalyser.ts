/**
 * Web Audio API wrapper — frequency band analysis + beat detection.
 * Exposes normalised [0…1] values for bass / mid / treble / beat each frame.
 *
 * Usage:
 *   const a = new AudioAnalyser();
 *   await a.loadFile(file);   // or a.loadUrl(url)
 *   a.play();
 *   // in animation loop:
 *   a.update();
 *   console.log(a.bass, a.beat);
 */
export class AudioAnalyser {
  private _ctx:      AudioContext | null = null;
  private _analyser: AnalyserNode  | null = null;
  private _source:   AudioBufferSourceNode | null = null;
  private _gain:     GainNode      | null = null;
  private _buffer:   AudioBuffer   | null = null;
  private _data:     Uint8Array<ArrayBuffer> = new Uint8Array(0) as Uint8Array<ArrayBuffer>;

  private _startedAt = 0;
  private _pausedAt  = 0;
  private _prevBass  = 0;

  isPlaying = false;
  hasBuffer = false;

  /** Normalised frequency band energies [0…1] */
  bass    = 0;
  mid     = 0;
  treble  = 0;
  overall = 0;
  /** Instantaneous beat [0…1] — spikes on bass onset, decays quickly */
  beat    = 0;

  // ── Loading ──────────────────────────────────────────────────────────────

  async loadFile(file: File): Promise<void> {
    this._ensureCtx();
    this._stopChain();
    this.isPlaying = false;
    this._pausedAt  = 0;
    const ab = await file.arrayBuffer();
    this._buffer = await this._ctx!.decodeAudioData(ab);
    this.hasBuffer = true;
  }

  async loadUrl(url: string): Promise<boolean> {
    try {
      const resp = await fetch(encodeURI(url));
      if (!resp.ok) return false;
      this._ensureCtx();
      this._stopChain();
      this.isPlaying = false;
      this._pausedAt  = 0;
      const ab = await resp.arrayBuffer();
      this._buffer = await this._ctx!.decodeAudioData(ab);
      this.hasBuffer = true;
      return true;
    } catch {
      return false;
    }
  }

  // ── Playback ─────────────────────────────────────────────────────────────

  play() {
    const buffer = this._buffer;
    if (!buffer || this.isPlaying) return;

    const ctx = this._ctx!;
    if (ctx.state === 'suspended') void ctx.resume();

    this._analyser = ctx.createAnalyser();
    this._analyser.fftSize = 1024;
    this._analyser.smoothingTimeConstant = 0.82;
    this._data = new Uint8Array(this._analyser.frequencyBinCount) as Uint8Array<ArrayBuffer>;

    this._gain = ctx.createGain();
    this._gain.gain.value = 1.0;

    this._source = ctx.createBufferSource();
    this._source.buffer = buffer;
    this._source.loop = true;

    this._source.connect(this._analyser);
    this._analyser.connect(this._gain);
    this._gain.connect(ctx.destination);

    const offset = this._pausedAt % buffer.duration;
    this._source.start(0, offset);
    this._startedAt = ctx.currentTime - offset;
    this.isPlaying  = true;
  }

  pause() {
    if (!this._ctx || !this._source || !this.isPlaying) return;
    this._pausedAt = this._ctx.currentTime - this._startedAt;
    try { this._source.stop(); } catch { /* already stopped */ }
    this._stopChain();
    this.isPlaying = false;
  }

  toggle() {
    if (this.isPlaying) this.pause();
    else this.play();
  }

  // ── Per-frame analysis ───────────────────────────────────────────────────

  update() {
    if (!this._analyser || !this.isPlaying) {
      this.bass    *= 0.88;
      this.mid     *= 0.88;
      this.treble  *= 0.88;
      this.overall *= 0.88;
      this.beat    *= 0.85;
      return;
    }

    this._analyser.getByteFrequencyData(this._data);

    const avg = (lo: number, hi: number): number => {
      let s = 0;
      for (let i = lo; i < hi; i++) s += this._data[i];
      return s / ((hi - lo) * 255);
    };

    // Bins tuned for 44.1 kHz / fftSize=1024 → ~86 Hz / bin
    this.bass    = avg(0,  5);             //    0 – 430 Hz
    this.mid     = avg(5,  26);            //  430 – 2237 Hz
    this.treble  = avg(26, 85);            // 2237 – 7310 Hz
    this.overall = avg(0, this._data.length);

    // Beat: bass energy spike above previous threshold
    if (this.bass > 0.5 && this.bass > this._prevBass * 1.22) {
      this.beat = Math.min(this.bass * 1.5, 1);
    } else {
      this.beat *= 0.87;
    }
    this._prevBass = this.bass;
  }

  // ── Cleanup ──────────────────────────────────────────────────────────────

  dispose() {
    this._stopChain();
    void this._ctx?.close();
  }

  // ── Private ──────────────────────────────────────────────────────────────

  private _ensureCtx() {
    if (this._ctx) return;
    const Ctx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this._ctx = new Ctx();
  }

  private _stopChain() {
    this._source?.disconnect();
    this._analyser?.disconnect();
    this._gain?.disconnect();
    this._source   = null;
    this._analyser = null;
    this._gain     = null;
  }
}
