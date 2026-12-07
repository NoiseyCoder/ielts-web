import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../auth';
import { all, get, now, run, transaction, uuid } from '../db';
import { fail, validationError } from '../http';
import { emitToRoom } from '../sockets';

const router = Router();

const BOOKING_SELECT = `
  SELECT b.*, c.name AS center_name, c.address AS center_address
  FROM bookings b JOIN centers c ON c.id = b.center_id
`;

function mapBooking(row: Record<string, any>) {
  return {
    id: row.id,
    centerId: row.center_id,
    centerName: row.center_name,
    centerAddress: row.center_address,
    date: row.date,
    timeSlot: row.time_slot,
    testType: row.test_type,
    notes: row.notes,
    status: row.status,
    createdAt: row.created_at,
  };
}

const bookingSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date.'),
  timeSlot: z.string().min(1, 'Choose a time slot.').max(40),
  testType: z.enum(['Academic Mock', 'General Mock', 'Speaking Session', 'Writing Clinic']),
  notes: z.string().trim().max(300).optional().default(''),
});

router.post('/centers/:id/bookings', requireAuth, (req, res) => {
  const center = get<Record<string, any>>('SELECT * FROM centers WHERE id = ?', String(req.params.id));
  if (!center) {
    fail(res, 404, 'NOT_FOUND', 'That center does not exist.');
    return;
  }
  const parsed = bookingSchema.safeParse(req.body);
  if (!parsed.success) {
    validationError(res, parsed.error.issues[0]?.message || 'Check the booking and try again.');
    return;
  }
  const today = new Date().toISOString().slice(0, 10);
  if (parsed.data.date < today) {
    validationError(res, 'Choose today or a future date.');
    return;
  }
  if (Number(center.seats) <= 0) {
    fail(res, 409, 'NO_SEATS', 'This center is fully booked. Try another slot.');
    return;
  }
  const id = uuid();
  try {
    transaction(() => {
      run(
        `INSERT INTO bookings (id, user_id, center_id, date, time_slot, test_type, notes, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'CONFIRMED', ?)`,
        id,
        req.user!.id,
        center.id,
        parsed.data.date,
        parsed.data.timeSlot,
        parsed.data.testType,
        parsed.data.notes,
        now(),
      );
      run('UPDATE centers SET seats = seats - 1 WHERE id = ? AND seats > 0', center.id);
    });
  } catch {
    fail(res, 409, 'NO_SEATS', 'This center is fully booked. Try another slot.');
    return;
  }
  const booking = mapBooking(get<Record<string, any>>(`${BOOKING_SELECT} WHERE b.id = ?`, id)!);
  emitToRoom('centers', 'booking:created', { centerId: center.id, seats: Number(center.seats) - 1 });
  res.status(201).json({ booking });
});

router.get('/bookings/me', requireAuth, (req, res) => {
  const rows = all<Record<string, any>>(
    `${BOOKING_SELECT} WHERE b.user_id = ? ORDER BY b.created_at DESC`,
    req.user!.id,
  );
  res.json({ items: rows.map(mapBooking) });
});

router.delete('/bookings/:id', requireAuth, (req, res) => {
  const row = get<Record<string, any>>(`${BOOKING_SELECT} WHERE b.id = ?`, String(req.params.id));
  if (!row) {
    fail(res, 404, 'NOT_FOUND', 'That booking does not exist.');
    return;
  }
  if (row.user_id !== req.user!.id) {
    fail(res, 403, 'FORBIDDEN', 'You can only cancel your own booking.');
    return;
  }
  if (row.status === 'CANCELLED') {
    res.json({ booking: mapBooking(row) });
    return;
  }
  transaction(() => {
    run("UPDATE bookings SET status = 'CANCELLED' WHERE id = ?", row.id);
    run('UPDATE centers SET seats = seats + 1 WHERE id = ?', row.center_id);
  });
  const updated = mapBooking(get<Record<string, any>>(`${BOOKING_SELECT} WHERE b.id = ?`, row.id)!);
  const center = get<{ seats: number }>('SELECT seats FROM centers WHERE id = ?', row.center_id);
  emitToRoom('centers', 'booking:created', { centerId: row.center_id, seats: Number(center?.seats || 0) });
  res.json({ booking: updated });
});

export default router;
