/**
 * DSH 0.4 policy defaults and the shared visual-checkpoint tail rule.
 *
 * The plugin mirrors these values without importing the native compaction
 * engine, so the client metadata builder and pure policy helpers can share them.
 */
export const NATIVE_DEFAULT_THRESHOLD_RATIO = 0.9;
export const NATIVE_DEFAULT_HEADROOM_TOKENS = 32_768;
export const TAIL_SHARE_OF_TRIGGER = 0.2;
