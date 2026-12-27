import React from 'react';
import { render } from '@testing-library/react';
import HoverGridImage from './HoverGridImage';

jest.useFakeTimers();

test('renders crossfade layers for auto-cycling grid tile', () => {
  render(<HoverGridImage defaultSrc="/landing/art/grid/2326.jpg" cycleIndex={0} />);
  const layers = document.querySelectorAll('.landing-art-image-layer');
  expect(layers).toHaveLength(2);
  expect(layers[0]).toHaveAttribute('src', '/landing/art/grid/2326.jpg');
});