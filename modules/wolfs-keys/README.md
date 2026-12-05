# Wolf's Keys

Foundry VTT **v14** module for **dnd5e**. Create keys from doors and let players unlock or pick locks without the GM manually unlocking.

## Features

1. **Create Key** — On a door’s Wall Configuration, use **Create Key** to make a loot item tied to that door. Drop it into a player’s inventory.
2. **Use Key** — Players click a locked door (or use the key’s context menu **Unlock Matching Door**) to unlock it if they have the matching key and are nearby.
3. **Lockpick DC** — Set a DC on the door. Players with **thieves’ tools** in inventory and **proficiency** can attempt a tool check; success unlocks the door.

Player unlocks are applied by an active GM via the module socket (`socket: true`).

## Setup

From the workspace root:

```bash
npm install
npm run build --workspace=wolfs-keys
npm run link-to-foundry -- wolfs-keys
```

Enable **Wolf's Keys** in Foundry, then lock a door (right-click door icon) and open its wall config to set DC / create a key.

## Dev

```bash
npm run dev --workspace=wolfs-keys
```
