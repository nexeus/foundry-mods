import {
  effectiveLockpickDC,
  isLockedDoor,
  resolveLiveWall,
} from "../doors/flags.ts";
import { isTokenNearDoor, type ProximityToken } from "../doors/proximity.ts";
import { lockpickResultMessage } from "../settings.ts";
import { emitDoorRequest, setDoorStateAsGm } from "../socket.ts";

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

function extractRollTotal(rolls: unknown): number | null {
  if (!rolls) return null;

  if (Array.isArray(rolls)) {
    const total = rolls.reduce((sum: number, roll: { total?: number }) => {
      return sum + (typeof roll?.total === "number" ? roll.total : 0);
    }, 0);
    return total;
  }

  if (typeof rolls === "object" && rolls !== null && "total" in rolls) {
    const total = (rolls as { total?: number }).total;
    return typeof total === "number" ? total : null;
  }

  return null;
}

export async function attemptLockpick(
  wall: WallDocumentLike,
  actor: ActorDocumentLike,
  token: ProximityToken,
): Promise<void> {
  const liveWall = resolveLiveWall(wall);
  if (!isLockedDoor(liveWall)) return;

  if (!isTokenNearDoor(token, liveWall)) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Key.TooFar"));
    return;
  }

  // Always re-read from the live wall so Arcane Lock +10 is applied
  const lockpickDC = effectiveLockpickDC(liveWall);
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

  // Re-resolve immediately before the roll in case flags changed.
  const dc = effectiveLockpickDC(resolveLiveWall(wall));

  const rolls = await actor.rollToolCheck(
    { tool: THIEVES_TOOLS, target: dc, dc },
    {},
    { create: true },
  );

  const total = extractRollTotal(rolls);
  if (total === null) return;

  // Authoritative DC again after the roll (Arcane Lock must always apply).
  const requiredDC = effectiveLockpickDC(resolveLiveWall(wall));
  const success = total >= requiredDC;

  if (!success) {
    await ChatMessage.create({
      content: `<p>${lockpickResultMessage("failure", actor.name, requiredDC)}</p>`,
      speaker: ChatMessage.getSpeaker({ actor }),
    });
    return;
  }

  if (game.user.isGM) {
    await setDoorStateAsGm(liveWall, "unlock");
    await ChatMessage.create({
      content: `<p>${lockpickResultMessage("success", actor.name, requiredDC)}</p>`,
      speaker: ChatMessage.getSpeaker({ actor }),
    });
    return;
  }

  emitDoorRequest({
    action: "setDoor",
    mode: "unlock",
    wallUuid: liveWall.uuid,
    actorUuid: actor.uuid,
    reason: "lockpick",
    rollTotal: total,
    targetDC: requiredDC,
  });
}
