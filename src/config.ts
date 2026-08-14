const base = import.meta.env.BASE_URL;
// ── Default audio tracks ─────────────────────────────────────────────────────
// Place your audio files in public/audio/. WAV, MP3, OGG, FLAC all work.
// Fill in title, artist, and the exact filename for each track.
export const DEFAULT_TRACKS: { title: string; artist: string; url: string }[] = [
  { title: 'Amour Papier Glacee', artist: 'SolarBumper', url: `${base}audio/SolarBumper-amourdepapierglacee.wav` },
  { title: 'barcelona 2019', artist: 'GanjaBoyz', url: `${base}audio/GanjaBoyz-barcelona2019.wav` },
  { title: 'Tijuana Love', artist: 'DONQUIERO', url: `${base}audio/DONQUIERO-TijuanaLove.wav` },
];

// ── GIF sources ─────────────────────────────────────────────────────────────
// Run `npm run download-gifs` once to populate public/gifs/
// Set VITE_GIPHY_API_KEY in .env.local to load from Giphy API at runtime.
export const LOCAL_GIF_PATHS: string[] = [
  `${base}gifs/gif-01.gif`, `${base}gifs/gif-02.gif`, `${base}gifs/gif-03.gif`,
  `${base}gifs/gif-04.gif`, `${base}gifs/gif-05.gif`, `${base}gifs/gif-06.gif`,
  `${base}gifs/gif-07.gif`, `${base}gifs/gif-08.gif`, `${base}gifs/gif-09.gif`,
  `${base}gifs/gif-10.gif`,
];

// ── Plane configuration ──────────────────────────────────────────────────────
export interface PlaneConfig {
  lerpAlpha:   number; // how fast this plane follows the mouse (higher = faster)
  z:           number; // depth offset
  scale:       number; // world-space scale multiplier
  orbitRadius: number; // radius around the mouse attractor (0 = directly on mouse)
  orbitSpeed:  number; // angular speed (rad/s)
  orbitPhase:  number; // initial phase offset (rad)
}

export const PLANE_CONFIG: PlaneConfig[] = [
  // Leader: directly on mouse
  { lerpAlpha: 0.20,  z:  0.3,  scale: 1.8, orbitRadius: 0.0,  orbitSpeed: 0.0,   orbitPhase: 0 },
  // Inner orbit pair (opposite sides)
  { lerpAlpha: 0.16,  z: -0.2,  scale: 1.4, orbitRadius: 0.9,  orbitSpeed: 0.52,  orbitPhase: 0 },
  { lerpAlpha: 0.11,  z: -0.7,  scale: 2.0, orbitRadius: 0.9,  orbitSpeed: 0.52,  orbitPhase: Math.PI },
  // Mid orbit quad
  { lerpAlpha: 0.08,  z: -1.1,  scale: 1.7, orbitRadius: 1.6,  orbitSpeed: 0.35,  orbitPhase: Math.PI * 0.5 },
  { lerpAlpha: 0.06,  z: -1.5,  scale: 2.3, orbitRadius: 1.6,  orbitSpeed: 0.35,  orbitPhase: Math.PI * 1.5 },
  { lerpAlpha: 0.044, z: -1.8,  scale: 1.5, orbitRadius: 1.6,  orbitSpeed: 0.35,  orbitPhase: Math.PI * 0.25 },
  { lerpAlpha: 0.030, z: -2.2,  scale: 2.1, orbitRadius: 1.6,  orbitSpeed: 0.35,  orbitPhase: Math.PI * 1.25 },
  // Outer orbit trio (slow, large radius)
  { lerpAlpha: 0.022, z: -2.5,  scale: 1.6, orbitRadius: 2.6,  orbitSpeed: 0.18,  orbitPhase: 0 },
  { lerpAlpha: 0.015, z: -2.9,  scale: 2.4, orbitRadius: 2.6,  orbitSpeed: 0.18,  orbitPhase: Math.PI * 0.67 },
  { lerpAlpha: 0.011, z: -3.3,  scale: 1.3, orbitRadius: 2.6,  orbitSpeed: 0.18,  orbitPhase: Math.PI * 1.33 },
];

// ── Giphy API (optional) ─────────────────────────────────────────────────────
// Set VITE_GIPHY_API_KEY in .env.local to load trending GIFs from Giphy instead.
export async function loadGifUrls(): Promise<string[]> {
  const apiKey = (import.meta.env as Record<string, string | undefined>).VITE_GIPHY_API_KEY;

  if (apiKey) {
    try {
      const endpoint =
        `https://api.giphy.com/v1/gifs/trending?api_key=${apiKey}&limit=${PLANE_CONFIG.length}&rating=g`;
      const resp = await fetch(endpoint);
      if (!resp.ok) throw new Error(`Giphy API ${resp.status}`);
      const json = (await resp.json()) as { data: { images: { original: { url: string } } }[] };
      const urls = json.data.map(g => g.images.original.url);
      if (urls.length > 0) return urls;
    } catch (err) {
      console.warn('[gifverse] Giphy API failed, using local files.', err);
    }
  }

  return LOCAL_GIF_PATHS;
}
