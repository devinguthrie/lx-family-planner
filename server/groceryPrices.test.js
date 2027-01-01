import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import BringApi from 'bring-shopping';
import {
  estimateGroceryItem,
  estimateGroceryList,
  findGroceryPrice,
  groceryPriceKey,
  mergeGroceryPrice,
  parseGroceryQuantity,
  parsePriceCents,
  parsePriceLines
} from '../shared/groceryPrices.js';

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'lx-grocery-'));
process.env.DATABASE_FILE = path.join(directory, 'test.sqlite');
process.env.BACKUP_DIRECTORY = path.join(directory, 'backups');
process.env.DISABLE_LEGACY_IMPORT = 'true';
process.env.APP_SECRET = 'grocery-test-secret';
process.env.NODE_ENV = 'test';
process.env.REGISTRATION_MODE = 'open';
const { createApp } = await import('./app.js');
const { database, getRecord, saveIntegration } = await import('./database.js');

test('saved prices win over averages and unrelated items stay unpriced', () => {
  const saved = mergeGroceryPrice(null, { name: 'Banana', priceCents: 58, unit: 'lb' }, 1);
  assert.equal(findGroceryPrice('Bananas', [saved]).priceCents, 58);
  assert.equal(findGroceryPrice('bananas').source, 'average');
  assert.equal(findGroceryPrice('Milk chocolate'), null);
  assert.equal(findGroceryPrice(''), null);
  assert.equal(groceryPriceKey('  Tomatoes '), groceryPriceKey('tomato'));
  assert.equal(groceryPriceKey('Strawberries'), groceryPriceKey('strawberry'));
});

test('quantities multiply counts and weights but ignore free text', () => {
  const records = [
    mergeGroceryPrice(null, { name: 'Milk', priceCents: 348, unit: 'each' }, 1),
    mergeGroceryPrice(null, { name: 'Ground beef', priceCents: 400, unit: 'lb' }, 1)
  ];
  const total = (name, quantity) =>
    estimateGroceryItem({ name, quantity }, records).totalCents;
  assert.equal(total('Milk', '2x'), 696);
  assert.equal(total('Milk', '2 Stk'), 696);
  assert.equal(total('Milk', 'large'), 348);
  assert.equal(total('Milk', '2 lb'), 348);
  assert.equal(total('Ground beef', '1.5 lbs'), 600);
  assert.equal(total('Ground beef', '8 oz'), 200);
  assert.deepEqual(parseGroceryQuantity('0x'), { count: 1, pounds: null });
  assert.deepEqual(
    estimateGroceryList([
      { name: 'Milk', quantity: '1x' },
      { name: 'Eggs', quantity: '1x' },
      { name: 'Birthday candles', quantity: '1x' }
    ], records),
    { totalCents: 578, priced: 2, averages: 1, count: 3 }
  );
});

test('price text is parsed strictly', () => {
  assert.equal(parsePriceCents('$3.48'), 348);
  assert.equal(parsePriceCents('.99'), 99);
  for (const value of ['', '0', '-1', '3.485', 'abc', '5000']) {
    assert.equal(parsePriceCents(value), null, value);
  }
  const parsed = parsePriceLines('Milk 3.48\nBananas $0.58/lb\n2% milk: 3.20\n\nno price here');
  assert.deepEqual(parsed.prices, [
    { name: 'Milk', priceCents: 348, unit: 'each' },
    { name: 'Bananas', priceCents: 58, unit: 'lb' },
    { name: '2% milk', priceCents: 320, unit: 'each' }
  ]);
  assert.deepEqual(parsed.rejected, ['no price here']);
});

test('price book permissions and the Bring! switch', async t => {
  let bringCalls = 0;
  for (const method of ['login', 'loadCatalog', 'getItems', 'loadLists']) {
    t.mock.method(BringApi.prototype, method, async () => {
      bringCalls += 1;
      throw new Error('offline');
    });
  }
  const app = createApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    database.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  let cookie = '';
  async function request(route, method = 'GET', body) {
    const response = await fetch(base + route, {
      method,
      headers: { cookie, 'content-type': 'application/json', 'x-lx-client': 'native' },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    if (response.headers.get('set-cookie')) {
      cookie = response.headers.get('set-cookie').split(';')[0];
    }
    return { status: response.status, body: await response.json() };
  }
  const registration = await request('/api/public/register', 'POST', {
    familyName: 'Grocery QA',
    password: 'Grocery-Test-Password-123',
    members: [
      { name: 'Adult', position: 'mama', role: 'adult' },
      { name: 'Child', position: 'kind', role: 'child' }
    ]
  });
  assert.equal(registration.status, 201);
  const [adult, child] = registration.body.members;
  const familyId = registration.body.family.id;

  const first = await request('/api/grocery-prices', 'PUT', {
    prices: [{ name: '2% Milk', priceCents: 348, unit: 'each' }]
  });
  assert.equal(first.status, 200);
  const second = await request('/api/grocery-prices', 'PUT', {
    prices: [{ name: '2% milk', priceCents: 368, unit: 'each' }]
  });
  assert.equal(second.body.records[0].id, first.body.records[0].id);
  assert.equal(second.body.records[0].history[0].priceCents, 348);
  for (const prices of [[], [{ name: 'Milk', priceCents: -5 }], [{ name: '!!', priceCents: 100 }]]) {
    assert.equal((await request('/api/grocery-prices', 'PUT', { prices })).status, 400);
  }
  assert.equal((await request('/api/resources/groceryPrices', 'POST', { name: 'x' })).status, 405);

  // Settings keep the shopping options when another part is saved.
  const settings = { bringEnabled: false, priceEstimatesEnabled: true, storeName: 'Corner store' };
  assert.equal((await request('/api/resources/familySettings', 'POST', {
    id: 'family-settings', shopping: settings
  })).status, 201);
  const patched = await request('/api/resources/familySettings/family-settings', 'PATCH', {
    disabledModules: ['trash']
  });
  assert.deepEqual(patched.body.record.shopping, settings);

  saveIntegration(familyId, 'bring', { email: 'a@example.com', listUuid: 'l', listName: 'L' }, 'unused');
  const catalog = await request('/api/integrations/bring/catalog');
  assert.equal(catalog.body.catalog.source, 'fallback');
  assert.ok(catalog.body.catalog.total > 50);
  for (const route of ['login', 'connect', 'sync', 'items', 'items/toggle']) {
    assert.equal((await request(`/api/integrations/bring/${route}`, 'POST', {})).status, 409, route);
  }
  const sweep = await app.locals.runBringSweep();
  assert.deepEqual([sweep.synced, sweep.failed], [0, 0]);
  const bootstrap = await request('/api/bootstrap');
  assert.equal(bootstrap.body.integrations.bring.connected, false);
  assert.equal(bootstrap.body.resources.groceryPrices.length, 1);
  assert.equal(bringCalls, 0);

  await request('/api/resources/familySettings/family-settings', 'PATCH', {
    shopping: { ...settings, bringEnabled: true }
  });
  assert.equal((await request('/api/bootstrap')).body.integrations.bring.connected, true);
  await request('/api/integrations/bring/catalog');
  assert.ok(bringCalls > 0);

  const priceId = first.body.records[0].id;
  assert.equal((await request('/api/auth/member', 'POST', { memberId: child.id })).status, 200);
  assert.equal((await request('/api/grocery-prices', 'PUT', {
    prices: [{ name: 'Milk', priceCents: 1 }]
  })).status, 403);
  assert.equal((await request(`/api/resources/groceryPrices/${priceId}`, 'DELETE')).status, 403);
  assert.ok(getRecord(familyId, 'groceryPrices', priceId));
  assert.ok(adult.id);
});
