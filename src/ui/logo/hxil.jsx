/* eslint-disable @next/next/no-img-element */
import { cn } from '../cn';

/** The Human-X Interactions Lab's logo, drawn in cream for the footer's dark ground. */
export default function HXIL({ height = 32, className }) {
  return (
    <img
      src="/images/logo/hxil.png"
      alt="Human-X Interactions Lab"
      style={{ height: `${height}px`, width: 'auto', objectFit: 'contain' }}
      className={cn(className)}
    />
  );
}
