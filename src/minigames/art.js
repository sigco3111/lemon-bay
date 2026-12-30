// Small vector stamps shared by the fruit board, shop crates and pizza orders.
export const goods = [
  '레몬',
  '딸기',
  '포도',
  '배',
  '당근',
  '빵',
  '페퍼로니',
  '바질',
  '버섯',
  '올리브',
];
const leaf = '<path fill="#75c332" d="M31 17Q14 15 14 3Q30 0 31 17Z"/>';
const stamps = [
  `${leaf}
  <path fill="#ffcd13" d="M10 42C3 24 25 7 43 13c9-7 15-1 11 8 9 22-17 37-33 32-6 10-16 1-11-11Z"/>
  <path stroke="none" fill="#f89908" d="M16 46Q43 51 54 28 51 55 20 51Z"/>
  <path stroke="#fff8af" stroke-width="5" d="M17 33q3-11 14-13"/>`,
  `<path fill="#ff4e46" d="M33 14C-7 7 8 43 27 57q5 4 10 0C55 45 73 8 33 14Z"/>
  <path stroke="none" fill="#d7303b" d="M15 39Q39 51 55 22q0 15-19 33-6 6-21-16"/>
  <path fill="#86ce2c" d="M29 13Q23 8 17 9l7 7-11 5 14 1 5 8 6-9h13l-10-6 5-7-11 4-4-8Z"/>
  <path stroke="#ffebb1" d="M18 29v1m7 5v1m7 7v1m7-10v1m7-7v1"/>`,
  `${leaf}<path d="M29 23Q31 5 44 5"/>
  ${[
    [31, 50],
    [22, 36],
    [41, 36],
    [16, 23],
    [48, 22],
    [32, 21],
  ]
    .map(
      ([x, y]) =>
        `<circle fill="#a264e3" cx="${x}" cy="${y}" r="10"/><circle stroke="none" fill="#e5b4ff" cx="${x - 3}" cy="${y - 3}" r="3"/>`,
    )
    .join('')}`,
  `${leaf}<path d="m32 17 5-13" stroke-width="5"/>
  <path fill="#afd52b" d="M22 21c2-13 19-12 20 0 2 11 15 12 10 26-6 18-39 14-41-4-1-10 9-14 11-22Z"/>
  <path stroke="#f5ff92" stroke-width="6" d="M20 44q-1-4 4-8"/>`,
  `<path fill="#67c238" d="M38 24Q28 3 36 4q4-1 6 8 8-12 12-7 3 4-5 10 18-6 11 5-2 4-22 4Z"/>
  <path fill="#ff8921" d="M7 54Q18 4 40 18q28 19-29 41-5 0-4-5Z"/><path d="m19 28 8 6M16 41l4 3m11 3-5-5" stroke="#bd501c"/>`,
  `<path fill="#efa448" d="M7 47Q16 16 44 8c15-4 16 8 11 18Q44 49 16 57 4 59 7 47Z"/>
  <path stroke="#fff0ab" stroke-width="7" d="m18 30 8 12m2-23 9 13m2-20 7 9"/>`,
  `<circle fill="#e44826" cx="32" cy="32" r="26"/>
  <path stroke="#ff9162" stroke-width="7" d="m16 28 3-6m16-6 4 1M26 40l6-6m14 2-3 6m-8 5v0"/>`,
  `<path fill="#6dbb31" d="M11 52Q-1 14 56 5q5 57-45 47Z"/><path d="M6 58 43 20M20 43l1-14m-1 14 19-1" stroke="#386d2e"/>`,
  `<path fill="#fff2cd" d="M26 24q3 18-5 26-3 9 12 9 17-1 10-10l-5-23Z"/>
  <path fill="#d59052" d="M6 31C4-2 59-3 58 31q0 9-14 5-12-6-24 0Q6 40 6 31Z"/>
  <path d="M15 25q3-9 11-9" stroke="#ffdaa4" stroke-width="5"/>`,
  `<g fill="#32303c" stroke="#201d26" fill-rule="evenodd">
    <path d="M32 5a17 17 0 1 0 .1 0M32 16a6 6 0 1 1-.1 0"/>
    <path d="M21 26a16 16 0 1 0 .1 0M21 36a6 6 0 1 1-.1 0"/>
    <path d="M45 27a16 16 0 1 0 .1 0M45 37a6 6 0 1 1-.1 0"/>
    <path fill="none" stroke="#a2a3b2" stroke-width="4" d="M21 19q1-7 9-9M10 41q1-7 9-9M34 42q1-7 9-9"/>
  </g>`,
];
export function pantry(from, until) {
  return `<svg class="sr" aria-hidden="true"><defs>${stamps
    .slice(from, until)
    .map(
      (shape, i) =>
        `<g id="food-${from + i}" fill="none" stroke="#542e24" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${shape}</g>`,
    )
    .join('')}</defs></svg>`;
}
export function food(id) {
  return `<svg class="snack" aria-hidden="true" viewBox="0 0 64 64"><use href="#food-${id}"/></svg>`;
}

export function house(color) {
  return `<svg class="cottage" aria-hidden="true" viewBox="0 0 110 158" stroke="#4e3130" stroke-width="3.4" stroke-linejoin="round">
    <ellipse cx="55" cy="145" rx="52" ry="8" fill="#496531" opacity=".4" stroke="none"/>
    <path d="M54 64V11" stroke-width="5"/>
    <circle cx="54" cy="9" r="5" fill="#ffce43"/>
    <g class="mail-flag">
      <path d="M54 13q10-6 22-1t25 0l-6 13 6 15q-14 5-25 0t-22 0Z" fill="#f3352d"/>
      <path stroke="white" fill="white" d="M68 20h13v10H68Z"/><path stroke="#f3352d" stroke-width="2" fill="none" d="m66 19 9 7 8-7"/>
    </g>
    <g class="no-mail">
      <path fill="#2354b8" d="M54 13h46L87 26l13 14H54Z"/>
      <path stroke="white" stroke-width="5" d="m66 20 13 13m0-13L66 33"/>
    </g>
    <path fill="#ffdf99" d="M13 87 55 52l42 36v56H13Z"/>
    <path fill="#dc9e52" d="M10 135h90v10H10Z"/>
    <path fill="#fff4c6" d="M76 78V57h13v28Z"/>
    <path fill="${color}" d="M3 91 49 49q6-5 12 0l46 42-7 9-45-38-45 38Z"/>
    <path stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".54" d="m17 84 37-33"/>
    <circle fill="#69cde2" cx="55" cy="86" r="8"/>
    <path fill="#a76235" d="M26 145v-34q14-15 28 0v34Z"/>
    <circle cx="46" cy="126" r="3" fill="#ffd535" stroke="none"/>
    <path fill="#8dddff" d="M65 104h20v20H65Z"/>
    <path d="M75 104v20m-10-10h20"/>
  </svg>`;
}

export const mug = `<svg class="pouring" aria-hidden="true" viewBox="0 0 360 240" stroke="#452a25" stroke-width="4" stroke-linejoin="round">
  <defs>
    <clipPath id="inside-mug"><rect x="7" y="6" width="116" height="113" rx="11"/></clipPath>
    <linearGradient id="espresso" x2="0" y2="1">
      <stop stop-color="#b65a23"/><stop offset=".6" stop-color="#673019"/><stop offset="1" stop-color="#512118"/>
    </linearGradient>
  </defs>
  <path fill="#d5f2ee" d="M212 78h40q22 0 22 29v14q0 27-22 27h-40v-17h38q7 0 7-12v-16q0-8-8-8h-37Z"/>
  <ellipse cx="181" cy="181" rx="98" ry="8" fill="#46252355" stroke="none"/>
  <g transform="translate(106 52)">
    <rect width="130" height="127" rx="18" fill="#e0f7f78a"/>
    <path class="stream" d="M65-25V118" stroke="#a84e20" stroke-width="9"/>
    <g clip-path="url(#inside-mug)">
      <g class="coffee-fill" stroke="none" transform="translate(0 118)">
        <rect x="7" width="116" height="114" fill="url(#espresso)"/>
        <path d="M7 0H123V6Q97 9 81 6T42 7 7 6Z" fill="#f5bd70"/>
      </g>
    </g>
    <path d="M18 16v80" stroke="white" opacity=".55" stroke-linecap="round" stroke-width="9"/>
    <path d="M110 19h10m-6 11h6m-10 11h10m-6 11h6m-10 11h10m-6 11h6m-10 11h10m-6 11h6m-10 11h10" stroke="white" opacity=".78" stroke-width="2"/>
    <g class="goal-band" stroke="#064f3a" stroke-width="2">
      <path fill="#79f76e80" d="M0-12.1H130V12.1H0Z"/>
      <path stroke-dasharray="4 5" opacity=".6" d="M5 0H125"/>
      <path fill="#73fb6a" d="M-20-13-3 0l-17 13Zm170 0L133 0l17 13Z"/>
    </g>
    <path class="surface" d="M5 0H125" stroke="#fff8cf" stroke-width="3" stroke-linecap="round"/>
  </g>
  <path fill="#7c3e2b" d="M125-8h92v27h-92Z"/><path fill="#b7d3d4" d="M153 19h36v10h-36Z"/>
  <path fill="#e4994b" d="M112-6h118v17H112Z"/>
</svg>`;
