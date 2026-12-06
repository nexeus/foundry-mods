import {
  ARCANE_GLOW_COLOR,
  ARCANE_GLOW_DIM_FEET,
  FLAG_ARCANE_GLOW_LIGHT_ID,
  FLAG_ARCANE_PLAYER_KNOWN,
  MODULE_ID,
} from "../constants.ts";
import { getDoorFlags, resolveLiveWall } from "../doors/flags.ts";
import { doorCenter } from "../doors/proximity.ts";

interface AmbientLightLike {
  id: string;
  delete: (options?: object) => Promise<AmbientLightLike | undefined>;
}

interface SceneLike {
  id: string;
  createEmbeddedDocuments: (
    type: string,
    data: object[],
    options?: object,
  ) => Promise<AmbientLightLike[]>;
  deleteEmbeddedDocuments: (
    type: string,
    ids: string[],
    options?: object,
  ) => Promise<AmbientLightLike[]>;
  lights?: CollectionLike<AmbientLightLike>;
}

function sceneForWall(wall: WallDocumentLike): SceneLike | null {
  const parentId = wall.parent?.id;
  if (parentId) {
    const scene = game.scenes.get(parentId) as unknown as SceneLike | undefined;
    if (scene) return scene;
  }
  return (game.canvas?.scene as unknown as SceneLike | null) ?? null;
}

function buildLightData(wall: WallDocumentLike): Record<string, unknown> {
  const center = doorCenter(wall);
  return {
    x: center.x,
    y: center.y,
    rotation: 0,
    walls: false,
    vision: false,
    config: {
      bright: 0,
      dim: ARCANE_GLOW_DIM_FEET,
      color: ARCANE_GLOW_COLOR,
      alpha: 0.45,
      luminosity: 0.4,
      coloration: 1,
      attenuation: 0.5,
      animation: { type: null, speed: 5, intensity: 5 },
      darkness: { min: 0, max: 1 },
    },
    hidden: false,
    flags: {
      [MODULE_ID]: {
        doorGlow: true,
        wallId: wall.id,
      },
    },
  };
}

export async function ensureArcaneGlowLight(wall: WallDocumentLike): Promise<void> {
  if (!game.user.isGM) return;
  const live = resolveLiveWall(wall);
  const flags = getDoorFlags(live);
  if (!flags.arcaneLock || !flags.arcaneLockPlayerKnown) {
    await removeArcaneGlowLight(live);
    return;
  }

  const scene = sceneForWall(live);
  if (!scene) return;

  // Already have a light
  if (flags.arcaneGlowLightId && scene.lights?.get(flags.arcaneGlowLightId)) {
    return;
  }

  // Clear stale id
  if (flags.arcaneGlowLightId) {
    await live.unsetFlag?.(MODULE_ID, FLAG_ARCANE_GLOW_LIGHT_ID);
  }

  const created = await scene.createEmbeddedDocuments("AmbientLight", [
    buildLightData(live),
  ]);
  const light = created?.[0];
  if (light?.id) {
    await live.setFlag(MODULE_ID, FLAG_ARCANE_GLOW_LIGHT_ID, light.id);
  }
}

export async function removeArcaneGlowLight(wall: WallDocumentLike): Promise<void> {
  if (!game.user.isGM) return;
  const live = resolveLiveWall(wall);
  const flags = getDoorFlags(live);
  const scene = sceneForWall(live);
  const lightId = flags.arcaneGlowLightId;

  if (scene && lightId) {
    try {
      await scene.deleteEmbeddedDocuments("AmbientLight", [lightId]);
    } catch {
      // Light may already be gone
    }
  }

  if (lightId) await live.unsetFlag?.(MODULE_ID, FLAG_ARCANE_GLOW_LIGHT_ID);
}

export async function syncArcaneGlowLight(wall: WallDocumentLike): Promise<void> {
  const flags = getDoorFlags(resolveLiveWall(wall));
  if (flags.arcaneLock && flags.arcaneLockPlayerKnown) {
    await ensureArcaneGlowLight(wall);
  } else {
    await removeArcaneGlowLight(wall);
  }
}

export async function setArcaneLockPlayerKnown(
  wall: WallDocumentLike,
  known: boolean,
): Promise<void> {
  if (!game.user.isGM) return;
  const live = resolveLiveWall(wall);
  await live.setFlag(MODULE_ID, FLAG_ARCANE_PLAYER_KNOWN, known);
  await syncArcaneGlowLight(live);
}

export function registerGlowLightHooks(): void {
  Hooks.on("deleteWall", (...args: unknown[]) => {
    if (!game.user.isGM) return;
    const wall = args[0] as WallDocumentLike;
    const lightId = wall?.getFlag?.(MODULE_ID, FLAG_ARCANE_GLOW_LIGHT_ID);
    if (typeof lightId !== "string" || !lightId) return;
    const scene = sceneForWall(wall);
    void scene?.deleteEmbeddedDocuments("AmbientLight", [lightId]).catch(() => undefined);
  });
}
