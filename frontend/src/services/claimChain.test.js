import { ethers } from 'ethers';
import {
  canReclaimAfaToBaycWallet,
  encodeCallToApe,
  encodeMint,
  parseClaimTokenId,
  shortenAddress,
} from './claimChain';

const HOLDER_A = '0x33240aa1f6a7b558429cf34f7d88a2834ce8c89f';
const HOLDER_B = '0x00B9Fefd7e3B5D46d0731BEC111EcE15EE5Ce4b0';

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

describe('canReclaimAfaToBaycWallet', () => {
  it('is false when AFA is unminted', () => {
    expect(
      canReclaimAfaToBaycWallet({
        minted: false,
        afaOwner: null,
        baycHolderWallet: HOLDER_A,
      })
    ).toBe(false);
  });

  it('is false when BAYC wallet already holds the AFA', () => {
    expect(
      canReclaimAfaToBaycWallet({
        minted: true,
        afaOwner: HOLDER_A,
        baycHolderWallet: HOLDER_A,
      })
    ).toBe(false);
  });

  it('is true when minted to another wallet and BAYC holder is connected', () => {
    expect(
      canReclaimAfaToBaycWallet({
        minted: true,
        afaOwner: HOLDER_B,
        baycHolderWallet: HOLDER_A,
      })
    ).toBe(true);
  });
});

describe('contract encodings', () => {
  it('encodes mint payable with empty message', () => {
    const data = encodeMint([5207], '');
    expect(data).toMatch(/^0x/);
    expect(data.toLowerCase()).toContain(
      ethers.utils.id('mint(uint256[],string)').slice(0, 10).toLowerCase()
    );
  });

  it('encodes callToApe for reclaim (minted tokens only)', () => {
    const data = encodeCallToApe([5207]);
    expect(data).toMatch(/^0x/);
    expect(data.toLowerCase()).toContain(
      ethers.utils.id('callToApe(uint256[])').slice(0, 10).toLowerCase()
    );
  });
});