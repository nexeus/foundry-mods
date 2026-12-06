import {
  effectiveLockpickDC,
  isClosedUnlockedDoor,
  isLockedDoor,
} from "./flags.ts";
import { findNearbyControlledToken } from "./proximity.ts";
import {
  findKeyForDoor,
  lockDoorWithKey,
  unlockDoorWithKey,
} from "../keys/use-key.ts";
import { attemptLockpick } from "../lockpick/attempt.ts";
import { actorKnowsKnock, castKnockOnDoor } from "../arcane/knock.ts";
import { canOfferPassword, promptPasswordUnlock } from "../arcane/password.ts";
import { lockpickButtonLabel } from "../settings.ts";

async function openLockedDoorDialog(wall: WallDocumentLike): Promise<void> {
  const token = findNearbyControlledToken(wall);
  if (!token?.actor) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Door.NoToken"));
    return;
  }

  const actor = token.actor;
  const hasKey = !!findKeyForDoor(actor, wall);
  const lockpickDC = effectiveLockpickDC(wall);
  const canPick = lockpickDC > 0;
  const canKnock = actorKnowsKnock(actor);
  const canPassword = canOfferPassword(wall);

  type Choice = "key" | "pick" | "knock" | "password" | "cancel";
  const buttons: Array<{
    label: string;
    action: Choice;
    icon?: string;
    default?: boolean;
  }> = [];

  if (canPick) {
    buttons.push({
      label: lockpickButtonLabel(lockpickDC),
      icon: "fa-solid fa-unlock",
      action: "pick",
      default: !hasKey && !canPassword,
    });
  }

  if (canPassword) {
    buttons.push({
      label: game.i18n.localize("WOLFSKEYS.Door.EnterPassword"),
      icon: "fa-solid fa-comment",
      action: "password",
      default: !hasKey,
    });
  }

  if (canKnock) {
    buttons.push({
      label: game.i18n.localize("WOLFSKEYS.Door.CastKnock"),
      icon: "fa-solid fa-hand-sparkles",
      action: "knock",
    });
  }

  if (hasKey) {
    buttons.push({
      label: game.i18n.localize("WOLFSKEYS.Door.UseKey"),
      icon: "fa-solid fa-key",
      action: "key",
      default: true,
    });
  }

  buttons.push({
    label: game.i18n.localize("WOLFSKEYS.Door.Cancel"),
    icon: "fa-solid fa-times",
    action: "cancel",
  });

  const choice = (await foundry.applications.api.DialogV2.wait({
    window: { title: game.i18n.localize("WOLFSKEYS.Door.LockedTitle") },
    content: `<div class="wolfs-keys-dialog"><p>${game.i18n.localize("WOLFSKEYS.Door.LockedHint")}</p></div>`,
    buttons,
    rejectClose: false,
  })) as Choice | null;

  if (!choice || choice === "cancel") return;

  if (choice === "key") {
    await unlockDoorWithKey(wall, actor, token.center);
    return;
  }

  if (choice === "pick") {
    await attemptLockpick(wall, actor, token.center);
    return;
  }

  if (choice === "password") {
    await promptPasswordUnlock(wall, actor, token.center);
    return;
  }

  if (choice === "knock") {
    await castKnockOnDoor(wall, actor);
  }
}

export function registerDoorControls(): void {
  Hooks.once("canvasReady", () => {
    const DoorControl = foundry.canvas.containers.DoorControl;
    const originalDown = DoorControl.prototype._onMouseDown;
    const originalRight = DoorControl.prototype._onRightDown;

    DoorControl.prototype._onMouseDown = function patchedMouseDown(
      this: typeof DoorControl.prototype,
      event: unknown,
    ) {
      const wall = this.wall?.document;
      if (wall && isLockedDoor(wall) && !game.user.isGM) {
        const token = findNearbyControlledToken(wall);
        if (token?.actor) {
          void openLockedDoorDialog(wall);
          return;
        }
        ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Door.NoToken"));
        return;
      }

      return originalDown.call(this, event);
    };

    DoorControl.prototype._onRightDown = function patchedRightDown(
      this: typeof DoorControl.prototype,
      event: unknown,
    ) {
      const wall = this.wall?.document;
      if (!wall?.isDoor || game.user.isGM) {
        return originalRight.call(this, event);
      }

      const token = findNearbyControlledToken(wall);
      const actor = token?.actor;
      if (!actor || !findKeyForDoor(actor, wall)) {
        return originalRight.call(this, event);
      }

      if (isLockedDoor(wall)) {
        void unlockDoorWithKey(wall, actor, token.center);
        return;
      }

      if (isClosedUnlockedDoor(wall)) {
        void lockDoorWithKey(wall, actor, token.center);
        return;
      }

      return originalRight.call(this, event);
    };
  });
}
