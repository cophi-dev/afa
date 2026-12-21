import React from 'react';
import { LOCAL_OVERLAY_IDS } from '../utils/localOverlays';
import { assetLabel } from '../utils/assetLabels';

export default function XmasDropBar({
  hatAsset,
  secondAsset,
  onToggleCap,
  onToggleJacket,
  onFullSet,
  disabled,
}) {
  const capOn = hatAsset === LOCAL_OVERLAY_IDS.HAT;
  const jacketOn = secondAsset === LOCAL_OVERLAY_IDS.OUTFIT;
  const capLabel = assetLabel('hat', LOCAL_OVERLAY_IDS.HAT) || 'Xmas Cap';
  const jacketLabel = assetLabel('outfit', LOCAL_OVERLAY_IDS.OUTFIT) || 'Xmas Jacket';

  return (
    <div className="xmas-drop-bar" aria-label="Xmas drop quick styles">
      <span className="xmas-drop-bar-label">Xmas drop</span>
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
        className={`xmas-drop-pill xmas-drop-pill--set ${capOn && jacketOn ? 'is-on' : ''}`}
        onClick={onFullSet}
        disabled={disabled}
        aria-pressed={capOn && jacketOn}
      >
        Full Xmas set
      </button>
    </div>
  );
}