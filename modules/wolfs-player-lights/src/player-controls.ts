import { applyPickup, applyToggleLit } from "./actions.ts";
import { getLightFlags, isPlayerInteractive, resolveLiveLight } from "./flags.ts";
import {
  findNearbyControlledToken,
  lightCenter,
  tokenDistanceToPoint,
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

function interactiveLights(): AmbientLightDocumentLike[] {
  const scene = game.canvas?.scene;
  if (!scene?.lights) return [];
  return (scene.lights.contents as AmbientLightDocumentLike[]).filter((light) =>
    isPlayerInteractive(light),
  );
}

/** Hit radius in pixels for "right-click the light" as a player (not on lighting layer). */
function clickHitRadius(light: AmbientLightDocumentLike): number {
  const gridSize = game.canvas?.grid?.size || 100;
  const dim = Number(foundry.utils.getProperty(light, "config.dim") ?? 0) || 0;
  const bright = Number(foundry.utils.getProperty(light, "config.bright") ?? 0) || 0;
  const gridDistance = game.canvas?.grid?.distance || 5;
  const radiusFeet = Math.max(dim, bright, 5);
  const radiusPx = (radiusFeet / gridDistance) * gridSize;
  return Math.max(gridSize * 0.75, Math.min(radiusPx, gridSize * 3));
}

function findLightNearPoint(point: { x: number; y: number }): AmbientLightDocumentLike | null {
  const candidates = interactiveLights()
    .map((light) => {
      const center = lightCenter(light);
      const dist = tokenDistanceToPoint(point, center);
      return { light, dist, hit: clickHitRadius(light) };
    })
    .filter((c) => c.dist <= c.hit)
    .sort((a, b) => a.dist - b.dist);
  return candidates[0]?.light ?? null;
}

function tryOpenForLight(light: AmbientLightDocumentLike): boolean {
  if (!isPlayerInteractive(light)) return false;

  const token = findNearbyControlledToken(light);
  if (!token?.actor) {
    ui.notifications.warn(game.i18n.localize("WOLFPLIGHTS.Error.NoToken"));
    return true;
  }

  void openLightDialog(light, token);
  return true;
}

/**
 * Players are not on the Lighting layer, so they cannot right-click AmbientLight
 * placeables. Intercept canvas right-clicks near an interactive light instead.
 */
function onPlayerCanvasRightDown(event: {
  data?: { global?: { x: number; y: number } };
  global?: { x: number; y: number };
  getLocalPosition?: (target: unknown) => { x: number; y: number };
  stopPropagation?: () => void;
  preventDefault?: () => void;
}): void {
  if (game.user.isGM) return;

  const stage = (game.canvas as { stage?: unknown } | undefined)?.stage;
  let point: { x: number; y: number } | null = null;
  if (typeof event.getLocalPosition === "function" && stage) {
    point = event.getLocalPosition(stage);
  } else {
    point = event.data?.global ?? event.global ?? null;
  }
  if (!point) return;

  const light = findLightNearPoint(point);
  if (!light) return;

  if (tryOpenForLight(light)) {
    event.stopPropagation?.();
    event.preventDefault?.();
  }
}

function resolveAmbientLightClass(): { prototype: AmbientLightPlaceable } | null {
  return (
    foundry.canvas?.placeables?.AmbientLight ??
    (CONFIG as { AmbientLight?: { objectClass?: { prototype: AmbientLightPlaceable } } })
      .AmbientLight?.objectClass ??
    null
  );
}

export function registerPlayerControls(): void {
  Hooks.on("canvasReady", () => {
    // --- Fix / restore GM AmbientLight right-click (no permanent bind to prototype) ---
    const AmbientLight = resolveAmbientLightClass();
    if (AmbientLight?.prototype) {
      const proto = AmbientLight.prototype;
      const originalRight = proto._onClickRight;

      if (typeof originalRight === "function" && !(originalRight as { _wplPatched?: boolean })._wplPatched) {
        const patched = function patchedRightClick(
          this: { document?: AmbientLightDocumentLike },
          event: unknown,
        ) {
          // GMs always get core behavior (toggle / context).
          if (game.user.isGM) {
            return originalRight.call(this, event);
          }
          // Rare: if a player somehow receives placeable events, open our dialog.
          const light = this.document;
          if (light && tryOpenForLight(light)) return;
          return originalRight.call(this, event);
        };
        (patched as { _wplPatched?: boolean })._wplPatched = true;
        proto._onClickRight = patched;
      }
    }

    // --- Player canvas right-click near lights ---
    const stage = (game.canvas as { stage?: { on?: Function; off?: Function } } | undefined)
      ?.stage;
    if (stage?.on) {
      stage.off?.("rightdown", onPlayerCanvasRightDown);
      stage.on("rightdown", onPlayerCanvasRightDown);
    }
  });
}
