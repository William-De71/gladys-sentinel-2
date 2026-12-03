import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createZoneRegistry, parseZones, ZoneError, MAX_ZONES } from '../src/zones.js';

function setup(houses = []) {
  const saved = [];
  const gladys = {
    async setConfig(partial) {
      saved.push(structuredClone(partial));
    },
  };
  let n = 0;
  const registry = createZoneRegistry(gladys, {
    findHouse: async (selector) => houses.find((house) => house.selector === selector) ?? null,
    newId: () => (n += 1).toString(16).padStart(8, '0'),
  });
  return { registry, saved };
}

const rejects = (promise, key) =>
  assert.rejects(promise, (err) => err instanceof ZoneError && err.key === key);

test('a zone from a typed point, saved before it is used', async () => {
  const { registry, saved } = setup();
  const zone = await registry.add({
    name: '  Potager  du  fond ',
    point: '45,764 4,8357',
    size: '250',
  });
  assert.deepEqual(zone, {
    id: '00000001',
    name: 'Potager du fond',
    latitude: 45.764,
    longitude: 4.8357,
    size: 250,
    house: null,
  });
  assert.deepEqual(saved, [{ zones: [zone] }]);
  assert.equal(registry.list().length, 1);
});

test('a zone on a house follows its coordinates; a typed point wins', async () => {
  const houses = [
    { selector: 'home', latitude: 48.85, longitude: 2.35 },
    { selector: 'cabin', latitude: null, longitude: null },
  ];
  const { registry } = setup(houses);
  const zone = await registry.add({ name: 'Maison', house: 'home' });
  assert.deepEqual(
    [zone.latitude, zone.longitude, zone.house, zone.size],
    [48.85, 2.35, 'home', 500],
  );
  await rejects(registry.add({ name: 'Chalet', house: 'cabin' }), 'errorHouse');
  const typed = await registry.add({ name: 'Champ', house: 'home', point: '47.1, 5.2' });
  assert.equal(typed.house, null);
  // The house moved: only its zones follow, saved once.
  houses[0].latitude = 48.86;
  const moved = await registry.followHouses(houses);
  assert.deepEqual(
    moved.map((entry) => entry.name),
    ['Maison'],
  );
  assert.equal(registry.byId(zone.id).latitude, 48.86);
  assert.deepEqual(await registry.followHouses(houses), []);
});

test('nothing to save when no house moved', async () => {
  const { registry, saved } = setup([{ selector: 'home', latitude: 1, longitude: 2 }]);
  await registry.add({ name: 'A', point: '1, 2' });
  saved.length = 0;
  assert.deepEqual(
    await registry.followHouses([{ selector: 'home', latitude: 1, longitude: 2 }]),
    [],
  );
  assert.equal(saved.length, 0);
});

test('the form is checked', async () => {
  const { registry, saved } = setup();
  await rejects(registry.add({ name: '', point: '1, 2' }), 'errorName');
  await rejects(registry.add({ name: 'x'.repeat(41), point: '1, 2' }), 'errorName');
  await rejects(registry.add({ name: 'A' }), 'errorNoPlace');
  await rejects(registry.add({ name: 'A', point: 'Lyon' }), 'errorPoint');
  await rejects(registry.add({ name: 'A', point: '1, 2', size: '300' }), 'errorSize');
  assert.equal(saved.length, 0, 'a refused form saves nothing');
  for (let i = 0; i < MAX_ZONES; i += 1) {
    await registry.add({ name: `Z${i}`, point: '1, 2' });
  }
  await rejects(registry.add({ name: 'one more', point: '1, 2' }), 'errorFull');
});

test('find by number, name or id; edit keeps the empty fields; remove', async () => {
  const { registry } = setup();
  const a = await registry.add({ name: 'Jardin', point: '1, 2' });
  const b = await registry.add({ name: 'Champ', point: '3, 4', size: '2000' });
  assert.equal(registry.find('#2'), b);
  assert.equal(registry.find('2'), b);
  assert.equal(registry.find('jardin'), a);
  assert.equal(registry.find(b.id), b);
  assert.throws(() => registry.find('Verger'), { key: 'errorNotFound' });
  assert.throws(() => registry.find(''), { key: 'errorTarget' });
  await registry.add({ name: 'Jardin', point: '5, 6' });
  assert.throws(
    () => registry.find('JARDIN'),
    (err) => err.key === 'errorAmbiguous' && err.params.numbers === '#1, #3',
  );

  const { before, after } = await registry.edit({ zone: '2', name: '', size: 'keep', point: '' });
  assert.deepEqual(before, after);
  const moved = await registry.edit({ zone: 'Champ', name: 'Grand champ', size: '5000' });
  assert.deepEqual(
    [moved.after.name, moved.after.size, moved.after.id],
    ['Grand champ', 5000, b.id],
  );

  const removed = await registry.remove('1');
  assert.equal(removed.id, a.id);
  assert.deepEqual(
    registry.list().map((zone) => zone.name),
    ['Grand champ', 'Jardin'],
  );
});

test('quick buttons never lose a zone', async () => {
  const { registry } = setup();
  await Promise.all([1, 2, 3].map((i) => registry.add({ name: `Z${i}`, point: `${i}, ${i}` })));
  assert.equal(registry.list().length, 3);
});

test('the stored registry is read defensively', () => {
  const good = { id: 'abcdef01', name: 'A', latitude: 1, longitude: 2, size: 500, house: null };
  assert.deepEqual(
    parseZones([good, { ...good }, { ...good, id: 'nope' }, { ...good, id: 'abcdef02', size: 3 }]),
    [good],
  );
  assert.deepEqual(parseZones(JSON.stringify([good])), [good]);
  assert.deepEqual(parseZones('{broken'), []);
  assert.deepEqual(parseZones(null), []);
});
