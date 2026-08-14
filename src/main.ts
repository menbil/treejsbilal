import './style.css';
import * as THREE from 'three';
import { GifPlane }      from './GifPlane.ts';
import { MouseTracker }  from './MouseTracker.ts';
import { PostFX }        from './PostFX.ts';
import { decodeGif, type GifData } from './GifDecoder.ts';
import { AudioAnalyser } from './AudioAnalyser.ts';
import { ScrollTracker } from './ScrollTracker.ts';
import { RoseSystem }    from './RoseSystem.ts';
import { loadGifUrls, PLANE_CONFIG } from './config.ts';
import { createSceneSetup } from './core/SceneSetup.ts';
import { LoaderUI }        from './ui/LoaderUI.ts';
import { TextRevealSystem } from './ui/TextRevealSystem.ts';
import { CursorUI }        from './ui/CursorUI.ts';
import { HintsUI }         from './ui/HintsUI.ts';
import { AudioUI }         from './ui/AudioUI.ts';
import { ConsentGate }     from './ui/ConsentGate.ts';
import { DebugPanel }      from './systems/DebugPanel.ts';
import { appSettings } from './state/AppState.ts';
import { loadLUTLibrary, LUT_PRESETS, type LUTPreset } from './systems/LUTLibrary.ts';
import type { TransitionType } from './systems/TransitionPass.ts';

async function main() {
  // ─ Epilepsy / flashing-lights warning — resolved before anything renders.
  const consentGate = new ConsentGate();
  await consentGate.resolveChoice();

  const { scene, roseScene, camera, renderer, roseRenderer, mouseLight, roseDynamic } = createSceneSetup();

  const postfx  = new PostFX(renderer, scene, camera);
  const mouse   = new MouseTracker();
  const scroll  = new ScrollTracker();
  const audio   = new AudioAnalyser();

  // ─ Real 3D LUT presets (.cube) — kicked off early, awaited alongside the
  // GIF pool below so both are ready before the loader hides.
  const lutLibraryPromise = loadLUTLibrary();

  const loader  = new LoaderUI();
  // ─ Narrative chapters: each `.scroll-text` zone can carry a `data-lut` /
  // `data-transition` pairing (see index.html) fired the moment it's entered.
  const texts   = new TextRevealSystem(chapter => {
    if (chapter.transition) {
      postfx.triggerTransition(chapter.transition as TransitionType);
    }
    if (chapter.lut && (LUT_PRESETS as readonly string[]).includes(chapter.lut)) {
      appSettings.update({ lutPreset: chapter.lut as LUTPreset });
    }
  });
  const cursor  = new CursorUI();
  const hints   = new HintsUI();
  const audioUI = new AudioUI(audio, hints);
  new DebugPanel(scroll); // toggle with the ` key

  cursor.bindClickState(renderer.domElement);

  // ─ Gestion dynamique de la direction du scroll
  let scrollDirection = 1; // 1 = en avant (incrémente), -1 = en arrière (décrémente)
  const impulseIntensity = 0.13; // Ton intensité ajustée

  const roses = new RoseSystem(roseScene, () => {
    // Si la luminosité/scroll est proche du maximum (ex: 0.96), on force le retour en arrière
    if (scroll.brightness >= 0.96) {
      scrollDirection = -1;
    }
    // Optionnel : Si on revient tout au début (ex: 0.04), on repart vers l'avant
    else if (scroll.brightness <= 0.04) {
      scrollDirection = 1;
    }

    // Calcul de l'impulsion finale (positive ou négative)
    const finalImpulse = impulseIntensity * scrollDirection;

    scroll.addImpulse(finalImpulse);
  });

  function getViewScale(): number {
    return Math.max(0.45, Math.min(1.0, window.innerWidth / 1280));
  }

  const planes = PLANE_CONFIG.map(cfg => new GifPlane(cfg));
  planes.forEach(p => { p.setViewScale(getViewScale()); scene.add(p.mesh); });

  loader.setProgress(0.05);
  const urls = await loadGifUrls();
  loader.setProgress(0.1);

  let loaded = 0;
  const gifs = await Promise.allSettled(
    urls.slice(0, planes.length).map(async url => {
      const gif = await decodeGif(url);
      loaded++;
      loader.setProgress(0.1 + (loaded / planes.length) * 0.9);
      return gif;
    }),
  );

  const lutLibrary = await lutLibraryPromise;
  postfx.setLUT(lutLibrary.get(appSettings.value.lutPreset) ?? null, appSettings.value.lutIntensity);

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

  loader.hide();

  // ─ Show GIF drop hint immediately if the pool is thin
  if (gifPool.length < Math.ceil(planes.length / 2)) {
    hints.showDropHint();
  }

  audioUI.reveal();

  // ─ Inactivity tracking — resets auto-scroll + hint timer on any interaction
  const markActivity = () => { scroll.notifyActivity(); hints.notifyActivity(); };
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

    // Coupe le double déclenchement (le clic est déjà géré ici)
    e.stopPropagation();
    e.preventDefault();

    const clickNDC = new THREE.Vector2(
      (e.clientX / window.innerWidth)  * 2 - 1,
      -(e.clientY / window.innerHeight) * 2 + 1,
    );
    const clickRaycaster = new THREE.Raycaster();
    clickRaycaster.setFromCamera(clickNDC, camera);
    roses.handleClick(clickRaycaster.ray);

    // On met à jour l'inactivité manuellement puisqu'on a bloqué l'événement global
    markActivity();
  });

  let glitch          = 0;
  let time             = 0;
  let last             = performance.now() / 1000;
  let lastAutoRoseTime = -999;
  let glitchBurst      = 0;     // short spike on shuffle / GIF drop
  let nextShuffle      = 12 + Math.random() * 10;
  let dropGifIdx       = 0;     // cycles through planes on GIF drop

  const floatOffset = planes.map((_, i) => i * ((Math.PI * 2) / planes.length));

  // ─ Shuffle GIFs across planes (called periodically + on drop)
  function shuffleGifAssignment() {
    if (gifPool.length < 2) return;
    planes.forEach(plane => plane.loadGif(gifPool[Math.floor(Math.random() * gifPool.length)]));
    glitchBurst = 0.9;
  }

  // ─ Global GIF drop — drag any .gif file onto the window
  window.addEventListener('dragover', e => e.preventDefault());
  window.addEventListener('dragenter', () => hints.showDropHint());
  window.addEventListener('dragleave', e => {
    if (!e.relatedTarget) hints.hideDropHint();
  });
  window.addEventListener('drop', async e => {
    e.preventDefault();
    hints.hideDropHint();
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
          hints.hideDropHint();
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

    const settings = appSettings.value;

    mouse.update(delta);
    // Suppress auto-scroll while the audio zone menu is open
    if (audioUI.isMenuOpen) scroll.notifyActivity();
    scroll.update(delta);
    audio.update();

    raycaster.setFromCamera(mouse.position, camera);
    raycaster.ray.intersectPlane(worldPlane, mouseWorld);

    // Dynamic mouse light tracks cursor in 3D
    mouseLight.position.set(mouseWorld.x, mouseWorld.y + 0.5, 3.5);

    // Glitch = mouse speed + audio beat + shuffle burst, capped (lower ceiling in reduced motion)
    glitchBurst *= 0.88;
    const targetGlitch = Math.min(mouse.speed + audio.beat * 0.45 + glitchBurst, settings.glitchMax);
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
      const orbitRadius = cfg.orbitRadius * settings.orbitScale;
      const orbitX = orbitRadius * Math.cos(time * cfg.orbitSpeed + cfg.orbitPhase);
      const orbitY = orbitRadius * Math.sin(time * cfg.orbitSpeed + cfg.orbitPhase) * 0.55;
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
    const hoverRay = new THREE.Raycaster();
    hoverRay.setFromCamera(mouse.position, camera);
    cursor.update(roses.checkAnyHover(hoverRay.ray));

    // ─ Inactivity hints
    hints.update(delta);

    // ─ Text reveal + invert (skipped in reduced-motion mode — no strobing flashes)
    texts.update(brightness, delta, !settings.reducedMotion);

    roseDynamic.intensity = audio.bass * 3.5 + scroll.brightness * 1.5;

    postfx.setGlitch(glitch);
    postfx.setTime(time, delta);
    postfx.setBloomStrength(settings.bloomBase + 0.3 + brightness * 0.9 + audio.treble * 0.5);
    postfx.setBrightness(0.68 + brightness * 0.48);
    postfx.setInvert(settings.reducedMotion ? 0 : texts.invertValue);
    postfx.setLUT(lutLibrary.get(settings.lutPreset) ?? null, settings.lutIntensity);
    postfx.render();

    // Roses rendered last, to their own transparent canvas (appears above GIFs)
    roseRenderer.render(roseScene, camera);
  }

  tick();
}

main().catch(console.error);
