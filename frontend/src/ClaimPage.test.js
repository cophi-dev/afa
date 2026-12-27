import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { fireEvent } from '@testing-library/react';
import ClaimPage from './ClaimPage';
import * as claimChain from './services/claimChain';
import * as walletProvider from './services/walletProvider';
import * as etherscanService from './services/etherscanService';

jest.mock('./SiteBar', () => function MockSiteBar() {
  return <div data-testid="site-bar" />;
});

jest.mock('./AssetStrip', () => ({
  pickerTilePath: (_route, query) => `https://test.example/preview?${query}`,
}));

jest.mock('./utils/track', () => ({ track: jest.fn() }));

jest.mock('./utils/vinylToyClient', () => ({
  fetchRender3dCacheStatus: jest.fn(() => Promise.resolve({ imageUrl: null })),
}));

jest.mock('./services/etherscanService', () => ({
  getAllTransactions: jest.fn(),
  getMintedTokenIdsNewestFirst: jest.fn(),
  checkTokenMintStatus: jest.fn(),
}));

const mockPrices = {
  priceEthWei: { mul: () => ({}) },
  priceApeWei: { mul: () => ({}) },
};

beforeEach(() => {
  jest.spyOn(claimChain, 'fetchMintPrices').mockResolvedValue(mockPrices);
  jest.spyOn(claimChain, 'listBaycTokenIds').mockResolvedValue([]);
  jest.spyOn(claimChain, 'walletOwnsBayc').mockResolvedValue(false);
  jest.spyOn(walletProvider, 'watchWallet').mockImplementation(() => () => {});
  etherscanService.getAllTransactions.mockResolvedValue([]);
  etherscanService.getMintedTokenIdsNewestFirst.mockReturnValue([]);
});

afterEach(() => {
  jest.restoreAllMocks();
});

test('never tells users to connect their BAYC vault for minting', async () => {
  render(<ClaimPage />);

  await waitFor(() => {
    expect(claimChain.fetchMintPrices).toHaveBeenCalled();
  });

  expect(screen.getByText(/never connect your BAYC vault/i)).toBeInTheDocument();
  expect(screen.getAllByText(/hot or burner/i).length).toBeGreaterThanOrEqual(2);
  expect(screen.queryByText(/Connect your wallet and mint/i)).not.toBeInTheDocument();
  expect(screen.queryByText(/Connect to list your BAYCs/i)).not.toBeInTheDocument();
});

test('unminted lookup explains delivery to the BAYC holder wallet', async () => {
  jest.spyOn(claimChain, 'fetchAfaTokenStatus').mockResolvedValue({
    tokenId: 584,
    minted: false,
    owner: null,
  });

  render(<ClaimPage />);

  fireEvent.change(screen.getByLabelText(/ape id/i), { target: { value: '584' } });
  fireEvent.click(screen.getByRole('button', { name: /look up/i }));

  await waitFor(() => {
    expect(screen.getByText(/minted automatically to the wallet that holds BAYC #584/i))
      .toBeInTheDocument();
  });
});

test('renders browse grid with filter pills and live-filter heading', async () => {
  render(<ClaimPage />);

  await waitFor(() => {
    expect(screen.getByRole('heading', { name: /browse apes/i })).toBeInTheDocument();
  });

  expect(screen.getByRole('button', { name: /unminted/i })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /surprise me/i })).toBeInTheDocument();
  expect(screen.getAllByText(/CLAIMABLE|MINTED/).length).toBeGreaterThan(0);
});