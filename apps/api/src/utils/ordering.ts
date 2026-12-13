import { generateKeyBetween } from 'fractional-indexing';

/**
 * Computes a fractional index string strictly between `beforePos` and `afterPos`.
 * Falls back safely if neighbors happen to collide on identical keys.
 */
export function computePositionBetween(
  beforePos: string | null | undefined,
  afterPos: string | null | undefined,
): string {
  const prev = beforePos ?? null;
  const next = afterPos ?? null;

  if (prev !== null && next !== null && prev >= next) {
    // If concurrent moves left equal keys or inverted bounds, append after prev
    return generateKeyBetween(prev, null);
  }

  return generateKeyBetween(prev, next);
}
