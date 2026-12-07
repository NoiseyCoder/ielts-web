import { describe, expect, it } from 'vitest';
import type { Comment, Paginated, Post } from '../../lib/types';
import { mergeComment, normalizeReplyParent, prependPost } from './community-utils';

const comment = (id: string, parentId: string | null, body: string): Comment => ({
  id,
  postId: 'post-1',
  parentId,
  body,
  createdAt: '2026-01-01T00:00:00.000Z',
  author: { id: 'user-1', username: 'learner', displayName: 'Learner', avatarUrl: null },
});

const post: Post = {
  id: 'post-1', title: 'A post', body: 'Body', category: 'general', skill: 'general', visibility: 'public', coverUrl: null,
  createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
  author: { id: 'user-1', username: 'learner', displayName: 'Learner', avatarUrl: null },
  likeCount: 0, dislikeCount: 0, commentCount: 0, ratingAverage: null, ratingCount: 0, myReaction: null, myRating: null,
};

const page: Paginated<Post> = { items: [post], page: 1, pageSize: 6, total: 1, totalPages: 1 };

describe('community comment helpers', () => {
  it('clamps a reply to the top-level comment', () => {
    expect(normalizeReplyParent(comment('reply', 'root', 'Nested reply'))).toBe('root');
  });

  it('reconciles an incoming comment with a matching optimistic comment', () => {
    const optimistic = { ...comment('pending-1', null, 'A useful question'), pending: true };
    const saved = comment('saved-1', null, 'A useful question');

    expect(mergeComment([optimistic], saved)).toEqual([saved]);
    expect(mergeComment([saved], saved)).toEqual([saved]);
  });

  it('does not count the same post twice when the socket and request both deliver it', () => {
    const withPost = prependPost(prependPost(page, post, 6), post, 6);

    expect(withPost.items).toEqual([post]);
    expect(withPost.total).toBe(1);
  });
});
