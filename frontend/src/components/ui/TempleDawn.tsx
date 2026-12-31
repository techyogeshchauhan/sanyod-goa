import { useId } from 'react';

/** A decorative riverbank. Keep the landscape separate from the text so either language can wrap. */
export function TempleDawn() {
  const id = useId();
  const sun = id + '-sun';
  const tree = id + '-tree';
  const pavilion = id + '-pavilion';
  return (
    <svg className="temple-dawn" viewBox="0 0 640 310" fill="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={sun} x2="0" y2="1">
          <stop stopColor="#ffbd55" />
          <stop offset="1" stopColor="#ffe2a2" />
        </linearGradient>
        <g id={tree} fill="currentColor">
          <path d="M-1 0v-18h2V0zM0-55l-7 21 3-1-8 15 6-2-10 15Q0-11 16-7L6-22l6 2-8-15 3 1Z" />
        </g>
        <g id={pavilion}>
          <path fill="currentColor" d="M-28 0v-6h4v-35h-6v-4h5q6-6 8-18l4-17 5-12 5-4v-5h6v5l5 4 5 12 4 17q2 12 8 18h5v4h-6v35h4v6Z" />
          <path fill="#ffdb95" d="M-7-6v-17q0-6 7-10 7 4 7 10v17Z" />
          <path stroke="#ffdc9d" strokeOpacity=".72" strokeWidth="1.5" d="M-24-42h48m-43-10h38m-34-11h30m-27-12h24M0-93v40M-15-37v28m30-28v28" />
          <circle cy="-102" r="3" fill="currentColor" />
        </g>
      </defs>

      <g className="dawn-sun">
        <circle cx="284" cy="147" r="82" fill={`url(#${sun})`} />
        <g stroke="#dd943c" strokeWidth="1" opacity=".7">
          <circle cx="284" cy="147" r="89" />
          <circle cx="284" cy="147" r="94" strokeDasharray="1 5" strokeLinecap="round" strokeWidth="2" />
          {Array.from({ length: 36 }, (_, i) => (
            <path key={i} transform={`rotate(${i * 10} 284 147)`} d="M284 48Q269 27 284 8Q299 27 284 48Z" />
          ))}
        </g>
      </g>
      <g stroke="#fffaf0" strokeWidth="5" strokeLinecap="round" opacity=".78" className="dawn-clouds">
        <path d="M90 91h154m-90-8h67m-16 17h69M325 129h96m-77-8h110m-97 16h38" />
      </g>
      <g className="dawn-birds" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M118 50q11-3 19 5 5-12 19-14m-6 26q9-1 14 4 5-8 13-9m-78 11q7-1 11 4 3-6 9-7" />
      </g>

      <path fill="var(--ridge-far)" d="M0 182l73-32 40 6 55-30 17 8 15-5 59 46 38-13 30 6 53-44 13 1 32-32 66 43 33-13 44 13 72-29v144H0Z" />
      <path fill="#fff5dd" opacity=".83" d="M120 152l48-26 17 8 15-5 40 31-40-22-6 13-16-13-4 7-8-11ZM349 151l31-27 13 1 32-32 47 31-39-16-8 13-6-13-21 25-12-2Z" />
      <path fill="var(--ridge-mid)" d="M0 164q64-5 133 17t135 19q71-31 110-30t92-14q75-19 170-6v99H0Z" />
      <path fill="var(--river)" d="M0 219q145 13 293-1t347 10v82H0Z" />
      <path fill="var(--ridge-near)" d="M0 167q70 4 127 38l83 14-210 7ZM322 216l61-12q72-11 133-49t124-25v103Z" />
      <path fill="currentColor" d="M337 221l78-17h225v39l-109-13-126-5Z" />
      <g fill="currentColor">
        <path d="M386 218v-5h14v-5h16v-6h12v-8h145v24Z" />
        <path d="M476 100V60" stroke="currentColor" strokeWidth="2" />
        <path fill="#c45520" d="M477 61q14 5 39 0l-16 11 8 3q-16 6-31 3Z" />
        <use href={`#${pavilion}`} transform="translate(476 199)" />
        <use href={`#${pavilion}`} transform="translate(431 203) scale(.57)" />
        <use href={`#${pavilion}`} transform="translate(520 202) scale(.64)" />
        <path stroke="#fbd399" opacity=".9" d="M405 208h124m-134 6h89m-51-12h79" />
        <use href={`#${tree}`} transform="translate(561 208) scale(1.5)" />
        <use href={`#${tree}`} transform="translate(608 218) scale(2.55)" />
        <use href={`#${tree}`} transform="translate(580 214) scale(1.1)" />
        <use href={`#${tree}`} transform="translate(387 211) scale(.7)" />
        <use href={`#${tree}`} transform="translate(87 218) scale(1.2)" />
        <use href={`#${tree}`} transform="translate(118 219) scale(.86)" />
      </g>
      <g strokeLinecap="round">
        <path className="dawn-ripples" stroke="#ffedba" strokeWidth="4" d="M245 225h89m-109 7h91m-65 7h94m-73 7h32m-70 8h85m-53 8h69m-82 9h52m-19 10h17" />
        <path stroke="var(--ridge-near)" strokeWidth="2" opacity=".55" d="M70 236h74m-22 9h64m-16 16h49m155-28h140m-118 6h94m-53 7h72m-86 7h40m-19 7h35m-86 4h18" />
      </g>
      <path fill="var(--ridge-near)" d="M0 262q49-15 149 14t192 34H0Zm390 48q86-29 142-31t108-27v58Z" />
      <path fill="currentColor" d="M0 275q88-8 200 35H0Zm427 35q62-20 117-24t96-23v47Z" />
    </svg>
  );
}
