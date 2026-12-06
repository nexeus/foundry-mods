import {
  canAttemptPassword,
  effectiveLockpickDC,
  getDoorFlags,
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
import { attemptPasswordUnlock } from "../arcane/password.ts";
import { lockpickButtonLabel } from "../settings.ts";

async function openLockedDoorDialog(wall: WallDocumentLike): Promise<void> {
  const token = findNearbyControlledToken(wall);
  if (!token?.actor) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Door.NoToken"));
    return;
  }

  const actor = token.actor;
  const flags = getDoorFlags(wall);
  const hasKey = !!findKeyForDoor(actor, wall);
  const dc = effectiveLockpickDC(wall);
  const canPick = dc > 0;
  const canPassword = canAttemptPassword(wall);

  if (!hasKey && !canPick && !canPassword) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Door.NoKey"));
    return;
  }

  type Choice = "key" | "pick" | "password" | "cancel";
  const buttons: Array<{
    label: string;
    action: Choice;
    icon?: string;
    default?: boolean;
  }> = [];

  if (hasKey) {
    buttons.push({
      label: game.i18n.localize("WOLFSKEYS.Door.UseKey"),
      icon: "fa-solid fa-key",
      action: "key",
      default: true,
    });
  }

  if (canPick) {
    buttons.push({
      label: lockpickButtonLabel(dc),
      icon: "fa-solid fa-unlock",
      action: "pick",
      default: !hasKey,
    });
  }

  if (canPassword) {
    buttons.push({
      label: game.i18n.localize("WOLFSKEYS.Door.EnterPassword"),
      icon: "fa-solid fa-scroll",
      action: "password",
      default: !hasKey && !canPick,
    });
  }

  buttons.push({
    label: game.i18n.localize("WOLFSKEYS.Door.Cancel"),
    icon: "fa-solid fa-times",
    action: "cancel",
  });

  const hint = flags.arcaneLock
    ? game.i18n.localize("WOLFSKEYS.Door.LockedHintArcane")
    : game.i18n.localize("WOLFSKEYS.Door.LockedHint");

  const choice = (await foundry.applications.api.DialogV2.wait({
    window: { title: game.i18n.localize("WOLFSKEYS.Door.LockedTitle") },
    content: `<div class="wolfs-keys-dialog"><p>${hint}</p></div>`,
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
    await attemptPasswordUnlock(wall, actor, token.center);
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
        const actor = token?.actor;
        const useful =
          !!actor &&
          (!!findKeyForDoor(actor, wall) ||
            effectiveLockpickDC(wall) > 0 ||
            canAttemptPassword(wall));

        if (useful) {
          void openLockedDoorDialog(wall);
          return;
        }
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
