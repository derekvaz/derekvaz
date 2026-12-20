/** Guestpass mark (Figma 289:55), exported from the file as SVG; `dark` is the same mark in Neutral/95 for light grounds. */
export function LogoMark({ height = 82, tone = 'light' }: { height?: number; tone?: 'light' | 'dark' }) {
  const file = tone === 'dark' ? 'logo-mark-dark.svg' : 'logo-mark.svg';
  return <img src={`${import.meta.env.BASE_URL}assets/${file}`} alt="" width={(48 / 82.15) * height} height={height} aria-hidden />;
}

export function Wordmark() {
  return (
    <span style={{ fontWeight: 700, fontSize: '1rem', textTransform: 'uppercase', letterSpacing: 0 }}>guestpass</span>
  );
}
