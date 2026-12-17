import type { Sport } from './Move'

const art = {
  walk: (
    <>
      <g fill="#79caae" transform="rotate(-15 17 27)">
        <path d="M9 30C7 18 11 10 19 10S29 24 23 30Z" />
        <path d="M10 35H22V39C22 48 9 47 10 35Z" fill="#ffe5b1" />
      </g>
      <g fill="#ffad64" transform="translate(29 -5) rotate(16 17 27)">
        <path d="M9 30C7 18 11 10 19 10S29 24 23 30Z" />
        <path d="M10 35H22V39C22 48 9 47 10 35Z" fill="#ffe5b1" />
      </g>
    </>
  ),
  run: (
    <>
      <path d="M8 21l9-12q6 10 13 8l8-4 4 9 12 7q4 5-1 11H11Q4 34 8 21Z" fill="#ff9552" />
      <path d="M8 32q17-3 29 2h18q2 6-3 7H10Z" fill="#fff9df" />
      <path d="M39 17l-7 5m11-1-7 5m-9-2-7 6m2-11-9 8" stroke="#fffae0" />
      <path d="M4 15h4M1 9h8" fill="none" />
    </>
  ),
  ball: (
    <g transform="rotate(-25 30 24)">
      <circle cx="30" cy="24" r="20" fill="#ff985c" />
      <path d="M10 24H50M30 4V44M17 9Q31 24 17 39M43 9Q29 24 43 39" fill="none" />
      <path d="M20 15Q22 11 25 10" stroke="#fff6c6" />
    </g>
  ),
  other: (
    <g transform="rotate(-25 30 24)">
      <rect x="3" y="20" width="54" height="8" rx="3" fill="#ffe4a1" />
      <rect x="9" y="9" width="10" height="30" rx="4" fill="#ab9aeb" />
      <rect x="41" y="9" width="10" height="30" rx="4" fill="#ab9aeb" />
      <path d="M13 14v5M45 14v5" stroke="#fff7ce" />
    </g>
  ),
}
export function SportIcon({ kind }: { kind: Sport }) {
  return (
    <svg
      viewBox="0 0 60 48"
      stroke="#304a41"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {art[kind]}
    </svg>
  )
}
