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
];

// ── Plane configuration ──────────────────────────────────────────────────────
export interface PlaneConfig {
  lerpAlpha: number; // how fast this plane follows the mouse (higher = faster)
  z: number;         // depth offset
  scale: number;     // world-space scale multiplier
}

export const PLANE_CONFIG: PlaneConfig[] = [
  { lerpAlpha: 0.18, z:  0.0,  scale: 2.0 },
  { lerpAlpha: 0.11, z: -0.6,  scale: 1.7 },
  { lerpAlpha: 0.07, z: -1.2,  scale: 2.3 },
  { lerpAlpha: 0.05, z: -1.7,  scale: 1.5 },
  { lerpAlpha: 0.035,z: -2.2,  scale: 2.5 },
  { lerpAlpha: 0.022,z: -2.8,  scale: 1.8 },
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
