import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button, ErrorState, Skeleton } from '../components/design';
import { PageHeader, Screen } from '../components/app/AppShell';
import { api } from '../lib/api';
import type { Center, Paginated } from '../lib/types';
import { CenterDetail } from '../features/centers/CenterDetail';
import { CenterList } from '../features/centers/CenterList';
import { CenterMap } from '../features/centers/CenterMap';

const PAGE_SIZE = 6;

export function CentersScreen() {
  const [centers, setCenters] = useState<Center[]>([]);
  const [selectedCenter, setSelectedCenter] = useState<Center | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [origin, setOrigin] = useState<{ lat: number; lng: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState<string | null>(null);

  const loadCenters = useCallback(async () => {
    setLoading(true);
    setError(null);
    const query = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
    if (origin) {
      query.set('lat', String(origin.lat));
      query.set('lng', String(origin.lng));
    }
    try {
      const result = await api.get<Paginated<Center>>(`/api/centers?${query}`);
      setCenters(result.items);
      setTotalPages(result.totalPages);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, [origin, page]);

  useEffect(() => {
    void loadCenters();
  }, [loadCenters]);

  useEffect(() => {
    if (!centers.length) {
      setSelectedCenter(null);
      return;
    }
    setSelectedCenter((current) => centers.find((center) => center.id === current?.id) || centers[0]);
  }, [centers]);

  const locate = () => {
    setLocationMessage(null);
    if (!window.isSecureContext || !navigator.geolocation) {
      setLocationMessage('Location is unavailable in this browser context. Choose a city below to narrow the centers on this page.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setOrigin({ lat: coords.latitude, lng: coords.longitude });
        setPage(1);
        setLocationMessage(null);
        setLocating(false);
      },
      (positionError) => {
        setLocationMessage(positionError.code === positionError.PERMISSION_DENIED
          ? 'Location is off. Showing all centers. Choose a city below or try again.'
          : 'We could not get your location. Showing all centers; choose a city below or try again.');
        setOrigin(null);
        setPage(1);
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 },
    );
  };

  return (
    <Screen>
      <PageHeader title="Partner centers" subtitle="Find a nearby IELTS mock test center and reserve a seat." overline="Practice in person" />
      <div className="space-y-6">
        <section aria-label="Center map" className="space-y-3">
          {selectedCenter ? <CenterMap center={selectedCenter} /> : loading ? <Skeleton className="h-[220px] w-full rounded-card" /> : null}
          {selectedCenter ? <p className="text-xs text-muted" aria-live="polite">Map: {selectedCenter.name}{origin && selectedCenter.distanceKm != null ? ` · nearest at ${selectedCenter.distanceKm.toFixed(1)} km` : ''}</p> : null}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" onClick={locate} loading={locating}>Use my location</Button>
            {origin ? <span className="text-sm text-muted" role="status">Centers are sorted by distance.</span> : null}
          </div>
          {locationMessage ? <p className="text-sm text-muted" role="status">{locationMessage}</p> : null}
        </section>

        <CenterList
          centers={centers}
          loading={loading}
          error={error}
          page={page}
          totalPages={totalPages}
          selectedCenterId={selectedCenter?.id || null}
          onSelectCenter={setSelectedCenter}
          onPageChange={setPage}
          onRetry={() => void loadCenters()}
        />
      </div>
    </Screen>
  );
}

export function CenterDetailScreen() {
  const { id = '' } = useParams();
  const navigate = useNavigate();

  return (
    <Screen>
      <PageHeader title="Center details" subtitle="Reviews, live seats and booking information." overline="Partner center" back={() => navigate(-1)} />
      {id ? <CenterDetail centerId={id} /> : <ErrorState message="This center could not be found." />}
    </Screen>
  );
}
