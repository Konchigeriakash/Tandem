import { describe, expect, it } from 'vitest';
import { computePositionBetween } from '../src/utils/ordering';
import { encodeCursor, decodeCursor } from '../src/utils/pagination';

describe('fractional ordering and validated cursors', () => {
  it('inserts between valid keys and resolves equal bounds deterministically', () => {
    const first = computePositionBetween(null, null);
    const last = computePositionBetween(first, null);
    const middle = computePositionBetween(first, last);
    expect(first < middle && middle < last).toBe(true);
    expect(computePositionBetween(first, first) > first).toBe(true);
  });

  it('round trips valid cursors and rejects malformed identifiers', () => {
    const valid = { v: 'a0', id: '0123456789abcdef01234567' };
    expect(decodeCursor(encodeCursor(valid))).toEqual(valid);
    expect(decodeCursor(undefined)).toBeNull();
    expect(() => decodeCursor('not-a-cursor')).toThrow('Invalid pagination cursor');
    expect(() => decodeCursor(encodeCursor({ v: 'a0', id: 'invalid' }))).toThrow('Invalid pagination cursor');
  });
});
