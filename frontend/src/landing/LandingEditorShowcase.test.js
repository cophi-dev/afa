import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import LandingEditorShowcase from './LandingEditorShowcase';
import { SHOWCASE_RENDER_SIZE, SHOWCASE_TOKEN_ID } from './landingEditorShowcaseConfig';

beforeEach(() => {
  global.Image = class MockImage {
    constructor() {
      setTimeout(() => {
        if (this.onload) this.onload();
        if (this.decode) this.decode().catch(() => {});
      }, 0);
    }

    decode() {
      return Promise.resolve();
    }
  };
});

test('renders dress-up wardrobe with live editor-size composite', () => {
  render(<LandingEditorShowcase />);
  expect(screen.getByRole('tab', { name: /dress up 2d/i })).toHaveAttribute('aria-selected', 'true');
  const img = document.querySelector('.landing-editor-stage-img');
  expect(img).toBeTruthy();
  expect(img.getAttribute('src')).toMatch(/tokenId=2622/);
  expect(img.getAttribute('src')).toMatch(new RegExp(`size=${SHOWCASE_RENDER_SIZE}|size=${SHOWCASE_RENDER_SIZE}`));
  expect(Number(img.getAttribute('width'))).toBeGreaterThanOrEqual(400);
});

test('trait pills update the showcase composite url', async () => {
  render(<LandingEditorShowcase />);
  fireEvent.click(screen.getByRole('tab', { name: /^outfit$/i }));
  fireEvent.click(screen.getByRole('button', { name: /cheetah hoodie/i }));
  const img = document.querySelector('.landing-editor-stage-img');
  await waitFor(() => {
    expect(img.getAttribute('src')).toMatch(/secondAssetType=cheetah_hoodie/);
  });
});

test('cinema mode shows verified 3d render only', () => {
  render(<LandingEditorShowcase />);
  fireEvent.click(screen.getByRole('tab', { name: /3d cinema cgi/i }));
  expect(screen.queryByRole('button', { name: /cheetah hoodie/i })).not.toBeInTheDocument();
  const img = document.querySelector('.landing-editor-stage-img');
  expect(img.getAttribute('src')).toMatch(/\/landing\/editor\/3d_2622_frog\.jpg/);
  expect(img.getAttribute('src')).not.toMatch(/9502/);
  expect(screen.getByText(new RegExp(`#${SHOWCASE_TOKEN_ID}`))).toBeInTheDocument();
});