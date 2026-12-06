import {
  FLAG_CARRIED_BY,
  FLAG_IS_LIT,
  FLAG_SAVED_BRIGHT,
  FLAG_SAVED_DIM,
  MODULE_ID,
} from "./constants.ts";
import {
  currentRadii,
  getLightFlags,
  resolveLiveLight,
} from "./flags.ts";
import { getPlaceableLevelIds, resolveTokenLevelId } from "./proximity.ts";

function tokenCenter(token: TokenDocumentLike): { x: number; y: number } {
  return (
    token.object?.center ??
    token.center ?? {
      x: Number(token.x ?? 0) + ((token.width ?? 1) * (game.canvas?.grid?.size ?? 100)) / 2,
      y: Number(token.y ?? 0) + ((token.height ?? 1) * (game.canvas?.grid?.size ?? 100)) / 2,
    }
  );
}

function tokenPoseUpdate(token: TokenDocumentLike): Record<string, unknown> {
  const center = tokenCenter(token);
  const elevation =
    typeof token.elevation === "number"
      ? token.elevation
      : typeof token.document?.elevation === "number"
        ? token.document.elevation
        : undefined;
  const levelId = resolveTokenLevelId({
    center,
    level: token.level ?? token.document?.level,
    elevation,
    document: token.document ?? token,
  });

  const update: Record<string, unknown> = {
    x: center.x,
    y: center.y,
  };
  if (typeof elevation === "number") update.elevation = elevation;
  if (levelId) update.levels = [levelId];
  else update.levels = null;
  return update;
}

/** Snuff or relight using saved radii. */
export async function applyToggleLit(light: AmbientLightDocumentLike): Promise<void> {
  const live = resolveLiveLight(light);
  const flags = getLightFlags(live);
  if (!flags.playerToggle) return;

  const radii = currentRadii(live);

  if (flags.isLit) {
    const bright = radii.bright > 0 ? radii.bright : flags.savedBright;
    const dim = radii.dim > 0 ? radii.dim : flags.savedDim;
    await live.update({
      "config.bright": 0,
      "config.dim": 0,
      [`flags.${MODULE_ID}.${FLAG_IS_LIT}`]: false,
      [`flags.${MODULE_ID}.${FLAG_SAVED_BRIGHT}`]: bright,
      [`flags.${MODULE_ID}.${FLAG_SAVED_DIM}`]: dim || Math.max(bright, 1),
    });
    return;
  }

  const bright = flags.savedBright;
  const dim = flags.savedDim > 0 ? flags.savedDim : Math.max(flags.savedBright, 5);
  await live.update({
    "config.bright": bright,
    "config.dim": dim,
    [`flags.${MODULE_ID}.${FLAG_IS_LIT}`]: true,
  });
}

export async function applyPickup(
  light: AmbientLightDocumentLike,
  token: TokenDocumentLike,
): Promise<void> {
  const live = resolveLiveLight(light);
  const flags = getLightFlags(live);
  if (!flags.portable) return;
  if (flags.carriedByTokenUuid) return;

  const uuid = token.uuid;
  if (!uuid) return;

  await live.update({
    ...tokenPoseUpdate(token),
    [`flags.${MODULE_ID}.${FLAG_CARRIED_BY}`]: uuid,
  });
}

export async function applyDrop(
  light: AmbientLightDocumentLike,
  token: TokenDocumentLike,
): Promise<void> {
  const live = resolveLiveLight(light);
  const flags = getLightFlags(live);
  if (flags.carriedByTokenUuid !== token.uuid) return;

  await live.update({
    ...tokenPoseUpdate(token),
    [`flags.${MODULE_ID}.-=${FLAG_CARRIED_BY}`]: null,
  });
}

/** Keep a carried light stuck to its token. */
export async function syncCarriedLightToToken(
  light: AmbientLightDocumentLike,
  token: TokenDocumentLike,
): Promise<void> {
  if (!game.user.isGM) return;
  const live = resolveLiveLight(light);
  const flags = getLightFlags(live);
  if (flags.carriedByTokenUuid !== token.uuid) return;
  await live.update(tokenPoseUpdate(token));
}

export function findCarriedLightForToken(
  tokenUuid: string,
): AmbientLightDocumentLike | null {
  const scene = game.canvas?.scene;
  if (!scene?.lights) return null;
  return (
    (scene.lights.contents as AmbientLightDocumentLike[]).find((light) => {
      return getLightFlags(light).carriedByTokenUuid === tokenUuid;
    }) ?? null
  );
}

/** Used when placing a restricted glow light from another module. */
export async function setLightViewers(
  light: AmbientLightDocumentLike,
  userIds: string[],
): Promise<void> {
  if (!game.user.isGM) return;
  const live = resolveLiveLight(light);
  const ids = userIds.filter(Boolean);
  if (ids.length) {
    await live.setFlag(MODULE_ID, "viewerUserIds", ids);
  } else {
    await live.unsetFlag?.(MODULE_ID, "viewerUserIds");
  }
}

export function lightMatchesTokenLevels(
  light: AmbientLightDocumentLike,
  token: TokenDocumentLike,
): boolean {
  const levels = getPlaceableLevelIds(light);
  if (!levels) return true;
  const tokenLevel = resolveTokenLevelId({
    center: tokenCenter(token),
    level: token.level ?? token.document?.level,
    elevation: token.elevation ?? token.document?.elevation,
    document: token.document ?? token,
  });
  if (!tokenLevel) return true;
  return levels.includes(tokenLevel);
}
