/**
 * The microphone test of Settings › Voice (web: rtc/micTest.ts): a few
 * seconds are recorded and played back, with the background and the voice
 * level of the take. A phone has no on-device noise filters to compare, so
 * only the take as it is. Pure so it is unit tested.
 */

export const MIC_TEST_SECONDS = 5;
/** How often the level is read while recording (ms) */
export const MIC_TEST_TICK_MS = 100;

/** The recorder's metering (dBFS; undefined or -160 for silence) as -100 to 0 */
export function meterDb(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return -100;
  return Math.max(-100, Math.min(0, value));
}

/** The live level bar: -60 dB empty, 0 dB full (web LevelBar), 0 to 100 */
export function levelPercent(db: number): number {
  return Math.max(0, Math.min(100, ((db + 60) / 60) * 100));
}

/**
 * The background noise and the voice of a take from its levels: noise is
 * the quietest tenth, voice the loudest tenth (web takeLevels)
 */
export function takeLevels(levels: readonly number[]): { noise: number; voice: number } {
  if (!levels.length) return { noise: -100, voice: -100 };
  const sorted = [...levels].sort((a, b) => a - b);
  const pick = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
  return { noise: pick(0.1), voice: pick(0.9) };
}

/** "-42 dB" */
export const dbText = (value: number) => `${Math.round(value)} dB`;
