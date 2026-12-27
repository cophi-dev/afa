import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import LandingMintPreviewGrid from './LandingMintPreviewGrid';
import { LANDING_MINT_WALL_TILE_COUNT } from './landingMintWall';

beforeEach(() => {
  global.fetch = jest.fn(() =>
    Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ count: 5, minted: [1, 2, 3, 4, 5] }),
    }),
  );
});

afterEach(() => {
  jest.resetAllMocks();
});

test('renders live mint stats and 24 mosaic tiles', async () => {
  render(<LandingMintPreviewGrid count={380} total={10000} />);
  expect(screen.getByText('380')).toBeInTheDocument();
  expect(screen.getByText('/ 10,000')).toBeInTheDocument();
  expect(screen.getByText('3.8% MINTED')).toBeInTheDocument();
  await waitFor(() => {
    expect(document.querySelectorAll('.landing-mint-wall-tile')).toHaveLength(LANDING_MINT_WALL_TILE_COUNT);
    expect(document.querySelectorAll('.landing-mint-wall-tile--minted').length).toBeGreaterThan(0);
    expect(document.querySelectorAll('.landing-mint-wall-tile--unminted').length).toBeGreaterThan(0);
  });
  const mintedImg = document.querySelector('.landing-mint-wall-tile--minted img');
  expect(mintedImg?.getAttribute('src')).toMatch(/(\/hires\/|api\/afa-image)/);
  expect(screen.getByRole('link', { name: /explore full 10,000 grid/i })).toHaveAttribute('href', '/progress');
  expect(screen.getByRole('link', { name: /claim your ape/i })).toHaveAttribute('href', '/claim');
});