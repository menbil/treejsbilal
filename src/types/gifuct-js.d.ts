declare module 'gifuct-js' {
  export interface GifFrame {
    patch: Uint8ClampedArray;
    dims: {
      width: number;
      height: number;
      top: number;
      left: number;
    };
    delay: number;
    disposalType: number;
    transparentIndex: number | null;
  }

  export interface ParsedGif {
    lsd: { width: number; height: number };
    frames: unknown[];
  }

  export function parseGIF(buffer: ArrayBuffer): ParsedGif;
  export function decompressFrames(gif: ParsedGif, buildPatch: boolean): GifFrame[];
}
