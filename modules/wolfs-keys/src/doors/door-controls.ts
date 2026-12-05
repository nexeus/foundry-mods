import { getDoorFlags, isLockedDoor } from "./flags.ts";
import { findNearbyControlledToken } from "./proximity.ts";
import { findKeyForDoor, unlockDoorWithKey } from "../keys/use-key.ts";
import { attemptLockpick } from "../lockpick/attempt.ts";

async function openLockedDoorDialog(wall: WallDocumentLike): Promise<void> {
  const token = findNearbyControlledToken(wall);
  if (!token?.actor) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Door.NoToken"));
    return;
  }

  const actor = token.actor;
  const flags = getDoorFlags(wall);
  const hasKey = !!findKeyForDoor(actor, wall);
  const canPick = flags.lockpickDC > 0;

  if (!hasKey && !canPick) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Door.NoKey"));
    return;
  }

  type Choice = "key" | "pick" | "cancel";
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
      label: game.i18n.format("WOLFSKEYS.Door.PickLock", { dc: flags.lockpickDC }),
      icon: "fa-solid fa-unlock",
      action: "pick",
      default: !hasKey,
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
  }
}

export function registerDoorControls(): void {
  Hooks.once("canvasReady", () => {
    const DoorControl = foundry.canvas.containers.DoorControl;
    const original = DoorControl.prototype._onMouseDown;

    DoorControl.prototype._onMouseDown = function patchedMouseDown(
      this: typeof DoorControl.prototype,
      event: unknown,
    ) {
      const wall = this.wall?.document;
      if (wall && isLockedDoor(wall) && !game.user.isGM) {
        const flags = getDoorFlags(wall);
        const token = findNearbyControlledToken(wall);
        const actor = token?.actor;
        const useful =
          !!actor &&
          (!!findKeyForDoor(actor, wall) || flags.lockpickDC > 0);

        if (useful) {
          void openLockedDoorDialog(wall);
          return;
        }
      }

      return original.call(this, event);
    };
  });
}
