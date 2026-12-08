/**
 * Shared by the baby monitor cards (its names are used by the other src/ files): the roles of the monitor's entities,
 * i18n helpers, the base card, the mini card, the visual editor and the common styles. Same base as ha-room-card.
 * https://github.com/juju35/ha-baby-monitor-card
 */
export const RC_VERSION = "__VERSION__";

export const RC_HOLD_MS = 500;
export const RC_MOVE_PX = 8;
// A held arrow key repeats some 30 times a second: one brightness step every RC_REPEAT_MS at most.
export const RC_REPEAT_MS = 150;
