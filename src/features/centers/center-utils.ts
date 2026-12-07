import type { Center } from '../../lib/types';

export function filterCentersByCity(centers: Center[], city: string) {
  return city === 'All cities' ? centers : centers.filter((center) => center.city === city);
}
