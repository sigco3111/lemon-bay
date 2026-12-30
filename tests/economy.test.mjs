import { test, equal, deepEqual, notEqual, ok, checkpoint, restore, reload, recover } from './session.mjs';
import {
  build as open, funded, populate, firstSale, stepTo, denied, place, hire, invest, demolish, collect,
  toggle, checkTill, tillAt, checkFields, act, advance, businesses, catalog, EARLY_LIMIT, freePlot,
  investment, LIMIT, newCompany, obstruction, production, saleStats, quote, revision, shops, snap,
  starterLot, totals, upgradeQuote, vaultTerms,
} from './villages.mjs';

function firstStand(time = 0) {
  const s = newCompany(time);
  return [s, open(s)];
}

test('a fresh village contains only Town Hall and a free first placement', () => {
  const s = newCompany(900);
  equal(s.version, 6);
  equal(s.sites.vault.level, 1);
  deepEqual(Object.keys(s.sites), ['vault']);
  equal(s.coins, 0n);
  equal(totals(s).rate, 0);
  for (const kind of shops.slice(1)) denied(s, 'build', kind, freePlot(s, kind, [0, 0]));
  advance(s, 86400900);
  equal(s.coins, 0n);
  const stand = open(s, 'press', starterLot(s));
  checkTill(s, stand, 0n);
  equal(s.sites[stand].manager, false);
  equal(totals(s).rate, 1 / 3);
  equal(starterLot(s), null);
  equal(quote(s, 'press').price, 5n);
  denied(s, 'build', 'press', [0.5, 0.5]);
  equal(s.coins, 0n);
});

test('a dollar every 3s, tapping preserves partial progress, full storage blocks the clock', () => {
  const [s, id] = firstStand();
  const site = s.sites[id];
  function checkAt(at, expected) {
    advance(s, at);
    equal(site.till, expected, at + ' ms');
  }
  checkAt(2999, 0n);
  checkAt(3000, 1n);
  equal(s.coins, 0n);
  advance(s, 5999);
  collect(s, id, 1n);
  collect(s, id, 0n);
  checkAt(6000, 1n);
  checkAt(17999, 4n);
  checkAt(18000, 5n);
  equal(totals(s).rate, 0);
  checkAt(23879, 5n);
  equal(site.elapsed, 0);
  collect(s, id, 5n);
  equal(s.coins, 6n);
  checkAt(26878, 0n);
  checkAt(26879, 1n);
});

test('two stands have independent clocks, prices, upgrades, collections and employees', () => {
  const [s, a] = firstStand();
  advance(s, 16000);
  act(s, 'collect', a);
  advance(s, 17000);
  const b = open(s);
  notEqual(a, b);
  notEqual(s.sites[a].name, s.sites[b].name);
  equal(s.coins, 0n);
  ok(quote(s, 'press').price > 5n);
  tillAt(s, b, 19000, 0n);
  collect(s, a, 1n);
  advance(s, 32000);
  act(s, 'collect', b);
  act(s, 'collect', a);
  invest(s, a, 1);
  equal(s.sites[b].level, 1);
  equal(s.sites[a].level, 2);
  tillAt(s, a, 48000, 10n);
  checkTill(s, b, 5n);
  s.coins = BigInt(catalog.press.hire);
  hire(s, a);
  denied(s, 'hire', a);
  equal(s.coins, 10n);
  checkTill(s, a, 0n);
  checkTill(s, b, 5n);
  advance(s, 48000 + 3600e3);
  equal(s.coins, 2410n);
  checkTill(s, b, 5n);
  equal(totals(s).bankedRate, 2 / 3);
  toggle(s, a);
  tillAt(s, a, s.time + 999999, 10n);
  toggle(s, a);
  equal(s.coins, 2420n);
  checkTill(s, a, 0n);
});

test('demolition permanently removes only the chosen site and can never strand an empty village', () => {
  const [s, a] = firstStand();
  s.coins = 150n;
  const b = open(s);
  hire(s, a);
  invest(s, a, 1);
  act(s, 'toggle', a);
  advance(s, 4000);
  const { coins } = s,
    other = structuredClone(s.sites[b]);
  demolish(s, a);
  equal(s.coins, coins);
  deepEqual(s.sites[b], other);
  denied(s, 'demolish', a);
  denied(s, 'demolish', 'vault');
  demolish(s, b);
  s.coins = 0n;
  const c = open(s);
  ok(![a, b].includes(c));
  checkFields(s.sites[c], { level: 1, manager: false, till: 0n, elapsed: 0 });
});

test('every business can be built repeatedly, filled, collected, staffed, improved and restored', () => {
  deepEqual(shops.map(id => catalog[id].title), [
    '레몬에이드 가판대', '신문 가판대', '피자 가게', '커피숍',
    '슈퍼마켓', '공장', '기업 타워',
  ]);
  const s = funded();
  for (const kind of shops) {
    const a = open(s, kind);
    const b = open(s, kind);
    // The growing layout can complete a combo before the first sale.
    const spec = saleStats(s, a);
    firstSale(s, a, spec.period, spec.batch);
    hire(s, a);
    tillAt(s, a, s.time + 22 * spec.period, 0n);
    equal(act(s, 'collect', b), saleStats(s, b).capacity);
    equal(s.sites[a].name, catalog[kind].title);
    equal(s.sites[b].name, catalog[kind].title + ' 2');
    invest(s, b, 5);
    checkFields(s.sites[b], { manager: false, level: 6 });
    equal(s.sites[a].level, 1);
    deepEqual(reload(s), s);
  }
  equal(totals(s).managers, shops.length);
  equal(businesses(s).length, 14);
});

test('invalid, unaffordable and stale actions cannot mutate the ledger', () => {
  const [s, id] = firstStand();
  const before = structuredClone(s);
  for (const args of [
    ['build', 'press', [10.5, 9.5]],
    ['build', 'news', [0.5, 0.5]],
    ['build', 'vault', [2, 2]],
    ['collect', 'vault'],
    ['demolish', 'vault'],
    ['invest', 'vault', 1],
    ['hire', 'vault'],
    ['hire', id],
    ['toggle', id],
    ['invest', id, 1],
    ['invest', id, -1],
    ['invest', id, 10],
    ['name', id, 'South stand'],
    ['name', 'vault', 'Depot'],
    ['place', id, [0, 0]],
    ['place', id, [99.5, 0.5]],
    ['place', 'press', []],
    ['build', 'toString', [1, 2]],
    ['demolish', '__proto__'],
    ['invest', 'press-999', 1],
  ]) denied(s, ...args);
  deepEqual(s, before);
});

test('single and bulk upgrades agree through the level 40 Vault gate and preserve cycle progress', () => {
  for (const kind of shops) {
    const s = funded({ coins: vaultTerms(8).capacity });
    const id = open(s, kind),
      single = structuredClone(s);
    advance(s, production(kind).period / 2);
    while (s.sites[id].level < EARLY_LIMIT) {
      const old = s.sites[id].level;
      const { cost, levels } = investment(kind, old, 5, 0, EARLY_LIMIT);
      const before = s.coins;
      invest(s, id, 5);
      for (let n = 0; n < levels; n++) invest(single, id, 1);
      equal(before - s.coins, cost);
      equal(s.coins, single.coins);
      const next = production(kind, old + levels);
      equal(s.sites[id].elapsed, next.period / 2);
      ok(next.rate > production(kind, old).rate);
    }
    equal(s.sites[id].level, EARLY_LIMIT);
    denied(s, 'invest', id, 1);
    denied(s, 'invest', id, 5);
  }
});

test('the first price gate above level 40 limits each shop separately, including bulk orders', () => {
  const s = funded({ coins: vaultTerms(8).capacity });
  const [tower, pizza] = populate(s, [['tower', 10.5, 10.5], ['pizza', -10, -10]]);
  s.sites[tower].level = s.sites[pizza].level = EARLY_LIMIT;
  denied(s, 'invest', tower, 1);
  const saved = s.coins;
  ok(act(s, 'upgrade-vault', 'vault'));
  equal(s.sites.vault.level, 9);
  equal(s.coins, saved - vaultTerms(8).fee);
  const first = upgradeQuote(s, tower, 5);
  deepEqual(first, { cost: 6_488_064_000_000n, levels: 1, limit: 41 });
  const before = s.coins;
  invest(s, tower, 5);
  equal(s.coins, before - first.cost);
  equal(s.sites[tower].level, 41);
  denied(s, 'invest', tower, 1);
  deepEqual(upgradeQuote(s, pizza, 5), { ...investment('pizza', 40, 5), limit: 56 });
  invest(s, pizza, 5);
  equal(s.sites[pizza].level, 45);
  deepEqual(reload(s), s);
});

test('large sales and balances round-trip exactly down to the last dollar', () => {
  const s = funded({ level: 68, coins: 2n ** 80n + 1n });
  const id = open(s, 'tower');
  s.sites[id].level = 100;
  const batch = 2_252_800_000n * 8n ** 12n;
  const before = s.coins;
  advance(s, 20_000);
  const loaded = reload(s);
  deepEqual(loaded, s);
  checkTill(loaded, id, batch);
  collect(loaded, id, batch);
  equal(loaded.coins, before + batch);
  hire(loaded, id);
  advance(loaded, 60_000);
  checkFields(loaded, {
    coins: before + 3n * batch - BigInt(catalog.tower.hire), earned: 3n * batch, overflow: 0n,
  });
  deepEqual(reload(loaded), loaded);
});

test('snap and collisions respect footprint parity, flush neighbours, map edges and free moves', () => {
  const s = funded();
  for (const kind of shops) {
    const edge = LIMIT - catalog[kind].size / 2;
    const p = snap(kind, edge + 0.4, edge - 0.3);
    deepEqual(p, [edge, edge]);
    equal(obstruction(s, kind, p), '');
    ok(obstruction(s, kind, [edge + 1, edge]));
    const id = open(s, kind, p);
    ok(obstruction(s, kind, p));
    equal(obstruction(s, kind, [edge - catalog[kind].size, edge]), '');
    equal(obstruction(s, id, p), '');
    const before = structuredClone(s.sites[id]),
      balance = s.coins;
    const to = freePlot(s, kind, [3, 3]);
    place(s, id, to);
    deepEqual(s.sites[id], { ...before, plot: to });
    equal(s.coins, balance);
    demolish(s, id);
  }
});

test('long absences equal stepped play, including full shops, upgrades, simultaneous cycles and clock rollback', () => {
  const s = funded({ time: 31 });
  for (const kind of shops) {
    for (let i = 0; i < 2; i++) {
      const id = open(s, kind);
      if (i) hire(s, id);
      invest(s, id, i === 0 ? 1 : 5);
      advance(s, s.time + 785);
    }
  }
  const snapshot = checkpoint(s),
    end = s.time + 86400e3 * 365 + 124;
  const restored = restore(snapshot, end);
  stepTo(s, end, 5227313);
  deepEqual(s, restored);
  deepEqual(restore(snapshot, end), restored);
  advance(s, end - 12345);
  deepEqual(s, restored);
});

test('a malformed or old save cannot inject plots, ids, employees or extra earnings', () => {
  for (const value of [
    null, '', 'xxx', 'null',
    { version: 1, sites: { vault: {} } },
    { version: 4, coins: 200, sites: { vault: {} } },
  ])
    deepEqual(recover(value, 100), newCompany(100));
  const [s, id] = firstStand(100);
  s.sites.vault.plot = [999, 0];
  Object.assign(s.sites[id], { auto: true, elapsed: -5, till: 1000n, level: 999 });
  s.sites['press-2'] = structuredClone(s.sites[id]);
  s.sites['press-3'] = { ...s.sites[id], plot: [400, 22] };
  s.sites.constructor = { kind: 'news', plot: [4.5, 5.5] };
  s.coins = -8n;
  s.time = 101;
  const recovered = recover(s, 100);
  deepEqual(recovered.sites.vault.plot, catalog.vault.plot);
  deepEqual(businesses(recovered), [id]);
  equal(recovered.coins, 0n);
  const [clean] = firstStand(100);
  deepEqual(recovered.sites[id], clean.sites[id]);
});

test('a one-dollar deposit survives a 311-digit balance, a bulk investment and a reload', () => {
  const [s, stand] = firstStand(100);
  s.sites.vault.level = 2000;
  s.earned = s.coins = 10n ** 310n;
  advance(s, 3100);
  collect(s, stand, 1n);
  equal(s.coins, 10n ** 310n + 1n);
  const loaded = reload(s);
  deepEqual(loaded, s);
  const tower = open(loaded, 'tower', [14.5, 14.5]);
  loaded.sites[tower].level = 1800;
  const { cost } = upgradeQuote(loaded, tower, 5);
  ok(cost > BigInt(Number.MAX_VALUE));
  loaded.earned = loaded.coins = cost - 1n;
  denied(loaded, 'invest', tower, 5);
  advance(loaded, 6100);
  collect(loaded, stand, 1n);
  invest(loaded, tower, 5);
  equal(loaded.coins, 0n);
  equal(loaded.sites[tower].level, 1805);
  deepEqual(reload(loaded, 6100), loaded);
});

test('cash-only ticks keep the HUD stable and shop counts follow the loaded village', () => {
  const [s, stand] = firstStand();
  const first = revision(s);
  advance(s, 2999);
  equal(revision(s), first);
  advance(s, 3000);
  notEqual(revision(s), first);
  equal(totals(s).ready, 1n);

  s.coins = 500n;
  hire(s, stand);
  const staffed = revision(s);
  advance(s, 6000);
  equal(revision(s), staffed);
  equal(s.coins, 466n);

  const another = open(s);
  invest(s, another, 1);
  const view = totals(s, true);
  checkFields(view, { buildings: 2, topLevel: 2 });
  const copy = reload(s);
  deepEqual(totals(copy, true), view);
  demolish(s, another);
  deepEqual(totals(s, true).counts, { press: 1 });
  deepEqual(view.counts, { press: 2 });
  equal(quote(copy, 'press').count, 2);
});

test('a full till stops and resumes correctly when a manager cannot deposit', () => {
  const s = funded(), id = open(s);
  hire(s, id);
  toggle(s, id);
  s.coins = vaultTerms(s.sites.vault.level).capacity;
  advance(s, 15000);
  for (const at of [18000, 23000]) {
    toggle(s, id);
    advance(s, at);
    equal(s.overflow, 1n, at + ' ms');
  }
  equal(s.sites[id].elapsed, 0);
  collect(s, id, 0n);
  ok(act(s, 'upgrade-vault', 'vault'));
  advance(s, 24000);
  collect(s, id, 5n);
  firstSale(s, id, 3000, 1n);
});
