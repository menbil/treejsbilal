#!/usr/bin/env node
// Downloads 6 sample GIFs from Giphy public CDN into public/gifs/
// Usage: npm run download-gifs
// Requires Node 18+ (native fetch)

import { createWriteStream } from 'node:fs';
import { mkdir, access }     from 'node:fs/promises';
import { pipeline }          from 'node:stream/promises';
import { Readable }          from 'node:stream';

const GIFS = [
  { name: 'gif-01.gif', url: 'https://media.giphy.com/media/3o7aD2saalBwwftBIY/giphy.gif' },
  { name: 'gif-02.gif', url: 'https://media.giphy.com/media/xT9IgzoKnwFNmISR8I/giphy.gif' },
  { name: 'gif-03.gif', url: 'https://media.giphy.com/media/l0MYB8Ory7Hqefo9a/giphy.gif'  },
  { name: 'gif-04.gif', url: 'https://media.giphy.com/media/3oKIPf3C7HqqYBVcCk/giphy.gif' },
  { name: 'gif-05.gif', url: 'https://media.giphy.com/media/26xBwdIuRJiAIqHwA/giphy.gif'  },
  { name: 'gif-06.gif', url: 'https://media.giphy.com/media/xT9IgG6zkSRCyRBoHC/giphy.gif' },
  { name: 'gif-07.gif', url: 'https://media.giphy.com/media/3o6ZtcBXdJrm0ogHHW/giphy.gif' },
  { name: 'gif-08.gif', url: 'https://media.giphy.com/media/xUA7b10b8gVMa2XZIC/giphy.gif' },
  { name: 'gif-09.gif', url: 'https://media.giphy.com/media/l378c04F2fjeZ7vH2/giphy.gif'  },
  { name: 'gif-10.gif', url: 'https://media.giphy.com/media/26BRuo6sLetdllPAQ/giphy.gif'  },
];

const DEST = './public/gifs';
const HEADERS = { 'User-Agent': 'gifverse/1.0 (demo downloader)' };

await mkdir(DEST, { recursive: true });

for (const { name, url } of GIFS) {
  const dest = `${DEST}/${name}`;

  // Skip if already downloaded
  const exists = await access(dest).then(() => true).catch(() => false);
  if (exists) {
    console.log(`  ✓ ${name} already exists, skipping`);
    continue;
  }

  process.stdout.write(`  ↓ ${name} ...`);
  try {
    const resp = await fetch(url, { headers: HEADERS, redirect: 'follow' });
    if (!resp.ok || !resp.body) throw new Error(`HTTP ${resp.status}`);
    await pipeline(Readable.fromWeb(resp.body), createWriteStream(dest));
    process.stdout.write(' done\n');
  } catch (err) {
    process.stdout.write(` FAILED (${err.message})\n`);
    process.stdout.write(`    → Replace ${name} manually in public/gifs/\n`);
  }
}

console.log('\nDone. Run `npm run dev` to start.');
