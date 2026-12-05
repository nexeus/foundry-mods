# Foundry VTT v14 Module Workspace

npm workspaces monorepo for building multiple Foundry Virtual Tabletop **v14** modules with TypeScript and Vite.

## Prerequisites

- Node.js 20+
- Foundry VTT v14 installed locally

## Quick start

```bash
npm install
npm run new-module -- my-cool-module "My Cool Module"
npm run build --workspace=my-cool-module
npm run link-to-foundry -- my-cool-module
```

Then enable the module in Foundry (Setup → Add-on Modules). While iterating:

```bash
npm run dev --workspace=my-cool-module
```

Vite rebuilds `modules/<id>/dist` on change. Refresh the Foundry client for JS changes; CSS / lang / templates can hot-reload when declared in `module.json`.

## Repo layout

```text
Mods/
  modules/           # one folder per module (npm workspace packages)
  templates/module/  # scaffold source for new modules
  scripts/           # new-module + link-to-foundry helpers
```

Each module builds to `dist/`. That folder is what Foundry should load (via junction), not `src/`.

## Create a module

```bash
npm run new-module -- <module-id> "Human Title"
```

- `module-id` must be lowercase letters, numbers, and hyphens (e.g. `better-targeting`)
- The folder name and `module.json` `id` must match

## Link into Foundry

By default the linker junctions into:

`%LOCALAPPDATA%\FoundryVTT\Data\modules\<id>`

Override the Foundry **Data** directory if yours differs:

```bash
# PowerShell
$env:FOUNDRY_DATA = "D:\Foundry\Data"
npm run link-to-foundry -- my-cool-module
```

Build at least once before linking so `dist/` exists.

## Workspace scripts

| Command | Purpose |
| --- | --- |
| `npm run new-module -- <id> "Title"` | Scaffold from `templates/module` |
| `npm run build` | Build all modules |
| `npm run build --workspace=<id>` | Build one module |
| `npm run dev --workspace=<id>` | Watch-build one module |
| `npm run link-to-foundry -- <id>` | Junction `dist` into Foundry Data |

## Conventions

- Prefer `esmodules` over classic `scripts`
- Keep Vite output filenames stable (no content hashes) so they match `module.json`
- Namespace settings and flags with the module id (`<id>.*`)

See `.cursor/rules/foundry-v14-modules.mdc` for agent/editor guidance.

## Install on a remote Foundry server (no SSH)

1. Build and pack:
   ```bash
   npm run build --workspace=wolfs-keys
   npm run pack -- wolfs-keys
   ```
2. Publish a GitHub Release that attaches:
   - `release/wolfs-keys/module.json`
   - `release/wolfs-keys/wolfs-keys-<version>.zip` (rename/upload as `wolfs-keys.zip` for the `latest` download URL)
3. In Foundry: **Setup → Install Module** → paste the manifest URL:
   `https://github.com/nexeus/foundry-mods/releases/latest/download/module.json`
