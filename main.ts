// Kampung Kick — Street Soccer Showdown: the hand-in program for the make.fun bounty
// "Make the best soccer game" (best-soccer-game-20261207-1600). It copies game/ and
// screenshots/ from beside this file to /output and writes /output/dossier.json, the summary
// the judge reads, with the vendored make.fun library.
//
// Before it hands anything in, it runs its own pre-flight guard: the game page must exist,
// the screenshots must be 3 or 4 JPEGs inside the size cap, and the vendored kit library
// must be byte-for-byte the kit's file (it is the kit's code, not ours, and must never be
// edited). A broken entry is refused here, where we can read why, instead of at the grader.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The vendored kit library, byte for byte as the kit shipped it (kit.json's sha256).
const VENDOR_SHA256 = 'dc67187521b24025ff952f8c231485a6eb92d6d71d29edd2a08154ffb4376129';
const MAX_SCREENSHOT_BYTES = 262144;

function fail(message: string): never {
  console.error(`main.ts: refusing to hand in: ${message}`);
  process.exit(1);
}

/** The entry's own checks, before buildDossier applies the scorer's caps. */
function preflight(): string[] {
  const index = join(here, 'game', 'index.html');
  if (!existsSync(index)) fail('game/index.html is missing');
  if (statSync(index).size > INDEX_HTML_MAX_BYTES) {
    fail(`game/index.html is over the ${INDEX_HTML_MAX_BYTES}-byte cap`);
  }
  const vendor = join(here, 'vendor', 'makefun-game.ts');
  if (!existsSync(vendor)) fail('vendor/makefun-game.ts is missing');
  const hash = createHash('sha256').update(readFileSync(vendor)).digest('hex');
  if (hash !== VENDOR_SHA256) fail('vendor/makefun-game.ts is not the kit file (sha256 mismatch)');
  const shotsDir = join(here, 'screenshots');
  if (!existsSync(shotsDir)) fail('screenshots/ is missing');
  const shots = readdirSync(shotsDir)
    .filter((name) => !name.startsWith('.'))
    .sort();
  if (shots.length < 3 || shots.length > 4) {
    fail(`screenshots/ holds ${shots.length} images (the entry needs 3 or 4)`);
  }
  for (const name of shots) {
    const size = statSync(join(shotsDir, name)).size;
    if (size > MAX_SCREENSHOT_BYTES) {
      fail(`screenshots/${name} is ${size} bytes (max ${MAX_SCREENSHOT_BYTES})`);
    }
  }
  return shots;
}

const shots = preflight();
console.log(`main.ts: pre-flight ok — ${shots.length} screenshots (${shots.join(', ')}), vendor kit file intact`);

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes; the
// others refuse an entry the scorer would refuse (more than 4 screenshots or one over
// 256 KiB; more than 993 files in game/ or 48 MiB of game files, in all, or a path under
// game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('main.ts: dossier.json written');
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}
