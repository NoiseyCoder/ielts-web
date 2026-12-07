import { ExternalLink, MapPin } from 'lucide-react';
import { Card } from '../../components/design';
import type { Center } from '../../lib/types';

export function CenterMap({ center }: { center: Center }) {
  const query = `${center.lat},${center.lng}`;
  const embedUrl = `https://www.google.com/maps?q=${query}&z=13&output=embed`;
  const mapsUrl = `https://www.google.com/maps?q=${query}`;

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return <MapFallback center={center} mapsUrl={mapsUrl} />;
  }

  return (
    <div className="overflow-hidden rounded-card border border-rule bg-paper">
      <iframe
        src={embedUrl}
        title={`Map showing ${center.name}`}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        onError={(event) => {
          event.currentTarget.hidden = true;
          event.currentTarget.nextElementSibling?.removeAttribute('hidden');
        }}
        className="h-[220px] w-full border-0"
      />
      <div hidden>
        <MapFallback center={center} mapsUrl={mapsUrl} />
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-rule px-4 py-3">
        <p className="min-w-0 text-sm leading-5 text-muted">{center.address}, {center.city}</p>
        <a className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-sm font-semibold text-indigo" href={mapsUrl} target="_blank" rel="noreferrer">
          Open in Maps <ExternalLink className="h-4 w-4" aria-hidden />
        </a>
      </div>
    </div>
  );
}

function MapFallback({ center, mapsUrl }: { center: Center; mapsUrl: string }) {
  return (
    <Card className="flex h-[220px] flex-col items-center justify-center text-center">
      <MapPin className="mb-2 h-6 w-6 text-muted" aria-hidden />
      <p className="font-semibold text-ink">{center.name}</p>
      <p className="mt-1 text-sm text-muted">{center.address}, {center.city}</p>
      <a className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-indigo" href={mapsUrl} target="_blank" rel="noreferrer">
        Open in Maps <ExternalLink className="h-4 w-4" aria-hidden />
      </a>
    </Card>
  );
}
