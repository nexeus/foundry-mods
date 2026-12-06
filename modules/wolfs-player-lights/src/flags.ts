import {
  FLAG_CARRIED_BY,
  FLAG_IS_LIT,
  FLAG_PLAYER_TOGGLE,
  FLAG_PORTABLE,
  FLAG_SAVED_BRIGHT,
  FLAG_SAVED_DIM,
  FLAG_VIEWER_USER_IDS,
  MODULE_ID,
} from "./constants.ts";

export interface PlayerLightFlags {
  playerToggle: boolean;
  portable: boolean;
  viewerUserIds: string[];
  carriedByTokenUuid: string;
  isLit: boolean;
  savedBright: number;
  savedDim: number;
}

export function flagBool(value: unknown): boolean {
  return value === true || value === 1 || value === "true" || value === "1";
}

export function getLightFlags(light: AmbientLightDocumentLike): PlayerLightFlags {
  const viewers = light.getFlag(MODULE_ID, FLAG_VIEWER_USER_IDS);
  const carried = light.getFlag(MODULE_ID, FLAG_CARRIED_BY);
  const savedBright = light.getFlag(MODULE_ID, FLAG_SAVED_BRIGHT);
  const savedDim = light.getFlag(MODULE_ID, FLAG_SAVED_DIM);
  const isLitRaw = light.getFlag(MODULE_ID, FLAG_IS_LIT);

  let viewerUserIds: string[] = [];
  if (Array.isArray(viewers)) {
    viewerUserIds = viewers.filter((id): id is string => typeof id === "string" && !!id);
  }

  // Default lit if never set — based on current radii
  const bright = Number(foundry.utils.getProperty(light, "config.bright") ?? 0) || 0;
  const dim = Number(foundry.utils.getProperty(light, "config.dim") ?? 0) || 0;
  const isLit =
    isLitRaw === undefined || isLitRaw === null
      ? bright > 0 || dim > 0
      : flagBool(isLitRaw);

  return {
    playerToggle: flagBool(light.getFlag(MODULE_ID, FLAG_PLAYER_TOGGLE)),
    portable: flagBool(light.getFlag(MODULE_ID, FLAG_PORTABLE)),
    viewerUserIds,
    carriedByTokenUuid: typeof carried === "string" ? carried : "",
    isLit,
    savedBright: typeof savedBright === "number" ? savedBright : Number(savedBright) || 0,
    savedDim: typeof savedDim === "number" ? savedDim : Number(savedDim) || 0,
  };
}

export function resolveLiveLight(light: AmbientLightDocumentLike): AmbientLightDocumentLike {
  const id = light.id;
  const fromScene = game.canvas?.scene?.lights?.get(id);
  if (fromScene) return fromScene as AmbientLightDocumentLike;
  const parentId = light.parent?.id;
  if (parentId) {
    const scene = game.scenes.get(parentId);
    const fromParent = scene?.lights?.get(id);
    if (fromParent) return fromParent as AmbientLightDocumentLike;
  }
  return light;
}

export function isPlayerInteractive(light: AmbientLightDocumentLike): boolean {
  const flags = getLightFlags(light);
  return flags.playerToggle || flags.portable;
}

export async function saveLightModuleFlags(
  light: AmbientLightDocumentLike,
  data: Partial<{
    playerToggle: boolean;
    portable: boolean;
    viewerUserIds: string[];
  }>,
): Promise<void> {
  const live = resolveLiveLight(light);
  const update: Record<string, unknown> = {};

  if ("playerToggle" in data) {
    update[`flags.${MODULE_ID}.${FLAG_PLAYER_TOGGLE}`] = Boolean(data.playerToggle);
  }
  if ("portable" in data) {
    update[`flags.${MODULE_ID}.${FLAG_PORTABLE}`] = Boolean(data.portable);
  }
  if ("viewerUserIds" in data) {
    const ids = (data.viewerUserIds ?? []).filter(Boolean);
    if (ids.length) {
      update[`flags.${MODULE_ID}.${FLAG_VIEWER_USER_IDS}`] = ids;
    } else {
      update[`flags.${MODULE_ID}.-=${FLAG_VIEWER_USER_IDS}`] = null;
    }
  }

  if (!Object.keys(update).length) return;
  await live.update(update);
}

export function currentRadii(light: AmbientLightDocumentLike): {
  bright: number;
  dim: number;
} {
  return {
    bright: Number(foundry.utils.getProperty(light, "config.bright") ?? 0) || 0,
    dim: Number(foundry.utils.getProperty(light, "config.dim") ?? 0) || 0,
  };
}
