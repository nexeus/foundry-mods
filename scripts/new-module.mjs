#!/usr/bin/env node
/**
 * Scaffold a new Foundry v14 module from templates/module.
 *
 * Usage:
 *   npm run new-module -- <module-id> "Human Title"
 *   node ./scripts/new-module.mjs <module-id> "Human Title"
 */

import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const TEMPLATE = join(ROOT, "templates", "module");
const MODULES_DIR = join(ROOT, "modules");

const ID_RE = /^[a-z][a-z0-9-]*$/;

function usage(exitCode = 1) {
  console.error(`Usage: npm run new-module -- <module-id> "Human Title"

  module-id  lowercase letters, numbers, hyphens (e.g. better-targeting)
  title      display name shown in Foundry`);
  process.exit(exitCode);
}

function replacePlaceholders(text, id, title) {
  return text
    .replaceAll("{{MODULE_ID}}", id)
    .replaceAll("{{MODULE_TITLE}}", title);
}

function walkFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      out.push(...walkFiles(full));
    } else {
      out.push(full);
    }
  }
  return out;
}

function renamePlaceholderPaths(root, id) {
  // Deepest paths first so parent renames don't break children
  const entries = [];
  function walk(dir) {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      entries.push(full);
    }
  }
  walk(root);
  entries.sort((a, b) => b.length - a.length);

  for (const full of entries) {
    const base = full.split(/[/\\]/).pop();
    if (base?.includes("{{MODULE_ID}}")) {
      const next = join(dirname(full), base.replaceAll("{{MODULE_ID}}", id));
      renameSync(full, next);
    }
  }
}

function main() {
  const [id, ...titleParts] = process.argv.slice(2);
  const title = titleParts.join(" ").trim();

  if (!id || id === "-h" || id === "--help") usage(id ? 0 : 1);
  if (!title) {
    console.error("Error: missing module title.\n");
    usage(1);
  }
  if (!ID_RE.test(id)) {
    console.error(
      `Error: invalid module id "${id}". Use lowercase letters, numbers, and hyphens; must start with a letter.\n`,
    );
    usage(1);
  }
  if (!existsSync(TEMPLATE)) {
    console.error(`Error: template not found at ${TEMPLATE}`);
    process.exit(1);
  }

  mkdirSync(MODULES_DIR, { recursive: true });
  const dest = join(MODULES_DIR, id);
  if (existsSync(dest)) {
    console.error(`Error: module already exists at modules/${id}`);
    process.exit(1);
  }

  // Avoid copying a .gitkeep-only modules clash; ensure clean copy
  cpSync(TEMPLATE, dest, { recursive: true });
  renamePlaceholderPaths(dest, id);

  for (const file of walkFiles(dest)) {
    const raw = readFileSync(file, "utf8");
    const next = replacePlaceholders(raw, id, title);
    if (next !== raw) writeFileSync(file, next, "utf8");
  }

  console.log(`Created modules/${id}`);
  console.log(`  title: ${title}`);
  console.log(`
Next:
  npm install
  npm run build --workspace=${id}
  npm run link-to-foundry -- ${id}
  npm run dev --workspace=${id}`);
}

main();
