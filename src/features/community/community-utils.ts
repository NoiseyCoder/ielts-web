import type { Comment, Paginated, Post } from '../../lib/types';

export type ThreadComment = Comment & { pending?: boolean };

export function normalizeReplyParent(comment: Pick<Comment, 'id' | 'parentId'>) {
  return comment.parentId || comment.id;
}

export function mergeComment(comments: ThreadComment[], incoming: Comment): ThreadComment[] {
  if (comments.some((comment) => comment.id === incoming.id)) return comments;
  const optimisticIndex = comments.findIndex(
    (comment) => comment.pending && comment.author.id === incoming.author.id && comment.body === incoming.body,
  );
  if (optimisticIndex >= 0) {
    return comments.map((comment, index) => (index === optimisticIndex ? incoming : comment));
  }
  return [...comments, incoming];
}

export function prependPost(feed: Paginated<Post>, post: Post, size: number): Paginated<Post> {
  const exists = feed.items.some((item) => item.id === post.id);
  const total = feed.total + (exists ? 0 : 1);
  return {
    ...feed,
    items: [post, ...feed.items.filter((item) => item.id !== post.id)].slice(0, size),
    total,
    totalPages: Math.ceil(total / size),
  };
}
