import {
  test, equal, deepEqual, ok, match, doesNotMatch, checkpoint, restore, reload, stateText, install,
} from './session.mjs';
import {
  build as buy, funded, firstSale, stepTo, layouts, perkDistrict, coachVillage, chanceAt,
  denied, place, hire, invest, demolish, collect, toggle, checkTill, tillAt, checkLegendary,
  checkPerks, checkLost, checkSponsorTypes, checkPeriod, checkBatch, checkCost, checkFields,
  act, advance, combos, comboFor, comboPreview, investment, EARLY_LIMIT, production, saleStats,
  timeToSale, totals, upgradeQuote,
} from './villages.mjs';
import { panelMarkup } from '../src/interface/panels.js';
import { signedRate } from '../src/interface/format.js';
import { placementLabels, rowHint, comboPins, inspectionMarkup } from '../src/interface/combo-ui.js';

const perkRoll = 0.12;
const arrange = layouts({}, perkRoll), plain = layouts();
const build = (s, kind, ...plot) => buy(s, kind, plot, perkRoll);
const rowPair = () => arrange(['press', [-7.5, 0.5], 0.5]);
const sameMembers = (actual, expected) => deepEqual(new Set(actual), new Set(expected));
const perkGroup = (s, id, key) => comboFor(s, id).groups.find(g => g.recipe.key === key);

test('five tiles between edges includes tangent corners, excludes the sixth tile and ignores unrelated shops', () => {
  const [s, a, b, c, d] = arrange(
    ['pizza', 0, 0], ['coffee', 10, 0], ['pizza', -4, 0], ['news', 0.5, -4.5],
  );
  equal(comboPreview(s, 'vault', [8, 8]), null);
  for (const [plot, expected] of [
    [[9, 0], true],
    [[10, 0], false],
    [[7, 8], true],
    [[8, 8], false],
    [[4, 0], true],
  ]) {
    const before = structuredClone(s);
    const preview = comboPreview(s, b, plot);
    deepEqual(s, before);
    equal(preview.groups[0].active, expected);
    place(s, b, plot);
    for (const id of [a, b]) equal(comboFor(s, id).groups[0].active, expected);
    equal(comboFor(s, d).groups[0].active, false);
    equal(comboFor(s, c).groups[0].active, plot[0] === 4);
  }
  checkPeriod(s, b, 9600);
  equal(comboFor(s, b).groups[0].partners.length, 2);
  checkLost(s, a, []);
  demolish(s, a);
  checkPeriod(s, b, 9600);
  demolish(s, c);
  checkPeriod(s, b, 12000);
});

test('each trade earns its first sale on the correct millisecond, with unchanged capacity', () => {
  for (const [shop, partner, ms, partnerMs] of [
    [['pizza', 0, 0], ['coffee', 9, 0], 6400, 9600],
    [['news', 0.5, 0.5], ['tower', 9.5, 0.5], 5000, 40000],
    [['factory', 0.5, 0.5], ['market', 10, 0], 26000, 18000],
  ]) {
    const [s, a, b] = arrange(shop, partner);
    const [kind] = shop;
    for (const [id, period] of [[a, ms], [b, partnerMs]]) {
      const base = production(s.sites[id].kind);
      equal(saleStats(s, id).capacity, base.capacity);
      let batch = base.batch;
      if (kind === 'factory') batch = (batch * 6n) / 5n;
      if (kind === 'news') batch = (batch * 131n + 50n) / 100n;
      firstSale(structuredClone(s), id, period, batch);
      const solo = structuredClone(s);
      demolish(solo, id === a ? b : a);
      firstSale(solo, id, base.period, base.batch);
    }
  }
});

test('map labels distinguish speed, payouts, discounts and build prices', () => {
  const district = perkDistrict();
  for (const [id, plot, target, ...expected] of [
    ['press', [-5.5, -6.5], 'press', '$10 → $9 건설'],
    ['news-7', [-15.5, -13.5], 'news-7', '업그레이드 할인 25% → 15%'],
    ['press-2', [-5.5, -7.5], 'press-1', '2s → 3s'],
    ['coffee-5', [-6, -7], 'pizza-4', '6.4s → 8s'],
    ['market-9', [-6, -7], 'factory-8', '판매당 $33,600 → $28,000', '업그레이드 할인 10% → 0%'],
    ['news-7', [-2.5, -13.5], 'tower-6', '판매당 $288,200 → $220,000', '업그레이드 할인 15% → 0%'],
  ]) {
    const combo = comboPreview(district, id, plot, { rollSeed: 'combos' });
    const labels = placementLabels(district, { id, combo }).get(target);
    deepEqual(labels.map(item => item.text), expected);
  }
});

test('unchanged moves stay quiet with Lucky Lemon, Legendary and Rush Hour', () => {
  const state = coachVillage(0, true);
  ok(state.sites['press-1'].perks.luckyLemon);
  const { legendary, rushHour } = state.sites['coffee-4'].perks;
  ok(legendary && rushHour);
  for (const [id, plot] of [['coffee-4', [-7, -8]], ['press-1', [-17.5, -0.5]]]) {
    const combo = comboPreview(state, id, plot);
    equal(combo.changes.length, 0);
    equal(placementLabels(state, { id, combo }).size, 0);
  }
});

test('moving ordinary stands together never prompts for a missing perk', () => {
  const [s] = plain(['press', [-7.5, 0.5, 8.5], 0.5]);
  const id = 'press-3';
  const combo = comboPreview(s, id, [7.5, 0.5]);
  equal(rowHint({ id, combo, kind: 'press' }), '');
  equal(combo.speed, 1);
});

test('a row boosts both ends, detects a third stand from either end, and never stacks', () => {
  const [s, a, b] = rowPair();
  const before = combos(s);
  const preview = comboPreview(s, 'press', [8.5, 0.5]);
  equal(preview.groups[0].active, true);
  sameMembers(preview.gained, [a, b, 'press']);
  equal(combos(s), before);
  equal(before.get(a).speed, 1);
  equal(before.get(b).groups[0].active, false);
  const c = build(s, 'press', 8.5, 0.5);
  sameMembers(perkGroup(s, a, 'lemonadeRow').partners, [b, c]);
  checkLost(s, b, [a, c]);
  advance(s, 1999);
  equal(totals(s).ready, 0n);
  advance(s, 2000);
  equal(totals(s).ready, 3n);
  const d = build(s, 'press', 0.5, 3.5);
  for (const id of [a, b, c, d]) checkPeriod(s, id, 2000);
  checkLost(s, b, []);
  demolish(s, b);
  checkPeriod(s, d, 2000);
  deepEqual(comboPreview(s, d, [16.5, 16.5]).lost, [a, c, d]);
  place(s, d, [16.5, 16.5]);
  equal(totals(s).rate, 1);
  place(s, d, [0.5, 3.5]);
  equal(totals(s).rate, 1.5);
});

test('switching partners mid-cycle changes only future work and reports the shop left behind', () => {
  const [s, a, b, c] = arrange(['pizza', [-10, 10], 0], ['coffee', -5, 0]);
  const checkRemaining = (id, ms) => equal(timeToSale(s, id), ms);
  advance(s, 3200);
  const link = comboPreview(s, c, [5, 0]);
  deepEqual(link.lost, [a]);
  deepEqual(link.gained, [b]);
  checkRemaining(a, 3200);
  checkRemaining(b, 4800);
  denied(s, 'place', c, [10, 0]);
  checkRemaining(a, 3200);
  place(s, c, [5, 0]);
  checkRemaining(a, 4000);
  checkRemaining(b, 3840);
  tillAt(s, b, 7040, 64n);
  checkTill(s, a, 0n);
  tillAt(s, a, 7200, 64n);
  checkRemaining(c, 2400);
  invest(s, c, 5);
  checkRemaining(c, 2160);
  advance(s, 9360);
  checkTill(s, c, production('coffee', 6).batch);
});

test('boosted offline earnings equal many short ticks, full shops stop, and partial work survives reload', () => {
  const [s, a, b] = arrange(['pizza', 0, 0], ['coffee', 5, 0]);
  hire(s, b);
  const start = s.coins;
  advance(s, 1);
  equal(s.sites[a].elapsed, 1.25);
  const saved = checkpoint(s);
  deepEqual(restore(saved, 1), s);
  const end = 9600 * 100 + 3;
  advance(s, 18);
  stepTo(s, end, 117);
  deepEqual(restore(saved, end), s);
  equal(s.coins - start, 48000n);
  equal(s.sites[a].elapsed, 0);
  checkTill(s, a, 320n);
  equal(totals(s).bankedRate, 50);
  equal(totals(s).rate, 50);
  collect(s, a, 320n);
  equal(totals(s).rate, 60);
  toggle(s, b);
  tillAt(s, b, end + 9600, 480n);
  equal(totals(s).bankedRate, 0);
  equal(timeToSale(s, a), 3200);
});

test('saved names stay escaped, and the actual and next-level sale intervals reflect combo perk', () => {
  const [s, id] = arrange(['coffee', 0, 0]);
  match(panelMarkup(s, id), /5칸 안에 피자 가게 필요/);
  const pizza = build(s, 'pizza', 4, 0);
  s.sites[pizza].name = 'A & <B>';
  const html = panelMarkup(s, id, null, 5);
  match(html, /점심 러시.*함께 A &amp; &lt;B&gt;/s);
  match(html, /12s → 9.6s/);
  match(html, /레벨 6.*8.64초/s);
  match(panelMarkup(s, id, null, 1, true), /속도 \+25% 보너스 사라짐/);
  match(panelMarkup(s, 'vault'), /점심 러시 \+25%/);

  const district = perkDistrict();
  equal(combos(district).size, 9);
  const active = [...combos(district).values()].flatMap((link) =>
    link.groups.filter((g) => g.active).map((g) => g.recipe.key),
  );
  equal(new Set(active).size, 7);
});

test('previews match committed layouts across multiple groups and leave the live network untouched', () => {
  const [s] = arrange(
    ['press', [-15.5, -7.5, 0.5, 7.5, 11.5], 0.5],
    ['pizza', [-14, 3, 16], 10],
    ['coffee', [-9, 9], 10],
  );
  const layout = structuredClone(combos(s));
  // A perk can remain active while a recipe on the same site is lost.
  const active = (state) =>
    [...combos(state)]
      .filter(([, link]) => link.groups.some((g) => !g.recipe.source && g.active))
      .map(([id]) => id);
  const memberships = link => link.groups.map(g => [g.recipe, g.partners, g.active]);
  const before = active(s);
  for (const [id, point] of [
    ['press-2', [-7.5, -12.5]],
    ['press-3', [14.5, -3.5]],
    ['press-1', null],
    ['press', [3.5, -4.5]],
    ['coffee-9', [5, 4]],
    ['pizza-7', [-4, 10]],
    ['coffee-10', null],
    ['pizza', [14, 6]],
    ['news', [2.5, -11.5]],
  ]) {
    const preview = comboPreview(s, id, point);
    const committed = structuredClone(s);
    const op = !point ? 'demolish' : s.sites[id] ? 'place' : 'build';
    const result = act(committed, op, id, point, { random: () => 0.99 });
    ok(result, id);
    const key = op === 'build' ? result : id;
    const after = active(committed);
    if (point) {
      const actual = comboFor(committed, key);
      deepEqual(memberships(preview), memberships(actual));
      equal(preview.speed, actual.speed);
    }
    sameMembers(preview.lost, before.filter(k => !after.includes(k) && (point || k !== id)));
    sameMembers(preview.gained.map(k => k === id ? key : k), after.filter(k => !before.includes(k)));
    deepEqual(combos(s), layout);
  }
});

test('one building can earn two benefits and lose either without losing the other', () => {
  const [s, pizza, coffee, market, factory] = arrange(
    ['pizza', -6, 0], ['coffee', 0, 0], ['market', 6, 0], ['factory', 12.5, 0.5],
  );
  function checkActive(id, names) {
    const groups = comboFor(s, id).groups;
    deepEqual(groups.filter(g => g.active).map(g => g.recipe.name), names, id);
  }
  const supply = ['지역 공급', '산업 공급'];
  checkActive(coffee, ['점심 러시', '산업 공급']);
  checkActive(market, supply);
  checkPeriod(s, coffee, 9600);
  checkBatch(s, market, 4320n);
  checkCost(s, coffee, 1080n);
  checkCost(s, market, 6480n);
  const preview = comboPreview(s, coffee, [-12, 0]);
  sameMembers(preview.lost, [coffee]);
  equal(preview.changes.length, 1);
  equal(preview.changes[0].recipe.name, '산업 공급');
  checkFields(preview, { speed: 1.25, upgrade: 0 });
  place(s, coffee, [-12, 0]);
  checkActive(coffee, ['점심 러시']);
  checkActive(market, supply);
  checkCost(s, market, 6480n);
  place(s, coffee, [0, 0]);
  const warning = panelMarkup(s, coffee, null, 1, true);
  match(warning, /점심 러시.*피자 가게/s);
  doesNotMatch(warning, /산업 공급/);
  match(warning, /data-do="move" data-id="coffee-2".*대신 옮기기/s);
  doesNotMatch(warning, /Local Supply/);
  demolish(s, coffee);
  checkActive(pizza, []);
  checkActive(factory, supply);
});

test('a discount is charged as quoted for one or five levels and stops at the cap', () => {
  const [s, news, tower] = arrange(['news', 0.5, 0.5], ['tower', 8.5, 0.5]);
  checkCost(s, news, 33n);
  checkCost(s, tower, 242250n);
  for (const id of [news, tower]) {
    for (const level of [1, 7, EARLY_LIMIT - 2]) {
      const bulk = structuredClone(s);
      bulk.sites[id].level = level;
      const single = structuredClone(bulk);
      const { cost, levels } = upgradeQuote(bulk, id, 5);
      equal(levels, Math.min(5, EARLY_LIMIT - level));
      match(panelMarkup(bulk, id, null, 5), new RegExp('data-do="invest"[^>]*data-price="' + cost + '"'));
      bulk.coins = cost - 1n;
      denied(bulk, 'invest', id, 5);
      bulk.coins = single.coins = cost;
      invest(bulk, id, 5);
      equal(bulk.coins, 0n);
      for (let i = 0; i < levels; i++) invest(single, id, 1);
      deepEqual(single, bulk);
    }
  }
  place(s, tower, [18.5, 18.5]);
  deepEqual(upgradeQuote(s, news), { ...investment('news', 1), limit: EARLY_LIMIT });
  deepEqual(upgradeQuote(s, tower, 5), { ...investment('tower', 1, 5), limit: EARLY_LIMIT });
});

test('sales pay more during live and offline work, cap at capacity and never revalue stored cash', () => {
  const [s, market, factory] = arrange(['market', 0, 0], ['factory', 6.5, 0.5]);
  hire(s, factory);
  const balance = s.coins;
  tillAt(s, market, 18000, 4320n);
  const away = reload(s, 260000);
  stepTo(s, 260000, 1000);
  deepEqual(away, s);
  equal(s.coins - balance, 336000n);
  checkTill(s, market, 14400n);
  collect(s, market, 14400n);
  advance(s, 278000);
  demolish(s, factory);
  checkTill(s, market, 4320n);
  tillAt(s, market, 296000, 7920n);
});

test('Lucky Lemon belongs to one stand and only affects a new paid shop inside five tiles', () => {
  const [s, first, other] = arrange(['press', [0.5, -13.5], 0.5]);
  checkPerks(s, first, { luckyLemon: true });
  checkPerks(s, other, { lemonadeRow: true });
  function checkOdds(state, ...cases) {
    for (const [x, z, chance] of cases) equal(chanceAt(state, 'pizza', [x, z]), chance, x + ',' + z);
  }
  checkOdds(s, [9, 0, 0.06], [10, 0, 0.04], [-14, 6, 0.04]);
  const normal = buy(s, 'pizza', [10, 0], 0.05);
  const lucky = buy(s, 'pizza', [0, 9], 0.05);
  checkLegendary(s, normal, undefined);
  checkLegendary(s, lucky, 10);
  equal(comboPreview(s, normal, [5, 0]).luck, 0);
  place(s, normal, [5, 0]);
  checkLegendary(s, normal, undefined);
  place(s, first, [14.5, 10.5]);
  checkOdds(s, [0, -5, 0.04], [15, 5, 0.06]);
  match(panelMarkup(s, first, null, 1, true), /행운의 레몬.*전설이 될 추가 확률을 잃어요/s);
  doesNotMatch(panelMarkup(s, other, null, 1, true), /Lucky Lemon/);
  const saved = reload(s);
  deepEqual(saved, s);
  demolish(saved, first);
  const after = reload(saved);
  checkOdds(after, [15, 5, 0.04], [-14, 6, 0.04]);
  checkLegendary(after, lucky, 10);
  checkLegendary(after, normal, undefined);
  demolish(after, other);
  const fresh = build(after, 'press', 0.5, 0.5);
  checkPerks(after, fresh, { luckyLemon: true });
});

test('saved starter perks cannot be duplicated or assigned to the wrong design', () => {
  const [s, a, b, c] = arrange(['press', [0.5, 4.5], 0.5], ['factory', 10.5, 0.5]);
  s.sites[b].perks.luckyLemon = true;
  s.sites[c].perks.luckyLemon = true;
  const loaded = reload(s, 0);
  checkPerks(loaded, a, { luckyLemon: true });
  checkPerks(loaded, b, { lemonadeRow: true });
  checkPerks(loaded, c, { localSupply: true, industrialSupply: true });
});

test('the range ring follows new and existing buildings automatically and remains visible in inspection', async () => {
  const T = await import('../vendor/three.module.js');
  const { placementLayer } = await import('../src/interface/placement.js');
  const group = new T.Group();
  const show = placementLayer(group);
  const [field, tile] = group.children;
  const { reach, inspecting } = field.material.uniforms;
  const plot = { kind: 'coffee', plot: [2, 2] };
  show(plot);
  equal(field.visible, true);
  equal(tile.visible, true);
  equal(reach.value, 5);
  show({ ...plot, id: 'coffee-1', direct: true, plot: [4, 6] });
  equal(tile.visible, true);
  equal(reach.value, 5);
  const { x, y } = field.material.uniforms.plotCenter.value;
  deepEqual([x, y], [4, 6]);
  show(plot, 'Blocked');
  equal(tile.material.uniforms.blocked.value, true);
  equal(reach.value, 0);
  show({ ...plot, inspect: true });
  equal(inspecting.value, true);
  equal(reach.value, 5);
  equal(tile.visible, false);
  show(null);
  equal(reach.value, 0);
  equal(field.visible, false);
  show({ kind: 'vault', plot: [2, 2], inspect: true });
  equal(reach.value, 0);
});

test('inspection shows the right effect, target and live before-and-after values for each type', () => {
  const state = perkDistrict();
  const inspect = (id, index) => {
    const combo = comboFor(state, id);
    return inspectionMarkup(state, { id, combo, group: combo.groups[index] });
  };
  match(inspect('press-1', 0), /근처에 새로 짓는 건물이 전설이 될 확률이 높아져요/);
  doesNotMatch(inspect('press-1', 0), /%/);
  match(inspect('press-1', 1), /3s → 2s/);
  match(inspect('market-9', 0), /\$3,600 → \$4,320/);
  match(inspect('coffee-5', 1), /\$1,200 → \$1,080/);
  match(inspect('coffee-5', 0), /12s → 9.6s/);
  equal(comboFor(state, 'press-1').groups[1].anchor, 'press-2');

  state.sites['press-1'].name = 'A & <B>';
  match(inspect('press-1', 0), /A &amp; &lt;B&gt;/);
  match(panelMarkup(state, 'press-3', null, 1, true), /A &amp; &lt;B&gt;/);
});

test('inspection marks only the selected perk and partners while drags show remote impacts', (t) => {
  install(t, {
    document: {
      createElement: () => ({
        dataset: {},
        setAttribute(k, v) { this[k] = v; },
        remove() {},
      }),
    },
  });
  const [s, first] = rowPair();
  const pins = new Map();
  const layer = { append: (pin) => pins.set(pin.dataset.id, pin) };
  const markers = comboPins(layer, s);
  build(s, 'press', -3.5, 4.5);
  const row = perkGroup(s, first, 'lemonadeRow');
  markers.update({ id: first, inspect: true, group: row });
  equal(pins.size, 3);
  equal(pins.get(first).disabled, true);
  equal(pins.get(first).className, 'inspected');
  match(pins.get(first).innerHTML, /perk-speed/);

  // A remote stand benefits when its Tower sees a second type.
  const [district, tower, remote, factory] = arrange(
    ['tower', 0.5, 0.5], ['press', -8.5, 0.5], ['factory', 15.5, 0.5],
  );
  const pinsInDistrict = comboPins(layer, district);
  const sponsorship = perkGroup(district, tower, 'corporateSponsorship');
  pinsInDistrict.update({ id: tower, inspect: true, group: sponsorship });
  match(pins.get(tower).innerHTML, /perk-sponsorship/);
  match(pins.get(remote)['aria-label'], /기업 후원 판매당 1\.31×/);
  const inside = [9.5, 0.5];
  ok(comboPreview(district, factory, inside).siteDeltas.get(remote) > 0);
  place(district, factory, inside);
  ok(comboPreview(district, factory, [15.5, 0.5]).siteDeltas.get(remote) < 0);
});

test('moving the Factory into the 14×14 district completes both Towers and raises all fourteen payouts', () => {
  // All rolls miss, leaving guaranteed Sponsorship.
  const [s, ...ids] = plain(
    ['market', -5, -5],
    ['news', [-1.5, 1.5], -5.5],
    ['pizza', 5, -5],
    ['tower', 0.5, -1.5],
    ['tower', -4.5, -0.5],
    ['coffee', 5, -1],
    ['press', [-0.5, 2.5, 5.5], 2.5],
    ['factory', 15.5, 4.5],
    ['news', -0.5, 5.5],
    ['press', [2.5, 5.5], 5.5],
  );
  const tower = ids[4], factory = ids[10];
  const before = stateText(s);
  const base = totals(s).rate;
  const old = combos(s);
  equal(old.get(tower).sponsorTypes, 5);
  match(panelMarkup(s, tower), /5\/6종 · 부족: 공장/);
  equal(old.get(factory).sponsorTypes, 0);
  const plot = [-4.5, 4.5];
  const move = comboPreview(s, factory, plot);
  equal(move.sponsorTypes, 6);
  deepEqual(move.gained, ids);
  deepEqual(move.lost, []);
  equal(signedRate(move.rateDelta), '+$17,825.5/s');
  equal(move.siteDeltas.size, 14);
  equal(stateText(s), before);
  equal(combos(s), old);
  place(s, factory, plot);
  deepEqual(combos(s), move.after);
  ok(Math.abs(totals(s).rate - base - move.rateDelta) < 1e-8);
  for (const link of combos(s).values()) equal(link.sponsorTypes, 6);
  checkBatch(s, tower, 1111861n);
  checkBatch(s, factory, 141510n);
  match(panelMarkup(s, factory, null, 1, true), /기업 후원.*5\.05× → 3\.86×/s);
  const link = comboFor(s, tower);
  const group = link.groups.find((g) => g.recipe.effect === 'sponsorship');
  match(inspectionMarkup(s, { id: tower, group, combo: link }), /6\/6종.*1\.31배.*가장 강한 타워/s);
  const reverse = comboPreview(s, factory, [15.5, 4.5]);
  equal(reverse.rateDelta, -move.rateDelta);
  deepEqual(reverse.lost, ids);
  equal(signedRate(reverse.rateDelta), '−$17,825.5/s');
  equal(reverse.siteDeltas.size, 14);
  place(s, factory, [15.5, 4.5]);
  equal(stateText(s), before);
});

test('a shop takes only its best nearby Tower offer and falls back cleanly when a provider loses a type', () => {
  const [s, a, b, middle, left, right] = plain(
    ['tower', [-7.5, 7.5], 0.5], ['pizza', 0, 0],
    ['news', -15.5, 0.5], ['market', 16, 0],
  );
  checkSponsorTypes(s, middle, 2);
  checkBatch(s, middle, 110n);
  checkLost(s, left, [a]);
  checkLost(s, a, [left]);
  const third = buy(s, 'factory', [-7.5, 9.5]);
  checkSponsorTypes(s, a, 3);
  checkSponsorTypes(s, b, 2);
  checkSponsorTypes(s, middle, 3);
  checkBatch(s, middle, 144n);
  checkSponsorTypes(s, right, 2);
  sameMembers(comboPreview(s, a).lost, [left, middle, third]);
  s.sites[a].name = 'A & <B>';
  match(panelMarkup(s, middle), /A &amp; &lt;B&gt;에서 · 3\/6종/);
  demolish(s, a);
  checkBatch(s, middle, 110n);
  checkSponsorTypes(s, left, 0);
  checkSponsorTypes(s, third, 0);
  match(panelMarkup(s, middle), /기업 타워 2에서 · 2\/6종/);
});

test('Sponsorship stacks with Local Supply before rounding, leaves till capacity unchanged and banks full staffed sales', () => {
  const [s, tower, factory] = arrange(
    ['tower', 0.5, 0.5], ['factory', 5.5, 0.5], ['pizza', 0, 6],
    ['coffee', 5, 6], ['news', -3.5, 0.5], ['press', -3.5, 3.5],
  );
  const market = build(s, 'market', 0, -5);
  checkSponsorTypes(s, factory, 6);
  const sale = saleStats(s, factory);
  // Rounding the sponsored sale first would produce $169,812.
  checkFields(sale, { batch: 169811n, capacity: 112000n, period: 20800 });
  match(
    panelMarkup(s, market),
    /지역 공급.*\$18,194 → \$21,833.*기업 후원.*\$4,320 → \$21,833/s,
  );
  hire(s, factory);
  const start = s.coins;
  const saved = checkpoint(s);
  advance(s, 20799);
  equal(s.coins, start);
  advance(s, 20800);
  equal(s.coins - start, sale.batch);
  checkTill(s, market, 14400n);
  tillAt(s, tower, 32000, 660000n);
  deepEqual(restore(saved, 32000), s);
});

test('large placement gains use signed rates and ignore currently full shops', () => {
  const s = funded({ level: 140 });
  const tower = build(s, 'tower', 0.5, 0.5);
  s.sites[tower].level = 160;
  const press = build(s, 'press', 15.5, 0.5);
  const move = comboPreview(s, press, [9.5, 0.5]);
  equal(typeof move.rateDelta, 'bigint');
  ok(move.rateDelta > 0n);
  match(signedRate(move.rateDelta), /^\+\$.*\/s/);
  place(s, press, [9.5, 0.5]);
  const reverse = comboPreview(s, press, [10.5, 0.5]);
  equal(reverse.rateDelta, -move.rateDelta);
  match(signedRate(reverse.rateDelta), /^−\$.*\/s/);
  s.sites[tower].till = saleStats(s, tower).capacity;
  equal(comboPreview(s, press, [10.5, 0.5]).rateDelta, 0);
});
