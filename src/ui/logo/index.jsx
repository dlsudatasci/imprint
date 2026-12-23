import Image from 'next/image';
import { cn } from '../cn';

/**
 * The Imprint wordmark: the glyph plus an optional text label.
 *
 * next/image sends the glyph at about the size it is shown, since the file
 * itself is 1563 px wide. It is asked for at twice the shown height, so it
 * stays sharp on phones with very dense screens.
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
