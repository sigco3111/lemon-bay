import { icon } from './art.js';
import { escape, compactCash, htmlList } from './format.js';
import {
  catalog,
  buildingPerks,
  combos,
  comboPreview,
  investment,
  upgradeQuote,
  cyclePeriod,
  baseBatch,
  saleAmount,
  saleStats,
} from '../mechanics/economy.js';
import { COMBO_RANGE } from '../mechanics/combos.js';
import { perks } from '../mechanics/perks.js';
import { levelPrice } from '../mechanics/progression.js';
import { clockText, bolt, pinAt } from './rush-ui.js';

const { corporateSponsorship, lunchRush, industrialSupply, lemonadeRow } = perks;
const range = COMBO_RANGE + '칸';
const metrics = {
  speed: ['clock', '속도'],
  sale: ['coin', '판매당'],
  upgrade: ['up', '업그레이드 비용'],
  luck: ['sparkle', '전설 확률'],
  multiplier: ['sparkle', '판매·수용량'],
  sponsorship: ['trend', '판매당'],
};
const sponsorStep = 1 + corporateSponsorship.percent / 100;
function amount({ effect, percent, factor }, types = 0) {
  if (effect === 'luck') return '높음';
  if (effect === 'sponsorship') return Number((sponsorStep ** types).toFixed(2)) + '×';
  return factor ? factor + '×' : (effect === 'upgrade' ? '−' : '+') + percent + '%';
}
const luckDescription = '근처에 새로 짓는 건물이 전설이 될 확률이 높아져요.';
const effectText = (recipe, types) => recipe.source ? luckDescription
  : metrics[recipe.effect][1] + ' ' + amount(recipe, types);
export function badge({ duration, effect }) {
  const style = duration ? 'timed' : effect === 'sponsorship' ? 'sale perk-sponsorship' : effect;
  return `<span aria-hidden="true" class="perk perk-${style}">${duration ? bolt : icon(metrics[effect][0])}</span>`;
}
const names = ({ sites }, ids) =>
  htmlList(ids.slice(0, 2), (key, i) => (i ? ' &amp; ' : '') + escape(sites[key].name)) +
  (ids.length > 2 ? ' 외 ' + (ids.length - 2) + '곳' : '');
const shops = (n) => n + '곳';

function coverage({ sponsorTypes, missing }) {
  return sponsorTypes + '/' + (sponsorTypes + missing.length) + '종';
}
const row = (key, value) => `<div class="inspect-fact"><span>${key}</span><b>${value}</b></div>`;
const rule = text => `<p>${text}</p>`;

// Screen readers get the same requirements and sources as the inspector,
// with a short caption in place of the rule and individual fact rows.
function describe(state, id, group, inspect = false) {
  const { recipe, owned, partners, providers, serves, active, outgoingOnly } = group;
  if (recipe.source) return inspect ? rule(luckDescription) : luckDescription;
  if (recipe === corporateSponsorship) {
    const types = coverage(group);
    const missing = owned && group.missing.map(k => catalog[k].title).join(', ');
    const from = owned ? '' : names(state, partners);
    if (!inspect) return owned ? types + (missing ? ' · 부족: ' + missing : ' · 모든 종류 있음')
      : from + '에서 · ' + types;
    return (owned ? '' : row('출처', from)) + row('가게 종류', types) + (missing ? row('부족', missing) : '') +
      rule(owned ? `가게 종류가 다를 때마다 판매가 ${sponsorStep}배가 돼요. 가게는 가장 강한 타워 보너스를 써요.`
        : '가장 강한 타워 보너스 하나만 적용돼요.');
  }
  if (recipe === industrialSupply) {
    const from = names(state, providers);
    const help = '근처 건설·업그레이드 비용이 ' + recipe.percent + '% 줄어요';
    if (!inspect) return owned ? help + (from ? ' · ' + from + '도' : '') : from + '에서';
    return (from ? row('출처', from) : '') + (owned ? row('지원', shops(partners.length)) : '') +
      rule(help + '. 공급자는 하나만 인정돼요.');
  }
  if (recipe === lemonadeRow) {
    const count = partners.length + 1;
    if (inspect) return (active ? row('이 줄에서', names(state, partners)) : row('범위 안 가판대', count + '/3')) +
      rule(`가판대 하나가 다른 둘과 ${range} 안에 있어야 해요. 특전은 하나만 있으면 되고, 일직선일 필요는 없어요.`);
    if (!active) return `${count}/3 가판대 · ${range} 안에 ${3 - count}개 더 놓기`;
  }
  const needs = !active || outgoingOnly;
  let facts;
  if (needs) {
    const other = recipe.kinds.find(k => k !== state.sites[id].kind);
    const partner = catalog[other].title;
    facts = inspect ? row('필요', partner) : `${range} 안에 ${partner} 필요`;
  } else {
    const pairs = serves ? group.near : partners;
    const sources = names(state, owned ? pairs : pairs.filter(k => state.sites[k].perks[recipe.key]));
    const label = owned ? '함께' : '출처';
    facts = inspect ? row(label, sources) : label + ' ' + sources;
  }
  if (serves?.length) {
    if (inspect) facts += row('강화', names(state, serves));
    else {
      const help = shops(serves.length) + ' 강화';
      return needs ? help + ' · ' + facts : facts + ' · ' + help;
    }
  }
  if (!inspect) return facts;
  if (recipe === lunchRush) return facts + rule('피자와 커피는 서로 속도를 올려요. 이 특전이 있는 가게는 근처 공장과 타워도 빠르게 해요.');
  return facts + rule(recipe === perks.morningEdition
    ? '타워 근처에 신문 가판대를 놓으세요. 둘 다 업그레이드 비용이 줄어요.'
    : '슈퍼마켓과 공장을 짝지으세요. 둘 다 판매당 수익이 늘어요.');
}

export const priceChange = (a, b) => compactCash(a) + ' → ' + compactCash(b);
function result(state, id, { recipe, active, outgoingOnly }, count, quote) {
  if (outgoingOnly) return '근처에만 적용';
  if (!active) return '비활성';
  if (recipe.source) return '영구';
  const site = state.sites[id], link = combos(state).get(id);
  if (recipe.effect === 'upgrade') {
    const { cost, levels } = quote ?? upgradeQuote(state, id, count);
    if (!levels) return '금고 한도';
    const full = investment(site.kind, site.level, levels, link.upgrade - recipe.percent).cost;
    return count ? compactCash(full - cost) + ' 절약' : priceChange(full, cost);
  }
  const actual = saleStats(state, id);
  if (recipe.effect === 'speed') return cyclePeriod(site) / 1000 + 's → ' + actual.period / 1000 + 's';
  const without = recipe === corporateSponsorship ? { sale: link.sale } : { sponsorTypes: link.sponsorTypes };
  return priceChange(saleAmount(baseBatch(site), without), actual.batch);
}

// One comparison feeds both the map and the expanded receipt. The rate is
// separate because a full till stops income without cancelling the perk.
const neutral = { speed: 1, sale: 0, sponsorTypes: 0, upgrade: 0 };
export function impactFacts(site, old = neutral, next, write, showPrice = true) {
  function compare(title, a, b, format, lower = false) {
    const tone = a === b ? '' : (lower ? b < a : b > a) ? 'gain' : 'loss';
    write(title, format(a), format(b), tone);
  }
  if (old.speed !== next.speed) {
    const period = cyclePeriod(site);
    compare('판매 주기', period / old.speed, period / next.speed, ms => ms / 1000 + 's', true);
  }
  if (old.sale !== next.sale || old.sponsorTypes !== next.sponsorTypes) {
    const batch = baseBatch(site);
    compare('판매당', saleAmount(batch, old), saleAmount(batch, next), compactCash);
  }
  if (old.upgrade !== next.upgrade) {
    const price = pct => levelPrice(catalog[site.kind], site.level + 1, pct);
    compare('할인', old.upgrade, next.upgrade, pct => pct + '%');
    if (showPrice) compare('다음 업그레이드', price(old.upgrade), price(next.upgrade), compactCash, true);
  }
}

export function placementLabels(state, preview, tags = new Map()) {
  const { combo: link, id } = preview;
  function add(key, text, tone = 'gain') {
    const facts = tags.get(key), fact = { text, tone };
    if (facts) facts.push(fact);
    else tags.set(key, [fact]);
  }
  for (const key of new Set([...link.gained, ...link.lost])) {
    const site = state.sites[key], next = link.after.get(key);
    if (!site) {
      if (next.speed > 1 && key !== 'press') add(key, '속도 +' + Math.round(100 * (next.speed - 1)) + '%');
      if (next.sponsorTypes) add(key, amount(corporateSponsorship, next.sponsorTypes) + ' 판매당');
      if (next.sale) add(key, '판매 +' + next.sale + '%');
      if (next.upgrade && next.upgrade !== link.construction) add(key, '업그레이드 −' + next.upgrade + '%');
      continue;
    }
    impactFacts(site, link.before.get(key), next, (title, from, to, tone) => {
      const change = from + ' → ' + to;
      if (title === '할인') add(key, '업그레이드 할인 ' + change, tone);
      else if (title === '판매 주기') add(key, change, tone);
      else add(key, from === to ? '판매가 동일' : '판매당 ' + change, tone);
    }, false);
  }
  if (link.newBuild && link.construction && link.offer && link.baseOffer.price !== link.offer.price)
    add(id, priceChange(link.baseOffer.price, link.offer.price) + ' 건설');
  return tags;
}

// A stand can complete the row at either end. Use the same resolved groups
// as production, even when a full till masks the income change.
export function rowHint(preview) {
  if (preview.kind !== 'press' || !preview.combo || preview.inspect) return '';
  const change = preview.combo.changes.find((c) => c.recipe === lemonadeRow);
  if (change?.gained.includes(preview.id)) return `레몬에이드 거리 · ${change.recipe.percent}% 빨라짐`;
  if (change?.lost.includes(preview.id)) return '레몬에이드 거리 해제';
  return '';
}

function perkStatus(group) {
  const { recipe, active, owned, outgoingOnly } = group;
  if (recipe === corporateSponsorship) return coverage(group);
  if (recipe === lemonadeRow && !active) return `${group.partners.length + 1}/3 가판대`;
  if (recipe.source) return '새 유료 건설';
  if (outgoingOnly) return '근처 가게 도움';
  if (!active) return '비활성';
  if (owned) return '작동 중';
  return '근처 가게에서';
}

export function perkSection(state, id, count, quote) {
  const cards = htmlList(buildingPerks(state, id), group => {
    const { recipe, until, index, sponsorTypes } = group;
    const fixed = !!recipe.factor;
    const tag = fixed ? 'div' : 'button';
    const action = fixed ? '' : `data-do="inspect" data-id="${id}" data-n="${index}"`;
    const status = until ? `<time data-rush-time>${clockText(until - state.time)}</time>`
      : fixed ? '영구' : perkStatus(group);
    const detail = fixed ? '' : `<span class="sr">특전 정보. ${describe(state, id, group)}. ${result(state, id, group, count, quote)}</span>`;
    return `<${tag} class="combo-card${fixed || group.active ? ' linked' : ''}${fixed ? ' multiplier' : ''}${until ? ' timed' : ''}" ${action}>
      ${badge(recipe)}<span><b>${recipe.name}</b><small>${status}</small></span>
      <span><b>${amount(recipe, sponsorTypes)}</b><small>${metrics[recipe.effect][1]}</small></span>
      ${fixed ? '' : icon('focus')}${detail}</${tag}>`;
  });
  return `<section class="perks" aria-label="특전"><h3>특전</h3>
    ${cards || '<small>아직 특전이 없어요.</small>'}</section>`;
}

export function inspectionMarkup(state, preview) {
  const { id, group, combo } = preview;
  const choices = htmlList(combo.groups, (item, i) => !item.owned && !item.active ? ''
    : `<button data-do="inspect" data-id="${id}" data-n="${i}" aria-pressed="${item === group}" class="${item.active ? 'linked' : 'inactive'}">${badge(item.recipe)}${item.recipe.name}</button>`);
  const { recipe } = group;
  const effect = recipe.source ? '' : `<div class="inspect-effect"><b>${effectText(recipe, group.sponsorTypes)}</b><strong>${result(state, id, group)}</strong></div>`;
  return `<div class="inspect-title"><b>${escape(state.sites[id].name)}</b><span>${range}</span>
    <button class="tool" data-do="cancel" aria-label="정보 닫기">${icon('x')}</button></div>
    <div class="inspect-choices">${choices}</div>
    <div role="status">${effect}
    ${describe(state, id, group, true)}</div>`;
}

export function perkNames(state, id, discovery = false) {
  return buildingPerks(state, id).map(({ recipe, owned, active, sponsorTypes, outgoingOnly }) => {
    const { name, factor, source } = recipe;
    if (factor) return name + ' ' + factor + '×';
    if (discovery && !owned) return name + ' (공유)';
    if (!active) return name + ' (비활성)';
    return source || discovery ? name : name + ' ' + amount(recipe, sponsorTypes) + (outgoingOnly ? ' 근처' : '');
  }).join(' · ');
}

export function holdingCombo(state, id) {
  const names = perkNames(state, id);
  return names ? `<strong class="holding-combo"> · ${names}</strong>` : '';
}

export function comboLoss(state, id) {
  const losses = new Map();
  function warn(recipe, message) {
    const prior = losses.get(recipe);
    losses.set(recipe, prior ? prior + ' ' + message : message);
  }
  for (const { recipe, owned, until } of buildingPerks(state, id)) {
    if (!owned) continue;
    if (recipe.factor) {
      warn(recipe, until ? '남은 ' + amount(recipe) + ' 효과가 끝나요.'
        : '전설 ' + amount(recipe) + ' 보너스를 영구히 잃어요.');
    } else if (recipe === industrialSupply) {
      warn(recipe, '이 가게는 더 이상 근처 건설·업그레이드 비용을 깎지 못해요.');
    } else if (recipe.source) {
      warn(recipe, '근처 새 건물은 전설이 될 추가 확률을 잃어요. 이미 지은 가게는 배수를 유지해요.');
    } else if (recipe.odds) warn(recipe, '이 가게의 ' + effectText(recipe) + ' 특전을 잃어요.');
  }
  const preview = comboPreview(state, id);
  for (const { recipe, lost } of preview.changes) {
    if (!lost.length) continue;
    if (recipe === corporateSponsorship) {
      const changes = lost.slice(0, 2).map(k => {
        const multiplier = links => amount(recipe, links.get(k).sponsorTypes);
        return `${escape(state.sites[k].name)} ${multiplier(preview.before)} → ${multiplier(preview.after)}`;
      });
      if (lost.length > 2) changes.push(shops(lost.length - 2) + '도 덜 벌어요');
      warn(recipe, changes.join(' · '));
      continue;
    }
    const effect =
      recipe.effect === 'upgrade' ? recipe.percent + '% 업그레이드 할인' : effectText(recipe) + ' 보너스';
    warn(recipe, `${names(state, lost)}: ${effect} 사라짐`);
  }
  if (!losses.size) return '';
  const lines = htmlList(losses, ([recipe, message]) =>
    `<p class="combo-loss">${badge(recipe)}<span><b>${recipe.name}</b>${message}</span></p>`);
  return `${lines}<button class="keep-perk" data-do="move" data-id="${id}">${icon('move')}대신 옮기기</button>`;
}

// Only the selected perk and its partners appear during inspection.
export function comboPins(container, state) {
  const pins = [];
  return {
    update({ id: selected, group }) {
      const { recipe, partners, active, sponsorTypes, outgoingOnly } = group;
      const effect = effectText(recipe, sponsorTypes) + (outgoingOnly ? ' 근처' : '');
      const glyph = badge(recipe);
      while (pins.length > partners.length + 1) pins.pop().remove();
      for (const [i, id] of [selected, ...partners].entries()) {
        const pin = pins[i] ?? document.createElement('button');
        pin.dataset.id = id;
        pin.className = !i ? 'inspected' : active ? 'active' : 'near';
        pin.setAttribute('aria-label', `${state.sites[id].name} 정보 · ${recipe.name} ${effect}`);
        pin.innerHTML = i && !active ? '2/3' : glyph;
        if (!pins[i]) {
          pin.disabled = true;
          pins.push(pin);
          container.append(pin);
        }
      }
    },
    position(project, zoom) {
      const scale = Math.max(0.55, Math.min(1, innerHeight / (zoom * 44)));
      for (const pin of pins) {
        const [x, y] = project(pin.dataset.id);
        pinAt(pin, x, y, scale);
      }
    },
  };
}
