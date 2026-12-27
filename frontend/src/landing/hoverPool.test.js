import fs from 'fs';
import path from 'path';
import { GALLERY_CYCLE_POOL, VERIFIED_HOVER_IDS, hoverSrcForId } from './hoverPool';

const publicRoot = path.join(__dirname, '../../public');

test('every gallery pool image exists under public/landing', () => {
  const missing = VERIFIED_HOVER_IDS.filter(
    (id) => !fs.existsSync(path.join(publicRoot, 'landing/art/hover', `${id}.jpg`)),
  );
  expect(missing).toEqual([]);
  expect(GALLERY_CYCLE_POOL.every((src) => src.startsWith('/landing/art/hover/'))).toBe(true);
  expect(GALLERY_CYCLE_POOL).toHaveLength(VERIFIED_HOVER_IDS.length);
  VERIFIED_HOVER_IDS.forEach((id) => {
    expect(hoverSrcForId(id)).toBe(`/landing/art/hover/${id}.jpg`);
  });
});