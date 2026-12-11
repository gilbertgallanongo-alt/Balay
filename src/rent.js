
import { generateRents } from './recurring.js';
import express from 'express';
import { q, pool } from './db.js';
import { role } from './auth.js';
import { integer, money, date, fail } from './validation.js';

export function createRent({
  query = q,
  database = pool,
  generate = generateRents
} = {}) {
  const rent = express.Router();

  // Get rent records
  rent.get('/rents', role(), async (req, res) => {
    const col = req.user.role === 'student'
      ? 'r.student_id'
      : 'l.landlord_id';

    const records = await query(`
      SELECT r.*, l.name, u.name AS student,
      CASE
        WHEN paid_at IS NOT NULL THEN 'Paid'
        WHEN due < CURRENT_DATE THEN 'Overdue'
        ELSE 'Upcoming'
      END AS status
      FROM rents r
      JOIN listings l ON l.id = r.listing_id
      JOIN users u ON u.id = r.student_id
      WHERE ${col} = $1
      ORDER BY due
    `, [req.user.id]);

    res.json(records);
  });

  // Create individual rent record
  rent.post('/rents', role('landlord'), async (req, res) => {
    const due = date(req.body.due);
    const amount = money(req.body.amount);
    const inquiryId = integer(req.body.inquiry_id);

    try {
      const result = await query(`
        INSERT INTO rents(listing_id, student_id, due, amount)
        SELECT i.listing_id, i.student_id, $1, $2
        FROM inquiries i
        JOIN listings l ON l.id = i.listing_id
        WHERE i.id = $3
        AND l.landlord_id = $4
        AND l.archived = false
        RETURNING id
      `, [due, amount, inquiryId, req.user.id]);

      if (!result.affectedRows) {
        fail('Inquiry not found', 404);
      }

      res.status(201).json({
        id: result.insertId
      });

    } catch (error) {
      if (error.code === '23505') {
        fail(
          'A rent record already exists for this due date',
          409
        );
      }

      throw error;
    }
  });

  // Create monthly rent schedule
  rent.post('/rent-plans', role('landlord'), async (req, res) => {
    const start = date(req.body.due);
    const end = date(req.body.end_due);
    const amount = money(req.body.amount);
    const inquiryId = integer(req.body.inquiry_id);

    // Validate schedule dates
    if (end < start) {
      fail('Schedule end cannot be earlier than the start date');
    }

    const [year, month, day] = start.split('-').map(Number);

    const maxYear = year + 10;

    const lastDay = new Date(
      Date.UTC(maxYear, month, 0)
    ).getUTCDate();

    const maxEnd = new Date(
      Date.UTC(
        maxYear,
        month - 1,
        Math.min(day, lastDay)
      )
    ).toISOString().slice(0, 10);

    if (end > maxEnd) {
      fail('Rent schedule cannot exceed 10 years');
    }

    const connection = await database.getConnection();

    let planId;

    try {
      await connection.beginTransaction();

      // Verify ownership and lock the property
      const [inquiries] = await connection.execute(`
        SELECT i.listing_id, i.student_id
        FROM inquiries i
        JOIN listings l ON l.id = i.listing_id
        WHERE i.id = $1
        AND l.landlord_id = $2
        AND l.archived = false
        FOR UPDATE
      `, [inquiryId, req.user.id]);

      if (!inquiries.length) {
        fail('Inquiry not found', 404);
      }

      const inquiry = inquiries[0];

      // Prevent overlapping active schedules
      const [existing] = await connection.execute(`
        SELECT id
        FROM rent_plans
        WHERE listing_id = $1
        AND student_id = $2
        AND active = true
        AND start_due <= $3
        AND end_due >= $4
        LIMIT 1
        FOR UPDATE
      `, [
        inquiry.listing_id,
        inquiry.student_id,
        end,
        start
      ]);

      if (existing.length) {
        fail(
          'An active rent schedule already overlaps this period',
          409
        );
      }

      // Save the monthly rent schedule
      const [result] = await connection.execute(`
        INSERT INTO rent_plans(
          listing_id,
          student_id,
          start_due,
          end_due,
          amount
        )
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id
      `, [
        inquiry.listing_id,
        inquiry.student_id,
        start,
        end,
        amount
      ]);

      planId = result.insertId ?? result.id;

      await connection.commit();

    } catch (error) {
      await connection.rollback();

      if (error.code === '23505') {
        fail(
          'A schedule with this start date already exists',
          409
        );
      }

      throw error;

    } finally {
      connection.release();
    }

    // Generate rent records after saving the schedule.
    // The background scheduler can retry on failure.
    try {
      await generate();
    } catch (error) {
      console.error(
        'Rent generation:',
        error.code || error.message
      );
    }

    res.status(201).json({
      id: planId
    });
  });

  // Get monthly rent schedules
  rent.get('/rent-plans', role(), async (req, res) => {
    const col = req.user.role === 'student'
      ? 'p.student_id'
      : 'l.landlord_id';

    const plans = await query(`
      SELECT p.*, l.name, u.name AS student
      FROM rent_plans p
      JOIN listings l ON l.id = p.listing_id
      JOIN users u ON u.id = p.student_id
      WHERE ${col} = $1
    `, [req.user.id]);

    res.json(plans);
  });

  // Deactivate monthly rent schedule
  rent.delete('/rent-plans/:id', role('landlord'), async (req, res) => {
    const result = await query(`
      UPDATE rent_plans p
      SET active = false
      FROM listings l
      WHERE l.id = p.listing_id
      AND p.id = $1
      AND l.landlord_id = $2
    `, [
      integer(req.params.id),
      req.user.id
    ]);

    if (!result.affectedRows) {
      fail('Schedule not found', 404);
    }

    res.status(204).end();
  });

  return rent;
}

export const rent = createRent();
