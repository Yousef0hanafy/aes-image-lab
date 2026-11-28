/** Bar chart of how often each byte value (0–255) occurs. Flat means "looks random". */
export function Histogram({ counts, colorClass }: { counts: number[]; colorClass: string }) {
  // Square-root scale: one huge spike (a white background) would otherwise hide everything else.
  const heights = counts.map(Math.sqrt);
  const tallest = Math.max(...heights, 1);
  const bars = heights.map((height, value) => `M${value} 40V${(40 - (height / tallest) * 40).toFixed(1)}`).join('');

  return (
    <svg
      viewBox="0 0 256 40"
      preserveAspectRatio="none"
      className={`h-10 w-full ${colorClass}`}
      role="img"
      aria-label="Byte value histogram"
    >
      <path d={bars} stroke="currentColor" strokeWidth="1" fill="none" />
    </svg>
  );
}
