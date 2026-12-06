/**
 * Foundry V14 Scene Levels helpers.
 * Placeables (walls, lights) use a nullable `levels` set of Level ids.
 * Tokens use a singular `level` id.
 * Null / empty levels on a placeable means "all levels".
 */

interface LevelLike {
  id: string;
  elevation?: { bottom?: number; top?: number };
}

function levelIdOf(value: unknown): string | null {
  if (typeof value === "string" && value) return value;
  if (value && typeof value === "object" && "id" in value) {
    const id = (value as { id?: unknown }).id;
    if (typeof id === "string" && id) return id;
  }
  return null;
}

function sceneFor(doc: { parent?: { id?: string } | null }): {
  id: string;
  levels?: CollectionLike<LevelLike> | LevelLike[] | { get?(id: string): LevelLike | undefined; contents?: LevelLike[] };
} | null {
  const parentId = doc.parent?.id;
  if (parentId) {
    const scene = game.scenes.get(parentId) as unknown as {
      id: string;
      levels?: CollectionLike<LevelLike>;
    } | undefined;
    if (scene) return scene;
  }
  return (game.canvas?.scene as unknown as { id: string; levels?: CollectionLike<LevelLike> } | null) ?? null;
}

function levelsCollection(
  scene: {
    levels?: CollectionLike<LevelLike> | LevelLike[] | { get?(id: string): LevelLike | undefined; contents?: LevelLike[] };
  } | null,
): LevelLike[] {
  if (!scene?.levels) return [];
  const levels = scene.levels;
  if (Array.isArray(levels)) return levels;
  if ("contents" in levels && Array.isArray(levels.contents)) return levels.contents;
  return [];
}

function getLevelById(scene: ReturnType<typeof sceneFor>, id: string): LevelLike | null {
  if (!scene?.levels) return null;
  const levels = scene.levels;
  if (typeof (levels as { get?: unknown }).get === "function") {
    return (levels as { get(id: string): LevelLike | undefined }).get(id) ?? null;
  }
  if (Array.isArray(levels)) return levels.find((l) => l.id === id) ?? null;
  return null;
}

/** Level ids the placeable is restricted to, or null if it exists on all levels. */
export function getPlaceableLevelIds(doc: {
  levels?: unknown;
  parent?: { id?: string } | null;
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

/**
 * Floor elevation for a light on this wall's level(s).
 * Uses Level.elevation.bottom so the light sits on the floor, not under it.
 */
export function resolvePlaceableElevation(wall: WallDocumentLike): number {
  const scene = sceneFor(wall);
  const levelIds = getPlaceableLevelIds(wall);

  if (levelIds?.length && scene) {
    const bottoms: number[] = [];
    for (const id of levelIds) {
      const level = getLevelById(scene, id);
      const bottom = level?.elevation?.bottom;
      if (typeof bottom === "number" && Number.isFinite(bottom)) bottoms.push(bottom);
    }
    if (bottoms.length) return Math.min(...bottoms);
  }

  // Wall-specific elevation if set
  const wallElev = foundry.utils.getProperty(wall, "elevation");
  if (typeof wallElev === "number" && Number.isFinite(wallElev)) return wallElev;

  // Viewed / first level fallback
  const viewed = (game.canvas as { level?: LevelLike | null } | undefined)?.level;
  if (typeof viewed?.elevation?.bottom === "number") return viewed.elevation.bottom;

  const first = levelsCollection(scene)[0];
  if (typeof first?.elevation?.bottom === "number") return first.elevation.bottom;

  return 0;
}

/** Payload for create/update of AmbientLight to match a wall's levels + floor elevation. */
export function levelsDataForPlaceable(wall: WallDocumentLike): {
  levels: string[] | null;
  elevation: number;
} {
  const levels = getPlaceableLevelIds(wall);
  return {
    levels: levels ? [...levels] : null,
    elevation: resolvePlaceableElevation(wall),
  };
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
