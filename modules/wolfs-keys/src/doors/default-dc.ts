import { FLAG_LOCKPICK_DC, MODULE_ID } from "../constants.ts";
import { defaultLockpickDC } from "../settings.ts";

/**
 * When a door becomes locked and has no lockpick DC, stamp the world default (10).
 */
export function registerDefaultDcOnLock(): void {
  Hooks.on("updateWall", (...args: unknown[]) => {
    if (!game.user.isGM) return;
    const wall = args[0] as WallDocumentLike;
    const changes = args[1] as { ds?: number };
    if (!wall?.isDoor) return;
    if (changes.ds !== CONST.WALL_DOOR_STATES.LOCKED) return;

    const existing = wall.getFlag(MODULE_ID, FLAG_LOCKPICK_DC);
    const numeric = typeof existing === "number" ? existing : Number(existing) || 0;
    if (numeric > 0) return;

    void wall.setFlag(MODULE_ID, FLAG_LOCKPICK_DC, defaultLockpickDC());
  });
}
