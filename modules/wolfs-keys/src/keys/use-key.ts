import { MODULE_ID } from "../constants.ts";
import {
  getDoorFlags,
  getKeyItemFlags,
  isClosedUnlockedDoor,
  isLockedDoor,
} from "../doors/flags.ts";
import { findNearbyControlledToken, isTokenNearDoor } from "../doors/proximity.ts";
import { emitDoorRequest, setDoorStateAsGm } from "../socket.ts";

export function findKeyForDoor(
  actor: ActorDocumentLike,
  wall: WallDocumentLike,
): ItemDocumentLike | null {
  const { keyId } = getDoorFlags(wall);
  if (!keyId) return null;
  return (
    actor.items.contents.find((item) => item.getFlag(MODULE_ID, "keyId") === keyId) ?? null
  );
}

export function findWallForKeyFlags(
  keyId: string,
  sceneId?: string,
  wallId?: string,
): WallDocumentLike | null {
  const scene =
    (sceneId ? game.scenes.get(sceneId) : null) ??
    game.canvas?.scene ??
    null;
  if (!scene) return null;

  if (wallId) {
    const byId = scene.walls.get(wallId);
    if (byId && getDoorFlags(byId).keyId === keyId) return byId;
  }

  return (
    scene.walls.contents.find((wall) => getDoorFlags(wall).keyId === keyId) ?? null
  );
}

async function applyKeyDoorChange(
  wall: WallDocumentLike,
  actor: ActorDocumentLike,
  tokenCenter: { x: number; y: number },
  mode: "lock" | "unlock",
  key: ItemDocumentLike,
): Promise<boolean> {
  if (!isTokenNearDoor(tokenCenter, wall)) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Key.TooFar"));
    return false;
  }

  if (game.user.isGM) {
    await setDoorStateAsGm(wall, mode);
    await ChatMessage.create({
      content: `<p>${game.i18n.format(
        mode === "lock" ? "WOLFSKEYS.Key.Locked" : "WOLFSKEYS.Key.Unlocked",
        { name: actor.name },
      )}</p>`,
      speaker: ChatMessage.getSpeaker({ actor }),
    });
    return true;
  }

  emitDoorRequest({
    action: "setDoor",
    mode,
    wallUuid: wall.uuid,
    actorUuid: actor.uuid,
    reason: "key",
    keyItemUuid: key.uuid,
  });
  return true;
}

export async function unlockDoorWithKey(
  wall: WallDocumentLike,
  actor: ActorDocumentLike,
  tokenCenter: { x: number; y: number },
): Promise<boolean> {
  if (!isLockedDoor(wall)) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Key.NoLockedMatch"));
    return false;
  }

  const key = findKeyForDoor(actor, wall);
  if (!key) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Door.NoKey"));
    return false;
  }

  return applyKeyDoorChange(wall, actor, tokenCenter, "unlock", key);
}

export async function lockDoorWithKey(
  wall: WallDocumentLike,
  actor: ActorDocumentLike,
  tokenCenter: { x: number; y: number },
): Promise<boolean> {
  if (!isClosedUnlockedDoor(wall)) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Key.NoUnlockedMatch"));
    return false;
  }

  const key = findKeyForDoor(actor, wall);
  if (!key) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Door.NoKey"));
    return false;
  }

  return applyKeyDoorChange(wall, actor, tokenCenter, "lock", key);
}

async function useKeyItemOnWall(
  item: ItemDocumentLike,
  mode: "lock" | "unlock",
): Promise<void> {
  const flags = getKeyItemFlags(item);
  if (!flags) return;

  const actor = item.actor;
  if (!actor) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Key.NotOwned"));
    return;
  }

  const wall = findWallForKeyFlags(flags.keyId, flags.sceneId, flags.wallId);
  if (!wall) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Key.NoMatch"));
    return;
  }

  if (mode === "unlock" && !isLockedDoor(wall)) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Key.NoLockedMatch"));
    return;
  }
  if (mode === "lock" && !isClosedUnlockedDoor(wall)) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Key.NoUnlockedMatch"));
    return;
  }

  const token =
    findNearbyControlledToken(wall) ??
    game.canvas?.tokens?.controlled.find((t) => t.actor?.id === actor.id) ??
    null;

  if (!token) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Door.NoToken"));
    return;
  }

  if (mode === "lock") await lockDoorWithKey(wall, actor, token.center);
  else await unlockDoorWithKey(wall, actor, token.center);
}

export async function useKeyItem(item: ItemDocumentLike): Promise<void> {
  await useKeyItemOnWall(item, "unlock");
}

/** Register dnd5e / core context options when available. */
export function registerKeyItemContextMenu(): void {
  Hooks.on("getItemContextOptions", (...args: unknown[]) => {
    const item = args[0] as ItemDocumentLike;
    const options = args[1] as Array<Record<string, unknown>>;
    if (!item || !options) return;
    if (!getKeyItemFlags(item)) return;

    options.push({
      name: game.i18n.localize("WOLFSKEYS.Key.ContextUnlock"),
      icon: '<i class="fas fa-unlock"></i>',
      condition: () => !!item.actor,
      callback: () => {
        void useKeyItemOnWall(item, "unlock");
      },
    });

    options.push({
      name: game.i18n.localize("WOLFSKEYS.Key.ContextLock"),
      icon: '<i class="fas fa-lock"></i>',
      condition: () => !!item.actor,
      callback: () => {
        void useKeyItemOnWall(item, "lock");
      },
    });
  });
}
