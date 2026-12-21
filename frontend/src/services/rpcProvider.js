import { ethers } from 'ethers';
import { error as logError } from '../utils/debug';

/** Public mainnet RPC endpoints (rotated on failure). */
export const PUBLIC_MAINNET_RPCS = [
  'https://cloudflare-eth.com',
  'https://ethereum-rpc.publicnode.com',
  'https://rpc.ankr.com/eth',
  'https://1rpc.io/eth',
];

let rpcIndex = 0;

export function getJsonRpcProvider(url) {
  return new ethers.providers.JsonRpcProvider(url, {
    chainId: 1,
    name: 'homestead',
  });
}

/**
 * Run an async read against mainnet, trying each public RPC until one succeeds.
 */
export async function withMainnetRead(fn, { label, silent } = {}) {
  const urls = [...PUBLIC_MAINNET_RPCS];
  if (rpcIndex > 0) {
    const start = rpcIndex % urls.length;
    urls.push(...urls.splice(0, start));
  }

  let lastError;
  for (let i = 0; i < urls.length; i += 1) {
    const url = urls[i];
    try {
      const provider = getJsonRpcProvider(url);
      const result = await fn(provider);
      rpcIndex = (PUBLIC_MAINNET_RPCS.indexOf(url) + 1) % PUBLIC_MAINNET_RPCS.length;
      return result;
    } catch (err) {
      lastError = err;
      if (!silent) {
        logError(label ? `${label} RPC failed (${url})` : `RPC failed (${url})`, err);
      }
    }
  }
  throw lastError || new Error('all_rpc_failed');
}