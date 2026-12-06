import {
  ARCANE_LOCK_DC_BONUS,
  FLAG_ARCANE_LOCK,
  FLAG_ARCANE_PASSWORD,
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
  arcaneLockSuppressedUntil: number;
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

  return {
    keyId,
    lockpickDC,
    doorLabel: typeof doorLabel === "string" ? doorLabel : undefined,
    arcaneLock: flagBool(wall.getFlag(MODULE_ID, FLAG_ARCANE_LOCK)),
    arcaneLockPassword: typeof password === "string" ? password : "",
    arcaneLockSuppressedUntil:
      typeof suppressed === "number" ? suppressed : Number(suppressed) || 0,
  };
}

export function isArcaneLockActive(wall: WallDocumentLike): boolean {
  const flags = getDoorFlags(wall);
  if (!flags.arcaneLock) return false;
  const now = game.time?.worldTime ?? 0;
  return !(flags.arcaneLockSuppressedUntil > now);
}

export function baseLockpickDC(wall: WallDocumentLike): number {
  const { lockpickDC } = getDoorFlags(wall);
  return lockpickDC > 0 ? lockpickDC : defaultLockpickDC();
}

/** Mundane DC + Arcane Lock bonus when active. */
export function effectiveLockpickDC(wall: WallDocumentLike): number {
  const base = baseLockpickDC(wall);
  const bonus = isArcaneLockActive(wall) ? ARCANE_LOCK_DC_BONUS : 0;
  return base + bonus;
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

export async function setDoorLockpickDC(
  wall: WallDocumentLike,
  dc: number | null,
): Promise<void> {
  if (dc && dc > 0) await wall.setFlag(MODULE_ID, FLAG_LOCKPICK_DC, Math.floor(dc));
  else await wall.unsetFlag?.(MODULE_ID, FLAG_LOCKPICK_DC);
}

/**
 * Persist module flags with setFlag/unsetFlag so keys merge correctly
 * (wall.update on the whole flags.module object can wipe sibling keys).
 */
export async function saveDoorModuleFlags(
  wall: WallDocumentLike,
  data: {
    lockpickDC?: number | null;
    arcaneLock?: boolean;
    arcaneLockPassword?: string;
  },
): Promise<void> {
  const live = resolveLiveWall(wall);

  if ("lockpickDC" in data) {
    const dc = data.lockpickDC;
    if (dc && dc > 0) await live.setFlag(MODULE_ID, FLAG_LOCKPICK_DC, Math.floor(dc));
    else await live.unsetFlag?.(MODULE_ID, FLAG_LOCKPICK_DC);
  }

  if ("arcaneLock" in data) {
    await live.setFlag(MODULE_ID, FLAG_ARCANE_LOCK, Boolean(data.arcaneLock));
  }

  if ("arcaneLockPassword" in data) {
    const password = String(data.arcaneLockPassword ?? "");
    if (password) await live.setFlag(MODULE_ID, FLAG_ARCANE_PASSWORD, password);
    else await live.unsetFlag?.(MODULE_ID, FLAG_ARCANE_PASSWORD);
  }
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

/** Closed but not locked — can be locked with a key. */
export function isClosedUnlockedDoor(wall: WallDocumentLike): boolean {
  return wall.isDoor && wall.ds === CONST.WALL_DOOR_STATES.CLOSED;
}

export function doorLabelFor(wall: WallDocumentLike): string {
  const flagged = wall.getFlag(MODULE_ID, FLAG_DOOR_LABEL);
  if (typeof flagged === "string" && flagged.trim()) return flagged.trim();
  const sceneName = wall.parent?.name ?? game.i18n.localize("WOLFSKEYS.Title");
  return game.i18n.format("WOLFSKEYS.Key.DoorLabel", { scene: sceneName });
}
