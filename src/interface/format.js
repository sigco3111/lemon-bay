// Short scale. Index n starts at 10^(3n + 3), with zero reserved for plain dollars.
// Leading spaces in tens, hundreds and ones leave the zero prefix empty.
const simple = 'n m b tr quadr quint sext sept oct non'.split(' ');
const ones = ' un duo tre quattuor quin sex sept octo novem'.split(' ');
const tens = ' deci viginti triginta quadraginta quinquaginta sexaginta septuaginta octoginta nonaginta'.split(' ');
const hundreds = ' centi ducenti trecenti quadringenti quingenti sescenti septingenti octingenti nongenti'.split(' ');

const short = 'Ni M B T Qa Qi Sx Sp Oc No'.split(' ');
const shortOnes = ['', 'U', 'D', ...short.slice(3)];
const shortTens = ' Dc Vg Tg Qag Qg Sxg Spg Og Ng'.split(' ');
const shortHundreds = ' Ce DuC TrC QaC QiC SxC SpC OcC NoC'.split(' ');

function stem(group, compact) {
  if (group < 10) return (compact ? short : simple)[group];
  const u = group % 10, t = Math.floor(group / 10) % 10, h = Math.floor(group / 100);
  if (compact) return shortOnes[u] + shortTens[t] + shortHundreds[h];
  let prefix = ones[u];
  if (prefix === 'sept' && t >= 1 && t <= 3) prefix = 'septen';
  // Tresvigintillion and trescentillion. Trecentillion alone denotes index 300.
  if (group % 100 === 23 || group === 103) prefix = 'tres';
  return (prefix + tens[t] + hundreds[h]).slice(0, -1);
}

const koreanScale = { 1: '백만', 2: '십억', 3: '조' };
function unit(index, compact) {
  if (!compact && koreanScale[index]) return koreanScale[index];
  // Beyond 999, join groups of three digits using the Conway–Wechsler convention.
  // Distinct compact labels keep huge costs unambiguous even on small buttons.
  let name = stem(index % 1000, compact) + (compact ? '' : 'illion');
  while (index >= 1000) {
    index = Math.floor(index / 1000);
    name = stem(index % 1000, compact) + (compact ? '·' : 'illi') + name;
  }
  return compact ? name : name[0].toUpperCase() + name.slice(1);
}

export const denomination = index => Number.isSafeInteger(index) && index > 0 ? unit(index, false) : '';

// The HUD needs at most six leading digits. Use a common shift to
// bound floor(n / 10^skip) between head/(top+1) and head/top. Only
// ambiguous boundaries require a full division. Keep no giant powers.
let shift = 0n, top, skip, lower = 0n, upper = 0n;
function leading(n) {
  let head = n >> shift;
  if (head < lower || head >= upper) {
    // Choose a divisor well below the six digits on display, so nearby
    // amounts and the next several thousandfold jumps share this scale.
    const width = n.toString(16).length;
    skip = Math.floor((width - 1) * Math.log10(16)) - 15;
    shift = BigInt(4 * (width - 40));
    top = 10n ** BigInt(skip) >> shift;
    lower = top * 1000000n;
    upper = top * 10n ** 24n;
    head = n >> shift;
  }
  const q = head / top;
  return String(q === head / (top + 1n) ? q : n / 10n ** BigInt(skip));
}

function parts(n, compact) {
  let value = '$';
  if (n < 0 || Object.is(n, -0)) {
    value += '-';
    n = -n;
  }
  if (n < 1e6) {
    const rounded = Math.min(999999.9, Math.round(Number(n) * 10) / 10);
    if (rounded < 1000) value += rounded;
    else {
      const plain = String(rounded);
      const split = rounded >= 100000 ? 3 : rounded >= 10000 ? 2 : 1;
      value += plain.slice(0, split) + ',' + plain.slice(split);
    }
    return compact ? value : { value, name: '', index: 0 };
  }

  // Truncate, never round into a milestone before it has been earned.
  const large = typeof n === 'bigint' && n >= 2 ** 512;
  let digits = large ? leading(n) : typeof n === 'bigint' ? String(n) : String(Math.trunc(n));
  let exponent = (large ? skip : 0) + digits.length - 1;
  if (digits.includes('e')) {
    const [mantissa, power] = digits.split('e');
    exponent = Number(power);
    digits = mantissa.replace('.', '').padEnd(6, '0');
  }
  const index = Math.floor(exponent / 3) - 1;
  const point = (exponent % 3) + 1;
  value += digits.slice(0, point) + '.' + digits.slice(point, point + 3);
  const name = unit(index, compact);
  return compact ? value + name : { value, name, index };
}

export const moneyParts = (value) => parts(value, false);
export const compactCash = (value) => parts(value, true);
export const fullCash = ({ value, name }) => name ? value + ' ' + name : value;
export const cash = (input) => fullCash(moneyParts(input));
export function rateText(rate) {
  if (typeof rate === 'number' && Math.abs(rate) < 10) return '$' + Math.round(rate * 100) / 100 + '/s';
  return cash(rate) + '/s';
}
export const smallRate = (rate) => rate >= 1e6 ? compactCash(rate) + '/s' : rateText(rate);
export function signedRate(delta) {
  return delta < 0 ? '−' + smallRate(-delta) : '+' + smallRate(delta);
}
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const escape = (text) =>
  typeof text === 'string' && !/[&<>"]/.test(text) ? text : text.replaceAll(/[&<>"]/g, c => entities[c]);

// Render a row per item without allocating intermediate arrays of markup.
export function htmlList(items, render) {
  let html = '', index = 0;
  for (const item of items) html += render(item, index++);
  return html;
}

export function write(el, value, key = 'textContent') {
  if (el[key] === value) return false;
  el[key] = value;
  return true;
}
