import React from 'react';
import { render } from '@testing-library/react';
import HoverGridImage from './HoverGridImage';

jest.mock('./galleryImagePreload', () => ({
  preloadGalleryImage: jest.fn(() => Promise.resolve(true)),
  decodeGalleryImage: jest.fn(() => Promise.resolve(true)),
  isImageDecoded: jest.fn(() => true),
  pickGallerySrc: jest.fn(() => '/landing/art/hover/675.jpg'),
}));

jest.useFakeTimers();

test('renders persistent A/B layers for ping-pong crossfade cycling', () => {
  render(<HoverGridImage defaultSrc="/landing/art/grid/2326.jpg" cycleIndex={0} />);
  const layers = document.querySelectorAll('.landing-art-image-layer');
  expect(layers).toHaveLength(2);
  expect(layers[0]).toHaveAttribute('src', '/landing/art/grid/2326.jpg');
  expect(layers[1]).toHaveAttribute('src', '/landing/art/grid/2326.jpg');
  expect(layers[0]).toHaveClass('is-active');
});