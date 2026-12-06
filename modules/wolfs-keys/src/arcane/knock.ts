import {
  ARCANE_LOCK_SUPPRESS_SECONDS,
  FLAG_ARCANE_SUPPRESSED_UNTIL,
  MODULE_ID,
  SOCKET_EVENT,
} from "../constants.ts";
import { isArcaneLockActive, isLockedDoor } from "../doors/flags.ts";
import { refreshArcaneGlows } from "./glow.ts";

/** Set while casting Knock from the door dialog so spell hooks target the right wall. */
let pendingKnockWallUuid: string | null = null;

export function getPendingKnockWallUuid(): string | null {
  return pendingKnockWallUuid;
}

function normalizeSpellId(value: unknown): string {
  return String(value ?? "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "");
}

export function findKnockSpell(actor: ActorDocumentLike): ItemDocumentLike | null {
  return (
    actor.items.contents.find((item) => {
      if (item.type !== "spell") return false;
      const id = normalizeSpellId(
        foundry.utils.getProperty(item, "system.identifier") || item.name,
      );
      return id === "knock";
    }) ?? null
  );
}

export function actorKnowsKnock(actor: ActorDocumentLike): boolean {
  return !!findKnockSpell(actor);
}

export async function applyKnockToWall(
  wall: WallDocumentLike,
  actor: ActorDocumentLike,
): Promise<void> {
  if (!isLockedDoor(wall)) return;

  const suppress = async () => {
    if (isArcaneLockActive(wall)) {
      const until = (game.time?.worldTime ?? 0) + ARCANE_LOCK_SUPPRESS_SECONDS;
      await wall.setFlag(MODULE_ID, FLAG_ARCANE_SUPPRESSED_UNTIL, until);
    }
    await wall.update({ ds: CONST.WALL_DOOR_STATES.CLOSED });
    refreshArcaneGlows();
  };

  if (game.user.isGM) {
    await suppress();
  } else {
    game.socket.emit(SOCKET_EVENT, {
      action: "knockDoor",
      wallUuid: wall.uuid,
      actorUuid: actor.uuid,
      userId: game.user.id,
    });
  }

  await ChatMessage.create({
    content: `<p>${game.i18n.format("WOLFSKEYS.Knock.Suppressed", {
      name: actor.name,
      minutes: 10,
    })}</p>`,
    speaker: ChatMessage.getSpeaker({ actor }),
  });
}

/**
 * Cast Knock from the locked-door dialog: consume/use the spell if possible, then open the door.
 */
export async function castKnockOnDoor(
  wall: WallDocumentLike,
  actor: ActorDocumentLike,
): Promise<void> {
  const spell = findKnockSpell(actor);
  if (!spell) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Knock.NotKnown"));
    return;
  }

  pendingKnockWallUuid = wall.uuid;
  try {
    const usable = spell as ItemDocumentLike & {
      use?: (...args: unknown[]) => Promise<unknown>;
    };
    if (typeof usable.use === "function") {
      await usable.use({}, { configure: false }, { create: true });
    }
    // Ensure our door effect applies even if the activity hook missed
    await applyKnockToWall(wall, actor);
  } finally {
    pendingKnockWallUuid = null;
  }
}
