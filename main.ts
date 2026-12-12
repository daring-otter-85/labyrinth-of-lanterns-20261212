// Labyrinth of Lanterns — the hand-in program (Node 22, standard library only).
//
// The game itself is this directory's game/ folder: plain static files a desktop
// browser plays offline (game/index.html plus its ES modules, no library, no
// network request). This program copies game/ and screenshots/ beside it into
// /output and writes /output/dossier.json with the vendored make.fun library —
// the summary of screenshots and source that the judge reads.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// To play locally instead: node serve.ts, then open http://localhost:8080

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The competition's caps: they shape the dossier text and refuse, with a named
// reason, anything the scorer would refuse — more than 4 screenshots, one over
// 256 KiB, an oversized game tree.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(name: string): void {
  const from = join(here, name);
  if (!existsSync(from)) {
    console.error(`main.ts: ${name}/ is missing beside main.ts`);
    process.exitCode = 1;
    return;
  }
  cpSync(from, join(out, name), { recursive: true });
}

mkdirSync(out, { recursive: true });
copyTree('game');
copyTree('screenshots');

if (process.exitCode !== 1 && !existsSync(join(out, 'game', 'index.html'))) {
  console.error('main.ts: game/index.html did not reach the output; the game would not open');
  process.exitCode = 1;
}

if (process.exitCode !== 1) {
  try {
    const dossier = buildDossier(out, caps);
    writeFileSync(join(out, 'dossier.json'), dossier);
    const kib = (dossier.length / 1024).toFixed(1);
    console.log(`Labyrinth of Lanterns: game/, screenshots/ and dossier.json (${kib} KiB) written to ${out}`);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`main.ts: no dossier.json written: ${err.message}`);
      process.exitCode = 1;
    } else {
      throw err;
    }
  }
}
