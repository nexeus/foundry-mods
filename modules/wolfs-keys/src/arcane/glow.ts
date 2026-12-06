import { doorCenter } from "../doors/proximity.ts";
import { getDoorFlags, isArcaneLockActive } from "../doors/flags.ts";

const OVERLAY_NAME = "wolfs-keys-arcane-overlay";

type GraphicsLike = {
  name?: string;
  clear: () => unknown;
  beginFill?: (color: number, alpha?: number) => unknown;
  endFill?: () => unknown;
  lineStyle?: (width: number, color: number, alpha?: number) => unknown;
  drawCircle: (x: number, y: number, r: number) => unknown;
  fill?: (style: { color?: number; alpha?: number }) => unknown;
  stroke?: (style: { width?: number; color?: number; alpha?: number }) => unknown;
  circle?: (x: number, y: number, r: number) => unknown;
  destroy?: (options?: object) => void;
  zIndex?: number;
  eventMode?: string;
  interactiveChildren?: boolean;
};

type ContainerLike = {
  children?: Array<{ name?: string; destroy?: (options?: object) => void }>;
  addChild?: (child: unknown) => unknown;
  removeChild?: (child: unknown) => unknown;
  getChildByName?: (name: string) => GraphicsLike | null;
  sortableChildren?: boolean;
};

function getPIXI(): { Graphics: new () => GraphicsLike } | null {
  return (globalThis as { PIXI?: { Graphics: new () => GraphicsLike } }).PIXI ?? null;
}

export function shouldGlow(wall: WallDocumentLike | null | undefined): boolean {
  if (!wall) return false;
  const flags = getDoorFlags(wall);
  return flags.arcaneLock && flags.arcaneLockPlayerKnown && isArcaneLockActive(wall);
}

function getOverlayParent(): ContainerLike | null {
  const canvas = game.canvas as {
    controls?: ContainerLike & { doors?: ContainerLike };
    interface?: ContainerLike;
  };
  // Prefer the controls layer (door icons live here)
  return canvas.controls ?? canvas.interface ?? null;
}

function ensureOverlay(): GraphicsLike | null {
  const PIXI = getPIXI();
  const parent = getOverlayParent();
  if (!PIXI || !parent?.addChild) return null;

  let overlay = parent.getChildByName?.(OVERLAY_NAME) as GraphicsLike | null;
  if (!overlay) {
    // Fallback scan
    overlay =
      (parent.children?.find((c) => c.name === OVERLAY_NAME) as GraphicsLike | undefined) ??
      null;
  }

  if (!overlay) {
    overlay = new PIXI.Graphics();
    overlay.name = OVERLAY_NAME;
    overlay.eventMode = "none";
    overlay.interactiveChildren = false;
    overlay.zIndex = 1000;
    parent.sortableChildren = true;
    parent.addChild(overlay);
  }

  return overlay;
}

function drawGlowCircle(g: GraphicsLike, x: number, y: number, radius: number): void {
  // PIXI v7 style
  if (typeof g.beginFill === "function" && typeof g.endFill === "function") {
    g.beginFill(0x3b82f6, 0.4);
    g.drawCircle(x, y, radius);
    g.endFill();
    g.lineStyle?.(3, 0x93c5fd, 0.95);
    g.drawCircle(x, y, radius + 4);
    return;
  }

  // PIXI v8 style
  if (typeof g.circle === "function" && typeof g.fill === "function") {
    g.circle(x, y, radius);
    g.fill({ color: 0x3b82f6, alpha: 0.4 });
    g.circle(x, y, radius + 4);
    g.stroke?.({ width: 3, color: 0x93c5fd, alpha: 0.95 });
  }
}

export function refreshArcaneGlows(): void {
  const overlay = ensureOverlay();
  if (!overlay) return;

  overlay.clear();

  const scene = game.canvas?.scene;
  if (!scene) return;

  for (const wall of scene.walls.contents) {
    if (!shouldGlow(wall)) continue;
    const center = doorCenter(wall);
    if (!center.x && !center.y) continue;
    drawGlowCircle(overlay, center.x, center.y, 36);
  }
}

export function registerArcaneGlow(): void {
  Hooks.on("canvasReady", () => {
    setTimeout(() => refreshArcaneGlows(), 50);
    setTimeout(() => refreshArcaneGlows(), 250);
    setTimeout(() => refreshArcaneGlows(), 750);
  });

  Hooks.on("canvasPan", () => refreshArcaneGlows());
  Hooks.on("updateWall", () => setTimeout(() => refreshArcaneGlows(), 30));
  Hooks.on("createWall", () => setTimeout(() => refreshArcaneGlows(), 30));
  Hooks.on("deleteWall", () => setTimeout(() => refreshArcaneGlows(), 30));
}
