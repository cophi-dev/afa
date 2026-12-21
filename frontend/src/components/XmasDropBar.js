import React from 'react';
import { LOCAL_OVERLAY_IDS } from '../utils/localOverlays';
import { assetLabel } from '../utils/assetLabels';

export default function XmasDropBar({
  hatAsset,
  secondAsset,
  handAsset,
  extraAsset,
  onToggleCap,
  onToggleJacket,
  onToggleCandle,
  onToggleSnow,
  onFullSet,
  disabled,
}) {
  const capOn = hatAsset === LOCAL_OVERLAY_IDS.HAT;
  const jacketOn = secondAsset === LOCAL_OVERLAY_IDS.OUTFIT;
  const candleOn = handAsset === 'candle';
  const snowOn = extraAsset === 'snow';
  const fullOn = capOn && jacketOn && candleOn && snowOn;

  const capLabel = assetLabel('hat', LOCAL_OVERLAY_IDS.HAT) || 'Xmas Cap';
  const jacketLabel = assetLabel('outfit', LOCAL_OVERLAY_IDS.OUTFIT) || 'Xmas Jacket';
  const candleLabel = assetLabel('hand', 'candle') || 'Candle';
  const snowLabel = assetLabel('extra', 'snow') || 'Snow';

  return (
    <div className="xmas-drop-bar" aria-label="Xmas drop quick styles">
      <span className="xmas-drop-bar-label">
        <span className="xmas-drop-bar-badge" aria-hidden="true">Holiday</span>
        Xmas drop
      </span>
      <button
        type="button"
        className={`xmas-drop-pill ${capOn ? 'is-on' : ''}`}
        onClick={onToggleCap}
        disabled={disabled}
        aria-pressed={capOn}
      >
        {capLabel}
      </button>
      <button
        type="button"
        className={`xmas-drop-pill ${jacketOn ? 'is-on' : ''}`}
        onClick={onToggleJacket}
        disabled={disabled}
        aria-pressed={jacketOn}
      >
        {jacketLabel}
      </button>
      <button
        type="button"
        className={`xmas-drop-pill ${candleOn ? 'is-on' : ''}`}
        onClick={onToggleCandle}
        disabled={disabled}
        aria-pressed={candleOn}
      >
        {candleLabel}
      </button>
      <button
        type="button"
        className={`xmas-drop-pill ${snowOn ? 'is-on' : ''}`}
        onClick={onToggleSnow}
        disabled={disabled}
        aria-pressed={snowOn}
      >
        {snowLabel}
      </button>
      <button
        type="button"
        className={`xmas-drop-pill xmas-drop-pill--set ${fullOn ? 'is-on' : ''}`}
        onClick={onFullSet}
        disabled={disabled}
        aria-pressed={fullOn}
      >
        Full Xmas set
      </button>
    </div>
  );
}