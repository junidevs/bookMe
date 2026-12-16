/** Seven vertical strokes laid out as a wave, like the slatted wall of the salon. */
export function Logo() {
  const heights = [10, 16, 22, 24, 20, 14, 10];
  return (
    <svg className="logo" viewBox="0 0 28 28" width="28" height="28" aria-hidden="true">
      {heights.map((h, i) => (
        <rect key={i} x={1.5 + i * 3.8} y={14 - h / 2} width="2.2" height={h} rx="1.1" />
      ))}
    </svg>
  );
}
