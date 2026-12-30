// Keys are stable save IDs. Percentages belong to the building that can
// roll the perk. The kinds needed to activate it are a separate rule.
export const legendaryTiers = [
  { multiplier: 100, percent: 1 },
  { multiplier: 25, percent: 9 },
  { multiplier: 10, percent: 90 },
];
const ODDS_STEP = 10, MAX_HALVINGS = 4;
export const perks = {
  legendary: {
    name: '전설',
    effect: 'multiplier',
    tiers: legendaryTiers,
    odds: { press: 5, news: 4.5, pizza: 4, coffee: 3.5, market: 1.5, factory: 0.5, tower: 0.1 },
  },
  rushHour: { name: '러시 아워', effect: 'multiplier', factor: 10, duration: 600000 },
  luckyLemon: { name: '행운의 레몬', source: 'press', effect: 'luck', percent: 50 },
  lemonadeRow: {
    name: '레몬에이드 거리',
    kinds: ['press', 'press', 'press'],
    odds: { press: 40 },
    effect: 'speed',
    percent: 50,
  },
  lunchRush: {
    name: '점심 러시',
    kinds: ['pizza', 'coffee'],
    recipients: ['factory', 'tower'],
    odds: { pizza: 35, coffee: 25 },
    effect: 'speed',
    percent: 25,
  },
  morningEdition: {
    name: '조간 신문',
    kinds: ['news', 'tower'],
    odds: { news: 40, tower: 15 },
    effect: 'upgrade',
    percent: 15,
  },
  localSupply: {
    name: '지역 공급',
    kinds: ['factory', 'market'],
    odds: { factory: 20, market: 30 },
    effect: 'sale',
    percent: 20,
  },
  industrialSupply: {
    name: '산업 공급',
    odds: { factory: 30, market: 20 },
    effect: 'upgrade',
    percent: 10,
  },
  // Recomputed from the layout, never rolled or copied into a save.
  corporateSponsorship: {
    name: '기업 후원',
    effect: 'sponsorship',
    percent: 31,
  },
};
for (const [key, rule] of Object.entries(perks)) rule.key = key;
export const recipes = Object.values(perks).filter(rule => rule.odds && !rule.tiers);
export const RUSH_TIME = perks.rushHour.duration;
export const RUSH_FACTOR = perks.rushHour.factor;
const tiers = legendaryTiers.map(tier => tier.multiplier);
export const validMultiplier = (value) => (tiers.includes(value) ? value : 1);

export function legendaryChance(kind, purchases, boost) {
  const steps = Math.min(MAX_HALVINGS, Math.floor(purchases / ODDS_STEP));
  return Math.min(1, (perks.legendary.odds[kind] * boost) / (100 * 2 ** steps));
}

export const starterPerks = kind => kind === perks.luckyLemon.source ? { luckyLemon: true } : {};

// One deterministic stream per village, design and paid purchase number.
// Opening the shop, moving a ghost and loading a save never advance it.
// Lucky Lemon changes the threshold on the same draw.
export function rollStream(seed, kind, ordinal) {
  let x = 2166136261;
  for (const c of seed + '/' + kind + '/' + ordinal) x = Math.imul(x ^ c.charCodeAt(0), 16777619);
  return () => {
    x = (x + 0x6d2b79f5) | 0;
    let t = Math.imul(x ^ (x >>> 15), x | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Legendary always takes the first draw, even when previews hide its tier.
// Each eligible neighbour perk gets its own draw in catalogue order.
export function rollPerks(kind, chance, random) {
  const owned = {};
  if (!perks.legendary.odds[kind]) return owned;
  const draw = random();
  if (draw < chance) {
    let cumulative = 0;
    for (const { multiplier, percent } of legendaryTiers) {
      cumulative += percent;
      if (draw < (chance * cumulative) / 100) {
        owned.legendary = multiplier;
        break;
      }
    }
  }
  for (const { key, odds } of recipes) {
    if (!odds[kind] || random() >= odds[kind] / 100) continue;
    owned[key] = true;
  }
  return owned;
}

export function restorePerks({ kind, perks: saved }, starter, restoreBoost) {
  if (!saved) return {};
  const owned = {};
  const factor = validMultiplier(saved.legendary);
  if (factor > 1) owned.legendary = factor;
  const rush = saved.rushHour && restoreBoost(saved.rushHour);
  if (rush) owned.rushHour = rush;
  if (starter && kind === perks.luckyLemon.source && saved.luckyLemon === true) owned.luckyLemon = true;
  for (const { key, odds } of recipes) {
    if (odds[kind] && saved[key] === true) owned[key] = true;
  }
  return owned;
}

export function productionFactor(site) {
  const owned = site.perks;
  if (!owned) return 1;
  const { legendary, rushHour } = owned;
  return (legendary ? validMultiplier(legendary) : 1) * (rushHour ? rushHour.factor ?? RUSH_FACTOR : 1);
}
