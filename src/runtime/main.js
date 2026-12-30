import { ground, arrivalPaint } from '../scenery/field.js';
import { WebGLRenderer } from '../rendering/engine.js';
import * as T from '../../vendor/three.module.js';
import { sceneRenderer } from '../scenery/render.js';
import { buildGlade } from '../scenery/glade.js';
import { pitch } from '../scenery/settings.js';
import { shot, views } from '../scenery/meadow/views.js';

import { portraitCanvas } from '../rendering/portraits.js';
import { isWalker, localTrips } from '../characters/residents.js';
import { buildTown, PREVIEW_LIFT } from '../rendering/town.js';
import { roofHeight, roofAnchor } from '../rendering/sight.js';
import { company } from './session.js';
import { developerSaves } from '../devtools/library.js';
import { visitWait } from '../mechanics/rush.js';
import {
  catalog,
  tillFull,
  timeToSale,
  comboPreview,
  combos,
  starterLot,
  townLot,
  obstruction,
  freePlot,
  snap,
  LIMIT,
} from '../mechanics/economy.js';
import { villageUI } from '../interface/ui.js';
import { COMBO_RANGE } from '../mechanics/combos.js';
import { placementLayer } from '../interface/placement.js';

const OUTER_SIZE = 160;
const NEAR_SIZE = 1.28;
const [root, hud, arrival] = ['#scene-root', '#hud', '#arrival'].map(s => document.querySelector(s));

const loading = Promise.all([company(), arrivalPaint]);
const management = () => import('../devtools/management.js');
function refreshVillage() {
  focusView('town');
  wake();
}
function leaveVillage() {
  endFilm();
  cancel(false);
  ui.close();
}
async function openVillages() {
  const { libraryDialog } = await management();
  leaveVillage();
  stop();
  library ??= libraryDialog({ ...commands, rows: business.saves.list }, business.canSave());
  return library.show();
}
function endFilm() {
  if (!film) return;
  film.dispose();
  film = null;
  state = business.state;
  business.visibility(!document.hidden);
  hud.hidden = false;
  clearGesture();
  refreshVillage();
}
async function playRecording(id, { vault = 1, index } = {}) {
  const [movie, { playback }] = await Promise.all([business.saves.replay(id), management()]);
  if (!Number.isSafeInteger(vault) || vault < 1) throw Error('Choose a positive Vault level');
  if (index !== undefined) {
    if (vault > 1) throw Error('Choose an action index or a Vault level');
    movie.step(index);
  } else if (vault > 1) {
    const gate = movie.gate(vault);
    if (!gate) throw Error('That Vault level has not been reached yet');
    movie.step(gate.index);
  }
  leaveVillage();
  library?.close();
  business.visibility(false);
  selectedCell.visible = false;
  hud.hidden = true;
  film = playback(movie, endFilm);
  state = film.state;
  refreshVillage();
}

const canvas = portraitCanvas();
const onCanvas = canvas.addEventListener.bind(canvas);
const onWindow = window.addEventListener.bind(window);
function graphics() {
  return new WebGLRenderer({
    canvas,
    depth: false,
    alpha: true,
    powerPreference: 'high-performance',
  });
}
let renderer;
try {
  renderer = graphics();
} catch (error) {
  arrival.classList.add('failed');
  arrival.querySelector('.track').replaceWith('WebGL 2를 켜고 새로 고쳐서 플레이해 주세요.');
  throw error;
}
root.appendChild(canvas);
const [business] = await loading;
let state = business.state, film, library;

const yaw = Math.PI / 4;
const sine = Math.sin(pitch), cosine = Math.cos(pitch);
const scaleY = sine * Math.SQRT1_2;
const safeHalfPlane = OUTER_SIZE / 2 - 0.25;
const cameraDistance = 130;
let halfHeight = 31.35;
const camera = new T.OrthographicCamera(-32, 32, 24, -24, 0.1, 260);
const horizontal = cameraDistance * cosine;
camera.position.set(horizontal * Math.cos(yaw), cameraDistance * sine, horizontal * Math.sin(yaw));

const target = new T.Vector3();
const cameraTargetOffset = camera.position.clone();

// Panning and zooming preserve the camera orientation.
camera.lookAt(target);
let viewVersion = 0, viewWidth, viewHeight;
function syncCamera() {
  viewVersion++;
  camera.position.addVectors(target, cameraTargetOffset);
  camera.updateMatrixWorld();
}
syncCamera();

let scene, scenery, world, highlight, town, hoverCell, selectedCell;
function subject(view) {
  if (view === 'coach') return town.coach?.root.visible ? town.coach : undefined;
  if (!view?.startsWith('crew/')) return isWalker(view) ? town.residents[view] : undefined;
  const id = view.slice(5);
  if (state.sites[id]?.manager) return town.models[id]?.employee;
}
const focusPoint = person => person?.focus ? person.focus() : person?.root;
function eyeInset({ scale, home, position: { y } }) {
  // The factory employee stands on an elevated landing.
  return 0.346 * scale.x + (home || y > 0.3 ? y * Math.SQRT1_2 / Math.tan(pitch) : 0);
}
async function assemble() {
  scene = new T.Scene();
  scene.background = new T.Color(0x122117);
  // Draw the shop portraits while the grass is planted. Their palette
  // and road are ready before the terrain finishes assembling.
  let prepared, portraits;
  function prepare(light, road) {
    prepared = buildTown(light, renderer, road);
    renderer.seal(prepared.scene);
    // The UI already owns the finished portrait atlas on restoration.
    if (!town) portraits = prepared.portraits(renderer);
  }
  scenery = await buildGlade(scene, renderer, ground, prepare);
  world = new T.Group();
  world.name = '44x44-world-grid';
  if (!prepared) prepare(scenery.light, scenery.road);
  // Carry only the visit timers forward. A closure over the original
  // residents would keep the previous scene and its buffers alive.
  if (town) for (const id of localTrips) {
    const resident = prepared.residents[id], prior = town.residents[id];
    if (resident && prior) {
      resident.delay = prior.delay;
      resident.hello = prior.hello;
    }
  }
  town = prepared;
  renderer.seal(scene, scenery.air);
  highlight = placementLayer(world);
  hoverCell = highlight.marker(0xe8fa98, 0.38, 0.14);
  selectedCell = highlight.marker(0x9ff16b, 0.39, 0.135);
  // Queue hover, selection and placement programs before the first pointer draw.
  renderer.warm(world);
  // Let PNG encoding overlap the first game draw.
  return { portraits };
}
const { portraits: sheet } = await assemble();
// Leave initial context loss to the renderer until a town exists.
renderer.recover = recover;
const clock = new T.Clock();

const raycaster = new T.Raycaster();
const pointer = new T.Vector2();
const { ray } = raycaster;
const groundHit = new T.Vector3();
const panVelocity = new T.Vector3();
const PAN_FRICTION = 10.5;
// Integrate decay across frames and match the original travel at 60 Hz.
const PAN_TRAVEL = 1 / (60 * (1 - Math.exp(-PAN_FRICTION / 60)));
const PAN_MAX_SPEED = 72;
const PAN_RELEASE_SCALE = 0.78;
const pointers = new Map();
let gesture = null,
  pinch = null,
  preview = null,
  flight = null;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
function cursor(shape) {
  canvas.style.cursor = shape || 'grab';
}
const moving = () => preview?.inspect ? null : preview;
function stop() {
  flight = null;
  panVelocity.set(0, 0, 0);
  hoverCell.visible = false;
}
// The canvas fills the fixed viewport. Read its dimensions only on resize.
function pickPanPoint({ clientX, clientY }) {
  pointer.set(2 * clientX / viewWidth - 1, 1 - 2 * clientY / viewHeight);
  raycaster.setFromCamera(pointer, camera);
  // A captured touch may move behind the camera on resize.
  return ray.at(-ray.origin.y / ray.direction.y, groundHit);
}

let groundExtent, maxSpan;
function boundCamera() {
  const limit = Math.max(0, safeHalfPlane - halfHeight * groundExtent);
  target.x = T.clamp(target.x, -limit, limit);
  target.z = T.clamp(target.z, -limit, limit);
  syncCamera();
}

function changeZoom(multiplier, event) {
  stop();
  const size = halfHeight * multiplier;
  const tracking = subject(currentView) && size <= 4.7;
  if (!tracking) currentView = null;
  const next = T.clamp(size, NEAR_SIZE, maxSpan);
  if (next === halfHeight) return;
  const anchor = !tracking && event && pickPanPoint(event).clone();
  updateProjection(next);
  anchorCamera(anchor, event);
}
function anchorCamera(anchor, event) {
  if (anchor) target.add(anchor.sub(pickPanPoint(event)));
  boundCamera();
}
function updateProjection(size) {
  viewVersion++;
  camera.top = halfHeight = size;
  camera.bottom = -size;
  camera.right = size * camera.aspect;
  camera.left = -camera.right;
  camera.updateProjectionMatrix();
}

const currentHash = () => location.hash.slice(1);
const namedSites = { stand: 'press', newspaper: 'news', supermarket: 'market', hall: 'vault' };
let currentView = currentHash() || 'town';

// Project plot edges and roofs onto the isometric axes. The town view
// reserves headroom for coin pins. The inspector fits the full perk ring.
const range = kind => COMBO_RANGE + catalog[kind].size * Math.SQRT1_2;
const roofRise = kind => roofHeight(town.templates[kind].root) * cosine;
function fitVillage(inspection) {
  if (inspection) rememberView();
  const reach = inspection ? range(inspection.kind) : -Infinity;
  const [cx, cz] = inspection?.plot ?? [0, 0];
  let left = -reach, right = reach, top = -reach * sine, bottom = -top;
  function include({ plot, kind }) {
    const x = plot[0] - cx, z = plot[1] - cz;
    const u = (x - z) * Math.SQRT1_2, v = (x + z) * scaleY;
    const size = catalog[kind].size, half = size * (inspection ? 0.7 : 0.67);
    const rise = roofRise(kind);
    left = Math.min(left, u - half);
    right = Math.max(right, u + half);
    top = Math.min(top, v - rise - (!inspection && kind !== 'vault' ? 0.95 : 0));
    bottom = Math.max(bottom, v + size * scaleY);
  }
  if (inspection) {
    include(state.sites[inspection.id]);
    for (const id of inspection.group.partners) include(state.sites[id]);
    // A short landscape screen docks the inspector to the side.
    const panel = ui.rangeBounds();
    const side = panel.left > innerWidth / 2;
    const width = side ? panel.left : innerWidth;
    const height = side ? innerHeight : panel.top;
    // Leave a little more room above the tallest roof for its marker.
    const unit = Math.max(
      (right - left) / Math.max(width - 32, 1),
      (bottom - top) / Math.max(height - 64, 1),
      (reach * 2.3) / innerHeight,
    );
    const dx = (right + left + (innerWidth - width) * unit) * 0.5 * Math.SQRT1_2;
    const dz = (bottom + top + (innerHeight - height - 32) * unit) / (4 * scaleY);
    return frame(cx + dx + dz, cz - dx + dz, (unit * innerHeight) / 2);
  }
  for (const id in state.sites) include(state.sites[id]);
  const plot = starterLot(state);
  if (plot) include({ plot, kind: 'press' });
  const dx = (left + right) * 0.5 * Math.SQRT1_2;
  const dz = ((bottom + top) * 0.5) / (2 * scaleY);
  let size = Math.max(7.25, ((right - left + 1.7) * 0.5) / camera.aspect, (bottom - top) * 0.69);
  if (film) {
    const height = Math.max(innerHeight * 0.42, innerHeight - 263);
    size = Math.max(size, (bottom - top + 2) * innerHeight / (2 * height));
    const lift = (size * 72) / (2 * scaleY * innerHeight);
    return frame(dx + dz + lift, dz - dx + lift, size);
  }
  frame(dx + dz, dz - dx, size);
}
function frame(x, z, size) {
  stop();
  target.set(x, 0, z);
  updateProjection(T.clamp(size, NEAR_SIZE, maxSpan));
  boundCamera();
}
function updateTown(time) {
  town.update(time, state, moving(), true);
}
function refreshResidents() {
  if (!film) business.tick();
  updateTown(clock.getElapsedTime());
}
function focusView(name) {
  currentView = name;
  const key = Object.hasOwn(namedSites, name) ? namedSites[name] : name;
  const site = state.sites[key] || (catalog[key] && Object.values(state.sites).find(s => s.kind === key));
  // A visit can follow a hire or a storage event before the next frame.
  if (name.startsWith('crew/') || ((isWalker(name) || name === 'coach') && lastFrameTime == null)) refreshResidents();
  const person = subject(name);
  const actor = focusPoint(person);
  if (actor?.visible) {
    if (!reducedMotion.matches) person.greet?.(clock.elapsedTime);
    const inset = eyeInset(actor);
    const span = name === 'coach' ? Math.max(2.96, 2.75 / camera.aspect) : Math.max(1.719, 0.851 / camera.aspect);
    frame(actor.position.x - inset, actor.position.z - inset, span);
  } else if (site?.plot) {
    const { size } = catalog[site.kind];
    const height = roofRise(site.kind);
    const inset = (height + 0.75 - size * scaleY) / (4 * scaleY);
    const span = Math.max(3.5, (height + 0.95 + size * scaleY) * 0.67, (size * 0.72 + 0.35) / camera.aspect);
    frame(site.plot[0] - inset, site.plot[1] - inset, span);
  } else if (Object.hasOwn(views, name)) {
    frame(...shot(name, camera.aspect));
  } else {
    currentView = 'town';
    fitVillage();
  }
}

// Animate toward the same bounded view, interpolating zoom in log space.
function visit(name) {
  const from = target.clone(),
    span = halfHeight;
  focusView(name);
  if (reducedMotion.matches) return;
  const distance = from.distanceTo(target);
  if (distance < 0.01 && Math.abs(span - halfHeight) < 0.01) return;
  flight = {
    from,
    span,
    to: target.clone(),
    size: halfHeight,
    at: performance.now(),
    duration: 325 + Math.min(210, distance * 9),
  };
  travel(flight.at);
}
function travel(now) {
  if (!flight) return;
  const { from, span, to, size, at, duration } = flight;
  const u = Math.min(1, (now - at) / duration);
  const ease = u * u * (3 - 2 * u);
  target.lerpVectors(from, to, ease);
  syncCamera();
  updateProjection(u === 1 ? size : span * Math.pow(size / span, ease));
  if (u === 1) flight = null;
}

function screen([x, z], height) {
  const scale = viewHeight / (2 * halfHeight);
  x -= target.x;
  z -= target.z;
  return [
    viewWidth / 2 + (x - z) * Math.SQRT1_2 * scale,
    viewHeight / 2 + ((x + z) * scaleY - height * cosine) * scale,
  ];
}
function bubblePosition(id, ghost) {
  if (id === 'lot') {
    const { x, z } = town.lot.position;
    return screen([x, z], 2.96);
  }
  const {
    kind,
    plot: [x, z],
  } = ghost ?? state.sites[id];
  const root = town.templates[kind].root;
  const { offset, top } = roofAnchor(root);
  return screen([x + offset, z - offset], ghost ? roofHeight(root) + PREVIEW_LIFT : top);
}
function onscreen(plot) {
  const [x, y] = screen(plot, 1.2);
  const margin = Math.min(innerWidth * 0.3, innerHeight * 0.22, (1.35 * innerHeight) / halfHeight);
  return x > margin && x < innerWidth - margin && y > margin && y < innerHeight - margin - 138;
}

function pointTo(x, z) {
  const next = snap(preview.kind, x, z);
  if (next.every((v, i) => v === preview.plot[i])) return;
  preview.home = false;
  preview.plot = next;
  showPreview();
}
function showPreview(next = preview) {
  preview = next;
  const move = moving();
  const error = move ? obstruction(state, move.id, move.plot) : '';
  if (move) {
    move.blocked = !!error;
    move.combo = error ? null : comboPreview(state, move.id, move.plot, business);
  }
  highlight(preview, error);
  ui.placement(preview, error, preview?.direct);
  cursor(move && 'move');
}
function rememberView() {
  preview.camera ??= { view: currentView, point: [target.x, target.z, halfHeight] };
  currentView = null;
}
function inspect(id, index) {
  const combo = combos(state).get(id);
  if (!combo || moving()) return;
  const group = combo.groups[index] || combo.groups.find((g) => g.active) || combo.groups[0];
  if (!group) return;
  // A row can extend beyond the end stand. Show the middle stand's
  // reach when it is the one that connects the other two.
  const { kind, plot } = state.sites[group.anchor || id];
  hoverCell.visible = selectedCell.visible = false;
  showPreview({ inspect: true, id, kind, plot, combo, group, camera: preview?.camera });
  fitVillage(preview);
}
function start(id, direct = false, suggested = null) {
  hud.hidden = false;
  stop();
  selectedCell.visible = false;
  const site = state.sites[id],
    kind = site?.kind ?? id;
  const inside = (v) => T.clamp(v, -LIMIT + 3, LIMIT - 3);
  const home = !site && (currentView === 'town' || currentView === 'map' || !!suggested);
  const location =
    site?.plot ||
    suggested ||
    (home ? townLot(state, kind) : freePlot(state, kind, [inside(target.x), inside(target.z)]));
  if (!location) return ui.notify('이 건물을 지을 빈 부지가 없어요');
  showPreview({ id, kind, plot: [...location], direct, home });
  // Preserve the drag anchor when moving a building directly.
  const reach = kind === 'vault' ? 4.35 : range(kind) + 0.5;
  const fit = Math.max(reach / camera.aspect, reach * sine + 1.5);
  if (!direct && (!onscreen(location) || halfHeight > 16 || halfHeight < fit)) {
    rememberView();
    frame(location[0] + 0.5, location[1] + 0.5, Math.max(6.5, fit));
  }
}
function uncapture(id) {
  if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
}
// A storage update, Escape or window blur can invalidate a held drag.
function clearGesture() {
  gesture = pinch = null;
  for (const id of pointers.keys()) uncapture(id);
  pointers.clear();
  cursor();
}
function cancel(restoreView = true) {
  clearGesture();
  if (!preview) return;
  if (restoreView && preview.camera) {
    const { view, point } = preview.camera;
    if (view) focusView(view);
    else frame(...point);
  }
  showPreview(null);
}
function land(id) {
  town.land(id, clock.elapsedTime);
}
function confirm() {
  if (!moving()) return;
  const { id, plot, direct, home, combo } = preview;
  const error = obstruction(state, id, plot);
  if (error) {
    if (direct) cancel();
    return ui.notify(error);
  }
  const from = state.sites[id]?.plot;
  if (combo?.offer?.price > state.coins) return ui.notify('더 싼 부지를 고르거나 돈을 더 모아 주세요');
  cancel(false);
  if (from && from.every((n, i) => n === plot[i])) return;
  const result = business.purchase(from ? 'place' : 'build', id, plot);
  if (result === null) return ui.otherWindow();
  if (!result) return ui.notify('가격과 부지를 확인해 주세요');
  currentView = null;
  const placed = from ? id : result;
  land(placed);
  if (from) {
    ui.moveNotice(id, combo, () => {
      if (!business.purchase('place', id, from)) return ui.notify('원래 부지를 쓸 수 없어요');
      land(id);
    });
  } else {
    if (home) visit('town');
    if (id === 'press' && combos(state).size === 1)
      ui.notify('동전이 나타나면 가판대를 눌러 수금하세요.', null, 5500);
    else ui.buildNotice(placed, combo);
  }
  ui.checkSave();
}
const ui = villageUI(business, sheet, {
  start,
  inspect,
  cancel,
  confirm,
  stop,
  land,
  deposit: () => screen(state.sites.vault.plot, 1.3),
  removed(id) {
    if (currentView === id || currentView === 'crew/' + id || currentView === 'town' || !combos(state).size)
      visit('town');
  },
  updated(reason) {
    endFilm();
    if (reason === 'switched') return refreshVillage();
    if (currentView?.startsWith('crew/')) focusView(currentView);
    else if (currentView === 'town' || (currentView?.includes('-') && !state.sites[currentView]))
      focusView('town');
  },
  view: visit,
  town: () => visit('town'),
  map: () => visit('map'),
  in: () => changeZoom(1 / 1.21),
  out: () => changeZoom(1.21),
});
cursor();

function covers({ plot, kind }, { x, z }) {
  return plot && Math.max(Math.abs(x - plot[0]), Math.abs(z - plot[1])) < catalog[kind].size / 2;
}
function overPlot(point) {
  const { position } = town.lot;
  if (town.lot.visible && Math.hypot(point.x - position.x, point.z - position.z) < 1.25) return 'lot';
  if (preview && covers(preview, point)) return preview.id;
  for (const id in state.sites)
    if (preview?.id !== id && covers(state.sites[id], point)) return id;
}
const walker = () => halfHeight < 20 && town.personAt(raycaster);
function pointCell(event, cell) {
  const point = pickPanPoint(event), hover = cell === hoverCell;
  const hit = overPlot(point) || (hover && walker());
  const { x, z } = point;
  cell.visible = !hit && Math.max(Math.abs(x), Math.abs(z)) < LIMIT;
  if (cell.visible) {
    cell.position.x = Math.floor(x) + 0.5;
    cell.position.z = Math.floor(z) + 0.5;
  }
  if (hover) cursor(hit && 'pointer');
}

function pinchData() {
  const [a, b] = pointers.values();
  return {
    distance: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
    clientX: (a.clientX + b.clientX) / 2,
    clientY: (a.clientY + b.clientY) / 2,
  };
}
// A tap handled on pointerup must not click a newly opened panel button.
onCanvas('touchend', (event) => event.preventDefault(), { passive: false });
onCanvas('pointerdown', (event) => {
  if (event.button !== 0 || ui.busy() || library?.open) return;
  const { pointerId, clientX: x, clientY: y } = event;
  if (subject(currentView)) currentView = null;
  stop();
  pointers.set(pointerId, event);
  canvas.setPointerCapture(pointerId);
  if (pointers.size > 1) {
    // Switching from a direct drag to a pinch keeps both touch points live.
    if (preview?.direct) showPreview(null);
    gesture = null;
    pinch = pinchData();
    return;
  }
  const hit = pickPanPoint(event);
  // Allow camera gestures on a coin, but block taps on the roof behind it.
  const playing = !film && !preview;
  const marker = playing && ui.overCoin(x, y);
  const resident = playing && !marker && walker();
  const found = film || marker || resident ? undefined : town.hit(raycaster) || overPlot(hit);
  // A cancelled preview can still be picked until the next frame.
  const plot = preview?.plot || state.sites[found]?.plot;
  const id = plot && (!preview || (found === preview.id && !preview.inspect)) ? found : null;
  gesture = {
    pointerId, resident, marker, id, plot, x, y,
    sign: found === 'lot', moved: false,
    hit: id && hit.clone(),
    when: event.timeStamp,
  };
  cursor(id ? 'move' : 'grabbing');
  if (!id && !preview) draw.prime();
});

function dragBuilding(event) {
  const { x, z } = pickPanPoint(event);
  const { plot, hit } = gesture;
  if (hit) pointTo(plot[0] + x - hit.x, plot[1] + z - hit.z);
  else pointTo(x, z);
}

function panBy(dx, dy) {
  // Fixed 45° yaw gives opposite horizontal and equal vertical offsets.
  const scale = halfHeight / viewHeight;
  const across = dx * scale * Math.SQRT2, along = dy * scale / scaleY;
  target.x -= across + along;
  target.z += across - along;
  boundCamera();
}
onCanvas('pointermove', (event) => {
  const { pointerId, clientX: x, clientY: y } = event;
  if (pointers.has(pointerId)) pointers.set(pointerId, event);
  if (pointers.size > 1) {
    const pair = pinchData();
    const before = pickPanPoint(pinch).clone();
    changeZoom(pinch.distance / pair.distance, pair);
    anchorCamera(before, pair);
    pinch = pair;
    return;
  }
  const touch = event.pointerType === 'touch';
  if (!gesture) {
    if (film || preview || touch || pointers.size) return;
    if (!ui.overCoin(x, y)) return pointCell(event, hoverCell);
    hoverCell.visible = false;
    return cursor();
  }
  if (gesture.pointerId !== pointerId) return;
  const dx = x - gesture.x, dy = y - gesture.y;
  if (!gesture.moved && Math.hypot(dx, dy) < (touch ? 9 : 5)) return;
  gesture.moved = true;
  currentView = null;
  if (gesture.id) {
    if (!preview) start(gesture.id, true);
    dragBuilding(event);
  } else {
    const { x: prevX, z: prevZ } = target;
    panBy(dx, dy);
    const now = event.timeStamp;
    const dt = Math.max((now - gesture.when) * 0.001, 0.008);
    panVelocity.set((target.x - prevX) / dt, 0, (target.z - prevZ) / dt).clampLength(0, PAN_MAX_SPEED);
    gesture.x = x;
    gesture.y = y;
    gesture.when = now;
  }
});

function release(event) {
  const { pointerId } = event;
  if (!pointers.delete(pointerId)) return;
  uncapture(pointerId);
  if (pointers.size < 2) pinch = null;
  cursor(moving() && 'move');
  if (!gesture || pointerId !== gesture.pointerId) return;
  const { moved, id, when, resident, sign, marker } = gesture;
  if (event.type !== 'pointerup') {
    if (preview?.direct) cancel();
    stop();
  } else if (moved) {
    if (id && preview) {
      dragBuilding(event);
      if (preview.direct) confirm();
    } else panVelocity.multiplyScalar(event.timeStamp - when > 90 ? 0 : PAN_RELEASE_SCALE);
  } else if (preview?.inspect) {
    cancel();
  } else if (preview) {
    if (!id) dragBuilding(event);
  } else if (resident) {
    selectedCell.visible = false;
    visit(resident);
  } else if (sign) {
    start('press', false, starterLot(state));
  } else if (id) ui.tapBuilding(id, event);
  else if (!film && !marker) pointCell(event, selectedCell);
  gesture = null;
}
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
  onCanvas(type, release);
onCanvas('pointerleave', () => {
  if (!hoverCell.visible) return;
  hoverCell.visible = false;
  wake();
});
onCanvas('wheel', e => {
  e.preventDefault();
  if (!gesture) changeZoom(Math.exp(e.deltaY * 0.001), e);
}, { passive: false });

function edgePan(dt) {
  if (!gesture?.id || !gesture.moved || !preview) return;
  const e = pointers.get(gesture.pointerId);
  if (!e) return;
  const push = (n, length) =>
    T.clamp((32 - n) / 32, 0, 1) - T.clamp((32 - length + n) / 32, 0, 1);
  const x = push(e.clientX, innerWidth),
    y = push(e.clientY, innerHeight);
  if (!x && !y) return;
  panBy(x * dt * 416, y * dt * 416);
  dragBuilding(e);
}

const nudges = { ArrowUp: [-1, -1], ArrowDown: [1, 1], ArrowLeft: [-1, 1], ArrowRight: [1, -1] };
onWindow('keydown', (e) => {
  const { key, repeat } = e;
  if (film) {
    if (key === 'Escape') endFilm();
    return;
  }
  if (library?.open || ui.busy() || e.metaKey || e.ctrlKey || e.altKey) return;
  if (key === 'Escape') {
    cancel();
    stop();
    selectedCell.visible = false;
    if (subject(currentView)) visit('town');
    return;
  }
  if (gesture || preview?.inspect) return;
  if (preview) {
    const direction = nudges[key];
    if (direction) {
      e.preventDefault();
      pointTo(preview.plot[0] + direction[0], preview.plot[1] + direction[1]);
      if (!onscreen(preview.plot)) {
        rememberView();
        frame(...preview.plot, halfHeight);
      }
    } else if (key === 'Enter' && !repeat && document.activeElement?.tagName !== 'BUTTON') confirm();
    return;
  }
  const name = ['map', 'ridge', 'trail', 'field', 'forest', 'town'][Number(key) - 1];
  if (!repeat && key.toLowerCase() === 'i') hud.toggleAttribute('hidden');
  if (name) focusView(name);
  if (key.toLowerCase() === 'h') visit('town');
  if (key === '-' || key === '=') changeZoom(key === '-' ? 1.21 : 1 / 1.21);
});
onWindow('hashchange', () => {
  cancel();
  ui.close();
  focusView(currentHash());
});
onWindow('blur', () => {
  if (preview?.direct) cancel();
  else clearGesture();
  stop();
});

function fitBuffer(width, height) {
  viewWidth = width;
  viewHeight = height;
  renderer.setSize(width, height, Math.min(window.devicePixelRatio, 2));
}
function resize() {
  panVelocity.set(0, 0, 0);
  const width = root.clientWidth;
  const height = root.clientHeight;
  if (!width || !height) return;
  fitBuffer(width, height);
  camera.aspect = width / height;
  // The two ground axes have equal half-extents for a fixed aspect.
  groundExtent = camera.aspect * Math.SQRT1_2 + 0.5 / scaleY;
  maxSpan = Math.min(62, safeHalfPlane / groundExtent);
  if (preview?.inspect) return fitVillage(preview);
  if (currentView) return focusView(currentView);
  updateProjection(Math.min(halfHeight, maxSpan));
  boundCamera();
}
let lastFrameTime = performance.now(),
  frameSpan = 1 / 60;
onWindow('resize', resize);
town.update(0, state, null);
resize();

const painter = () => sceneRenderer(renderer, scene, camera, scenery, world, town);
const nextFrame = () => requestAnimationFrame(animate);
let draw = painter();
let interrupted = false;
// Keep the company, HUD, camera and pending placement alive, including
// in a session with no browser storage. Only GPU-backed objects change.
async function recover() {
  renderer = graphics();
  renderer.recover = recover;
  renderer.canvasCleared = true;
  await assemble();
  if (preview) showPreview();
  fitBuffer(root.clientWidth, root.clientHeight);
  draw = painter();
  if (interrupted) {
    interrupted = false;
    nextFrame();
  } else wake();
}

const atRest = () => panVelocity.lengthSq() < 0.0001;
function applyPanMomentum(dt, waking) {
  if (gesture || atRest()) return;
  const { x, z } = target;
  const damping = Math.exp(-PAN_FRICTION * dt);
  const step = waking ? dt : (1 - damping) * PAN_TRAVEL;
  const dx = panVelocity.x * step, dz = panVelocity.z * step;
  target.x += dx;
  target.z += dz;
  boundCamera();
  // Stop flinging along an axis that reached the boundary.
  if (Math.abs(target.x - x - dx) > 0.01) panVelocity.x = 0;
  if (Math.abs(target.z - z - dz) > 0.01) panVelocity.z = 0;
  panVelocity.multiplyScalar(damping);
}

// Still views sleep until input or a payout. Moving views draw every frame.
let dormant;
function wake(event) {
  // Finish visible recovery before the browser suspends animation frames.
  if (event?.type === 'visibilitychange' && document.hidden) {
    if (lastFrameTime == null) refreshResidents();
    draw.park();
  }
  if (dormant == null) return;
  clearTimeout(dormant);
  dormant = null;
  nextFrame();
}
function observe(events, listener) {
  for (const event of events.split(' '))
    onWindow(event, listener, { capture: true, passive: true });
}
observe('pointerdown pointermove pointerup pointercancel wheel click keydown resize hashchange storage pageshow visibilitychange', wake);

let monitor;
function animate() {
  // A queued frame can precede the webglcontextlost event. Skip drawing
  // as soon as the context reports the loss, even on the first frame.
  const lost = renderer.lost || renderer.getContext?.().isContextLost();
  if (lost && !ui.inRush()) {
    interrupted = true;
    return;
  }
  // A final frame can arrive after visibilitychange. Keep the suspended
  // resident clock separate from a visible, sleeping camera.
  if (document.hidden) return nextFrame();
  const waking = lastFrameTime == null;
  const now = performance.now();
  monitor?.begin(renderer);
  const dt = waking ? frameSpan : Math.min((now - lastFrameTime) / 1000, 0.05);
  lastFrameTime = now;
  const t = clock.getElapsedTime();
  if (film) {
    film.update(now);
    state = film.state;
    if (film.shown !== film.index) {
      film.shown = film.index;
      if (!gesture && currentView === 'town') focusView('town');
    }
  } else business.tick();
  // Rush Hour keeps earning and accepting input through WebGL recovery.
  // Repaint the village behind the glass only after a resize cleared it.
  const rush = ui.inRush() && (lost || !renderer.canvasCleared);
  let quiet, worker;
  if (!rush) {
    travel(now);
    edgePan(dt);
    applyPanMomentum(dt, waking);
    scenery.update(t, halfHeight);
    updateTown(t);
    ui.fillPortraits(town.fillPortraits);
    // Keep following brief indoor visits. Release retired routes so the
    // player can see building controls and full tills again.
    if (!preview && ((isWalker(currentView) && !town.residents[currentView]?.onRoute) ||
        (currentView === 'coach' && !subject('coach')))) visit('town');
    worker = focusPoint(subject(currentView));
    if (worker?.visible && !gesture && !preview && !ui.busy() && !reducedMotion.matches) {
      const inset = eyeInset(worker);
      const aim = flight ? flight.to : target;
      const ease = 1 - Math.exp(-9.8 * dt);
      aim.x += (worker.position.x - inset - aim.x) * ease;
      aim.z += (worker.position.z - inset - aim.z) * ease;
      if (!flight) syncCamera();
    }
    const panning = gesture?.moved && !gesture.id && !preview && now - gesture.when < 45;
    quiet = draw(!preview && worker, panning, !!pinch);
  }
  if (film && !rush) film.locate(bubblePosition, screen);
  else ui.sync(t, bubblePosition, halfHeight, rush || !!preview || !!worker, viewVersion, currentView);
  monitor?.end(now);
  if (quiet && !film && !preview && !gesture && !flight && atRest() && ui.quiet() && town.sleep()) {
    let next = Math.min(15000, visitWait(state));
    for (const id in state.sites) {
      if (id !== 'vault' && !tillFull(state.sites[id])) next = Math.min(next, Math.ceil(timeToSale(state, id)));
    }
    // A flick can begin and end before the first frame back. Integrate
    // inertia for one frame, never for the entire sleeping interval.
    if (dt > 0 && dt < 0.05) frameSpan = dt;
    lastFrameTime = null;
    draw.park();
    dormant = setTimeout(wake, next);
    return;
  }
  nextFrame();
}
animate();
await ui.ready;
arrival.classList.add('ready');
arrival.addEventListener('transitionend', () => arrival.remove(), { once: true });
const readyAt = performance.now();
const commands = developerSaves(business, openVillages, playRecording);
let pendingMonitor;
window.lemonDebug = {
  start() {
    if (monitor || pendingMonitor) return pendingMonitor;
    const request = import('../devtools/debug.js')
      .then(({ diagnostics }) => {
        if (pendingMonitor === request) monitor = diagnostics(canvas, readyAt);
      })
      .finally(() => {
        if (pendingMonitor === request) pendingMonitor = undefined;
      });
    pendingMonitor = request;
    return request;
  },
  stop() {
    pendingMonitor = undefined;
    const summary = monitor?.stop();
    monitor = undefined;
    return summary;
  },
  snapshot: () => monitor?.snapshot() ?? 'Monitor off or starting. Use await lemonDebug.start().',
  saves: commands,
};
observe('pointerdown keydown wheel', () => {
  if (!film) business.input();
});
function visibility(event) {
  const visible = event.type !== 'pagehide' && !document.hidden;
  business.visibility(visible && !film);
  if (visible) business.refresh().catch(ui.checkSave);
}
document.addEventListener('visibilitychange', visibility);
onWindow('pagehide', visibility);
onWindow('pageshow', visibility);
if (business.hasOlderSaves || commands.legacy().length) console.info('Incompatible old save retained. Manage it with lemonDebug.saves.open().');
if (new URLSearchParams(location.search).has('debug')) window.lemonDebug.start();
