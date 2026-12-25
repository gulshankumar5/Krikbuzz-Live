import React from 'react';
import { ballKind, ballSymbol } from '../lib/format.js';

export function BallMark({ ball, size = 'md' }) {
  const kind = ballKind(ball);
  const symbol = ballSymbol(ball);
  return (
    <span
      role="img"
      aria-label={`Ball ${ball.label}: ${symbol}`}
      className={`ball-mark num ${kind} ${size === 'sm' ? 'sm' : ''}`}
    >
      {symbol}
    </span>
  );
}
