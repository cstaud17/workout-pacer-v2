import { expect, test } from 'vitest';
import { roomLeft } from './insets';

test('safe areas are padded once, whatever iOS already took off the page', () => {
  const S = 852;
  // The page covers the whole screen: pad both.
  expect(roomLeft({ top: 59, bottom: 34 }, S, S, true)).toEqual({ top: 59, bottom: 34 });
  // It starts below the status bar, and iOS says so.
  expect(roomLeft({ top: 0, bottom: 34 }, S, S - 59, true)).toEqual({ top: 0, bottom: 34 });
  // It starts below the status bar, but iOS still reports it.
  expect(roomLeft({ top: 59, bottom: 34 }, S, S - 59, true)).toEqual({ top: 0, bottom: 34 });
  // Both are already off: pad neither.
  expect(roomLeft({ top: 59, bottom: 34 }, S, S - 93, true)).toEqual({ top: 0, bottom: 0 });
  expect(roomLeft({ top: 0, bottom: 34 }, S, S - 93, true)).toEqual({ top: 0, bottom: 0 });
  // In Safari itself, its own bars take the room and the report is right.
  expect(roomLeft({ top: 0, bottom: 0 }, S, S - 190, false)).toEqual({ top: 0, bottom: 0 });
  // A phone with a home button.
  expect(roomLeft({ top: 0, bottom: 0 }, 667, 647, true)).toEqual({ top: 0, bottom: 0 });
});
