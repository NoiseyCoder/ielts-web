import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Avatar, Badge, Button, Card, DatePicker, EmptyState, ErrorState, Field, Input, Select, Skeleton, StarRating, Textarea } from '../components/design';
import { PageHeader, Screen } from '../components/app/AppShell';
import { UploadVault } from '../features/profile/UploadVault';
import { api } from '../lib/api';
import { formatDate } from '../lib/format';
import { getSocket } from '../lib/socket';
import { useSession } from '../lib/session';
import type { Booking, MeCounts, RatingSummary, UploadItem, User } from '../lib/types';

interface ProfileDraft {
  displayName: string;
  bio: string;
  city: string;
  targetBand: string;
  examDate: string | null;
  email: string;
  phone: string;
}

const emptyDraft: ProfileDraft = { displayName: '', bio: '', city: '', targetBand: '7', examDate: null, email: '', phone: '' };

export function ProfileScreen() {
  const navigate = useNavigate();
  const { user, session, logout, patchUser } = useSession();
  const [draft, setDraft] = useState(emptyDraft);
  const [counts, setCounts] = useState<MeCounts | null>(null);
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [rating, setRating] = useState<RatingSummary | null>(null);
  const [stars, setStars] = useState(0);
  const [review, setReview] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [ratingError, setRatingError] = useState('');
  const [savingRating, setSavingRating] = useState(false);
  const [logoutError, setLogoutError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [profileData, uploadData, bookingData, ratingData] = await Promise.all([
        api.get<{ user: User; counts: MeCounts }>('/api/users/me'),
        api.get<{ items: UploadItem[] }>('/api/uploads/me?page=1'),
        api.get<{ items: Booking[] }>('/api/bookings/me'),
        api.get<RatingSummary>('/api/ratings/app/ielts-prep-bd'),
      ]);
      setCounts(profileData.counts);
      setUploads(uploadData.items);
      setBookings(bookingData.items);
      setRating(ratingData);
      setStars(ratingData.mine?.stars ?? 0);
      setReview(ratingData.mine?.review ?? '');
      setDraft({
        displayName: profileData.user.displayName,
        bio: profileData.user.bio || '',
        city: profileData.user.city || '',
        targetBand: String(profileData.user.targetBand),
        examDate: profileData.user.examDate,
        email: profileData.user.email || '',
        phone: profileData.user.phone || '',
      });
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Profile details could not be loaded. Try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!user) return;
    const socket = getSocket();
    const onRating = (payload: { targetType: string; average: number; count: number }) => {
      if (payload.targetType !== 'app') return;
      setRating((current) => current
        ? { ...current, average: payload.average, count: payload.count }
        : current);
    };
    socket.on('rating:updated', onRating);
    return () => { socket.off('rating:updated', onRating); };
  }, [user]);

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setSaveError('');
    try {
      await patchUser({
        displayName: draft.displayName.trim(),
        bio: draft.bio.trim(),
        city: draft.city.trim(),
        targetBand: Number(draft.targetBand),
        examDate: draft.examDate,
        email: draft.email.trim(),
        phone: draft.phone.trim(),
      });
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Your profile could not be saved. Try again.');
    } finally {
      setSaving(false);
    }
  }

  async function saveRating(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!stars) {
      setRatingError('Choose a star rating before submitting.');
      return;
    }
    setSavingRating(true);
    setRatingError('');
    try {
      const summary = await api.post<RatingSummary>('/api/ratings', {
        targetType: 'app',
        targetId: 'ielts-prep-bd',
        stars,
        review: review.trim(),
      });
      setRating((current) => ({ ...current, ...summary }));
    } catch (error) {
      setRatingError(error instanceof Error ? error.message : 'Your rating could not be saved. Try again.');
    } finally {
      setSavingRating(false);
    }
  }

  async function useAsAvatar(url: string) {
    setSaveError('');
    try {
      await patchUser({ avatarUrl: url });
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Your avatar could not be updated.');
    }
  }

  async function signOut() {
    setLogoutError('');
    try {
      await logout();
    } catch (error) {
      setLogoutError(error instanceof Error ? error.message : 'Sign out could not be completed. Try again.');
    } finally {
      navigate('/auth/login');
    }
  }

  const expiry = session?.exp ? formatDate(new Date(session.exp * 1000).toISOString()) : '—';

  return (
    <Screen>
      <PageHeader title="Your profile" subtitle="Manage your details, uploads and account." />

      {loadError ? <ErrorState message={loadError} onRetry={() => void loadData()} /> : null}
      {loading ? (
        <div className="space-y-4" aria-label="Loading profile">
          <Skeleton className="h-36" /><Skeleton className="h-64" /><Skeleton className="h-48" />
        </div>
      ) : !loadError ? (
        <div className="space-y-5">
          {user ? (
            <Card>
              <div className="flex flex-wrap items-start gap-4">
                <div className="flex min-w-0 flex-1 items-center gap-4">
                  <Avatar name={user.displayName} src={user.avatarUrl} size="lg" className="h-16 w-16 shrink-0 text-base" />
                  <div className="min-w-0">
                    <h2 className="truncate text-[22px] leading-tight text-ink">{user.displayName}</h2>
                    <p className="mt-1 text-sm text-muted">@{user.username}</p>
                    <p className="mt-1 break-all text-sm text-ink">{user.email || 'No email added'}</p>
                    <p className="text-sm text-ink">{user.phone || 'No phone added'}</p>
                  </div>
                </div>
                <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:flex-col">
                  <Badge tone={user.emailVerified ? 'forest' : 'neutral'}>{user.emailVerified ? 'Email verified' : 'Email not verified'}</Badge>
                  <Badge tone={user.phoneVerified ? 'forest' : 'neutral'}>{user.phoneVerified ? 'Phone verified' : 'Phone not verified'}</Badge>
                </div>
              </div>
              {(!user.emailVerified || !user.phoneVerified) ? (
                <Link to="/auth/verify" className="mt-4 inline-flex min-h-11 items-center rounded-field bg-indigo px-4 text-sm font-semibold text-paper hover:bg-indigo/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo focus-visible:ring-offset-2">
                  Verify email or phone
                </Link>
              ) : null}
            </Card>
          ) : null}

          <Card>
            <h2 className="text-[22px] leading-tight text-ink">Profile details</h2>
            <form onSubmit={saveProfile} className="mt-4 space-y-4">
              <Field label="Display name" htmlFor="profile-display-name">
                <Input id="profile-display-name" autoComplete="name" maxLength={60} required value={draft.displayName} onChange={(event) => setDraft((current) => ({ ...current, displayName: event.target.value }))} />
              </Field>
              <Field label="Bio" htmlFor="profile-bio" hint="Up to 280 characters.">
                <Textarea id="profile-bio" maxLength={280} value={draft.bio} onChange={(event) => setDraft((current) => ({ ...current, bio: event.target.value }))} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="City" htmlFor="profile-city">
                  <Input id="profile-city" autoComplete="address-level2" maxLength={60} value={draft.city} onChange={(event) => setDraft((current) => ({ ...current, city: event.target.value }))} />
                </Field>
                <Field label="Target band" htmlFor="profile-target-band">
                  <Select id="profile-target-band" value={draft.targetBand} onChange={(event) => setDraft((current) => ({ ...current, targetBand: event.target.value }))}>
                    {Array.from({ length: 11 }, (_, index) => 4 + index * 0.5).map((band) => <option key={band} value={band}>{band.toFixed(1)}</option>)}
                  </Select>
                </Field>
              </div>
              <Field label="Exam date">
                <DatePicker value={draft.examDate} onChange={(examDate) => setDraft((current) => ({ ...current, examDate }))} ariaLabel="Choose your exam date" />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Email" htmlFor="profile-email" hint={user?.emailVerified ? 'Verified · changing it resets verification.' : 'Used for email verification and sign-in.'}>
                  <Input id="profile-email" type="email" autoComplete="email" value={draft.email} onChange={(event) => setDraft((current) => ({ ...current, email: event.target.value }))} placeholder="you@example.com" />
                </Field>
                <Field label="Phone" htmlFor="profile-phone" hint={user?.phoneVerified ? 'Verified · changing it resets verification.' : 'Use a Bangladeshi mobile number.'}>
                  <Input id="profile-phone" type="tel" autoComplete="tel" value={draft.phone} onChange={(event) => setDraft((current) => ({ ...current, phone: event.target.value }))} placeholder="+8801XXXXXXXXX" />
                </Field>
              </div>
              {saveError ? <p className="text-sm text-danger" role="alert">{saveError}</p> : null}
              <Button type="submit" loading={saving}>Save profile</Button>
            </form>
          </Card>

          <UploadVault
            items={uploads}
            onUploaded={(item) => {
              setUploads((current) => [item, ...current]);
              setCounts((current) => current ? { ...current, uploads: current.uploads + 1 } : current);
            }}
            onUseAvatar={(url) => void useAsAvatar(url)}
          />

          <Card>
            <h2 className="text-[22px] leading-tight text-ink">Your activity</h2>
            <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
              {([
                ['Posts', counts?.posts], ['Comments', counts?.comments], ['Uploads', counts?.uploads], ['Attempts', counts?.attempts], ['Bookings', counts?.bookings],
              ] as const).map(([label, count]) => (
                <div key={label} className="rounded-xl border border-rule bg-bone px-3 py-3">
                  <dt className="text-xs font-medium text-muted">{label}</dt>
                  <dd className="mt-1 text-xl font-semibold tabular text-ink">{count ?? '—'}</dd>
                </div>
              ))}
            </dl>
          </Card>

          <Card>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-[22px] leading-tight text-ink">Your bookings</h2>
              <span className="text-sm text-muted">{bookings.length}</span>
            </div>
            {bookings.length ? (
              <ul className="mt-4 divide-y divide-rule">
                {bookings.map((booking) => (
                  <li key={booking.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div>
                      <h3 className="text-sm font-semibold text-ink">{booking.centerName}</h3>
                      <p className="mt-1 text-xs text-muted">{formatDate(booking.date)} · {booking.timeSlot} · {booking.testType}</p>
                    </div>
                    <Badge tone={booking.status === 'CONFIRMED' ? 'forest' : 'neutral'}>{booking.status.toLowerCase()}</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No bookings yet" description="Your upcoming mock tests and sessions will appear here." />
            )}
          </Card>

          <Card>
            <h2 className="text-[22px] leading-tight text-ink">App rating</h2>
            <p className="mt-1 text-sm text-muted">Rate your experience with IELTS Prep BD.</p>
            <form onSubmit={saveRating} className="mt-4 space-y-4">
              <StarRating value={stars} onChange={setStars} label="Your app rating" />
              <Field label="Review" htmlFor="app-review" hint={`${review.length}/500 characters`}>
                <Textarea id="app-review" maxLength={500} value={review} onChange={(event) => setReview(event.target.value)} placeholder="What has been useful for your IELTS preparation?" />
              </Field>
              {ratingError ? <p className="text-sm text-danger" role="alert">{ratingError}</p> : null}
              <div className="flex items-center gap-3">
                <Button type="submit" loading={savingRating}>Submit rating</Button>
                {rating ? <span className="text-sm text-muted">Average {rating.average.toFixed(1)} from {rating.count} ratings</span> : null}
              </div>
            </form>
          </Card>

          <Card>
            <h2 className="text-[22px] leading-tight text-ink">This session</h2>
            <dl className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-semibold text-muted">Expires</dt>
                <dd className="mt-1 text-sm text-ink">{expiry}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-semibold text-muted">Session ID (jti)</dt>
                <dd className="mt-1 break-all text-sm text-ink">{session?.jti || '—'}</dd>
              </div>
            </dl>
            {logoutError ? <p className="mt-3 text-sm text-danger" role="alert">{logoutError}</p> : null}
            <Button variant="danger" className="mt-4" onClick={() => void signOut()}>Sign out</Button>
          </Card>
        </div>
      ) : null}
    </Screen>
  );
}
