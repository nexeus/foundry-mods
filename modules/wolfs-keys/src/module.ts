/**
 * Wolf's Keys — door keys and lockpicking for Foundry VTT v14 (dnd5e).
 */

import { MODULE_ID } from "./constants.ts";
import { registerDoorControls } from "./doors/door-controls.ts";
import { registerWallConfig } from "./doors/wall-config.ts";
import { registerKeyItemContextMenu } from "./keys/use-key.ts";
import { registerSocket } from "./socket.ts";

Hooks.once("init", () => {
  console.log(`${MODULE_ID} | Initializing`);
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

  console.log(`${MODULE_ID} | Ready`);
});
