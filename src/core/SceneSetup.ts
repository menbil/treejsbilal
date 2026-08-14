import * as THREE from 'three';

export interface SceneSetup {
  scene:        THREE.Scene;
  roseScene:    THREE.Scene;
  camera:       THREE.PerspectiveCamera;
  renderer:     THREE.WebGLRenderer;
  roseRenderer: THREE.WebGLRenderer;
  mouseLight:   THREE.PointLight;
  roseDynamic:  THREE.PointLight;
}

/** Builds the two-canvas scene setup (GIF scene + transparent rose overlay). */
export function createSceneSetup(): SceneSetup {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x020206);

  // Rose scene: transparent background, rendered on its own canvas ABOVE the GIFs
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

  // Rose renderer: separate transparent canvas sitting ON TOP of the GIF canvas
  const roseRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  roseRenderer.setSize(window.innerWidth, window.innerHeight);
  roseRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  roseRenderer.toneMapping = THREE.ACESFilmicToneMapping;
  roseRenderer.toneMappingExposure = 1.4;
  roseRenderer.domElement.id = 'rose-canvas';
  document.body.appendChild(roseRenderer.domElement);

  return { scene, roseScene, camera, renderer, roseRenderer, mouseLight, roseDynamic };
}
