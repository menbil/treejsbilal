// ── GIF sources ─────────────────────────────────────────────────────────────
// Drop your own .gif files into public/gifs/ OR set VITE_GIPHY_API_KEY in .env
// Run `npm run download-gifs` to auto-download sample GIFs into public/gifs/

export const LOCAL_GIF_PATHS: string[] = [
  '/gifs/gif-01.gif',
  '/gifs/gif-02.gif',
  '/gifs/gif-03.gif',
  '/gifs/gif-04.gif',
  '/gifs/gif-05.gif',
  '/gifs/gif-06.gif',
  '/gifs/gif-07.gif',
  '/gifs/gif-08.gif',
  '/gifs/gif-09.gif',
  '/gifs/gif-10.gif',
];

// ── Plane configuration ──────────────────────────────────────────────────────
export interface PlaneConfig {
  lerpAlpha: number; // how fast this plane follows the mouse (higher = faster)
  z: number;         // depth offset
  scale: number;     // world-space scale multiplier
}

export const PLANE_CONFIG: PlaneConfig[] = [
  { lerpAlpha: 0.20,  z:  0.3,  scale: 1.8 },
  { lerpAlpha: 0.14,  z: -0.2,  scale: 1.5 },
  { lerpAlpha: 0.10,  z: -0.7,  scale: 2.1 },
  { lerpAlpha: 0.075, z: -1.1,  scale: 1.6 },
  { lerpAlpha: 0.055, z: -1.5,  scale: 2.4 },
  { lerpAlpha: 0.040, z: -1.8,  scale: 1.4 },
  { lerpAlpha: 0.030, z: -2.2,  scale: 2.2 },
  { lerpAlpha: 0.022, z: -2.5,  scale: 1.7 },
  { lerpAlpha: 0.016, z: -2.9,  scale: 2.5 },
  { lerpAlpha: 0.012, z: -3.3,  scale: 1.3 },
];

// ── Optional Giphy API ───────────────────────────────────────────────────────
export async function loadGifUrls(): Promise<string[]> {
  const apiKey = (import.meta.env as Record<string, string | undefined>).VITE_GIPHY_API_KEY;

  if (apiKey) {
    try {
      const endpoint = `https://api.giphy.com/v1/gifs/trending?api_key=${apiKey}&limit=${PLANE_CONFIG.length}&rating=g`;
      const resp = await fetch(endpoint);
      if (!resp.ok) throw new Error('Giphy API returned non-OK status');
      const json = (await resp.json()) as { data: { images: { original: { url: string } } }[] };
      const urls = json.data.map(g => g.images.original.url);
      if (urls.length > 0) return urls;
    } catch (err) {
      console.warn('[gifverse] Giphy API failed, falling back to local files.', err);
    }
  }

  return LOCAL_GIF_PATHS;
}
