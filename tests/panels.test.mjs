import {
  test, equal, ok, match, doesNotMatch, reload, stand, act, newCompany, shops, EARLY_LIMIT, vaultInfo, hire, toggle,
} from './session.mjs';
import { interfaceMarkup, panelMarkup } from '../src/interface/panels.js';

function standTest(name, inspect) {
  test(name, () => {
    const { state, id, site } = stand();
    state.coins = 1000n;
    const render = (page = id, ...args) => panelMarkup(state, page, ...args);
    return inspect({ state, id, site, render });
  });
}

function has(html, ...patterns) {
  for (const pattern of patterns) match(html, pattern);
}

function shopRows(state) {
  return panelMarkup(state, 'shop').match(/<article.*?<\/article>/gs);
}

test('the HUD has no settings gear, icon switch or developer controls', () => {
  const hud = interfaceMarkup();
  match(hud, /id="rate"/);
  match(hud, /<a [^>]*href="\.\/wiki\/"[^>]*target="_blank"[^>]*rel="noopener"/);
  doesNotMatch(hud, /data-do="pan"/);
  for (const excluded of [
    /rate-change/,
    /data-do="range"|Show range|Hide range|combo-hint/i,
    /settings|perk-icons|role="switch"/i,
    /scientific notation|data-do="saves"|replay|leaderboard/i,
  ]) doesNotMatch(hud, excluded);
});

standTest('village controls and panels omit native hover hints', ({ id, render }) => {
  doesNotMatch(interfaceMarkup(), /\stitle=/);
  for (const page of ['shop', 'vault', 'crew', id]) doesNotMatch(render(page), /\stitle=/);
});

test('the shop lines up every business with a sale, interval, capacity and price', () => {
  const rows = shopRows(newCompany(0));
  equal(rows.length, shops.length);
  for (const [i, kind] of shops.entries()) {
    const row = rows[i];
    ok(row.includes(`data-do="build" data-id="${kind}"`));
    ok(row.includes('class="earnings"') && row.includes('class="capacity"'));
  }
  match(rows[0], /무료 건설/);
  has(rows[1], /신문 가판대.*?\$9.*?5초.*?수용량.*?\$45/s, /data-price="45"/);
  doesNotMatch(rows[1], /holds/i);
});

standTest('the large shop tile follows the highest affordable repeat price', ({ state, render }) => {
  for (const [coins, kind] of [[0n, 'press'], [45n, 'news'], [260n, 'pizza'], [365000n, 'tower']]) {
    state.coins = coins;
    const cards = shopRows(state);
    equal(cards.filter((card) => card.includes(' featured"')).length, 1);
    ok(cards[0].includes(' featured"') && cards[0].includes(`data-id="${kind}"`));
    equal(new Set(cards.map((card) => card.match(/data-id="([^"]+)"/)[1])).size, shops.length);
  }
  state.coins = 45n;
  ok(act(state, 'build', 'news', [8.5, 8.5]));
  state.coins = 45n;
  match(render('shop').split('</article>')[0], /featured">[\s\S]*?<h3>레몬에이드 가판대<\/h3>/);
});

standTest('building tools have accessible names and demolition needs a separate confirmation', ({ state, id, render }) => {
  const panel = render();
  for (const [cmd, name] of [
    ['locate', '지도에서 찾기'],
    ['move', '건물 이동'],
    ['remove', '건물 철거'],
  ]) {
    const tool = panel.match(new RegExp(`<button[^>]*data-do="${cmd}"[^>]*>.*?</button>`, 's'))?.[0];
    ok(tool?.includes(`aria-label="${name}"`));
    equal(tool.replace(/<[^>]*>/g, '').trim(), '');
  }
  doesNotMatch(panel, /data-do="demolish"/);
  hire(state, id);
  toggle(state, id);
  has(render(id, null, 1, true),
    /직원와 아직 수금하지 않은 돈/, /data-do="keep"/, /data-do="demolish"/);
  const vault = render('vault');
  match(vault, /수금 대기/);
  doesNotMatch(vault, /data-do="(remove|demolish)"/);
  state.sites.vault.level = 8192;
  const price = render('vault').match(/data-price="([^"]+)"/)[1];
  equal(BigInt(price), vaultInfo(state).fee);
});

standTest('manual collection and hiring respond to the actual employee and pause state', ({ state, id, render }) => {
  has(render(), /대기.*?\$5.*?data-do="collect"/s, /data-do="hire"/);
  doesNotMatch(render('crew'), /data-do="visit-employee"/);
  hire(state, id);
  const hired = render();
  doesNotMatch(hired, /data-do="(collect|hire)"|class="capacity"/);
  match(hired, /자동 수금.*?중지/s);
  match(render('crew'), /data-do="visit-employee"/);
  toggle(state, id);
  has(render(), /data-do="collect"/, /일시정지.*?재개/s);
});

standTest('upgrade preview shows the remaining levels when a five-level purchase would exceed the cap', ({ state, id, site, render }) => {
  state.sites.vault.level = 8;
  site.level = EARLY_LIMIT - 2;
  const two = render(id, null, 5);
  ok(two.includes(`레벨 ${EARLY_LIMIT}`));
  match(two, /aria-pressed="true">\+2</);
  doesNotMatch(two, />\+5</);
  site.level++;
  doesNotMatch(render(), /data-do="count"/);
  site.level++;
  const top = render();
  doesNotMatch(top, /data-do="invest"/);
  match(top, /금고를 업그레이드/);
});

standTest('menus keep saved shop names as text and omit editing and cash-register jargon', ({ state, id, site }) => {
  site.name = 'A & B <Lemon>';
  const loaded = reload(state, 0);
  for (const page of ['crew', 'vault', id, 'shop']) {
    const html = panelMarkup(loaded, page);
    if (page !== 'shop') match(html, /A &amp; B &lt;Lemon&gt;/);
    doesNotMatch(html, /<Lemon>|<input|<form|data-do="(name|edit)"|rename|\btills?\b/i);
  }
});

standTest('Industrial Supply lets the player enter placement with just the discounted price', ({ state, render }) => {
  state.coins = 10000n;
  const supplier = act(state, 'build', 'market', [8, 8], { random: () => 0.12 });
  ok(state.sites[supplier].perks.industrialSupply);
  state.coins = 234n;
  const card = render('shop').split('</article>')[0];
  doesNotMatch(card, /근처 산업 공급|shop-discount|출처 /);
  has(card, /class="cost" aria-label="\$260"/, /data-id="pizza"[^>]*data-price="234"/);
  equal(act(state, 'build', 'pizza', [-12, -12]), false);
  ok(act(state, 'build', 'pizza', [12, 8]));
  equal(state.coins, 0n);
});
