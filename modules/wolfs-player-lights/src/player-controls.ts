import { applyPickup, applyToggleLit } from "./actions.ts";
import { getLightFlags, isPlayerInteractive, resolveLiveLight } from "./flags.ts";
import {
  findNearbyControlledToken,
  tokenUuid,
  type ProximityToken,
} from "./proximity.ts";
import { emitLightRequest } from "./socket.ts";

async function openLightDialog(
  light: AmbientLightDocumentLike,
  token: ProximityToken,
): Promise<void> {
  const live = resolveLiveLight(light);
  const flags = getLightFlags(live);
  const uuid = tokenUuid(token);
  if (!uuid) {
    ui.notifications.warn(game.i18n.localize("WOLFPLIGHTS.Error.NoToken"));
    return;
  }

  type Choice = "pickup" | "toggle" | "cancel";
  const buttons: Array<{
    label: string;
    action: Choice;
    icon?: string;
    default?: boolean;
  }> = [];

  if (flags.portable && !flags.carriedByTokenUuid) {
    buttons.push({
      label: game.i18n.localize("WOLFPLIGHTS.Dialog.Pickup"),
      icon: "fa-solid fa-hand",
      action: "pickup",
      default: true,
    });
  }

  if (flags.playerToggle) {
    buttons.push({
      label: game.i18n.localize(
        flags.isLit ? "WOLFPLIGHTS.Dialog.Snuff" : "WOLFPLIGHTS.Dialog.Light",
      ),
      icon: flags.isLit ? "fa-solid fa-moon" : "fa-solid fa-fire",
      action: "toggle",
      default: !flags.portable || !!flags.carriedByTokenUuid,
    });
  }

  buttons.push({
    label: game.i18n.localize("WOLFPLIGHTS.Dialog.Cancel"),
    icon: "fa-solid fa-times",
    action: "cancel",
  });

  if (buttons.length <= 1) {
    ui.notifications.warn(game.i18n.localize("WOLFPLIGHTS.Dialog.NoActions"));
    return;
  }

  const choice = (await foundry.applications.api.DialogV2.wait({
    window: { title: game.i18n.localize("WOLFPLIGHTS.Dialog.Title") },
    content: `<div class="wolfs-player-lights-dialog"><p>${game.i18n.localize(
      "WOLFPLIGHTS.Dialog.Hint",
    )}</p></div>`,
    buttons,
    rejectClose: false,
  })) as Choice | null;

  if (!choice || choice === "cancel") return;

  if (choice === "toggle") {
    if (game.user.isGM) await applyToggleLit(live);
    else emitLightRequest({ action: "toggleLit", lightUuid: live.uuid });
    return;
  }

  if (choice === "pickup") {
    if (game.user.isGM) {
      const doc = token.document ?? (token as unknown as TokenDocumentLike);
      await applyPickup(live, doc);
    } else {
      emitLightRequest({
        action: "pickup",
        lightUuid: live.uuid,
        tokenUuid: uuid,
      });
    }
  }
}

function tryOpenForLight(light: AmbientLightDocumentLike): boolean {
  if (game.user.isGM) return false;
  if (!isPlayerInteractive(light)) return false;

  const token = findNearbyControlledToken(light);
  if (!token?.actor) {
    ui.notifications.warn(game.i18n.localize("WOLFPLIGHTS.Error.NoToken"));
    return true; // consume click so they don't get default behavior
  }

  void openLightDialog(light, token);
  return true;
}

export function registerPlayerControls(): void {
  Hooks.once("canvasReady", () => {
    const AmbientLight =
      foundry.canvas?.placeables?.AmbientLight ??
      (CONFIG as { AmbientLight?: { objectClass?: { prototype: AmbientLightPlaceable } } })
        .AmbientLight?.objectClass;

    if (!AmbientLight?.prototype) {
      console.warn("wolfs-player-lights | AmbientLight placeable not found");
      return;
    }

    const proto = AmbientLight.prototype as AmbientLightPlaceable;
    const originalRight =
      proto._onClickRight?.bind(proto) ??
      proto._onRightDown?.bind(proto) ??
      null;

    const handler = function patchedRightClick(
      this: { document?: AmbientLightDocumentLike },
      event: unknown,
    ) {
      const light = this.document;
      if (light && tryOpenForLight(light)) {
        (event as { stopPropagation?: () => void; preventDefault?: () => void })
          ?.stopPropagation?.();
        (event as { preventDefault?: () => void })?.preventDefault?.();
        return;
      }
      if (typeof originalRight === "function") {
        return originalRight.call(this, event);
      }
    };

    if (typeof proto._onClickRight === "function") {
      proto._onClickRight = handler;
    } else if (typeof proto._onRightDown === "function") {
      proto._onRightDown = handler;
    } else {
      proto._onClickRight = handler;
    }
  });
}
