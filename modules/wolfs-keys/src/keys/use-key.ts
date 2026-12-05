import { MODULE_ID } from "../constants.ts";
import { getDoorFlags, getKeyItemFlags, isLockedDoor } from "../doors/flags.ts";
import { findNearbyControlledToken, isTokenNearDoor } from "../doors/proximity.ts";
import { emitUnlockRequest, unlockDoorAsGm } from "../socket.ts";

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

export function findKeysOnControlledActors(): Array<{
  actor: ActorDocumentLike;
  item: ItemDocumentLike;
  token: { center: { x: number; y: number }; actor: ActorDocumentLike | null };
}> {
  const results: Array<{
    actor: ActorDocumentLike;
    item: ItemDocumentLike;
    token: { center: { x: number; y: number }; actor: ActorDocumentLike | null };
  }> = [];

  for (const token of game.canvas?.tokens?.controlled ?? []) {
    const actor = token.actor;
    if (!actor) continue;
    for (const item of actor.items.contents) {
      if (getKeyItemFlags(item)) {
        results.push({ actor, item, token });
      }
    }
  }
  return results;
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

export async function unlockDoorWithKey(
  wall: WallDocumentLike,
  actor: ActorDocumentLike,
  tokenCenter: { x: number; y: number },
): Promise<boolean> {
  if (!isLockedDoor(wall)) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Key.NoMatch"));
    return false;
  }

  if (!isTokenNearDoor(tokenCenter, wall)) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Key.TooFar"));
    return false;
  }

  const key = findKeyForDoor(actor, wall);
  if (!key) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Door.NoKey"));
    return false;
  }

  if (game.user.isGM) {
    await unlockDoorAsGm(wall);
    await ChatMessage.create({
      content: `<p>${game.i18n.format("WOLFSKEYS.Key.Unlocked", { name: actor.name })}</p>`,
      speaker: ChatMessage.getSpeaker({ actor }),
    });
    return true;
  }

  emitUnlockRequest({
    action: "unlock",
    wallUuid: wall.uuid,
    actorUuid: actor.uuid,
    reason: "key",
    keyItemUuid: key.uuid,
  });
  return true;
}

export async function useKeyItem(item: ItemDocumentLike): Promise<void> {
  const flags = getKeyItemFlags(item);
  if (!flags) return;

  const actor = item.actor;
  if (!actor) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Key.NotOwned"));
    return;
  }

  const wall = findWallForKeyFlags(flags.keyId, flags.sceneId, flags.wallId);
  if (!wall || !isLockedDoor(wall)) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Key.NoMatch"));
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

  await unlockDoorWithKey(wall, actor, token.center);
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
      icon: '<i class="fas fa-key"></i>',
      condition: () => !!item.actor,
      callback: () => {
        void useKeyItem(item);
      },
    });
  });
}
