import { Star, ThumbsDown, ThumbsUp } from 'lucide-react';
import { cn } from '../../lib/cn';

export function StarRating({
  value,
  onChange,
  readOnly = false,
  size = 'md',
  className,
  label = 'Rating',
}: {
  value: number;
  onChange?: (value: number) => void;
  readOnly?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  label?: string;
}) {
  const sizes = { sm: 'h-3.5 w-3.5', md: 'h-5 w-5', lg: 'h-7 w-7' };
  const stars = [1, 2, 3, 4, 5];

  if (readOnly) {
    return (
      <span className={cn('inline-flex items-center gap-0.5', className)} role="img" aria-label={`${label}: ${value} of 5`}>
        {stars.map((star) => (
          <Star
            key={star}
            aria-hidden
            className={cn(sizes[size], star <= value ? 'fill-marigold text-marigold' : 'fill-transparent text-[#c9bda9]')}
          />
        ))}
      </span>
    );
  }

  return (
    <div className={cn('inline-flex items-center gap-0.5', className)} role="radiogroup" aria-label={`${label}: ${value} of 5`}>
      {stars.map((star) => (
        <button
          key={star}
          type="button"
          role="radio"
          aria-checked={value === star}
          aria-label={`${star} star${star === 1 ? '' : 's'}`}
          onClick={() => onChange?.(star)}
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded p-0.5 transition hover:scale-110"
        >
          <Star
            className={cn(
              sizes[size],
              star <= value ? 'fill-marigold text-marigold' : 'fill-transparent text-[#c9bda9]',
            )}
          />
        </button>
      ))}
    </div>
  );
}

export function ReactionBar({
  likes,
  dislikes,
  mine,
  onReact,
  className,
}: {
  likes: number;
  dislikes: number;
  mine?: 'LIKE' | 'DISLIKE' | null;
  onReact: (type: 'LIKE' | 'DISLIKE') => void;
  className?: string;
}) {
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <button
        type="button"
        onClick={() => onReact('LIKE')}
        aria-pressed={mine === 'LIKE'}
        className={cn(
          'inline-flex h-11 items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold transition',
          mine === 'LIKE' ? 'border-indigo bg-indigo text-paper' : 'border-rule bg-paper text-muted hover:text-ink',
        )}
      >
        <ThumbsUp className="h-4 w-4" />
        <span className="tabular">{likes}</span>
        <span className="sr-only">likes</span>
      </button>
      <button
        type="button"
        onClick={() => onReact('DISLIKE')}
        aria-pressed={mine === 'DISLIKE'}
        className={cn(
          'inline-flex h-11 items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold transition',
          mine === 'DISLIKE' ? 'border-danger bg-danger text-white' : 'border-rule bg-paper text-muted hover:text-ink',
        )}
      >
        <ThumbsDown className="h-4 w-4" />
        <span className="tabular">{dislikes}</span>
        <span className="sr-only">dislikes</span>
      </button>
    </div>
  );
}
