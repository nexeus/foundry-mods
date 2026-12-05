#!/usr/bin/env node
/**
 * Junction (Windows) or symlink modules/<id>/dist into Foundry's Data/modules/<id>.
 *
 * Usage:
 *   npm run link-to-foundry -- <module-id>
 *   FOUNDRY_DATA="D:\\Foundry\\Data" npm run link-to-foundry -- <module-id>
 */

import { existsSync, lstatSync, mkdirSync, rmSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");

function usage(exitCode = 1) {
  console.error(`Usage: npm run link-to-foundry -- <module-id>

Optional env:
  FOUNDRY_DATA  Path to Foundry's Data directory
                (default: %LOCALAPPDATA%\\FoundryVTT\\Data)`);
  process.exit(exitCode);
}

function defaultFoundryData() {
  if (process.env.FOUNDRY_DATA) return process.env.FOUNDRY_DATA;
  if (process.platform === "win32") {
    const local = process.env.LOCALAPPDATA;
    if (!local) {
      console.error("Error: LOCALAPPDATA is not set.");
      process.exit(1);
    }
    return join(local, "FoundryVTT", "Data");
  }
  if (process.platform === "darwin") {
    return join(
      process.env.HOME ?? "",
      "Library",
      "Application Support",
      "FoundryVTT",
      "Data",
    );
  }
  return join(process.env.HOME ?? "", ".local", "share", "FoundryVTT", "Data");
}

function ensureDist(moduleRoot) {
  const dist = join(moduleRoot, "dist");
  if (!existsSync(dist)) {
    mkdirSync(dist, { recursive: true });
    console.warn(
      `Warning: dist/ did not exist — created empty folder. Run "npm run build --workspace=<id>" before launching Foundry.`,
    );
  }
  return dist;
}

function linkWindowsJunction(targetDist, linkPath) {
  // Remove existing link or empty conflict carefully
  if (existsSync(linkPath)) {
    const st = lstatSync(linkPath);
    if (st.isSymbolicLink() || st.isDirectory()) {
      // Junctions report as directories; remove with rmdir via cmd for junctions
      const result = spawnSync("cmd", ["/c", "rmdir", linkPath], {
        encoding: "utf8",
      });
      if (result.status !== 0) {
        // Fall back: might be a real directory with files
        try {
          rmSync(linkPath, { recursive: true, force: true });
        } catch {
          console.error(
            `Error: could not remove existing path:\n  ${linkPath}\n${result.stderr || result.stdout}`,
          );
          process.exit(1);
        }
      }
    } else {
      console.error(`Error: refusing to replace non-directory at ${linkPath}`);
      process.exit(1);
    }
  }

  mkdirSync(dirname(linkPath), { recursive: true });

  // mklink /J link target — works without admin / Developer Mode on Windows
  const result = spawnSync(
    "cmd",
    ["/c", "mklink", "/J", linkPath, targetDist],
    { encoding: "utf8" },
  );
  if (result.status !== 0) {
    console.error(result.stderr || result.stdout || "mklink failed");
    process.exit(1);
  }
  console.log(result.stdout.trim() || `Junction created: ${linkPath} <=> ${targetDist}`);
}

function linkPosix(targetDist, linkPath) {
  if (existsSync(linkPath)) {
    rmSync(linkPath, { recursive: true, force: true });
  }
  mkdirSync(dirname(linkPath), { recursive: true });
  const result = spawnSync("ln", ["-s", targetDist, linkPath], {
    encoding: "utf8",
  });
  if (result.status !== 0) {
    console.error(result.stderr || result.stdout || "ln -s failed");
    process.exit(1);
  }
  console.log(`Symlink created: ${linkPath} -> ${targetDist}`);
}

function main() {
  const id = process.argv[2];
  if (!id || id === "-h" || id === "--help") usage(id ? 0 : 1);

  const moduleRoot = join(ROOT, "modules", id);
  if (!existsSync(moduleRoot) || !statSync(moduleRoot).isDirectory()) {
    console.error(`Error: module not found at modules/${id}`);
    process.exit(1);
  }

  const dist = ensureDist(moduleRoot);
  const foundryData = defaultFoundryData();
  const linkPath = join(foundryData, "modules", id);

  console.log(`Module dist: ${dist}`);
  console.log(`Foundry link: ${linkPath}`);

  if (process.platform === "win32") {
    linkWindowsJunction(dist, linkPath);
  } else {
    linkPosix(dist, linkPath);
  }

  console.log("Done. Enable the module in Foundry Setup → Add-on Modules.");
}

main();
