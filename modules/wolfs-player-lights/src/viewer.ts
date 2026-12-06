import { MODULE_ID } from "./constants.ts";
import { getLightFlags, resolveLiveLight } from "./flags.ts";
import { setLightViewers } from "./actions.ts";

/** Whether the current user should see this light's illumination. */
export function userCanSeeLight(light: AmbientLightDocumentLike): boolean {
  if (game.user.isGM) return true;
  const { viewerUserIds } = getLightFlags(light);
  if (!viewerUserIds.length) return true;
  return viewerUserIds.includes(game.user.id);
}

function deactivateLightPlaceable(placeable: {
  source?: { deactivate?: () => void; active?: boolean };
  controlIcon?: { visible?: boolean } | null;
  document?: AmbientLightDocumentLike;
}): void {
  try {
    placeable.source?.deactivate?.();
  } catch {
    // ignore
  }
  if (placeable.controlIcon) placeable.controlIcon.visible = false;
}

function refreshRestrictedLights(): void {
  const layer = game.canvas?.lighting;
  const placeables =
    (layer as { placeables?: Array<{ document?: AmbientLightDocumentLike; source?: { deactivate?: () => void; activate?: () => void }; controlIcon?: { visible?: boolean } | null; refresh?: () => void }> } | undefined)
      ?.placeables ?? [];

  for (const placeable of placeables) {
    const doc = placeable.document;
    if (!doc) continue;
    if (userCanSeeLight(doc)) continue;
    deactivateLightPlaceable(placeable);
  }

  // Ask perception to rebuild after local deactivation
  try {
    game.canvas?.perception?.update?.({
      refreshLighting: true,
      refreshVision: true,
    });
  } catch {
    // ignore
  }
}

export function registerViewerFilter(): void {
  Hooks.on("refreshAmbientLight", (...args: unknown[]) => {
    const placeable = args[0] as {
      document?: AmbientLightDocumentLike;
      source?: { deactivate?: () => void };
      controlIcon?: { visible?: boolean } | null;
    };
    const doc = placeable?.document;
    if (!doc || userCanSeeLight(doc)) return;
    deactivateLightPlaceable(placeable);
  });

  Hooks.on("lightingRefresh", () => {
    refreshRestrictedLights();
  });

  Hooks.on("canvasReady", () => {
    // Defer so core finishes initializing sources
    setTimeout(() => refreshRestrictedLights(), 0);
  });

  // Patch isVisible when available so control icons stay hidden too
  Hooks.once("canvasReady", () => {
    const AmbientLight =
      foundry.canvas?.placeables?.AmbientLight ??
      (CONFIG as { AmbientLight?: { objectClass?: { prototype: AmbientLightPlaceable } } })
        .AmbientLight?.objectClass;
    if (!AmbientLight?.prototype) return;

    const proto = AmbientLight.prototype as AmbientLightPlaceable & {
      isVisible?: boolean;
    };
    const descriptor = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(proto), "isVisible")
      ?? Object.getOwnPropertyDescriptor(proto, "isVisible");

    if (descriptor?.get) {
      Object.defineProperty(proto, "isVisible", {
        configurable: true,
        enumerable: false,
        get(this: { document?: AmbientLightDocumentLike }) {
          if (this.document && !userCanSeeLight(this.document)) return false;
          return descriptor.get!.call(this);
        },
      });
    }
  });
}

export function createModuleApi() {
  return {
    userCanSeeLight,
    setLightViewers: async (light: AmbientLightDocumentLike, userIds: string[]) => {
      await setLightViewers(resolveLiveLight(light), userIds);
    },
    getLightFlags: (light: AmbientLightDocumentLike) => getLightFlags(resolveLiveLight(light)),
    MODULE_ID,
  };
}
