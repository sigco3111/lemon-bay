import {
  test, equal, deepEqual, notEqual, ok, match, doesNotMatch, reload, recover, session, seedLegendary,
} from './session.mjs';
import {
  build, funded, stepTo, villageWith, coachVillage, chanceAt, denied, place, hire, invest, demolish,
  collect, toggle, checkTill, tillAt, checkLegendary, checkPerks, checkPeriod, checkBatch, checkFields,
  act, advance, catalog, comboPreview, EARLY_LIMIT, investment, legendaryTiers, LIMIT, newCompany,
  production, projectedIncome, quote, saleStats, shops, siteProduction, tillFull, totals,
  townLot, upcoming, vaultTerms,
} from './villages.mjs';
import { panelMarkup } from '../src/interface/panels.js';
import { legendaryChance, rollPerks, rollStream } from '../src/mechanics/perks.js';

const starter = [-10.5, -10.5];
const lot = [0.5, 0.5];

test('the queue survives cancelled plots, switching UUIDs, demolition, reloading and replay', async () => {
  const { game: c, clock, open, first } = await session({ plot: starter });
  const id = c.saves.id;
  const queue = (game, kind = 'press') => upcoming(game.state, kind, game);
  const initial = queue(c),
    pizza = queue(c, 'pizza');
  deepEqual(initial[0].owned, { luckyLemon: true });
  const stand = first();
  const paid = queue(c);
  deepEqual(initial.slice(1), paid.slice(0, 2));
  equal(c.purchase('build', 'press', lot), false);
  clock.now += 15000;
  c.purchase('collect', stand);
  comboPreview(c.state, 'press', [-5.5, -10.5], c);
  equal(c.purchase('build', 'press', starter), false);
  deepEqual(queue(c), paid);
  await c.saves.newGame('Elsewhere');
  await c.saves.load(id);
  deepEqual(queue(c), paid);
  const next = c.purchase('build', 'press', lot);
  const { legendary, ...strategic } = c.state.sites[next].perks;
  deepEqual(strategic, paid[0].owned);
  const purchased = structuredClone(c.state.sites[next].perks);
  c.purchase('demolish', next);
  deepEqual(queue(c).slice(0, 2), paid.slice(1));
  deepEqual(queue(c, 'pizza'), pizza);
  await c.flush();
  const copy = await open();
  deepEqual(queue(copy), queue(c));
  const movie = await copy.saves.replay();
  checkPerks(movie.step(3), next, purchased);
  deepEqual(movie.seek(movie.duration), copy.state);
});

function checkForecast(state, kind, rules) {
  const offset = ['pizza', 'coffee', 'market'].includes(kind) ? 0 : 0.5;
  let improvements = 0;
  for (const { owned } of upcoming(state, kind, rules)) {
    const ordinal = state.purchases[kind];
    const actualRoll = boost => rollPerks(kind, legendaryChance(kind, ordinal, boost),
      rollStream(rules.rollSeed, kind, ordinal));
    const base = actualRoll(rules.boost);
    for (const near of [false, true]) {
      const s = structuredClone(state);
      const plot = [(near ? 6 : 18) + offset, offset];
      const preview = comboPreview(s, kind, plot, rules);
      const id = act(s, 'build', kind, plot, rules);
      const expected = near ? actualRoll(rules.boost * 1.5) : base;
      if (near && expected.legendary !== base.legendary) improvements++;
      checkPerks(s, id, expected);
      equal(owned.legendary, undefined);
      deepEqual(preview.rolled, owned);
      equal(projectedIncome(s, kind, preview, s.sites[id]).rate, totals(s).rate);
      delete s.sites[id].perks.legendary;
      checkPerks(s, id, owned);
      equal(preview.rate, totals(s).rate);
    }
    state.purchases[kind]++;
  }
  return improvements;
}

test('all designs preview strategic rolls only and resolve Legendary on purchase across taper boundaries', () => {
  let improvements = 0;
  for (const kind of shops)
    for (const count of [0, 9, 19, 29, 39]) {
      for (let i = 0; i < 16; i++) {
        const rules = { rollSeed: 'village-' + i, boost: i % 2 ? 1 : 10 };
        const state = newCompany(1);
        state.coins = 100000000n;
        act(state, 'build', 'press', lot, rules);
        state.purchases[kind] = count;
        improvements += checkForecast(state, kind, rules);
      }
    }
  ok(improvements > 0);
});

test('projected village rate follows indirect effects, full tills and large balances', () => {
  const s = newCompany(1);
  s.coins = 1000000n;
  const rules = { rollSeed: 'block' };
  const tower = act(s, 'build', 'tower', [0.5, 0.5], rules);
  const stand = act(s, 'build', 'press', [-7.5, 0.5], rules);
  const pizza = act(s, 'build', 'pizza', [16, 0], rules);
  const target = [6, 0];
  const link = comboPreview(s, pizza, target, rules);
  ok(link.rateDelta > 0);
  deepEqual(link.siteDeltas, new Map([[tower, 2233.55], [stand, 1 / 3], [pizza, 5.75]]));
  equal(projectedIncome(s, pizza, link).rate, link.rate);
  advance(s, 15001);
  const expected = projectedIncome(s, pizza, link);
  ok(expected.rate < link.rate);
  deepEqual(expected.siteDeltas, new Map([[tower, 2233.55], [pizza, 5.75]]));
  place(s, pizza, target);
  equal(totals(s).rate, expected.rate);
  s.sites.vault.level = 3000;
  for (const level of [1900, 2047, 2048, 2900]) {
    s.sites[tower].level = level;
    const reverse = comboPreview(s, pizza, [16, 0], rules);
    ok(reverse.tenths < 0n);
    ok(reverse.siteDeltas.get(tower) < 0n);
    equal(typeof reverse.siteDeltas.get(tower), 'bigint');
    equal(typeof reverse.rate, 'bigint');
    place(s, pizza, [16, 0]);
    equal(reverse.rate, totals(s).rate);
    place(s, pizza, target);
  }
});

test('the shop and both income previews conceal a Legendary, including Lucky Lemon tier changes', () => {
  for (const [rollSeed, far, near] of [['test-33', undefined, 10], ['test-170', 10, 25], ['test-2120', 100, 100]]) {
    const rules = { rollSeed };
    const state = newCompany(1);
    state.coins = 1000n;
    act(state, 'build', 'press', lot, rules);
    const shop = panelMarkup(state, 'shop', null, 1, false, rules);
    doesNotMatch(shop, /legendary|perk-multiplier|near Lucky Lemon/i);
    for (const [plot, expected] of [[[14.5, 0.5], far], [[5.5, 0.5], near]]) {
      const s = structuredClone(state);
      const preview = comboPreview(s, 'press', plot, rules);
      equal(preview.rate, 2 / 3);
      equal(preview.siteDeltas.get('press'), 1 / 3);
      const id = act(s, 'build', 'press', plot, rules);
      checkLegendary(s, id, expected);
      const destination = [plot[0] === 5.5 ? 14.5 : 5.5, 0.5];
      checkFields(comboPreview(s, id, destination, rules), { rate: (1 + (expected ?? 1)) / 3, rateDelta: 0 });
      place(s, id, destination);
      checkLegendary(s, id, expected);
    }
  }
});

const topShare = legendaryTiers.find((tier) => tier.multiplier === 100).percent / 100;

// For fixed plots, rolls are independent. Track the probability of 0–3 hits.
function layout() {
  const state = funded({ coins: 1_000_000_000_000n });
  const mass = [1, 0, 0, 0];
  let mean = 0, count = 0, noTop = 1;
  function add(kind, plot) {
    const p = chanceAt(state, kind, plot);
    build(state, kind, plot);
    for (let i = 3; i >= 0; i--) mass[i] = mass[i] * (1 - p) + (mass[i - 1] ?? 0) * p;
    noTop *= 1 - p * topShare;
    mean += p;
    count++;
  }
  function stats() {
    const rounded = (n) => Math.round(n * 100000) / 100000;
    return {
      count,
      mean: rounded(mean),
      oneToThree: rounded(mass[1] + mass[2] + mass[3]),
      any100: rounded(1 - noTop),
    };
  }
  return { state, add, stats };
}

test('cycling the catalogue on suggested plots yields about two legendaries in a mixed village', () => {
  const mixed = layout();
  let misses = 0, first;
  for (let i = 0; misses < shops.length; i++) {
    const kind = shops[i % shops.length];
    const plot = townLot(mixed.state, kind);
    if (plot) {
      mixed.add(kind, plot);
      misses = 0;
    } else {
      first ??= mixed.stats();
      misses++;
    }
  }
  deepEqual(first, { count: 66, mean: 1.914, oneToThree: 0.73533, any100: 0.01896 });
  deepEqual(mixed.stats(), { count: 98, mean: 2.569, oneToThree: 0.67184, any100: 0.02537 });
  const stands = layout();
  for (let i = 0; i < first.count; i++) stands.add('press', townLot(stands.state, 'press'));
  deepEqual(stands.stats(), { count: 66, mean: 1.12813, oneToThree: 0.65913, any100: 0.01122 });
});

test('a maximally packed field of stands stays rare and repeating one design loses its initial advantage', () => {
  // Mark cells 2,5,...,41 on both axes of the 44×44 field. Every legal
  // footprint covers at least one of these 14×14 points, including the hall.
  const side = Math.min(...shops.map((kind) => catalog[kind].size));
  const columns = Math.floor((2 * LIMIT) / side);
  const maximum = columns ** 2 - 1;
  equal(maximum, 195);
  const stands = layout();
  const center = (i) => LIMIT - (columns - i - 0.5) * side;
  for (let i = 1; i <= maximum; i++) {
    stands.add('press', [center(i % columns), center(Math.floor(i / columns))]);
  }
  deepEqual(stands.stats(), { count: 195, mean: 1.54375, oneToThree: 0.72291, any100: 0.01532 });
});

test('even an entire 8×8 district of towers rarely sees a 100× payout', () => {
  const towers = layout();
  // Slide Town Hall to the corner and fit the 5×5 towers in the remaining 40×40 square.
  place(towers.state, 'vault', [-20, -20]);
  for (let x = -15.5; x <= 19.5; x += 5)
    for (let z = -15.5; z <= 19.5; z += 5) towers.add('tower', [x, z]);
  deepEqual(towers.stats(), { count: 64, mean: 0.02025, oneToThree: 0.02005, any100: 0.0002 });
});

function village() {
  const state = funded();
  act(state, 'build', 'press', starter);
  return state;
}

// One free stand and one paid roll.
function paid(kind, plot, sample) {
  const s = village();
  const id = build(s, kind, plot, sample);
  return [s, id, s.sites[id]];
}

test('only a paid, valid, confirmed purchase draws for each eligible perk', () => {
  const s = newCompany(0);
  let draws = 0;
  const options = { random() { draws++; return 0; } };
  equal(quote(s, 'press').chance, 0);
  const first = act(s, 'build', 'press', starter, options);
  checkLegendary(s, first, undefined);
  denied(s, 'build', 'news', lot, options);
  s.coins = 1000n;
  for (const [kind, plot] of [['press', starter], ['vault', [0, 0]], ['press', [22.5, 22.5]]]) {
    denied(s, 'build', kind, plot, options);
  }
  for (let n = 0; n < 30; n++) equal(quote(s, 'press').chance, 0.05);
  deepEqual(s.purchases, {});
  equal(draws, 0);
  const rare = act(s, 'build', 'press', lot, options);
  checkLegendary(s, rare, 100);
  equal(s.coins, 995n);
  deepEqual(s.purchases, { press: 1 });
  for (const [action, value] of [['place', [4.5, 0.5]], ['invest', 1], ['hire'], ['toggle'], ['demolish']])
    ok(act(s, action, rare, value, options));
  equal(draws, 2);
  const loaded = reload(s, 0);
  equal(loaded.sites[rare], undefined);
  const replacement = build(loaded, 'press', lot);
  notEqual(replacement, rare);
  checkLegendary(loaded, replacement, undefined);
  equal(loaded.purchases.press, 2);
  demolish(loaded, first);
  demolish(loaded, replacement);
  const free = act(loaded, 'build', 'press', lot, options);
  checkLegendary(loaded, free, undefined);
  equal(loaded.purchases.press, 2);
  equal(draws, 2);
});

test('tier boundaries, catalogue odds and maximum luck agree', () => {
  deepEqual(shops.map((kind) => quote(village(), kind).chance), [0.05, 0.045, 0.04, 0.035, 0.015, 0.005, 0.001]);
  equal(legendaryTiers.reduce((sum, tier) => sum + tier.percent, 0), 100);
  for (const [sample, expected] of [
    [0, 100], [0.00049999, 100], [0.0005, 25], [0.0049999, 25],
    [0.005, 10], [0.0499999, 10], [0.05, 1], [0.9999, 1],
  ]) {
    const [, , site] = paid('press', lot, sample);
    equal(site.perks.legendary ?? 1, expected);
  }
  for (const kind of shops) equal(quote(village(), kind, 16000).chance, 1);
});

test('repeat penalties survive demolition and reload independently for each trade', () => {
  let s = village();
  for (let n = 0; n < 55; n++) {
    const price = quote(s, 'press');
    checkFields(price, { price: 5n, chance: 0.05 / 2 ** Math.min(4, Math.floor(n / 10)) });
    equal(quote(s, 'news').chance, 0.045);
    const id = build(s, 'press', lot);
    demolish(s, id);
    s = reload(s);
  }
});

test('legendary sales, capacity and auto-collection scale together through upgrades and offline play', () => {
  const [s, id, site] = paid('press', lot, 0.005);
  deepEqual(siteProduction(site), { batch: 10n, period: 3000, rate: 10000 / 3000, capacity: 50n });
  advance(s, 14999);
  equal(site.till, 40n);
  equal(tillFull(site), false);
  advance(s, 15000);
  equal(tillFull(site), true);
  equal(totals(s).ready, 55n);
  equal(totals(s).rate, 0);
  checkTill(reload(s, 90000), id, 50n);
  collect(s, id, 50n);
  advance(s, 19500);
  const cost = investment('press', 1, 5).cost;
  const balance = s.coins;
  invest(s, id, 5);
  equal(s.coins, balance - cost);
  equal(site.till, 10n);
  const upgraded = siteProduction(site);
  checkFields(upgraded, { batch: 120n, capacity: 600n });
  equal(site.elapsed, upgraded.period / 2);
  hire(s, id);
  equal(s.coins, balance - cost - BigInt(catalog.press.hire) + 10n);
  equal(totals(s).bankedRate, siteProduction(site).rate);
  const end = s.time + 1254 * siteProduction(site).period + 123;
  const away = reload(s, end);
  equal(away.coins, s.coins + 1254n * 120n);
  stepTo(s, end, 8123);
  deepEqual(s, away);
  toggle(s, id);
  advance(s, s.time + 1e6);
  equal(site.till, 600n);
  const paused = s.coins;
  toggle(s, id);
  equal(s.coins, paused + 600n);
});

test('a nearby business changes the sale interval without rerolling the shop or its capacity', () => {
  const [s, coffee] = paid('coffee', [2, 2], 0.002);
  const pizza = build(s, 'pizza', [-2, 2]);
  checkLegendary(s, coffee, 25);
  checkPeriod(s, coffee, 9600);
  tillAt(s, coffee, 9600, 12000n);
  equal(saleStats(s, coffee).capacity, 48000n);
  place(s, pizza, [12, 12]);
  checkPeriod(s, coffee, 12000);
  checkBatch(s, coffee, 12000n);
  equal(saleStats(s, coffee).capacity, 48000n);
});

test('a sales combo changes the payout without changing the legendary roll', () => {
  const [s, factory] = paid('factory', [6.5, 0.5], 0.12);
  const plot = [0, 0];
  const offer = quote(s, 'market');
  equal(chanceAt(s, 'market', plot), offer.chance);
  const market = build(s, 'market', plot, 0.001);
  checkLegendary(s, market, 25);
  checkBatch(s, market, 108000n);
  tillAt(s, market, 18000, 108000n);
  place(s, factory, [14.5, 0.5]);
  checkBatch(s, market, 90000n);
  checkLegendary(s, market, 25);
});

test('the selected plot changes both the quoted odds and the roll, with full precision at the floor', () => {
  const s = village();
  const near = [-6.5, -10.5];
  const odds = (kind, boost) => chanceAt(s, kind, near, boost);
  equal(odds('press'), 0.075);
  equal(odds('press', 20), 1);
  s.purchases.tower = 40;
  equal(odds('tower'), 0.1 * 1.5 / 1600);
  const id = build(s, 'press', near, 0.06);
  checkLegendary(s, id, 10);
  place(s, id, lot);
  checkLegendary(s, id, 10);
  equal(quote(s, 'press').chance, 0.05);
});

test('a level 40 100× tower respects integer money, the vault limit and the ordinary cache', () => {
  const [s, id, tower] = paid('tower', lot, 0);
  tower.level = EARLY_LIMIT;
  const ordinary = production('tower', EARLY_LIMIT);
  const rare = siteProduction(tower);
  equal(rare.batch, 225280000000n);
  checkFields(rare, {
    batch: ordinary.batch * 100n, capacity: ordinary.capacity * 100n,
    period: ordinary.period, rate: 11264000000,
  });
  equal(production('tower', EARLY_LIMIT), ordinary);
  hire(s, id);
  const loaded = reload(s, 86400e3 * 365);
  checkFields(loaded, { coins: vaultTerms(8).capacity, earned: loaded.coins - s.coins });
  equal(loaded.earned + loaded.overflow, 365n * 24n * 60n * 3n * rare.batch);
  checkLegendary(loaded, id, 100);
});

test('malformed multipliers and purchase counts are rejected', () => {
  const [s, id, site] = paid('press', lot);
  delete s.purchases;
  const loaded = recover(s, 3000);
  checkTill(loaded, id, 1n);
  checkLegendary(loaded, id, undefined);
  deepEqual(loaded.purchases, {});
  s.purchases = { press: -1, vault: 100, news: '8', tower: 1.5, coffee: 40, constructor: 4 };
  for (const value of ['100', null, 0, 1.1, 101, 50, -10, {}, [10]]) {
    site.perks.legendary = value;
    equal(siteProduction(site), production('press'));
    site.till = 100n;
    s.sites.vault.perks = { legendary: 100 };
    const copy = recover(s, 0);
    checkLegendary(copy, id, undefined);
    checkTill(copy, id, 0n);
    equal(copy.sites.vault.perks, undefined);
    deepEqual(copy.purchases, { coffee: 40 });
  }
});

test('a stale tab refreshes the saved legendary without consuming a second roll', async (t) => {
  seedLegendary(t);
  const draw = t.mock.method(Math, 'random', () => 0);
  const { game: a, clock, open, first } = await session({ start: 0, plot: starter });
  const free = first();
  clock.now = 15000;
  a.purchase('collect', free);
  await a.flush();
  const b = await open();
  const id = a.purchase('build', 'press', lot);
  await a.flush();
  ok(await b.refresh());
  checkLegendary(b.state, id, 100);
  equal(b.state.purchases.press, 1);
  checkLegendary((await open()).state, id, 100);
  equal(draw.mock.callCount(), 0);
});

test('a 100× Tower banks a sale with two sponsored types exactly once', () => {
  const state = villageWith([
    ['press', -16.5, -12.5],
    ['press', -12.5, -7.5],
    ['coffee', -7, -12],
    ['news', -11.5, -16.5],
  ]);
  const id = build(state, 'tower', [-18.5, -18.5], 0);
  advance(state, catalog.tower.cycle * 1000);
  checkLegendary(state, id, 100);
  checkFields(siteProduction(state.sites[id]), { batch: 22_000_000n, capacity: 66_000_000n });
  const sponsored = 22_000_000n * 131n ** 2n / 100n ** 2n;
  checkBatch(state, id, sponsored);
  const before = state.coins;
  collect(state, id, sponsored);
  equal(state.coins, before + sponsored);
  collect(state, id, 0n);
});

test('shop forecasts rolls separately from base stats while crew stays neutral', () => {
  const plain = (html) => html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ');
  const s = village();
  for (const state of [newCompany(0), s, coachVillage(0, true)]) {
    const shop = panelMarkup(state, 'shop');
    doesNotMatch(plain(shop), /legendary|synerg|Avg sale|\bbase\b|%|odds/i);
    equal(shop.match(/class="capacity"/g).length, shops.length);
    equal(shop.match(/<div class="rolls"/g).length, shops.length);
    equal(shop.match(/class="roll"/g).length, 3 * shops.length);
    doesNotMatch(shop, /legendary-odds|shop-guides|<details|roll-details/);
  }
  const id = build(s, 'press', lot, 0);
  const detail = plain(panelMarkup(s, id));
  match(detail, /\$100.*\$500.*특전.*전설.*영구.*100×.*레벨 2.*\$200.*\$1,000/);
  doesNotMatch(detail, /Avg sale/);
  hire(s, id);
  match(plain(panelMarkup(s, 'vault')), /전설 100×/);
  doesNotMatch(panelMarkup(s, 'crew'), /Legendary|100×/i);
  match(plain(panelMarkup(s, id, null, 1, true)), /전설 100× 보너스를 영구히 잃어요/);
  doesNotMatch(panelMarkup(s, 'press-1', null, 1, true), /legendary-loss/);
});

test('legendary shops use perk pins and have no particle meshes', async () => {
  const { buildTown, workshopState } = await import('../src/rendering/town.js');
  const town = buildTown({});
  const [s, id] = paid('press', lot, 0);
  advance(s, 6000);
  equal(workshopState(s, id).stock, 0.4);
  town.update(1, s);
  equal(town.models[id].root.getObjectByName('Legendary fireflies'), undefined);
  equal(town.models[id].fireflies, undefined);
  demolish(s, id);
  town.update(2, s);
  equal(town.models[id], undefined);
});
