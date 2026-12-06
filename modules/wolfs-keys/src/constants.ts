export const MODULE_ID = "wolfs-keys";
export const SOCKET_EVENT = `module.${MODULE_ID}`;

/** Max grid spaces away a controlled token may be to use a key or pick a lock. */
export const INTERACT_DISTANCE_SPACES = 2;

/** Detect Magic reveal range in feet (5e spell range). */
export const DETECT_MAGIC_RANGE_FEET = 30;

/** Knock spell range in feet. */
export const KNOCK_RANGE_FEET = 60;

/** Arcane Lock bonus added directly to the lockpick DC field. */
export const ARCANE_LOCK_DC_BONUS = 10;

/** Knock suppresses Arcane Lock for this many seconds of world time (10 minutes). */
export const ARCANE_LOCK_SUPPRESS_SECONDS = 600;

/** Dim radius (feet) for the Arcane Lock reveal light. */
export const ARCANE_GLOW_DIM_FEET = 3;

export const ARCANE_GLOW_COLOR = "#3b82f6";

/** Speak password in chat within this many feet of the door to unlock. */
export const PASSWORD_CHAT_RANGE_FEET = 5;

export const KEY_ITEM_IMG = "icons/sundries/misc/key-gold.webp";

export const FLAG_KEY_ID = "keyId";
export const FLAG_LOCKPICK_DC = "lockpickDC";
export const FLAG_DOOR_LABEL = "doorLabel";
export const FLAG_SCENE_ID = "sceneId";
export const FLAG_WALL_ID = "wallId";
export const FLAG_ARCANE_LOCK = "arcaneLock";
export const FLAG_ARCANE_PASSWORD = "arcaneLockPassword";
export const FLAG_ARCANE_PLAYER_KNOWN = "arcaneLockPlayerKnown";
export const FLAG_ARCANE_SUPPRESSED_UNTIL = "arcaneLockSuppressedUntil";
export const FLAG_ARCANE_GLOW_LIGHT_ID = "arcaneGlowLightId";
/** True when lockpickDC already includes the Arcane Lock +10. */
export const FLAG_ARCANE_DC_BAKED = "arcaneDcBaked";
