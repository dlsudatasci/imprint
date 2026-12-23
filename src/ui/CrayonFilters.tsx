import React from 'react';

/**
 * The SVG filters behind the hand-drawn look. `cr-rough` makes lines uneven. `cr-b1` to
 * `cr-b3` are the same with different noise, and the `crayon-boil` keyframes step between
 * them so outlines wobble. Mount once per page. They work on a <canvas> too.
 */
export default function CrayonFilters() {
  const boil = (id: string, seed: number) => (
    <filter id={id} x="-30%" y="-30%" width="160%" height="160%" colorInterpolationFilters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.11" numOctaves={2} seed={seed} result="n" />
      <feDisplacementMap in="SourceGraphic" in2="n" scale="4" xChannelSelector="R" yChannelSelector="G" />
    </filter>
  );
  return (
    <svg aria-hidden="true" width="0" height="0" style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }}>
      <filter id="cr-rough" x="-6%" y="-6%" width="112%" height="112%" colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.075 0.095" numOctaves={2} seed={5} result="n" />
        <feDisplacementMap in="SourceGraphic" in2="n" scale="2.6" xChannelSelector="R" yChannelSelector="G" />
      </filter>
      {boil('cr-b1', 3)}
      {boil('cr-b2', 12)}
      {boil('cr-b3', 21)}
    </svg>
  );
}
