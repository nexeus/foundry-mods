import {
  ARCANE_LOCK_DC_BONUS,
  FLAG_ARCANE_DC_BAKED,
  FLAG_ARCANE_GLOW_LIGHT_ID,
  FLAG_ARCANE_LOCK,
  FLAG_ARCANE_PASSWORD,
  FLAG_ARCANE_PLAYER_KNOWN,
  FLAG_ARCANE_SUPPRESSED_UNTIL,
  FLAG_DOOR_LABEL,
  FLAG_KEY_ID,
  FLAG_LOCKPICK_DC,
  FLAG_SCENE_ID,
  FLAG_WALL_ID,
  MODULE_ID,
} from "../constants.ts";
import { defaultLockpickDC } from "../settings.ts";

export interface DoorKeyFlags {
  keyId: string;
  lockpickDC: number;
  doorLabel?: string;
  arcaneLock: boolean;
  arcaneLockPassword: string;
  arcaneLockPlayerKnown: boolean;
  arcaneLockSuppressedUntil: number;
  arcaneGlowLightId: string;
  arcaneDcBaked: boolean;
}

export interface KeyItemFlags {
  keyId: string;
  sceneId: string;
  wallId: string;
  doorLabel?: string;
}

/** Foundry form checkboxes often store "true"/"false" strings. */
export function flagBool(value: unknown): boolean {
  return value === true || value === 1 || value === "true" || value === "1";
}

export function getDoorFlags(wall: WallDocumentLike): DoorKeyFlags {
  const keyId = String(wall.getFlag(MODULE_ID, FLAG_KEY_ID) ?? "");
  const rawDc = wall.getFlag(MODULE_ID, FLAG_LOCKPICK_DC);
  const lockpickDC = typeof rawDc === "number" ? rawDc : Number(rawDc) || 0;
  const doorLabel = wall.getFlag(MODULE_ID, FLAG_DOOR_LABEL);
  const password = wall.getFlag(MODULE_ID, FLAG_ARCANE_PASSWORD);
  const suppressed = wall.getFlag(MODULE_ID, FLAG_ARCANE_SUPPRESSED_UNTIL);
  const lightId = wall.getFlag(MODULE_ID, FLAG_ARCANE_GLOW_LIGHT_ID);

  return {
    keyId,
    lockpickDC,
    doorLabel: typeof doorLabel === "string" ? doorLabel : undefined,
    arcaneLock: flagBool(wall.getFlag(MODULE_ID, FLAG_ARCANE_LOCK)),
    arcaneLockPassword: typeof password === "string" ? password : "",
    arcaneLockPlayerKnown: flagBool(wall.getFlag(MODULE_ID, FLAG_ARCANE_PLAYER_KNOWN)),
    arcaneLockSuppressedUntil:
      typeof suppressed === "number" ? suppressed : Number(suppressed) || 0,
    arcaneGlowLightId: typeof lightId === "string" ? lightId : "",
    arcaneDcBaked: flagBool(wall.getFlag(MODULE_ID, FLAG_ARCANE_DC_BAKED)),
  };
}

export function isArcaneLockActive(wall: WallDocumentLike): boolean {
  const flags = getDoorFlags(wall);
  if (!flags.arcaneLock) return false;
  const now = game.time?.worldTime ?? 0;
  return !(flags.arcaneLockSuppressedUntil > now);
}

/**
 * Lockpick DC used for rolls.
 * Arcane Lock +10 is normally baked into lockpickDC (arcaneDcBaked).
 * If Arcane is on but bake never persisted, still add +10 so picks stay correct.
 * Knock suppression peels the baked bonus temporarily.
 */
export function effectiveLockpickDC(wall: WallDocumentLike): number {
  const flags = getDoorFlags(wall);
  let dc = flags.lockpickDC > 0 ? flags.lockpickDC : defaultLockpickDC();
  if (!flags.arcaneLock) return dc;

  const now = game.time?.worldTime ?? 0;
  const suppressed = flags.arcaneLockSuppressedUntil > now;

  if (suppressed) {
    if (flags.arcaneDcBaked) dc = Math.max(1, dc - ARCANE_LOCK_DC_BONUS);
    return dc;
  }

  if (!flags.arcaneDcBaked) dc += ARCANE_LOCK_DC_BONUS;
  return dc;
}

/** Resolve the live wall document from the current scene when possible. */
export function resolveLiveWall(wall: WallDocumentLike): WallDocumentLike {
  const id = wall.id;
  const fromScene = game.canvas?.scene?.walls?.get(id);
  if (fromScene) return fromScene;
  const parentId = wall.parent?.id;
  if (parentId) {
    const scene = game.scenes.get(parentId);
    const fromParent = scene?.walls.get(id);
    if (fromParent) return fromParent;
  }
  return wall;
}

export function passwordsMatch(wall: WallDocumentLike, attempt: string): boolean {
  const expected = getDoorFlags(wall).arcaneLockPassword.trim().toLowerCase();
  if (!expected) return false;
  return attempt.trim().toLowerCase() === expected;
}

export async function ensureDoorKeyId(wall: WallDocumentLike): Promise<string> {
  const existing = String(wall.getFlag(MODULE_ID, FLAG_KEY_ID) ?? "");
  if (existing) return existing;
  const keyId = foundry.utils.randomID();
  await wall.setFlag(MODULE_ID, FLAG_KEY_ID, keyId);
  return keyId;
}

/**
 * Persist module flags in one update using dotted paths so keys merge
 * and Arcane Lock + DC bake cannot partially apply.
 */
export async function saveDoorModuleFlags(
  wall: WallDocumentLike,
  data: {
    lockpickDC?: number | null;
    arcaneLock?: boolean;
    arcaneLockPassword?: string | null;
    arcaneLockPlayerKnown?: boolean;
    arcaneDcBaked?: boolean;
  },
): Promise<void> {
  const live = resolveLiveWall(wall);
  const update: Record<string, unknown> = {};

  if ("arcaneLock" in data) {
    update[`flags.${MODULE_ID}.${FLAG_ARCANE_LOCK}`] = Boolean(data.arcaneLock);
  }

  if ("lockpickDC" in data) {
    const dc = data.lockpickDC;
    if (dc && dc > 0) {
      update[`flags.${MODULE_ID}.${FLAG_LOCKPICK_DC}`] = Math.floor(dc);
    } else {
      update[`flags.${MODULE_ID}.-=${FLAG_LOCKPICK_DC}`] = null;
    }
  }

  if ("arcaneLockPassword" in data) {
    const password = String(data.arcaneLockPassword ?? "").trim();
    if (password) {
      update[`flags.${MODULE_ID}.${FLAG_ARCANE_PASSWORD}`] = password;
    } else {
      update[`flags.${MODULE_ID}.-=${FLAG_ARCANE_PASSWORD}`] = null;
    }
  }

  if ("arcaneLockPlayerKnown" in data) {
    update[`flags.${MODULE_ID}.${FLAG_ARCANE_PLAYER_KNOWN}`] = Boolean(
      data.arcaneLockPlayerKnown,
    );
  }

  if ("arcaneDcBaked" in data) {
    update[`flags.${MODULE_ID}.${FLAG_ARCANE_DC_BAKED}`] = Boolean(data.arcaneDcBaked);
  }

  if (!Object.keys(update).length) return;
  await live.update(update);
}

export function getKeyItemFlags(item: ItemDocumentLike): KeyItemFlags | null {
  const keyId = item.getFlag(MODULE_ID, FLAG_KEY_ID);
  const sceneId = item.getFlag(MODULE_ID, FLAG_SCENE_ID);
  const wallId = item.getFlag(MODULE_ID, FLAG_WALL_ID);
  if (typeof keyId !== "string" || !keyId) return null;
  if (typeof sceneId !== "string" || typeof wallId !== "string") return null;
  const doorLabel = item.getFlag(MODULE_ID, FLAG_DOOR_LABEL);
  return {
    keyId,
    sceneId,
    wallId,
    doorLabel: typeof doorLabel === "string" ? doorLabel : undefined,
  };
}

export function isLockedDoor(wall: WallDocumentLike): boolean {
  return wall.isDoor && wall.ds === CONST.WALL_DOOR_STATES.LOCKED;
}

export function isClosedUnlockedDoor(wall: WallDocumentLike): boolean {
  return wall.isDoor && wall.ds === CONST.WALL_DOOR_STATES.CLOSED;
}

export function doorLabelFor(wall: WallDocumentLike): string {
  const flagged = wall.getFlag(MODULE_ID, FLAG_DOOR_LABEL);
  if (typeof flagged === "string" && flagged.trim()) return flagged.trim();
  const sceneName = wall.parent?.name ?? game.i18n.localize("WOLFSKEYS.Title");
  return game.i18n.format("WOLFSKEYS.Key.DoorLabel", { scene: sceneName });
}
