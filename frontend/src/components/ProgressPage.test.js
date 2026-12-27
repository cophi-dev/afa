import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ProgressPage from './ProgressPage';

jest.mock('../landing/AfaNav', () => function MockNav({ active }) {
  return <nav data-testid="afa-nav" data-active={active}>Nav</nav>;
});

jest.mock('../progress/components/NFTGrid', () => function MockNFTGrid() {
  return <div data-testid="nft-grid">Grid</div>;
});

describe('ProgressPage', () => {
  it('renders unified nav with progress active and mint grid', () => {
    render(
      <MemoryRouter>
        <ProgressPage />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('afa-nav')).toHaveAttribute('data-active', 'progress');
    expect(screen.getByTestId('nft-grid')).toBeInTheDocument();
  });

  it('sets progress-active body class while mounted', () => {
    const { unmount } = render(
      <MemoryRouter>
        <ProgressPage />
      </MemoryRouter>,
    );
    expect(document.body.classList.contains('progress-active')).toBe(true);
    unmount();
    expect(document.body.classList.contains('progress-active')).toBe(false);
  });
});