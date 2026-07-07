import './style.css';
import * as THREE from 'three';
import { GifPlane }     from './GifPlane.ts';
import { MouseTracker } from './MouseTracker.ts';
import { PostFX }       from './PostFX.ts';
import { decodeGif }    from './GifDecoder.ts';
import { loadGifUrls, PLANE_CONFIG } from './config.ts';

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

async function main() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x020206);

  const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.z = 8;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  document.body.appendChild(renderer.domElement);

  const postfx = new PostFX(renderer, scene, camera);
  const mouse  = new MouseTracker();

  const planes = PLANE_CONFIG.map(cfg => new GifPlane(cfg));
  planes.forEach(p => scene.add(p.mesh));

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

  planes.forEach((plane, i) => {
    const result = gifs[i];
    if (result?.status === 'fulfilled') {
      plane.loadGif(result.value);
    } else {
      if (result?.status === 'rejected') {
        console.warn('[gifverse] Could not load GIF for plane', i, result.reason);
      }
      plane.loadFallback();
    }
  });

  hideLoader();

  const raycaster  = new THREE.Raycaster();
  const worldPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const mouseWorld = new THREE.Vector3();

  let glitch = 0;
  let time   = 0;
  let last   = performance.now() / 1000;

  const floatOffset = planes.map((_, i) => i * ((Math.PI * 2) / planes.length));

  function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    postfx.resize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener('resize', onResize);

  function tick() {
    requestAnimationFrame(tick);

    const now   = performance.now() / 1000;
    const delta = Math.min(now - last, 0.1);
    last  = now;
    time += delta;

    mouse.update(delta);

    raycaster.setFromCamera(mouse.position, camera);
    raycaster.ray.intersectPlane(worldPlane, mouseWorld);

    const targetGlitch = mouse.speed;
    glitch += (targetGlitch - glitch) * (targetGlitch > glitch ? 0.35 : 0.05);

    planes.forEach((plane, i) => {
      const idle = new THREE.Vector3(
        mouseWorld.x + Math.sin(time * 0.4 + floatOffset[i]) * (1 - glitch) * 0.06,
        mouseWorld.y + Math.cos(time * 0.3 + floatOffset[i]) * (1 - glitch) * 0.04,
        0,
      );
      plane.update(idle, glitch, time, delta);
    });

    postfx.setGlitch(glitch);
    postfx.setTime(time);
    postfx.render();
  }

  tick();
}

main().catch(console.error);