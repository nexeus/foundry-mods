import { INTERACT_DISTANCE_SPACES } from "./constants.ts";

export interface ProximityToken {
  id?: string;
  uuid?: string;
  center: { x: number; y: number };
  level?: string | null;
  elevation?: number;
  document?: {
    id?: string;
    uuid?: string;
    level?: string | null;
    elevation?: number;
  } | null;
  actor?: ActorDocumentLike | null;
}

function levelIdOf(value: unknown): string | null {
  if (typeof value === "string" && value) return value;
  if (value && typeof value === "object" && "id" in value) {
    const id = (value as { id?: unknown }).id;
    if (typeof id === "string" && id) return id;
  }
  return null;
}

export function getPlaceableLevelIds(doc: { levels?: unknown }): string[] | null {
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

export function resolveTokenLevelId(token: ProximityToken): string | null {
  const direct = token.level ?? token.document?.level ?? null;
  if (typeof direct === "string" && direct) return direct;

  const elevation = token.elevation ?? token.document?.elevation;
  if (typeof elevation !== "number" || !Number.isFinite(elevation)) return null;
  const inferred = game.canvas?.inferLevelFromElevation?.(elevation);
  return typeof inferred?.id === "string" ? inferred.id : null;
}

export function tokenSharesLevelWithLight(
  token: ProximityToken,
  light: AmbientLightDocumentLike,
): boolean {
  const lightLevels = getPlaceableLevelIds(light);
  if (!lightLevels) return true;
  const tokenLevel = resolveTokenLevelId(token);
  if (!tokenLevel) return true;
  return lightLevels.includes(tokenLevel);
}

export function getControlledTokens(): ProximityToken[] {
  return (game.canvas?.tokens?.controlled ?? []) as unknown as ProximityToken[];
}

export function lightCenter(light: AmbientLightDocumentLike): { x: number; y: number } {
  const x = Number(light.x ?? foundry.utils.getProperty(light, "x") ?? 0);
  const y = Number(light.y ?? foundry.utils.getProperty(light, "y") ?? 0);
  return { x, y };
}

export function tokenDistanceToPoint(
  tokenCenter: { x: number; y: number },
  point: { x: number; y: number },
): number {
  return Math.hypot(tokenCenter.x - point.x, tokenCenter.y - point.y);
}

export function isTokenNearLight(
  token: ProximityToken,
  light: AmbientLightDocumentLike,
  spaces = INTERACT_DISTANCE_SPACES,
): boolean {
  if (!tokenSharesLevelWithLight(token, light)) return false;
  const gridSize = game.canvas?.grid?.size || 100;
  return tokenDistanceToPoint(token.center, lightCenter(light)) <= spaces * gridSize;
}

export function findNearbyControlledToken(
  light: AmbientLightDocumentLike,
): ProximityToken | null {
  const tokens = getControlledTokens().filter((t) => t.actor);
  return tokens.find((t) => isTokenNearLight(t, light)) ?? null;
}

export function tokenUuid(token: ProximityToken): string | null {
  return token.uuid ?? token.document?.uuid ?? null;
}
