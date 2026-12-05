import { MODULE_ID, SOCKET_EVENT } from "./constants.ts";
import { getDoorFlags, isLockedDoor } from "./doors/flags.ts";

export type SocketRequest =
  | {
      action: "unlock";
      wallUuid: string;
      actorUuid: string;
      reason: "key" | "lockpick";
      keyItemUuid?: string;
      rollTotal?: number;
      userId: string;
    }
  | {
      action: "error";
      message: string;
      targetUserId: string;
    };

function activeGmUser(): UserLike | undefined {
  return game.users.contents.find((u) => u.isGM && u.active);
}

export function emitUnlockRequest(
  payload: Omit<Extract<SocketRequest, { action: "unlock" }>, "userId">,
) {
  const gm = activeGmUser();
  if (!gm) {
    ui.notifications.error(game.i18n.localize("WOLFSKEYS.Socket.NoGM"));
    return;
  }
  game.socket.emit(SOCKET_EVENT, {
    ...payload,
    userId: game.user.id,
  } satisfies SocketRequest);
}

async function resolveWall(uuid: string): Promise<WallDocumentLike | null> {
  const doc = (await (globalThis as { fromUuid?: (u: string) => Promise<unknown> }).fromUuid?.(
    uuid,
  )) as WallDocumentLike | null;
  return doc ?? null;
}

async function resolveActor(uuid: string): Promise<ActorDocumentLike | null> {
  const doc = (await (globalThis as { fromUuid?: (u: string) => Promise<unknown> }).fromUuid?.(
    uuid,
  )) as ActorDocumentLike | null;
  return doc ?? null;
}

async function handleUnlock(data: Extract<SocketRequest, { action: "unlock" }>) {
  // Only one GM should apply the update
  const gm = activeGmUser();
  if (!gm || gm.id !== game.user.id) return;

  const wall = await resolveWall(data.wallUuid);
  if (!wall || !isLockedDoor(wall)) return;

  const actor = await resolveActor(data.actorUuid);
  if (!actor) return;

  if (data.reason === "key") {
    const flags = getDoorFlags(wall);
    if (!flags.keyId) return;
    const hasKey = actor.items.contents.some((item) => {
      const keyId = item.getFlag(MODULE_ID, "keyId");
      return keyId === flags.keyId;
    });
    if (!hasKey) {
      game.socket.emit(SOCKET_EVENT, {
        action: "error",
        message: game.i18n.localize("WOLFSKEYS.Key.NotOwned"),
        targetUserId: data.userId,
      } satisfies SocketRequest);
      return;
    }
  }

  if (data.reason === "lockpick") {
    const { lockpickDC } = getDoorFlags(wall);
    if (!lockpickDC || data.rollTotal === undefined || data.rollTotal < lockpickDC) {
      return;
    }
  }

  await wall.update({ ds: CONST.WALL_DOOR_STATES.CLOSED });

  const message =
    data.reason === "key"
      ? game.i18n.format("WOLFSKEYS.Key.Unlocked", { name: actor.name })
      : game.i18n.format("WOLFSKEYS.Lockpick.Success", {
          name: actor.name,
          dc: getDoorFlags(wall).lockpickDC,
        });

  await ChatMessage.create({
    content: `<p>${message}</p>`,
    speaker: ChatMessage.getSpeaker({ actor }),
  });
}

function handleError(data: Extract<SocketRequest, { action: "error" }>) {
  if (data.targetUserId !== game.user.id) return;
  ui.notifications.warn(data.message);
}

export function registerSocket(): void {
  game.socket.on(SOCKET_EVENT, (raw: unknown) => {
    const data = raw as SocketRequest;
    if (!data || typeof data !== "object") return;
    if (data.action === "unlock") void handleUnlock(data);
    if (data.action === "error") handleError(data);
  });
}

/** GM can unlock locally without a round-trip. */
export async function unlockDoorAsGm(wall: WallDocumentLike): Promise<void> {
  if (!game.user.isGM) return;
  if (!isLockedDoor(wall)) return;
  await wall.update({ ds: CONST.WALL_DOOR_STATES.CLOSED });
}
