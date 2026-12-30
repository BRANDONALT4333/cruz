import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const assetSrcDir = path.join(repoRoot, "assets-src");
const outPath = path.join(
  repoRoot,
  "packages/frontend/alert/src/alert-icons/checkmark.png",
);
const expectedSha256 =
  "fd47555adba90dbd9f2c581453562bebb319736d08d71443ff12bd9b9c59d69e";

/**
 * Restores `src/alert-icons/checkmark.png` byte-for-byte from its base64 parts.
 * Parts are used so the binary asset survives text-only git/GitHub API uploads
 * unchanged. The SHA-256 check catches truncated or corrupted transfers.
 */
export function restoreIconAsset() {
  const parts = readdirSync(assetSrcDir)
    .filter((name) => /^checkmark\.png\.b64\.part\d+$/.test(name))
    .sort((a, b) => {
      const numA = Number(a.match(/part(\d+)$/)[1]);
      const numB = Number(b.match(/part(\d+)$/)[1]);
      return numA - numB;
    });

  if (parts.length === 0) {
    throw new Error(`No icon base64 parts found in ${assetSrcDir}`);
  }

  const base64 = parts
    .map((name) => readFileSync(path.join(assetSrcDir, name), "utf8"))
    .join("")
    .replace(/\s+/g, "");
  const bytes = Buffer.from(base64, "base64");
  const actualSha256 = createHash("sha256").update(bytes).digest("hex");

  if (actualSha256 !== expectedSha256) {
    throw new Error(
      `checkmark.png SHA-256 mismatch: expected ${expectedSha256}, got ${actualSha256}`,
    );
  }

  const current = existsSync(outPath) ? readFileSync(outPath) : null;
  if (current && current.equals(bytes)) return false;

  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, bytes);
  return true;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const wrote = restoreIconAsset();
  if (wrote) console.log(`Restored ${path.relative(repoRoot, outPath)}`);
}
