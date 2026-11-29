// MOONHARBOUR hand-in: copy game/ and screenshots/ beside this file to
// /output and write /output/dossier.json with the vendored make.fun
// library. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// The program runs twice and both runs must write the same bytes, so
// nothing here depends on the time, the network or a random draw. As a
// guard, a run that finds a dossier.json already in the output dir
// compares the new bytes against it and fails loudly if they differ,
// instead of silently handing the grader two different dossiers.
import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const dossierPath = join(out, 'dossier.json');

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function countFiles(dir: string): { files: number; bytes: number } {
  let files = 0;
  let bytes = 0;
  const stack = [dir];
  while (stack.length > 0) {
    const d = stack.pop()!;
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) stack.push(p);
      else if (e.isFile()) {
        files++;
        bytes += lstatSync(p).size;
      }
    }
  }
  return { files, bytes };
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  // Remember any dossier a previous run left, to prove determinism below.
  const previous = existsSync(dossierPath) ? readFileSync(dossierPath) : null;
  const dossier = buildDossier(out, caps);
  writeFileSync(dossierPath, dossier);
  if (previous !== null && !previous.equals(dossier)) {
    console.error('main.ts: dossier.json differs from the previous run — the build is not deterministic');
    process.exitCode = 1;
  }
  const game = countFiles(join(out, 'game'));
  const shots = existsSync(join(out, 'screenshots'))
    ? readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.'))
    : [];
  console.log(
    `dossier.json written (${dossier.length} bytes): ` +
      `game/ ${game.files} files, ${game.bytes} bytes; ` +
      `screenshots/ ${shots.length} (${shots.join(', ')})`,
  );
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  const shotsDir = join(out, 'screenshots');
  if (existsSync(shotsDir)) {
    for (const n of readdirSync(shotsDir)) {
      console.error(`  screenshots/${n}: ${lstatSync(join(shotsDir, n)).size} bytes`);
    }
  }
  process.exitCode = 1;
}
