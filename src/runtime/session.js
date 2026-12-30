import { act, advance, VERSION } from '../mechanics/economy.js';
import {
  createRun, village, afterAction, stageReport, summary, uuid, packRow, unpackRow,
  VAULT_BUCKET, vaultShops, appendRecord, records, allVaults, readVault,
} from '../storage/records.js';
import { LAST_CALL, ROUND_LIMIT } from '../mechanics/rush.js';
import { decode, record, timeline, decisions, PAGE, CHUNK, apply } from '../storage/journal.js';
import { openStorage, memoryStorage } from '../storage/storage.js';
import { packRun, unpackRun } from '../storage/snapshot.js';
import { joinBytes, put, putId, reader } from '../storage/bytes.js';

// Older tabs can still write their own current pointer and directory.
const current = VERSION + '/';
const key = (id, path = '') => current + id + '/' + path;
const activeIndex = VERSION + ':';
const older = row => typeof row?.id === 'string' && row.version !== VERSION;
const indexKey = id => activeIndex + id;
// Prefix the digit count for chronological key order.
function ordinal(n) {
  const digits = n.toString(36);
  return digits.length.toString(36) + digits;
}
const bucketKey = (id, level) => key(id, 'vault/') + ordinal(Math.floor((level - 1) / VAULT_BUCKET));
const ACTIVE_WINDOW = 60_000;
const CLOCK_SAVE = 20_000;

function requireVillage(found) {
  if (!found) throw Error('Village not found');
}
async function readRun(tx, id, known) {
  requireVillage(id && typeof id === 'string');
  const [bytes, index] = await Promise.all([tx.get(key(id, 'snapshot')), known ?? tx.get(indexKey(id))]);
  if (!index) {
    // A different tab may have switched to this village before refresh.
    const latest = await readCurrent(tx);
    if (latest?.id === id) return latest;
    requireVillage(older(await tx.get('list/' + id)));
  } else {
    const row = unpackRow(index);
    requireVillage(bytes && row?.id === id);
    if (row.version === VERSION && bytes instanceof Uint8Array) return unpackRun(bytes, row);
  }
  throw Error('This village is from another version');
}

// Each active commit writes the clock and recent actions. A checkpoint also replaces the base.
function commit(tx, revision, { row, data, source, suffix }) {
  if (data) {
    const packed = [packRow(row), data];
    tx.put(current, packed);
    if (source) remember(tx, source, row, packed);
  }
  const bytes = [0];
  putId(bytes, revision);
  put(bytes, row.asOf);
  put(bytes, row.activeMs);
  tx.put(activeIndex, suffix ? joinBytes(bytes, suffix) : Uint8Array.from(bytes));
}
function select(tx, run) {
  run.revision = uuid();
  commit(tx, run.revision, { row: summary(run, run.snapshot), data: packRun(run) });
  return run;
}
function writeRun(tx, run) {
  tx.put(key(run.id, 'snapshot'), packRun(run));
  tx.put(indexKey(run.id), packRow(summary(run, run.snapshot)));
}
function marker(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes[0] !== 0) return;
  const next = reader(bytes, 1);
  return { revision: next.id(), asOf: next(), activeMs: next(), suffix: bytes.subarray(next.pos) };
}
async function readPointer(tx) {
  return marker(await tx.get(activeIndex));
}

function rememberPeak({ snapshot: { coins }, lifetime, stage }) {
  if (coins > lifetime.peakBalance) lifetime.peakBalance = coins;
  if (coins > stage.peakBalance) stage.peakBalance = coins;
}
// Sparse page-boundary checkpoints support fast seeking after reload.
const INTERVAL = 16 * PAGE;
function seekPoint(row, [index, data]) {
  return { index: row.actions, bytes: index.length + data.length, time: row.created + row.elapsedMs,
    read: () => unpackRun(data, unpackRow(index)).snapshot };
}
function remember(tx, log, row, packed) {
  const index = row.actions;
  if (index < 64 || packed[0].length + packed[1].length > 8192) return;
  const book = log.book ??= { marks: [], gap: 128, saved: Math.floor((index - 1) / INTERVAL) };
  book.previous = book.latest;
  book.latest = seekPoint(row, packed);
  // First safe page per interval, with a 3% journal budget including the key.
  const interval = Math.floor(index / INTERVAL);
  if (!(index % PAGE) && interval > book.saved) {
    book.saved = interval;
    if ((book.latest.bytes + 64) * index < 0.03 * INTERVAL * row.historyBytes)
      tx.put(key(row.id, 'log/') + ordinal(index) + 'm', packed);
  }
  if (index % book.gap) return;
  // Bound the in-memory samples as the recording grows.
  book.marks.unshift(book.latest);
  while (book.marks.length > 128 || book.marks.reduce((n, m) => n + m.bytes, 0) > 65536) {
    book.gap *= 2;
    book.marks = book.marks.filter(m => !(m.index % book.gap));
  }
}
function anchor({ count, tail }, { rush }) {
  return { first: rush?.first, count, start: tail.length };
}

function receipt(run, snapshot, action, id, value, cash, level, packet) {
  const { log, baseline, activeMs } = run;
  const { rush, time } = snapshot;
  const view = village(snapshot);
  const levels = action === 'invest' ? snapshot.sites[id].level - level : 0;
  const completed = afterAction(run, snapshot, action, cash, levels, view);
  const page = record(log, snapshot, time - run.created, activeMs, action, id, value);
  if (!packet) return; // Recovery only rebuilds counters and history.
  run.saved = activeMs;
  if (completed) {
    packet.completed = completed;
    packet.group = vaultShops(snapshot, view);
  }
  // Bound rewrites by starting a new block on load or after 8 KiB.
  if (page) {
    let { block, lastPage } = run;
    if (lastPage?.length === page.length && block.at(-1) < 255 && page.every((v, i) => v === lastPage[i])) {
      log.bytes -= page.length;
      block = block.slice();
      block[block.length - 1]++;
    } else {
      if (!block || block.length >= 8192) {
        block = null;
        run.blockIndex = log.count;
      }
      block = appendRecord(block, page, true);
      run.lastPage = page;
    }
    packet.sealed = run.block = block;
    packet.index = run.blockIndex;
  }
  // Recent actions cannot reconstruct a live ticket or cross a compressed chunk.
  if (!baseline || !(log.count % CHUNK) || action === 'rush' || action === 'rush-win' ||
      rush?.first !== baseline.first) {
    run.baseline = anchor(log, snapshot);
    packet.data = packRun(snapshot === run.snapshot ? run : { ...run, snapshot });
    packet.row = summary(run, snapshot, view);
    // An abandoned or reloaded Rush can still have a ticket in the replay.
    if (rush?.at && (!rush.spent || time - rush.at >= LAST_CALL + ROUND_LIMIT)) packet.source = log;
  } else {
    packet.suffix = joinBytes([log.count - baseline.count], log.tail.subarray(0, log.tail.length - baseline.start));
    packet.row = { asOf: time + run.paused, activeMs };
  }
}

// Restore the exact shop rolls and clocks without reading older pages.
function restore(run, { suffix: data, activeMs, asOf }) {
  const { snapshot: state, log, paused } = run;
  if (data.length) {
    const count = data[0], tail = data.subarray(1);
    if (!count || log.count % CHUNK + count >= CHUNK)
      throw Error('Invalid recent actions');
    const events = decode({ count, tail, bytes: tail.length }, [], run);
    for (const event of events) {
      advance(state, run.created + event.elapsedMs);
      const { action, id } = event;
      const cash = state.coins, level = state.sites[id]?.level;
      run.activeMs = event.activeMs;
      apply(state, event);
      receipt(run, state, action, id, event.value, cash, level);
    }
  }
  const time = asOf - paused;
  if (time < state.time || activeMs < run.activeMs) throw Error('Invalid village clock');
  if (time > state.time) {
    advance(state, time);
    rememberPeak(run);
  }
  run.activeMs = activeMs;
}

async function readCurrent(tx, known) {
  const [pointer, data] = await Promise.all([known ?? readPointer(tx), tx.get(current)]);
  if (!pointer && !data) return;
  if (!pointer || !Array.isArray(data)) throw Error('Incomplete village checkpoint');
  const row = unpackRow(data[0]);
  if (row?.version !== VERSION || row.archivedAt !== null) throw Error('Invalid current village');
  const run = unpackRun(data[1], row);
  run.revision = pointer.revision;
  run.baseline = anchor(run.log, run.snapshot);
  restore(run, pointer);
  return run;
}

async function fresh(tx, now, name) {
  const run = createRun(now, name);
  while ((await Promise.all([tx.get(indexKey(run.id)), tx.get('list/' + run.id)])).some(Boolean))
    run.id = uuid();
  return run;
}
function initial(store, now) {
  return store.transact(true, async (tx) => {
    const [saved, old] = await Promise.all([readCurrent(tx), tx.get('current')]);
    const selected = saved ?? select(tx, await fresh(tx, now));
    selected.hasOlderSaves = !!old?.id;
    return selected;
  });
}

// Inactive villages earn lazily. Archived time never advances the simulation.
function catchUp({ archivedAt, snapshot, paused }, now) {
  if (archivedAt === null) advance(snapshot, now - paused);
  return snapshot;
}

// Switching moves snapshots between the directory and the two fixed keys.
async function change(tx, run, action, id, name, at) {
  const latest = await readPointer(tx);
  if (latest?.revision !== run.revision)
    throw Error('다른 탭에서 이 마을을 바꿨어요. 다시 시도해 주세요.');
  if (latest.activeMs > run.activeMs) {
    catchUp(run, latest.asOf);
    run.activeMs = run.saved = latest.activeMs;
  }
  const active = id === run.id;
  if (action === 'delete') {
    requireVillage(id && typeof id === 'string');
    if (!active && !(await tx.get(indexKey(id)))) {
      const row = await tx.get('list/' + id);
      requireVillage(older(row) && row.id === id);
      tx.remove('run/' + id + '/');
      tx.remove('list/' + id);
      if ((await tx.get('current'))?.id === id) tx.remove('current');
      return;
    }
    tx.remove(key(id));
    tx.remove(indexKey(id));
  } else if (action === 'archive') {
    const source = active ? run : await readRun(tx, id);
    if (source.archivedAt !== null) throw Error('Already archived');
    catchUp(source, at);
    writeRun(tx, { ...source, archivedAt: at });
  } else {
    if (active) return;
    writeRun(tx, run);
    if (action === 'load') {
      const target = await readRun(tx, id);
      tx.remove(indexKey(id));
      tx.remove(key(id, 'snapshot'));
      if (target.archivedAt !== null) {
        target.paused += Math.max(0, at - target.archivedAt);
        target.archivedAt = null;
      }
      catchUp(target, at);
      return select(tx, target);
    }
  }
  if (active || action === 'new') return select(tx, await fresh(tx, at, name));
}

function readEvents({ id, created }, log, blocks, points) {
  const pages = [];
  for (const block of blocks) {
    if (Array.isArray(block)) {
      const mark = unpackRow(block[0]);
      if (mark.id !== id || mark.created !== created || mark.actions % PAGE || mark.actions > log.count)
        throw Error('Invalid replay checkpoint');
      if (mark.actions < log.count) points.push(seekPoint(mark, block));
      continue;
    }
    for (const entry of records(block)) {
      const copies = entry.at(-1), page = entry.subarray(0, -1);
      if (!copies || (pages.length + copies) * PAGE > log.count) throw Error('Invalid page count');
      for (let i = 0; i < copies; i++) pages.push(page);
    }
  }
  points.sort((a, b) => b.index - a.index);
  return decode(log, pages, null, points);
}

export async function company(options = {}) {
  const now = options.now ?? (() => Date.now());
  let store = options.store, run;
  try {
    store ??= await openStorage();
    run = await initial(store, now());
    catchUp(run, now());
  } catch (error) {
    if (options.store) throw error;
    // Never replace a real save with recovery data.
    console.warn('저장 공간을 쓸 수 없어요. 임시로 플레이해요.', error);
    store?.close();
    return company({ store: memoryStorage(), now });
  }
  const state = run.snapshot;
  run.saved = run.activeMs;
  let visible = !globalThis.document?.hidden, lastInput = now();
  let onChange, onError, locked, failure, refreshing, channel;
  try {
    if (store.persistent && globalThis.BroadcastChannel)
      channel = new BroadcastChannel('lemon-bay-saves-' + VERSION);
  } catch {
    // Visibility changes can still refresh a tab if broadcasts are disabled.
  }
  let pending = Promise.resolve();

  function checkpoint(force = false) {
    const delta = run.activeMs - run.saved;
    if (delta >= CLOCK_SAVE || (force && delta)) persist();
  }
  function tick(save = true) {
    if (locked) return;
    const t = now() - run.paused;
    if (t <= state.time) return;
    if (visible)
      run.activeMs += Math.max(0, Math.min(t, lastInput + ACTIVE_WINDOW - run.paused) - state.time);
    advance(state, t);
    if (refreshing?.jobs.length) return pendingPeak();
    rememberPeak(run);
    if (save) checkpoint();
  }
  // A clock read can defer several receipts. Show their live peak now
  // without copying a later balance into an earlier Vault record.
  function pendingPeak() {
    if (state.coins > (refreshing.peak ?? run.lifetime.peakBalance)) refreshing.peak = state.coins;
  }
  function input() {
    tick();
    const t = now();
    // A visible but idle window can miss activity in another tab.
    if (t - lastInput > ACTIVE_WINDOW && !refreshing) refresh().catch(failed);
    lastInput = t;
  }
  function visibility(shown) {
    tick();
    visible = shown;
    if (visible) lastInput = now();
    else if (!locked) checkpoint(true);
  }

  function install(next) {
    const previous = run.id;
    run = next;
    run.saved = run.activeMs;
    Object.assign(state, catchUp(run, now()));
    run.snapshot = state;
    const switched = previous !== run.id;
    if (switched) lastInput = now();
    onChange?.(switched ? 'switched' : 'updated');
  }
  async function refresh() {
    if (locked || failure) return false;
    if (refreshing) return refreshing.retry ??= refreshing.read.then(refresh);
    tick(false);
    const before = run, { revision, activeMs } = run;
    const began = state.time + run.paused;
    const jobs = [];
    const group = refreshing = { owner: before, jobs, settle };
    // An input can race another tab’s clock save. Settle queued decisions
    // from the pointer in their own write, before packing the first receipt.
    function settle(row) {
      if (refreshing !== group) return;
      tick(false);
      refreshing = null;
      if (run !== before) return;
      let gain = 0;
      if (row) {
        gain = Math.max(0, row.activeMs - activeMs - Math.max(0, row.asOf - began));
        run.activeMs += gain;
        run.saved = Math.max(run.saved, row.activeMs);
      }
      if (!jobs.length) return;
      const active = run.activeMs;
      for (const job of jobs) job(gain);
      jobs.length = 0;
      run.activeMs = active;
      rememberPeak(run);
      checkpoint(!visible);
    }
    try {
      group.read = store.transact(false, async (tx) => {
        const latest = await readPointer(tx);
        if (latest?.revision !== revision) return readCurrent(tx, latest);
        // A clock-only update cannot replace a live Rush ticket.
        if (!jobs.length) settle(latest);
      }).then(next => next ?? group.first);
      const next = await group.read;
      if (!next || run !== before || locked) return false;
      refreshing = null;
      install(next);
      return true;
    } finally {
      settle();
    }
  }
  function failed(error) {
    failure = error;
    onError?.(error);
  }

  // Reserve each write on the action's turn, even during a clock refresh.
  // Only decisions change the revision. Clock saves preserve the latest choices.
  function persist(packet, group) {
    if (failure || (!packet && refreshing?.jobs.length)) return;
    const { id, revision } = run;
    if (group?.first) group = null;
    if (packet) run.revision = uuid();
    else {
      run.saved = run.activeMs;
      packet = { row: { asOf: state.time + run.paused, activeMs: run.saved } };
    }
    const next = run.revision;
    const job = store.transact(true, async (tx) => {
      const latest = await readPointer(tx);
      if (latest?.revision !== revision) return false;
      group?.settle(latest);
      const { row, sealed, index, completed } = packet;
      if (!packet.data && !packet.suffix) {
        if (latest.activeMs >= row.activeMs) return true;
        row.asOf = Math.max(row.asOf, latest.asOf);
        packet.suffix = latest.suffix;
      }
      commit(tx, next, packet);
      if (sealed) tx.put(key(id, 'log/') + ordinal(index), sealed);
      if (completed) {
        const location = bucketKey(id, completed.vault);
        const bucket = (completed.vault - 1) % VAULT_BUCKET ? await tx.get(location) : null;
        tx.put(location, appendRecord(bucket, packRow(completed, { bucket, group: packet.group })));
      }
      return true;
    });
    pending = job.then(async ok => {
      if (ok) channel?.postMessage(next);
      else if (run.revision === next && !failure) await resync();
    }).catch(failed);
    if (group) group.first = pending;
  }
  async function resync() {
    const { revision } = run;
    const next = await initial(store, now());
    if (revision === run.revision && next.revision !== revision && !failure) install(next);
  }
  async function flush() {
    let last;
    do {
      last = pending;
      await last;
    } while (last !== pending);
    if (failure) throw failure;
  }

  function purchase(action, id, value) {
    if (locked) return null;
    // A decision commits the clock in the same transaction.
    tick(false);
    lastInput = now();
    const cash = state.coins, level = state.sites[id]?.level;
    const result = act(state, action, id, value, { rollSeed: run.id });
    if (!result) {
      checkpoint();
      return result;
    }
    if (action === 'build') id = result;
    const packet = {};
    // Resync may have installed a new run while an older refresh was reading.
    const group = refreshing?.owner === run ? refreshing : null;
    if (group) {
      pendingPeak();
      const snapshot = structuredClone(state), active = run.activeMs;
      if (Array.isArray(value)) value = value.slice();
      group.jobs.push((gain) => {
        run.activeMs = active + gain;
        receipt(run, snapshot, action, id, value, cash, level, packet);
      });
    } else receipt(run, state, action, id, value, cash, level, packet);
    persist(packet, group);
    return result;
  }

  async function manage(action, id, name) {
    if (locked) throw Error('Save operation in progress');
    tick();
    locked = true;
    try {
      await flush();
      const at = now();
      const next = await store.transact(true, tx => change(tx, run, action, id, name, at));
      if (next) {
        install(next);
        channel?.postMessage(run.revision);
      }
      return run.id;
    } catch (err) {
      if (!failure) await resync();
      throw err;
    } finally {
      locked = false;
    }
  }

  async function query(read) {
    tick();
    await flush();
    return store.transact(false, read);
  }
  async function villages(tx, vault, completedOnly) {
    const players = [], list = vault === undefined;
    const [files, old] = await Promise.all([tx.list(activeIndex), list ? tx.list('list/') : []]);
    for (const row of old) if (older(row)) files.push(row);
    for (const bytes of files) {
      const head = marker(bytes);
      let row = head ? run : unpackRow(bytes);
      if (head && head.revision !== run.revision) {
        const remote = await readCurrent(tx, head);
        row = summary(remote, remote.snapshot);
        if (!list) row.loaded = remote;
      }
      const compatible = row.version === VERSION;
      const current = compatible && row.id === run.id;
      if (current) row = summary(run, state);
      row.current = current;
      if (list) row.compatible = compatible;
      else if (!compatible || row.vault < vault || (completedOnly && row.vault === vault)) continue;
      players.push(row);
    }
    return players.sort((a, b) => b.current - a.current || b.asOf - a.asOf ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  }
  const inspect = (id = run.id, section) => query(tx => details(tx, id, section));
  async function details(tx, id, section, known) {
    const live = id === run.id && !known?.loaded;
    const data = live ? run : known?.loaded ?? await readRun(tx, id, known);
    const snapshot = live ? data.snapshot : catchUp(data, now());
    if (section === 'state' || section === 'log') {
      const frozen = live ? structuredClone(snapshot) : snapshot;
      if (section === 'state') return frozen;
      // Detach the state before reading history. The journal tail is immutable.
      const { book, ...log } = data.log;
      const points = book ? [book.latest, book.previous, ...book.marks].filter(m => m && m.index < log.count) : [];
      // If another tab won, use its snapshot and pages from this transaction.
      const { revision } = run;
      const [blocks, latest] = await Promise.all([
        known?.blocks ?? tx.list(key(id, 'log/')), live && readPointer(tx),
      ]);
      if (live && latest?.revision !== revision)
        return details(tx, id, section, { blocks, loaded: await readRun(tx, id) });
      return { name: data.name, start: data.created, snapshot: frozen,
        events: readEvents(data, log, blocks, points), tail: log.tail };
    }
    if (section) return section(data, snapshot);
    const view = village(snapshot);
    const row = summary(data, snapshot, view);
    const stage = stageReport(data, snapshot, view);
    const vaults = row.vault > 1 ? (await tx.list(key(id, 'vault/'))).flatMap(allVaults) : [];
    vaults.push(stage);
    row.vaults = vaults;
    return row;
  }
  async function recording(id, play, filters) {
    const { start, events, name, snapshot, tail } = await inspect(id, 'log');
    const duration = snapshot.time - start;
    return play ? Object.assign(timeline(start, duration, events, tail), { name, snapshot })
      : decisions(start, duration, events, filters, tail);
  }
  async function leaderboard(metric = 'peakRate', { vault = 0, ascending, completedOnly } = {}) {
    if (!Number.isSafeInteger(vault) || vault < 0) throw RangeError('Invalid Vault level');
    const table = await query(async tx => {
      const players = await villages(tx, vault, completedOnly);
      // Reuse the directory row. A completed Vault needs one indexed read.
      return Promise.all(players.map(async player => {
        const { id, name, archivedAt, current, vault: level } = player;
        if (!vault && (current || archivedAt !== null)) return player;
        const row = vault && level > vault
          ? readVault(await tx.get(bucketKey(id, vault)), vault, player.capacity)
          : await details(tx, id, vault ? stageReport : summary, player);
        return { id, name, archivedAt, current, ...row };
      }));
    });
    if (table.some((r) => !Object.hasOwn(r, metric) || !['number', 'bigint'].includes(typeof r[metric])))
      throw Error('Choose a numeric field from stats()');
    return table.sort(
      (a, b) => (a[metric] > b[metric] ? -1 : a[metric] < b[metric] ? 1 : 0) * (ascending ? -1 : 1),
    );
  }
  const saves = {
    get id() { return run.id; },
    list: () => query(villages),
    stats: id => inspect(id),
    state: id => inspect(id, 'state'),
    newGame: name => manage('new', undefined, name),
    load: id => manage('load', id),
    archive: (id = run.id) => manage('archive', id),
    remove: id => manage('delete', id),
    history: (id, filters) => recording(id, false, filters),
    replay: id => recording(id, true),
    leaderboard,
  };
  if (channel) channel.onmessage = () => flush().then(refresh).catch(failed);
  return {
    hasOlderSaves: run.hasOlderSaves,
    get rollSeed() { return run.id; },
    get peakBalance() { return refreshing?.peak ?? run.lifetime.peakBalance; },
    state, saves, refresh, purchase, tick, flush, input, visibility,
    canSave: () => store.persistent && !failure,
    onUpdate(fn) { onChange = fn; },
    onError(fn) { onError = fn; },
    close() {
      channel?.close();
      channel = null;
      store.close();
    },
  };
}
