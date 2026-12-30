import assert from 'node:assert/strict';
import test from 'node:test';
import {
  groupTrashEventsByDate,
  TRASH_REPEAT_MAX_DAYS,
  trashGroupIcons,
  trashGroupTitle,
  trashPickupDates
} from '../shared/trashSchedule.js';

test('trash pickups on the same day become one readable schedule group', () => {
  const groups = groupTrashEventsByDate([
    { id: 'bio', title: 'Bio', type: 'bio', date: '2026-08-07' },
    { id: 'rest', title: 'Restmüll', type: 'rest', date: '2026-08-07' },
    { id: 'paper', title: 'Papier', type: 'papier', date: '2026-08-10' }
  ]);
  assert.equal(groups.length, 2);
  assert.deepEqual(groups[0].items.map(item => item.id), ['bio', 'rest']);
  assert.equal(trashGroupTitle(groups[0]), 'Bio · Restmüll');
});

test('trash dashboard symbols reflect the bin types in a grouped pickup', () => {
  const groups = groupTrashEventsByDate([
    { id: 'paper', title: 'Papier', type: 'papier', date: '2026-08-07' },
    { id: 'yellow', title: 'Gelber Sack', type: 'gelb', date: '2026-08-07' }
  ]);
  assert.deepEqual(trashGroupIcons(groups[0]), ['🟡', '📦']);
});

test('repeating pickups keep their weekday across year and clock changes', () => {
  const weekly = trashPickupDates({ date: '2027-01-01', repeatWeeks: 1, until: '2027-12-31' });
  assert.equal(weekly.length, 53);
  assert.equal(weekly[1], '2027-01-08');
  assert.equal(weekly.at(-1), '2027-12-31');
  assert.ok(weekly.every(date => new Date(`${date}T00:00:00Z`).getUTCDay() === 5));
  assert.deepEqual(
    trashPickupDates({ date: '2028-02-18', repeatWeeks: 2, until: '2028-03-20' }),
    ['2028-02-18', '2028-03-03', '2028-03-17']
  );
  assert.deepEqual(
    trashPickupDates({ date: '2026-12-11', repeatWeeks: 4, until: '2027-02-05' }),
    ['2026-12-11', '2027-01-08', '2027-02-05']
  );
});

test('repeating pickups handle single, invalid and very long schedules', () => {
  assert.deepEqual(trashPickupDates({ date: '2027-01-01' }), ['2027-01-01']);
  assert.deepEqual(trashPickupDates({ date: '' }), []);
  assert.deepEqual(trashPickupDates({ date: '2027-01-08', repeatWeeks: 1, until: '2027-01-01' }), []);
  const longest = trashPickupDates({ date: '2027-01-01', repeatWeeks: 1, until: '2099-01-01' });
  assert.equal(longest.length, Math.floor(TRASH_REPEAT_MAX_DAYS / 7) + 1);
  assert.ok(longest.length < 500);
});
