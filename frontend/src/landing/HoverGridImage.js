import React, { useCallback, useState } from 'react';
import { pickHoverImage } from './hoverPool';

export default function HoverGridImage({ defaultSrc, alt = '' }) {
  const [src, setSrc] = useState(defaultSrc);

  const onEnter = useCallback(() => {
    const next = pickHoverImage();
    if (next) setSrc(next);
  }, []);

  const onLeave = useCallback(() => {
    setSrc(defaultSrc);
  }, [defaultSrc]);

  return (
    <div className="landing-art-image" onMouseEnter={onEnter} onMouseLeave={onLeave}>
      <img src={src} alt={alt} loading="lazy" decoding="async" draggable={false} />
    </div>
  );
}