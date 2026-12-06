import { PASSWORD_CHAT_RANGE_FEET } from "../constants.ts";
import {
  getDoorFlags,
  isLockedDoor,
  passwordsMatch,
  resolveLiveWall,
} from "../doors/flags.ts";
import { doorCenter, isTokenNearDoor, tokenDistanceToPoint } from "../doors/proximity.ts";
import { emitDoorRequest, setDoorStateAsGm } from "../socket.ts";

function feetToSpaces(feet: number): number {
  const gridDistance = game.canvas?.grid?.distance || 5;
  return feet / gridDistance;
}

function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&amp;/gi, "&")
    .trim();
}

export function canOfferPassword(wall: WallDocumentLike): boolean {
  const flags = getDoorFlags(wall);
  return (
    flags.arcaneLock &&
    flags.arcaneLockPlayerKnown &&
    flags.arcaneLockPassword.trim().length > 0
  );
}

export async function unlockDoorWithPassword(
  wall: WallDocumentLike,
  actor: ActorDocumentLike,
  tokenCenter: { x: number; y: number },
  attempt: string,
): Promise<boolean> {
  const live = resolveLiveWall(wall);
  if (!isLockedDoor(live)) return false;

  if (!isTokenNearDoor(tokenCenter, live)) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Key.TooFar"));
    return false;
  }

  if (!canOfferPassword(live)) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Password.NotAvailable"));
    return false;
  }

  if (!passwordsMatch(live, attempt)) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Password.Wrong"));
    await ChatMessage.create({
      content: `<p>${game.i18n.format("WOLFSKEYS.Password.WrongChat", { name: actor.name })}</p>`,
      speaker: ChatMessage.getSpeaker({ actor }),
    });
    return false;
  }

  if (game.user.isGM) {
    await setDoorStateAsGm(live, "unlock");
    await ChatMessage.create({
      content: `<p>${game.i18n.format("WOLFSKEYS.Password.Success", { name: actor.name })}</p>`,
      speaker: ChatMessage.getSpeaker({ actor }),
    });
    return true;
  }

  emitDoorRequest({
    action: "setDoor",
    mode: "unlock",
    wallUuid: live.uuid,
    actorUuid: actor.uuid,
    reason: "password",
    passwordAttempt: attempt,
  });
  return true;
}

export async function promptPasswordUnlock(
  wall: WallDocumentLike,
  actor: ActorDocumentLike,
  tokenCenter: { x: number; y: number },
): Promise<void> {
  if (!canOfferPassword(wall)) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Password.NotAvailable"));
    return;
  }

  const result = (await foundry.applications.api.DialogV2.prompt({
    window: { title: game.i18n.localize("WOLFSKEYS.Password.Title") },
    content: `<div class="wolfs-keys-dialog">
      <p>${game.i18n.localize("WOLFSKEYS.Password.Hint")}</p>
      <div class="form-group">
        <input type="text" name="password" value="" placeholder="${game.i18n.localize("WOLFSKEYS.Password.Placeholder")}" autocomplete="off" autofocus />
      </div>
    </div>`,
    ok: {
      label: game.i18n.localize("WOLFSKEYS.Password.Submit"),
      icon: "fa-solid fa-comment",
      callback: (_event: unknown, button: { form?: HTMLFormElement } | null) => {
        const form = button?.form;
        const input = form?.querySelector?.<HTMLInputElement>('input[name="password"]');
        return input?.value?.trim() ?? "";
      },
    },
    rejectClose: false,
  })) as string | null | undefined;

  if (result == null || result === "") return;
  await unlockDoorWithPassword(wall, actor, tokenCenter, result);
}

function speakerTokenCenter(message: {
  speaker?: { token?: string | null; actor?: string | null; scene?: string | null };
}): { x: number; y: number; actor: ActorDocumentLike | null } | null {
  const speaker = message.speaker;
  const scene = game.canvas?.scene;
  if (!scene || !speaker) return null;

  if (speaker.token) {
    const token = (
      scene as unknown as {
        tokens?: CollectionLike<{
          id: string;
          center: { x: number; y: number };
          actor: ActorDocumentLike | null;
          object?: { center: { x: number; y: number } } | null;
        }>;
      }
    ).tokens?.get(speaker.token);
    if (token) {
      return {
        x: token.object?.center?.x ?? token.center.x,
        y: token.object?.center?.y ?? token.center.y,
        actor: token.actor,
      };
    }
  }

  const controlled = game.canvas?.tokens?.controlled ?? [];
  const match = controlled.find((t) => t.actor && t.actor.id === speaker.actor) ?? controlled[0];
  if (!match?.actor) return null;
  return { x: match.center.x, y: match.center.y, actor: match.actor };
}

function findPasswordDoorNear(
  center: { x: number; y: number },
  attempt: string,
): WallDocumentLike | null {
  const scene = game.canvas?.scene;
  if (!scene) return null;
  const maxSpaces = feetToSpaces(PASSWORD_CHAT_RANGE_FEET);
  const gridSize = game.canvas?.grid?.size || 100;
  const maxDist = maxSpaces * gridSize;

  const matches = scene.walls.contents.filter((wall) => {
    if (!isLockedDoor(wall) || !canOfferPassword(wall)) return false;
    if (!passwordsMatch(wall, attempt)) return false;
    return tokenDistanceToPoint(center, doorCenter(wall)) <= maxDist;
  });

  if (!matches.length) return null;
  return matches
    .map((wall) => ({ wall, dist: tokenDistanceToPoint(center, doorCenter(wall)) }))
    .sort((a, b) => a.dist - b.dist)[0].wall;
}

export function registerPasswordChat(): void {
  Hooks.on("createChatMessage", (...args: unknown[]) => {
    const message = args[0] as {
      id?: string;
      content?: string;
      author?: { id?: string };
      user?: { id?: string };
      speaker?: { token?: string | null; actor?: string | null };
    };
    if (!message?.content) return;

    const authorId = message.author?.id ?? message.user?.id;
    // Only the originating client handles the attempt (GM applies via socket / local).
    if (authorId && authorId !== game.user.id) return;

    const attempt = stripHtml(String(message.content));
    if (!attempt || attempt.includes("\n")) return;

    const speaker = speakerTokenCenter(message);
    if (!speaker?.actor) return;

    const wall = findPasswordDoorNear(speaker, attempt);
    if (!wall) return;

    void unlockDoorWithPassword(wall, speaker.actor, speaker, attempt);
  });
}
