import { cpSync, createWriteStream, existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { packager } from "@electron/packager";
import { createPackage } from "@electron/asar";
import yazl from "yazl";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function argValue(flag, fallback) {
  const index = process.argv.indexOf(flag);
  return index !== -1 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}

const platform = argValue("--platform", "win32");
const arch = argValue("--arch", "x64");
const electronVersion = argValue("--electron-version", "45.7.0");
const outDir = path.resolve(repoRoot, argValue("--out", "release"));

const distDir = path.join(repoRoot, "packages/frontend/alert/dist");
for (const required of ["main.js", "preload.cjs", "index.html"]) {
  if (!existsSync(path.join(distDir, required))) {
    throw new Error(`Missing build output dist/${required}. Run \`pnpm build\` first.`);
  }
}

/**
 * Recursively adds files (and explicit directory entries, matching the original
 * archive's layout) to a flat zip rooted at the packaged app directory.
 */
function addDirectoryToZip(zip, dir, prefix = "") {
  const entries = readdirSync(dir).sort();
  for (const name of entries) {
    const fullPath = path.join(dir, name);
    const entryName = prefix ? `${prefix}/${name}` : name;
    if (statSync(fullPath).isDirectory()) {
      zip.addEmptyDirectory(`${entryName}/`);
      addDirectoryToZip(zip, fullPath, entryName);
    } else {
      zip.addFile(fullPath, entryName);
    }
  }
}

async function createFlatZip(sourceDir, zipPath) {
  const zip = new yazl.ZipFile();
  addDirectoryToZip(zip, sourceDir);
  zip.end();
  await new Promise((resolve, reject) => {
    const stream = createWriteStream(zipPath);
    zip.outputStream.pipe(stream);
    stream.on("finish", resolve);
    stream.on("error", reject);
  });
}

// Stage 1: run @electron/packager in a temp dir to fetch Electron and assemble the runtime.
const packagerStage = mkdtempSync(path.join(os.tmpdir(), "cruz-pack-stage-"));
const asarStage = mkdtempSync(path.join(os.tmpdir(), "cruz-asar-stage-"));
const packagerOut = mkdtempSync(path.join(os.tmpdir(), "cruz-pack-out-"));

try {
  cpSync(path.join(repoRoot, "reference/original-package.json"), path.join(packagerStage, "package.json"));
  cpSync(distDir, path.join(packagerStage, "packages/frontend/alert/dist"), { recursive: true });

  console.log(`Packaging Cruz ${electronVersion} for ${platform}-${arch}...`);
  await packager({
    dir: packagerStage,
    out: packagerOut,
    name: "Cruz",
    platform,
    arch,
    electronVersion,
    asar: true,
    prune: false,
    overwrite: true,
  });

  const producedDir = path.join(packagerOut, `Cruz-${platform}-${arch}`);
  const label = `${platform === "win32" ? "win" : platform}-${arch}`;
  const finalDir = path.join(outDir, `Cruz-${label}`);
  const finalZip = path.join(outDir, `Cruz-${label}.zip`);

  // Stage 2: rebuild app.asar ourselves with the verbatim original package.json.
  // (@electron/packager rewrites package.json to strip `private` and
  // `packageManager`, which the original shipped archive kept.)
  cpSync(path.join(repoRoot, "reference/original-package.json"), path.join(asarStage, "package.json"));
  cpSync(distDir, path.join(asarStage, "packages/frontend/alert/dist"), { recursive: true });
  await createPackage(asarStage, path.join(producedDir, "resources/app.asar"));

  // Restore the official Electron zip file naming for the Electron license and
  // omit packager's extra `version` marker file, matching the original archive.
  if (existsSync(path.join(producedDir, "LICENSE")) && !existsSync(path.join(producedDir, "LICENSE.electron.txt"))) {
    renameSync(path.join(producedDir, "LICENSE"), path.join(producedDir, "LICENSE.electron.txt"));
  }
  rmSync(path.join(producedDir, "version"), { force: true });

  rmSync(finalDir, { recursive: true, force: true });
  rmSync(finalZip, { force: true });
  mkdirSync(outDir, { recursive: true });
  cpSync(producedDir, finalDir, { recursive: true });
  await createFlatZip(finalDir, finalZip);

  console.log(`Packaged directory: ${path.relative(repoRoot, finalDir)}`);
  console.log(`Packaged archive:   ${path.relative(repoRoot, finalZip)}`);
} finally {
  rmSync(packagerStage, { recursive: true, force: true });
  rmSync(asarStage, { recursive: true, force: true });
  rmSync(packagerOut, { recursive: true, force: true });
}

