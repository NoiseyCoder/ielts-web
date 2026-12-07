import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';
import { api, ApiError } from '../../lib/api';
import { relativeTime, truncate } from '../../lib/format';
import type { Post } from '../../lib/types';
import { useSession } from '../../lib/session';
import { Avatar, Badge, Card, ReactionBar, StarRating, toast } from '../../components/design';

export function PostCard({ post, onPostChange }: { post: Post; onPostChange: (patch: Partial<Post>) => void }) {
  const excerpt = truncate(post.body, 180);
  return (
    <Card className="overflow-hidden p-0" >
      <article data-reveal>
        {post.coverUrl ? (
          <Link to={`/community/${post.id}`} aria-label={`Read ${post.title}`} className="block aspect-[16/9] overflow-hidden bg-bone">
            <img src={post.coverUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
          </Link>
        ) : null}
        <div className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <Avatar name={post.author.displayName} src={post.author.avatarUrl} size="sm" />
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold text-ink">{post.author.displayName}</p>
                <p className="text-[12px] text-muted">{relativeTime(post.createdAt)}</p>
              </div>
            </div>
            <Badge>{post.skill}</Badge>
          </div>
          <div className="mt-4">
            <Link to={`/community/${post.id}`} className="inline-block py-2.5 -my-2.5 text-[18px] font-semibold leading-6 text-ink hover:text-indigo focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo">
              {post.title}
            </Link>
            <p className="mt-1.5 whitespace-pre-line text-sm leading-6 text-muted">{excerpt}</p>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-rule pt-3">
            <PostReaction post={post} onPostChange={onPostChange} />
            <Link to={`/community/${post.id}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-[12px] font-semibold text-muted hover:text-ink" aria-label={`${post.commentCount} comments on ${post.title}`}>
              <MessageCircle className="h-4 w-4" aria-hidden />
              <span>{post.commentCount} comments</span>
            </Link>
            <Link to={`/community/${post.id}`} className="inline-flex min-h-11 items-center gap-1.5" aria-label={`Read ${post.title} and its ratings`}>
              <StarRating value={post.ratingAverage || 0} readOnly size="sm" label="Average rating" className="pointer-events-none" />
              <span className="text-xs tabular text-muted">{post.ratingAverage ? post.ratingAverage.toFixed(1) : '—'} ({post.ratingCount})</span>
            </Link>
          </div>
        </div>
      </article>
    </Card>
  );
}

export function PostReaction({ post, onPostChange }: { post: Post; onPostChange: (patch: Partial<Post>) => void }) {
  const { user } = useSession();
  const [pending, setPending] = useState(false);

  const react = async (type: 'LIKE' | 'DISLIKE') => {
    if (!user) {
      toast.error('Sign in to react to a post.');
      return;
    }
    if (pending) return;
    const previous = { likeCount: post.likeCount, dislikeCount: post.dislikeCount, myReaction: post.myReaction };
    const myReaction = post.myReaction === type ? null : type;
    onPostChange({
      myReaction,
      likeCount: Math.max(0, post.likeCount + (type === 'LIKE' ? (myReaction ? 1 : -1) : post.myReaction === 'LIKE' ? -1 : 0)),
      dislikeCount: Math.max(0, post.dislikeCount + (type === 'DISLIKE' ? (myReaction ? 1 : -1) : post.myReaction === 'DISLIKE' ? -1 : 0)),
    });
    setPending(true);
    try {
      const result = await api.post<{ likes: number; dislikes: number; myReaction: Post['myReaction'] }>('/api/reactions', {
        targetType: 'post',
        targetId: post.id,
        type,
      });
      onPostChange({ likeCount: result.likes, dislikeCount: result.dislikes, myReaction: result.myReaction });
    } catch (error) {
      onPostChange(previous);
      toast.error(error instanceof ApiError ? error.message : 'Your reaction could not be saved. Try again.');
    } finally {
      setPending(false);
    }
  };

  return (
    <div aria-busy={pending} className="min-h-11">
      <ReactionBar likes={post.likeCount} dislikes={post.dislikeCount} mine={post.myReaction} onReact={(type) => void react(type)} className="[&_button]:min-h-11 [&_button]:min-w-11" />
    </div>
  );
}
