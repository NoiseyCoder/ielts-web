import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Avatar, Badge, Button, Card, DatePicker, EmptyState, ErrorState, Field, InlineError, Skeleton, StarRating, Textarea, Select } from '../../components/design';
import { ApiError, api } from '../../lib/api';
import { formatBdt, formatDate, relativeTime } from '../../lib/format';
import { getSocket } from '../../lib/socket';
import { useSession } from '../../lib/session';
import type { Booking, Center, RatingReview, RatingSummary } from '../../lib/types';
import { CenterMap } from './CenterMap';

interface CenterDetailPayload {
  center: Center;
  reviews: RatingReview[];
}

interface RatingPayload extends RatingSummary {
  reviews: RatingReview[];
}

interface BookingPayload {
  booking: Booking;
}

function tomorrow() {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + 1);
  return date;
}

function tomorrowISO() {
  const date = tomorrow();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}

export function CenterDetail({ centerId }: { centerId: string }) {
  const { user } = useSession();
  const [center, setCenter] = useState<Center | null>(null);
  const [summary, setSummary] = useState<RatingPayload | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [liveConnected, setLiveConnected] = useState(false);
  const [ratingSaving, setRatingSaving] = useState(false);
  const [ratingError, setRatingError] = useState<string | null>(null);
  const [stars, setStars] = useState(0);
  const [review, setReview] = useState('');
  const [date, setDate] = useState('');
  const [timeSlot, setTimeSlot] = useState('');
  const [testType, setTestType] = useState('Academic Mock');
  const [notes, setNotes] = useState('');
  const [bookingSaving, setBookingSaving] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookingMessage, setBookingMessage] = useState<string | null>(null);

  const loadCenter = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [detail, ratings] = await Promise.all([
        api.get<CenterDetailPayload>(`/api/centers/${centerId}`),
        api.get<RatingPayload>(`/api/ratings/center/${centerId}`),
      ]);
      setCenter({ ...detail.center, ratingAverage: ratings.average, ratingCount: ratings.count });
      setSummary({ ...ratings, reviews: ratings.reviews || detail.reviews || [] });
      setStars(ratings.mine?.stars || 0);
      setReview(ratings.mine?.review || '');
      if (user) {
        try {
          const result = await api.get<{ items: Booking[] }>('/api/bookings/me');
          setBookings(result.items);
        } catch {
          setBookings([]);
        }
      } else {
        setBookings([]);
      }
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, [centerId, user]);

  useEffect(() => {
    void loadCenter();
  }, [loadCenter]);

  useEffect(() => {
    const socket = getSocket();
    const onConnect = () => setLiveConnected(true);
    const onDisconnect = () => setLiveConnected(false);
    const onBookingCreated = (payload: { centerId: string; seats: number }) => {
      if (payload.centerId === centerId) {
        setCenter((current) => current ? { ...current, seats: payload.seats } : current);
      }
    };
    const onRatingUpdated = (payload: { targetType: string; targetId: string; average: number; count: number }) => {
      if (payload.targetType === 'center' && payload.targetId === centerId) {
        setCenter((current) => current ? { ...current, ratingAverage: payload.average, ratingCount: payload.count } : current);
        setSummary((current) => current ? { ...current, average: payload.average, count: payload.count } : current);
      }
    };

    setLiveConnected(socket.connected);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('booking:created', onBookingCreated);
    socket.on('rating:updated', onRatingUpdated);
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('booking:created', onBookingCreated);
      socket.off('rating:updated', onRatingUpdated);
    };
  }, [centerId]);

  const activeBooking = useMemo(
    () => bookings.find((booking) => booking.centerId === centerId && booking.status === 'CONFIRMED'),
    [bookings, centerId],
  );
  const latestBooking = useMemo(
    () => bookings.find((booking) => booking.centerId === centerId),
    [bookings, centerId],
  );

  const sendRating = async (value: number, reviewText: string) => {
    if (!user || !center) return;
    setRatingSaving(true);
    setRatingError(null);
    try {
      const result = await api.post<RatingSummary>('/api/ratings', {
        targetType: 'center',
        targetId: center.id,
        stars: value,
        review: reviewText,
      });
      setStars(value);
      setSummary((current) => ({
        average: result.average,
        count: result.count,
        mine: result.mine,
        reviews: current?.reviews || [],
      }));
      setCenter((current) => current ? { ...current, ratingAverage: result.average, ratingCount: result.count } : current);
      if (reviewText.trim()) {
        const ownReview: RatingReview = {
          stars: value,
          review: reviewText.trim(),
          createdAt: new Date().toISOString(),
          author: { username: user.username, displayName: user.displayName, avatarUrl: user.avatarUrl },
        };
        setSummary((current) => current ? {
          ...current,
          reviews: [ownReview, ...(current.reviews || []).filter((item) => item.author.username !== user.username)],
        } : current);
      }
    } catch (error) {
      setRatingError(error instanceof Error ? error.message : 'Your rating could not be saved. Try again.');
    } finally {
      setRatingSaving(false);
    }
  };

  const updateStars = (value: number) => {
    setStars(value);
    void sendRating(value, review);
  };

  const submitReview = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (stars < 1) {
      setRatingError('Choose a star rating before submitting your review.');
      return;
    }
    void sendRating(stars, review);
  };

  const submitBooking = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!center) return;
    setBookingError(null);
    setBookingMessage(null);
    if (!user) {
      setBookingError('Sign in to reserve a seat.');
      return;
    }
    if (!date || date < tomorrowISO()) {
      setBookingError('Choose a future date.');
      return;
    }
    if (!timeSlot) {
      setBookingError('Choose a time slot.');
      return;
    }
    if (center.seats <= 0) {
      setBookingError('No seats left for this center.');
      return;
    }

    setBookingSaving(true);
    try {
      const result = await api.post<BookingPayload>(`/api/centers/${center.id}/bookings`, { date, timeSlot, testType, notes });
      setBookings((current) => [result.booking, ...current.filter((item) => item.id !== result.booking.id)]);
      setBookingMessage('Your seat is reserved.');
      setBookingError(null);
    } catch (error) {
      if (error instanceof ApiError && (error.status === 409 || error.code === 'NO_SEATS')) {
        setBookingError('No seats left for that slot. The seat count has been refreshed.');
        setCenter((current) => current ? { ...current, seats: Math.max(0, current.seats - 1) } : current);
        try {
          const detail = await api.get<CenterDetailPayload>(`/api/centers/${center.id}`);
          setCenter((current) => current ? { ...current, seats: detail.center.seats } : current);
        } catch {
          // Keep the conservative local count if the refresh is unavailable.
        }
      } else {
        setBookingError(error instanceof Error ? error.message : 'Your booking could not be saved. Try again.');
      }
    } finally {
      setBookingSaving(false);
    }
  };

  const cancelBooking = async (booking: Booking) => {
    setBookingError(null);
    setBookingMessage(null);
    try {
      const result = await api.del<BookingPayload>(`/api/bookings/${booking.id}`);
      setBookings((current) => current.map((item) => item.id === booking.id ? result.booking : item));
      setBookingMessage('Your booking has been cancelled.');
    } catch (error) {
      setBookingError(error instanceof Error ? error.message : 'The booking could not be cancelled. Try again.');
    }
  };

  if (loading) {
    return <div className="space-y-4" aria-label="Loading center details"><Skeleton className="h-9 w-2/3" /><Skeleton className="h-[220px] w-full rounded-card" /><Skeleton className="h-48 w-full rounded-card" /></div>;
  }
  if (loadError || !center || !summary) return <ErrorState message={loadError || 'This center could not be found.'} onRetry={() => void loadCenter()} />;

  const reviewItems = summary.reviews || [];
  const minDate = tomorrow();

  return (
    <div className="space-y-6">
      <section className="space-y-3" aria-label="Center information">
        <h2 className="font-display text-[28px] leading-tight text-ink">{center.name}</h2>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-[28px] leading-tight text-ink">{center.name}</h1>
            <p className="mt-1 text-sm font-semibold text-muted">{center.city}</p>
            <p className="mt-0.5 text-sm text-muted">{center.address}</p>
          </div>
          <Badge tone={center.seats > 0 ? 'forest' : 'marigold'}>{center.seats > 0 ? `${center.seats} seats left` : 'Full'}</Badge>
        </div>
        {center.description ? <p className="max-w-3xl text-sm leading-6 text-muted">{center.description}</p> : null}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-2" aria-live="polite">
            <StarRating value={summary.average} readOnly size="sm" label={`${center.name} rating`} />
            <span className="text-sm font-semibold tabular text-ink">{summary.average.toFixed(1)} / 5</span>
            <span className="text-sm text-muted">({summary.count})</span>
          </div>
          <span className="text-sm font-semibold tabular text-ink">{formatBdt(center.priceBdt)} per sitting</span>
        </div>
        <CenterMap center={center} />
        {!liveConnected ? <p className="text-xs text-muted" role="status">Live updates paused. Showing the last known seat count.</p> : null}
      </section>

      <section aria-labelledby="center-rating-title" className="space-y-4">
        <div>
          <h2 id="center-rating-title" className="font-display text-[24px] leading-tight text-ink">Candidate reviews</h2>
          <p className="mt-1 text-sm text-muted">Share how the mock test felt at this center.</p>
        </div>
        <Card>
          {user ? (
            <form onSubmit={submitReview} className="space-y-4">
              <Field label="Your star rating">
                <StarRating value={stars} onChange={updateStars} label="Your center rating" />
              </Field>
              <Field label="Your review" hint={`${review.length}/500 characters`}>
                <Textarea value={review} onChange={(event) => setReview(event.target.value)} maxLength={500} rows={3} placeholder="What should another candidate know?" />
              </Field>
              {ratingError ? <InlineError>{ratingError}</InlineError> : null}
              <Button type="submit" loading={ratingSaving} disabled={stars < 1}>Save review</Button>
            </form>
          ) : (
            <p className="text-sm text-muted"><Link className="font-semibold text-indigo" to={`/auth/login?next=${encodeURIComponent(`/centers/${center.id}`)}`}>Sign in</Link> to rate this center.</p>
          )}
        </Card>

        {reviewItems.length ? (
          <div className="space-y-3">
            {reviewItems.map((item, index) => (
              <Card key={`${item.author.username}-${item.createdAt}-${index}`} className="flex gap-3">
                <Avatar name={item.author.displayName} src={item.author.avatarUrl} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-ink">{item.author.displayName}</p>
                    <time className="text-xs text-muted" dateTime={item.createdAt}>{relativeTime(item.createdAt) || formatDate(item.createdAt)}</time>
                  </div>
                  <StarRating value={item.stars} readOnly size="sm" label={`${item.author.displayName} rating`} />
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-muted">{item.review}</p>
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <EmptyState title="No reviews yet." description="Be the first to describe the mock test here." />
        )}
      </section>

      <section aria-labelledby="booking-title" className="space-y-3">
        <div>
          <h2 id="booking-title" className="font-display text-[24px] leading-tight text-ink">Reserve a seat</h2>
          <p className="mt-1 text-sm text-muted">{formatBdt(center.priceBdt)} per sitting · seats are limited.</p>
        </div>
        <Card>
          {activeBooking ? (
            <div className="space-y-4" role="status">
              <div>
                <Badge tone="forest">Booking confirmed</Badge>
                <h3 className="mt-3 text-lg font-semibold text-ink">Your seat at {center.name}</h3>
                <p className="mt-1 text-sm text-muted">Reference: <span className="font-semibold tabular text-ink">{activeBooking.id}</span></p>
              </div>
              <div className="grid gap-2 text-sm text-muted sm:grid-cols-2">
                <p>{formatDate(activeBooking.date)} · {activeBooking.timeSlot}</p>
                <p>{activeBooking.testType}</p>
              </div>
              {bookingMessage ? <p className="text-sm text-forest">{bookingMessage}</p> : null}
              <Button type="button" variant="ghost" onClick={() => void cancelBooking(activeBooking)}>Cancel booking</Button>
            </div>
          ) : (
            <form onSubmit={submitBooking} className="space-y-4">
              {latestBooking?.status === 'CANCELLED' ? <p className="text-sm text-muted" role="status">Your previous booking was cancelled. You can reserve another seat.</p> : null}
              <div className="rounded-2xl border border-rule bg-bone px-4 py-3">
                <p className="text-[13px] font-semibold text-ink">Booking as {user?.displayName || 'a guest'}</p>
                <p className="mt-1 text-sm text-muted">{user?.phone || 'Sign in and add a phone number to your profile.'}</p>
              </div>
              <Field label="Test date" hint="Seats are held for the chosen date only.">
                <DatePicker value={date || null} onChange={(value) => { setDate(value); setBookingError(null); }} disabledBefore={minDate} ariaLabel="Test date" />
              </Field>
              <Field label="Time slot" htmlFor="center-time-slot">
                <Select id="center-time-slot" value={timeSlot} onChange={(event) => setTimeSlot(event.target.value)}>
                  <option value="">Choose a time slot</option>
                  <option value="Morning">Morning</option>
                  <option value="Afternoon">Afternoon</option>
                  <option value="Evening">Evening</option>
                </Select>
              </Field>
              <Field label="Test type" htmlFor="center-test-type">
                <Select id="center-test-type" value={testType} onChange={(event) => setTestType(event.target.value)}>
                  <option value="Academic Mock">Academic Mock</option>
                  <option value="General Mock">General Mock</option>
                  <option value="Speaking Session">Speaking Session</option>
                  <option value="Writing Clinic">Writing Clinic</option>
                </Select>
              </Field>
              <Field label="Notes (optional)" hint={`${notes.length}/200 characters`} htmlFor="center-booking-notes">
                <Textarea id="center-booking-notes" value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={200} rows={3} placeholder="Anything the center should know?" />
              </Field>
              {bookingError ? <InlineError>{bookingError}</InlineError> : null}
              {bookingMessage ? <p className="text-sm text-forest" role="status">{bookingMessage}</p> : null}
              {!user ? <p className="text-sm text-muted"><Link className="font-semibold text-indigo" to={`/auth/login?next=${encodeURIComponent(`/centers/${center.id}`)}`}>Sign in</Link> to book a seat.</p> : null}
              {center.seats <= 0 ? <p className="text-sm font-semibold text-muted">No seats left for this center.</p> : null}
              <Button type="submit" loading={bookingSaving} disabled={center.seats <= 0 || !user} full>Confirm booking</Button>
            </form>
          )}
        </Card>
      </section>
    </div>
  );
}
