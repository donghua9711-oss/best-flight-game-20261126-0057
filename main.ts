// SKYHAUL — Canyon Courier: hand-in program for the best-flight-game bounty.
//
// The game itself is the static site under game/ (open game/index.html in a
// desktop browser, no build step, no network). This program's one job is to
// hand it in the way the bounty asks: copy game/ and screenshots/ into the
// output folder and write the dossier the judge reads, using the kit's own
// vendored library so the dossier matches the scorer's rebuild byte for byte.
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps, mirrored so a bad hand-in fails here first instead of
// at the gate: at most 4 screenshots of 256 KiB, at most 993 entries and
// 48 MiB under game/, no game/ path over 1000 bytes, dossier text capped.
const DOSSIER_LIMITS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function handIn(): void {
  mkdirSync(outputDir, { recursive: true });

  const gameSource = join(repoRoot, 'game');
  if (!existsSync(join(gameSource, 'index.html'))) {
    throw new Error('game/index.html is missing: there is no game to hand in');
  }
  cpSync(gameSource, join(outputDir, 'game'), { recursive: true });

  const shotsSource = join(repoRoot, 'screenshots');
  mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
  if (existsSync(shotsSource)) {
    cpSync(shotsSource, join(outputDir, 'screenshots'), { recursive: true });
  }

  const dossier = buildDossier(outputDir, DOSSIER_LIMITS);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
}

handIn();
