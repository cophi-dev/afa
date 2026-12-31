import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import SilvesterDropBar from './SilvesterDropBar';
import { LOCAL_OVERLAY_IDS } from '../utils/localOverlays';

describe('SilvesterDropBar', () => {
  it('toggles balloon and confetti pills', () => {
    const onToggleBalloon = jest.fn();
    const onToggleConfetti = jest.fn();
    render(
      <SilvesterDropBar
        handAsset=""
        extraAsset=""
        onToggleBalloon={onToggleBalloon}
        onToggleConfetti={onToggleConfetti}
        onFullSet={jest.fn()}
        disabled={false}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /2027 balloon/i }));
    fireEvent.click(screen.getByRole('button', { name: /silvester confetti/i }));
    expect(onToggleBalloon).toHaveBeenCalled();
    expect(onToggleConfetti).toHaveBeenCalled();
  });

  it('reflects active state on pills', () => {
    render(
      <SilvesterDropBar
        handAsset={LOCAL_OVERLAY_IDS.HAND_BALLOON}
        extraAsset={LOCAL_OVERLAY_IDS.BG_CONFETTI}
        onToggleBalloon={jest.fn()}
        onToggleConfetti={jest.fn()}
        onFullSet={jest.fn()}
        disabled={false}
      />,
    );
    expect(screen.getByRole('button', { name: /2027 balloon/i })).toHaveClass('is-on');
    expect(screen.getByRole('button', { name: /full silvester set/i })).toHaveClass('is-on');
  });
});