import {test} from 'node:test';import assert from 'node:assert/strict';import {monthlyDate} from '../src/monthly-date.js';
test('monthly schedule preserves original day',()=>{assert.equal(monthlyDate('2026-01-31',1),'2026-02-28');assert.equal(monthlyDate('2026-01-31',2),'2026-03-31');});
test('leap year and rollover',()=>{assert.equal(monthlyDate('2028-01-31',1),'2028-02-29');assert.equal(monthlyDate('2026-12-15',1),'2027-01-15');});
