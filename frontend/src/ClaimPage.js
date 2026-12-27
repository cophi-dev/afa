import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ethers } from 'ethers';
import SiteBar from './SiteBar';
import { pickerTilePath } from './AssetStrip';
import { fetchRender3dCacheStatus } from './utils/vinylToyClient';
import { track } from './utils/track';
import {
  canReclaimAfaToBaycWallet,
  fetchAfaTokenStatus,
  fetchMintPrices,
  listBaycTokenIds,
  parseClaimTokenId,
  shortenAddress,
  walletOwnsBayc,
  etherscanAddressUrl,
  etherscanTxUrl,
} from './services/claimChain';
import {
  approveApe,
  connectWallet,
  humanizeTxError,
  readApeAllowance,
  readApeBalance,
  sendCallToApe,
  sendMintApe,
  sendMintEth,
  watchWallet,
} from './services/walletProvider';
import './ClaimPage.css';

const PAYMENT = {
  ETH: 'eth',
  APE: 'ape',
};

function previewImageUrl(tokenId, minted) {
  const q = new URLSearchParams({
    tokenId: String(tokenId),
    assetType: 'AFA',
    thirdAssetType: minted ? '' : 'transparent',
    size: '512',
  });
  if (!minted) {
    return pickerTilePath('get-asset-preview', q.toString());
  }
  return pickerTilePath('get-asset', q.toString());
}

function editorUrl(tokenId) {
  return `/editor?tokenId=${encodeURIComponent(tokenId)}&assetType=AFA`;
}

export default function ClaimPage() {
  const [searchInput, setSearchInput] = useState('');
  const [activeId, setActiveId] = useState(null);
  const [status, setStatus] = useState(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusError, setStatusError] = useState(null);
  const [show3d, setShow3d] = useState(false);
  const [render3dUrl, setRender3dUrl] = useState(null);
  const [render3dLoading, setRender3dLoading] = useState(false);

  const [prices, setPrices] = useState(null);
  const [pricesError, setPricesError] = useState(null);

  const [wallet, setWallet] = useState(null);
  const [signer, setSigner] = useState(null);
  const [walletBusy, setWalletBusy] = useState(false);
  const [walletError, setWalletError] = useState(null);

  const [baycIds, setBaycIds] = useState([]);
  const [baycLoading, setBaycLoading] = useState(false);
  const [walletAfaStatus, setWalletAfaStatus] = useState({});

  const [selected, setSelected] = useState(new Set());
  const [reclaimSelected, setReclaimSelected] = useState(new Set());
  const [payment, setPayment] = useState(PAYMENT.ETH);
  const [activeOwnsBayc, setActiveOwnsBayc] = useState(false);

  const [apeBalance, setApeBalance] = useState(null);
  const [apeAllowance, setApeAllowance] = useState(null);

  const [txPhase, setTxPhase] = useState(null);
  const [txHash, setTxHash] = useState(null);
  const [txError, setTxError] = useState(null);
  const [mintedIds, setMintedIds] = useState([]);

  useEffect(() => {
    let cancelled = false;
    fetchMintPrices()
      .then((p) => {
        if (!cancelled) setPrices(p);
      })
      .catch(() => {
        if (!cancelled) setPricesError('Could not load on-chain prices. Retrying in a moment…');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    document.title = 'Mint & Claim · AFA Editor';
  }, []);

  const loadStatus = useCallback(async (id) => {
    const parsed = parseClaimTokenId(id);
    if (parsed == null) {
      setStatus(null);
      setStatusError('Enter an Ape ID between 0 and 9999.');
      return;
    }
    setStatusLoading(true);
    setStatusError(null);
    try {
      const result = await fetchAfaTokenStatus(parsed);
      setActiveId(parsed);
      setStatus(result);
      const url = new URL(window.location.href);
      url.searchParams.set('id', String(parsed));
      window.history.replaceState({}, '', url.toString());
    } catch (err) {
      setStatusError('Could not reach Ethereum mainnet. Try again in a few seconds.');
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = parseClaimTokenId(params.get('id') ?? params.get('tokenId'));
    if (fromQuery != null) {
      setSearchInput(String(fromQuery));
      loadStatus(fromQuery);
    }
  }, [loadStatus]);

  useEffect(() => {
    if (activeId == null || !status?.minted) {
      setRender3dUrl(null);
      setShow3d(false);
      return;
    }
    let cancelled = false;
    setRender3dLoading(true);
    fetchRender3dCacheStatus({ apeId: String(activeId), overlays: [] })
      .then((data) => {
        if (!cancelled) setRender3dUrl(data?.imageUrl || null);
      })
      .catch(() => {
        if (!cancelled) setRender3dUrl(null);
      })
      .finally(() => {
        if (!cancelled) setRender3dLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeId, status?.minted]);

  useEffect(() => {
    if (activeId == null || !wallet || !signer) {
      setActiveOwnsBayc(false);
      return;
    }
    let cancelled = false;
    walletOwnsBayc(wallet, activeId, signer)
      .then((owns) => {
        if (!cancelled) setActiveOwnsBayc(owns);
      })
      .catch(() => {
        if (!cancelled) setActiveOwnsBayc(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeId, wallet, signer]);

  const refreshWalletApe = useCallback(async (address, providerOrSigner) => {
    if (!address) return;
    try {
      const [bal, allow] = await Promise.all([
        readApeBalance(address, providerOrSigner),
        readApeAllowance(address, providerOrSigner),
      ]);
      setApeBalance(bal);
      setApeAllowance(allow);
    } catch {
      setApeBalance(null);
      setApeAllowance(null);
    }
  }, []);

  const refreshBaycList = useCallback(async (address, providerOrSigner) => {
    if (!address) return;
    setBaycLoading(true);
    try {
      const ids = await listBaycTokenIds(address, providerOrSigner);
      setBaycIds(ids);
      const statuses = {};
      await Promise.all(
        ids.map(async (id) => {
          try {
            statuses[id] = await fetchAfaTokenStatus(id);
          } catch {
            statuses[id] = { tokenId: id, minted: false, owner: null };
          }
        })
      );
      setWalletAfaStatus(statuses);
    } catch {
      setBaycIds([]);
      setWalletAfaStatus({});
    } finally {
      setBaycLoading(false);
    }
  }, []);

  const handleConnect = useCallback(async () => {
    setWalletBusy(true);
    setWalletError(null);
    try {
      const connected = await connectWallet();
      setWallet(connected.address);
      setSigner(connected.signer);
      await refreshBaycList(connected.address, connected.signer);
      await refreshWalletApe(connected.address, connected.signer);
      track('claim_wallet_connect');
    } catch (err) {
      if (err?.message === 'no_wallet') {
        setWalletError('Install MetaMask or open this page in your wallet’s browser.');
      } else {
        setWalletError(humanizeTxError(err));
      }
    } finally {
      setWalletBusy(false);
    }
  }, [refreshBaycList, refreshWalletApe]);

  useEffect(() => {
    return watchWallet(
      (account) => {
        if (!account) {
          setWallet(null);
          setSigner(null);
          setBaycIds([]);
          return;
        }
        setWallet(account);
        connectWallet()
          .then((c) => {
            setSigner(c.signer);
            refreshBaycList(account, c.signer);
            refreshWalletApe(account, c.signer);
          })
          .catch(() => {});
      },
      () => {
        handleConnect().catch(() => {});
      }
    );
  }, [handleConnect, refreshBaycList, refreshWalletApe]);

  const unmintedBayc = useMemo(
    () => baycIds.filter((id) => !walletAfaStatus[id]?.minted),
    [baycIds, walletAfaStatus]
  );

  const reclaimableBayc = useMemo(
    () =>
      baycIds.filter((id) =>
        canReclaimAfaToBaycWallet({
          minted: walletAfaStatus[id]?.minted,
          afaOwner: walletAfaStatus[id]?.owner,
          baycHolderWallet: wallet,
        })
      ),
    [baycIds, walletAfaStatus, wallet]
  );

  const activeCanReclaim = useMemo(
    () =>
      status &&
      wallet &&
      activeOwnsBayc &&
      canReclaimAfaToBaycWallet({
        minted: status.minted,
        afaOwner: status.owner,
        baycHolderWallet: wallet,
      }),
    [status, wallet, activeOwnsBayc]
  );

  const toggleSelect = (id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleReclaimSelect = (id) => {
    setReclaimSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedList = useMemo(() => [...selected].sort((a, b) => a - b), [selected]);
  const reclaimSelectedList = useMemo(
    () => [...reclaimSelected].sort((a, b) => a - b),
    [reclaimSelected]
  );

  const priceEthTotal = useMemo(() => {
    if (!prices || !selectedList.length) return null;
    return prices.priceEthWei.mul(selectedList.length);
  }, [prices, selectedList]);

  const priceApeTotal = useMemo(() => {
    if (!prices || !selectedList.length) return null;
    return prices.priceApeWei.mul(selectedList.length);
  }, [prices, selectedList]);

  const needsApeApproval = useMemo(() => {
    if (payment !== PAYMENT.APE || !priceApeTotal || !apeAllowance) return false;
    return apeAllowance.lt(priceApeTotal);
  }, [payment, priceApeTotal, apeAllowance]);

  const executeMint = async () => {
    if (!signer || !wallet || selectedList.length === 0) return;
    setTxError(null);
    setTxHash(null);
    setMintedIds([]);
    setTxPhase('signing');
    try {
      let tx;
      if (payment === PAYMENT.ETH) {
        if (!priceEthTotal) throw new Error('price_unavailable');
        tx = await sendMintEth(selectedList, priceEthTotal, signer, '');
      } else if (payment === PAYMENT.APE) {
        if (!priceApeTotal) throw new Error('price_unavailable');
        if (needsApeApproval) {
          setTxPhase('approving');
          const approveTx = await approveApe(priceApeTotal, signer);
          setTxPhase('confirming');
          await approveTx.wait();
          await refreshWalletApe(wallet, signer);
        }
        setTxPhase('signing');
        tx = await sendMintApe(selectedList, signer, '');
      } else {
        throw new Error('invalid_payment');
      }
      setTxPhase('confirming');
      const receipt = await tx.wait();
      setTxHash(receipt.transactionHash);
      setMintedIds([...selectedList]);
      setSelected(new Set());
      setTxPhase('confirmed');
      track('claim_mint_success', payment);
      await refreshBaycList(wallet, signer);
      if (activeId != null) await loadStatus(activeId);
    } catch (err) {
      setTxPhase('error');
      setTxError(humanizeTxError(err));
      track('claim_mint_error', payment);
    }
  };

  const executeReclaim = async (ids) => {
    const targetIds = ids && ids.length ? ids : reclaimSelectedList;
    if (!signer || !wallet || targetIds.length === 0) return;
    setTxError(null);
    setTxHash(null);
    setMintedIds([]);
    setTxPhase('signing');
    try {
      const tx = await sendCallToApe(targetIds, signer);
      setTxPhase('confirming');
      const receipt = await tx.wait();
      setTxHash(receipt.transactionHash);
      setMintedIds([...targetIds]);
      setReclaimSelected(new Set());
      setTxPhase('confirmed');
      track('claim_reclaim_success');
      await refreshBaycList(wallet, signer);
      if (activeId != null) await loadStatus(activeId);
    } catch (err) {
      setTxPhase('error');
      setTxError(humanizeTxError(err));
      track('claim_reclaim_error');
    }
  };

  const onSearchSubmit = (e) => {
    e.preventDefault();
    loadStatus(searchInput);
  };

  const displayImage = status?.minted && show3d && render3dUrl
    ? render3dUrl
    : activeId != null
      ? previewImageUrl(activeId, Boolean(status?.minted))
      : null;

  return (
    <div className="claim-page">
      <SiteBar active="claim" variant="unified" />
      <main className="claim-main">
        <div className="claim-hero">
          <p className="claim-eyebrow">Ape Facing Apes · Ethereum Mainnet</p>
          <h1 className="claim-title">Mint &amp; Claim</h1>
          <p className="claim-lede">
            Look up any BAYC ID and check on-chain mint status. Mint from any hot or burner wallet—
            <strong>never connect your BAYC vault.</strong> Pay with <code>mint</code> (0.05 ETH or 69
            APE, read live from contract); each AFA is delivered to the wallet that holds that BAYC.
            Already minted elsewhere? Reclaim with <code>callToApe</code> (gas only).
          </p>
        </div>

        <section className="claim-grid">
          <div className="claim-panel">
            <form className="claim-search" onSubmit={onSearchSubmit}>
              <label htmlFor="claim-id-input">Ape ID</label>
              <div className="claim-search-row">
                <input
                  id="claim-id-input"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  placeholder="e.g. 5207"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  maxLength={4}
                  autoComplete="off"
                />
                <button type="submit" className="claim-btn claim-btn-primary" disabled={statusLoading}>
                  {statusLoading ? 'Checking…' : 'Look up'}
                </button>
              </div>
            </form>

            {statusError && <p className="claim-alert" role="alert">{statusError}</p>}

            {status && (
              <div className="claim-status-card">
                <div className="claim-status-head">
                  <h2>Ape #{status.tokenId}</h2>
                  <span className={`claim-badge${status.minted ? ' is-minted' : ' is-available'}`}>
                    {status.minted ? 'Already Minted' : 'Not Minted Yet'}
                  </span>
                </div>
                {status.minted && status.owner && (
                  <p className="claim-owner">
                    Owner{' '}
                    <a href={etherscanAddressUrl(status.owner)} target="_blank" rel="noopener noreferrer">
                      {shortenAddress(status.owner)}
                    </a>
                  </p>
                )}
                {!status.minted && (
                  <p className="claim-hint">
                    This AFA is not minted yet. Connect <strong>any</strong> wallet (hot or burner—{' '}
                    <strong>never your BAYC vault</strong>) and mint with ETH or APE if you own BAYC #
                    {status.tokenId}. The AFA is minted automatically to the wallet that holds BAYC #
                    {status.tokenId} (gifting works the same way).
                  </p>
                )}
                {activeCanReclaim && (
                  <div className="claim-reclaim-inline">
                    <p className="claim-hint">
                      This connected wallet holds BAYC #{status.tokenId}, but AFA #{status.tokenId} is
                      elsewhere. <code>callToApe</code> sends it to your BAYC wallet (gas only).
                    </p>
                    <button
                      type="button"
                      className="claim-btn claim-btn-primary"
                      disabled={!signer || txPhase === 'signing' || txPhase === 'confirming'}
                      onClick={() => executeReclaim([status.tokenId])}
                    >
                      {txPhase === 'signing' && 'Confirm in wallet…'}
                      {txPhase === 'confirming' && 'Confirming on-chain…'}
                      {!txPhase && 'Reclaim to BAYC wallet (gas only)'}
                    </button>
                  </div>
                )}
                {status.minted && (
                  <a className="claim-link-editor" href={editorUrl(status.tokenId)}>
                    Open in 3D Editor →
                  </a>
                )}
              </div>
            )}

            <div className="claim-wallet-card">
              <h3>Wallet</h3>
              {!wallet ? (
                <>
                  <p className="claim-muted">
                    Connect any wallet (hot or burner) to mint—<strong>never your BAYC vault.</strong>{' '}
                    AFAs always mint to the wallet holding the BAYC. If this wallet also holds BAYCs,
                    we list them so you can mint without typing IDs.
                  </p>
                  <button
                    type="button"
                    className="claim-btn claim-btn-primary claim-btn-block"
                    onClick={handleConnect}
                    disabled={walletBusy}
                    title="Use a hot or burner wallet for payment—never your BAYC vault"
                  >
                    {walletBusy ? 'Connecting…' : 'Connect Wallet'}
                  </button>
                  {walletError && <p className="claim-alert">{walletError}</p>}
                </>
              ) : (
                <>
                  <p className="claim-wallet-address">{shortenAddress(wallet)}</p>
                  <p className="claim-muted claim-wallet-safety">
                    Pay from this wallet; AFAs mint to whoever holds the BAYC—not always this address.
                  </p>
                  {baycLoading ? (
                    <p className="claim-muted">Loading BAYCs in this wallet…</p>
                  ) : unmintedBayc.length === 0 && reclaimableBayc.length === 0 ? (
                    <p className="claim-muted">
                      No BAYCs in this wallet (fine for minting). Look up an Ape ID above—payment
                      comes from here and the AFA goes to that BAYC holder&apos;s wallet.
                    </p>
                  ) : (
                    <>
                      {unmintedBayc.length > 0 && (
                        <>
                          <p className="claim-muted claim-list-label">Mint with ETH or APE</p>
                          <ul className="claim-bayc-list">
                            {unmintedBayc.map((id) => (
                              <li key={`mint-${id}`}>
                                <label className="claim-bayc-item">
                                  <input
                                    type="checkbox"
                                    checked={selected.has(id)}
                                    onChange={() => toggleSelect(id)}
                                  />
                                  <span>BAYC #{id}</span>
                                  <span className="claim-bayc-tag">Unminted AFA</span>
                                </label>
                                <button
                                  type="button"
                                  className="claim-mini-link"
                                  onClick={() => {
                                    setSearchInput(String(id));
                                    loadStatus(id);
                                  }}
                                >
                                  Preview
                                </button>
                              </li>
                            ))}
                          </ul>
                        </>
                      )}
                      {reclaimableBayc.length > 0 && (
                        <>
                          <p className="claim-muted claim-list-label">Reclaim minted AFA (gas only)</p>
                          <ul className="claim-bayc-list">
                            {reclaimableBayc.map((id) => (
                              <li key={`reclaim-${id}`}>
                                <label className="claim-bayc-item">
                                  <input
                                    type="checkbox"
                                    checked={reclaimSelected.has(id)}
                                    onChange={() => toggleReclaimSelect(id)}
                                  />
                                  <span>BAYC #{id}</span>
                                  <span className="claim-bayc-tag">Reclaimable</span>
                                </label>
                                <button
                                  type="button"
                                  className="claim-mini-link"
                                  onClick={() => {
                                    setSearchInput(String(id));
                                    loadStatus(id);
                                  }}
                                >
                                  Preview
                                </button>
                              </li>
                            ))}
                          </ul>
                        </>
                      )}
                    </>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="claim-preview-panel">
            <div className="claim-preview-card">
              {displayImage ? (
                <img
                  src={displayImage}
                  alt={status?.minted ? `AFA #${activeId}` : `Blurred preview for Ape #${activeId}`}
                  className="claim-preview-img"
                  width="512"
                  height="512"
                />
              ) : (
                <div className="claim-preview-placeholder">
                  <p>Enter an ID to preview artwork</p>
                </div>
              )}
              {status?.minted && render3dUrl && (
                <div className="claim-3d-toggle">
                  <button
                    type="button"
                    className={!show3d ? 'is-active' : ''}
                    onClick={() => setShow3d(false)}
                  >
                    2D
                  </button>
                  <button
                    type="button"
                    className={show3d ? 'is-active' : ''}
                    onClick={() => setShow3d(true)}
                    disabled={render3dLoading}
                  >
                    3D{render3dLoading ? '…' : ''}
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        {wallet && selectedList.length > 0 && (
          <section className="claim-mint-panel">
            <h3>Mint {selectedList.length} Ape{selectedList.length > 1 ? 's' : ''}</h3>
            <p className="claim-muted">
              Each AFA is delivered to the wallet holding that BAYC (not necessarily this connected
              wallet).
            </p>
            <p className="claim-muted claim-ids">IDs: {selectedList.join(', ')}</p>

            <div className="claim-payment-tabs" role="tablist">
              {[
                { key: PAYMENT.ETH, label: 'Pay with ETH', sub: prices ? `${ethers.utils.formatEther(prices.priceEthWei)} each` : '…' },
                { key: PAYMENT.APE, label: 'Pay with APE', sub: prices ? `${ethers.utils.formatUnits(prices.priceApeWei, 18)} each` : '…' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={payment === tab.key}
                  className={`claim-payment-tab${payment === tab.key ? ' is-active' : ''}`}
                  onClick={() => setPayment(tab.key)}
                >
                  <span>{tab.label}</span>
                  <small>{tab.sub}</small>
                </button>
              ))}
            </div>

            {pricesError && <p className="claim-alert">{pricesError}</p>}

            {payment === PAYMENT.ETH && priceEthTotal && (
              <p className="claim-price-line">
                Total: <strong>{ethers.utils.formatEther(priceEthTotal)} ETH</strong>
              </p>
            )}
            {payment === PAYMENT.APE && priceApeTotal && (
              <p className="claim-price-line">
                Total: <strong>{ethers.utils.formatUnits(priceApeTotal, 18)} APE</strong>
                {apeBalance != null && (
                  <span className="claim-muted"> · Balance {ethers.utils.formatUnits(apeBalance, 18)}</span>
                )}
                {needsApeApproval && (
                  <span className="claim-muted"> · Approve APE first</span>
                )}
              </p>
            )}

            <div className="claim-mint-actions">
              {payment === PAYMENT.APE && needsApeApproval ? (
                <button
                  type="button"
                  className="claim-btn claim-btn-primary"
                  disabled={txPhase === 'approving' || txPhase === 'confirming'}
                  onClick={async () => {
                    if (!signer || !priceApeTotal) return;
                    setTxError(null);
                    setTxPhase('approving');
                    try {
                      const tx = await approveApe(priceApeTotal, signer);
                      setTxPhase('confirming');
                      await tx.wait();
                      await refreshWalletApe(wallet, signer);
                      setTxPhase(null);
                    } catch (err) {
                      setTxPhase('error');
                      setTxError(humanizeTxError(err));
                    }
                  }}
                >
                  {txPhase === 'approving' ? 'Approve in wallet…' : `Approve ${ethers.utils.formatUnits(priceApeTotal, 18)} APE`}
                </button>
              ) : (
                <button
                  type="button"
                  className="claim-btn claim-btn-primary"
                  disabled={!signer || txPhase === 'signing' || txPhase === 'confirming'}
                  onClick={executeMint}
                >
                  {txPhase === 'signing' && 'Confirm in wallet…'}
                  {txPhase === 'confirming' && 'Confirming on-chain…'}
                  {!txPhase && payment === PAYMENT.ETH && 'Mint with ETH'}
                  {!txPhase && payment === PAYMENT.APE && 'Mint with APE'}
                </button>
              )}
            </div>

            {txError && <p className="claim-alert" role="alert">{txError}</p>}
            {txPhase === 'confirmed' && txHash && (
              <div className="claim-success">
                <p>Mint confirmed!</p>
                <a href={etherscanTxUrl(txHash)} target="_blank" rel="noopener noreferrer">View on Etherscan</a>
                {mintedIds.length === 1 && (
                  <a href={editorUrl(mintedIds[0])}>Open AFA #{mintedIds[0]} in Editor →</a>
                )}
              </div>
            )}
          </section>
        )}

        {wallet && reclaimSelectedList.length > 0 && (
          <section className="claim-mint-panel claim-reclaim-panel">
            <h3>Reclaim {reclaimSelectedList.length} Ape{reclaimSelectedList.length > 1 ? 's' : ''}</h3>
            <p className="claim-muted claim-ids">IDs: {reclaimSelectedList.join(', ')}</p>
            <p className="claim-muted">
              <code>callToApe</code> moves each AFA to the wallet holding the matching BAYC. You pay
              gas only.
            </p>
            <div className="claim-mint-actions">
              <button
                type="button"
                className="claim-btn claim-btn-primary"
                disabled={!signer || txPhase === 'signing' || txPhase === 'confirming'}
                onClick={() => executeReclaim()}
              >
                {txPhase === 'signing' && 'Confirm in wallet…'}
                {txPhase === 'confirming' && 'Confirming on-chain…'}
                {!txPhase && 'Reclaim to BAYC wallet (gas only)'}
              </button>
            </div>
            {txError && <p className="claim-alert" role="alert">{txError}</p>}
            {txPhase === 'confirmed' && txHash && (
              <div className="claim-success">
                <p>Reclaim confirmed!</p>
                <a href={etherscanTxUrl(txHash)} target="_blank" rel="noopener noreferrer">View on Etherscan</a>
              </div>
            )}
          </section>
        )}

        <p className="claim-footer-note">
          <a href="/editor">← Back to Editor</a>
          {' · '}
          Prices read live from contract storage. Anyone can mint any unminted BAYC ID (including gifts)
          from a hot or burner wallet—never expose your BAYC vault. The contract mints each AFA straight
          to the wallet that holds that BAYC.
        </p>
      </main>
    </div>
  );
}