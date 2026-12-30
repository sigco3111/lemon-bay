import {
  test, equal, deepEqual, notEqual, ok, match, doesNotMatch, fail, T, mockGL, msaa, sceneryFixture, install,
} from './scene.mjs';
import {
  act, advance, comboPreview, comboFor, newCompany, build, funded, hire, startRush, perkDistrict,
  company, memoryStorage, stand, dispatch,
} from './session.mjs';
import { registerHooks } from 'node:module';
import { beforeEach } from 'node:test';
import { rushPins } from '../src/interface/rush-ui.js';
import { OPEN, DEPART, RUSH_TIME } from '../src/mechanics/rush.js';
import { villageUI } from '../src/interface/ui.js';

// Exercise the real app and camera with a manual clock, DOM and GL context.
class Tokens extends Set {
  contains = this.has;
  toggle(name, on = !this.has(name)) {
    if (on) this.add(name);
    else this.delete(name);
    return on;
  }
}

class Element extends EventTarget {
  open = false;
  children = [];
  refs = Object.create(null);
  dataset = {};
  style = {};
  classList = new Tokens();
  insertAdjacentHTML(where, html) {
    if (where !== 'beforeend') fail('unsupported insertion point ' + where);
    this.innerHTML = (this.innerHTML || '') + html;
  }
  querySelector = key => this.refs[key] ??= new Element();
  cloneNode() {
    const { className, innerHTML } = this;
    return element({ className, innerHTML });
  }
  setAttribute() {}
  animate() {}
  focus() {}
  showModal() { this.open = true; }
  close() { this.open = false; }
  append(child) {
    this.children.push(child);
    child.parent = this;
  }
  appendChild = this.append;
  remove() {
    const { children } = this.parent;
    children.splice(children.indexOf(this), 1);
  }
  setPointerCapture() { this.captured = true; }
  hasPointerCapture() { return this.captured; }
  releasePointerCapture() { this.captured = false; }
}

const element = props => Object.assign(new Element(), props);

beforeEach(t => {
  install(t, {
    document: element({ body: element(), head: element(), createElement: () => element() }),
    window: Object.assign(new EventTarget(), { devicePixelRatio: 1 }),
    localStorage: { getItem: () => null },
    innerWidth: 1440,
    innerHeight: 903,
  });
});

function mobile() {
  innerWidth = 390;
  innerHeight = 844;
}

function noticeTest(name, run) {
  test(name, t => {
    install(t, { setTimeout: () => 0 });
    return run();
  });
}

function screen({ state, id } = stand(), actions) {
  const game = { state, canSave: () => true, onUpdate() {}, ...actions };
  const ui = villageUI(game, Promise.resolve('sheet'), {});
  const [hud, notice] = ['#hud', '#notice'].map(document.querySelector);
  const find = hud.querySelector;
  function moveNotice(id, plot, commit = false) {
    const combo = comboPreview(state, id, plot);
    if (commit) act(state, 'place', id, plot);
    ui.moveNotice(id, combo, () => {});
    return notice.innerHTML;
  }
  function propose(ghost, plot, issue, direct) {
    if (plot) {
      ghost.plot = plot;
      ghost.combo = comboPreview(state, ghost.id, plot);
    }
    ui.placement(ghost, issue, direct);
    return ghost.combo;
  }
  function inspect(id, index = 0) {
    const panel = find('#combo-inspection');
    const combo = comboFor(state, id);
    ui.placement({ id, inspect: true, combo, group: combo.groups.at(index) });
    return panel;
  }
  return {
    ui, state, id, hud, find, inspect, propose, notice, moveNotice,
    pins: find('#bubbles').children, rate: find('#rate'), tags: find('#income-changes').children,
  };
}

const hidden = node => equal(node.hidden, true);
const visible = node => equal(node.hidden, false);
const textIs = (node, text) => equal(node.textContent, text);

function watch(element, key, value) {
  const writes = [];
  Object.defineProperty(element, key, {
    get: () => value,
    set(next) { writes.push(next); value = next; },
  });
  return writes;
}

function winRush(state, id, score) {
  startRush(state, id);
  ok(act(state, 'rush-win', id, score));
}

function rushScreen(winDelay) {
  const { state, id } = stand();
  if (winDelay != null) {
    advance(state, state.rush.first + OPEN + winDelay);
    winRush(state, id);
  }
  const panel = element(), hud = element({ querySelectorAll: () => [] });
  const [pin, guide, note] = ['#rush-pin', '#rush-guide', '#rush-note'].map(hud.querySelector);
  const notes = watch(note, 'textContent');
  const roof = rushPins(hud, panel, state);
  const draw = (frame = 0) => roof.sync(() => [400, 350], false, false, frame, 10, true, 0.8);
  function at(time, frame = time) {
    advance(state, time);
    return draw(frame);
  }
  return { state, id, panel, draw, at, pin, guide, notes };
}

test('closed save dialogs release rows and ignore pending reads without clearing a reopened list', async () => {
  const { libraryDialog } = await import('../src/devtools/management.js');
  const { promise, resolve } = Promise.withResolvers();
  const rows = [[], promise, []];
  const library = libraryDialog({ rows: () => rows.shift(), legacy: () => [] }, true);
  const dialog = document.body.children[0], body = dialog.querySelector('.library-body');
  const fire = type => dispatch(dialog, type);
  await library.show();
  match(body.innerHTML, /New village/);
  const pending = library.show();
  library.close();
  fire('close');
  resolve([]);
  await pending;
  equal(body.innerHTML, '');
  await library.show();
  fire('close');
  match(body.innerHTML, /New village/);

  dialog.closest = () => ({ dataset: { run: 'create' } });
  for (const fail of [false, true]) {
    rows.push(fail ? Promise.reject(Error('stale')) : []);
    const refresh = library.show();
    fire('click');
    await refresh;
    match(body.innerHTML, /file-new/);
    hidden(dialog.querySelector('[role=alert]'));
  }
});

test('the wallet keeps signed zero readable and preserves its plain text', () => {
  const state = funded({ coins: -0, level: 1 });
  const { ui, find } = screen({ state });
  ui.sync(0, () => [100, 100], 8, false, 0);
  textIs(find('.wallet .money'), '$-0');
  hidden(find('#crew'));
});

test('the Rush Hour perk counts down without flashing on wallet and camera updates', () => {
  const { state, pin, panel, draw, at } = rushScreen(0);
  const start = state.time;
  const timer = pin.querySelector('time');
  const writes = watch(pin, 'hidden', true);
  draw(0);
  textIs(timer, '10:00');
  equal(pin.dataset.do, 'open');
  const transform = pin.style.transform;
  for (let i = 1; i <= 60; i++) {
    at(start + 100 * i, i);
    equal(pin.style.transform, transform);
  }
  textIs(timer, '9:54');
  deepEqual(writes, [false]);
  panel.open = true;
  draw(61);
  panel.open = false;
  draw(62);
  at(start + RUSH_TIME, 63);
  equal(pin.dataset.do, 'rush');
  textIs(timer, '1:50');
  deepEqual(writes, [false, true, false, true, false]);
});

test('a boost expiring under a fresh Rush Hour offer refreshes shop details without repeating the announcement', () => {
  const { state, id, pin, notes, draw, at } = rushScreen(5000);
  const expiry = state.sites[id].perks.rushHour.until;
  equal(at(expiry - 1, 0), true);
  equal(pin.dataset.do, 'rush');
  equal(at(expiry, 0), true);
  equal(draw(), false);
  equal(notes.length, 1);
});

test('roof perks ignore the old on preference and appear only for inspection', () => {
  const key = 'lemon-bay-perk-icons';
  const saved = new Map([[key, 'on']]);
  localStorage = { getItem: k => saved.get(k), setItem: (k, value) => saved.set(k, value) };
  const village = stand();
  const before = structuredClone(village.state);
  const { state, id, ui, find, inspect, propose } = screen(village);
  const layer = find('#combo-pins');
  const sync = (placing = false) => ui.sync(0, () => [200, 300], 8, placing, 0);
  sync();
  hidden(layer);
  equal(layer.children.length, 0);
  deepEqual([...saved], [[key, 'on']]);

  propose({ kind: 'press', id: 'press' }, [4.5, 0.5]);
  sync(true);
  hidden(layer);
  inspect(id);
  sync(true);
  visible(layer);
  equal(layer.children[0].className, 'inspected');
  ui.placement(null);
  sync();
  hidden(layer);
  deepEqual(state, before);
});

test('roof perks stay hidden without storage and full collection coins remain visible', () => {
  const blocked = () => { throw Error('Storage unavailable'); };
  localStorage = { getItem: blocked, setItem: blocked };
  const { state, ui, find, pins } = screen();
  advance(state, 15000);
  ui.sync(15, () => [200, 300], 8, false, 0);
  hidden(find('#combo-pins'));
  visible(pins[0]);
  equal(ui.overCoin(200, 290), true);
});

test('drag income follows the proposed roof even with a stationary camera and hides on blocked plots', () => {
  const { id, ui, find, propose, tags } = screen();
  const ghost = { id, kind: 'press', direct: true };
  const project = (key, proposal) => proposal ? [200 + proposal.plot[0] * 10, 300] : [100, 100];
  const positions = new Set();
  function draw(plot) {
    propose(ghost, plot, '', true);
    ui.sync(0, project, 8, true, 0);
  }
  for (const x of [4.5, 6.5]) {
    draw([x, 0.5]);
    equal(tags.length, 0);
    hidden(find('#placement'));
    ghost.combo.siteDeltas.set(id, -1.5);
    draw();
    const tag = tags[0];
    textIs(tag, '−$1.5/s');
    positions.add(tag.style.transform);
  }
  equal(positions.size, 2);
  ui.placement(ghost, 'Blocked', true);
  equal(tags.length, 0);
  ui.placement(null);
  equal(tags.length, 0);
});

test('the income rate follows the village total and crowded roof labels stay apart', () => {
  mobile();
  const { state, ui, propose, rate, tags } = screen({ state: perkDistrict() });
  function move(id, plot, expected) {
    propose({ id, kind: state.sites[id].kind, direct: true }, plot, '', true);
    ui.sync(0, () => [195, 455], 8, true, 0);
    textIs(rate, expected);
  }
  move('press-2', [-5.5, -7.5], '$8,800.7/s');
  move('press-1', [-19.5, -9.5], '$11,035.2/s');
  equal(tags.length, 5);
  const boxes = tags.map(tag => {
    const y = Number(tag.style.transform.match(/, (\d+)px/)[1]);
    return [y, y + tag.lines * 15 + 4];
  }).sort(([a], [b]) => a - b);
  for (let i = 1; i < boxes.length; i++) ok(boxes[i][0] > boxes[i - 1][1]);
  move('news-7', [-15.5, -13.5], '$8,801.2/s');
  equal(tags.length, 1);
  ui.placement(null);
  equal(tags.length, 0);
});

noticeTest('a move without side effects names the building and offers Undo', () => {
  const { state, id, moveNotice, notice } = screen();
  for (const key of [id, 'vault']) {
    moveNotice(key, [4.5, 0.5]);
    textIs(notice, state.sites[key].name + ' 이동함');
    equal(notice.children.at(-1).dataset.do, 'undo');
    equal(notice.classList.contains('move-summary'), false);
  }
});

noticeTest('drag hints only show changes to Lemonade Row, even with full tills', () => {
  const state = funded({ coins: 1000n, level: 1 });
  const [, id] = [-7.5, 0.5, 8.5].map(x => build(state, 'press', [x, 0.5], 0.12));
  advance(state, 15000);
  const { ui, find, moveNotice, propose } = screen({ state });
  const tag = find('#row-hint');
  function hint(plot, text) {
    const combo = propose({ id, kind: 'press' }, plot, '', true);
    equal(tag.hidden, !text);
    textIs(tag, text);
    return combo.rateDelta;
  }
  equal(hint([0.5, 0.5], ''), 0);
  for (const plot of [[-5.5, 5.5], [0.5, 15.5]]) equal(hint(plot, '레몬에이드 거리 해제'), 0);
  ui.placement(null);
  hidden(tag);
  const html = moveNotice(id, [0.5, 15.5], true);
  match(html, /레몬에이드 가판대 2 이동함.*레몬에이드 거리 상실.*자세히.*판매 주기.*2s → 3s.*계산대가 가득/s);
  equal(html.match(/판매 주기/g).length, 3);
  hint([-5.5, 5.5], '');
  hint([0.5, 0.5], '레몬에이드 거리 · 50% 빨라짐');
});

noticeTest('move notifications distinguish lost discounts from income changes and respect price rounding', () => {
  const { moveNotice } = screen({ state: perkDistrict() });
  const costOnly = moveNotice('news-7', [-15.5, -13.5]);
  match(costOnly, /신문 가판대 이동함.*업그레이드 비용 인상.*자세히.*산업 공급.*25% → 15%.*\$29 → \$33/s);
  match(moveNotice('market-9', [-6, -13]), /10% → 0%.*\$8 \(변동 없음\)/s);
  match(moveNotice('news-7', [-1.5, -17.5]), /조간 신문.*\$242,250 → \$285,000.*\$29 → \$35/s);
});

noticeTest('the Lucky Lemon sparkle follows the ghost and a temporary-save warning leaves the legendary prize visible', () => {
  let available = true;
  const { state, ui, notice, propose, rate, tags, find } = screen(stand({ coins: 100n }), {
    canSave: () => available,
  });
  const preview = { id: 'press', kind: 'press' };
  for (const [x, expected] of [
    [12.5, false],
    [4.5, true],
  ]) {
    propose(preview, [x, 0.5], '', false);
    const [label] = tags;
    textIs(label, '+$0.33/s');
    textIs(rate, '$0.67/s');
    visible(find('#income-changes'));
    equal(!!label.innerHTML?.includes('icon sparkle'), expected);
    equal(label.children.length, 0);
  }
  ui.placement(null);
  textIs(rate, '$0.33/s');
  const plot = [12.5, 0.5];
  const rules = { rollSeed: 'test-2120' };
  const link = comboPreview(state, 'press', plot, rules);
  equal(link.luck, 0);
  equal(link.changes.length, 0);
  const id = act(state, 'build', 'press', plot, rules);
  available = false;
  ui.buildNotice(id, link);
  ui.checkSave();
  match(notice.innerHTML, /전설 100×.*자세히.*레몬에이드 가판대 2.*\$100 · 3초/s);
  doesNotMatch(notice.innerHTML, /undo|Lucky Lemon/i);
  match(notice.children.at(-1).textContent, /임시/);
});

noticeTest('the construction receipt reveals the real Legendary rate without exposing odds', () => {
  const rules = { rollSeed: 'test-33' };
  const { state } = stand({ coins: 100n, rules });
  const plot = [5.5, 0.5];
  const link = comboPreview(state, 'press', plot, rules);
  const { ui, notice } = screen({ state });
  const id = act(state, 'build', 'press', plot, rules);
  ui.buildNotice(id, link);
  const receipt = notice.innerHTML;
  match(receipt, /전설 10×.*마을 .*\+\$3\.33\/s.*행운의 레몬.*\$10 · 3초/s);
  match(receipt, /자세히/);
  doesNotMatch(receipt, /undo|odds|%|\+\$0\.33/i);
});

test('automatic payouts update only the balance without bouncing the vault or showing roof markers', () => {
  const state = funded({ coins: 5000n, level: 1 });
  const id = build(state, 'pizza', [0, 0]);
  hire(state, id);
  const { ui, hud, find, pins } = screen({ state });
  const start = state.coins;
  const wallet = find('.wallet');
  wallet.animate = wallet.querySelector('.model').animate = () => fail('unexpected vault animation');
  for (const at of [17, 7800, 8030, 8363, 9271, 17590, 24180]) {
    advance(state, at);
    ui.sync(at / 1000, () => [at < 8100 ? -130 : 245, 377], 8, false);
    equal(hud.children.length, 0);
    equal(pins.length, 0);
    visible(find('#crew'));
    hidden(find('#first-stand'));
    equal(ui.quiet(), true);
  }
  equal(state.coins, start + 3n * 64n);
  textIs(find('.wallet .money'), '$4,252');
});

test('only a full till shows a passive coin, positioned at its own roof at any zoom', (t) => {
  install(t, { matchMedia: () => ({ matches: true }) });
  const { state, id: a } = stand({ coins: 5n });
  const b = build(state, 'press', [3.5, 0.5]);
  let now = 0;
  const { ui, pins } = screen({ state }, {
    tick: () => advance(state, now),
    purchase: (op, id) => act(state, op, id),
  });
  function tick(at, zoom = 4) {
    now = at;
    advance(state, at);
    ui.sync(at / 1000, (id) => (id === a ? [320, 310] : [325, 314]), zoom, false, zoom);
  }
  for (const at of [0, 3000, 6000, 9000, 12000, 14999]) {
    tick(at);
    equal(state.sites[a].till, BigInt(Math.floor(at / 3000)));
    equal(pins.length, 0);
  }
  tick(15000);
  equal(pins.length, 2);
  for (const pin of pins) {
    visible(pin);
    equal(pin.dataset.do, undefined);
    equal(pin.className, 'bubble');
    match(pin.innerHTML, /<svg/);
    doesNotMatch(pin.innerHTML, /Full|\$/);
  }
  for (const [i, [x, y]] of [[320, 310], [325, 314]].entries())
    equal(pins[i].style.transform, `translate3d(${x}px,${y}px,0) scale(0.8)`);
  for (const [y, hit] of [[285, true], [320, true], [345, false]]) equal(ui.overCoin(320, y), hit);
  tick(21000, 48);
  match(pins[0].style.transform, /translate3d\(320px,310px,0\) scale\(0\.[12]/);
  const marker = pins[1].style.transform;
  ui.tapBuilding(a, {});
  equal(state.coins, 5n);
  equal(state.sites[a].till, 0n);
  hidden(pins[0]);
  tick(22000, 48);
  equal(pins.length, 1);
  equal(pins[0].style.transform, marker);
  visible(pins[0]);
  equal(state.sites[b].till, 5n);
});

test('a pan shifts full tills, their tap targets and clipping together until the layout changes', () => {
  mobile();
  const { state, id: a } = stand({ coins: 1000n });
  const b = build(state, 'press', [5.5, 0.5]);
  const { ui, find, pins } = screen({ state });
  advance(state, 15000);
  let frame = 0;
  function checkHits(...targets) {
    for (const [x, hit] of targets) equal(ui.overCoin(x, 335), hit);
  }
  function sync(dx, hidden = false) {
    ui.sync(++frame, id => [(id === a ? 120 : 420) + dx, 360], 8, hidden, frame);
  }
  sync(-200);
  equal(pins.length, 1);
  equal(pins[0].dataset.id, b);
  sync(0);
  equal(pins[1].dataset.id, a);
  ok(Number(pins[0].style.zIndex) > Number(pins[1].style.zIndex));
  checkHits([120, true], [420, false]);
  sync(-85);
  equal(pins.length, 2);
  checkHits([120, false], [35, true], [335, true]);
  sync(-150);
  checkHits([-30, false], [270, true]);
  sync(-150, true);
  checkHits([270, false]);
  sync(-150);
  checkHits([270, true]);
  hire(state, b);
  sync(-150);
  checkHits([270, false]);
  equal(pins.length, 1);
  Object.assign(state, newCompany(0));
  sync(-150);
  equal(pins.length, 0);
  hidden(find('#crew'));
  visible(find('#first-stand'));
});

test('a sleeping dry view resumes quickly on a flick, hidden tab recovery and a resident link', async (t) => {
  const loaded = funded({ coins: 45n, level: 1 });
  const shop = act(loaded, 'build', 'news', [-18.5, -12.5]);
  ok(shop);
  let now = 0, initial = 2;
  const game = await company({ store: memoryStorage(), now: () => now });
  Object.assign(game.state, structuredClone(loaded));
  const frames = [], timers = new Map();
  for (const source of [Date, performance]) t.mock.method(source, 'now', () => now);
  install(t, {
    testModules: {
      company: () => ({ ...game, canSave: () => true }),
      buildGlade: () => ({
        ...sceneryFixture(), update() {},
        light: { time: { value: 0 }, sun: { value: new T.Vector2(0.43, 0.39) } },
      }),
    },
    location: { hash: '#forest', search: '' },
    matchMedia: () => ({ matches: false }),
    requestAnimationFrame(fn) {
      if (initial-- > 0) fn();
      else frames.push(fn);
    },
    setTimeout(fn, ms) {
      timers.set(fn, now + ms);
      return fn;
    },
    clearTimeout(fn) { timers.delete(fn); },
  });
  const gl = mockGL({ ...msaa });
  document.createElement = tag => tag !== 'canvas' ? element() : element({
    getContext: type => type === '2d' ? { drawImage() {} } : gl,
    toBlob: done => done(null),
    toDataURL: () => 'sheet',
  });
  const root = document.querySelector('#scene-root');
  root.clientWidth = innerWidth;
  root.clientHeight = innerHeight;
  const entry = import.meta.resolve('../src/runtime/main.js');
  const hooks = registerHooks({
    resolve(spec, context, next) {
      if (context.parentURL === entry && (spec === './session.js' || spec === '../scenery/glade.js'))
        return {
          url: 'data:text/javascript,export const {company,buildGlade}=globalThis.testModules',
          shortCircuit: true,
        };
      return next(spec, context);
    },
    load(url, context, next) {
      const data = next(url, context);
      if (url !== entry) return data;
      const expose = '\nexport {camera, target, canvas, state, town, clock, renderer, panVelocity, applyPanMomentum, start, preview, screen};';
      return { ...data, source: data.source + expose };
    },
  });
  t.after(() => hooks.deregister());
  const app = await import(entry);
  const { canvas, target, town, state, clock } = app;
  function run(at = now + 17) {
    now = at;
    for (const [fn, due] of timers)
      if (now >= due) {
        timers.delete(fn);
        fn();
      }
    equal(frames.length, 1, 'only one frame can be pending');
    frames.shift()();
  }
  function fire(type, fields, dest, stamp = now) {
    dispatch(window, type, fields);
    if (dest) dispatch(dest, type, { ...fields, timeStamp: stamp });
  }
  const near = (a, b, message = a + ' vs ' + b) => ok(Math.abs(a - b) < 1e-8, message);
  function navigate(hash) {
    location.hash = hash;
    fire('hashchange');
  }
  run(17);
  equal(frames.length, 0);
  deepEqual([...timers.values()], [5000]);
  function finger(at, type, x, y, lag = 0, pointerId = 1) {
    now = at + lag;
    fire(type, { button: 0, pointerType: 'touch', pointerId, clientX: x, clientY: y }, canvas, at);
  }
  finger(4000, 'pointerdown', 700, 411);
  // Delayed dispatch must not weaken or cancel this six-millisecond flick.
  finger(4006, 'pointermove', 724, 432, 20);
  finger(4009, 'pointerup', 724, 432, 120);
  const start = target.clone();
  run(4132);
  near(target.distanceTo(start), 0.7783877815614971);

  fire('visibilitychange');
  fire('pageshow');
  run(1301901);
  const replay = structuredClone(loaded);
  advance(replay, now);
  deepEqual(state, replay);
  fire('keydown', { key: '5' });
  run();
  run();
  equal(frames.length, 0);

  now = 1305937;
  navigate('#june');
  run(1305947);
  const actor = town.residents.june,
    { position, scale } = actor.root;
  const inset = 0.346 * scale.x;
  ok(Math.abs(clock.elapsedTime - actor.hello) < 0.6, 'greeting starts on focus');
  ok(Math.hypot(target.x + inset - position.x, target.z + inset - position.z) < 0.1);

  // Sleep can begin mid-wave when the remaining recovery becomes linear.
  for (let i = 0; i < 70; i++) run();
  navigate('#forest');
  for (let i = 0; i < 120 && frames.length; i++) run();
  equal(frames.length, 0, 'sleep after the wave');
  ok(actor.delay > 1.9 && actor.delay < 2.3, 'the wave completed offscreen');
  const before = actor.delay;
  now += 1000;
  document.hidden = true;
  fire('visibilitychange');
  near(actor.delay, before - 0.117, 'linear catch-up before hiding');
  // A queued animation frame can still run while the document is hidden.
  run();
  const suspended = actor.delay;
  now += 300000;
  document.hidden = false;
  fire('visibilitychange');
  navigate('#town');
  run();
  near(actor.delay, suspended, 'a hidden tab preserves its suspended delay');

  // Recovery must preserve unsaved changes, the view and the single frame loop.
  state.sites[shop].name = 'In memory';
  const home = target.clone();
  for (const timing of ['before-event', 'after-event', 'immediate']) {
    const previous = app.town;
    if (timing === 'before-event') app.renderer.getContext = () => ({ isContextLost: () => true });
    else app.renderer.lost = true;
    if (timing !== 'immediate') {
      run();
      equal(frames.length, 0, 'a lost context waits for restoration');
    }
    await app.renderer.recover();
    notEqual(app.town, previous);
    equal(app.renderer.domElement, canvas);
    equal(app.state.sites[shop].name, 'In memory');
    equal(home.distanceTo(target), 0);
    run(now + 80);
  }

  // A late frame followed by an early one must match ordinary 60 Hz travel.
  const simulate = (steps) => {
    target.copy(home);
    app.panVelocity.set(12, 0, -16);
    for (const dt of steps) app.applyPanMomentum(dt);
    return target.clone();
  };
  const regular = simulate([1 / 60, 1 / 60, 1 / 60]);
  const decay = Math.exp(-10.5 / 60);
  near(regular.distanceTo(home), (20 / 60) * (1 + decay + decay * decay));
  for (const steps of [[0.05], [0.0393, 0.0009, 0.0098], Array(6).fill(1 / 120)])
    ok(regular.distanceTo(simulate(steps)) < 1e-8);

  // Check the screen anchor and both map edges against actual ground rays.
  const ray = new T.Raycaster();
  function ground(x, y) {
    ray.setFromCamera({ x, y }, app.camera);
    return ray.ray.at(-ray.ray.origin.y / ray.ray.direction.y, target.clone());
  }
  function viewport(w, h) {
    root.clientWidth = innerWidth = w;
    root.clientHeight = innerHeight = h;
    fire('resize');
  }
  for (const [w, h] of [[390, 844], [2560, 1080]]) {
    viewport(w, h);
    fire('keydown', { key: '5' });
    const wheel = (deltaY) => fire('wheel', { clientX: w / 2, clientY: h / 2, deltaY }, canvas);
    function drag(x, y, check) {
      finger(now + 1, 'pointerdown', w / 2, h / 2);
      finger(now + 16, 'pointermove', x, y);
      check?.();
      finger(now + 1, 'pointerup', x, y);
    }
    wheel(-5000);
    const tree = ground(0, 0);
    drag(w * 0.6, h * 0.6, () => ok(tree.distanceTo(ground(0.2, -0.2)) < 1e-8));
    wheel(5000);
    drag(w / 2, h * 0.1);
    near(ground(1, -1).x, 79.75);
    near(ground(-1, -1).z, 79.75);
  }

  // The previous roof is still in the pick list until the next frame.
  navigate('#town');
  app.start('press');
  run();
  const { plot } = app.preview;
  fire('keydown', { key: 'Escape' });
  const [x, y] = app.screen(plot, 1.2);
  finger(++now, 'pointerdown', x, y);
  finger(now + 16, 'pointermove', x + 40, y + 30);
  ok(!app.preview, 'a stale roof cannot restart a cancelled purchase');
  finger(++now, 'pointerup', x + 40, y + 30);

  // The old midpoint can be behind the camera after a resize.
  viewport(1024, 1366);
  navigate('#map');
  finger(++now, 'pointerdown', 410, 1280);
  finger(++now, 'pointerdown', 614, 1280, 0, 2);
  viewport(768, 512);
  const span = app.camera.top;
  finger(++now, 'pointermove', 614, 461, 0, 2);
  ok(app.camera.top < span && Number.isFinite(target.x + target.z));
  fire('blur');
});

test('the coach guide announces arrivals even during a boost and stays quiet on departure', () => {
  const { state, id, guide, at } = rushScreen();
  guide.hidden = true;
  for (let i = 0; i < 2; i++) {
    at(state.rush.next);
    visible(guide);
    equal(guide.dataset.id, 'coach');
    textIs(guide.querySelector('b'), '손님 오는 중');
    textIs(guide.querySelector('small'), '코치를 따라가세요');
    at(state.rush.at + OPEN);
    if (!i) winRush(state, id, 3000);
    at(state.rush.at + DEPART);
    hidden(guide);
  }
});

test('an open Sponsorship inspector follows the end of a Rush Hour', () => {
  const state = funded(), id = build(state, 'news', [0.5, 0.5]);
  build(state, 'tower', [5.5, 0.5]);
  advance(state, state.rush.first + OPEN);
  if (state.rush.shop !== id) advance(state, state.rush.next + OPEN);
  winRush(state, id);
  const { ui, inspect } = screen({ state });
  const panel = inspect(id, -1);
  const draw = () => ui.sync(state.time / 1000, () => [200, 300], 8, true, state.time);
  draw();
  match(panel.innerHTML, /\$90 → \$118/);
  advance(state, state.time + RUSH_TIME);
  draw();
  match(panel.innerHTML, /\$9 → \$12/);
});
