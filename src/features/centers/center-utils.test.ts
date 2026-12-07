import { describe, expect, it } from 'vitest';
import type { Center } from '../../lib/types';
import { filterCentersByCity } from './center-utils';

const center = (id: string, city: string): Center => ({
  id,
  name: id,
  address: 'Main Road',
  city,
  lat: 23.7,
  lng: 90.4,
  description: '',
  priceBdt: 1500,
  seats: 4,
  imageUrl: null,
  ratingAverage: 0,
  ratingCount: 0,
  bookingCount: 0,
  distanceKm: null,
});

describe('center city filtering', () => {
  it('keeps every loaded center for all cities and filters exact city matches', () => {
    const centers = [center('a', 'Dhaka'), center('b', 'Chattogram'), center('c', 'Dhaka')];

    expect(filterCentersByCity(centers, 'All cities')).toEqual(centers);
    expect(filterCentersByCity(centers, 'Dhaka').map(({ id }) => id)).toEqual(['a', 'c']);
    expect(filterCentersByCity(centers, 'Sylhet')).toEqual([]);
  });
});
