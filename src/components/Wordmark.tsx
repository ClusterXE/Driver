// Логотип: собственные наклонные буквы, «E» из трёх полос скорости,
// а сквозь всё слово проходит дорога с прерывистой разметкой и шашечный финиш.

const D = "M0 0H50L76 26V74L50 100H0Z M23 22V78H41L52 67V33L41 22Z";
const R = "M0 0H56L74 18V46L60 60L78 100H52L37 64H23V100H0Z M23 22V43H45L51 37V28L45 22Z";
const I = "M0 0H24V100H0Z";
const V = "M0 0H26L40 66L54 0H80L54 100H26Z";
const E = "M0 0H68L60 22H0Z M0 39H56L48 61H0Z M0 78H68L60 100H0Z";
const LETTERS: [string, number][] = [[D, 0], [R, 85], [I, 170], [V, 202], [E, 290], [R, 366]];

export default function Wordmark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="-70 -8 590 140" className={className} role="img" aria-label="DRIVER">
      <defs>
        <mask id="wm-road">
          <rect x="-100" y="-20" width="700" height="180" fill="#fff" />
          <rect x="-100" y="47" width="700" height="11" fill="#000" />
        </mask>
      </defs>
      <g transform="translate(26 0) skewX(-14)">
        <g mask="url(#wm-road)" fill="#fff">
          {LETTERS.map(([d, x], i) => <path key={i} d={d} transform={`translate(${x} 0)`} fillRule="evenodd" />)}
        </g>
        {/* разметка убегает из-за левого края сквозь всё слово */}
        <path d="M-84 52.5H446" stroke="#e11d48" strokeWidth="5" strokeDasharray="30 13" />
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) =>
          [0, 1].map((j) => <rect key={`${i}-${j}`} x={i * 11 + 356} y={110 + j * 8} width="11" height="8" fill={(i + j) % 2 ? "#fff" : "#e11d48"} />),
        )}
        <path d="M0 114H346" stroke="#fff" strokeWidth="3" />
      </g>
      <text x="4" y="130" fill="#fff" fontSize="13" fontWeight="800" fontStyle="italic" letterSpacing="12">TAXI · TYCOON</text>
    </svg>
  );
}
