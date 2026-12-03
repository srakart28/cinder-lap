// Cinder Lap — hand-in program (Node 22, standard library only).
//
// The game is this directory's game/ folder: plain static files a desktop
// browser loads offline (game/index.html and its ES modules, no library, no
// network). This program audits the entry, copies game/ and screenshots/ into
// the output directory and writes dossier.json there with the vendored
// make.fun library — the summary the judge reads.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output.
// The grader runs this program twice and compares the outputs byte for byte,
// so nothing here may depend on the time, the environment or chance.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps, restated so a refusal here names the same limits the
// scorer enforces: at most 4 screenshots of 256 KiB, at most 993 entries and
// 48 MiB under game/, no game/ path over 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Remove every entry inside `dir` (never the directory itself); create it if missing. */
function emptyOutputDir(dir: string): void {
  mkdirSync(dir, { recursive: true });
  for (const name of readdirSync(dir)) {
    rmSync(join(dir, name), { recursive: true, force: true });
  }
}

/** Every file under `dir`, as paths relative to it, in sorted order. */
function listFiles(dir: string, prefix = ''): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
    if (entry.isDirectory()) found.push(...listFiles(join(dir, entry.name), rel));
    else if (entry.isFile()) found.push(rel);
  }
  return found.sort();
}

/**
 * Audit the entry before copying anything: the page must exist, the game must
 * be a sane size, and screenshots/ must hold the 3 or 4 images the bounty asks
 * for. A broken entry fails here with a readable reason instead of at the gate.
 */
function auditEntry(): { gameFiles: string[]; shots: string[] } {
  const gameDir = join(here, 'game');
  if (!existsSync(join(gameDir, 'index.html'))) {
    throw new Error('audit: game/index.html is missing — the page a browser opens');
  }
  const gameFiles = listFiles(gameDir);
  if (gameFiles.length === 0) throw new Error('audit: game/ holds no files');
  if (gameFiles.length > caps.game_max_files!) {
    throw new Error(`audit: game/ holds ${gameFiles.length} files (max ${caps.game_max_files})`);
  }
  let gameBytes = 0;
  for (const rel of gameFiles) {
    if (Buffer.byteLength(rel) > caps.game_path_max_bytes!) {
      throw new Error(`audit: game/${rel} is a path over ${caps.game_path_max_bytes} bytes`);
    }
    gameBytes += lstatSync(join(gameDir, rel)).size;
  }
  if (gameBytes > caps.game_max_bytes!) {
    throw new Error(`audit: game/ comes to ${gameBytes} bytes (max ${caps.game_max_bytes})`);
  }
  const shotsDir = join(here, 'screenshots');
  if (!existsSync(shotsDir)) throw new Error('audit: screenshots/ is missing');
  const shots = readdirSync(shotsDir)
    .filter((name) => !name.startsWith('.') && /\.(png|jpe?g)$/i.test(name))
    .sort();
  if (shots.length < 3 || shots.length > 4) {
    throw new Error(`audit: screenshots/ holds ${shots.length} images (the bounty wants 3 or 4)`);
  }
  for (const name of shots) {
    const bytes = lstatSync(join(shotsDir, name)).size;
    if (bytes > caps.screenshots!.max_bytes!) {
      throw new Error(`audit: screenshots/${name} is ${bytes} bytes (max ${caps.screenshots!.max_bytes})`);
    }
  }
  return { gameFiles, shots };
}

const audit = auditEntry();
emptyOutputDir(out);
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const totalBytes = audit.gameFiles.reduce((sum, rel) => sum + lstatSync(join(here, 'game', rel)).size, 0);
  console.log(
    `cinder-lap: handed in ${audit.gameFiles.length} game files (${totalBytes} bytes), ` +
      `${audit.shots.length} screenshots (${audit.shots.join(', ')}), dossier ${Buffer.byteLength(dossier)} bytes`,
  );
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`cinder-lap: no dossier.json written: ${err.message}`);
  console.error(`cinder-lap: game/ holds ${audit.gameFiles.length} files; screenshots/: ${audit.shots.join(', ') || 'none'}`);
  process.exitCode = 1;
}
