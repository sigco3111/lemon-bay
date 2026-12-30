import {
  test, equal, deepEqual, ok, match, doesNotMatch, fail, reload, recover, stateText,
} from './session.mjs';
import {
  build as buy, layouts, coachVillage, denied, place, demolish, checkSponsorTypes,
  checkPeriod, checkBatch, checkPerks, checkLost, checkSpeed, checkDiscount, checkCost, checkFields,
  act, advance, buildingPerks, combos, comboPreview, newCompany, placementQuote, quote, shops,
} from './villages.mjs';
import { readFileSync } from 'node:fs';
import { recipes, rollPerks, perks } from '../src/mechanics/perks.js';
import { panelMarkup } from '../src/interface/panels.js';

test('release property mangling preserves perk IDs, icon lookups and animation keys', () => {
  const mangled = new Set(
    readFileSync(new URL('../build/three-properties.txt', import.meta.url), 'utf8').split(/\s+/),
  );
  for (const key of ['scale', 'delay', 'translate', 'transform', 'opacity', 'offset',
    'duration', 'easing', 'fill', 'backgroundColor']) ok(!mangled.has(key), key);
  for (const { key, effect } of Object.values(perks)) {
    ok(!mangled.has(key), key);
    ok(!mangled.has(effect), effect);
  }
});

const village = layouts({ coins: 100_000_000n, level: 1 });
const build = (s, kind, plot, ...draws) => buy(s, kind, plot, 0.99, draws);
function checkNames(s, id, names) {
  deepEqual(buildingPerks(s, id).map(({ recipe }) => recipe.key), names, id);
}

test('each paid category draws only eligible perks, independently at the advertised thresholds', () => {
  for (const kind of shops) {
    const eligible = recipes.filter((rule) => rule.odds[kind]);
    for (const rule of eligible) {
      const chance = rule.odds[kind] / 100;
      for (const sample of [chance - 1e-8, chance]) {
        const draws = [0.99, ...eligible.map((r) => (r === rule ? sample : 0.99))];
        const owned = rollPerks(kind, 0.1, () => {
          ok(draws.length);
          return draws.shift();
        });
        deepEqual(owned, sample < chance ? { [rule.key]: true } : {});
        equal(draws.length, 0);
      }
    }
  }
  const [s, id] = village(['market', 0, 0, [0, 0.2999, 0.1999]]);
  checkPerks(s, id, { legendary: 100, localSupply: true, industrialSupply: true });
  checkBatch(s, id, 360000n);
  checkPeriod(s, id, 18000);
  match(panelMarkup(s, id), /비활성/);
  match(panelMarkup(s, id, null, 1, true), /지역 공급.*산업 공급/s);
  deepEqual(reload(s), s);
});

test('ordinary pairs give nothing, one owner shares locally, and a recipient cannot relay it', () => {
  const [s, coffee, plain] = village(['coffee', 0, 0], ['pizza', -6, 0]);
  checkNames(s, coffee, []);
  doesNotMatch(panelMarkup(s, coffee), /점심 러시|산업 공급/);
  const owner = build(s, 'pizza', [6, 0], 0.99, 0.1);
  checkNames(s, coffee, ['lunchRush']);
  checkNames(s, plain, []);
  checkPerks(s, coffee, {});
  checkPeriod(s, plain, 8000);
  checkPeriod(s, coffee, 9600);
  match(panelMarkup(s, coffee), /출처 피자 가게 2/);
  checkLost(s, owner, [coffee]);
  const second = build(s, 'pizza', [0, 6], 0.99, 0.1);
  checkLost(s, owner, []);
  checkPeriod(s, coffee, 9600);
  demolish(s, owner);
  place(s, second, [0, 15]);
  checkNames(s, coffee, []);
  checkNames(s, second, ['lunchRush']);
  checkPeriod(reload(s), coffee, 12000);
});

test('a row shares from an end through the middle, but not across a fourth ordinary stand', () => {
  const [s, a, b, c] = village(['press', [-11.5, -3.5, 4.5], 0.5]);
  checkSpeed(s, b, 1);
  const owner = build(s, 'press', [12.5, 0.5], 0.99, 0.05);
  checkSpeed(s, a, 1);
  for (const key of [b, c, owner]) checkSpeed(s, key, 1.5);
  checkLost(s, owner, [b, c]);
  deepEqual(combos(s).get(b).groups[0].partners, [c, owner]);
});

test('a returning Tower wins ties in build order and two-hop changes match a fresh layout', () => {
  const [s, left, right, pizza, news] = village(
    ['tower', [-16.5, 7.5], 0.5], ['pizza', 0, 0],
    ['news', -15.5, 6.5], ['market', 16, 0],
  );
  const initial = combos(s), snapshot = structuredClone(initial);
  for (const [id, plot, winner, change] of [
    [left, [-7.5, 0.5], left, 0],
    [news, [7.5, 8.5], right, 1],
    [news, [-15.5, 6.5], left, -1],
    [left, null, right, 0],
  ]) {
    const preview = comboPreview(s, id, plot);
    equal(preview.after.get(pizza).groups.at(-1).anchor, winner);
    equal(Math.sign(preview.siteDeltas.get(pizza) ?? 0), change);
    ok(act(s, plot ? 'place' : 'demolish', id, plot));
    deepEqual([...preview.after], [...combos(structuredClone(s))]);
    deepEqual([...combos(s)], [...preview.after]);
  }
  deepEqual(initial, snapshot);
});

test('placement shows the rolled and guaranteed perks independently', () => {
  const [s, factory] = village(['factory', 6.5, 0.5]);
  const plot = [0, 0];
  const base = quote(s, 'market');
  const preview = comboPreview(s, 'market', plot);
  const rolled = comboPreview(s, 'market', plot, { rollSeed: 'test-44' });
  deepEqual(rolled.changes.map(c => c.recipe), [perks.localSupply, perks.industrialSupply]);
  equal(rolled.after.get(factory).upgrade, 10);
  equal(rolled.after.get(factory).sale, 20);
  deepEqual(preview.gained, []);
  deepEqual(placementQuote(s, 'market', 1, preview), base);
  const hit = structuredClone(s);
  const owner = build(hit, 'market', plot, 0.99, 0.1);
  checkBatch(hit, owner, 4320n);
  checkBatch(hit, factory, 33600n);
  const miss = build(s, 'market', plot);
  checkBatch(s, miss, 3600n);
  checkFields(comboPreview(hit, 'factory', [-6.5, 0.5]), { upgrade: 0, sale: 20 });
});

test('incompatible villages are ignored and missing perks grant no bonuses', () => {
  const [s, id] = village(['coffee', 0, 0, [0, 0, 0]]);
  delete s.sites[id].perks;
  checkPerks(recover(s), id, {});
  s.version = 4;
  deepEqual(recover(s), newCompany(s.time));
});

test('malformed ownership cannot add another category, promote an ordinary shop, or forge a win', () => {
  const [s, id] = village(['news', 0.5, 0.5]);
  const shop = s.sites[id];
  shop.multiplier = 100;
  shop.perks = {
    legendary: '25',
    luckyLemon: true,
    sharedSpace: true,
    industrialSupply: true,
    corporateSponsorship: true,
    lunchRush: true,
    morningEdition: 1,
    rushHour: { until: 2000 },
    constructor: true,
  };
  checkPerks(recover(s), id, {});
  shop.perks = { morningEdition: true };
  checkPerks(recover(s), id, { morningEdition: true });
});

test('owned, shared and timed perks stack through Rush Hour expiration', () => {
  const s = coachVillage(0, true);
  const id = s.rush.shop;
  checkNames(s, id, ['legendary', 'rushHour', 'lunchRush', 'industrialSupply']);
  checkCost(s, id, 1080n);
  checkBatch(s, id, 120000n);
  const until = s.sites[id].perks.rushHour.until;
  advance(s, until - 65000);
  match(
    panelMarkup(s, id),
    /특전.*전설.*러시 아워.*data-rush-time>1:05.*점심 러시.*슈퍼마켓에서/s,
  );
  const warning = panelMarkup(s, id, null, 1, true);
  equal(warning.match(/점심 러시/g).length, 1);
  match(warning, /피자 가게: /);
  advance(s, until);
  checkBatch(s, id, 12000n);
  doesNotMatch(panelMarkup(s, id), /data-rush-time/);
  checkNames(s, id, ['legendary', 'lunchRush', 'industrialSupply']);
});

test('the nine perks preserve the paid draw order and give every Tower Sponsorship without a draw', () => {
  deepEqual(Object.keys(perks), [
    'legendary', 'rushHour', 'luckyLemon', 'lemonadeRow', 'lunchRush',
    'morningEdition', 'localSupply', 'industrialSupply', 'corporateSponsorship',
  ]);
  const [s] = village();
  let rolls = 0;
  const sample = { random() { rolls++; return 0.99; } };
  const tower = act(s, 'build', 'tower', [0.5, 0.5], sample);
  equal(rolls, 2);
  checkPerks(s, tower, {});
  checkNames(s, tower, ['corporateSponsorship']);
  match(panelMarkup(s, tower), /기업 후원.*0\/6종.*부족: 레몬에이드 가판대.*공장/s);
  checkSponsorTypes(s, tower, 0);
  const other = act(s, 'build', 'tower', [5.5, 0.5], sample);
  equal(rolls, 4);
  checkSponsorTypes(s, other, 0);
  checkSponsorTypes(s, tower, 0);
  place(s, 'vault', [0, 6]);
  checkSponsorTypes(s, tower, 0);
  for (const [x, count] of [[0.5, 4], [4.5, 6]]) {
    ok(act(s, 'build', 'press', [x, -4.5], sample));
    equal(rolls, count);
    checkSponsorTypes(s, tower, 1);
  }
  checkSponsorTypes(reload(s), tower, 1);
  doesNotMatch(stateText(s), /corporateSponsorship|sponsorTypes/);
});

test('either Lunch Rush owner can boost a Factory and a Tower alone, without stacking or relaying the speed', () => {
  for (const [food, partner] of [
    ['pizza', 'coffee'],
    ['coffee', 'pizza'],
  ]) {
    const [s, tower, factory] = village(['tower', 0.5, 0.5], ['factory', 0.5, 5.5]);
    const preview = comboPreview(s, food, [-5, 2]);
    const rolled = comboPreview(s, food, [-5, 2], { rollSeed: 'test-44' });
    deepEqual(rolled.changes.find(c => c.recipe === perks.lunchRush).gained, [tower, factory]);
    equal(preview.after.get(factory).speed, 1);
    const [a, b] = [-5, 5].map(x => build(s, food, [x, 2], 0.99, 0.01));
    checkSpeed(s, a, 1);
    checkPeriod(s, tower, 32000);
    checkPeriod(s, factory, 20800);
    match(panelMarkup(s, a), /점심 러시.*2곳 강화.*근처에만 적용/s);
    demolish(s, a);
    checkSpeed(s, factory, 1.25);
    const plain = build(s, partner, [10, 2]);
    checkSpeed(s, b, 1.25);
    checkSpeed(s, plain, 1.25);
    const remote = build(s, 'tower', [15.5, 0.5]);
    checkSpeed(s, remote, 1);
    demolish(s, b);
    for (const id of [tower, factory, plain]) checkSpeed(s, id, 1);
  }
});

test('Industrial Supply discounts other shops once, adds to Morning Edition and rounds prices up', () => {
  const [s] = village();
  const start = s.coins;
  const market = build(s, 'market', [0, 0], 0.99, 0.99, 0.19);
  equal(start - s.coins, 9000n);
  checkPerks(s, market, { industrialSupply: true });
  checkDiscount(s, market, 0);
  checkCost(s, market, 7200n);
  build(s, 'press', [0.5, -5.5]);
  const plot = [6.5, 0.5];
  const preview = comboPreview(s, 'news', plot);
  checkFields(preview, { construction: 10, luck: 50 });
  checkFields(placementQuote(s, 'news', 1, preview), { price: 41n, chance: 0.0675 });
  s.coins = 40n;
  denied(s, 'build', 'news', plot, { random: () => fail('failed purchase drew a perk') });
  s.coins = 41n;
  const news = build(s, 'news', plot, 0.99, 0.1);
  equal(s.coins, 0n);
  s.coins = 100_000_000n;
  const tower = build(s, 'tower', [0.5, 5.5]);
  equal(s.coins, 99_671_500n);
  checkCost(s, tower, 213750n);
  checkDiscount(s, news, 25);
  checkCost(s, news, 29n);
  const factory = build(s, 'factory', [-5.5, 0.5], 0.99, 0.99, 0.29);
  checkPerks(s, factory, { industrialSupply: true });
  checkDiscount(s, tower, 25);
  checkDiscount(s, market, 10);
  checkDiscount(s, factory, 10);
  equal(comboPreview(s, 'coffee', [-5, -5]).construction, 10);
  equal(comboPreview(s, market, [15, 15]).construction, 0);
  place(s, market, [15, 15]);
  checkDiscount(s, news, 15);
  checkDiscount(s, factory, 0);
  checkDiscount(s, tower, 25);
  deepEqual(reload(s), s);
});
