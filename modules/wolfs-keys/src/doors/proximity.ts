import { INTERACT_DISTANCE_SPACES } from "../constants.ts";

export function getControlledTokens() {
  return game.canvas?.tokens?.controlled ?? [];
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
  tokenCenter: { x: number; y: number },
  wall: WallDocumentLike,
  spaces = INTERACT_DISTANCE_SPACES,
): boolean {
  const gridSize = game.canvas?.grid?.size || 100;
  const maxDist = spaces * gridSize;
  return tokenDistanceToPoint(tokenCenter, doorCenter(wall)) <= maxDist;
}

export function findNearbyControlledToken(wall: WallDocumentLike) {
  const tokens = getControlledTokens().filter((t) => t.actor);
  return (
    tokens.find((t) => isTokenNearDoor(t.center, wall)) ??
    tokens[0] ??
    null
  );
}
