/**
 * Wolf's Player Lights — player toggle, portable, and viewer-limited ambient lights (Foundry V14).
 */

import { MODULE_ID } from "./constants.ts";
import { registerCarryHooks } from "./carry.ts";
import { registerLightConfig } from "./light-config.ts";
import { registerPlayerControls } from "./player-controls.ts";
import { registerSocket } from "./socket.ts";
import { createModuleApi, registerViewerFilter } from "./viewer.ts";

Hooks.once("init", () => {
  console.log(`${MODULE_ID} | Initializing`);
});

Hooks.once("ready", () => {
  const mod = game.modules.get(MODULE_ID) as { api?: unknown } | undefined | null;
  if (mod) mod.api = createModuleApi();

  registerSocket();
  registerLightConfig();
  registerPlayerControls();
  registerCarryHooks();
  registerViewerFilter();

  console.log(`${MODULE_ID} | Ready`);
});
