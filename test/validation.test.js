import { test } from 'node:test';
import assert from 'node:assert/strict';
import { text, num, integer, money, date } from '../src/validation.js';

test('text trims values and rejects empty, oversized or non-string input', () => {
  assert.equal(text(' Balay ', 5), 'Balay');
  for (const value of ['', '   ', null, undefined, 123, 'too long']) {
    assert.throws(() => text(value, 5), { status: 400 });
  }
});

test('numbers enforce required values and coordinate bounds', () => {
  assert.equal(num('14.5995', -90, 90), 14.5995);
  assert.equal(num(-180, -180, 180), -180);
  for (const value of [null, undefined, '', ' ', 'abc', Infinity, 91, -91]) {
    assert.throws(() => num(value, -90, 90), { status: 400 });
  }
});

test('room capacity allows zero but rejects fractions and negative values', () => {
  assert.equal(integer('0', 0, 10000), 0);
  assert.equal(integer(10000, 0, 10000), 10000);
  for (const value of [-1, 1.5, 10001]) {
    assert.throws(() => integer(value, 0, 10000), { status: 400 });
  }
});

test('money accepts positive peso amounts with at most two decimals', () => {
  assert.equal(money('0.01'), '0.01');
  assert.equal(money(2500), '2500.00');
  assert.equal(money('99999999.99'), '99999999.99');
  for (const value of [0, -1, 1.234, '', null, 100000000]) {
    assert.throws(() => money(value), { status: 400 });
  }
});

test('dates validate calendar days and leap years', () => {
  assert.equal(date('2028-02-29'), '2028-02-29');
  for (const value of ['2026-02-29', '2026-02-30', '2026-13-01', '2026-2-01', null]) {
    assert.throws(() => date(value), { status: 400 });
  }
});
