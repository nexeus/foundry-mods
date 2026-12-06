/**
 * Foundry V14 Scene Levels helpers.
 * Placeables (walls, lights) use a nullable `levels` set of Level ids.
 * Tokens use a singular `level` id.
 * Null / empty levels on a placeable means "all levels".
 */

function levelIdOf(value: unknown): string | null {
  if (typeof value === "string" && value) return value;
  if (value && typeof value === "object" && "id" in value) {
    const id = (value as { id?: unknown }).id;
    if (typeof id === "string" && id) return id;
  }
  return null;
}

/** Level ids the placeable is restricted to, or null if it exists on all levels. */
export function getPlaceableLevelIds(doc: {
  levels?: unknown;
}): string[] | null {
  const levels =
    doc.levels ??
    foundry.utils.getProperty(doc, "levels") ??
    foundry.utils.getProperty(doc, "_source.levels");

  if (levels == null) return null;

  let ids: string[] = [];
  if (levels instanceof Set) {
    ids = [...levels].map(levelIdOf).filter((id): id is string => !!id);
  } else if (Array.isArray(levels)) {
    ids = levels.map(levelIdOf).filter((id): id is string => !!id);
  } else {
    return null;
  }

  return ids.length ? ids : null;
}

/** Payload for create/update of AmbientLight (and similar) to match a wall's levels. */
export function levelsDataForPlaceable(wall: WallDocumentLike): {
  levels: string[] | null;
  elevation?: number;
} {
  const levels = getPlaceableLevelIds(wall);
  const elevation = foundry.utils.getProperty(wall, "elevation");
  const result: { levels: string[] | null; elevation?: number } = {
    levels: levels ? [...levels] : null,
  };
  if (typeof elevation === "number" && Number.isFinite(elevation)) {
    result.elevation = elevation;
  }
  return result;
}

export function resolveTokenLevelId(token: {
  level?: string | null;
  elevation?: number;
  document?: { level?: string | null; elevation?: number } | null;
}): string | null {
  const direct = token.level ?? token.document?.level ?? null;
  if (typeof direct === "string" && direct) return direct;

  const elevation = token.elevation ?? token.document?.elevation;
  if (typeof elevation !== "number" || !Number.isFinite(elevation)) return null;

  const canvas = game.canvas as
    | {
        inferLevelFromElevation?: (
          elevation: number,
        ) => { id?: string } | null;
      }
    | undefined;
  const inferred = canvas?.inferLevelFromElevation?.(elevation);
  return typeof inferred?.id === "string" ? inferred.id : null;
}

/**
 * True if the token is on a level where the wall exists.
 * Walls with no level restriction match every token.
 * If the scene has no usable token level, allow (non-level scenes).
 */
export function tokenSharesLevelWithWall(
  token: {
    level?: string | null;
    elevation?: number;
    document?: { level?: string | null; elevation?: number } | null;
  },
  wall: WallDocumentLike,
): boolean {
  const wallLevels = getPlaceableLevelIds(wall);
  if (!wallLevels) return true;

  const tokenLevel = resolveTokenLevelId(token);
  if (!tokenLevel) return true;

  return wallLevels.includes(tokenLevel);
}
