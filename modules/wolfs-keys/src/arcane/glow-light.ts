import {
  ARCANE_GLOW_COLOR,
  ARCANE_GLOW_DIM_FEET,
  FLAG_ARCANE_GLOW_LIGHT_ID,
  FLAG_ARCANE_LOCK,
  FLAG_ARCANE_PLAYER_KNOWN,
  MODULE_ID,
} from "../constants.ts";
import { flagBool, getDoorFlags, resolveLiveWall } from "../doors/flags.ts";
import { levelsDataForPlaceable } from "../doors/levels.ts";
import { doorCenter } from "../doors/proximity.ts";

interface AmbientLightLike {
  id: string;
  getFlag?: (scope: string, key: string) => unknown;
  update?: (data: object) => Promise<unknown>;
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
    if (scene?.createEmbeddedDocuments) return scene;
  }
  const canvasScene = game.canvas?.scene as unknown as SceneLike | null;
  if (canvasScene?.createEmbeddedDocuments) return canvasScene;
  return null;
}

function buildLightData(wall: WallDocumentLike): Record<string, unknown> {
  const center = doorCenter(wall);
  const levelData = levelsDataForPlaceable(wall);
  return {
    x: center.x,
    y: center.y,
    elevation: levelData.elevation,
    rotation: 0,
    walls: false,
    vision: false,
    hidden: false,
    levels: levelData.levels,
    config: {
      bright: 0,
      dim: ARCANE_GLOW_DIM_FEET,
      color: ARCANE_GLOW_COLOR,
      alpha: 0.55,
      luminosity: 0.5,
      coloration: 1,
      attenuation: 0.5,
      darkness: { min: 0, max: 1 },
    },
    flags: {
      [MODULE_ID]: {
        doorGlow: true,
        wallId: wall.id,
      },
    },
  };
}

function lightSyncData(wall: WallDocumentLike): Record<string, unknown> {
  const center = doorCenter(wall);
  const levelData = levelsDataForPlaceable(wall);
  return {
    x: center.x,
    y: center.y,
    elevation: levelData.elevation,
    levels: levelData.levels,
  };
}

/** All glow lights tied to this wall (by stored id and/or light flags). */
function glowLightIdsForWall(scene: SceneLike, wall: WallDocumentLike): string[] {
  const ids = new Set<string>();
  const flagged = getDoorFlags(wall).arcaneGlowLightId;
  if (flagged) ids.add(flagged);

  const lights = scene.lights?.contents ?? [];
  for (const light of lights) {
    const isGlow = flagBool(light.getFlag?.(MODULE_ID, "doorGlow"));
    const wallId = light.getFlag?.(MODULE_ID, "wallId");
    if (isGlow && wallId === wall.id && light.id) ids.add(light.id);
  }

  return [...ids];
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
  if (!scene) {
    console.warn(`${MODULE_ID} | No scene available to create Arcane Lock glow light`);
    return;
  }

  const coords = foundry.utils.getProperty(live, "c");
  if (!Array.isArray(coords) || coords.length < 4) {
    console.warn(`${MODULE_ID} | Cannot place glow light; wall has no coordinates`, live.id);
    return;
  }

  const existingIds = glowLightIdsForWall(scene, live);
  const primaryId = existingIds[0];
  const existing = primaryId ? scene.lights?.get(primaryId) : undefined;

  // Remove duplicates if any
  if (existingIds.length > 1) {
    const extras = existingIds.slice(1);
    try {
      await scene.deleteEmbeddedDocuments("AmbientLight", extras);
    } catch {
      // ignore
    }
  }

  if (existing) {
    try {
      await existing.update?.(lightSyncData(live));
    } catch {
      // ignore sync failures
    }
    if (flags.arcaneGlowLightId !== existing.id) {
      await live.setFlag(MODULE_ID, FLAG_ARCANE_GLOW_LIGHT_ID, existing.id);
    }
    return;
  }

  if (flags.arcaneGlowLightId) {
    await live.unsetFlag?.(MODULE_ID, FLAG_ARCANE_GLOW_LIGHT_ID);
  }

  try {
    const created = await scene.createEmbeddedDocuments("AmbientLight", [
      buildLightData(live),
    ]);
    const light = created?.[0];
    if (light?.id) {
      await live.setFlag(MODULE_ID, FLAG_ARCANE_GLOW_LIGHT_ID, light.id);
    }
  } catch (err) {
    console.error(`${MODULE_ID} | Failed to create Arcane Lock glow light`, err);
  }
}

export async function removeArcaneGlowLight(wall: WallDocumentLike): Promise<void> {
  if (!game.user.isGM) return;
  const live = resolveLiveWall(wall);
  const scene = sceneForWall(live);
  if (!scene) {
    await live.unsetFlag?.(MODULE_ID, FLAG_ARCANE_GLOW_LIGHT_ID);
    return;
  }

  const ids = glowLightIdsForWall(scene, live);
  if (ids.length) {
    try {
      await scene.deleteEmbeddedDocuments("AmbientLight", ids);
    } catch {
      // Light may already be gone
    }
  }

  await live.unsetFlag?.(MODULE_ID, FLAG_ARCANE_GLOW_LIGHT_ID);
}

export async function syncArcaneGlowLight(
  wall: WallDocumentLike,
  opts?: { known?: boolean; arcaneLock?: boolean },
): Promise<void> {
  const live = resolveLiveWall(wall);
  const flags = getDoorFlags(live);
  const arcane = opts?.arcaneLock ?? flags.arcaneLock;
  const known = opts?.known ?? flags.arcaneLockPlayerKnown;
  if (arcane && known) {
    await ensureArcaneGlowLight(live);
  } else {
    await removeArcaneGlowLight(live);
  }
}

export async function setArcaneLockPlayerKnown(
  wall: WallDocumentLike,
  known: boolean,
): Promise<void> {
  if (!game.user.isGM) return;
  const live = resolveLiveWall(wall);
  await live.update({
    [`flags.${MODULE_ID}.${FLAG_ARCANE_PLAYER_KNOWN}`]: known,
  });
  await syncArcaneGlowLight(live, { known });
}

function wallUpdateTouchesGlow(changes: Record<string, unknown>): boolean {
  if ("levels" in changes || "elevation" in changes || "c" in changes) return true;

  const flagChanges = changes?.flags as Record<string, unknown> | undefined;
  const moduleFlags = flagChanges?.[MODULE_ID] as Record<string, unknown> | undefined;

  if (moduleFlags) {
    const keys = Object.keys(moduleFlags);
    const meaningful = keys.some(
      (k) =>
        k === FLAG_ARCANE_LOCK ||
        k === FLAG_ARCANE_PLAYER_KNOWN ||
        k === `-=${FLAG_ARCANE_LOCK}` ||
        k === `-=${FLAG_ARCANE_PLAYER_KNOWN}`,
    );
    if (meaningful) return true;
  }

  return (
    `flags.${MODULE_ID}.${FLAG_ARCANE_LOCK}` in changes ||
    `flags.${MODULE_ID}.${FLAG_ARCANE_PLAYER_KNOWN}` in changes
  );
}

export function registerGlowLightHooks(): void {
  Hooks.on("deleteWall", (...args: unknown[]) => {
    if (!game.user.isGM) return;
    const wall = args[0] as WallDocumentLike;
    void removeArcaneGlowLight(wall);
  });

  Hooks.on("updateWall", (...args: unknown[]) => {
    if (!game.user.isGM) return;
    const wall = args[0] as WallDocumentLike;
    const changes = (args[1] ?? {}) as Record<string, unknown>;
    if (!wall?.isDoor) return;
    if (!wallUpdateTouchesGlow(changes)) return;

    const known = flagBool(wall.getFlag(MODULE_ID, FLAG_ARCANE_PLAYER_KNOWN));
    const arcane = flagBool(wall.getFlag(MODULE_ID, FLAG_ARCANE_LOCK));
    void syncArcaneGlowLight(wall, { known, arcaneLock: arcane });
  });
}
