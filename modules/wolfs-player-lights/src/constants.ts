export const MODULE_ID = "wolfs-player-lights";
export const SOCKET_EVENT = `module.${MODULE_ID}`;

/** Max grid spaces away a controlled token may be to use a light. */
export const INTERACT_DISTANCE_SPACES = 2;

export const FLAG_PLAYER_TOGGLE = "playerToggle";
export const FLAG_PORTABLE = "portable";
export const FLAG_VIEWER_USER_IDS = "viewerUserIds";
export const FLAG_CARRIED_BY = "carriedByTokenUuid";
export const FLAG_IS_LIT = "isLit";
export const FLAG_SAVED_BRIGHT = "savedBright";
export const FLAG_SAVED_DIM = "savedDim";
