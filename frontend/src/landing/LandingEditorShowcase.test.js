import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import LandingEditorShowcase from './LandingEditorShowcase';

test('renders 2D/3D compare slider with real editor assets', () => {
  render(<LandingEditorShowcase />);
  expect(screen.getByRole('slider', { name: /compare 2d and 3d/i })).toBeInTheDocument();
  expect(screen.getByText('2D HAND-DRAWN')).toBeInTheDocument();
  expect(screen.getByText('3D CINEMA CGI')).toBeInTheDocument();
  const imgs = document.querySelectorAll('.landing-editor-compare img');
  expect(imgs.length).toBeGreaterThanOrEqual(2);
  expect(imgs[0].getAttribute('src')).toMatch(/\/landing\/editor\/2d_9502\.jpg/);
});

test('arrow keys nudge compare split', () => {
  render(<LandingEditorShowcase />);
  const slider = screen.getByRole('slider', { name: /compare 2d and 3d/i });
  expect(slider).toHaveAttribute('aria-valuenow', '50');
  fireEvent.keyDown(slider, { key: 'ArrowRight' });
  expect(slider).toHaveAttribute('aria-valuenow', '52');
});

test('switches to alternate 3D preview pill', () => {
  render(<LandingEditorShowcase />);
  fireEvent.click(screen.getByRole('tab', { name: /#2622 · 3d cinema cgi/i }));
  expect(screen.getByText('#2622 · 3D CINEMA CGI')).toBeInTheDocument();
  expect(screen.queryByRole('slider')).not.toBeInTheDocument();
});