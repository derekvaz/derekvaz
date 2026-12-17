import { icons, type IconName } from './icons.generated';

interface IconProps {
  name: IconName;
  size?: number;
  label?: string;
  className?: string;
}

/** Inline SVG icon from the bundled Iconify sets. Decorative unless a label is given. */
export function Icon({ name, size = 24, label, className }: IconProps) {
  const i = icons[name];
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${i.width} ${i.height}`}
      fill="currentColor"
      className={className}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      dangerouslySetInnerHTML={{ __html: i.body }}
    />
  );
}
