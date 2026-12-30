import { test, equal, deepEqual, ok, match, fail, reload as load, recover, session } from './session.mjs';
import {
  build, stepTo, startRush, denied, place, hire, invest, demolish, collect, checkTill, tillAt,
  checkLegendary, checkSponsorTypes, checkPeriod, checkBatch, checkDiscount, checkFields,
  act, advance, newCompany, siteProduction, saleStats, tillFull, totals, timeToSale, EARLY_LIMIT,
  obstruction, production, upgradeQuote, vaultTerms,
} from './villages.mjs';
import { clockPosition } from '../src/interface/rush-ui.js';
import {
  OPEN, LAST_CALL, DEPART, GONE, RUSH_TIME, ROUND_LIMIT, offer, schedule, rushFactor, abandonRush, visitAge,
} from '../src/mechanics/rush.js';

const early = 200000;
const reward = (s, id) => s.sites[id].perks.rushHour;
const noDeadline = (s, id) => equal(reward(s, id)?.until, undefined, id);
const plain = (s, kind, plot) => build(s, kind, plot, 0.12);

function village() {
  const s = newCompany(0);
  plain(s, 'press', [0.5, 0.5]);
  s.sites.vault.level = 8;
  s.coins = 2_000_000n;
  schedule(s, early);
  return s;
}

function checkSchedule(s, start) {
  const delay = s.rush.first - start;
  ok(delay >= 180000 && delay < 300000);
}

function visit(s, at = s.rush.next) {
  advance(s, at + OPEN);
  return offer(s);
}

function staffForVisit(s, id) {
  hire(s, id);
  for (let visits = Object.keys(s.sites).length - 1; visits > 0; visits--) {
    if (visit(s) === id) return;
  }
  fail('No coach visit to ' + id);
}

function firstRound(s = village()) {
  const id = visit(s, s.rush.first);
  ok(id);
  startRush(s, id);
  return [s, id, s.sites[id]];
}

function win(s, id, score) {
  ok(act(s, 'rush-win', id, score));
  return reward(s, id).until;
}

test('no empty village visits, no extra plots and one stable, rotating shop per coach', () => {
  const s = newCompany(2222);
  advance(s, 900000000);
  equal(s.rush, null);
  equal(offer(s), null);
  match(obstruction(s, 'press', [-23.5, 0.5]), /건설 구역 밖/);
  const start = s.time;
  s.coins = 1_000_000n;
  const shops = ['press', 'press', 'news', 'tower'].map((kind, i) =>
    plain(s, kind, [-15.5 + 8 * i, 0.5]),
  );
  checkSchedule(s, start);
  const original = structuredClone(s);
  const visits = [];
  for (let i = 0; i < 32; i++) {
    const at = s.rush.next;
    advance(s, at + OPEN - 1);
    equal(offer(s), null);
    denied(s, 'rush', s.rush.shop);
    equal(visitAge(s), OPEN - 1);
    equal(s.rush.bay, i % 3);
    equal(load(s).rush.bay, s.rush.bay);
    const id = visit(s, at);
    visits.push(id);
    ok(shops.includes(id));
    equal(offer(load(original, s.time)), id);
    equal(offer(load(s)), id);
    denied(s, 'rush', 'vault');
    denied(s, 'rush', shops.find(shop => shop !== id));
    advance(s, at + LAST_CALL - 1);
    equal(offer(s), id);
    advance(s, at + LAST_CALL);
    equal(offer(s), null);
    const spacing = s.rush.next - at;
    equal(spacing, 5 * 60000);
    ok(LAST_CALL < DEPART && DEPART < GONE && GONE < spacing && LAST_CALL + ROUND_LIMIT < spacing);
  }
  for (const id of shops) equal(visits.filter((shop) => shop === id).length, 8);
  ok(visits.slice(1).every((id, i) => id !== visits[i]));
  deepEqual(load(original, s.time), s);
});

test('closing, expiry and restoring a spent chance never grant a second attempt', () => {
  const [s, id] = firstRound();
  equal(offer(s), null);
  denied(s, 'rush', id);
  denied(load(s), 'rush-win', id);
  abandonRush(s);
  denied(s, 'rush-win', id);
  denied(s, 'rush', id);
  advance(s, s.rush.next + OPEN);
  startRush(s, id);
  advance(s, s.time + ROUND_LIMIT);
  denied(s, 'rush-win', id);
  noDeadline(s, id);
});

test('10× multiplies each sale and capacity through the deadline, including when the tab was away', () => {
  const s = village();
  const id = 'press-1';
  hire(s, id);
  const [, visitor, shop] = firstRound(s);
  equal(visitor, id);
  const before = s.coins;
  const remaining = timeToSale(s, id);
  const end = win(s, id);
  denied(s, 'rush-win', id);
  equal(s.coins, before);
  equal(shop.perks.rushHour?.until, s.time + 600000);
  equal(shop.level, 1);
  equal(shop.perks.legendary, undefined);
  equal(siteProduction(shop).batch, 10n);
  equal(siteProduction(shop).capacity, 50n);
  equal(timeToSale(s, id), remaining);
  ok(Math.abs(totals(s).bankedRate - 10 / 3) < 1e-10);
  const snapshot = structuredClone(s);
  const later = end + 11 * 3000;
  const offline = load(s, later);
  equal(offline.coins, before + 200n * 10n + 11n);
  stepTo(s, later, 331);
  deepEqual(s, offline);
  noDeadline(s, id);
  equal(siteProduction(shop).batch, 1n);
  equal(timeToSale(s, id), remaining);
  ok(reward(load(snapshot, end - 1), id)?.until);
  noDeadline(load(snapshot, end), id);
});

test('the last exact boosted cycle counts once, and manual tills cannot lose money on expiry', () => {
  const [s, id, shop] = firstRound();
  equal(shop.till, 5n);
  const end = win(s, id);
  equal(shop.till, 5n);
  equal(tillFull(shop), false);
  collect(s, id, 5n);
  const coins = s.coins;
  advance(s, end - 1);
  equal(shop.till, 50n);
  ok(tillFull(shop));
  equal(totals(s).ready, 50n);
  const restored = load(s, end + 8e5);
  advance(s, end);
  equal(shop.till, 5n);
  equal(s.coins, coins + 45n);
  ok(tillFull(shop));
  collect(s, id, 5n);
  equal(restored.sites[id].till + restored.coins, s.coins);
  const [automated, other] = firstRound();
  hire(automated, other);
  act(automated, 'rush-win', other);
  const capital = automated.coins;
  for (const [elapsed, earned] of [[RUSH_TIME, 2000n], [3000, 2001n]]) {
    advance(automated, automated.time + elapsed);
    equal(automated.coins - capital, earned);
  }
});

test('a full Vault leaves excess Rush Hour cash in the till across expiration and reload', () => {
  const [s, id] = firstRound();
  const end = win(s, id);
  const { capacity } = vaultTerms(s.sites.vault.level);
  s.coins = capacity - 2n;
  tillAt(s, id, end - 1, 50n);
  advance(s, end);
  equal(s.coins, capacity);
  checkTill(s, id, 48n);
  collect(s, id, 0n);
  const after = load(s, end + 60_000);
  checkTill(after, id, 48n);
  equal(after.overflow, 0n);
  ok(act(after, 'upgrade-vault', 'vault'));
  collect(after, id, 48n);
  equal(after.earned, 50n);
  checkTill(after, id, 0n);
  deepEqual(load(after), after);
});

test('a level 40 Tower keeps Legendary, Sponsorship and Morning Edition during Rush Hour', () => {
  const s = village();
  const tower = build(s, 'tower', [10.5, 0.5], 0);
  const news = plain(s, 'news', [10.5, 6.5]);
  s.sites[tower].level = EARLY_LIMIT;
  staffForVisit(s, tower);
  const base = saleStats(s, tower),
    neighbour = saleStats(s, news);
  checkDiscount(s, tower, 15);
  checkSponsorTypes(s, tower, 1);
  const solo = siteProduction(s.sites[tower]);
  checkFields(base, { batch: solo.batch * 131n / 100n, period: solo.period });
  startRush(s, tower);
  win(s, tower);
  checkFields(saleStats(s, tower), { batch: base.batch * 10n, period: base.period, rate: base.rate * 10 });
  deepEqual(saleStats(s, news), neighbour);
  const other = load(s, s.time + RUSH_TIME * 2);
  equal(other.sites[tower].level, EARLY_LIMIT);
  checkLegendary(other, tower, 100);
  deepEqual(saleStats(other, tower), base);
  deepEqual(load(s), s);
});

test('a visit belongs to its original shop across a move and cannot jump after demolition', () => {
  const s = village();
  const id = visit(s, early);
  const replacement = plain(s, 'news', [9.5, 9.5]);
  place(s, id, [4.5, 1.5]);
  equal(offer(load(s)), id);
  demolish(s, id);
  equal(offer(load(s)), null);
  denied(s, 'rush', replacement);
  demolish(s, replacement);
  equal(s.rush, null);
});

test('a missing or malformed schedule and a forged duration cannot grant a boost', () => {
  const s = village();
  const id = 'press-1';
  delete s.rush;
  const old = recover(s, 1e9);
  ok(old.rush.first > old.time);
  equal(offer(old), null);
  for (const first of [null, 0, '20', 1e15, -1]) {
    s.rush = { first, shop: 'constructor', at: -1, spent: true };
    s.sites[id].perks.rushHour = { until: 1e10 };
    noDeadline(recover(s), id);
    equal(offer(recover(s)), null);
  }
  const [fresh] = firstRound();
  act(fresh, 'rush-win', id);
  for (const change of [{ first: 0 }, { at: early + 400 }, { shop: 'vault' }, { spent: false }]) {
    const invalid = structuredClone(fresh);
    Object.assign(invalid.rush, change);
    noDeadline(recover(invalid), id);
  }
  for (const end of [fresh.time, fresh.time + RUSH_TIME + 1, fresh.time + RUSH_TIME - 1]) {
    reward(fresh, id).until = end;
    noDeadline(recover(fresh), id);
  }
});

test('two tabs cannot commit the same rush and a reload after the win preserves its original deadline', async () => {
  const { game: a, open, clock, first } = await session({ start: 0 });
  const id = first();
  await a.flush();
  clock.now = a.state.rush.first + OPEN;
  const b = await open();
  ok(a.purchase('rush', id));
  await a.flush();
  equal(await b.refresh(), true);
  equal(b.purchase('rush', id), false);
  equal(b.purchase('rush-win', id), false);
  ok(a.purchase('rush-win', id));
  await a.flush();
  const end = clock.now + RUSH_TIME;
  clock.now += 1300;
  equal(reward((await open()).state, id)?.until, end);
  clock.now = end;
  noDeadline((await open()).state, id);
});

test('passive reloads preserve the first visit without rewriting the save', async () => {
  const { game, store, open, clock, first } = await session({ start: 10000 });
  first();
  await game.flush();
  const saves = () => store.transact(false, (tx) => tx.list(''));
  const before = await saves();
  const visit = (await open()).state.rush.first;
  ok(visit > clock.now);
  clock.now += 65000;
  equal((await open()).state.rush.first, visit);
  clock.now = visit + OPEN;
  equal(offer((await open()).state), 'press-1');
  deepEqual(await saves(), before);
});

test('a speed or sale combo survives a rush, an investment and offline expiration', () => {
  for (const [kind, other, nearby, bonus, cycle] of [
    ['pizza', 'coffee', [15, 1], 64n, 6400],
    ['market', 'factory', [15.5, 1.5], 4320n, 18000],
  ]) {
    const s = village();
    const id = plain(s, kind, [9, 1]);
    const neighbour = plain(s, other, nearby);
    staffForVisit(s, id);
    const before = saleStats(s, id),
      quote = upgradeQuote(s, id, 5);
    const unaffected = saleStats(s, neighbour);
    checkFields(before, { period: cycle, batch: bonus });
    startRush(s, id);
    advance(s, s.time + 4057);
    const credited = s.coins;
    const remaining = timeToSale(s, id);
    win(s, id);
    deepEqual(upgradeQuote(s, id, 5), quote);
    checkPeriod(s, id, cycle);
    checkBatch(s, id, bonus * 10n);
    equal(saleStats(s, id).capacity, before.capacity * 10n);
    deepEqual(saleStats(s, neighbour), unaffected);
    advance(s, s.time + remaining);
    equal(s.coins, credited + 10n * bonus);
    invest(s, id, 5);
    const end = reward(s, id)?.until;
    const level6 = production(kind, 6);
    checkFields(siteProduction(s.sites[id]), { batch: level6.batch * 10n, period: level6.period });
    const offline = load(s, end + 66777);
    stepTo(s, offline.time, 4199);
    deepEqual(s, offline);
    deepEqual(siteProduction(s.sites[id]), level6);
  }
});

test('entering just before last call gives one bounded round even if the coach departs', () => {
  const s = village();
  advance(s, early + LAST_CALL - 1);
  const id = offer(s);
  startRush(s, id);
  advance(s, s.time + ROUND_LIMIT - 1);
  ok(visitAge(s) > GONE);
  win(s, id);
  deepEqual(load(s), s);
  const future = load(s, s.rush.next + OPEN);
  equal(offer(future), id);
  equal(reward(future, id).until, s.time + RUSH_TIME);
});

test('the first coach is scheduled three to five minutes after opening a stand', () => {
  const normal = newCompany(13000);
  plain(normal, 'press', [0.5, 0.5]);
  checkSchedule(normal, normal.time);
});

test('the clock stays reachable between the phone controls, on a tall roof and alongside a coin', () => {
  const button = (left, right, top, bottom) => ({ left, right, top, bottom });
  const landscape = {
    width: 568,
    height: 320,
    buttons: [button(12, 153, 12, 60), button(406, 556, 12, 60), button(184, 383, 272, 308)],
  };
  equal(clockPosition(landscape, 288, 67, 1, 22, false).y - 62, 8);
  equal(clockPosition(landscape, 288, 285, 1, 22, false), null);
  equal(clockPosition(landscape, -10, 170, 1, 0, false), null);
  const phone = { width: 320, height: 568, buttons: [button(193, 310, 9, 53)] };
  ok(clockPosition(phone, 160, 95, 1.1, 24, false).y - 62 * 1.1 >= 60);
  for (const x of [49, 160, 277]) {
    for (const serving of [false, true]) {
      const position = clockPosition(phone, x, 245, 1.1, 32, serving);
      const half = (serving ? 32 : 25) * 1.1;
      const coin = x + position.shift;
      ok(coin - 32 >= 6);
      ok(position.x + half <= phone.width - 6);
      ok(Math.abs(position.x - half - (coin + 32) - 6) < 1e-6);
    }
  }
});

test('higher scores upgrade the original ten-minute award, including after reload', () => {
  deepEqual([1999, 2000, 2199, 2200, 3000, 4000, 25000, Infinity].map(rushFactor),
    [0, 10, 10, 11, 15, 20, 100, 0]);
  const [s, id, shop] = firstRound();
  const base = siteProduction(shop).batch;
  const end = s.time + RUSH_TIME;
  denied(s, 'rush-win', id, 1999);
  win(s, id, 2000);
  advance(s, s.time + 4000);
  denied(s, 'rush-win', id, 2199);
  win(s, id, 3000);
  equal(siteProduction(shop).batch, base * 15n);
  equal(shop.perks.rushHour.until, end);
  deepEqual(load(s), s);
  abandonRush(s);
  denied(s, 'rush-win', id, 4000);
  shop.perks.rushHour.factor = 101;
  equal(reward(load(s), id), undefined);
});

test('overlapping visits pay the strongest active reward and preserve independent deadlines', () => {
  for (const separate of [false, true]) {
    const s = village();
    if (separate) plain(s, 'news', [9.5, 9.5]);
    const [, first] = firstRound(s);
    win(s, first, 4000);
    const end = s.time + RUSH_TIME;
    const second = visit(s);
    equal(first !== second, separate);
    startRush(s, second);
    win(s, second, 2000);
    win(s, second, 2600);
    equal(reward(s, first).factor, 20);
    deepEqual(load(s), s);
    const later = load(s, end);
    equal(reward(later, second).factor, 13);
    equal(reward(load(later, s.time + RUSH_TIME), second), undefined);
  }
});

test('the current ten-minute award survives the next visit and old saves cannot grant a reward', () => {
  const [s, id] = firstRound();
  win(s, id);
  const until = s.time + RUSH_TIME;
  advance(s, s.time + 360000);
  const reloaded = load(s);
  equal(reloaded.rush.at, early + 300000);
  equal(reward(reloaded, id).factor, 10);
  equal(reward(load(reloaded), id).until, until);
  equal(reward(load(reloaded, until), id), undefined);
  deepEqual(recover({ ...s, version: 4 }), newCompany(s.time));
});

test('a crew deposit just before a manual boost expires gets the same space after an offline replay', () => {
  const [s, id] = firstRound();
  win(s, id);
  const staffed = plain(s, 'news', [10.5, 10.5]);
  hire(s, staffed);
  const end = reward(s, id).until;
  s.coins = vaultTerms(s.sites.vault.level).capacity - 45n;
  const fast = load(s, end + 7000);
  stepTo(s, end + 7000, 750);
  checkTill(fast, id, 50n);
  deepEqual(fast, s);
});
