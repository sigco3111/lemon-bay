import { icon } from './art.js';
import { tillFull } from '../mechanics/economy.js';
import { offer, visitAge, OPEN, LAST_CALL, RUSH_TIME, RUSH_FACTOR } from '../mechanics/rush.js';

// Reuse the cream collection pointer, but give the clock a red enamel
// case and a raised alarm mark to distinguish it from a speed combo.
export const alarm = `<svg class="alarm" aria-hidden="true" viewBox="0 0 64 64">
  <path fill="#e8522b" d="M6 25C-3 14 10 1 22 8Zm31-18c7-8 21 4 16 12Z"/>
  <path stroke-width="5" stroke-linecap="round" d="m14 50-4 6m29-5 5 5"/>
  <circle cx="27" cy="33" r="23" fill="#ec582c"/>
  <circle cx="27" cy="33" r="18" fill="#fff3c6"/>
  <path d="M27 21v12l-8 6" stroke-linecap="round" stroke-width="4" fill="none"/>
  <circle cx="27" cy="33" r="2" fill="#40232a"/>
  <path d="M45 36 44 17q0-6 6-6h6q6 0 5 6l-5 20q-1 4-6 3t-5-4Z" fill="#ffd139"/>
  <circle fill="#ffcf21" cx="49" cy="50" r="7"/>
  <path stroke="#fff8bc" d="m49 23 .2-6h5" stroke-linecap="round" fill="none"/>
</svg>`;
export const bolt = `<svg class="bolt" aria-hidden="true" viewBox="0 0 28 38"><path d="M12 2h14L16 15h9L6 36l5-15H2Z"/></svg>`;
export const clockText = (ms) => {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
};

export function rushCard(state, id) {
  if (offer(state) !== id) return '';
  return `<button class="rush-card" data-do="rush" data-id="${id}">${alarm}
    <span><b>러시 아워 하기</b><small>${RUSH_FACTOR}배 이상 판매하면 ${RUSH_TIME / 60000}분 지속</small></span>
    <time data-rush-offer>${clockText(LAST_CALL - visitAge(state))}</time>${icon('arrow')}</button>`;
}

// Centre the two markers on the roof, keeping six pixels between their
// edges. Move the pair as one to fit a clock or a wider reward badge.
export function clockPosition({ width, height, buttons }, x, y, size, side, boost) {
  const half = (boost ? 32 : 25) * size;
  const spread = side ? side + 3 : 0;
  const margin = half + spread + 7;
  const middle = Math.max(margin, Math.min(width - margin, x));
  const center = middle + spread;
  if (Math.abs(middle - x) >= 35) return null;

  let top = 8,
    bottom = height - 8;
  for (const button of buttons) {
    if (button.right + 6 < center - half || button.left - 6 > center + half) continue;
    if (button.top < height / 2) top = Math.max(top, button.bottom + 8);
    else bottom = Math.min(bottom, button.top - 8);
  }
  const pinY = Math.max(y, top + (boost ? 49 : 62) * size);
  // On narrow screens a focused tower can extend behind the wallet.
  const focused = Math.abs(x - width / 2) < width * 0.12 && y > height * 0.14;
  if (pinY >= bottom || (pinY - y >= 26 && !focused)) return null;
  return { x: center, y: pinY, shift: side ? middle - x - half - 3 : 0 };
}

export function show(el, visible) {
  if (el.hidden !== !visible) el.hidden = !visible;
}

export function pinAt(el, x, y, scale) {
  el.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-100%) scale(${scale})`;
}

export function rushPins(hud, panel, state) {
  const contents = '<span></span><time></time>';
  hud.insertAdjacentHTML(
    'beforeend',
    `
    <button id="rush-pin" class="rush-pin" hidden>${contents}</button>
    <button id="rush-guide" hidden></button>
    <span class="sr" role="status" id="rush-note"></span>`,
  );
  const [pin, guide, note] = ['#rush-pin', '#rush-guide', '#rush-note'].map(s => hud.querySelector(s));
  const markers = new Map();
  let phase, id, name, revision, display, lastSites, liveBoost;
  let loaded, bounds;
  const load = () =>
    (loaded ??= import('../minigames/play.js').catch((e) => {
      loaded = null;
      throw e;
    }));
  function sync(project, blocked, following, view, zoom, dirty, coinScale) {
    const { rush, sites } = state;
    const age = visitAge(state);
    if (!phase && !markers.size && (!rush || (!dirty && age >= LAST_CALL))) return false;
    const live = offer(state), shopId = rush?.shop, shop = sites[shopId];
    const arriving = age < OPEN;
    const heading = arriving ? '손님 오는 중' : live && '러시 아워';
    let change = phase !== heading || id !== shopId || name !== shop?.name || lastSites !== sites;
    if (change) {
      phase = heading;
      id = shopId;
      name = shop?.name;
      lastSites = sites;
      note.textContent = live ? name + ' · ' + phase + '. 시계를 눌러 시작하세요.'
        : arriving ? phase + '. 코치를 따라가세요.' : '';
      if (phase) {
        if (!guide.firstChild) guide.innerHTML = `${alarm}<span><b></b><small></small></span>${icon('focus')}`;
        guide.querySelector('b').textContent = phase;
        guide.querySelector('small').textContent = arriving ? '코치를 따라가세요' : name;
        guide.dataset.do = 'rush-locate';
        guide.dataset.id = arriving ? 'coach' : id;
        guide.setAttribute('aria-label', arriving ? note.textContent : name + ' 찾기 · 러시 아워');
        load().catch(() => {});
      }
    }

    // The offer can hide a boost on the same roof. Its expiry still
    // updates an open sales panel without announcing a second visit.
    const covered = shop?.perks.rushHour;
    change ||= liveBoost !== covered;
    liveBoost = covered;
    // The economy bumps the revision on every win, expiry and demolition.
    if (change || dirty) {
      for (const [key, { el, boost }] of markers) {
        const current = key === live ? null : sites[key]?.perks.rushHour;
        if (boost === current && (el === pin) === (key === id)) continue;
        if (el === pin) pin.hidden = true;
        else el.remove();
        markers.delete(key);
        change = true;
      }
    }
    // A new award belongs to the current visit. Other tills changing
    // need no village scan while the visit and its reward stay the same.
    if (change) {
      for (const key in sites) {
        const site = sites[key];
        const boost = key === live ? null : site.perks?.rushHour;
        if ((!boost && key !== live) || markers.has(key)) continue;
        const el = key === id ? pin : pin.cloneNode(false);
        if (el !== pin) {
          el.removeAttribute('id');
          el.innerHTML = contents;
          hud.append(el);
        }
        el.dataset.do = boost ? 'open' : 'rush';
        el.dataset.id = key;
        el.classList.toggle('serving', !!boost);
        const badge = el.querySelector('span');
        badge.className = boost ? 'rush-win' : 'rush-clock';
        const award = boost && boost.factor + '×';
        badge.innerHTML = boost ? bolt + '<span></span>' : alarm;
        if (boost) badge.querySelector('span').textContent = award;
        el.setAttribute('aria-label', boost ? site.name + ' · ' + award + ' 판매' : site.name + '에서 러시 아워');
        markers.set(key, { el, boost, timer: el.querySelector('time'), shift: 0 });
      }
    }
    for (const marker of markers.values()) {
      const left = marker.boost ? marker.boost.until - state.time : LAST_CALL - age;
      const second = Math.ceil(left / 1000);
      if (marker.second !== second) {
        marker.second = second;
        marker.timer.textContent = clockText(left);
        if (panel.open && !marker.boost) {
          const detail = panel.querySelector('[data-rush-offer]');
          if (detail) detail.textContent = marker.timer.textContent;
        }
      }
    }
    const next = blocked || panel.open ? 'hidden' : following ? 'guide' : 'pins';
    if (!change && !dirty && revision === view && display === next) return false;
    display = next;
    revision = view;
    const visible = display === 'pins';
    if (change) bounds = null;
    if (visible && markers.size && (bounds?.width !== innerWidth || bounds.height !== innerHeight)) {
      bounds = {
        width: innerWidth,
        height: innerHeight,
        buttons: Array.from(hud.querySelectorAll('.corner, .toolbelt'), el => el.getBoundingClientRect())
          .filter(box => box.width),
      };
    }
    const size = Math.min(1.1, Math.max(0.88, innerHeight / (zoom * 61)));
    for (const [key, marker] of markers) {
      const { el, boost } = marker;
      let position;
      if (visible) {
        const [x, y] = project(key);
        const side = tillFull(sites[key]) ? 40 * coinScale : 0;
        position = clockPosition(bounds, x, y, size, side, boost);
      }
      marker.shift = position?.shift ?? 0;
      show(el, position);
      if (position) pinAt(el, position.x, position.y, size);
    }
    show(guide, display !== 'hidden' && (arriving || (live && pin.hidden)));
    return change;
  }
  return { sync, load, shift: key => markers.size ? markers.get(key)?.shift ?? 0 : 0 };
}
