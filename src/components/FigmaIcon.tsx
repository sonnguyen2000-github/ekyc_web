import { publicAsset } from '../utils/publicAsset';

interface FigmaIconProps {
  src: string;
  className?: string;
}

/**
 * Renders any exported Figma SVG using CSS mask-image so Tailwind `text-*` colors
 * tint the icon cleanly on dark backgrounds.
 */
export function FigmaIcon({ src, className = 'h-7 w-7' }: FigmaIconProps) {
  const resolvedSrc = src.startsWith('/') ? publicAsset(src) : src;
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 bg-current ${className}`}
      style={{
        maskImage: `url(${resolvedSrc})`,
        WebkitMaskImage: `url(${resolvedSrc})`,
        maskRepeat: 'no-repeat',
        WebkitMaskRepeat: 'no-repeat',
        maskPosition: 'center',
        WebkitMaskPosition: 'center',
        maskSize: 'contain',
        WebkitMaskSize: 'contain',
      }}
    />
  );
}
