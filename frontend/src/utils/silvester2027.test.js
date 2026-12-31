import {
  SILVESTER_2027_ENABLED,
  SILVESTER_SPOTLIGHT_EXTRAS,
  SILVESTER_SPOTLIGHT_HANDS,
} from './silvester2027';
import { LOCAL_OVERLAY_IDS } from './localOverlays';

describe('silvester2027', () => {
  it('enables the Silvester drop', () => {
    expect(SILVESTER_2027_ENABLED).toBe(true);
  });

  it('spotlights Silvester hand and extra in the pickers', () => {
    expect(SILVESTER_SPOTLIGHT_HANDS).toEqual([LOCAL_OVERLAY_IDS.HAND_BALLOON]);
    expect(SILVESTER_SPOTLIGHT_EXTRAS).toEqual([LOCAL_OVERLAY_IDS.BG_CONFETTI]);
  });
});