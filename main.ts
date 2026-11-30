// main.ts — entrypoint for the MERAPI CROSSING bounty entry (Node 22, no deps).
// Copies game/ and screenshots/ from this repository into the output directory
// and writes dossier.json with make.fun's own buildDossier, so the scorer can
// verify the entry byte for byte. Run: MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildDossier } from './vendor/makefun-game.ts';

const repoDir = new URL('.', import.meta.url).pathname;
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

mkdirSync(outDir, { recursive: true });

// Ship the game and its screenshots exactly as they are in the repository.
cpSync(join(repoDir, 'game'), join(outDir, 'game'), { recursive: true });
cpSync(join(repoDir, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

// The dossier is the entry's fingerprint: same inputs, same bytes, every run.
const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);

console.log('MERAPI CROSSING dossier written to ' + join(outDir, 'dossier.json'));
