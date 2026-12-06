import {
  ARCANE_LOCK_SUPPRESS_SECONDS,
  DETECT_MAGIC_RANGE_FEET,
  FLAG_ARCANE_PLAYER_KNOWN,
  FLAG_ARCANE_SUPPRESSED_UNTIL,
  KNOCK_RANGE_FEET,
  MODULE_ID,
} from "../constants.ts";
import { getDoorFlags, isArcaneLockActive, isLockedDoor } from "../doors/flags.ts";
import { doorCenter, tokenDistanceToPoint } from "../doors/proximity.ts";
import { refreshArcaneGlows } from "./glow.ts";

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

function casterCenter(activity: {
  actor?: ActorDocumentLike | null;
}): { x: number; y: number } | null {
  const actor = activity.actor;
  if (!actor) return null;
  const tokens = actor.getActiveTokens?.(true) ?? [];
  const token = tokens[0];
  if (!token) return null;
  return token.object?.center ?? token.center ?? null;
}

function doorsInRange(
  center: { x: number; y: number },
  rangeFeet: number,
  predicate: (wall: WallDocumentLike) => boolean,
): WallDocumentLike[] {
  const scene = game.canvas?.scene;
  if (!scene) return [];
  const maxDist = feetToPixels(rangeFeet);
  return scene.walls.contents.filter((wall) => {
    if (!predicate(wall)) return false;
    return tokenDistanceToPoint(center, doorCenter(wall)) <= maxDist;
  });
}

async function handleDetectMagic(activity: {
  actor?: ActorDocumentLike | null;
}): Promise<void> {
  const center = casterCenter(activity);
  if (!center) return;

  const doors = doorsInRange(
    center,
    DETECT_MAGIC_RANGE_FEET,
    (wall) => getDoorFlags(wall).arcaneLock && isLockedDoor(wall),
  );

  if (!doors.length) {
    ui.notifications.info(game.i18n.localize("WOLFSKEYS.DetectMagic.None"));
    return;
  }

  // GM applies player-known so all clients see password option + glow
  if (game.user.isGM) {
    for (const wall of doors) {
      await wall.setFlag(MODULE_ID, FLAG_ARCANE_PLAYER_KNOWN, true);
    }
  } else {
    game.socket.emit(`module.${MODULE_ID}`, {
      action: "revealArcane",
      wallUuids: doors.map((d) => d.uuid),
      userId: game.user.id,
    });
  }

  refreshArcaneGlows();
  ui.notifications.info(
    game.i18n.format("WOLFSKEYS.DetectMagic.Revealed", { count: doors.length }),
  );
}

async function suppressArcaneLock(wall: WallDocumentLike): Promise<void> {
  const until = (game.time?.worldTime ?? 0) + ARCANE_LOCK_SUPPRESS_SECONDS;
  await wall.setFlag(MODULE_ID, FLAG_ARCANE_SUPPRESSED_UNTIL, until);
  refreshArcaneGlows();
}

async function handleKnock(activity: {
  actor?: ActorDocumentLike | null;
}): Promise<void> {
  const center = casterCenter(activity);
  if (!center) return;

  const doors = doorsInRange(
    center,
    KNOCK_RANGE_FEET,
    (wall) => isLockedDoor(wall) && isArcaneLockActive(wall),
  );

  if (!doors.length) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Knock.None"));
    return;
  }

  let target = doors[0];
  if (doors.length > 1) {
    // Prefer the closest door
    target = doors
      .map((wall) => ({ wall, dist: tokenDistanceToPoint(center, doorCenter(wall)) }))
      .sort((a, b) => a.dist - b.dist)[0].wall;
  }

  if (game.user.isGM) {
    await suppressArcaneLock(target);
  } else {
    game.socket.emit(`module.${MODULE_ID}`, {
      action: "suppressArcane",
      wallUuid: target.uuid,
      userId: game.user.id,
    });
  }

  const actorName = activity.actor?.name ?? game.user.id;
  await ChatMessage.create({
    content: `<p>${game.i18n.format("WOLFSKEYS.Knock.Suppressed", {
      name: actorName,
      minutes: 10,
    })}</p>`,
  });
}

export function registerSpellHooks(): void {
  const handler = (...args: unknown[]) => {
    const activity = args[0] as {
      item?: { name?: string; type?: string; identifier?: string; system?: { identifier?: string } };
      actor?: ActorDocumentLike | null;
      name?: string;
    };
    if (!activity) return;

    const id = activitySpellIdentity(activity);
    if (id.includes("detectmagic")) {
      void handleDetectMagic(activity);
      return;
    }
    if (id === "knock" || id.endsWith("knock")) {
      void handleKnock(activity);
    }
  };

  Hooks.on("dnd5e.postUseActivity", handler);
  Hooks.on("dnd5e.useItem", (...args: unknown[]) => {
    // Legacy path: item is first arg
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
