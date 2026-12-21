import { ethers } from 'ethers';
import { AFA_CONTRACT, BAYC_CONTRACT } from '../contracts/addresses';
import { AFA_ABI, BAYC_ABI } from '../contracts/afaAbi';
import { withMainnetRead } from './rpcProvider';
import { checkTokenMintStatus } from './etherscanService';

const afaInterface = new ethers.utils.Interface(AFA_ABI);

/** Storage layout from verified bytecode: slot 7 = mintPriceETH, slot 8 = mintPriceAPE (wei). */
const PRICE_ETH_SLOT = 7;
const PRICE_APE_SLOT = 8;

export function parseClaimTokenId(raw) {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (!digits || digits.length > 4) return null;
  const id = parseInt(digits, 10);
  if (!Number.isFinite(id) || id > 9999) return null;
  return id;
}

export async function readMintPrices(provider) {
  const [ethRaw, apeRaw] = await Promise.all([
    provider.getStorageAt(AFA_CONTRACT, PRICE_ETH_SLOT),
    provider.getStorageAt(AFA_CONTRACT, PRICE_APE_SLOT),
  ]);
  return {
    priceEthWei: ethers.BigNumber.from(ethRaw),
    priceApeWei: ethers.BigNumber.from(apeRaw),
  };
}

export async function fetchMintPrices() {
  return withMainnetRead(readMintPrices, { label: 'mintPrices' });
}

/**
 * Returns { minted, owner } using on-chain ownerOf (revert => unminted).
 */
export async function fetchAfaTokenStatus(tokenId) {
  const id = parseClaimTokenId(tokenId);
  if (id == null) throw new Error('invalid_token_id');

  try {
    const owner = await withMainnetRead(async (provider) => {
      const contract = new ethers.Contract(AFA_CONTRACT, AFA_ABI, provider);
      return contract.ownerOf(id);
    }, { label: `ownerOf(${id})`, silent: true });
    return { tokenId: id, minted: true, owner: ethers.utils.getAddress(owner) };
  } catch (err) {
    const msg = String(err?.reason || err?.message || '');
    if (/invalid token ID|ERC721:|CALL_EXCEPTION|all_rpc_failed/i.test(msg) || err?.code === 'CALL_EXCEPTION') {
      return { tokenId: id, minted: false, owner: null };
    }
    const minted = await checkTokenMintStatus(String(id));
    if (!minted) {
      return { tokenId: id, minted: false, owner: null };
    }
    throw err;
  }
}

export async function baycBalanceOf(owner, providerOrSigner) {
  const contract = new ethers.Contract(BAYC_CONTRACT, BAYC_ABI, providerOrSigner);
  const balance = await contract.balanceOf(owner);
  return balance.toNumber();
}

export async function listBaycTokenIds(owner, providerOrSigner) {
  const contract = new ethers.Contract(BAYC_CONTRACT, BAYC_ABI, providerOrSigner);
  const balanceBn = await contract.balanceOf(owner);
  const balance = balanceBn.toNumber();
  const ids = [];
  for (let i = 0; i < balance; i += 1) {
    const idBn = await contract.tokenOfOwnerByIndex(owner, i);
    ids.push(idBn.toNumber());
  }
  return ids.sort((a, b) => a - b);
}

export async function walletOwnsBayc(wallet, tokenId, providerOrSigner) {
  const contract = new ethers.Contract(BAYC_CONTRACT, BAYC_ABI, providerOrSigner);
  const owner = await contract.ownerOf(tokenId);
  return ethers.utils.getAddress(owner) === ethers.utils.getAddress(wallet);
}

export function encodeMint(tokenIds, message = '') {
  return afaInterface.encodeFunctionData('mint', [tokenIds, message]);
}

export function encodeCallToApe(tokenIds) {
  return afaInterface.encodeFunctionData('callToApe', [tokenIds]);
}

/**
 * `callToApe` only reclaims an already-minted AFA to the BAYC holder's wallet.
 * Returns false when the AFA is unminted or already held by the BAYC wallet.
 */
export function canReclaimAfaToBaycWallet({ minted, afaOwner, baycHolderWallet }) {
  if (!minted || !afaOwner || !baycHolderWallet) return false;
  try {
    const afa = ethers.utils.getAddress(afaOwner);
    const baycWallet = ethers.utils.getAddress(baycHolderWallet);
    return afa !== baycWallet;
  } catch {
    return false;
  }
}

export function shortenAddress(address) {
  if (!address) return '';
  const a = String(address);
  return `${a.slice(0, 6)}…${a.slice(-4)}`;
}

export function etherscanAddressUrl(address) {
  return `https://etherscan.io/address/${address}`;
}

export function etherscanTxUrl(hash) {
  return `https://etherscan.io/tx/${hash}`;
}