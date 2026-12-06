import {
  ARCANE_LOCK_SUPPRESS_SECONDS,
  FLAG_ARCANE_SUPPRESSED_UNTIL,
  MODULE_ID,
  SOCKET_EVENT,
} from "./constants.ts";
import { setArcaneLockPlayerKnown } from "./arcane/glow-light.ts";
import {
  effectiveLockpickDC,
  getDoorFlags,
  isClosedUnlockedDoor,
  isLockedDoor,
  passwordsMatch,
  resolveLiveWall,
} from "./doors/flags.ts";
import { lockpickResultMessage } from "./settings.ts";

export type SocketRequest =
  | {
      action: "setDoor";
      mode: "lock" | "unlock";
      wallUuid: string;
      actorUuid: string;
      reason: "key" | "lockpick" | "password";
      keyItemUuid?: string;
      rollTotal?: number;
      targetDC?: number;
      passwordAttempt?: string;
      userId: string;
    }
  | {
      action: "suppressArcane";
      wallUuid: string;
      userId: string;
    }
  | {
      action: "revealArcane";
      wallUuids: string[];
      userId: string;
    }
  | {
      action: "knockDoor";
      wallUuid: string;
      actorUuid: string;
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

export function emitDoorRequest(
  payload: Omit<Extract<SocketRequest, { action: "setDoor" }>, "userId">,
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

function actorHasKeyForWall(actor: ActorDocumentLike, wall: WallDocumentLike): boolean {
  const flags = getDoorFlags(wall);
  if (!flags.keyId) return false;
  return actor.items.contents.some(
    (item) => item.getFlag(MODULE_ID, "keyId") === flags.keyId,
  );
}

async function handleSetDoor(data: Extract<SocketRequest, { action: "setDoor" }>) {
  const gm = activeGmUser();
  if (!gm || gm.id !== game.user.id) return;

  const resolved = await resolveWall(data.wallUuid);
  if (!resolved) return;
  const wall = resolveLiveWall(resolved);

  const actor = await resolveActor(data.actorUuid);
  if (!actor) return;

  if (data.mode === "unlock" && !isLockedDoor(wall)) return;
  if (data.mode === "lock" && !isClosedUnlockedDoor(wall)) return;

  if (data.reason === "key") {
    if (!actorHasKeyForWall(actor, wall)) {
      game.socket.emit(SOCKET_EVENT, {
        action: "error",
        message: game.i18n.localize("WOLFSKEYS.Key.NotOwned"),
        targetUserId: data.userId,
      } satisfies SocketRequest);
      return;
    }
  }

  if (data.reason === "lockpick") {
    if (data.mode !== "unlock") return;
    const dc = effectiveLockpickDC(wall);
    if (!dc || data.rollTotal === undefined || data.rollTotal < dc) {
      game.socket.emit(SOCKET_EVENT, {
        action: "error",
        message: lockpickResultMessage("failure", actor.name, dc),
        targetUserId: data.userId,
      } satisfies SocketRequest);
      return;
    }
  }

  if (data.reason === "password") {
    if (data.mode !== "unlock") return;
    if (!passwordsMatch(wall, data.passwordAttempt ?? "")) {
      game.socket.emit(SOCKET_EVENT, {
        action: "error",
        message: game.i18n.localize("WOLFSKEYS.Password.Wrong"),
        targetUserId: data.userId,
      } satisfies SocketRequest);
      return;
    }
  }

  const nextState =
    data.mode === "lock"
      ? CONST.WALL_DOOR_STATES.LOCKED
      : CONST.WALL_DOOR_STATES.CLOSED;
  await wall.update({ ds: nextState });

  let message: string;
  if (data.reason === "lockpick") {
    message = lockpickResultMessage("success", actor.name, effectiveLockpickDC(wall));
  } else if (data.reason === "password") {
    message = game.i18n.format("WOLFSKEYS.Password.Success", { name: actor.name });
  } else if (data.mode === "lock") {
    message = game.i18n.format("WOLFSKEYS.Key.Locked", { name: actor.name });
  } else {
    message = game.i18n.format("WOLFSKEYS.Key.Unlocked", { name: actor.name });
  }

  await ChatMessage.create({
    content: `<p>${message}</p>`,
    speaker: ChatMessage.getSpeaker({ actor }),
  });
}

async function handleSuppressArcane(
  data: Extract<SocketRequest, { action: "suppressArcane" }>,
) {
  const gm = activeGmUser();
  if (!gm || gm.id !== game.user.id) return;
  const wall = await resolveWall(data.wallUuid);
  if (!wall) return;
  const until = (game.time?.worldTime ?? 0) + ARCANE_LOCK_SUPPRESS_SECONDS;
  await wall.setFlag(MODULE_ID, FLAG_ARCANE_SUPPRESSED_UNTIL, until);
}

async function handleRevealArcane(
  data: Extract<SocketRequest, { action: "revealArcane" }>,
) {
  const gm = activeGmUser();
  if (!gm || gm.id !== game.user.id) return;
  for (const uuid of data.wallUuids) {
    const wall = await resolveWall(uuid);
    if (!wall) continue;
    await setArcaneLockPlayerKnown(wall, true);
  }
}

async function handleKnockDoor(data: Extract<SocketRequest, { action: "knockDoor" }>) {
  const gm = activeGmUser();
  if (!gm || gm.id !== game.user.id) return;
  const wall = await resolveWall(data.wallUuid);
  if (!wall || !isLockedDoor(wall)) return;

  const until = (game.time?.worldTime ?? 0) + ARCANE_LOCK_SUPPRESS_SECONDS;
  await wall.setFlag(MODULE_ID, FLAG_ARCANE_SUPPRESSED_UNTIL, until);
  await wall.update({ ds: CONST.WALL_DOOR_STATES.CLOSED });
}

function handleError(data: Extract<SocketRequest, { action: "error" }>) {
  if (data.targetUserId !== game.user.id) return;
  ui.notifications.warn(data.message);
}

export function registerSocket(): void {
  game.socket.on(SOCKET_EVENT, (raw: unknown) => {
    const data = raw as SocketRequest;
    if (!data || typeof data !== "object") return;
    if (data.action === "setDoor") void handleSetDoor(data);
    if (data.action === "suppressArcane") void handleSuppressArcane(data);
    if (data.action === "revealArcane") void handleRevealArcane(data);
    if (data.action === "knockDoor") void handleKnockDoor(data);
    if (data.action === "error") handleError(data);
  });
}

export async function setDoorStateAsGm(
  wall: WallDocumentLike,
  mode: "lock" | "unlock",
): Promise<void> {
  if (!game.user.isGM) return;
  const live = resolveLiveWall(wall);
  if (mode === "unlock" && !isLockedDoor(live)) return;
  if (mode === "lock" && !isClosedUnlockedDoor(live)) return;
  await live.update({
    ds:
      mode === "lock"
        ? CONST.WALL_DOOR_STATES.LOCKED
        : CONST.WALL_DOOR_STATES.CLOSED,
  });
}

export async function unlockDoorAsGm(wall: WallDocumentLike): Promise<void> {
  await setDoorStateAsGm(wall, "unlock");
}
