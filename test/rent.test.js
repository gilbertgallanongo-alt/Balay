
import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createRent } from '../src/rent.js';
import { pool } from '../src/db.js';

const landlord = { id: 10, role: 'landlord' };
const student = { id: 20, role: 'student' };

const input = {
  inquiry_id: 1,
  due: '2027-01-01',
  end_due: '2027-06-01',
  amount: 2500
};

async function harness(t, user, dependencies = {}) {
  const app = express();

  app.use(express.json());

  app.use((req, res, next) => {
    req.user = user;
    next();
  });

  app.use('/api', createRent({
    query: async () => assert.fail('Unexpected query'),
    database: {
      getConnection: async () =>
        assert.fail('Unexpected connection')
    },
    generate: async () => {},
    ...dependencies
  }));

  app.use((error, req, res, next) => {
    res.status(error.status || 500).json({
      error: error.message
    });
  });

  const server = app.listen(0, '127.0.0.1');

  await new Promise(resolve =>
    server.once('listening', resolve)
  );

  t.after(() => new Promise(resolve =>
    server.close(resolve)
  ));

  return (path, body) => fetch(
    `http://127.0.0.1:${server.address().port}/api${path}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    }
  );
}

function mockDatabase(overlap = false) {
  const state = {
    committed: false,
    rolledBack: false,
    released: false,
    inserted: false
  };

  const connection = {
    beginTransaction: async () => {},

    execute: async (sql, params) => {
      if (sql.includes('FROM inquiries')) {
        assert.match(sql, /l\.archived\s*=\s*0/);
        assert.match(sql, /FOR UPDATE/);
        assert.deepEqual(params, [1, 10]);

        return [[{
          listing_id: 7,
          student_id: 20
        }]];
      }

      if (sql.includes('FROM rent_plans')) {
        assert.match(sql, /active\s*=\s*1/);
        assert.match(sql, /start_due\s*<=\s*\?/);
        assert.match(sql, /end_due\s*>=\s*\?/);

        assert.deepEqual(params, [
          7, 20, input.end_due, input.due
        ]);

        return [overlap ? [{ id: 5 }] : []];
      }

      if (sql.includes('INSERT INTO rent_plans')) {
        state.inserted = true;

        assert.deepEqual(params, [
          7, 20, input.due, input.end_due, '2500.00'
        ]);

        return [{ insertId: 12 }];
      }

      assert.fail('Unexpected SQL');
    },

    commit: async () => {
      state.committed = true;
    },

    rollback: async () => {
      state.rolledBack = true;
    },

    release: () => {
      state.released = true;
    }
  };

  return {
    state,
    database: {
      getConnection: async () => connection
    }
  };
}

// Test 1: Guest authorization
test('guests cannot create rent records', async t => {
  const api = await harness(t, null);
  const response = await api('/rents', input);

  assert.equal(response.status, 401);
});

// Test 2: Student authorization
test('students cannot create rent records', async t => {
  const api = await harness(t, student);
  const response = await api('/rents', input);

  assert.equal(response.status, 403);
});

// Test 3: Archived property validation
test('archived or inaccessible property rejects rent creation', async t => {
  const api = await harness(t, landlord, {
    query: async (sql, params) => {
      assert.match(sql, /l\.archived\s*=\s*0/);

      assert.deepEqual(params, [
        input.due, '2500.00', 1, 10
      ]);

      return { affectedRows: 0 };
    }
  });

  const response = await api('/rents', input);

  assert.equal(response.status, 404);
});

// Test 4: Successful rent creation
test('valid rent record is created successfully', async t => {
  const api = await harness(t, landlord, {
    query: async () => ({
      affectedRows: 1,
      insertId: 15
    })
  });

  const response = await api('/rents', input);

  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { id: 15 });
});

// Test 5: Duplicate rent validation
test('duplicate rent record returns conflict', async t => {
  const api = await harness(t, landlord, {
    query: async () => {
      throw Object.assign(new Error('Duplicate'), {
        code: 'ER_DUP_ENTRY'
      });
    }
  });

  const response = await api('/rents', input);

  assert.equal(response.status, 409);
});

// Test 6: Invalid amount
test('invalid rent amount is rejected', async t => {
  const api = await harness(t, landlord);

  const response = await api('/rents', {
    ...input,
    amount: -100
  });

  assert.equal(response.status, 400);
});

// Test 7: Invalid schedule dates
test('schedule end before start is rejected', async t => {
  const api = await harness(t, landlord);

  const response = await api('/rent-plans', {
    ...input,
    end_due: '2026-12-01'
  });

  assert.equal(response.status, 400);
});

// Test 8: Maximum schedule duration
test('schedule exceeding ten years is rejected', async t => {
  const api = await harness(t, landlord);

  const response = await api('/rent-plans', {
    ...input,
    end_due: '2037-01-02'
  });

  assert.equal(response.status, 400);
});

// Test 9: Overlapping schedule
test('overlapping schedule is rejected and rolled back', async t => {
  const mock = mockDatabase(true);

  const api = await harness(t, landlord, {
    database: mock.database
  });

  const response = await api('/rent-plans', input);

  assert.equal(response.status, 409);
  assert.equal(mock.state.inserted, false);
  assert.equal(mock.state.committed, false);
  assert.equal(mock.state.rolledBack, true);
  assert.equal(mock.state.released, true);
});

// Test 10: Successful non-overlapping schedule
test('non-overlapping schedule is saved successfully', async t => {
  const mock = mockDatabase(false);

  let generated = false;

  const api = await harness(t, landlord, {
    database: mock.database,
    generate: async () => {
      generated = true;
    }
  });

  const response = await api('/rent-plans', input);

  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { id: 12 });
  assert.equal(mock.state.inserted, true);
  assert.equal(mock.state.committed, true);
  assert.equal(mock.state.released, true);
  assert.equal(generated, true);
});

test.after(async () => pool.end());
