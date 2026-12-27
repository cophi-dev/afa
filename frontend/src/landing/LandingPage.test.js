import React from 'react';
import { render, screen } from '@testing-library/react';
import LandingPage from './LandingPage';

jest.mock('./AfaNav', () => function MockNav() {
  return <div data-testid="afa-nav" />;
});

jest.mock('./galleryImagePreload', () => ({
  preloadGalleryImages: jest.fn(() => Promise.resolve([])),
  preloadGalleryImage: jest.fn(() => Promise.resolve(true)),
  isImageDecoded: jest.fn(() => true),
  pickGallerySrc: jest.fn(() => '/landing/art/hover/674.jpg'),
}));

beforeEach(() => {
  global.fetch = jest.fn(() =>
    Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ count: 1234, minted: [1, 2, 3] }),
    }),
  );
  HTMLMediaElement.prototype.play = jest.fn(() => Promise.resolve());
});

afterEach(() => {
  jest.resetAllMocks();
  document.documentElement.classList.remove('landing-active');
  document.body.classList.remove('landing-active', 'afa-has-unified-nav');
});

test('renders hero and sketch videos with autoplay-friendly attributes', () => {
  render(<LandingPage />);
  const videos = document.querySelectorAll('video');
  expect(videos.length).toBeGreaterThanOrEqual(2);
  const sources = [...videos].map((v) => v.getAttribute('src'));
  expect(sources.some((s) => s && s.includes('/landing/home.mp4'))).toBe(true);
  expect(sources.some((s) => s && s.includes('/landing/sketch.mp4'))).toBe(true);
  expect(sources.some((s) => s && s.includes('overview.mp4'))).toBe(false);
  videos.forEach((video) => {
    expect(video).toHaveAttribute('playsInline');
    expect(video.muted).toBe(true);
    expect(video).toHaveAttribute('preload', 'auto');
  });
});

test('highlights editor and progress with internal routes only', () => {
  render(<LandingPage />);
  expect(screen.getAllByRole('link', { name: /open afa editor/i })[0]).toHaveAttribute('href', '/editor');
  expect(screen.getAllByRole('link', { name: /open the editor/i })[0]).toHaveAttribute('href', '/editor');
  expect(screen.getAllByRole('link', { name: /explore full 10,000 grid/i })[0]).toHaveAttribute('href', '/progress');
  expect(screen.getByRole('heading', { name: /the team/i })).toBeInTheDocument();
  expect(document.body.innerHTML).not.toMatch(/afa-mint-progress\.vercel\.app/);
});

test('renders the three-member team and claim security copy', () => {
  render(<LandingPage />);
  expect(screen.getByText('Srsly')).toBeInTheDocument();
  expect(screen.getByText('Cophi')).toBeInTheDocument();
  expect(screen.getAllByText(/Gratwanderer/).length).toBeGreaterThan(0);
  expect(screen.getAllByRole('link', { name: /claim your ape/i }).length).toBeGreaterThan(0);
  expect(screen.getByText(/burner or hot wallet/i)).toBeInTheDocument();
});