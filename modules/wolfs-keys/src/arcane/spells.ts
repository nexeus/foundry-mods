import { DETECT_MAGIC_RANGE_FEET, KNOCK_RANGE_FEET, SOCKET_EVENT } from "../constants.ts";
import { getDoorFlags, isLockedDoor } from "../doors/flags.ts";
import { tokenSharesLevelWithWall } from "../doors/levels.ts";
import {
  doorCenter,
  tokenDistanceToPoint,
  type ProximityToken,
} from "../doors/proximity.ts";
import { setArcaneLockPlayerKnown } from "./glow-light.ts";
import { applyKnockToWall, getPendingKnockWallUuid } from "./knock.ts";

function normalizeSpellId(value: unknown): string {
  return String(value ?? "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "");
}

function activitySpellIdentity(activity: {
  item?: { name?: string; identifier?: string; system?: { identifier?: string } };
  name?: string;
}): string {
  const item = activity.item;
  return normalizeSpellId(
    item?.system?.identifier || item?.identifier || item?.name || activity.name,
  );
}

function feetToPixels(feet: number): number {
  const gridSize = game.canvas?.grid?.size || 100;
  const gridDistance = game.canvas?.grid?.distance || 5;
  return (feet / gridDistance) * gridSize;
}

function casterProximityToken(activity: {
  actor?: ActorDocumentLike | null;
}): ProximityToken | null {
  const actor = activity.actor;
  if (!actor) return null;
  const tokens = actor.getActiveTokens?.(true) ?? [];
  const token = tokens[0] as
    | (TokenDocumentLike & {
        level?: string | null;
        elevation?: number;
        document?: { level?: string | null; elevation?: number } | null;
      })
    | undefined;
  if (!token) return null;
  const center = token.object?.center ?? token.center;
  if (!center) return null;
  return {
    center,
    level: token.level ?? token.document?.level ?? null,
    elevation: token.elevation ?? token.document?.elevation,
    document: token.document ?? token,
  };
}

function doorsInRange(
  token: ProximityToken,
  rangeFeet: number,
  predicate: (wall: WallDocumentLike) => boolean,
): WallDocumentLike[] {
  const scene = game.canvas?.scene;
  if (!scene) return [];
  const maxDist = feetToPixels(rangeFeet);
  return scene.walls.contents.filter((wall) => {
    if (!predicate(wall)) return false;
    if (!tokenSharesLevelWithWall(token, wall)) return false;
    return tokenDistanceToPoint(token.center, doorCenter(wall)) <= maxDist;
  });
}

async function handleDetectMagic(activity: {
  actor?: ActorDocumentLike | null;
}): Promise<void> {
  const token = casterProximityToken(activity);
  if (!token) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Door.NoToken"));
    return;
  }

  const doors = doorsInRange(
    token,
    DETECT_MAGIC_RANGE_FEET,
    (wall) => getDoorFlags(wall).arcaneLock,
  );

  if (!doors.length) {
    ui.notifications.info(game.i18n.localize("WOLFSKEYS.DetectMagic.None"));
    return;
  }

  if (game.user.isGM) {
    for (const wall of doors) {
      await setArcaneLockPlayerKnown(wall, true);
    }
  } else {
    game.socket.emit(SOCKET_EVENT, {
      action: "revealArcane",
      wallUuids: doors.map((d) => d.uuid),
      userId: game.user.id,
    });
  }

  const msg = game.i18n.format("WOLFSKEYS.DetectMagic.Revealed", { count: doors.length });
  ui.notifications.info(msg);
  await ChatMessage.create({
    content: `<p>${msg}</p>`,
    speaker: ChatMessage.getSpeaker({ actor: activity.actor ?? undefined }),
  });
}

async function handleKnock(activity: {
  actor?: ActorDocumentLike | null;
}): Promise<void> {
  const actor = activity.actor;
  if (!actor) return;

  if (getPendingKnockWallUuid()) return;

  const token = casterProximityToken(activity);
  if (!token) return;

  const doors = doorsInRange(token, KNOCK_RANGE_FEET, (wall) => isLockedDoor(wall));
  if (!doors.length) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Knock.None"));
    return;
  }

  const target = doors
    .map((wall) => ({
      wall,
      dist: tokenDistanceToPoint(token.center, doorCenter(wall)),
    }))
    .sort((a, b) => a.dist - b.dist)[0].wall;

  await applyKnockToWall(target, actor);
}

export function registerSpellHooks(): void {
  const handler = (...args: unknown[]) => {
    const activity = args[0] as {
      item?: {
        name?: string;
        type?: string;
        identifier?: string;
        system?: { identifier?: string };
        actor?: ActorDocumentLike | null;
      };
      actor?: ActorDocumentLike | null;
      name?: string;
    };
    if (!activity) return;

    const item = activity.item;
    const wrapped = {
      ...activity,
      item,
      actor: activity.actor ?? item?.actor ?? null,
    };
    const id = activitySpellIdentity(wrapped);

    if (id.includes("detectmagic")) {
      void handleDetectMagic(wrapped);
      return;
    }
    if (id === "knock") {
      void handleKnock(wrapped);
    }
  };

  Hooks.on("dnd5e.postUseActivity", handler);
  Hooks.on("dnd5e.useItem", (...args: unknown[]) => {
    const item = args[0] as {
      name?: string;
      identifier?: string;
      system?: { identifier?: string };
      actor?: ActorDocumentLike | null;
      type?: string;
    };
    if (!item) return;
    handler({ item, actor: item.actor, name: item.name });
  });
}
