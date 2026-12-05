import { getDoorFlags, isLockedDoor } from "../doors/flags.ts";
import { isTokenNearDoor } from "../doors/proximity.ts";
import { emitUnlockRequest, unlockDoorAsGm } from "../socket.ts";

const THIEVES_TOOLS = "thief";

function actorHasThievesTools(actor: ActorDocumentLike): ItemDocumentLike | null {
  return (
    actor.items.contents.find((item) => {
      if (item.type !== "tool") return false;
      const base = foundry.utils.getProperty(item, "system.type.baseItem");
      return base === THIEVES_TOOLS;
    }) ?? null
  );
}

function actorIsProficientWithThievesTools(actor: ActorDocumentLike): boolean {
  const tool = actor.system.tools?.[THIEVES_TOOLS];
  if (!tool) return false;
  if (tool.prof?.hasProficiency) return true;
  return (tool.value ?? 0) >= 1;
}

export async function attemptLockpick(
  wall: WallDocumentLike,
  actor: ActorDocumentLike,
  tokenCenter: { x: number; y: number },
): Promise<void> {
  if (!isLockedDoor(wall)) return;

  if (!isTokenNearDoor(tokenCenter, wall)) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Key.TooFar"));
    return;
  }

  const { lockpickDC } = getDoorFlags(wall);
  if (!lockpickDC || lockpickDC <= 0) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Lockpick.NoDC"));
    return;
  }

  if (!actorHasThievesTools(actor)) {
    ui.notifications.warn(
      game.i18n.format("WOLFSKEYS.Lockpick.NoTools", { name: actor.name }),
    );
    return;
  }

  if (!actorIsProficientWithThievesTools(actor)) {
    ui.notifications.warn(
      game.i18n.format("WOLFSKEYS.Lockpick.NotProficient", { name: actor.name }),
    );
    return;
  }

  if (typeof actor.rollToolCheck !== "function") {
    ui.notifications.error(game.i18n.localize("WOLFSKEYS.Error.NotDnd5e"));
    return;
  }

  ui.notifications.info(game.i18n.localize("WOLFSKEYS.Lockpick.Rolling"));

  const rolls = await actor.rollToolCheck(
    { tool: THIEVES_TOOLS },
    {},
    { create: true },
  );

  if (!rolls?.length) return;

  const total = rolls.reduce((sum, roll) => sum + (roll.total ?? 0), 0);
  const success = total >= lockpickDC;

  if (!success) {
    await ChatMessage.create({
      content: `<p>${game.i18n.format("WOLFSKEYS.Lockpick.Failure", {
        name: actor.name,
        dc: lockpickDC,
      })}</p>`,
      speaker: ChatMessage.getSpeaker({ actor }),
    });
    return;
  }

  if (game.user.isGM) {
    await unlockDoorAsGm(wall);
    await ChatMessage.create({
      content: `<p>${game.i18n.format("WOLFSKEYS.Lockpick.Success", {
        name: actor.name,
        dc: lockpickDC,
      })}</p>`,
      speaker: ChatMessage.getSpeaker({ actor }),
    });
    return;
  }

  emitUnlockRequest({
    action: "unlock",
    wallUuid: wall.uuid,
    actorUuid: actor.uuid,
    reason: "lockpick",
    rollTotal: total,
  });
}
