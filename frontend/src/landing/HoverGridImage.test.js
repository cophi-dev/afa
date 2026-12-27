import React from 'react';
import { render } from '@testing-library/react';
import HoverGridImage from './HoverGridImage';

jest.mock('./galleryImagePreload', () => ({
  preloadGalleryImage: jest.fn(() => Promise.resolve(true)),
  isImageDecoded: jest.fn(() => true),
  pickGallerySrc: jest.fn(() => '/landing/art/hover/675.jpg'),
}));

jest.useFakeTimers();

test('renders base and overlay layers for crossfade cycling', () => {
  render(<HoverGridImage defaultSrc="/landing/art/grid/2326.jpg" cycleIndex={0} />);
  expect(document.querySelector('.landing-art-image-layer--base')).toHaveAttribute(
    'src',
    '/landing/art/grid/2326.jpg',
  );
});