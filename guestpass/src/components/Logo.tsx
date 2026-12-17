/** Guestpass mark (Figma 289:55), exported from the file as SVG. */
export function LogoMark({ height = 82 }: { height?: number }) {
  return <img src={`${import.meta.env.BASE_URL}assets/logo-mark.svg`} alt="" width={(48 / 82.15) * height} height={height} aria-hidden />;
}

export function Wordmark() {
  return (
    <span style={{ fontWeight: 700, fontSize: '1rem', textTransform: 'uppercase', letterSpacing: 0 }}>guestpass</span>
  );
}
