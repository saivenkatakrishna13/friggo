import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFilterChips } from './incidentFilters.js';

const BASE_STATE = {
  search: '',
  status: '',
  priority: '',
  category: '',
  assignedTo: '',
  reportedBy: '',
  from: '',
  to: '',
};

test('buildFilterChips returns no chips for an unfiltered list', () => {
  assert.deepEqual(buildFilterChips(BASE_STATE), []);
  assert.deepEqual(buildFilterChips(null), []);
});

test('buildFilterChips describes each supported filter', () => {
  const chips = buildFilterChips(
    {
      ...BASE_STATE,
      search: 'checkout',
      status: 'investigating',
      priority: 'P1',
      category: 'database',
      assignedTo: 'unassigned',
      reportedBy: 'me',
      from: '2026-01-02',
      to: '2026-01-09',
    },
    [],
    { id: 'u1', name: 'Owen' }
  );
  assert.deepEqual(
    chips.map((chip) => chip.key),
    ['search', 'status', 'priority', 'category', 'assignedTo', 'reportedBy', 'from', 'to']
  );
  assert.equal(chips.find((chip) => chip.key === 'priority').value, 'P1 · Critical');
  assert.equal(chips.find((chip) => chip.key === 'status').value, 'Investigating');
  assert.equal(chips.find((chip) => chip.key === 'assignedTo').value, 'Unassigned');
  assert.equal(chips.find((chip) => chip.key === 'reportedBy').value, 'Reported by me');
  assert.equal(chips.find((chip) => chip.key === 'from').value, 'Jan 2');
});

test('buildFilterChips resolves engineer names and me filters', () => {
  const engineers = [{ id: 'e1', name: 'Hana Sato' }];
  const chips = buildFilterChips({ ...BASE_STATE, assignedTo: 'e1', reportedBy: 'me' }, engineers, {
    id: 'u1',
    name: 'Owen',
  });
  assert.equal(chips.find((chip) => chip.key === 'assignedTo').value, 'Hana Sato');
  assert.equal(chips.find((chip) => chip.key === 'reportedBy').value, 'Reported by me');
  const meChip = buildFilterChips({ ...BASE_STATE, assignedTo: 'me' }, engineers, {
    id: 'u1',
    name: 'Owen',
  });
  assert.equal(meChip[0].value, 'Assigned to me');
});
