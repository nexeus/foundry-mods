import { getDoorFlags, isArcaneLockActive } from "../doors/flags.ts";

const GLOW_NAME = "wolfs-keys-arcane-glow";
const NORMAL_TINT = 0xffffff;
const GLOW_TINT = 0x60a5fa;

interface DoorControlLike {
  wall?: { document: WallDocumentLike };
  icon?: { tint: number };
  addChildAt?(child: unknown, index: number): unknown;
  removeChild?(child: unknown): unknown;
  getChildByName?(name: string): { destroy?: (options?: object) => void } | null;
  draw?: (...args: unknown[]) => Promise<DoorControlLike>;
}

function getPIXI(): {
  Graphics: new () => {
    name: string;
    clear: () => unknown;
    beginFill: (color: number, alpha?: number) => unknown;
    drawCircle: (x: number, y: number, r: number) => unknown;
    endFill: () => unknown;
    lineStyle: (width: number, color: number, alpha?: number) => unknown;
    destroy: (options?: object) => void;
  };
} | null {
  return (globalThis as { PIXI?: {
    Graphics: new () => {
      name: string;
      clear: () => unknown;
      beginFill: (color: number, alpha?: number) => unknown;
      drawCircle: (x: number, y: number, r: number) => unknown;
      endFill: () => unknown;
      lineStyle: (width: number, color: number, alpha?: number) => unknown;
      destroy: (options?: object) => void;
    };
  } }).PIXI ?? null;
}

export function shouldGlow(wall: WallDocumentLike | null | undefined): boolean {
  if (!wall) return false;
  const flags = getDoorFlags(wall);
  // Visible magical aura once players know about it (Detect Magic / GM toggle)
  return flags.arcaneLock && flags.arcaneLockPlayerKnown && isArcaneLockActive(wall);
}

function clearGlow(door: DoorControlLike): void {
  const existing = door.getChildByName?.(GLOW_NAME);
  if (existing) {
    door.removeChild?.(existing);
    existing.destroy?.({ children: true });
  }
  if (door.icon) door.icon.tint = NORMAL_TINT;
}

function applyGlow(door: DoorControlLike): void {
  const wall = door.wall?.document;
  clearGlow(door);
  if (!shouldGlow(wall)) return;

  // Reliable visible cue even if Graphics compositing fails
  if (door.icon) door.icon.tint = GLOW_TINT;

  const PIXI = getPIXI();
  if (!PIXI || !door.addChildAt) return;

  const glow = new PIXI.Graphics();
  glow.name = GLOW_NAME;
  glow.beginFill(0x3b82f6, 0.45);
  glow.drawCircle(0, 0, 30);
  glow.endFill();
  glow.lineStyle(4, 0x93c5fd, 1);
  glow.drawCircle(0, 0, 34);
  door.addChildAt(glow, 0);
}

function iterDoorControls(): DoorControlLike[] {
  const canvas = game.canvas as {
    walls?: { placeables?: Array<{ doorControl?: DoorControlLike | null }> };
    controls?: { doors?: { children?: DoorControlLike[] } };
  };

  const fromWalls =
    canvas.walls?.placeables
      ?.map((wall) => wall.doorControl)
      .filter((d): d is DoorControlLike => !!d) ?? [];

  if (fromWalls.length) return fromWalls;

  return canvas.controls?.doors?.children ?? [];
}

export function refreshArcaneGlows(): void {
  for (const door of iterDoorControls()) applyGlow(door);
}

let patched = false;

export function registerArcaneGlow(): void {
  Hooks.on("canvasReady", () => {
    patchDoorControlDraw();
    // Door icons finish drawing slightly after canvasReady
    setTimeout(() => refreshArcaneGlows(), 100);
    setTimeout(() => refreshArcaneGlows(), 500);
  });

  Hooks.on("updateWall", () => {
    setTimeout(() => refreshArcaneGlows(), 50);
  });

  Hooks.on("createWall", () => {
    setTimeout(() => refreshArcaneGlows(), 50);
  });
}

function patchDoorControlDraw(): void {
  if (patched) return;
  const DoorControl = foundry.canvas.containers.DoorControl as unknown as {
    prototype: DoorControlLike;
  };
  const original = DoorControl.prototype.draw;
  if (typeof original !== "function") return;

  DoorControl.prototype.draw = async function patchedDraw(
    this: DoorControlLike,
    ...args: unknown[]
  ) {
    const result = await original.apply(this, args);
    applyGlow(this);
    return result;
  };

  patched = true;
}
