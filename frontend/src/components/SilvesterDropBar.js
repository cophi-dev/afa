import React from 'react';
import { LOCAL_OVERLAY_IDS } from '../utils/localOverlays';
import { assetLabel } from '../utils/assetLabels';

export default function SilvesterDropBar({
  handAsset,
  extraAsset,
  onToggleBalloon,
  onToggleConfetti,
  onFullSet,
  disabled,
}) {
  const balloonOn = handAsset === LOCAL_OVERLAY_IDS.HAND_BALLOON;
  const confettiOn = extraAsset === LOCAL_OVERLAY_IDS.BG_CONFETTI;
  const fullOn = balloonOn && confettiOn;

  const balloonLabel = assetLabel('hand', LOCAL_OVERLAY_IDS.HAND_BALLOON) || '2027 Balloon';
  const confettiLabel = assetLabel('extra', LOCAL_OVERLAY_IDS.BG_CONFETTI) || 'Silvester Confetti';

  return (
    <div className="seasonal-drop-bar" aria-label="Silvester 2027 quick styles">
      <span className="seasonal-drop-bar-label">
        <span className="seasonal-drop-bar-badge" aria-hidden="true">2027</span>
        Silvester
      </span>
      <button
        type="button"
        className={`seasonal-drop-pill ${balloonOn ? 'is-on' : ''}`}
        onClick={onToggleBalloon}
        disabled={disabled}
        aria-pressed={balloonOn}
      >
        {balloonLabel}
      </button>
      <button
        type="button"
        className={`seasonal-drop-pill ${confettiOn ? 'is-on' : ''}`}
        onClick={onToggleConfetti}
        disabled={disabled}
        aria-pressed={confettiOn}
      >
        {confettiLabel}
      </button>
      <button
        type="button"
        className={`seasonal-drop-pill seasonal-drop-pill--set ${fullOn ? 'is-on' : ''}`}
        onClick={onFullSet}
        disabled={disabled}
        aria-pressed={fullOn}
      >
        Full Silvester set
      </button>
    </div>
  );
}