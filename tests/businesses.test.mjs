import {
  test, equal, deepEqual, notEqual, notDeepEqual, ok, doesNotMatch, T, act, businesses, catalog, newCompany,
  shops, tillFull, openShop, villageWith, fullTills, buildTown, designs,
} from './town.mjs';
import { panelMarkup } from '../src/interface/panels.js';
import { employeeFor } from '../src/interface/art.js';
import { roofAnchor, roofHeight } from '../src/rendering/sight.js';

const down = (x, z) => new T.Raycaster(new T.Vector3(x, 12, z), new T.Vector3(0, -1, 0));
const skin = (root) => root.children.find((c) => c.isSkinnedMesh);

test('the starting village has three visitors who each go into Town Hall and come back out', () => {
  const town = buildTown({});
  const state = newCompany(0);
  const visited = new Set(),
    inside = new Set(),
    returned = new Set();
  for (let i = 0; i <= 480; i++) {
    town.update(i / 10, state, null, true);
    for (const [id, { root }] of Object.entries(town.residents)) {
      if (root.visible) {
        visited.add(id);
        if (inside.has(id)) returned.add(id);
      } else if (visited.has(id)) inside.add(id);
    }
  }
  deepEqual([...visited].sort(), ['june', 'kit', 'moss']);
  deepEqual(visited, returned);
  deepEqual(Object.keys(town.models), ['vault']);
  equal(town.lot.visible, true);
  doesNotMatch(panelMarkup(state, 'crew'), /visit-employee|class="employee /);
});

test('all seven working designs use the village kit, have a pickable roof and a stable marker anchor', () => {
  deepEqual(Object.keys(designs).sort(), Object.keys(catalog).sort());
  const town = buildTown({});
  const state = fullTills();
  town.update(0, state);
  town.scene.updateMatrixWorld(true);
  equal(town.lot.visible, false);
  deepEqual([...new Set(businesses(state).map((id) => state.sites[id].kind))], shops);
  for (const [id, { root, employee }] of Object.entries(town.models)) {
    const site = state.sites[id];
    equal(tillFull(site), id !== 'vault');
    equal(employee, undefined);
    equal(town.hit(down(...site.plot)), id);
    const { top, offset } = roofAnchor(root);
    ok(top > 0 && top <= roofHeight(root), id);
    ok(Math.abs(offset) < catalog[site.kind].size / 2, id);
    deepEqual(roofAnchor(town.templates[site.kind].root), { top, offset });
  }
  const roster = panelMarkup(state, 'crew');
  doesNotMatch(roster, /visit-employee|sprite person/);
  equal(roster.match(/data-do="hire"/g).length, 8);
});

test('all seven trades have assigned uniforms and move their own tools without changing the ledger', () => {
  const town = buildTown({});
  const state = villageWith();
  const snapshot = structuredClone(state);
  const ids = businesses(state);
  const roster = panelMarkup(state, 'crew');
  equal(roster.match(/data-do="visit-employee"/g).length, ids.length);
  doesNotMatch(roster, /data-do="hire"/);
  town.update(0, state);
  const samples = ids.map((id) => {
    const { root, employee } = town.models[id];
    const worker = employee.root, profile = employeeFor(id);
    equal(worker.name, profile.name);
    ok(roster.includes(`${state.sites[id].name}에서 ${worker.name} 방문`));
    equal(worker.parent, root);
    equal(employee.focus().home, root);
    equal(employee.who.role, state.sites[id].kind);
    equal(employee.portrait, profile.portrait);
    ok(roster.includes(`data-employee="${id}"`));
    if (employee.who.role === 'press') ok(root.getObjectByName('Hand press').visible);
    return { id, employee, last: worker.position.clone(), distance: 0, poses: new Set() };
  });
  // Run all shifts together. The trade tests check individual hand contacts.
  for (let i = 1; i <= 18 * 24; i++) {
    town.update(i / 24, state);
    for (const s of samples) {
      const p = s.employee.root.position;
      ok(Math.abs(p.x) < 2.01 && Math.abs(p.z) < 2.01, s.id);
      const step = p.distanceTo(s.last);
      ok(step < 0.14, s.id + ' jumped ' + step);
      s.distance += step;
      s.last.copy(p);
      const service = town.models[s.id].service;
      ok(service && service.working === 1, s.id);
      const pose = Object.values(service).filter(v => typeof v === 'number');
      s.poses.add(pose.join('/'));
    }
  }
  for (const s of samples) {
    ok(s.distance > 0.65, s.id + ' covered ' + s.distance);
    ok(s.poses.size > 30, s.id + ' poses: ' + s.poses.size);
    deepEqual(s.employee.focus().position, s.employee.root.getWorldPosition(new T.Vector3()));
  }
  deepEqual(state, snapshot);
});

test('duplicate stands share the building and give each employee an independent look, shift and pause', () => {
  const town = buildTown({});
  // A vertical ray hits the awning. Aim at the server from the game's angle.
  function pick(position) {
    const direction = new T.Vector3(-0.468, -0.75, -0.468).normalize();
    const face = position.clone().add(new T.Vector3(0, 0.726, 0));
    return town.personAt(new T.Raycaster(face.addScaledVector(direction, -10), direction));
  }
  const s = newCompany(0);
  s.coins = 1000n;
  const ids = Array.from({ length: 5 }, () => openShop(s));
  const a = ids[0],
    b = ids[4];
  for (const id of [a, b]) ok(act(s, 'hire', id));
  town.update(0, s);
  const first = town.models[a],
    other = town.models[b];
  const worker = first.employee.root,
    peer = other.employee.root;
  ok(skin(worker).geometry !== skin(peer).geometry);
  notEqual(first.employee.portrait, other.employee.portrait);
  ok(first.parts.some((mesh) => other.parts.some((part) => part.geometry === mesh.geometry)));
  notEqual(skin(worker).skeleton, skin(peer).skeleton);
  notEqual(worker.getObjectByName('Look'), peer.getObjectByName('Look'));
  notDeepEqual(worker.position, peer.position);
  ok(act(s, 'toggle', a));
  town.update(0.5, s);
  const stopped = worker.position.clone();
  town.update(3, s);
  deepEqual(worker.position, stopped);
  equal(first.root.getObjectByName('Juice stream').visible, false);
  ok(act(s, 'toggle', a));
  town.update(4, s);
  town.scene.updateMatrixWorld(true);
  const { position } = first.employee.focus();
  equal(pick(position), 'crew/' + a);
  town.update(4, s, { id: a, kind: 'press', plot: [-18.5, -18.5] });
  ok(first.blocked);
  equal(other.employee.focus().visible, false);
  equal(pick(position), undefined);
  const oldPlot = s.sites[a].plot;
  ok(act(s, 'place', a, [10.5, 10.5]));
  town.update(4, s);
  town.scene.updateMatrixWorld(true);
  equal(first.blocked, false);
  equal(first.employee.root, worker);
  equal(town.hit(down(...oldPlot)), undefined);
  equal(town.hit(down(10.5, 10.5)), a);
  const moved = first.employee.focus().position;
  equal(pick(moved), 'crew/' + a);
  ok(act(s, 'demolish', a));
  town.update(4.1, s);
  equal(worker.parent, null);
  equal(first.root.parent, null);
  equal(town.hit(down(10.5, 10.5)), undefined);
  equal(pick(moved), undefined);
  equal(town.models[b].employee.root, peer);
  doesNotMatch(panelMarkup(s, 'crew'), /Pip 방문/);
});

test('greetings interrupt real shifts without a sudden half-turn or a change of workplace', () => {
  const state = villageWith();
  const town = buildTown({});
  const ids = businesses(state);
  town.update(0, state);
  const last = {},
    acknowledged = new Set();
  for (let i = 0; i < 18 * 30; i++) {
    const t = i / 30;
    if (i % 83 === 12) for (const id of ids) town.models[id].employee.greet(t);
    town.update(t, state);
    for (const id of ids) {
      const { employee, service } = town.models[id];
      const bearing = employee.root.rotation.y;
      const d = bearing - (last[id] ?? bearing);
      ok(Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) < 0.42, id + ' turned ' + d + ' at ' + t);
      if (i % 83 === 42 && !service.working) acknowledged.add(id);
      last[id] = bearing;
    }
  }
  deepEqual(acknowledged, new Set(ids));
});
