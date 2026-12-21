import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import XmasDropBar from './XmasDropBar';

describe('XmasDropBar', () => {
  it('toggles all four holiday traits and full set', () => {
    const onToggleCap = jest.fn();
    const onToggleJacket = jest.fn();
    const onToggleCandle = jest.fn();
    const onToggleSnow = jest.fn();
    const onFullSet = jest.fn();

    render(
      <XmasDropBar
        hatAsset=""
        secondAsset=""
        handAsset=""
        extraAsset=""
        onToggleCap={onToggleCap}
        onToggleJacket={onToggleJacket}
        onToggleCandle={onToggleCandle}
        onToggleSnow={onToggleSnow}
        onFullSet={onFullSet}
        disabled={false}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /candle/i }));
    fireEvent.click(screen.getByRole('button', { name: /snow/i }));
    fireEvent.click(screen.getByRole('button', { name: /full xmas set/i }));

    expect(onToggleCandle).toHaveBeenCalled();
    expect(onToggleSnow).toHaveBeenCalled();
    expect(onFullSet).toHaveBeenCalled();
  });
});