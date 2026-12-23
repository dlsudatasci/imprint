import Image from 'next/image';
import { cn } from '../cn';

/**
 * The Imprint logo with an optional label. Asked for at twice its height, so it stays
 * sharp on phones with dense screens.
 */
export default function Logo({ subTitle, height = 40, src = '/images/logo/imprint.png' }) {
  const isWordmark = subTitle === 'Imprint';

  return (
    <div className="flex items-center gap-2">
      <Image
        src={src}
        alt="Imprint"
        width={height * 2}
        height={height * 2}
        loading="eager"
        style={{ height: `${height}px` }}
        className="object-contain w-auto"
      />
      {subTitle && (
        <span
          className={cn(
            'leading-none',
            isWordmark
              ? 'font-display text-xl font-bold text-ink tracking-tight'
              : 'text-sm font-medium text-muted italic',
          )}
        >
          {subTitle}
        </span>
      )}
    </div>
  );
}
