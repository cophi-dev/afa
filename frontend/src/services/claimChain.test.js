import { parseClaimTokenId, shortenAddress } from './claimChain';

describe('parseClaimTokenId', () => {
  it('parses valid ids and strips non-digits', () => {
    expect(parseClaimTokenId('5207')).toBe(5207);
    expect(parseClaimTokenId('#814')).toBe(814);
    expect(parseClaimTokenId('ape1234x')).toBe(1234);
  });

  it('rejects out of range', () => {
    expect(parseClaimTokenId('10000')).toBeNull();
    expect(parseClaimTokenId('')).toBeNull();
  });
});

describe('shortenAddress', () => {
  it('shortens checksummed addresses', () => {
    expect(shortenAddress('0x00B9Fefd7e3B5D46d0731BEC111EcE15EE5Ce4b0')).toMatch(/^0x00B9/);
  });
});