// All seven games are continuous score attacks. A move returns its base
// points, -1 for a one-second penalty, 0 for a neutral reveal, or
// undefined for an intermediate or ignored input.
import { ROUND_LIMIT, RUSH_GOAL } from '../mechanics/rush.js';

export function cluster(cells, i) {
  if (!Number.isInteger(i) || i < 0 || i >= cells.length) return [];
  const found = [i];
  for (const k of found) {
    for (const j of [k - 5, k + 5, k - 1, k + 1])
      if (Math.abs((j % 5) - (k % 5)) < 2 && cells[j] === cells[i] && !found.includes(j)) found.push(j);
  }
  return found;
}

function press(pick) {
  const cells = Array.from({ length: 20 }, () => pick(4));
  // Request a fruit with a real edge-connected group. If none remain,
  // turn one newly spawned fruit into a match with its neighbour.
  function request(column, previous) {
    // Check every edge once, in first-tile order for the random draw.
    const choices = new Set(
      cells.filter((fruit, i) => fruit === cells[i + 5] || (i % 5 < 4 && fruit === cells[i + 1])),
    );
    if (!choices.size) {
      cells[column] = cells[column + 5];
      return cells[column];
    }
    if (choices.size > 1) choices.delete(previous);
    return [...choices][pick(choices.size)];
  }
  return {
    title: '시트러스 스플래시',
    hint: '같은 과일 두 개 이상을 한 번에 누르세요.',
    chainTime: 1250,
    cells,
    fruit: request(0),
    move(i, t) {
      if (this.picked?.includes(i) && t - this.feedback.t < 115) return;
      const group = cells[i] === this.fruit && cluster(cells, i);
      if (!group || group.length < 2) {
        this.picked = [];
        return -1;
      }
      for (const k of group) cells[k] = -1;
      for (let j = 19; j >= 0; j--) {
        if (cells[j] >= 0) continue;
        let k = j;
        while (k >= 0 && cells[k] < 0) k -= 5;
        cells[j] = k < 0 ? pick(4) : cells[k];
        if (k >= 0) cells[k] = -1;
      }
      this.picked = group;
      this.fruit = request(i % 5, this.fruit);
      return 40 + Math.min(3, group.length - 2) * 14;
    },
  };
}

function news(pick) {
  return {
    title: '신문 배달',
    hint: '빨간 깃발에 배달하세요. 파란 깃발은 함정이에요.',
    buttons: 6,
    chainTime: 950,
    target: pick(6),
    switched: 0,
    change: 1150,
    next(t, delay) {
      this.previous = this.target;
      this.target = (this.target + 1 + pick(5)) % 6;
      this.decoy = (this.target + 1 + pick(5)) % 6;
      this.switched = t + delay;
      this.change = this.switched + Math.max(570, 1150 - this.hits * 24);
    },
    tick(t) {
      while (t >= this.change) {
        this.chain = 0;
        this.next(this.change, 0);
      }
    },
    move(i, t) {
      if (i === this.previous && t - this.switched < 100) return;
      if (i !== this.target) return -1;
      const quick = t - this.switched <= 390;
      this.lock = t + 80;
      this.next(t, 80);
      return quick ? 60 : 40;
    },
  };
}

function pizza(pick) {
  const ticket = (n) => {
    const order = [];
    for (let i = 0; i < n; i++) {
      let item = pick(4);
      if (item === order[i - 1] && item === order[i - 2]) item = (item + 1) % 4;
      order.push(item);
    }
    return order;
  };
  return {
    title: '피자 퍼레이드',
    hint: '주문표를 왼쪽부터 순서대로 채우세요. 다 채우면 보너스예요.',
    buttons: 4,
    chainTime: 780,
    order: ticket(4),
    index: 0,
    served: 0,
    tick(t) {
      if (this.index === this.order.length && t >= this.lock) {
        this.index = 0;
        this.order = ticket(Math.min(6, 4 + this.served));
      }
    },
    move(i, t) {
      if (this.order[this.index] !== i) return -1;
      if (++this.index < this.order.length) return 18;
      this.served++;
      this.lock = t + 115;
      return 54;
    },
  };
}

function coffee(pick) {
  const mark = () => 38 + pick(43);
  return {
    title: '완벽한 따르기',
    hint: '누르고 있거나 두 번 누르세요. 초록 중심선에 맞추면 점수가 더 커요.',
    chainTime: 1950,
    line: mark(),
    radius: 10,
    rate: 20,
    start: null,
    fill: 0,
    tick(t) {
      if (this.start === null) return;
      this.fill = Math.min(100, (t - this.start) / this.rate);
      this.inBand = Math.abs(this.fill - this.line) <= this.radius;
      if (this.fill === 100) return this.move(0, t);
    },
    move(_, t) {
      if (this.start === null) {
        this.start = t;
        this.fill = 0;
        this.inBand = false;
        return;
      }
      this.start = null;
      this.lastLine = this.line;
      this.lastRadius = this.radius;
      this.line = mark();
      if (!this.inBand) return -1;
      this.rate = Math.max(13, this.rate - 0.6);
      this.radius = Math.max(5, this.radius - 0.45);
      return Math.abs(this.fill - this.lastLine) <= 2.5 ? 140 : 90;
    },
  };
}

function market(_, shuffle) {
  function shelf() {
    const products = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 6);
    return shuffle([...products, ...products]);
  }
  return {
    title: '마켓 짝 맞추기',
    hint: '같은 것끼리 짝을 맞추세요. 이미 본 상자끼리 틀리면 1초를 잃어요.',
    chainTime: 2350,
    cells: shelf(),
    found: [],
    seen: new Set(),
    open: [],
    tick(t) {
      if (this.open.length === 2 && t >= this.hide) this.open = [];
      if (this.found.length === 12 && t >= this.lock) {
        this.cells = shelf();
        this.found = [];
        this.seen.clear();
      }
    },
    move(i, t) {
      if (this.found.includes(i)) return;
      // A new crate dismisses a mismatch without eating that tap.
      if (this.open.length === 2) {
        if (this.open.includes(i) && t - this.feedback.t < 145) return;
        this.open = [];
      }
      if (this.open.includes(i)) return;
      this.open.push(i);
      if (this.open.length < 2) return;
      const first = this.open[0];
      const known = this.seen.has(i) && this.seen.has(first);
      this.seen.add(i).add(first);
      if (this.cells[i] !== this.cells[first]) {
        this.hide = t + 590;
        return known ? -1 : 0;
      }
      this.found.push(...this.open);
      this.open = [];
      if (this.found.length < 12) return 100;
      this.lock = t + 230;
      return 240;
    },
  };
}

function factory(pick) {
  return {
    title: '상자 크레인',
    hint: '맨 위 상자에 떨어뜨리세요. 가운데에 맞출수록 점수가 커요.',
    chainTime: 1550,
    stack: [50],
    offset: -pick(1250),
    side: pick(2) ? 1 : -1,
    reach: 34,
    speed: 0.0025,
    cooldown: 240,
    tick(t) {
      const phase = Math.max(0, t - this.offset) * this.speed;
      this.x = 50 + this.side * this.reach * Math.cos(phase);
      this.error = Math.abs(this.x - this.stack.at(-1));
      this.aligned = this.error <= 10;
    },
    move(_, t) {
      this.drop = this.x;
      const top = this.aligned ? this.x : this.stack.at(-1);
      this.side = top < 50 ? 1 : -1;
      this.reach = Math.max(29 + pick(9), Math.abs(top - 50));
      // Vary the travel time to center, so a fixed tapping rhythm cannot
      // solve the stack. Each swing keeps a constant angular speed.
      const swing = 380 + pick(476) - 4 * Math.min(12, this.hits);
      this.speed = Math.PI / (2 * swing);
      this.offset = this.lock = t + this.cooldown;
      if (!this.aligned) return -1;
      this.stack.push(this.drop);
      if (this.stack.length > 5) this.stack.shift();
      return this.error <= 3 ? 110 : 70;
    },
  };
}

function tower(_, shuffle) {
  const panel = () => shuffle(Array.from({ length: 12 }, (_, i) => i + 1));
  return {
    title: '급행 엘리베이터',
    hint: '층을 순서대로 누르세요.',
    chainTime: 1050,
    cells: panel(),
    index: 0,
    down: false,
    next: 1,
    tick(t) {
      if (this.index === 12 && t >= this.lock) {
        this.index = 0;
        this.cells = panel();
        this.down = !this.down;
        this.next = this.down ? 12 : 1;
      }
    },
    move(i, t) {
      const value = this.cells[i];
      if (this.down ? value > this.next : value < this.next) return;
      if (value !== this.next) return -1;
      this.next += this.down ? -1 : 1;
      if (++this.index < 12) return 30;
      this.lock = t + 180;
      return 86;
    },
  };
}

export const games = { press, news, pizza, coffee, market, factory, tower };
export const multiplier = (chain) => (chain >= 8 ? 2 : chain >= 4 ? 1.5 : 1);

export function round(kind, random = Math.random) {
  const pick = (n) => Math.floor(random() * n);
  const shuffle = (a) => {
    for (let i = a.length - 1; i; i--) {
      const j = pick(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const game = Object.assign(games[kind](pick, shuffle), {
    kind,
    seconds: 20,
    goal: RUSH_GOAL,
    score: 0,
    hits: 0,
    chain: 0,
    until: 0,
    lock: 0,
    end: null,
    result: null,
    feedback: null,
  });
  function resolve(base, i, t) {
    if (base === undefined) return;
    if (base > 0) {
      game.hits++;
      game.chain = t < game.until ? game.chain + 1 : 1;
      game.until = t + game.chainTime;
    } else if (base < 0) {
      game.chain = 0;
      game.end = Math.max(t, game.end - 1000);
    }
    const points = base * multiplier(game.chain);
    if (points > 0) game.score += points;
    game.feedback = { i, base, points, t };
    if (t >= game.end) finish();
  }
  function finish() {
    game.result = game.score >= game.goal ? 'won' : 'time';
  }
  const count = game.cells?.length ?? game.buttons ?? 1;
  let clock = 0;
  function active(t) {
    if (!Number.isFinite(t) || t < clock || game.result) return false;
    if (t >= (game.end ?? ROUND_LIMIT)) finish();
    return !game.result;
  }
  function update(t) {
    if (!active(t)) return;
    clock = t;
    if (t >= game.until) game.chain = 0;
    resolve(game.tick?.(t), -1, t);
  }
  function tap(i, t, displayed = t) {
    // Judge the deadline at contact but aim at the last visible frame,
    // with a bounded allowance for suspended tabs.
    if (!active(t)) return;
    const frame = Math.min(t, Math.max(clock, t - 64, displayed));
    const last = game.feedback;
    update(frame);
    if (game.result || last !== game.feedback || !Number.isInteger(i) || i < 0 || i >= count) return;
    if (game.lock > frame) return;
    if (last?.points < 0 && last.i === i && i !== game.target && kind !== 'coffee' && t - last.t < 165)
      return;
    clock = t;
    game.end ??= Math.min(ROUND_LIMIT, t + game.seconds * 1000);
    resolve(game.move(i, t), i, t);
  }
  update(0);
  return { game, update, tap };
}
