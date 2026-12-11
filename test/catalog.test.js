import test from 'node:test';
import assert from 'node:assert/strict';
import { paginate } from '../public/catalog.js';

test('catalog pagination shows nine rows per page', () => {
  const rows = Array.from({ length: 20 }, (_, index) => index + 1);
  assert.deepEqual(paginate(rows, 1), {
    rows: rows.slice(0, 9),
    currentPage: 1,
    pageCount: 3
  });
  assert.deepEqual(paginate(rows, 2), {
    rows: rows.slice(9, 18),
    currentPage: 2,
    pageCount: 3
  });
  assert.deepEqual(paginate(rows, 3), {
    rows: rows.slice(18),
    currentPage: 3,
    pageCount: 3
  });
});

test('catalog pagination clamps invalid pages', () => {
  const rows = Array.from({ length: 10 }, (_, index) => index + 1);
  assert.equal(paginate(rows, 0).currentPage, 1);
  assert.equal(paginate(rows, 99).currentPage, 2);
  assert.equal(paginate([], 1).pageCount, 1);
});
