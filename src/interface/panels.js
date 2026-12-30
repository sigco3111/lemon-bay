import {
  catalog, shops, businesses, upgradeQuote, production, saleStats, placementQuote,
  vaultInfo, upcoming,
} from '../mechanics/economy.js';
import { icon, employeeFor } from './art.js';
import { badge, perkSection, comboLoss, holdingCombo } from './combo-ui.js';
import { rushCard } from './rush-ui.js';
import { vaultTerms, levelLimit, nextMilestone } from '../mechanics/progression.js';
import { perks } from '../mechanics/perks.js';
import { cash, compactCash, escape, htmlList } from './format.js';

const cost = (value) => `<span class="cost" aria-label="${cash(value)}">${compactCash(value)}</span>`;
const div = (css, body) => `<div class="${css}">${body}</div>`;
// The hidden price goes directly back through BigInt, even for thousands of digits.
const priceCode = n => n >= 2 ** 512 ? '0x' + n.toString(16) : n;
const button = (action, id, css, inside, price = 0, label) =>
  `<button type="button" class="key ${css}" data-do="${action}" data-id="${id}" ${label ? `aria-label="${label}"` : ''} ${price ? `data-price="${priceCode(price)}"` : ''}>${inside}</button>`;
const tool = (action, glyph, label, id = '') =>
  `<button type="button" class="tool" data-do="${action}" data-id="${id}" aria-label="${label}">${icon(glyph)}${action === 'map' ? icon('home') : ''}</button>`;

export function interfaceMarkup() {
  return `
  <div id="bubbles" aria-hidden="true"></div>
  <button id="first-stand" data-do="build" data-id="press" hidden>
    <span>${icon('press')}<span>레몬에이드 가판대<b>무료 건설</b></span></span>
  </button>
  <button class="identity corner" data-do="town" aria-label="마을 중앙으로">
    ${icon('lemon')}
    <span class="nameplate"><span class="headline">레몬 베이</span>
      <span class="income">${icon('trend')}<span id="rate"></span></span>
    </span>
  </button>
  <button class="wallet corner" data-do="open" data-id="vault" aria-label="금고 열기">
    ${icon('vault')}
    <span class="balance"><span class="limit">Vault 1</span><b class="money"></b><span class="unit" hidden></span></span>
  </button>
  <button id="crew" class="launch corner" data-do="open" data-id="crew" aria-description="직원 고용·방문" hidden>
    <span class="medal">${icon('crew-drill')}${icon('crew-mine')}</span><span class="label">직원</span>
  </button>
  <nav aria-label="마을 조작" class="toolbelt">
    ${tool('map', 'map', '지도 보기 (1)')}
    <a class="tool" href="./wiki/" target="_blank" rel="noopener" aria-label="레몬 베이 위키 (새 탭에서 열림)">${icon('book')}</a>
    ${tool('out', 'minus', '축소')}${tool('in', 'plus', '확대')}
  </nav>
  <button class="launch corner" id="shop" data-do="open" data-id="shop">
    <span class="medal">${icon('press')}</span><span class="label">상점</span>
  </button>
  <span id="row-hint" role="status" hidden></span>
  <div id="income-changes" hidden></div>
  <div id="combo-pins" aria-hidden="true"></div>
  <section id="combo-inspection" aria-label="특전 정보" hidden></section>
  <div id="placement" hidden>
    <div class="instructions" role="status" hidden><span class="plot-tip"></span></div>
    <div class="drop-actions">${button('cancel', '', 'ivory', icon('x'))}
      <div><b></b><span class="hint"></span></div> ${button('confirm', '', 'green', '')}
    </div>
  </div>`;
}

// Show the amount of one sale next to its interval everywhere the player
// compares businesses. Keep the unit attached to the number on small screens.
function earnings({ batch, period }) {
  const seconds = Math.round(period) / 1000;
  return `<span class="earnings">${icon('coin')}<b aria-label="${cash(batch)}">${compactCash(batch)}</b><span><span aria-hidden="true">/ </span><span class="sr">${seconds}초마다 </span>${seconds}초</span></span>`;
}

function forecast(state, kind, rules) {
  const slots = htmlList(upcoming(state, kind, rules), ({ owned }, i) => {
    const rewards = Object.keys(owned).map(key => perks[key]);
    const detail = rewards.map(perk => perk.name).join(' + ') || '아직 예고된 특전 없음';
    return `<span class="roll" role="img" aria-label="${i + 1}. ${detail}">${htmlList(rewards, badge)}</span>`;
  });
  return div('rolls', '<b>다음 3</b>' + slots);
}

function store(state, rules) {
  // Feature once on open. A possible discount allows entry to placement,
  // where the actual plot sets the price.
  const discount = Object.values(state.sites).some(s => s.perks?.industrialSupply)
    && { construction: perks.industrialSupply.percent };
  let best, highest;
  const offers = shops.map((kind, i) => {
    const { count, price } = placementQuote(state, kind);
    const minimum = discount ? placementQuote(state, kind, 1, discount).price : price;
    // Highest affordable price wins, otherwise the cheapest future build.
    const score = minimum <= state.coins ? price : -minimum;
    if (!i || score > highest) {
      best = i;
      highest = score;
    }
    return { kind, price, count, minimum };
  });
  if (best) offers.unshift(offers.splice(best, 1)[0]);
  const cards = htmlList(offers, ({ kind, price, count, minimum }, i) => {
    const { title, size, color } = catalog[kind];
    const stats = production(kind);
    const priceLabel = price ? cost(price) + ' 건설' : '무료 건설';
    return `<article class="product ${color}${i ? '' : ' featured'}">
      ${div('artboard', icon(kind))}
      <div class="product-name">
        <h3>${title}</h3>
        <small>${size}×${size} 칸${count ? '<span>' + count + '개 건설됨</span>' : ''}</small>
      </div>
      <div class="shop-stats">
        ${earnings(stats)}
        <span class="capacity">수용량 <b>${cash(stats.capacity)}</b></span>
      </div>
      ${button('build', kind, 'green', priceLabel, minimum, title + ' 건설 · ' + (price ? cash(price) : '무료'))}
      ${forecast(state, kind, rules)}
    </article>`;
  });
  return div('storefront', cards);
}

export function employee(state, id, small = false, detailsOnly = false) {
  const { kind, auto, manager, name, level } = state.sites[id];
  const { hire, color } = catalog[kind];
  const status = auto ? '자동 수금' : '일시정지';
  const building = escape(name);
  const action = manager
    ? button('toggle', id, auto ? 'ivory' : 'green', auto ? '중지' : '재개')
    : button('hire', id, small ? 'ivory' : 'green', cost(hire) + ' 고용', hire);
  const title = manager ? employeeFor(id).name : small ? '자동 수금' : building;
  const caption = small ? (manager ? status : '자리를 비워도') : manager ? building : '레벨 ' + level;
  const visit =
    manager && !small
      ? `<span class="status${auto ? ' working' : ''}">${status}</span>` +
        tool('visit-employee', 'focus', building + '에서 ' + title + ' 방문', id)
      : '';
  const details = div('employee-name', `<b>${title}</b><small${small && auto ? ' class="working"' : ''}>${caption}</small>`) +
    visit + action;
  if (detailsOnly) return details;
  const image = manager
    ? `<div class="portrait" data-employee="${id}" aria-hidden="true"></div>`
    : div('portrait', icon(small ? 'hire' : kind));
  return div('employee ' + color + (manager ? '' : ' vacancy'), image + details);
}

function roster(state) {
  const sites = businesses(state);
  if (!sites.length) return '<p class="empty">가판대를 지으면 직원을 고용할 수 있어요.</p>';
  const hired = [], vacancies = [];
  for (const id of sites) (state.sites[id].manager ? hired : vacancies).push(id);
  const section = (title, ids) => !ids.length ? '' :
    `<section><h3>${title} <span>${ids.length}</span></h3>
      ${htmlList(ids, id => employee(state, id))}</section>`;
  return `<div class="roster">
    ${section('직원', hired)}
    ${section('채용 중', vacancies)}
  </div>`;
}

function siteTools(id) {
  return `<div class="site-actions">
    ${tool('locate', 'focus', '지도에서 찾기', id)}
    ${tool('move', 'move', '건물 이동', id)}
    ${id === 'vault' ? '' : tool('remove', 'demolish', '건물 철거', id)}
  </div>`;
}

function hall(state) {
  const level = state.sites.vault.level;
  const current = vaultInfo(state), { fee, capacity } = current;
  const next = vaultTerms(level + 1);
  const unlock = ({ maxLevel, limit }) => maxLevel ? '상점 레벨 ' + maxLevel : '업그레이드당 ' + cash(limit);
  const caps = htmlList(shops, kind => {
    const spec = catalog[kind];
    return `<li><span>${spec.title}</span><b>${levelLimit(spec, level)} → ${levelLimit(spec, level + 1)}</b></li>`;
  });
  const holdings = htmlList(businesses(state), id => {
    const { kind, name, level } = state.sites[id];
    return `<button class="holding" data-do="open" data-id="${id}">${icon(kind)}` +
      `<span>${escape(name)}<small>레벨 ${level}${holdingCombo(state, id)}</small></span>` +
      `<b data-ready="${id}"></b>${icon('arrow')}</button>`;
  });
  return `<div class="vault-overview royal">
    ${div('artboard', icon('vault'))}
    <div class="vault-balance">
      <div><span>금고 레벨 ${level}</span><strong id="stored"></strong>
        <small>/ ${cash(capacity)}</small></div>
      ${siteTools('vault')}
    </div>
    <div class="totals">
      <div>수금 대기<b id="pending"></b></div>
      <div>직원 입금<b id="automated"></b></div>
    </div>
  </div>
  <section class="vault-upgrade">
    <div class="vault-room"><div class="progress" aria-hidden="true"><i id="vault-fill"></i></div><span id="full-in"></span></div>
    <div class="vault-next"><div><h3>금고 레벨 ${level + 1}</h3><small>최대 ${cash(next.capacity)}</small></div>
      ${button('upgrade-vault', 'vault', 'green', cost(fee) + ' 업그레이드', fee, '금고 업그레이드 · ' + cash(fee))}
    </div>
    <details><summary>${unlock(current)} → ${unlock(next)}</summary>
      <small>할인 전 상점 한도예요. 레벨은 각각 구매해요.</small>
      <ul>${caps}</ul>
    </details>
  </section>
  <div class="holdings">
    ${holdings || button('open', 'shop', 'green', '상점 가기')}
  </div>`;
}

function upgrade(state, id, count, { cost: price, levels, limit }) {
  const { level, auto, kind } = state.sites[id];
  if (!levels) return `<footer class="max-level">
    <span>레벨 ${level} 도달<small>금고를 업그레이드하면 레벨이 더 열려요</small></span>
    ${button('open', 'vault', 'green', '금고 보기')}</footer>`;
  const next = level + levels,
    stats = saleStats(state, id, next);
  const remaining = limit - level;
  const milestone = nextMilestone(catalog[kind], level);
  const pay = compactCash(saleStats(state, id, milestone).batch);
  function option(n) {
    const gain = Math.min(n, remaining);
    return `<button type="button" data-do="count" data-n="${n}" aria-label="${gain}레벨" aria-pressed="${n === count}">+${gain}</button>`;
  }
  return `<footer>
    <div class="next-level">
      <b>레벨 ${next}</b><small class="milestone">레벨 ${milestone}에서 판매당 ${pay}</small>
      <div>${earnings(stats)}${auto ? '' : `<span class="capacity">최대 ${compactCash(stats.capacity)}</span>`}</div>
    </div>
    ${remaining > 1 ? `<div class="quantities" role="group" aria-label="업그레이드 단위">${option(1)}${option(5)}</div>` : ''}
    ${button('invest', id, 'green', cost(price) + ' 업그레이드', price)}
  </footer>`;
}

function management(state, id, count) {
  const { kind, level, auto } = state.sites[id];
  const quote = upgradeQuote(state, id, count);
  const stats = saleStats(state, id);
  const ready = auto
    ? ''
    : `<div class="collection">
    <div><small>대기</small><div class="available"><b id="held"></b><span> / ${compactCash(stats.capacity)}</span></div></div>
    ${button('collect', id, 'golden', '수금')}
  </div>`;
  return `<div class="management ${catalog[kind].color}${auto ? ' automatic' : ''}">
    <div class="artboard"><span class="tag">레벨 ${level}</span>${icon(kind)}</div>
    <div class="ledger">
      ${div('sale', earnings(stats))}
      <div class="cycle"><div class="progress" aria-hidden="true"><i></i></div><span class="time-left"></span></div>
      ${ready}
    </div>
    ${employee(state, id, true)}
  </div>${rushCard(state, id)}${perkSection(state, id, count, quote)}${upgrade(state, id, count, quote)}`;
}

function demolition(state, id) {
  const site = state.sites[id];
  const loss = [`레벨 ${site.level} 건물`];
  if (site.manager) loss.push('직원');
  if (!site.auto) loss.push('아직 수금하지 않은 돈');
  const last = loss.pop();
  return `<div class="demolition">${icon(site.kind)}
    <h3>${escape(site.name)} 철거할까요?</h3>
    <p>${loss.length ? loss.join(', ') + '와 ' : ''}${last}을(를) 잃어요. 환불은 없어요.</p>
    ${comboLoss(state, id)}
    <div>${button('keep', id, 'ivory', '취소')}
    ${button('demolish', id, 'danger', icon('demolish') + ' 철거')}</div></div>`;
}

const menuNames = { shop: '상점', crew: '직원', vault: '금고' };
const menus = { shop: store, crew: roster, vault: hall };
function menuTabs(page) {
  const tabs = htmlList(Object.keys(menus), id => {
    const selected = page === id;
    return `<button ${selected ? 'id="panel-title"' : ''} data-id="${id}" data-do="tab" aria-pressed="${selected}">${menuNames[id]}</button>`;
  });
  return `<nav class="tabs" aria-label="마을 메뉴">${tabs}</nav>`;
}

export function panelMarkup(state, page, back, count = 1, removing = false, rules = {}) {
  const site = state.sites[page];
  const business = site && page !== 'vault';
  const header = business
    ? `${back && !removing ? tool('back', 'back', '뒤로') : ''}<h2 id="panel-title">${removing ? '철거 확인' : escape(site.name)}</h2>`
    : menuTabs(page);
  const balance = `<span class="budget" role="group" aria-label="금고 잔액">${icon('vault')}<span class="money"></span></span>`;
  const body = removing ? demolition(state, page)
    : business ? management(state, page, count) : menus[page](state, rules);
  return `<div class="board ${removing ? 'warning' : business ? 'managing' : 'menu ' + page + '-menu'}">
    <header>
      ${header}${!site ? balance : ''}
      <button data-do="close" type="button" class="tool exit" aria-label="닫기">${icon('x')}</button>
    </header>
    ${business && !removing ? div('tray', siteTools(page) + balance) : ''}
    ${div('pages', body)}
  </div>`;
}
