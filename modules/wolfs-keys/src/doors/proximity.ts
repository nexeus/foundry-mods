import { INTERACT_DISTANCE_SPACES } from "../constants.ts";
import { tokenSharesLevelWithWall } from "./levels.ts";

export interface ProximityToken {
  center: { x: number; y: number };
  level?: string | null;
  elevation?: number;
  document?: { level?: string | null; elevation?: number } | null;
  actor?: ActorDocumentLike | null;
}

export function getControlledTokens(): ProximityToken[] {
  return (game.canvas?.tokens?.controlled ?? []) as unknown as ProximityToken[];
}

export function doorCenter(wall: WallDocumentLike): { x: number; y: number } {
  const fromObject = (
    wall as WallDocumentLike & { object?: { center?: { x: number; y: number } } | null }
  ).object?.center;
  if (fromObject && Number.isFinite(fromObject.x) && Number.isFinite(fromObject.y)) {
    return { x: fromObject.x, y: fromObject.y };
  }

  const coords =
    (foundry.utils.getProperty(wall, "c") as number[] | undefined) ??
    (foundry.utils.getProperty(wall, "document.c") as number[] | undefined);
  if (Array.isArray(coords) && coords.length >= 4) {
    return {
      x: (coords[0] + coords[2]) / 2,
      y: (coords[1] + coords[3]) / 2,
    };
  }
  return { x: 0, y: 0 };
}

export function tokenDistanceToPoint(
  tokenCenter: { x: number; y: number },
  point: { x: number; y: number },
): number {
  const dx = tokenCenter.x - point.x;
  const dy = tokenCenter.y - point.y;
  return Math.hypot(dx, dy);
}

export function isTokenNearDoor(
  token: ProximityToken | { x: number; y: number },
  wall: WallDocumentLike,
  spaces = INTERACT_DISTANCE_SPACES,
): boolean {
  const proximityToken: ProximityToken =
    "center" in token
      ? token
      : { center: token };

  if (!tokenSharesLevelWithWall(proximityToken, wall)) return false;

  const gridSize = game.canvas?.grid?.size || 100;
  const maxDist = spaces * gridSize;
  return tokenDistanceToPoint(proximityToken.center, doorCenter(wall)) <= maxDist;
}

export function findNearbyControlledToken(wall: WallDocumentLike): ProximityToken | null {
  const tokens = getControlledTokens().filter((t) => t.actor);
  return (
    tokens.find((t) => isTokenNearDoor(t, wall)) ??
    null
  );
}
