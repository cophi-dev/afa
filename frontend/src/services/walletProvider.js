import { ethers } from 'ethers';
import {
  AFA_CONTRACT,
  APE_CONTRACT,
  MAINNET_CHAIN_ID,
  MAINNET_CHAIN_ID_HEX,
} from '../contracts/addresses';
import { AFA_ABI, ERC20_ABI } from '../contracts/afaAbi';
import { error as logError } from '../utils/debug';

export function getInjectedEthereum() {
  if (typeof window === 'undefined') return null;
  return window.ethereum || null;
}

export async function connectWallet() {
  const injected = getInjectedEthereum();
  if (!injected) {
    throw new Error('no_wallet');
  }
  const accounts = await injected.request({ method: 'eth_requestAccounts' });
  const account = accounts && accounts[0];
  if (!account) throw new Error('no_account');
  await ensureMainnet(injected);
  const provider = new ethers.providers.Web3Provider(injected, 'any');
  const signer = provider.getSigner();
  const address = await signer.getAddress();
  return { provider, signer, address, injected };
}

export async function ensureMainnet(injected = getInjectedEthereum()) {
  if (!injected) return;
  const chainIdHex = await injected.request({ method: 'eth_chainId' });
  if (parseInt(chainIdHex, 16) === MAINNET_CHAIN_ID) return;
  try {
    await injected.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: MAINNET_CHAIN_ID_HEX }],
    });
  } catch (err) {
    if (err && err.code === 4902) {
      await injected.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: MAINNET_CHAIN_ID_HEX,
            chainName: 'Ethereum Mainnet',
            nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
            rpcUrls: ['https://cloudflare-eth.com'],
            blockExplorerUrls: ['https://etherscan.io'],
          },
        ],
      });
      return;
    }
    throw err;
  }
}

export function watchWallet(onAccounts, onChain) {
  const injected = getInjectedEthereum();
  if (!injected || typeof injected.on !== 'function') return () => {};

  const handleAccounts = (accounts) => {
    if (onAccounts) onAccounts(accounts && accounts[0] ? accounts[0] : null);
  };
  const handleChain = (chainId) => {
    if (onChain) onChain(chainId);
  };

  injected.on('accountsChanged', handleAccounts);
  injected.on('chainChanged', handleChain);
  return () => {
    if (injected.removeListener) {
      injected.removeListener('accountsChanged', handleAccounts);
      injected.removeListener('chainChanged', handleChain);
    }
  };
}

export async function readApeBalance(address, signerOrProvider) {
  const ape = new ethers.Contract(APE_CONTRACT, ERC20_ABI, signerOrProvider);
  const bal = await ape.balanceOf(address);
  return bal;
}

export async function readApeAllowance(owner, signerOrProvider) {
  const ape = new ethers.Contract(APE_CONTRACT, ERC20_ABI, signerOrProvider);
  return ape.allowance(owner, AFA_CONTRACT);
}

export async function approveApe(amountWei, signer) {
  const ape = new ethers.Contract(APE_CONTRACT, ERC20_ABI, signer);
  const tx = await ape.approve(AFA_CONTRACT, amountWei);
  return tx;
}

export async function sendCallToApe(tokenIds, signer) {
  const afa = new ethers.Contract(AFA_CONTRACT, AFA_ABI, signer);
  const tx = await afa.callToApe(tokenIds);
  return tx;
}

export async function sendMintEth(tokenIds, valueWei, signer, message = '') {
  const afa = new ethers.Contract(AFA_CONTRACT, AFA_ABI, signer);
  const tx = await afa.mint(tokenIds, message, { value: valueWei });
  return tx;
}

export async function sendMintApe(tokenIds, signer, message = '') {
  const afa = new ethers.Contract(AFA_CONTRACT, AFA_ABI, signer);
  const tx = await afa.mint(tokenIds, message, { value: 0 });
  return tx;
}

export function humanizeTxError(err) {
  const code = err?.code;
  if (code === 4001 || code === 'ACTION_REJECTED') {
    return 'You rejected the transaction in your wallet.';
  }
  const reason = err?.reason || err?.data?.message || err?.message || '';
  if (/insufficient funds/i.test(reason)) {
    return 'Insufficient ETH for gas or payment.';
  }
  if (/InvalidValue|Invalid value/i.test(reason)) {
    return 'Incorrect ETH amount for this mint.';
  }
  if (/InvalidMintAmount/i.test(reason)) {
    return 'Payment amount does not match the on-chain mint price.';
  }
  if (/ERC721: token already minted|already minted/i.test(reason)) {
    return 'One of these apes was just minted by someone else.';
  }
  if (/ERC721: invalid token ID/i.test(reason)) {
    return 'This AFA is not minted yet. Mint with ETH or APE instead — callToApe only works after mint.';
  }
  if (/execution reverted/i.test(reason)) {
    return 'Transaction reverted. Check that you own the matching BAYC and chose the correct mint or reclaim action.';
  }
  logError('claim_tx_error', err);
  return reason || 'Transaction failed.';
}