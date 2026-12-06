import {
  DETECT_MAGIC_RANGE_FEET,
  FLAG_ARCANE_PLAYER_KNOWN,
  KNOCK_RANGE_FEET,
  MODULE_ID,
  SOCKET_EVENT,
} from "../constants.ts";
import { getDoorFlags, isArcaneLockActive, isLockedDoor } from "../doors/flags.ts";
import { doorCenter, tokenDistanceToPoint } from "../doors/proximity.ts";
import { refreshArcaneGlows } from "./glow.ts";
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
  if (!center) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Door.NoToken"));
    return;
  }

  const doors = doorsInRange(
    center,
    DETECT_MAGIC_RANGE_FEET,
    (wall) => getDoorFlags(wall).arcaneLock,
  );

  if (!doors.length) {
    ui.notifications.info(game.i18n.localize("WOLFSKEYS.DetectMagic.None"));
    return;
  }

  if (game.user.isGM) {
    for (const wall of doors) {
      await wall.setFlag(MODULE_ID, FLAG_ARCANE_PLAYER_KNOWN, true);
    }
    refreshArcaneGlows();
  } else {
    game.socket.emit(SOCKET_EVENT, {
      action: "revealArcane",
      wallUuids: doors.map((d) => d.uuid),
      userId: game.user.id,
    });
  }

  ui.notifications.info(
    game.i18n.format("WOLFSKEYS.DetectMagic.Revealed", { count: doors.length }),
  );
}

async function handleKnock(activity: {
  actor?: ActorDocumentLike | null;
}): Promise<void> {
  const actor = activity.actor;
  if (!actor) return;

  const pending = getPendingKnockWallUuid();
  if (pending) {
    // Door dialog is already applying effects via castKnockOnDoor
    return;
  }

  const center = casterCenter(activity);
  if (!center) return;

  const doors = doorsInRange(
    center,
    KNOCK_RANGE_FEET,
    (wall) => isLockedDoor(wall) && (isArcaneLockActive(wall) || true),
  ).filter((wall) => isLockedDoor(wall));

  if (!doors.length) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Knock.None"));
    return;
  }

  const target = doors
    .map((wall) => ({ wall, dist: tokenDistanceToPoint(center, doorCenter(wall)) }))
    .sort((a, b) => a.dist - b.dist)[0].wall;

  await applyKnockToWall(target, actor);
}

export function registerSpellHooks(): void {
  const handler = (...args: unknown[]) => {
    const activity = args[0] as {
      item?: { name?: string; type?: string; identifier?: string; system?: { identifier?: string } };
      actor?: ActorDocumentLike | null;
      name?: string;
    };
    if (!activity) return;

    // Activity may nest the spell item differently
    const item =
      activity.item ??
      (foundry.utils.getProperty(activity, "item") as typeof activity.item);

    const wrapped = { ...activity, item, actor: activity.actor ?? item?.actor ?? null };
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
