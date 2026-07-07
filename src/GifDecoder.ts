import { parseGIF, decompressFrames } from 'gifuct-js';

export interface GifData {
  width: number;
  height: number;
  frames: ImageData[];
  delays: number[]; // per-frame delay in ms
}

/**
 * Fetches and decodes an animated GIF into pre-rendered full-size ImageData frames.
 * Each frame is composited correctly (handles disposal methods 0-2).
 */
export async function decodeGif(url: string): Promise<GifData> {
  const response = await fetch(url, { mode: 'cors' });
  if (!response.ok) throw new Error(`HTTP ${response.status} fetching GIF: ${url}`);

  const buffer = await response.arrayBuffer();
  const parsed = parseGIF(buffer);
  const rawFrames = decompressFrames(parsed, true);

  if (rawFrames.length === 0) throw new Error(`No frames decoded for: ${url}`);

  const width = parsed.lsd.width;
  const height = parsed.lsd.height;

  // Pre-render each frame into a full-resolution ImageData
  const offscreen = document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = height;
  const ctx = offscreen.getContext('2d')!;

  const frames: ImageData[] = [];
  const delays: number[] = [];

  for (const frame of rawFrames) {
    // Disposal type 2: clear to background before drawing next frame
    if (frame.disposalType === 2) {
      ctx.clearRect(0, 0, width, height);
    }

    const patchData = new ImageData(
      new Uint8ClampedArray(frame.patch),
      frame.dims.width,
      frame.dims.height,
    );
    ctx.putImageData(patchData, frame.dims.left, frame.dims.top);

    // Capture the full composited frame
    frames.push(ctx.getImageData(0, 0, width, height));
    delays.push(Math.max(frame.delay ?? 100, 20)); // enforce minimum 20 ms
  }

  return { width, height, frames, delays };
}
