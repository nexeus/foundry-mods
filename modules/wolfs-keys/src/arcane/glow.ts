import { getDoorFlags, isArcaneLockActive } from "../doors/flags.ts";

const GLOW_NAME = "wolfs-keys-arcane-glow";

interface DoorControlLike {
  wall?: { document: WallDocumentLike };
  children?: unknown[];
  addChild?(child: unknown): unknown;
  removeChild?(child: unknown): unknown;
  getChildByName?(name: string): { destroy?: () => void } | null;
}

function shouldGlow(wall: WallDocumentLike): boolean {
  const flags = getDoorFlags(wall);
  return flags.arcaneLock && flags.arcaneLockPlayerKnown && isArcaneLockActive(wall);
}

function ensurePixiGlow(door: DoorControlLike): void {
  const PIXI = (globalThis as { PIXI?: {
    Graphics: new () => {
      name: string;
      clear: () => void;
      beginFill: (color: number, alpha?: number) => void;
      drawCircle: (x: number, y: number, r: number) => void;
      endFill: () => void;
      lineStyle: (width: number, color: number, alpha?: number) => void;
      destroy: () => void;
    };
  } }).PIXI;

  if (!PIXI || !door.addChild) return;

  const existing = door.getChildByName?.(GLOW_NAME);
  existing?.destroy?.();
  if (existing && door.removeChild) door.removeChild(existing);

  const wall = door.wall?.document;
  if (!wall || !shouldGlow(wall)) return;

  const glow = new PIXI.Graphics();
  glow.name = GLOW_NAME;
  glow.beginFill(0x3b82f6, 0.35);
  glow.drawCircle(0, 0, 28);
  glow.endFill();
  glow.lineStyle(3, 0x93c5fd, 0.9);
  glow.drawCircle(0, 0, 32);
  door.addChild(glow);
}

export function refreshArcaneGlows(): void {
  const doors = (
    game.canvas as {
      controls?: { doors?: { children?: DoorControlLike[] } };
    }
  )?.controls?.doors?.children;

  if (!doors?.length) return;
  for (const door of doors) ensurePixiGlow(door);
}

export function registerArcaneGlow(): void {
  Hooks.on("canvasReady", () => {
    refreshArcaneGlows();
  });

  Hooks.on("updateWall", () => {
    refreshArcaneGlows();
  });

  // Door controls redraw frequently; refresh shortly after
  Hooks.on("refreshDoorControls", () => {
    refreshArcaneGlows();
  });
}
