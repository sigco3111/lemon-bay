import { icon } from '../interface/art.js';
import { escape } from '../interface/format.js';
import { ROUND_LIMIT, RUSH_FACTOR, RUSH_TIME, RUSH_STEP, MAX_RUSH, rushFactor } from '../mechanics/rush.js';
import { alarm } from '../interface/rush-ui.js';
import { multiplier, round } from './games.js';
import { board, pulse, scaleBar } from './boards.js';
import { controls, focus, isActionKey } from './input.js';

const minutes = RUSH_TIME / 60000;
const points = (n) => n.toLocaleString('en-US');

function preventRepeat(event) {
  if (event.repeat && isActionKey(event.key)) event.preventDefault();
}

export function play(panel, site, opened, finish) {
  // Only the first round awards a prize.
  let active = attempt(panel, site, opened, finish, offerPractice, 0);
  // Release the old board while the score screen is open. Keep only the best score.
  function offerPractice(best) {
    active.dispose();
    active = null;
    return () => {
      active = attempt(panel, site, Date.now(), null, offerPractice, best);
    };
  }
  return {
    update: (now) => active?.update(now),
    dispose: () => active?.dispose(),
  };
}

function attempt(panel, site, opened, finish, rematch, best) {
  const { game: g, update: step, tap } = round(site.kind);
  const practice = !finish;
  const goal = points(g.goal);
  const practiceTitle = () => (g.score > best ? '신기록!' : '목표 달성!');
  const reward = practice
    ? `<b>최고 ${points(best)}점</b><small>연습에서는 보너스가 없어요</small>`
    : `<b>${icon('coin')} ${RUSH_FACTOR}배 이상 판매 · ${minutes}분</b><small>닫으면 이번 러시를 포기해요</small>`;
  panel.innerHTML = `<div class="board enter rush-board">
    <header>${alarm}<h2 id="panel-title">${practice ? '연습' : '러시 아워'}</h2>
      <button class="tool exit" data-do="close" aria-label="${practice ? '연습 닫기' : '닫고 이번 러시 포기'}">${icon('x')}</button>
    </header>
    <div class="rush-body">
      <div class="rush-intro">
        <div class="rush-heading">${icon(site.kind)}
          <div><strong>${g.title}</strong><small>${escape(site.name)}</small></div>
          <span class="rush-time">${icon('clock')}<time role="timer"></time></span>
        </div>
        <p id="rush-hint">${g.hint} </p>
        <div class="rush-score" role="status">
          <span><b>0</b> / ${goal} pts</span>
          <span class="rush-chain"><span></span><b>1×</b><i></i></span>
        </div>
        <div class="rush-meter"><i></i></div>
      </div>
      <div class="playfield play-${g.kind}" role="group" aria-label="${g.title}" aria-describedby="rush-hint"></div>
      <div class="rush-reward">${reward}</div>
    </div>
  </div>`;
  const [exit, body, clock, hint, pointsBox, chain, bar, field, footer] = panel.querySelectorAll(
    '.exit, .rush-body, time, #rush-hint, .rush-score > span, .rush-meter i, .playfield, .rush-reward',
  );
  const score = pointsBox.firstElementChild;
  const paint = board(field, g, hint);
  const [streak, factor, pace] = chain.children;
  const timer = clock.parentElement;
  // Keep motion continuous and honor the deadline after sleep.
  const origin = performance.now() - Math.max(0, Date.now() - opened);
  let closed = false, expired = false, tier = 0, displayed = 0;
  let reveal, last, lastChain, second;

  function result() {
    const high = Math.max(g.score, best);
    let title, message;
    if (g.result === 'time') {
      title = '시간 종료!';
      const gap = g.goal - g.score;
      message = g.score
        ? '목표 ' + goal + '점까지 ' + points(gap) + '점 부족'
        : '이기려면 ' + goal + '점이 필요해요';
    } else if (!tier) {
      title = '러시 종료';
      message = '이번 방문은 보너스가 없어요';
    } else if (practice) {
      title = practiceTitle();
      message = '최고 ' + points(high) + '점';
    } else {
      title = '러시 아워 성공!';
      message = icon('coin') + ' ' + tier + '배 판매 · ' + minutes + '분';
    }
    body.className = 'rush-result' + (tier ? ' victory' : '');
    body.innerHTML = `<div class="rush-medal">${icon(site.kind)}</div>
      <h3>${title}</h3><b>${g.title} · ${points(g.score)}점</b>
      <p>${message}</p>
      <div class="rush-actions">
        <button class="key ${practice ? 'ivory' : 'green'}" data-do="close">마을로 돌아가기</button>
        <button class="key ${practice ? 'green' : 'ivory'}" data-practice>${practice ? '다시 하기' : '연습'}</button>
      </div>`;
    body.setAttribute('role', 'status');
    body.addEventListener('keydown', preventRepeat);
    const [back, again] = body.querySelectorAll('button');
    again.addEventListener('click', rematch(high), { once: true });
    focus(practice ? again : back);
  }

  function secure(earned) {
    if (!tier) {
      exit.ariaLabel = '닫기';
      footer.classList.add('secured');
      pointsBox.classList.add('secured');
    }
    tier = earned;
    if (!practice) {
      const threshold = g.goal + (tier + 1 - RUSH_FACTOR) * RUSH_STEP;
      const nextTier = tier < MAX_RUSH ? points(threshold) + '점에서 ' + (tier + 1) + '배' : '최대 보너스';
      footer.innerHTML = `<b>${icon('coin')} ${tier}배 확보</b><small>${nextTier}</small>`;
    }
    if (!practice || best > g.score) pulse(footer.firstChild, { scale: [1, 1.1, 1] });
  }

  function update(now, index) {
    if (closed || g.result) return;
    const t = Math.max(displayed, now - opened, performance.now() - origin);
    if (index != null) tap(index, t, displayed);
    step(t);
    const changed = last !== g.feedback;
    paint(t, changed);
    displayed = t;
    const remaining = Math.max(0, Math.min(g.seconds * 1000, (g.end ?? ROUND_LIMIT) - t));
    const tenths = Math.ceil(remaining / 100);
    if (second !== tenths) {
      second = tenths;
      clock.textContent = (tenths / 10).toFixed(1) + 's';
      timer.classList.toggle('last-seconds', tenths <= 50);
    }
    if (lastChain !== g.chain) {
      lastChain = g.chain;
      streak.textContent = '연속 ' + lastChain;
      const text = multiplier(lastChain) + '×';
      if (factor.textContent !== text) factor.textContent = text;
      chain.classList.toggle('hot', lastChain >= 4);
      pace.hidden = !lastChain;
      if (lastChain === 4 || lastChain === 8) pulse(factor, { scale: [1, 1.24, 1] });
    }
    if (lastChain) scaleBar(pace, Math.max(0, (g.until - t) / g.chainTime));
    if (changed) {
      last = g.feedback;
      if (last?.points < 0) pulse(timer, [{ backgroundColor: '#fe3b13' }, {}], 330);
      else if (last?.points > 0) {
        score.textContent = points(g.score);
        scaleBar(bar, Math.min(1, g.score / g.goal));
        const earned = rushFactor(g.score);
        if (earned > tier && !expired) {
          expired = !practice && !finish(g.score);
          if (closed) return;
          if (!expired) secure(earned);
        }
        if (practice && tier) {
          const label = practiceTitle();
          if (footer.lastChild.textContent !== label) footer.lastChild.textContent = label;
        }
      }
    }
    if (g.result) {
      if (!practice) finish(0);
      if (closed) return;
      exit.ariaLabel = '닫기';
      reveal = setTimeout(result, 300);
    }
  }
  const unbind = controls(field, g, (i) => update(Date.now(), i));
  if (!panel.open) panel.showModal();
  focus(field.querySelector('button'));
  update(opened);
  return {
    update,
    dispose() {
      closed = true;
      clearTimeout(reveal);
      unbind();
    },
  };
}
