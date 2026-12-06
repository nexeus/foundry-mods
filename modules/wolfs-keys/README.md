# Wolf's Keys

Foundry VTT **v14** module for **dnd5e**. Create keys from doors and let players unlock or pick locks without the GM manually unlocking.

## Features

1. **Create Key** — On a door’s Wall Configuration, use **Create Key** to make a loot item tied to that door. Drop it into a player’s inventory.
2. **Use Key** — Players click a locked door (or use the key’s context menu) to unlock/lock if they have the matching key and are nearby. Right-click toggles lock with a key.
3. **Lockpick DC** — Defaults to **10** when a door is locked. Players with **thieves’ tools** + proficiency can pick it.
4. **Arcane Lock** — Optional per door: +10 DC, password (shown when players know about it), Knock suppresses for 10 minutes, Detect Magic reveals nearby Arcane Locks with a blue glow and enables the password option.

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
