import { AD_SIZES } from "@/lib/print";

/** A small newspaper page with the ad's share of it filled in: 10 ad columns by 200 agate lines, 11 × 15 in. */
export function SizePicture({ size }: { size: string }) {
  const [w, h] = AD_SIZES[size]?.[0] ?? [0, 0];
  return (
    <svg viewBox="0 0 110 150" className="h-24 w-auto shrink-0" aria-hidden="true" data-size={size}>
      <rect x="0.5" y="0.5" width="109" height="149" rx="2" fill="#fff" stroke="#9a978f" />
      {Array.from({ length: 17 }, (_, k) => (
        <line key={k} x1="6" x2="104" y1={10 + k * 8} y2={10 + k * 8} stroke="#dedbd2" strokeWidth="2" />
      ))}
      <rect x="5" y={145 - h * 0.7} width={w * 10} height={h * 0.7} fill="#1f3a2e" />
    </svg>
  );
}
