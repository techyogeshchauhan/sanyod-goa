import { useId } from 'react';

/**
 * The line-drawn lotus that opens behind the sage (home page, admin login) and lies under the ring of videos. Sankhya counts twenty-five
 * principles: the witness, who sits in the middle, and the twenty-four of nature, one petal each.
 */
export function SunriseLotus({ className = 'sunrise-lotus' }: { className?: string }) {
  const petal = useId() + '-petal';
  return (
    <svg className={className} viewBox="-250 -250 500 500" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth=".85">
      <defs>
        <g id={petal}>
          <path d="M0 -120 Q-54 -169 0 -245 Q54 -169 0 -120Z M0 -142 Q-31 -181 0 -224 Q31 -181 0 -142Z" />
          <path d="M0 -147V-205" />
          <circle cy="-212" r="2" fill="currentColor" />
        </g>
      </defs>
      <circle r="231" strokeDasharray="1 5" strokeWidth="2" />
      <circle r="192" />
      <circle r="188" />
      {Array.from({ length: 24 }, (_, i) => (
        <use key={i} href={`#${petal}`} transform={`rotate(${i * 15})`} />
      ))}
    </svg>
  );
}
