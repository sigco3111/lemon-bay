import { test, equal, deepEqual, ok } from './fixtures.mjs';
import { catalog, shops } from '../src/mechanics/economy.js';
import { cash, compactCash, denomination, escape, moneyParts, rateText } from '../src/interface/format.js';
import { levelBatch, levelLimit, levelPrice, nextMilestone, vaultTerms } from '../src/mechanics/progression.js';

const specs = shops.map(kind => catalog[kind]);
const discounts = [0, 10, 15, 25];

test('each early Vault unlocks five levels and holds eight fees, including the transition to 41', () => {
  const fees = [
    25_647_664n,
    222_152_576n,
    1_924_220_944n,
    16_667_042_336n,
    144_365_075_648n,
    1_250_448_318_624n,
    10_831_019_833_504n,
    273_953_656_755_227n,
  ];
  for (const [i, fee] of fees.entries()) {
    const vault = i + 1;
    const terms = vaultTerms(vault);
    deepEqual(terms, { fee, capacity: 8n * fee, limit: null, maxLevel: vault * 5 });
    ok(terms.capacity < vaultTerms(vault + 1).capacity);
    for (const spec of specs) {
      for (const discount of discounts) equal(levelLimit(spec, vault, discount), terms.maxLevel);
      ok(levelPrice(spec, terms.maxLevel) <= terms.capacity);
      ok(BigInt(spec.hire + spec.price) < terms.capacity);
    }
  }
});

test('all 280 early batches and all per-level discounted prices match the original game', () => {
  for (const spec of specs) {
    for (let level = 1; level <= 40; level++) {
      const batch = spec.batch * level * 2 ** Math.floor(level / 5);
      equal(levelBatch(spec, level), BigInt(batch));
      if (level < 40) equal(nextMilestone(spec, level), 5 * (1 + Math.floor(level / 5)));
      if (level === 1) continue;
      const price = Math.ceil(spec.cost * 1.54 ** (level - 2));
      for (const discount of discounts) {
        equal(levelPrice(spec, level, discount), BigInt(Math.ceil((price * (100 - discount)) / 100)));
      }
    }
  }
});

test('post-40 prices come from base level-40 output, with each Vault fee exactly 64 times its limit', () => {
  const limits = [
    6_488_064_000_000n,
    9_834_066_089_380n,
    14_905_656_887_831n,
    22_592_751_079_606n,
    34_244_207_094_404n,
    51_904_512_000_000n,
  ];
  for (const [i, limit] of limits.entries()) {
    deepEqual(vaultTerms(9 + i), { fee: 64n * limit, capacity: 512n * limit, limit, maxLevel: null });
    equal(levelPrice(catalog.tower, 41 + i), limit);
  }
  equal(levelPrice(catalog.factory, 41), 1_270_390_153_847n);
  equal(levelPrice(catalog.press, 41), 393_216_000n);
  const expected = [
    [64, 60, 56, 52, 48, 44, 41],
    [64, 60, 56, 53, 49, 45, 41],
    [64, 60, 57, 53, 49, 45, 41],
    [65, 60, 57, 53, 49, 45, 41],
  ];
  for (const [i, discount] of discounts.entries()) {
    deepEqual(specs.map(spec => levelLimit(spec, 9, discount)), expected[i]);
  }
});

test('upgrades on either side of every price boundary stay correctly locked, even beyond Number range', () => {
  for (const v of [9, 10, 11, 12, 13, 14, 68, 69, 969, 1000, 10_000, 100_000]) {
    const { limit, capacity, fee } = vaultTerms(v);
    ok(fee < capacity && limit < fee);
    for (const spec of specs) {
      for (const discount of discounts) {
        const level = levelLimit(spec, v, discount);
        equal(levelLimit(spec, v + 1, discount), level + 1);
        ok(levelPrice(spec, level, discount) <= limit);
        ok(levelPrice(spec, level + 1, discount) > limit);
      }
    }
  }
});

test('six, five and four levels between jumps give the projected first milestones and exact long cycles', () => {
  const milestones = [
    [46, 124168n], [46, 1117508n], [45, 5242880n], [45, 39321600n],
    [45, 294912000n], [44, 1513317233n], [44, 11890349686n],
  ];
  for (const [i, spec] of specs.entries()) {
    const [first, payout] = milestones[i];
    const base = levelBatch(spec, 40);
    for (let level = 40; level < first; level++) {
      equal(nextMilestone(spec, level), first);
      equal(levelBatch(spec, level), base * BigInt(level) / 40n);
    }
    equal(nextMilestone(spec, first), first + (first - 40));
    equal(levelBatch(spec, first), payout);
    for (const level of [100, 1_000, 10_000, 100_000]) {
      equal(levelBatch(spec, level), base * 8n ** BigInt((level - 40) / 5));
    }
  }
  ok(levelBatch(catalog.tower, 10_000) > BigInt(Number.MAX_VALUE));
  equal(levelPrice(catalog.tower, 1_001), 6_488_064_000_000n * 8n ** 192n);
});

test('one complete 60-level cycle matches integer bounds for the exact fifth roots', () => {
  for (const spec of specs) {
    const batch = levelBatch(spec, 40);
    const gap = { 3: 6, 4: 5, 5: 4 }[spec.size];
    const denom = BigInt(spec.cycle * 100);
    for (let n = 1; n <= 60; n++) {
      // Payouts round to nearest. Prices round up.
      const since = n % gap;
      const expected = ((2n * batch * BigInt(40 + since)) / 40n) ** 5n * 8n ** BigInt(n - since);
      const actual = 2n * levelBatch(spec, 40 + n);
      ok((actual - 1n) ** 5n <= expected && expected < (actual + 1n) ** 5n);
      ok(actual > 2n * levelBatch(spec, 39 + n));
      for (const discount of discounts) {
        const target = (batch * 115_200n * BigInt(100 - discount)) ** 5n * 8n ** BigInt(n - 1);
        const price = levelPrice(spec, 40 + n, discount);
        ok(((price - 1n) * denom) ** 5n < target && target <= (price * denom) ** 5n);
      }
    }
  }
});

test('ordinary cash keeps the US separators, fractional rates and signed zero', () => {
  const regular = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
  for (const value of [0, 1, 999, 1000, 1250, 9999, 10000, 999999, 999.99, 1234.56, 12.34]) {
    for (const x of [value, -value]) {
      equal(cash(x), '$' + regular.format(x));
      equal(compactCash(x), cash(x));
    }
  }
  deepEqual(moneyParts(1234n), { value: '$1,234', name: '', index: 0 });
  for (const [rate, label] of [
    [1 / 3, '$0.33/s'], [9 / 5, '$1.8/s'], [1076.923, '$1,076.9/s'],
    [9n, '$9/s'], [999999.99, '$999,999.9/s'],
  ]) equal(rateText(rate), label);
});

test('wallet, panel, rate and compact labels agree on the same three visible decimals', () => {
  const samples = [
    [1000000n, 1, '1.000', '백만', 'M'],
    [12123001n, 1, '12.123', '백만', 'M'],
    [123456999n, 1, '123.456', '백만', 'M'],
    [1099999999n, 2, '1.099', '십억', 'B'],
    [51900000000000n, 3, '51.900', '조', 'T'],
    [999999999999999999n, 4, '999.999', 'Quadrillion', 'Qa'],
    [10n ** 180n, 59, '1.000', 'Novemquinquagintillion', 'NoQg'],
    [10n ** 303n, 100, '1.000', 'Centillion', 'Ce'],
  ];
  for (const [x, index, digits, name, short] of samples) {
    deepEqual(moneyParts(x), { value: '$' + digits, name, index });
    equal(cash(x), '$' + digits + ' ' + name);
    equal(cash(-x), '$-' + digits + ' ' + name);
    equal(rateText(x), cash(x) + '/s');
    equal(compactCash(x), '$' + digits + short);
  }
  equal(rateText(1.234999e12), '$1.234 조/s');
  equal(cash(1e180), cash(10n ** 180n));
  const cutoff = 123456n * 10n ** 5997n;
  equal(moneyParts(cutoff).value, '$123.456');
  equal(moneyParts(cutoff - 1n).value, '$123.455');
});

test('the denomination never changes even one dollar before the threshold', () => {
  let threshold = 1000000n;
  for (let index = 1; index <= 110; index++, threshold *= 1000n) {
    deepEqual(moneyParts(threshold - 1n), {
      value: index === 1 ? '$999,999' : '$999.999',
      name: denomination(index - 1),
      index: index - 1,
    });
    deepEqual(moneyParts(threshold), { value: '$1.000', name: denomination(index), index });
    deepEqual(moneyParts(threshold + 1n), moneyParts(threshold));
  }
  for (const index of [5041, 118, 400]) {
    const cutoff = 123456n * 1000n ** BigInt(index);
    equal(moneyParts(cutoff - 1n).value, '$123.455');
    equal(moneyParts(cutoff).value, '$123.456');
  }
  equal(cash(999999999), '$999.999 백만');
  equal(cash(999999999999), '$999.999 십억');
});

test('names continue past Centillion and beyond the Number exponent range', () => {
  for (const [index, name] of [
    [0, ''],
    [9, 'Nonillion'],
    [10, 'Decillion'],
    [11, 'Undecillion'],
    [12, 'Duodecillion'],
    [15, 'Quindecillion'],
    [16, 'Sexdecillion'],
    [17, 'Septendecillion'],
    [19, 'Novemdecillion'],
    [20, 'Vigintillion'],
    [23, 'Tresvigintillion'],
    [30, 'Trigintillion'],
    [44, 'Quattuorquadragintillion'],
    [99, 'Novemnonagintillion'],
    [101, 'Uncentillion'],
    [102, 'Duocentillion'],
    [110, 'Decicentillion'],
    [200, 'Ducentillion'],
    [1000, 'Millinillion'],
    [1001, 'Millimillion'],
  ])
    equal(denomination(index), name);
  equal(new Set(Array.from({ length: 1000 }, (_, i) => denomination(i + 1))).size, 1000);
  equal(cash(10n ** 309n), '$1.000 Duocentillion');
  equal(cash(10n ** 3003n), '$1.000 Millinillion');
  equal(compactCash(10n ** 309n), '$1.000DCe');
  equal(compactCash(10n ** 3003n), '$1.000M·Ni');
  const labels = new Set();
  for (let i = 1, dollars = 1000000n; i <= 1001; i++, dollars *= 1000n) labels.add(compactCash(dollars));
  equal(labels.size, 1001);
});

test('non-cash labels escape HTML', () => {
  equal(escape('<a & "b">'), '&lt;a &amp; &quot;b&quot;&gt;');
});
