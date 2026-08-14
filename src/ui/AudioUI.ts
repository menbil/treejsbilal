import type { AudioAnalyser } from '../AudioAnalyser.ts';
import { DEFAULT_TRACKS } from '../config.ts';
import type { HintsUI } from './HintsUI.ts';

/** Wires the audio drop-zone, track picker, transport controls and track-intro/zoom UI. */
export class AudioUI {
  private readonly _audio: AudioAnalyser;
  private readonly _hints: HintsUI;

  private readonly _audioZone: HTMLElement;
  private readonly _audioInput: HTMLInputElement;
  private readonly _playBtn: HTMLElement;
  private readonly _ctrls: HTMLElement;
  private readonly _tiEl: HTMLElement;
  private readonly _tiTitle: HTMLElement;
  private readonly _tiArtist: HTMLElement;
  private readonly _tzTitle: HTMLElement;
  private readonly _tzArtist: HTMLElement;

  constructor(audio: AudioAnalyser, hints: HintsUI) {
    this._audio = audio;
    this._hints = hints;

    this._audioZone  = document.getElementById('audio-zone')!;
    this._audioInput = document.getElementById('audio-input') as HTMLInputElement;
    this._playBtn    = document.getElementById('play-btn')!;
    this._ctrls      = document.getElementById('audio-controls')!;
    this._tiEl       = document.getElementById('track-intro')!;
    this._tiTitle    = document.getElementById('ti-title')!;
    this._tiArtist   = document.getElementById('ti-artist')!;
    this._tzTitle    = document.getElementById('tz-title')!;
    this._tzArtist   = document.getElementById('tz-artist')!;

    this._setupTrackButtons();
    this._setupDropZone();
    this._setupControls();
  }

  /** Reveal the track picker once the loader has faded out. */
  reveal() {
    setTimeout(() => this._audioZone.classList.remove('hidden'), 500);
  }

  private _showTrackIntro(title: string, artist: string) {
    this._tiTitle.textContent  = title;
    this._tiArtist.textContent = artist;

    // Force the animation to restart even if a previous intro is mid-flight
    this._tiEl.classList.remove('show');
    void this._tiEl.offsetWidth; // force reflow
    this._tiEl.classList.add('show');
    setTimeout(() => this._tiEl.classList.remove('show'), 4000);
  }

  private _showNowPlaying(title: string, artist: string) {
    this._tzTitle.textContent  = title;
    this._tzArtist.textContent = artist;
  }

  private _onTrackStarted(title: string, artist: string) {
    this._audioZone.classList.add('hidden');
    this._ctrls.classList.remove('hidden');
    this._showNowPlaying(title, artist);
    this._showTrackIntro(title, artist);
    this._hints.flashScrollHint();
  }

  private _setupTrackButtons() {
    document.querySelectorAll<HTMLButtonElement>('.track-btn').forEach(btn => {
      const idx   = parseInt(btn.dataset['idx'] ?? '0');
      const track = DEFAULT_TRACKS[idx];
      if (track) btn.textContent = track.title;

      btn.addEventListener('click', async () => {
        const t = DEFAULT_TRACKS[idx];
        if (!t) return;
        const orig = btn.textContent ?? '';
        btn.textContent = '\u00b7\u00b7\u00b7';
        btn.disabled = true;
        const ok = await this._audio.loadUrl(t.url);
        if (ok) {
          this._audio.play();
          this._onTrackStarted(t.title, t.artist);
        } else {
          btn.textContent = orig;
          btn.disabled = false;
        }
      });
    });
  }

  private async _startFromFile(file: File) {
    await this._audio.loadFile(file);
    this._audio.play();
    this._onTrackStarted(file.name.replace(/\.[^.]+$/, ''), '');
  }

  private _setupDropZone() {
    this._audioZone.addEventListener('dragover', e => e.preventDefault());
    this._audioZone.addEventListener('drop', async e => {
      e.preventDefault();
      const file = e.dataTransfer?.files[0];
      if (file) await this._startFromFile(file);
    });
    document.getElementById('audio-upload-btn')!.addEventListener('click', () => this._audioInput.click());
    document.getElementById('audio-skip')!.addEventListener('click', e => {
      e.stopPropagation();
      this._audioZone.classList.add('hidden');
    });
    this._audioInput.addEventListener('change', async e => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (file) await this._startFromFile(file);
    });
  }

  private _setupControls() {
    this._playBtn.addEventListener('click', () => {
      this._audio.toggle();
      this._playBtn.textContent = this._audio.isPlaying ? '\u275a\u275a' : '\u25b6';
    });

    document.getElementById('change-btn')!.addEventListener('click', () => {
      document.querySelectorAll<HTMLButtonElement>('.track-btn').forEach(btn => {
        btn.disabled = false;
        const idx   = parseInt(btn.dataset['idx'] ?? '0');
        const track = DEFAULT_TRACKS[idx];
        if (track) btn.textContent = track.title;
      });
      this._ctrls.classList.add('hidden');
      this._audioZone.classList.remove('hidden');
    });

    window.addEventListener('keydown', e => {
      if (e.code === 'Space' && !e.repeat && this._audio.hasBuffer) {
        e.preventDefault();
        this._audio.toggle();
        this._playBtn.textContent = this._audio.isPlaying ? '\u275a\u275a' : '\u25b6';
      }
    });
  }

  get isMenuOpen(): boolean {
    return !this._audioZone.classList.contains('hidden');
  }
}
