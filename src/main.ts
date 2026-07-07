import './style.css';
import * as THREE from 'three';
import { GifPlane }      from './GifPlane.ts';
import { MouseTracker }  from './MouseTracker.ts';
import { PostFX }        from './PostFX.ts';
import { decodeGif, type GifData } from './GifDecoder.ts';
import { AudioAnalyser } from './AudioAnalyser.ts';
import { ScrollTracker } from './ScrollTracker.ts';
import { RoseSystem }    from './RoseSystem.ts';
import { loadGifUrls, PLANE_CONFIG, DEFAULT_TRACKS } from './config.ts';

function setLoaderProgress(pct: number) {
  const fill = document.querySelector<HTMLElement>('.loader-fill');
  if (fill) fill.style.width = `${Math.round(pct * 100)}%`;
}

function hideLoader() {
  const el = document.getElementById('loader');
  if (el) {
    el.classList.add('hidden');
    setTimeout(() => el.remove(), 700);
  }
}

// ── Text reveal system ────────────────────────────────────────────────────────────
// Reads .scroll-text[data-at] elements from HTML and shows them when
// scroll.brightness crosses the threshold. Add data-invert="true" for
// the full-screen negative effect.
class TextSystem {
  private readonly _items: { el: HTMLElement; at: number; invert: boolean }[];
  private _prevIdx = -1;
  invertValue      = 0;
  private _invertTarget = 0;

  constructor() {
    this._items = [...document.querySelectorAll<HTMLElement>('.scroll-text')].map(el => ({
      el,
      at:     parseFloat(el.dataset['at'] ?? '0'),
      invert: el.dataset['invert'] === 'true',
    }));
  }

  get thresholds(): number[] {
    return this._items.map(it => it.at);
  }

  update(brightness: number, delta: number) {
    // Find which text zone (if any) the current brightness falls into
    let idx = -1;
    for (let i = 0; i < this._items.length; i++) {
      if (Math.abs(brightness - this._items[i].at) < 0.065) { idx = i; break; }
    }
    if (idx !== this._prevIdx) {
      if (this._prevIdx >= 0) this._items[this._prevIdx].el.classList.remove('active');
      if (idx >= 0) {
        this._items[idx].el.classList.add('active');
        this._invertTarget = this._items[idx].invert ? 1 : 0;
      } else {
        this._invertTarget = 0;
      }
      this._prevIdx = idx;
    }
    this.invertValue += (this._invertTarget - this.invertValue) * (1 - Math.exp(-5 * delta));
  }
}

async function main() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x020206);

  // ─ Rose scene: transparent background, rendered on its own canvas ABOVE the GIFs
  const roseScene = new THREE.Scene();
  roseScene.add(new THREE.AmbientLight(0x1a000e, 1.5));
  const roseFill = new THREE.PointLight(0xffccee, 4.5, 22);
  roseFill.position.set(0, 4, 7);
  roseScene.add(roseFill);
  const roseRim = new THREE.PointLight(0xffffff, 1.5, 14);
  roseRim.position.set(-4, 2, 4);
  roseScene.add(roseRim);
  const mouseLight = new THREE.PointLight(0xff85c2, 2.0, 18);
  roseScene.add(mouseLight);
  const roseDynamic = new THREE.PointLight(0xff69b4, 0, 25);
  roseDynamic.position.set(0, 0, 6);
  roseScene.add(roseDynamic);

  const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.z = 8;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  renderer.domElement.id = 'gif-canvas';
  document.body.appendChild(renderer.domElement);

  // ─ Rose renderer: separate transparent canvas sitting ON TOP of the GIF canvas
  const roseRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  roseRenderer.setSize(window.innerWidth, window.innerHeight);
  roseRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  roseRenderer.toneMapping = THREE.ACESFilmicToneMapping;
  roseRenderer.toneMappingExposure = 1.4;
  roseRenderer.domElement.id = 'rose-canvas';
  document.body.appendChild(roseRenderer.domElement);

  const postfx  = new PostFX(renderer, scene, camera);
  const mouse   = new MouseTracker();
  const scroll  = new ScrollTracker();
  const audio   = new AudioAnalyser();
  const roses   = new RoseSystem(roseScene);
  const texts   = new TextSystem();

  // ─ Custom cursor (screen-space, DOM-based)
  const cursorEl = document.getElementById('cursor')!;
  let cursorX = window.innerWidth / 2;
  let cursorY = window.innerHeight / 2;
  window.addEventListener('mousemove', e => { cursorX = e.clientX; cursorY = e.clientY; });
  renderer.domElement.addEventListener('mousedown', () => cursorEl.classList.add('clicking'));
  renderer.domElement.addEventListener('mouseup',   () => cursorEl.classList.remove('clicking'));

  function getViewScale(): number {
    return Math.max(0.45, Math.min(1.0, window.innerWidth / 1280));
  }

  const planes = PLANE_CONFIG.map(cfg => new GifPlane(cfg));
  planes.forEach(p => { p.setViewScale(getViewScale()); scene.add(p.mesh); });

  setLoaderProgress(0.05);
  const urls = await loadGifUrls();
  setLoaderProgress(0.1);

  let loaded = 0;
  const gifs = await Promise.allSettled(
    urls.slice(0, planes.length).map(async url => {
      const gif = await decodeGif(url);
      loaded++;
      setLoaderProgress(0.1 + (loaded / planes.length) * 0.9);
      return gif;
    }),
  );

  const gifPool: GifData[] = [];

  planes.forEach((plane, i) => {
    const result = gifs[i];
    if (result?.status === 'fulfilled') {
      gifPool.push(result.value);
      plane.loadGif(result.value);
    } else {
      if (result?.status === 'rejected') {
        console.warn('[gifverse] Could not load GIF for plane', i, result.reason);
      }
      plane.loadFallback();
    }
  });

  hideLoader();

  // ─ Show GIF drop hint immediately if the pool is thin
  const dropHint = document.getElementById('drop-hint')!;
  if (gifPool.length < Math.ceil(planes.length / 2)) {
    dropHint.classList.add('visible');
  }

  // ─ Audio UI ----------------------------------------------------------------
  const audioZone  = document.getElementById('audio-zone')!;
  const audioInput = document.getElementById('audio-input') as HTMLInputElement;
  const playBtn    = document.getElementById('play-btn')!;
  const ctrls      = document.getElementById('audio-controls')!;
  const scrollHint = document.getElementById('scroll-hint')!;
  const idleHintEl = document.getElementById('idle-hint')!;
  const tiEl       = document.getElementById('track-intro')!;
  const tiTitle    = document.getElementById('ti-title')!;
  const tiArtist   = document.getElementById('ti-artist')!;
  const tzTitle    = document.getElementById('tz-title')!;
  const tzArtist   = document.getElementById('tz-artist')!;

  function showTrackIntro(title: string, artist: string) {
    tiTitle.textContent  = title;
    tiArtist.textContent = artist;

    // On force l'apparition au lancement de la track
    tiEl.classList.remove('show');
    void tiEl.offsetWidth; // Force le reflow pour relancer l'anim
    tiEl.classList.add('show');
    
    // Au bout de 4 secondes, le JS lâche l'affaire et remet l'opacité à 0.
    // À partir de là, seul le hover CSS prend le relais.
    setTimeout(() => tiEl.classList.remove('show'), 4000);
  }

  // Set track button labels from config
  document.querySelectorAll<HTMLButtonElement>('.track-btn').forEach(btn => {
    const idx = parseInt(btn.dataset['idx'] ?? '0');
    const track = DEFAULT_TRACKS[idx];
    if (track) btn.textContent = track.title;
  });

  function showNowPlaying(title: string, artist: string) {
    tzTitle.textContent   = title;
    tzArtist.textContent  = artist;
  }

  // Show audio zone after loader fades
  setTimeout(() => audioZone.classList.remove('hidden'), 500);

  const startAudio = async (file: File) => {
    await audio.loadFile(file);
    audio.play();
    const displayName = file.name.replace(/\.[^.]+$/, '');
    audioZone.classList.add('hidden');
    ctrls.classList.remove('hidden');
    showNowPlaying(displayName, '');
    showTrackIntro(displayName, '');
    // Flash scroll hint
    setTimeout(() => scrollHint.classList.add('visible'), 400);
    setTimeout(() => scrollHint.classList.remove('visible'), 3600);
  };

  audioZone.addEventListener('dragover', e => e.preventDefault());
  audioZone.addEventListener('drop', async e => {
    e.preventDefault();
    const file = e.dataTransfer?.files[0];
    if (file) await startAudio(file);
  });
  document.getElementById('audio-upload-btn')!.addEventListener('click', () => audioInput.click());
  document.getElementById('audio-skip')!.addEventListener('click', e => {
    e.stopPropagation();
    audioZone.classList.add('hidden');
  });
  audioInput.addEventListener('change', async e => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (file) await startAudio(file);
  });

  // ─ Default track buttons
  document.querySelectorAll<HTMLButtonElement>('.track-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const idx  = parseInt(btn.dataset['idx'] ?? '0');
      const track = DEFAULT_TRACKS[idx];
      if (!track) return;
      const orig = btn.textContent ?? '';
      btn.textContent = '···';
      btn.disabled = true;
      const ok = await audio.loadUrl(track.url);
      if (ok) {
        audio.play();
        showNowPlaying(track.title, track.artist);
        audioZone.classList.add('hidden');
        ctrls.classList.remove('hidden');
        showTrackIntro(track.title, track.artist);
        setTimeout(() => scrollHint.classList.add('visible'), 400);
        setTimeout(() => scrollHint.classList.remove('visible'), 3600);
      } else {
        btn.textContent = orig;
        btn.disabled = false;
      }
    });
  });

  playBtn.addEventListener('click', () => {
    audio.toggle();
    playBtn.textContent = audio.isPlaying ? '\u275a\u275a' : '\u25b6';
  });

  // ─ Change track button — rouvre l'audio zone
  document.getElementById('change-btn')!.addEventListener('click', () => {
    // Reset track buttons to their original state
    document.querySelectorAll<HTMLButtonElement>('.track-btn').forEach(btn => {
      btn.disabled = false;
      const idx = parseInt(btn.dataset['idx'] ?? '0');
      const track = DEFAULT_TRACKS[idx];
      if (track) btn.textContent = track.title;
    });
    ctrls.classList.add('hidden');
    audioZone.classList.remove('hidden');
  });

  window.addEventListener('keydown', e => {
    if (e.code === 'Space' && !e.repeat && audio.hasBuffer) {
      e.preventDefault();
      audio.toggle();
      playBtn.textContent = audio.isPlaying ? '\u275a\u275a' : '\u25b6';
    }
  });

  // ─ Inactivity tracking — resets auto-scroll + hint timer on any interaction
  let lastActivityAt = performance.now();
  const markActivity = () => { lastActivityAt = performance.now(); scroll.notifyActivity(); };
  window.addEventListener('mousemove',  markActivity, { passive: true });
  window.addEventListener('wheel',      markActivity, { passive: true });
  window.addEventListener('click',      markActivity, { passive: true });
  window.addEventListener('keydown',    markActivity, { passive: true });
  window.addEventListener('touchstart', markActivity, { passive: true });

  const raycaster  = new THREE.Raycaster();
  const worldPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const mouseWorld = new THREE.Vector3();

  // ─ Left-click: spawn rose OR explode existing
  renderer.domElement.addEventListener('click', e => {
    if (e.button !== 0) return;
    const clickNDC = new THREE.Vector2(
      (e.clientX / window.innerWidth)  * 2 - 1,
      -(e.clientY / window.innerHeight) * 2 + 1,
    );
    const clickRaycaster = new THREE.Raycaster();
    clickRaycaster.setFromCamera(clickNDC, camera);
    roses.handleClick(clickRaycaster.ray);
  });

  let glitch          = 0;
  let time             = 0;
  let last             = performance.now() / 1000;
  let lastAutoRoseTime = -999;
  let glitchBurst      = 0;     // short spike on shuffle / GIF drop
  let nextShuffle      = 12 + Math.random() * 10;
  let dropGifIdx       = 0;     // cycles through planes on GIF drop

  // Idle hint cycling state
  const IDLE_HINTS = ['scroll \u2195 brightness', 'click to bloom', 'move cursor'];
  let hintIdx     = 0;
  let hintTimer   = 0;
  let hintVisible = false;

  const floatOffset = planes.map((_, i) => i * ((Math.PI * 2) / planes.length));

  // ─ Shuffle GIFs across planes (called periodically + on drop)
  function shuffleGifAssignment() {
    if (gifPool.length < 2) return;
    planes.forEach(plane => plane.loadGif(gifPool[Math.floor(Math.random() * gifPool.length)]));
    glitchBurst = 0.9;
  }

  // ─ Global GIF drop — drag any .gif file onto the window
  // (the #drop-hint element is already referenced above)
  window.addEventListener('dragover', e => e.preventDefault());
  window.addEventListener('dragenter', () => dropHint.classList.add('visible'));
  window.addEventListener('dragleave', e => {
    if (!e.relatedTarget) dropHint.classList.remove('visible');
  });
  window.addEventListener('drop', async e => {
    e.preventDefault();
    dropHint.classList.remove('visible');
    const files = [...(e.dataTransfer?.files ?? [])].filter(
      f => f.type === 'image/gif' || f.name.toLowerCase().endsWith('.gif'),
    );
    for (const file of files) {
      const url = URL.createObjectURL(file);
      try {
        const gif = await decodeGif(url);
        gifPool.push(gif);
        planes[dropGifIdx % planes.length].loadGif(gif);
        dropGifIdx++;
        glitchBurst = 0.75;
        // Enough GIFs loaded — hide the persistent hint
        if (gifPool.length >= Math.ceil(planes.length / 2)) {
          dropHint.classList.remove('visible');
        }
      } catch (err) { console.warn('[gifverse] drop decode failed:', err); }
      finally { URL.revokeObjectURL(url); }
    }
  });

  function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    roseRenderer.setSize(window.innerWidth, window.innerHeight);
    postfx.resize(window.innerWidth, window.innerHeight);
    const vs = getViewScale();
    planes.forEach(p => p.setViewScale(vs));
  }
  window.addEventListener('resize', onResize);

  function tick() {
    requestAnimationFrame(tick);

    const now   = performance.now() / 1000;
    const delta = Math.min(now - last, 0.1);
    last  = now;
    time += delta;

    mouse.update(delta);
    // Suppress auto-scroll while the audio zone menu is open
    if (!audioZone.classList.contains('hidden')) scroll.notifyActivity();
    scroll.update(delta);
    audio.update();

    raycaster.setFromCamera(mouse.position, camera);
    raycaster.ray.intersectPlane(worldPlane, mouseWorld);

    // Dynamic mouse light tracks cursor in 3D
    mouseLight.position.set(mouseWorld.x, mouseWorld.y + 0.5, 3.5);

    // Glitch = mouse speed + audio beat + shuffle burst
    glitchBurst *= 0.88;
    const targetGlitch = Math.min(mouse.speed + audio.beat * 0.45 + glitchBurst, 1);
    glitch += (targetGlitch - glitch) * (targetGlitch > glitch ? 0.35 : 0.05);

    // Wipeout-style: exposure dips sharply near text thresholds then recovers
    const brightness = scroll.brightness;
    const minTextDist = Math.min(...texts.thresholds.map(z => Math.abs(brightness - z)));
    const wipeoutDip = 1 - 0.62 * Math.exp(-minTextDist * 15);
    renderer.toneMappingExposure = (0.72 + brightness * 0.85) * wipeoutDip;

    const audioData = { bass: audio.bass, mid: audio.mid, treble: audio.treble, beat: audio.beat };
    planes.forEach((plane, i) => {
      const cfg = PLANE_CONFIG[i];
      // Orbit around the mouse attractor with unique radius + speed + phase
      const orbitX = cfg.orbitRadius * Math.cos(time * cfg.orbitSpeed + cfg.orbitPhase);
      const orbitY = cfg.orbitRadius * Math.sin(time * cfg.orbitSpeed + cfg.orbitPhase) * 0.55;
      const target = new THREE.Vector3(
        mouseWorld.x + orbitX + Math.sin(time * 0.32 + floatOffset[i]) * (1 - glitch) * 0.05,
        mouseWorld.y + orbitY + Math.cos(time * 0.25 + floatOffset[i]) * (1 - glitch) * 0.035,
        0,
      );
      plane.update(target, glitch, time, delta, brightness, audioData);
    });

    roses.update(time, delta);

    // ─ Periodic GIF shuffle (every 10-22 s)
    if (time > nextShuffle) {
      shuffleGifAssignment();
      nextShuffle = time + 10 + Math.random() * 12;
    }

    // ─ Auto-spawn rose on strong music beat
    if (audio.beat > 0.72 && time - lastAutoRoseTime > 2.8 && Math.random() < 0.45) {
      lastAutoRoseTime = time;
      const rndNDC = new THREE.Vector2(
        (Math.random() * 2 - 1) * 0.65,
        (Math.random() * 2 - 1) * 0.42,
      );
      const beatRay = new THREE.Raycaster();
      beatRay.setFromCamera(rndNDC, camera);
      roses.spawnAt(beatRay.ray);
    }

    // ─ Custom cursor: position + rose-hover state
    cursorEl.style.left = cursorX + 'px';
    cursorEl.style.top  = cursorY + 'px';
    const hoverRay = new THREE.Raycaster();
    hoverRay.setFromCamera(mouse.position, camera);
    cursorEl.classList.toggle('on-rose', roses.checkAnyHover(hoverRay.ray));

    // ─ Inactivity hints
    const idleSecs = (performance.now() - lastActivityAt) / 1000;
    const isIdle   = idleSecs >= 6;
    if (!isIdle && hintVisible) {
      hintVisible = false; hintIdx = 0; hintTimer = 0;
      idleHintEl.classList.remove('visible');
    }
    if (isIdle) {
      hintTimer += delta;
      if (!hintVisible) {
        idleHintEl.textContent = IDLE_HINTS[hintIdx];
        idleHintEl.classList.add('visible');
        hintVisible = true;
      } else if (hintTimer >= 5) {
        hintTimer -= 5;
        hintIdx = (hintIdx + 1) % IDLE_HINTS.length;
        idleHintEl.classList.remove('visible');
        const ni = hintIdx;
        setTimeout(() => { idleHintEl.textContent = IDLE_HINTS[ni]; idleHintEl.classList.add('visible'); }, 900);
      }
    }

    // ─ Text reveal + invert
    texts.update(brightness, delta);

    // Now-playing colors follow the invert effect
    // npEl.style.filter = `invert(${texts.invertValue.toFixed(3)})`;


    roseDynamic.intensity = audio.bass * 3.5 + scroll.brightness * 1.5;

    postfx.setGlitch(glitch);
    postfx.setTime(time);
    postfx.setBloomStrength(0.3 + brightness * 0.9 + audio.treble * 0.5);
    postfx.setBrightness(0.68 + brightness * 0.48);
    postfx.setInvert(texts.invertValue);
    postfx.render();

    // Roses rendered last, to their own transparent canvas (appears above GIFs)
    roseRenderer.render(roseScene, camera);
  }

  tick();
}

main().catch(console.error);