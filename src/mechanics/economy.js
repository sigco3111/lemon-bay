import { vaultTerms, levelLimit, levelBatch, levelPrice } from './progression.js';
import {
  perks, legendaryChance, rollPerks, rollStream, starterPerks, restorePerks, productionFactor, validMultiplier,
} from './perks.js';
export { legendaryTiers } from './perks.js';
import { findCombos, editCombos, previewLinks, placementBonuses } from './combos.js';
import { schedule, visitClock, restoreVisits, enterRush, winRush, restoreBoost, MAX_RUSH } from './rush.js';

// Designs are permanent. Site IDs belong to individual purchases.
function shop(title, size, price, batch, cycle, loads, cost, hire, color) {
  return { title, size, price, batch, cycle, loads, cost, hire, color };
}
// prettier-ignore
export const catalog = {
  //                                size   price   batch   s  loads   cost    hire
  press:   shop('레몬에이드 가판대',     3,      5,      1,   3,    5,      8,     36, 'citrus'),
  news:    shop('신문 가판대',    3,     45,      9,   5,    5,     38,    135, 'sky'),
  pizza:   shop('피자 가게',         4,    260,     64,   8,    5,    215,    680, 'spark'),
  coffee:  shop('커피숍',        4,   1500,    480,  12,    4,   1200,   3300, 'latte'),
  market:  shop('슈퍼마켓',        4,   9000,   3600,  18,    4,   7200,  18000, 'berry'),
  factory: shop('공장',            5,  56000,  28000,  26,    4,  43500,  98000, 'amber'),
  tower:   shop('기업 타워',    5, 365000, 220000,  40,    3, 285000, 620000, 'royal'),
  vault: { title: '마을 회관', size: 4, plot: [-19, -19], color: 'royal' },
};
export const ids = Object.keys(catalog);
export const shops = ids.filter((kind) => kind !== 'vault');
export const LIMIT = 22;
export const EARLY_LIMIT = 40;
export const VERSION = 6;
const integer = (n, fallback, min, max) =>
  Number.isSafeInteger(n) && n >= min && n <= max ? n : fallback;
const minimum = (a, b) => (a < b ? a : b);

const dollars = (value) => typeof value === 'bigint' && value >= 0n ? value : 0n;
// Derived data follows the sites object across frames. A load or replay
// gets its own cache without serializing any of this work.
const villages = new WeakMap();
function addPlot(data, site) {
  const { kind } = site;
  data.plots.push(site);
  if (kind !== 'vault') data.counts[kind] = (data.counts[kind] || 0) + 1;
}
function memo({ sites }) {
  let data = villages.get(sites);
  if (!data) {
    data = { revision: 0, running: [], plots: [], counts: {} };
    for (const id in sites) addPlot(data, sites[id]);
    villages.set(sites, data);
  }
  return data;
}
export const revision = (state) => memo(state).revision;
export const cachedLayout = (state, key) => memo(state).layout ??= key(state);

export function newCompany(now) {
  const vault = { kind: 'vault', name: catalog.vault.title, plot: [...catalog.vault.plot], level: 1 };
  return {
    version: VERSION,
    time: now,
    coins: 0n,
    earned: 0n,
    overflow: 0n,
    nextId: 1,
    purchases: {},
    sites: { vault },
    rush: null,
  };
}

export const vaultInfo = state => vaultTerms(state.sites.vault.level);

export function businesses(state) {
  return Object.keys(state.sites).filter((id) => id !== 'vault');
}

export const quote = (state, kind, boost) => placementQuote(state, kind, boost);

// Only a new build can benefit from nearby luck and construction discounts.
export function placementQuote(state, kind, boost = 1, link) {
  const count = memo(state).counts[kind] || 0;
  const spec = catalog[kind];
  // Restart with a free, unrolled stand if none remain.
  if (kind === 'press' && !count) return { count, price: 0n, chance: 0 };
  const n = kind === 'press' ? count - 1 : count;
  let price = BigInt(Math.ceil((spec.price * (100 + 30 * n + 6 * n * n)) / 100));
  if (link?.construction) price = (price * BigInt(100 - link.construction) + 99n) / 100n;
  if (link?.luck) boost *= 1 + link.luck / 100;
  // Demolition changes price, but never resets a paid roll.
  const chance = legendaryChance(kind, state.purchases[kind] || 0, boost);
  return { count, price, chance };
}

export function combos(state) {
  return memo(state).links ??= findCombos(state.sites, catalog);
}

// Keep unearned incoming bonuses out of the building panel.
export function buildingPerks(state, id) {
  const owned = state.sites[id]?.perks;
  if (!owned) return [];
  const rows = [];
  function append(recipe, value, factor) {
    if (value) rows.push({ recipe: { ...recipe, factor }, until: value.until, active: true, owned: true });
  }
  append(perks.legendary, owned.legendary, validMultiplier(owned.legendary));
  append(perks.rushHour, owned.rushHour, owned.rushHour?.factor ?? perks.rushHour.factor);
  combos(state).get(id).groups.forEach((group, index) => {
    if (group.owned || group.active) rows.push({ ...group, index });
  });
  return rows;
}

// Consume the usual Legendary draw so all later perk draws stay aligned.
// Only the purchase uses the real threshold and reveals the multiplier.
function strategicRoll(kind, ordinal, seed) {
  return rollPerks(kind, 0, rollStream(seed, kind, ordinal));
}

export function upcoming(state, kind, { rollSeed } = {}) {
  const free = kind === 'press' && !memo(state).counts.press;
  let ordinal = state.purchases[kind] || 0;
  return Array.from({ length: 3 }, (_, i) => ({
    owned: free && !i ? starterPerks(kind) : strategicRoll(kind, ordinal++, rollSeed),
  }));
}

function sumRates(state, links) {
  let units = 0n;
  for (const [id, link] of links) units += rateUnits(state.sites[id], link);
  return units;
}
// A single business can change the whole neighbourhood, but only when
// its links change. For collection and level changes only reprice that shop.
export function recordRates(state, id, applyAction) {
  const links = combos(state), link = links.get(id);
  const units = () => link ? rateUnits(state.sites[id], link) : 0n;
  const before = sumRates(state, links), others = before - units();
  applyAction();
  const after = combos(state);
  return [displayRate(before), displayRate(after === links ? others + units() : sumRates(state, after)), after.size];
}

export const villageRate = state => displayRate(sumRates(state, combos(state)));

// Compute both rates before display rounding, including neighbours affected
// indirectly when a Tower gains or loses a trade. Reuse the layout while idle.
export function projectedIncome(state, id, link, builtSite) {
  const siteDeltas = new Map();
  const cache = memo(state);
  // Only changed neighbours need repricing during a drag. A manual sale,
  // boost or action invalidates the baseline, as does a different layout.
  let before = cache.units;
  if (cache.links !== link.before || cache.priced !== cache.revision) {
    before = sumRates(state, link.before);
    if (cache.links === link.before) {
      cache.priced = cache.revision;
      cache.units = before;
    }
  }
  let delta = 0n;
  for (const key of link.repriced) {
    const site = state.sites[key], next = link.after.get(key);
    const difference = (next ? rateUnits(site, next) : 0n) - rateUnits(site, link.before.get(key));
    delta += difference;
    if (difference && next) siteDeltas.set(key, displayRate(difference));
  }
  if (link.newBuild && link.after.has(id)) {
    // The receipt knows the purchased site. A ghost always earns at 1×.
    const added = rateUnits(builtSite ?? { kind: id, level: 1 }, link);
    delta += added;
    siteDeltas.set(id, displayRate(added));
  }
  return {
    siteDeltas,
    rate: displayRate(before + delta),
    rateDelta: displayRate(delta),
    tenths: before ? (delta * 1000n) / before : null,
  };
}

export function comboPreview(state, id, plot, { rollSeed, boost = 1 } = {}) {
  const site = state.sites[id];
  if ((site?.kind ?? id) === 'vault') return null;
  const base = plot && !site && quote(state, id, boost);
  const rolled = rollSeed && base?.price ? strategicRoll(id, state.purchases[id] || 0, rollSeed) : undefined;
  const link = previewLinks(state.sites, catalog, combos(state), id, plot, rolled, base?.price === 0n);
  link.rolled = rolled;
  if (base) {
    link.baseOffer = base;
    link.offer = link.luck || link.construction ? placementQuote(state, id, boost, link) : base;
  }
  return Object.assign(link, projectedIncome(state, id, link));
}

// The LCM of cycle * [10..20] for every business. Sale periods are multiples
// of 50 ms and all speed factors are multiples of 1/4. This gives an exact
// common denominator even when subtracting nearly identical enormous rates.
const UNIT = 1_089_469_180_800n;
function displayRate(units) {
  const whole = units / UNIT;
  return whole > 1_000_000_000_000n || whole < -1_000_000_000_000n
    ? whole
    : Number(whole) + Number(units % UNIT) / Number(UNIT);
}
const levels = new Map(shops.map((kind) => [kind, new Map()]));
export function production(kind, level = 1, multiplier = 1) {
  return statsFor(kind, level, validMultiplier(multiplier)).stats;
}

const cycleScale = (level) => 1000 - Math.min(500, Math.floor(level / 3) * 50);

// Six bits for up to six trade types, supply and 0–2 quarter-speed steps.
const effectOf = link => link ? link.sponsorTypes * 8 + (link.sale ? 4 : 0) + (link.speed - 1) * 4 : 0;

// This coefficient is integral for every permitted cycle and speed.
const rateScale = (period, speed) => BigInt(Number(UNIT) * 1000 * speed / period);

// Avoid holding three extra large totals per high-level shop.
function largeStats(amount, batch, period, scale, loads) {
  return {
    batch, period,
    get capacity() { return amount * loads; },
    get rate() { return displayRate(batch * scale); },
  };
}

function statsFor(kind, level, multiplier, link) {
  const cache = levels.get(kind);
  const speed = link?.speed ?? 1;
  const effect = effectOf(link);
  // Two boosts together are at most 10,000.
  const key = Number.isSafeInteger(level) ? (level * 16384 + multiplier) * 64 + effect : NaN;
  let record = cache.get(key);
  if (!record) {
    const spec = catalog[kind];
    const amount = levelBatch(spec, level) * BigInt(multiplier);
    const period = spec.cycle * cycleScale(level);
    const loads = BigInt(spec.loads);
    const batch = link ? saleAmount(amount, link) : amount;
    const scale = rateScale(period, speed);
    const units = level < 2048 ? batch * scale : null;
    const stats = Object.freeze(units
      ? { batch, period: period / speed, capacity: amount * loads, rate: displayRate(units) }
      : largeStats(amount, batch, period / speed, scale, loads));
    if (cache.size >= 8) cache.delete(cache.keys().next().value);
    record = { amount, units, stats, period, speed, effect };
    cache.set(key, record);
  }
  return record;
}

export function siteProduction(site, level = site.level) {
  return statsFor(site.kind, level, productionFactor(site)).stats;
}

// Combine Local Supply and Sponsorship before rounding a sale once.
const sponsor = Array.from({ length: shops.length }, (_, i) => [
  BigInt(100 + perks.corporateSponsorship.percent) ** BigInt(i),
  100n ** BigInt(i + 1),
]);
export function saleAmount(batch, { sale = 0, sponsorTypes = 0 }) {
  if (!sale && !sponsorTypes) return batch;
  const [n, d] = sponsor[sponsorTypes];
  return (batch * (BigInt(100 + sale) * n) + d / 2n) / d;
}

// A large village can visit hundreds of levels per frame. Keep two sale
// variants per shop for drags. Both have the same capacity, so a till
// check can use either one without looking up neighbours.
const liveSales = new WeakMap();
function liveSale(site, link, level = site.level) {
  const { kind } = site;
  const factor = productionFactor(site);
  let sale = liveSales.get(site);
  if (sale && sale.level === level && sale.kind === kind && sale.factor === factor) {
    const effect = effectOf(link);
    if (!link || sale.effect === effect) return sale;
    if (sale.other?.effect !== effect) sale.other = statsFor(kind, level, factor, link);
    return sale.other;
  }
  const record = statsFor(kind, level, factor, link);
  if (level !== site.level) return record; // Upgrade preview
  sale = { kind, level, factor, ...record };
  liveSales.set(site, sale);
  return sale;
}

function rateUnits(site, link) {
  const sale = liveSale(site, link), { stats, units } = sale;
  return site.till && !site.auto && site.till >= stats.capacity ? 0n : units ?? stats.batch * rateScale(sale.period, sale.speed);
}
export function saleStats(state, id, level) {
  const site = state.sites[id];
  return liveSale(site, combos(state).get(id), level ?? site.level).stats;
}

export const baseBatch = site => liveSale(site).amount;
export const tillCapacity = site => liveSale(site).stats.capacity;
export const cyclePeriod = site => catalog[site.kind].cycle * cycleScale(site.level);

export function timeToSale(state, id) {
  const site = state.sites[id];
  const remaining = cyclePeriod(site) - site.elapsed;
  return remaining / combos(state).get(id).speed;
}

// One boundary for production, the roof marker and tap-to-bank.
export function tillFull(site) {
  return site.kind !== 'vault' && !site.auto && site.till > 0n && site.till >= tillCapacity(site);
}

export function tillFill(site) {
  const { till } = site;
  if (!till) return 0;
  const data = liveSale(site);
  if (data.held !== till) {
    const { capacity } = data.stats;
    data.held = till;
    data.fill = till >= capacity ? 1 : Number(till * 100000n / capacity) / 100000;
  }
  return data.fill;
}

// A confirmed purchase typically follows the same quote in the shop.
let lastOrder;
export function investment(kind, level, count = 1, discount = 0, limit = Infinity) {
  const levels = Math.max(0, Math.min(count, limit - level));
  if (
    lastOrder?.kind !== kind || lastOrder.level !== level ||
    lastOrder.levels !== levels || lastOrder.discount !== discount
  ) {
    let cost = 0n;
    for (let n = 1; n <= levels; n++) cost += levelPrice(catalog[kind], level + n, discount);
    lastOrder = { kind, level, levels, discount, cost };
  }
  return { cost: lastOrder.cost, levels };
}

export function upgradeQuote(state, id, count = 1) {
  const { kind, level } = state.sites[id];
  const discount = combos(state).get(id).upgrade;
  const limit = levelLimit(catalog[kind], state.sites.vault.level, discount);
  return { ...investment(kind, level, count, discount, limit), limit };
}

export function totals(state, overview = false) {
  let rate = 0n,
    bankedRate = 0n,
    ready = 0n,
    topLevel = 0,
    managers = 0;
  const links = combos(state);
  for (const [id, link] of links) {
    const site = state.sites[id];
    if (site.till) ready += site.till;
    topLevel = Math.max(topLevel, site.level);
    if (site.manager) managers++;
    const units = rateUnits(site, link);
    if (site.auto) bankedRate += units;
    else rate += units;
  }
  const banked = displayRate(bankedRate);
  const total = { rate: rate ? displayRate(rate + bankedRate) : banked, bankedRate: banked, ready, managers };
  if (overview) {
    total.topLevel = topLevel;
    total.buildings = links.size;
    total.counts = { ...memo(state).counts };
  }
  return total;
}

function credit(state, amount) {
  const room = vaultInfo(state).capacity - state.coins;
  const paid = room > 0n ? minimum(room, amount) : 0n;
  state.coins += paid;
  state.earned += paid;
  return paid;
}

function pay(state, cost) {
  if (state.coins < cost) return false;
  state.coins -= BigInt(cost);
  return true;
}

function checkReserve(site) {
  if (site.reserve && site.till <= tillCapacity(site)) delete site.reserve;
}

function collect(state, site) {
  const paid = credit(state, site.till);
  site.till -= paid;
  const sale = liveSales.get(site);
  if (sale) sale.held = 0n;
  checkReserve(site);
  return paid;
}

// A decision or an expiring boost can change who is producing and at
// what speed. Reuse the resulting schedule between those events.
function plan(state, data) {
  // Alternate sites and shared sale records, allocating nothing per tick.
  const work = data.running;
  let n = 0;
  data.expiry = Infinity;
  for (const [id, link] of combos(state)) {
    const site = state.sites[id];
    if (site.auto && site.till && collect(state, site)) data.revision++;
    const rush = site.perks.rushHour;
    if (rush) data.expiry = Math.min(data.expiry, rush.until);
    const record = liveSale(site, link);
    if (!site.auto && site.till >= record.stats.capacity) continue;
    work[n++] = site;
    work[n++] = record;
  }
  work.length = n;
  data.due = 0;
}

export function advance(state, now) {
  if (!Number.isSafeInteger(now) || now <= state.time) return;
  const data = memo(state), work = data.running;
  while (state.time < now) {
    if (!data.expiry || data.expiry === state.time) plan(state, data);
    const end = Math.min(data.expiry, now), dt = end - state.time;
    state.time = end;
    if (end < data.due) {
      for (let i = 0; i < work.length; i += 2) work[i].elapsed += dt * work[i + 1].speed;
    } else {
      let wait = Infinity, receipts = 0n;
      for (let i = work.length - 2; i >= 0; i -= 2) {
        const site = work[i], { period, stats, speed } = work[i + 1];
        site.elapsed += dt * speed;
        if (site.elapsed >= period) {
          let amount = stats.batch;
          if (site.elapsed < 2 * period) site.elapsed -= period;
          else {
            amount *= BigInt(Math.floor(site.elapsed / period));
            site.elapsed %= period;
          }
          if (site.auto) receipts += amount;
          else {
            data.revision++;
            const { capacity } = stats;
            site.till = minimum(capacity, site.till + amount);
            if (site.till === capacity) {
              site.elapsed = 0;
              work.splice(i, 2);
              continue;
            }
          }
        }
        wait = Math.min(wait, (period - site.elapsed) / speed);
      }
      if (receipts) state.overflow += receipts - credit(state, receipts);
      data.due = end + Math.ceil(wait);
    }
    // Settle all sales before releasing a shrinking till, including when
    // one offline update spans several overlapping boosts.
    if (end === data.expiry) {
      data.revision++;
      for (const id of data.links.keys()) {
        const site = state.sites[id], active = site.perks.rushHour;
        if (active?.until !== end) continue;
        if (active.next) site.perks.rushHour = active.next;
        else delete site.perks.rushHour;
        const capacity = tillCapacity(site);
        if (site.till >= capacity) {
          site.till -= credit(state, site.till - capacity);
          if (site.till > capacity) site.reserve = true;
          if (!site.auto) site.elapsed = 0;
        }
      }
    }
  }
  visitClock(state);
}

export function snap(kind, x, z) {
  const half = catalog[kind].size / 2;
  return [Math.round(x - half) + half, Math.round(z - half) + half];
}

// A design key means a new purchase. Only an instance id can exclude
// an occupied plot from its own collision test during a move.
export function obstruction(state, id, point, occupied) {
  const moving = state.sites[id], kind = moving?.kind ?? id;
  if (!Object.hasOwn(catalog, kind) || !Array.isArray(point) || point.length !== 2) return '부지를 골라 주세요';
  const half = catalog[kind].size / 2;
  for (const v of point)
    if (!Number.isFinite(v) || !Number.isInteger(v - half) || Math.abs(v) + half > LIMIT)
      return '건설 구역 밖이에요';
  // A restore inserts each plot once. Reserve its tiles only after
  // checking the entire square, so an invalid entry cannot block others.
  if (occupied) {
    const width = LIMIT * 2, side = half * 2;
    const start = point[0] + LIMIT - half + (point[1] + LIMIT - half) * width;
    const end = start + side * width;
    for (let j = start; j < end; j += width)
      for (let i = j; i < j + side; i++) if (occupied[i]) return '자리가 막혔어요';
    for (let j = start; j < end; j += width) occupied.fill(1, j, j + side);
    return '';
  }
  for (const site of memo(state).plots) {
    if (site === moving) continue;
    const gap = half + catalog[site.kind].size / 2;
    if (Math.abs(point[0] - site.plot[0]) < gap && Math.abs(point[1] - site.plot[1]) < gap)
      return site.name + ' 자리에 가려요';
  }
  return '';
}

// Count touching plots at each potential centre. Mark overlaps with 128.
const marks = new Uint8Array((2 * LIMIT + catalog.tower.size + 1) ** 2);
function lotCosts(state, kind) {
  const half = catalog[kind].size / 2, shift = LIMIT + half, width = 2 * shift + 1;
  marks.fill(0);
  for (const site of memo(state).plots) {
    const gap = half + catalog[site.kind].size / 2;
    const start = (shift + site.plot[1] - gap) * width + shift + site.plot[0] - gap;
    const size = 2 * gap, bottom = start + width * size;
    for (let i = 0; i <= size; i++) {
      marks[start + i]++;
      marks[bottom + i]++;
    }
    for (let j = start + width; j < bottom; j += width) {
      marks[j]++;
      marks[j + size]++;
      for (let i = j + size - 1; i > j; i--) marks[i] = 128;
    }
  }
  const bound = LIMIT - half;
  return (x, z) => Math.abs(x) > bound || Math.abs(z) > bound
    ? 128 : marks[(z + shift) * width + x + shift];
}

export function freePlot(state, kind, center, costAt = lotCosts(state, kind)) {
  const [x, z] = snap(kind, ...center);
  let best, score = Infinity;
  function consider(a, b) {
    let near = costAt(a, b);
    if (near >= 128) return;
    let cost = (a - center[0]) ** 2 + (b - center[1]) ** 2;
    while (near-- > 0) cost += 24;
    if (cost < score) {
      score = cost;
      best = [a, b];
    }
  }
  consider(x, z);
  const edge = LIMIT - catalog[kind].size / 2 + Math.max(Math.abs(x), Math.abs(z));
  for (let d = 1; d <= Math.min(LIMIT * 2, edge) && d * d <= score; d++) {
    for (let i = -d; i < d; i++) {
      consider(x + i, z - d);
      consider(x - i, z + d);
      consider(x - d, z - i);
      consider(x + d, z + i);
    }
  }
  return best;
}

// Alternate the two wings of the default diamond, working out from the Vault.
export function townLot(state, kind) {
  const [x, z] = state.sites.vault.plot;
  const dx = x > 0 ? -6 : 6, dz = z > 0 ? -6 : 6;
  const costAt = lotCosts(state, kind);
  // The six-tile grid preserves this initial half-tile alignment.
  const [u, v] = snap(kind, x - 0.25, z + 0.25);
  function suggest(a, b) {
    // Leave a plaza downhill of a Tower when possible.
    return kind === 'tower' && !costAt(a + 2, b + 2) ? [a + 2, b + 2] : [a, b];
  }
  for (let ring = 1; ring * 6 <= LIMIT * 2; ring++) {
    const a = u + ring * dx, b = v + ring * dz;
    for (let j = 0; j <= ring; j++) {
      const left = u + j * dx, right = v + j * dz;
      if (!costAt(left, b)) return suggest(left, b);
      if (j < ring && !costAt(a, right)) return suggest(a, right);
    }
  }
  return freePlot(state, kind, [x, z], costAt);
}

export function starterLot(state) {
  return memo(state).plots.length === 1 ? townLot(state, 'press') : null;
}

function label(text) {
  const value = typeof text === 'string' ? text.trim().replace(/\s+/g, ' ') : '';
  return value.length <= 20 ? value : value.match(/^.{0,20}/u)[0];
}

function openSite(kind, plot, name, perks) {
  return { kind, plot: [...plot], name, perks, level: 1, manager: false, auto: false, till: 0n, elapsed: 0 };
}

export function act(state, action, id, data, { random, boost = 1, rollSeed, perks: recorded } = {}) {
  const cache = memo(state);
  cache.revision++;
  if (action !== 'collect' && action !== 'toggle') cache.expiry = 0;
  function edit(key) {
    cache.layout = undefined;
    if (cache.links && key !== 'vault') cache.links = editCombos(state.sites, catalog, cache.links, key);
  }
  if (action === 'build') {
    if (!shops.includes(id) || obstruction(state, id, data)) return false;
    const bonus = placementBonuses(state.sites, catalog, id, data);
    const { price, chance } = placementQuote(state, id, boost, bonus);
    if (price > state.coins) return false;
    let perks;
    if (recorded) perks = { ...recorded };
    else if (!price) perks = starterPerks(id);
    else {
      const draw = random ?? (rollSeed ? rollStream(rollSeed, id, state.purchases[id] || 0) : Math.random);
      perks = rollPerks(id, chance, draw);
    }
    const title = catalog[id].title;
    let name = title;
    const taken = new Set();
    for (const site of cache.plots) taken.add(site.name);
    for (let i = 2; taken.has(name); i++) name = title + ' ' + i;
    const key = id + '-' + state.nextId++;
    state.coins -= price;
    if (price) state.purchases[id] = (state.purchases[id] || 0) + 1;
    state.sites[key] = openSite(id, data, name, perks);
    addPlot(cache, state.sites[key]);
    if (!state.rush) schedule(state);
    edit(key);
    return key;
  }
  if (!Object.hasOwn(state.sites, id)) return false;
  const site = state.sites[id];
  if (action === 'place') {
    if (obstruction(state, id, data)) return false;
    site.plot = [...data];
    edit(id);
    return true;
  }
  if (id === 'vault') {
    if (action !== 'upgrade-vault' || !pay(state, vaultInfo(state).fee)) return false;
    site.level++;
    return true;
  }
  const { kind, level } = site;
  switch (action) {
    case 'rush':
      return enterRush(state, id);
    case 'rush-win':
      if (!winRush(state, id, data)) return false;
      checkReserve(site);
      return true;
    case 'invest': {
      if (data !== 1 && data !== 5) return false;
      const { cost, levels } = upgradeQuote(state, id, data);
      if (!levels || !pay(state, cost)) return false;
      site.level += levels;
      checkReserve(site);
      // Preserve the fraction already worked when cycle speed changes.
      site.elapsed = Math.floor((4 * site.elapsed * cycleScale(site.level)) / cycleScale(level)) / 4;
      return true;
    }
    case 'hire':
      if (site.manager || !pay(state, catalog[kind].hire)) return false;
      site.manager = site.auto = true;
      collect(state, site);
      return true;
    case 'collect':
    case 'toggle': {
      // Changing who collects leaves the other shops on the same schedule.
      if (action === 'toggle') {
        if (!site.manager) return false;
        site.auto = !site.auto;
        if (!site.auto) {
          if (tillFull(site)) site.elapsed = cache.expiry = 0;
          return true;
        }
      }
      const paid = collect(state, site);
      if (cache.expiry > state.time && !cache.running.includes(site) && !tillFull(site)) {
        cache.running.push(site, liveSale(site, cache.links.get(id)));
        cache.due = 0;
      }
      return action === 'toggle' || paid;
    }
    case 'demolish':
      delete state.sites[id];
      if (!--cache.counts[kind]) delete cache.counts[kind];
      cache.plots.splice(cache.plots.indexOf(site), 1);
      if (cache.plots.length === 1) state.rush = null;
      else if (state.rush?.shop === id) {
        state.rush.shop = null;
        state.rush.spent = true;
      }
      edit(id);
      return true;
    default:
      return false;
  }
}

// Never use raw save data as object keys, markup, or model names.
export function restoreState(saved, now, size) {
  const state = newCompany(now);
  if (saved?.version !== state.version || !saved.sites?.vault) return state;
  const hall = saved.sites.vault, vault = state.sites.vault;
  if (!obstruction(state, 'vault', hall.plot)) vault.plot = hall.plot;
  vault.name = label(hall.name) || vault.name;
  // An earned Vault level needs about one decimal digit per 5.54 steps
  // in lifetime deposits. Bound corrupt input by its own size before a
  // large shift, without imposing a gameplay ceiling on real villages.
  vault.level = integer(hall.level, 1, 1, 100 + 6 * size);
  state.coins = minimum(dollars(saved.coins), vaultInfo(state).capacity);
  state.earned = dollars(saved.earned);
  state.overflow = dollars(saved.overflow);
  state.nextId = integer(saved.nextId, 1, 1, 1e12);
  state.time = integer(saved.time, now, 0, now);
  for (const kind of shops) {
    const paid = integer(saved.purchases?.[kind], 0, 0, 1e12);
    if (paid) state.purchases[kind] = paid;
  }
  const cache = memo(state), occupied = marks.fill(0);
  obstruction(state, 'vault', vault.plot, occupied);
  let starter = true;
  for (const id of Object.keys(saved.sites)) {
    const data = saved.sites[id];
    const kind = data?.kind;
    if (!shops.includes(kind)) continue;
    const index = Number(id.slice(kind.length + 1));
    if (!integer(index, 0, 1, 1e12) || id !== kind + '-' + index) continue;
    if (obstruction(state, kind, data.plot, occupied)) continue;
    const owned = restorePerks(data, starter, (boost) => restoreBoost(saved.rush, id, boost, state.time));
    if (owned.luckyLemon) starter = false;
    const site = openSite(kind, data.plot, label(data.name) || catalog[kind].title, owned);
    // A purchased level remains valid after moving away from a discount.
    const maxDiscount = kind === 'tower' || kind === 'news' ? 25 : 10;
    site.level = integer(data.level, 1, 1, levelLimit(catalog[kind], vault.level, maxDiscount));
    // Empty tills need only the cycle clock, even at very high levels.
    const capacity = data.full === true || data.till ? siteProduction(site).capacity : 0n;
    const held = data.full === true ? capacity : dollars(data.till);
    if (held <= capacity || (data.reserve === true && held <= capacity * BigInt(MAX_RUSH))) site.till = held;
    if (site.till > capacity) site.reserve = true;
    // Speed bonuses produce exact quarter milliseconds, even across many short ticks.
    if ((data.auto || !site.till || site.till < capacity) && typeof data.elapsed === 'number')
      site.elapsed = integer(data.elapsed * 4, 0, 0, cyclePeriod(site) * 4 - 1) / 4;
    site.manager = data.manager === true;
    site.auto = site.manager && data.auto === true;
    addPlot(cache, site);
    state.sites[id] = site;
    state.nextId = Math.max(state.nextId, index + 1);
  }
  restoreVisits(state, saved.rush, now);
  advance(state, now);
  return state;
}
