/**
 * {{MODULE_TITLE}}
 * Foundry VTT v14 module entry.
 */

const MODULE_ID = "{{MODULE_ID}}";

Hooks.once("init", () => {
  console.log(`${MODULE_ID} | Initializing`);
});

Hooks.once("ready", () => {
  console.log(`${MODULE_ID} | Ready`);
});
