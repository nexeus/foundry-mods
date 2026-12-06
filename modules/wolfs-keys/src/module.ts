/**
 * Wolf's Keys — door keys, lockpicking, and Arcane Lock for Foundry VTT v14 (dnd5e).
 */

import { MODULE_ID } from "./constants.ts";
import { registerGlowLightHooks } from "./arcane/glow-light.ts";
import { registerPasswordChat } from "./arcane/password.ts";
import { registerSpellHooks } from "./arcane/spells.ts";
import { registerDefaultDcOnLock } from "./doors/default-dc.ts";
import { registerDoorControls } from "./doors/door-controls.ts";
import { registerWallConfig } from "./doors/wall-config.ts";
import { registerKeyItemContextMenu } from "./keys/use-key.ts";
import { registerSettings } from "./settings.ts";
import { registerSocket } from "./socket.ts";

Hooks.once("init", () => {
  console.log(`${MODULE_ID} | Initializing`);
  registerSettings();
});

Hooks.once("ready", () => {
  if (game.system.id !== "dnd5e") {
    ui.notifications.error(game.i18n.localize("WOLFSKEYS.Error.NotDnd5e"));
    console.error(`${MODULE_ID} | Requires the dnd5e system`);
    return;
  }

  registerSocket();
  registerWallConfig();
  registerDoorControls();
  registerKeyItemContextMenu();
  registerDefaultDcOnLock();
  registerSpellHooks();
  registerGlowLightHooks();
  registerPasswordChat();

  console.log(`${MODULE_ID} | Ready`);
});
