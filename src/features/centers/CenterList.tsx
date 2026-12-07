import { Link } from 'react-router-dom';
import { MapPinned } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Badge, Button, Card, EmptyState, ErrorState, Field, Pagination, Select, SkeletonCard, StarRating } from '../../components/design';
import { formatBdt } from '../../lib/format';
import type { Center } from '../../lib/types';
import { filterCentersByCity } from './center-utils';

export function CenterList({
  centers,
  loading,
  error,
  page,
  totalPages,
  selectedCenterId,
  onSelectCenter,
  onPageChange,
  onRetry,
}: {
  centers: Center[];
  loading: boolean;
  error: string | null;
  page: number;
  totalPages: number;
  selectedCenterId: string | null;
  onSelectCenter: (center: Center) => void;
  onPageChange: (page: number) => void;
  onRetry: () => void;
}) {
  const cities = useMemo(() => [...new Set(centers.map((center) => center.city))].sort(), [centers]);
  const [city, setCity] = useState('All cities');
  const visibleCenters = useMemo(() => filterCentersByCity(centers, city), [centers, city]);

  useEffect(() => {
    if (city !== 'All cities' && !cities.includes(city)) setCity('All cities');
  }, [cities, city]);

  return (
    <section aria-labelledby="centers-list-title" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="centers-list-title" className="font-display text-[24px] leading-tight text-ink">Center directory</h2>
          <p className="mt-1 text-sm text-muted">Choose a center to see its map and booking details.</p>
        </div>
        {centers.length > 0 ? (
          <Field label="Filter this page by city" htmlFor="center-city-filter" className="w-full sm:w-56">
            <Select id="center-city-filter" value={city} onChange={(event) => setCity(event.target.value)} aria-label="Filter loaded centers by city">
              <option>All cities</option>
              {cities.map((item) => <option key={item} value={item}>{item}</option>)}
            </Select>
          </Field>
        ) : null}
      </div>

      {loading ? (
        <div className="space-y-3" aria-label="Loading partner centers">
          {[0, 1, 2].map((item) => <SkeletonCard key={item} />)}
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={onRetry} />
      ) : visibleCenters.length === 0 ? (
        <EmptyState
          title={centers.length ? 'No centers in this city on this page.' : 'No partner centers found.'}
          description={centers.length ? 'Choose another city or show all cities.' : 'Try another city or check again later.'}
        />
      ) : (
        <div className="space-y-3">
          {visibleCenters.map((center) => (
            <Card key={center.id} className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link to={`/centers/${center.id}`} className="inline-block py-2.5 -my-2.5 text-lg font-semibold leading-6 text-ink hover:text-indigo">
                    {center.name}
                  </Link>
                  <p className="mt-1 text-sm text-muted">{center.city} · {center.address}</p>
                </div>
                <Badge tone={center.seats > 0 ? 'forest' : 'marigold'}>{center.seats > 0 ? `${center.seats} seats` : 'Full'}</Badge>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <div className="flex items-center gap-1.5">
                  <StarRating value={center.ratingAverage} readOnly size="sm" label={`${center.name} rating`} />
                  <span className="text-xs tabular text-muted" aria-label={`${center.ratingAverage.toFixed(1)} out of 5, ${center.ratingCount} ratings`}>
                    {center.ratingAverage.toFixed(1)} ({center.ratingCount})
                  </span>
                </div>
                {center.distanceKm != null ? <span className="text-xs font-semibold tabular text-muted">{center.distanceKm.toFixed(1)} km away</span> : null}
                <span className="text-sm font-semibold tabular text-ink">{formatBdt(center.priceBdt)}</span>
              </div>

              <div className="flex flex-wrap gap-2 border-t border-rule pt-3">
                <Button
                  variant="secondary"
                  aria-pressed={selectedCenterId === center.id}
                  onClick={() => onSelectCenter(center)}
                  leading={<MapPinned className="h-4 w-4" aria-hidden />}
                >
                  Show on map
                </Button>
                <Link to={`/centers/${center.id}`} className="inline-flex min-h-11 items-center rounded-field px-3 text-[13px] font-semibold text-indigo hover:bg-indigo-soft/50">
                  View center
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}

      {!loading && !error ? <Pagination page={page} totalPages={totalPages} onChange={onPageChange} /> : null}
    </section>
  );
}
