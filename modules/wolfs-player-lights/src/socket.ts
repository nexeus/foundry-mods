import { MODULE_ID, SOCKET_EVENT } from "./constants.ts";
import {
  applyDrop,
  applyPickup,
  applyToggleLit,
} from "./actions.ts";

export type SocketRequest =
  | {
      action: "toggleLit";
      lightUuid: string;
      userId: string;
    }
  | {
      action: "pickup";
      lightUuid: string;
      tokenUuid: string;
      userId: string;
    }
  | {
      action: "drop";
      lightUuid: string;
      tokenUuid: string;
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

export function emitLightRequest(
  payload: Omit<Exclude<SocketRequest, { action: "error" }>, "userId">,
): void {
  const gm = activeGmUser();
  if (!gm) {
    ui.notifications.error(game.i18n.localize("WOLFPLIGHTS.Socket.NoGM"));
    return;
  }
  game.socket.emit(SOCKET_EVENT, {
    ...payload,
    userId: game.user.id,
  } satisfies SocketRequest);
}

async function resolveDoc(uuid: string): Promise<unknown | null> {
  return (
    (await (globalThis as { fromUuid?: (u: string) => Promise<unknown> }).fromUuid?.(
      uuid,
    )) ?? null
  );
}

function handleError(data: Extract<SocketRequest, { action: "error" }>): void {
  if (data.targetUserId !== game.user.id) return;
  ui.notifications.warn(data.message);
}

export function registerSocket(): void {
  game.socket.on(SOCKET_EVENT, (raw: unknown) => {
    const data = raw as SocketRequest;
    if (!data || typeof data !== "object") return;

    if (data.action === "error") {
      handleError(data);
      return;
    }

    const gm = activeGmUser();
    if (!gm || gm.id !== game.user.id) return;

    void (async () => {
      try {
        if (data.action === "toggleLit") {
          const light = (await resolveDoc(data.lightUuid)) as AmbientLightDocumentLike | null;
          if (!light) return;
          await applyToggleLit(light);
          return;
        }
        if (data.action === "pickup") {
          const light = (await resolveDoc(data.lightUuid)) as AmbientLightDocumentLike | null;
          const token = (await resolveDoc(data.tokenUuid)) as TokenDocumentLike | null;
          if (!light || !token) return;
          await applyPickup(light, token);
          return;
        }
        if (data.action === "drop") {
          const light = (await resolveDoc(data.lightUuid)) as AmbientLightDocumentLike | null;
          const token = (await resolveDoc(data.tokenUuid)) as TokenDocumentLike | null;
          if (!light || !token) return;
          await applyDrop(light, token);
        }
      } catch (err) {
        console.error(`${MODULE_ID} | Socket action failed`, err);
        game.socket.emit(SOCKET_EVENT, {
          action: "error",
          message: game.i18n.localize("WOLFPLIGHTS.Socket.Failed"),
          targetUserId: data.userId,
        } satisfies SocketRequest);
      }
    })();
  });
}
