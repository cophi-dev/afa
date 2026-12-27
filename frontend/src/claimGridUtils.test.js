import {
  buildClaimGridIds,
  collectPrefixMatches,
  GRID_FILTERS,
  pickRandomUnmintedId,
} from './claimGridUtils';

test('collectPrefixMatches finds ids starting with prefix', () => {
  const minted = new Set([58]);
  const ids = collectPrefixMatches('58', minted, 12);
  expect(ids).toContain(58);
  expect(ids).toContain(584);
  expect(ids.every((id) => String(id).startsWith('58'))).toBe(true);
  expect(ids.length).toBeLessThanOrEqual(12);
});

test('buildClaimGridIds filters unminted when requested', () => {
  const mintedSet = new Set([584, 58]);
  const ids = buildClaimGridIds({
    searchDigits: '58',
    filter: GRID_FILTERS.UNMINTED,
    mintedSet,
    limit: 24,
  });
  expect(ids).not.toContain(584);
  expect(ids).not.toContain(58);
  expect(ids.length).toBeGreaterThan(0);
});

test('pickRandomUnmintedId avoids minted set', () => {
  const mintedSet = new Set([0, 1, 2, 3, 4]);
  const id = pickRandomUnmintedId(mintedSet, () => 0.5);
  expect(mintedSet.has(id)).toBe(false);
});