import { Router } from 'express';
import { all, get } from '../db';
import { fail, pageMeta, pageParams } from '../http';

const router = Router();

function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number) {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const earth = 6371;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * earth * Math.asin(Math.sqrt(h)) * 10) / 10;
}

const CENTER_SELECT = `
  SELECT c.*,
    (SELECT AVG(stars) FROM ratings ra WHERE ra.target_type = 'center' AND ra.target_id = c.id) AS rating_average,
    (SELECT COUNT(*) FROM ratings ra WHERE ra.target_type = 'center' AND ra.target_id = c.id) AS rating_count,
    (SELECT COUNT(*) FROM bookings b WHERE b.center_id = c.id AND b.status = 'CONFIRMED') AS booking_count
  FROM centers c
`;

function mapCenter(row: Record<string, any>, origin?: { lat: number; lng: number }) {
  return {
    id: row.id,
    name: row.name,
    address: row.address,
    city: row.city,
    lat: Number(row.lat),
    lng: Number(row.lng),
    description: row.description,
    priceBdt: Number(row.price_bdt),
    seats: Number(row.seats),
    imageUrl: row.image_url,
    ratingAverage: row.rating_average == null ? 0 : Math.round(Number(row.rating_average) * 10) / 10,
    ratingCount: Number(row.rating_count || 0),
    bookingCount: Number(row.booking_count || 0),
    distanceKm: origin ? distanceKm(origin.lat, origin.lng, Number(row.lat), Number(row.lng)) : null,
  };
}

router.get('/', (req, res) => {
  const { page, pageSize } = pageParams(req, 6, 24);
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  const origin = Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : undefined;
  const rows = all<Record<string, any>>(`${CENTER_SELECT} ORDER BY c.name ASC`);
  const items = rows.map((row) => mapCenter(row, origin));
  if (origin) items.sort((a, b) => (a.distanceKm || 0) - (b.distanceKm || 0));
  const start = (page - 1) * pageSize;
  res.json({ items: items.slice(start, start + pageSize), ...pageMeta(page, pageSize, items.length) });
});

router.get('/:id', (req, res) => {
  const row = get<Record<string, any>>(`${CENTER_SELECT} WHERE c.id = ?`, String(req.params.id));
  if (!row) {
    fail(res, 404, 'NOT_FOUND', 'That center does not exist.');
    return;
  }
  const reviews = all<Record<string, any>>(
    `SELECT ra.stars, ra.review, ra.created_at, u.username, u.display_name, u.avatar_url
     FROM ratings ra JOIN users u ON u.id = ra.user_id
     WHERE ra.target_type = 'center' AND ra.target_id = ? AND ra.review != ''
     ORDER BY ra.created_at DESC LIMIT 12`,
    row.id,
  ).map((review) => ({
    stars: Number(review.stars),
    review: review.review,
    createdAt: review.created_at,
    author: {
      username: review.username,
      displayName: review.display_name,
      avatarUrl: review.avatar_url,
    },
  }));
  res.json({ center: mapCenter(row), reviews });
});

export default router;
