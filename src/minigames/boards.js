import { pantry, food, goods, house, mug } from './art.js';
import { cluster } from './games.js';

function button(i, content, label, shortcut) {
  let attrs = label ? ` aria-label="${label}"` : '';
  if (shortcut) {
    attrs += ` aria-keyshortcuts="${shortcut}"`;
    content += `<kbd aria-hidden="true">${shortcut}</kbd>`;
  }
  return `<button data-tap="${i}"${attrs}>${content}</button>`;
}
const tiles = (g, face) => g.cells.map((_, i) => button(i, face)).join('');
function mount(field, markup, selector = 'button') {
  field.innerHTML = markup;
  return field.querySelectorAll(selector);
}
export function scaleBar(el, ratio) {
  el.style.transform = 'scaleX(' + ratio + ')';
}

const motion = matchMedia('(prefers-reduced-motion: no-preference)');
export function pulse(el, frames, duration = 210, easing = 'ease-out') {
  if (motion.matches) el.animate(frames, { duration, easing });
}

function fly(el, transform, duration, easing) {
  pulse(el, { transform, opacity: [1, 1, 0] }, duration, easing);
}

function addPrompt(hint, className) {
  hint.insertAdjacentHTML('beforeend', `<b class="${className}"></b>`);
  return hint.lastChild;
}

const fruitNames = ['레몬', '딸기', '포도', '배'];

function press(field, g, hint) {
  const order = addPrompt(hint, 'order-fruit');
  const fruit = mount(field, pantry(0, 4) + tiles(g, ''));
  const groups = [];
  let linked = [];
  function preview(i) {
    const group = g.cells[i] === g.fruit ? groups[i] : null;
    if (linked === group) return;
    for (const j of linked) fruit[j].classList.remove('linked');
    linked = group?.length > 1 ? group : [];
    for (const j of linked) fruit[j].classList.add('linked');
  }
  field.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'mouse') preview(+e.target.dataset.tap);
  });
  field.addEventListener('pointerleave', () => preview());
  field.addEventListener('focusin', (e) => {
    if (e.target.matches(':focus-visible')) preview(+e.target.dataset.tap);
  });
  field.addEventListener('focusout', () => preview());
  return (t, changed) => {
    if (!changed) return;
    preview();
    if (g.feedback?.points < 0) return;
    order.innerHTML = food(g.fruit) + fruitNames[g.fruit];
    groups.length = 0;
    for (let col = 0; col < 5; col++) {
      // Slide fruit from their old rows without moving hit targets.
      let from = col + 15;
      for (let i = from; i >= 0; i -= 5) {
        while (g.picked?.includes(from)) from -= 5;
        const el = fruit[i],
          value = g.cells[i];
        if (el.value !== String(value)) {
          el.value = value;
          el.innerHTML = food(value);
        }
        // Share a group across its labels and hover/focus previews.
        if (!groups[i]) {
          const group = cluster(g.cells, i);
          for (const j of group) groups[j] = group;
        }
        const size = groups[i].length;
        const label = goods[value] + (size > 1 ? ' 묶음 ' + size + '개' : ' 하나');
        if (el.ariaLabel !== label) el.ariaLabel = label;
        if (from < i) {
          const rows = (i - from) / 5;
          pulse(
            el.firstChild,
            [
              { transform: 'translateY(' + -114 * rows + '%)', opacity: from < 0 ? 0 : 1, easing: 'ease-in' },
              { transform: 'translateY(6%) scale(1.04,.94)', opacity: 1, offset: 0.77 },
              { transform: 'none', opacity: 1 },
            ],
            130 + rows * 24,
          );
        }
        if (g.picked?.includes(i)) pulse(el, { backgroundColor: ['#ffed8aba', '#efffdb1a'] });
        from -= 5;
      }
    }
  };
}

function news(field, g) {
  const colors = ['#ed9a3d', '#328cd2', '#aa69c8', '#60a181', '#ce7b53', '#5d809f'];
  const paper = '<span class="broadsheet"></span><span class="flag-time"><i></i></span>';
  const homes = mount(field, colors.map((color, i) => button(i, house(color) + paper, null, i + 1)).join(''));
  let last, time, switched;
  return (t, changed) => {
    const target = t < g.lock ? -1 : g.target;
    if (last !== target || switched !== g.switched) {
      last = target;
      switched = g.switched;
      homes.forEach((home, i) => {
        const decoy = target >= 0 && i === g.decoy;
        const label = '집 ' + (i + 1) + (i === target ? ', 빨간 깃발' : decoy ? ', 파란 깃발' : '');
        if (home.ariaLabel === label) return;
        home.classList.toggle('flag', i === target);
        home.classList.toggle('decoy', decoy);
        home.ariaLabel = label;
      });
      time = homes[target]?.querySelector('i');
    }
    if (time) scaleBar(time, (g.change - t) / (g.change - switched));
    if (changed && g.feedback?.points > 0)
      fly(
        homes[g.feedback.i].querySelector('.broadsheet'),
        ['translateY(240%) rotate(-50deg)', 'translateY(-30%) rotate(15deg)', 'scale(.6)'],
        265,
      );
  };
}

function pizza(field, g) {
  const [ticket, pie, ...toppings] = mount(
    field,
    pantry(6, 10) +
      '<div class="ticket" role="status"></div><div class="pie"></div>' +
      [6, 7, 8, 9].map((n, i) => button(i, food(n), goods[n], i + 1)).join(''),
    '.ticket,.pie,button',
  );
  let order, label;
  return (t, changed) => {
    const fresh = order !== g.order;
    if (!fresh && (!changed || g.feedback.points < 0)) return;
    if (fresh) {
      order = g.order;
      label = '주문: ' + order.map((n) => goods[n + 6]).join(', ') + '. 다음: ';
      ticket.innerHTML = order.map((n) => `<span>${food(6 + n)}</span>`).join('');
      pie.replaceChildren();
      pulse(pie, { transform: ['translateX(-70%) rotate(-16deg)', 'none'] }, 115);
    }
    const served = g.index === order.length;
    if (g.index) ticket.children[g.index - 1].className = 'added';
    if (!served) ticket.children[g.index].className = 'needed';
    ticket.ariaLabel = served ? '피자 서빙 완료' : label + goods[6 + order[g.index]];
    field.classList.toggle('serving', served);
    if (!g.index) return;
    const angle = (2 * Math.PI * (g.index - 1)) / order.length;
    const ingredient = toppings[order[g.index - 1]].firstChild;
    pulse(ingredient, { transform: ['scale(.78)', 'scale(1.08)', 'none'] }, 145);
    const topping = ingredient.cloneNode(true);
    topping.style.left = 50 + 27 * Math.sin(angle) + '%';
    topping.style.top = 50 - 27 * Math.cos(angle) + '%';
    pie.append(topping);
    pulse(topping, { scale: [1.68, 0.89, 1] }, 150);
    if (served)
      pulse(pie, { transform: ['none', 'scale(1.06)', 'translateX(250%) rotate(30deg)'] }, 125, 'ease-in');
  };
}

function coffee(field, g) {
  const [cup, stream, fill, band, surface, key] = mount(
    field,
    button(0, mug + '<span class="key golden"></span>'),
    'button,.stream,.coffee-fill,.goal-band,.surface,.key',
  );
  let last, amount, flowing, aligned, width;
  return (t) => {
    const pouring = g.start !== null;
    const resting = !pouring && t - g.feedback?.t < 260;
    const level = pouring || resting ? g.fill : 0;
    const line = resting ? g.lastLine : g.line;
    const radius = resting ? g.lastRadius : g.radius;
    if (last !== line || pouring !== flowing || width !== radius) {
      last = line;
      width = radius;
      flowing = pouring;
      band.setAttribute('transform', 'translate(0 ' + (118 - line * 1.1) + ') scale(1 ' + radius / 11 + ')');
      stream.classList.toggle('on', pouring);
      key.classList.toggle('stop-pour', pouring);
      key.textContent = pouring ? '멈추기' : '따르기';
      cup.ariaLabel = key.textContent + ' · 목표 ' + line + '%';
    }
    const ready = pouring && g.inBand;
    if (aligned !== ready) {
      aligned = ready;
      cup.classList.toggle('on-target', ready);
    }
    if (amount === level) return;
    if (!amount || !level) surface.style.display = fill.style.display = level ? '' : 'none';
    amount = level;
    const shift = 'translate(0 ' + (118 - level * 1.1) + ')';
    fill.setAttribute('transform', shift);
    surface.setAttribute('transform', shift);
  };
}

function market(field, g) {
  const crates = mount(field, pantry(0, 10) + tiles(g, '<span class="face"></span>'));
  let last, shelf;
  return () => {
    if (g.open.length === last && shelf === g.cells) return;
    shelf = g.cells;
    last = g.open.length;
    crates.forEach((el, i) => {
      const found = g.found.includes(i);
      const open = found || g.open.includes(i);
      const seen = g.seen.has(i);
      const state = found ? 'found' : !open ? 'covered' : last === 2 ? 'mismatch' : '';
      const style = seen ? (state ? state + ' seen' : 'seen') : state;
      if (el.className === style) return;
      const face = el.firstChild;
      if (found) pulse(face, { scale: [1, 1.09, 1] }, 225);
      el.className = style;
      el.ariaLabel = found
        ? goods[g.cells[i]] + ', 짝 맞춤'
        : open
          ? goods[g.cells[i]]
          : '상자 ' + (i + 1) + (seen ? ', 확인함' : '');
      const value = open ? String(g.cells[i]) : '';
      if (el.value !== value) {
        el.value = value;
        face.innerHTML = open ? food(value) : '';
        pulse(face, { transform: ['rotateY(76deg)', 'none'] }, 135);
      }
    });
  };
}

function factory(field, g) {
  const [control, pile, carrier, plumb, missed] = mount(
    field,
    button(
      0,
      `<span class="dock"></span><span class="tower-blocks"></span>
      <span class="traveller"><span class="cargo sling"></span><span class="plumb"></span></span>
      <span class="cargo tumble"></span><span class="key golden">Drop</span>`,
      '상자 떨어뜨리기',
    ),
    'button,.tower-blocks,.traveller,.plumb,.tumble',
  );
  let ready, aligned;
  return (t, changed) => {
    if (changed) {
      const height = (g.stack.length - 1) * 11.4;
      if (g.feedback?.points < 0) {
        missed.style.left = g.drop + '%';
        const side = g.drop < g.stack.at(-1) ? -1 : 1;
        fly(
          missed,
          ['none', 'translateY(310%)', `translate(${side * 38}%,720%) rotate(${side * 65}deg)`],
          g.cooldown,
          'ease-in',
        );
      } else {
        // Keep the landing area in view through long streaks.
        if (pile.children.length === g.stack.length) {
          pile.firstChild.remove();
          let i = 0;
          for (const box of pile.children) {
            box.style.bottom = i++ * 11.4 + '%';
            pulse(box, { transform: ['translateY(-100%)', 'none'] }, 155);
          }
        }
        const box = document.createElement('span');
        box.className = 'cargo';
        box.style.left = g.stack.at(-1) + '%';
        box.style.bottom = height + '%';
        pile.append(box);
        if (height) {
          const rows = (81 - 8) / (11.4 * 0.81) - g.stack.length;
          pulse(
            box,
            [
              { transform: 'translateY(' + -100 * rows + '%)', easing: 'ease-in' },
              { transform: 'scale(1.04,.92)', offset: 0.77 },
              { transform: 'none' },
            ],
            g.cooldown,
          );
        }
        plumb.style.bottom = 19 + 0.81 * (height + 11.4) + '%';
      }
    }
    const active = t >= g.lock;
    if (ready !== active) {
      ready = active;
      carrier.hidden = !active;
      control.classList.toggle('loading', !active);
      control.ariaDisabled = !active;
      if (active && g.feedback) pulse(carrier.firstChild, { scale: [0.75, 1] }, 105);
    }
    const onTarget = active && g.aligned;
    if (aligned !== onTarget) {
      aligned = onTarget;
      control.classList.toggle('on-target', aligned);
    }
    if (active) carrier.style.transform = 'translate3d(' + (g.x - 50) + '%,0,0)';
  };
}

function tower(field, g, hint) {
  const next = addPrompt(hint, 'next-floor');
  const floors = mount(field, tiles(g, '<span></span>'));
  let panel;
  return (t, changed) => {
    if (panel === g.cells && (!changed || g.feedback.points < 0)) return;
    next.textContent = g.index === 12 ? '완료!' : (g.down ? '아래 ' : '위 ') + g.next;
    floors.forEach((el, i) => {
      const n = g.cells[i];
      if (panel !== g.cells) {
        el.firstChild.textContent = n;
        el.ariaLabel = n + '층';
      }
      const lit = g.down ? n > g.next : n < g.next;
      if (el.ariaPressed === String(lit)) return;
      if (lit) pulse(el.firstChild, { scale: [0.78, 1.14, 1] }, 180);
      el.classList.toggle('lit', lit);
      el.ariaPressed = lit;
    });
    panel = g.cells;
  };
}

export function board(field, game, hint) {
  const { kind } = game;
  const paint = { press, news, pizza, coffee, market, factory, tower }[kind](field, game, hint);
  const keys = field.querySelectorAll('[data-tap]');
  const pop = document.createElement('span');
  pop.className = 'rush-pop';
  pop.ariaHidden = true;
  let target;
  return (t, changed) => {
    const f = game.feedback;
    paint(t, changed);
    if (target && (changed || t - f.t >= 440 || game.start != null || game.open?.length === 1)) {
      target.classList.remove('miss');
      pop.remove();
      target = null;
    }
    if (!changed || !f?.points) return;
    const miss = f.points < 0;
    if (!miss && (kind === 'tower' || kind === 'market' || (game.order && game.index < game.order.length)))
      return;
    target = keys[Math.max(0, f.i)];
    if (miss) {
      target.classList.add('miss');
      pulse(target.firstChild, { translate: ['-3px', '3px', '-2px', '2px', '0'] }, 155);
    }
    const side = kind === 'coffee' ? (game.fill < game.lastLine ? '적음 ' : '많음 ') : '';
    pop.textContent = miss ? side + '−1s' : '+' + f.points;
    target.append(pop);
    fly(pop, ['translateY(20%) scale(.85)', 'translateY(-16%) scale(1.06)', 'translateY(-36%)'], 440);
  };
}
