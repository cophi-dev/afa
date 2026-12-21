/**
 * Verified ABI subset for ApeFacingApes (Etherscan exact match, Solidity 0.8.21).
 * On-chain prices (storage slots 7 / 8): 0.05 ETH and 69 APE per token at deploy;
 * owner may call updatePrice(uint256 mintPriceETH, uint256 mintPriceAPE).
 */
export const AFA_ABI = [
  'function mint(uint256[] tokenIds, string message) payable',
  'function callToApe(uint256[] tokenIds)',
  'function ownerOf(uint256 tokenId) view returns (address)',
  'function totalSupply() view returns (uint256)',
];

export const BAYC_ABI = [
  'function balanceOf(address owner) view returns (uint256)',
  'function tokenOfOwnerByIndex(address owner, uint256 index) view returns (uint256)',
  'function ownerOf(uint256 tokenId) view returns (address)',
];

export const ERC20_ABI = [
  'function balanceOf(address owner) view returns (uint256)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
  'function decimals() view returns (uint8)',
];