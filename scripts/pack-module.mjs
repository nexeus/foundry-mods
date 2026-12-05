#!/usr/bin/env node
/**
 * Pack modules/<id>/dist into a Foundry-installable zip.
 *
 * Usage:
 *   npm run pack -- wolfs-keys
 *
 * Outputs:
 *   release/<id>/<id>-<version>.zip
 *   release/<id>/module.json
 */

import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");

function createZip(sourceDir, zipPath) {
  rmSync(zipPath, { force: true });
  const tar = spawnSync(
    "tar",
    ["-a", "-c", "-f", zipPath, "-C", sourceDir, "."],
    { encoding: "utf8" },
  );
  if (tar.status === 0 && existsSync(zipPath)) return;

  const ps = spawnSync(
    "powershell",
    [
      "-NoProfile",
      "-Command",
      `Compress-Archive -Path (Join-Path '${sourceDir}' '*') -DestinationPath '${zipPath}' -Force`,
    ],
    { encoding: "utf8" },
  );
  if (ps.status !== 0 || !existsSync(zipPath)) {
    throw new Error(ps.stderr || tar.stderr || "Failed to create zip");
  }
}

function main() {
  const id = process.argv[2];
  if (!id) {
    console.error("Usage: npm run pack -- <module-id>");
    process.exit(1);
  }

  const dist = join(ROOT, "modules", id, "dist");
  const manifestPath = join(dist, "module.json");
  if (!existsSync(manifestPath)) {
    console.error(`Missing ${manifestPath}. Run: npm run build --workspace=${id}`);
    process.exit(1);
  }

  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  const version = manifest.version ?? "0.0.0";
  const outDir = join(ROOT, "release", id);
  const staging = join(outDir, "staging");
  const versionedZip = join(outDir, `${id}-${version}.zip`);
  const stableZip = join(outDir, `${id}.zip`);
  const releaseManifest = join(outDir, "module.json");

  rmSync(staging, { recursive: true, force: true });
  mkdirSync(staging, { recursive: true });
  cpSync(dist, staging, { recursive: true });

  writeFileSync(releaseManifest, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  createZip(staging, versionedZip);
  createZip(staging, stableZip);
  rmSync(staging, { recursive: true, force: true });

  console.log(`Packed ${id} v${version}`);
  console.log(`  ${versionedZip}`);
  console.log(`  ${stableZip}`);
  console.log(`  ${releaseManifest}`);
}

main();
