import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowUp, ImagePlus, MessageCircle, X } from 'lucide-react';
import { PageHeader, Screen } from '../components/app/AppShell';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  Input,
  Pagination,
  Paper,
  Select,
  SkeletonCard,
  StarRating,
  Textarea,
  toast,
} from '../components/design';
import { PostCard, PostReaction } from '../features/community/CommunityParts';
import { mergeComment, normalizeReplyParent, prependPost, type ThreadComment } from '../features/community/community-utils';
import { ApiError, api } from '../lib/api';
import { relativeTime } from '../lib/format';
import { usePageReveal } from '../lib/gsap';
import { useSession } from '../lib/session';
import { getSocket } from '../lib/socket';
import type { Comment, Paginated, Post, RatingReview, RatingSummary } from '../lib/types';

const categories = [
  { value: 'all', label: 'All categories' },
  { value: 'general', label: 'General' },
  { value: 'reading', label: 'Reading' },
  { value: 'listening', label: 'Listening' },
  { value: 'writing', label: 'Writing' },
  { value: 'speaking', label: 'Speaking' },
  { value: 'resources', label: 'Resources' },
];
const skills = [
  { value: 'all', label: 'All skills' },
  { value: 'general', label: 'General' },
  { value: 'reading', label: 'Reading' },
  { value: 'listening', label: 'Listening' },
  { value: 'writing', label: 'Writing' },
  { value: 'speaking', label: 'Speaking' },
];
const pageSize = 6;

function apiMessage(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback;
}

function FeedSkeleton() {
  return (
    <div className="space-y-3" aria-label="Loading posts" aria-live="polite">
      {[0, 1, 2].map((item) => <SkeletonCard key={item} lines={2} />)}
    </div>
  );
}

function Composer({ onCreated, online }: { onCreated: (post: Post) => void; online: boolean }) {
  const { user } = useSession();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState('general');
  const [skill, setSkill] = useState('general');
  const [visibility, setVisibility] = useState('public');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const titleId = 'community-post-title';
  const bodyId = 'community-post-body';
  const categoryId = 'community-post-category';
  const skillId = 'community-post-skill';
  const visibilityId = 'community-post-visibility';

  useEffect(() => {
    if (!file) {
      setPreview('');
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const chooseFile = (next: File | undefined) => {
    if (!next) return;
    if (!next.type.startsWith('image/')) {
      toast.error('Choose an image file.');
      return;
    }
    if (next.size > 8 * 1024 * 1024) {
      toast.error('Choose an image smaller than 8 MB.');
      return;
    }
    setFile(next);
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) {
      toast.error('Sign in to share a post.');
      return;
    }
    if (!online) {
      toast.error('Connect to the internet before sharing a post.');
      return;
    }
    if (title.trim().length < 4) {
      toast.error('Give the post a title of at least 4 characters.');
      return;
    }
    if (!body.trim()) {
      toast.error('Write something before sharing.');
      return;
    }
    setSubmitting(true);
    try {
      let coverUrl: string | undefined;
      if (file) {
        const { upload } = await api.upload<{ upload: { id: string; url: string; provider: string } }>(file);
        coverUrl = upload.url;
      }
      const result = await api.post<{ post: Post }>('/api/posts', {
        title: title.trim(),
        body: body.trim(),
        category,
        skill,
        visibility,
        ...(coverUrl ? { coverUrl } : {}),
      });
      setTitle('');
      setBody('');
      setCategory('general');
      setSkill('general');
      setVisibility('public');
      setFile(null);
      onCreated(result.post);
      toast.success('Your post has been shared.');
    } catch (error) {
      toast.error(apiMessage(error, 'Your post could not be shared. Try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card data-reveal>
      <div className="mb-4">
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">Community</p>
        <h2 className="mt-1 text-[20px] font-semibold text-ink">Share an update</h2>
        <p className="mt-1 text-sm text-muted">Ask a question, share a resource, or mark a small win.</p>
      </div>
      {!user ? (
        <p className="mb-4 rounded-xl bg-bone px-3 py-2 text-sm text-muted">
          <Link to="/auth/login?next=%2Fcommunity" className="font-semibold text-indigo underline underline-offset-2">Sign in</Link> to publish a post or attach an image.
        </p>
      ) : !online ? (
        <p className="mb-4 rounded-xl bg-bone px-3 py-2 text-sm text-muted" role="status">You are offline. Draft your update and share it when you reconnect.</p>
      ) : null}
      <form className="space-y-4" onSubmit={(event) => void submit(event)}>
        <Field label="Title" htmlFor={titleId} required>
          <Input id={titleId} value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} placeholder="What would you like to share?" required />
        </Field>
        <Field label="Your update" htmlFor={bodyId} required hint="Keep it useful and specific for other learners.">
          <Textarea id={bodyId} value={body} onChange={(event) => setBody(event.target.value)} maxLength={5000} rows={4} placeholder="Write your question or update…" required />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category" htmlFor={categoryId}>
            <Select id={categoryId} value={category} onChange={(event) => setCategory(event.target.value)}>
              {categories.slice(1).map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </Select>
          </Field>
          <Field label="Skill" htmlFor={skillId}>
            <Select id={skillId} value={skill} onChange={(event) => setSkill(event.target.value)}>
              {skills.slice(1).map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="Visibility" htmlFor={visibilityId} hint="Public posts appear in the community feed.">
          <Select id={visibilityId} value={visibility} onChange={(event) => setVisibility(event.target.value)}>
            <option value="public">Public</option>
          </Select>
        </Field>
        {preview ? (
          <div className="relative max-w-sm overflow-hidden rounded-card border border-rule bg-bone">
            <img src={preview} alt="Selected post cover preview" className="aspect-[16/9] w-full object-cover" />
            <button type="button" onClick={() => setFile(null)} aria-label="Remove cover image" className="absolute right-2 top-2 inline-flex h-11 w-11 items-center justify-center rounded-full border border-rule bg-paper text-ink shadow-sm">
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <label htmlFor="community-cover-upload" className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-field border border-rule bg-paper px-3.5 text-sm font-semibold text-ink hover:bg-bone">
              <ImagePlus className="h-4 w-4" aria-hidden />
              Add image
            </label>
            <input id="community-cover-upload" className="sr-only" type="file" accept="image/*" disabled={!user || !online || submitting} onChange={(event) => chooseFile(event.target.files?.[0])} />
            <span className="ml-2 text-xs text-muted">Optional · up to 8 MB</span>
          </div>
          <Button type="submit" loading={submitting} disabled={!user || !online} leading={<ArrowUp className="h-4 w-4" aria-hidden />}>
            Share post
          </Button>
        </div>
      </form>
    </Card>
  );
}

export function CommunityScreen() {
  const { user } = useSession();
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const category = searchParams.get('category') || 'all';
  const skill = searchParams.get('skill') || 'all';
  const q = searchParams.get('q') || '';
  const [feed, setFeed] = useState<Paginated<Post> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [online, setOnline] = useState(typeof navigator === 'undefined' || navigator.onLine);
  const revealRef = usePageReveal<HTMLDivElement>([feed?.items.length, loading]);

  const query = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize), category, skill });
    if (q) params.set('q', q);
    return params.toString();
  }, [page, category, skill, q]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await api.get<Paginated<Post>>(`/api/posts?${query}`);
      setFeed(result);
      if (result.totalPages > 0 && page > result.totalPages) {
        setSearchParams((current) => {
          const next = new URLSearchParams(current);
          next.set('page', String(result.totalPages));
          return next;
        }, { replace: true });
      }
    } catch (failure) {
      setError(apiMessage(failure, 'Posts could not load. Check your connection and try again.'));
    } finally {
      setLoading(false);
    }
  }, [query, page, setSearchParams]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api.get<Paginated<Post>>(`/api/posts?${query}`).then((result) => {
      if (!active) return;
      setFeed(result);
      if (result.totalPages > 0 && page > result.totalPages) {
        setSearchParams((current) => {
          const next = new URLSearchParams(current);
          next.set('page', String(result.totalPages));
          return next;
        }, { replace: true });
      }
    }).catch((failure: unknown) => {
      if (active) setError(apiMessage(failure, 'Posts could not load. Check your connection and try again.'));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [query, page, setSearchParams]);

  useEffect(() => {
    const onlineChange = () => setOnline(navigator.onLine);
    window.addEventListener('online', onlineChange);
    window.addEventListener('offline', onlineChange);
    return () => {
      window.removeEventListener('online', onlineChange);
      window.removeEventListener('offline', onlineChange);
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    const socket = getSocket();
    const onPostCreated = ({ post }: { post: Post }) => {
      if (post.visibility !== 'public') return;
      if (category !== 'all' && post.category !== category) return;
      if (skill !== 'all' && post.skill !== skill) return;
      if (q && !`${post.title} ${post.body}`.toLocaleLowerCase().includes(q.toLocaleLowerCase())) return;
      if (page !== 1) {
        toast('A new post is available on page 1.');
        return;
      }
      setFeed((current) => current ? prependPost(current, post, pageSize) : current);
    };
    const onReactionUpdated = ({ targetType, targetId, likes, dislikes }: {
      targetType: string; targetId: string; likes: number; dislikes: number;
    }) => {
      if (targetType !== 'post') return;
      updatePost(targetId, { likeCount: likes, dislikeCount: dislikes });
    };
    const onRatingUpdated = ({ targetType, targetId, average, count }: {
      targetType: string; targetId: string; average: number; count: number;
    }) => {
      if (targetType !== 'post') return;
      updatePost(targetId, { ratingAverage: average, ratingCount: count });
    };
    const onCommentCreated = ({ postId }: { postId: string }) => {
      setFeed((current) => current ? {
        ...current,
        items: current.items.map((post) => post.id === postId
          ? { ...post, commentCount: post.commentCount + 1 }
          : post),
      } : current);
    };
    socket.on('post:created', onPostCreated);
    socket.on('reaction:updated', onReactionUpdated);
    socket.on('rating:updated', onRatingUpdated);
    socket.on('comment:created', onCommentCreated);
    return () => {
      socket.off('post:created', onPostCreated);
      socket.off('reaction:updated', onReactionUpdated);
      socket.off('rating:updated', onRatingUpdated);
      socket.off('comment:created', onCommentCreated);
    };
  }, [user, page, category, skill, q]);

  const changeFilter = (key: 'category' | 'skill', value: string) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (value === 'all') next.delete(key);
      else next.set(key, value);
      next.delete('page');
      return next;
    });
  };
  const changePage = (nextPage: number) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.set('page', String(nextPage));
      return next;
    });
  };
  const onCreated = (post: Post) => {
    if (post.visibility !== 'public') return;
    if (page === 1 && (category === 'all' || post.category === category) && (skill === 'all' || post.skill === skill) && (!q || `${post.title} ${post.body}`.toLocaleLowerCase().includes(q.toLocaleLowerCase()))) {
      setFeed((current) => current ? prependPost(current, post, pageSize) : current);
    }
  };
  const updatePost = (id: string, patch: Partial<Post>) => {
    setFeed((current) => current ? { ...current, items: current.items.map((post) => post.id === id ? { ...post, ...patch } : post) } : current);
  };

  return (
    <div ref={revealRef}>
      <Screen>
      <PageHeader title="Community" subtitle="Learn together, one useful question at a time." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-5">
          <Composer onCreated={onCreated} online={online} />
          <section aria-labelledby="community-feed-title">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="community-feed-title" className="text-[20px] font-semibold text-ink">Latest discussions</h2>
                <p className="mt-0.5 text-xs text-muted">Questions and notes from IELTS learners.</p>
              </div>
              <Field label="Category filter" htmlFor="community-filter-category" className="min-w-40">
                <Select id="community-filter-category" value={category} onChange={(event) => changeFilter('category', event.target.value)}>
                  {categories.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                </Select>
              </Field>
            </div>
            <Field label="Skill filter" htmlFor="community-filter-skill" className="mb-4 max-w-xs">
              <Select id="community-filter-skill" value={skill} onChange={(event) => changeFilter('skill', event.target.value)}>
                {skills.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </Select>
            </Field>
            {!online && feed ? <p className="mb-3 rounded-xl border border-rule bg-paper px-3 py-2 text-sm text-muted" role="status">You are offline. Showing the last loaded discussions.</p> : null}
            {error && !feed ? <ErrorState message={error} onRetry={() => void refresh()} /> : null}
            {error && feed ? <div className="mb-3"><ErrorState message={error} onRetry={() => void refresh()} /></div> : null}
            {loading && !feed ? <FeedSkeleton /> : null}
            {!loading && !error && feed?.items.length === 0 ? (
              <EmptyState title="No posts in this filter" description="Clear a filter, or write the first post for this topic." action={<Button variant="secondary" onClick={() => setSearchParams(new URLSearchParams())}>Clear filters</Button>} />
            ) : null}
            {feed?.items.length ? (
              <div className="space-y-3" aria-live="polite">
                {feed.items.map((post) => <PostCard key={post.id} post={post} onPostChange={(patch) => updatePost(post.id, patch)} />)}
              </div>
            ) : null}
            {feed && feed.totalPages > 1 ? <Pagination page={page} totalPages={feed.totalPages} onChange={changePage} className="mt-5" /> : null}
            {loading && feed ? <p className="mt-3 text-center text-xs text-muted" role="status">Updating discussions…</p> : null}
          </section>
        </div>
        <aside className="hidden lg:block">
          <Card data-reveal>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">A useful community</p>
            <h2 className="mt-2 text-[18px] font-semibold text-ink">Share what helps you learn.</h2>
            <p className="mt-2 text-sm leading-6 text-muted">Add context to your question, mention the IELTS skill, and keep feedback kind and specific.</p>
          </Card>
        </aside>
      </div>
      </Screen>
    </div>
  );
}

export function PostDetailScreen() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { user } = useSession();
  const [post, setPost] = useState<Post | null>(null);
  const [comments, setComments] = useState<ThreadComment[]>([]);
  const [rating, setRating] = useState<RatingSummary>({ average: 0, count: 0, mine: null, reviews: [] });
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [commentBody, setCommentBody] = useState('');
  const [replyParent, setReplyParent] = useState<string | null>(null);
  const [replyName, setReplyName] = useState('');
  const [sendingComment, setSendingComment] = useState(false);
  const [ratingDraft, setRatingDraft] = useState(0);
  const [reviewDraft, setReviewDraft] = useState('');
  const [savingRating, setSavingRating] = useState(false);
  const [online, setOnline] = useState(typeof navigator === 'undefined' || navigator.onLine);
  const [retryVersion, setRetryVersion] = useState(0);
  const commentsRef = useRef<ThreadComment[]>([]);
  const revealRef = usePageReveal<HTMLDivElement>([post?.id, comments.length]);
  const commentId = 'community-comment-body';
  const updateComments = (update: (current: ThreadComment[]) => ThreadComment[]) => {
    const next = update(commentsRef.current);
    commentsRef.current = next;
    setComments(next);
  };
  const reviewId = 'community-rating-review';

  useEffect(() => {
    const onlineChange = () => setOnline(navigator.onLine);
    window.addEventListener('online', onlineChange);
    window.addEventListener('offline', onlineChange);
    return () => {
      window.removeEventListener('online', onlineChange);
      window.removeEventListener('offline', onlineChange);
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setPost(null);
    commentsRef.current = [];
    setComments([]);
    Promise.all([
      api.get<{ post: Post }>(`/api/posts/${encodeURIComponent(id)}`),
      api.get<Paginated<Comment>>(`/api/posts/${encodeURIComponent(id)}/comments?page=1&pageSize=20`),
      api.get<RatingSummary>(`/api/ratings/post/${encodeURIComponent(id)}`),
    ]).then(([postResult, commentResult, ratingResult]) => {
      if (!active) return;
      setPost(postResult.post);
      const loadedComments = [...commentResult.items, ...commentsRef.current.filter((comment) => !commentResult.items.some((loaded) => loaded.id === comment.id))]
        .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
      commentsRef.current = loadedComments;
      setComments(loadedComments);
      setPage(commentResult.page);
      setTotalPages(commentResult.totalPages);
      setRating(ratingResult);
      setRatingDraft(ratingResult.mine?.stars || 0);
      setReviewDraft(ratingResult.mine?.review || '');
    }).catch((failure: unknown) => {
      if (active) setError(apiMessage(failure, 'This post could not load. Try again.'));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [id, retryVersion]);

  useEffect(() => {
    if (!user || !id) return;
    const socket = getSocket();
    const onCommentCreated = ({ postId, comment }: { postId: string; comment: Comment }) => {
      if (postId !== id) return;
      const known = commentsRef.current.some((item) => item.id === comment.id || (item.pending && item.author.id === comment.author.id && item.body === comment.body));
      updateComments((current) => mergeComment(current, comment));
      if (!known) setPost((currentPost) => currentPost ? { ...currentPost, commentCount: currentPost.commentCount + 1 } : currentPost);
    };
    const onReactionUpdated = (event: { targetType: string; targetId: string; likes: number; dislikes: number }) => {
      if (event.targetType !== 'post' || event.targetId !== id) return;
      setPost((current) => current ? { ...current, likeCount: event.likes, dislikeCount: event.dislikes } : current);
    };
    const onRatingUpdated = (event: { targetType: string; targetId: string; average: number; count: number }) => {
      if (event.targetType !== 'post' || event.targetId !== id) return;
      setRating((current) => ({ ...current, average: event.average, count: event.count }));
      setPost((current) => current ? { ...current, ratingAverage: event.average, ratingCount: event.count } : current);
    };
    socket.on('comment:created', onCommentCreated);
    socket.on('reaction:updated', onReactionUpdated);
    socket.on('rating:updated', onRatingUpdated);
    socket.emit('post:join', { postId: id });
    return () => {
      socket.emit('post:leave', { postId: id });
      socket.off('comment:created', onCommentCreated);
      socket.off('reaction:updated', onReactionUpdated);
      socket.off('rating:updated', onRatingUpdated);
    };
  }, [user, id]);

  const updatePost = (patch: Partial<Post>) => setPost((current) => current ? { ...current, ...patch } : current);

  const loadMoreComments = async () => {
    if (page >= totalPages) return;
    try {
      const nextPage = page + 1;
      const result = await api.get<Paginated<Comment>>(`/api/posts/${encodeURIComponent(id)}/comments?page=${nextPage}&pageSize=20`);
      updateComments((current) => {
        const known = new Set(current.map((comment) => comment.id));
        return [...current, ...result.items.filter((comment) => !known.has(comment.id))];
      });
      setPage(result.page);
      setTotalPages(result.totalPages);
    } catch (failure) {
      toast.error(apiMessage(failure, 'More comments could not load. Try again.'));
    }
  };

  const submitComment = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) {
      toast.error('Sign in to join the discussion.');
      return;
    }
    if (!online) {
      toast.error('Connect to the internet before commenting.');
      return;
    }
    const body = commentBody.trim();
    if (!body) return;
    const optimistic: ThreadComment = {
      id: `pending-${Date.now()}`,
      postId: id,
      parentId: replyParent,
      body,
      createdAt: new Date().toISOString(),
      author: { id: user.id, username: user.username, displayName: user.displayName, avatarUrl: user.avatarUrl },
      pending: true,
    };
    updateComments((current) => [...current, optimistic]);
    setPost((current) => current ? { ...current, commentCount: current.commentCount + 1 } : current);
    setCommentBody('');
    setSendingComment(true);
    try {
      const result = await api.post<{ comment: Comment }>(`/api/posts/${encodeURIComponent(id)}/comments`, {
        body,
        ...(replyParent ? { parentId: replyParent } : {}),
      });
      updateComments((current) => mergeComment(current, result.comment));
      setReplyParent(null);
      setReplyName('');
    } catch (failure) {
      const optimisticStillPending = commentsRef.current.some((comment) => comment.id === optimistic.id);
      updateComments((current) => current.filter((comment) => comment.id !== optimistic.id));
      if (optimisticStillPending) setPost((current) => current ? { ...current, commentCount: Math.max(0, current.commentCount - 1) } : current);
      setCommentBody(body);
      toast.error(apiMessage(failure, 'Your comment could not be sent. Try again.'));
    } finally {
      setSendingComment(false);
    }
  };

  const submitRating = async () => {
    if (!user) {
      toast.error('Sign in to rate this post.');
      return;
    }
    if (!online) {
      toast.error('Connect to the internet before rating this post.');
      return;
    }
    if (!ratingDraft) {
      toast.error('Choose a star rating first.');
      return;
    }
    setSavingRating(true);
    try {
      const result = await api.post<RatingSummary>('/api/ratings', {
        targetType: 'post',
        targetId: id,
        stars: ratingDraft,
        review: reviewDraft.trim(),
      });
      setRating((current) => ({
        ...current,
        ...result,
        reviews: reviewDraft.trim() ? [
          { stars: ratingDraft, review: reviewDraft.trim(), createdAt: new Date().toISOString(), author: { username: user.username, displayName: user.displayName, avatarUrl: user.avatarUrl } },
          ...(current.reviews || []).filter((item) => item.author.username !== user.username),
        ].slice(0, 12) : current.reviews || [],
      }));
      updatePost({ ratingAverage: result.average, ratingCount: result.count, myRating: result.mine?.stars || null });
      toast.success('Your rating has been saved.');
    } catch (failure) {
      toast.error(apiMessage(failure, 'Your rating could not be saved. Try again.'));
    } finally {
      setSavingRating(false);
    }
  };

  const commentTree = useMemo(() => {
    const roots = comments.filter((comment) => !comment.parentId);
    return roots.map((root) => ({ root, replies: comments.filter((comment) => comment.parentId === root.id) }));
  }, [comments]);

  if (loading && !post) {
    return <Screen><PageHeader title="Post" back={() => navigate('/community')} /><div className="space-y-4"><SkeletonCard lines={4} /><SkeletonCard lines={2} /></div></Screen>;
  }
  if (error && !post) {
    return <Screen><PageHeader title="Post" back={() => navigate('/community')} /><ErrorState message={error} onRetry={() => setRetryVersion((current) => current + 1)} /></Screen>;
  }
  if (!post) return <Screen><PageHeader title="Post" back={() => navigate('/community')} /><EmptyState title="Post not found" description="This discussion may have been removed." action={<Button onClick={() => navigate('/community')}>Back to community</Button>} /></Screen>;

  const renderComment = (comment: ThreadComment, isReply = false) => (
    <div key={comment.id} className={isReply ? 'ml-4 border-l border-rule pl-3 sm:ml-8 sm:pl-4' : ''} data-reveal>
      <div className="flex items-start gap-3">
        <Avatar name={comment.author.displayName} src={comment.author.avatarUrl} size="sm" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="text-[13px] font-semibold text-ink">{comment.author.displayName}</p>
            <span className="text-xs text-muted">{relativeTime(comment.createdAt)}{comment.pending ? ' · Sending' : ''}</span>
          </div>
          <p className="mt-1 whitespace-pre-line text-sm leading-6 text-ink">{comment.body}</p>
          <button
            type="button"
            onClick={() => { setReplyParent(normalizeReplyParent(comment)); setReplyName(comment.author.displayName); }}
            aria-label={`Reply to ${comment.author.displayName}`}
            className="mt-1 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-xs font-semibold text-muted hover:text-ink"
          >
            <MessageCircle className="h-3.5 w-3.5" aria-hidden /> Reply
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div ref={revealRef}>
    <Screen>
      <PageHeader title="Discussion" back={() => navigate(-1)} />
      {!online ? <p className="mb-4 rounded-xl border border-rule bg-paper px-3 py-2 text-sm text-muted" role="status">Offline: this discussion is read-only until you reconnect.</p> : null}
      <article className="space-y-5">
        <Paper data-reveal>
          {post.coverUrl ? <img src={post.coverUrl} alt="" className="mb-5 aspect-[16/9] w-full rounded-card border border-rule object-cover" /> : null}
          <div className="flex flex-wrap items-center gap-2">
            <Badge>{post.category}</Badge>
            <Badge tone="info">{post.skill}</Badge>
            <span className="text-xs text-muted">{relativeTime(post.createdAt)}</span>
          </div>
          <h2 className="mt-3 text-[26px] leading-tight text-ink sm:text-[30px]">{post.title}</h2>
          <div className="mt-4 flex items-center gap-2.5">
            <Avatar name={post.author.displayName} src={post.author.avatarUrl} size="sm" />
            <div>
              <p className="text-[13px] font-semibold text-ink">{post.author.displayName}</p>
              <p className="text-xs text-muted">@{post.author.username}</p>
            </div>
          </div>
          <div className="reading-surface mt-5 whitespace-pre-line text-[15px] leading-7 text-ink">{post.body}</div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-rule pt-4">
            <PostReaction post={post} onPostChange={updatePost} />
            <p className="text-sm text-muted" aria-live="polite">{post.commentCount} comments</p>
          </div>
        </Paper>

        <Card data-reveal>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[20px] font-semibold text-ink">Rate this discussion</h2>
              <p className="mt-1 text-sm text-muted">{rating.average ? `${rating.average.toFixed(1)} average · ${rating.count} ratings` : 'No ratings yet. Your feedback helps other learners.'}</p>
            </div>
            <div className="flex items-center gap-2 rounded-full bg-bone px-3 py-2">
              <StarRating value={ratingDraft || rating.mine?.stars || 0} onChange={setRatingDraft} readOnly={!user || !online} label="Your rating" className="[&_button]:min-h-11 [&_button]:min-w-11" />
            </div>
          </div>
          <Field label="Review (optional)" htmlFor={reviewId} className="mt-4">
            <Textarea id={reviewId} value={reviewDraft} onChange={(event) => setReviewDraft(event.target.value)} maxLength={500} rows={3} placeholder="What made this discussion useful?" disabled={!user || !online} />
          </Field>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            {!user ? <p className="text-xs text-muted"><Link to="/auth/login" className="font-semibold text-indigo underline underline-offset-2">Sign in</Link> to leave a rating.</p> : <span />}
            <Button onClick={() => void submitRating()} loading={savingRating} disabled={!user || !online}>Save rating</Button>
          </div>
          {rating.reviews?.length ? (
            <div className="mt-5 space-y-3 border-t border-rule pt-4">
              <h3 className="text-sm font-semibold text-ink">Learner reviews</h3>
              {rating.reviews.map((review: RatingReview, index) => (
                <div key={`${review.author.username}-${review.createdAt}-${index}`} className="rounded-xl bg-bone p-3">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-[13px] font-semibold text-ink">{review.author.displayName}</p>
                    <StarRating value={review.stars} readOnly size="sm" label={`${review.author.displayName}'s rating`} />
                  </div>
                  <p className="mt-1 text-sm leading-5 text-muted">{review.review}</p>
                </div>
              ))}
            </div>
          ) : null}
        </Card>

        <section aria-labelledby="comments-title" className="space-y-3">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 id="comments-title" className="text-[20px] font-semibold text-ink">Comments</h2>
              <p className="mt-0.5 text-sm text-muted">Questions and answers from the community.</p>
            </div>
            <span className="text-xs tabular text-muted" aria-live="polite">{post.commentCount}</span>
          </div>
          {comments.length === 0 ? <EmptyState title="No comments yet" description="Ask the first question or share a helpful answer." /> : (
            <Card className="space-y-4" aria-live="polite">
              {commentTree.map(({ root, replies }) => (
                <div key={root.id} className="space-y-3">
                  {renderComment(root)}
                  {replies.map((reply) => renderComment(reply, true))}
                </div>
              ))}
              {page < totalPages ? <div className="border-t border-rule pt-3"><Button variant="secondary" onClick={() => void loadMoreComments()} disabled={!online}>Load more comments</Button></div> : null}
            </Card>
          )}
          <Card data-reveal>
            <form onSubmit={(event) => void submitComment(event)}>
              <div className="mb-3 flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-ink">{replyParent ? `Reply to ${replyName}` : 'Add a comment'}</h3>
                {replyParent ? <button type="button" className="inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-xs font-semibold text-muted hover:text-ink" onClick={() => { setReplyParent(null); setReplyName(''); }}>Cancel reply</button> : null}
              </div>
              <Field label="Your comment" htmlFor={commentId}>
                <Textarea id={commentId} value={commentBody} onChange={(event) => setCommentBody(event.target.value)} maxLength={2000} rows={3} placeholder={replyParent ? 'Write a reply…' : 'Add something useful to the discussion…'} disabled={!user || !online || sendingComment} />
              </Field>
              <div className="mt-3 flex items-center justify-between gap-3">
                {!user ? <p className="text-xs text-muted"><Link to="/auth/login" className="font-semibold text-indigo underline underline-offset-2">Sign in</Link> to comment.</p> : !online ? <p className="text-xs text-muted">Reconnect to send a comment.</p> : <span />}
                <Button type="submit" loading={sendingComment} disabled={!user || !online || !commentBody.trim()} leading={<ArrowUp className="h-4 w-4" aria-hidden />}>{replyParent ? 'Send reply' : 'Send comment'}</Button>
              </div>
            </form>
          </Card>
        </section>
      </article>
    </Screen>
    </div>
  );
}
