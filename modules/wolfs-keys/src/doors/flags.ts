import {
  FLAG_DOOR_LABEL,
  FLAG_KEY_ID,
  FLAG_LOCKPICK_DC,
  FLAG_SCENE_ID,
  FLAG_WALL_ID,
  MODULE_ID,
} from "../constants.ts";

export interface DoorKeyFlags {
  keyId: string;
  lockpickDC: number;
  doorLabel?: string;
}

export interface KeyItemFlags {
  keyId: string;
  sceneId: string;
  wallId: string;
  doorLabel?: string;
}

export function getDoorFlags(wall: WallDocumentLike): DoorKeyFlags {
  const keyId = String(wall.getFlag(MODULE_ID, FLAG_KEY_ID) ?? "");
  const rawDc = wall.getFlag(MODULE_ID, FLAG_LOCKPICK_DC);
  const lockpickDC = typeof rawDc === "number" ? rawDc : Number(rawDc) || 0;
  const doorLabel = wall.getFlag(MODULE_ID, FLAG_DOOR_LABEL);
  return {
    keyId,
    lockpickDC,
    doorLabel: typeof doorLabel === "string" ? doorLabel : undefined,
  };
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
  const value = dc && dc > 0 ? Math.floor(dc) : null;
  await wall.setFlag(MODULE_ID, FLAG_LOCKPICK_DC, value);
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

export function doorLabelFor(wall: WallDocumentLike): string {
  const flagged = wall.getFlag(MODULE_ID, FLAG_DOOR_LABEL);
  if (typeof flagged === "string" && flagged.trim()) return flagged.trim();
  const sceneName = wall.parent?.name ?? game.i18n.localize("WOLFSKEYS.Title");
  return game.i18n.format("WOLFSKEYS.Key.DoorLabel", { scene: sceneName });
}
