import { createSchema, createYoga } from 'graphql-yoga';
import { userFromCookieHeader } from './auth';
import { all, get, now, publicUser, run, uuid } from './db';
import { getPost, listPosts } from './routes/posts';

const typeDefs = /* GraphQL */ `
  type User {
    id: ID!
    username: String!
    displayName: String!
    avatarUrl: String
    targetBand: Float!
    city: String!
    bio: String!
    emailVerified: Boolean!
    phoneVerified: Boolean!
  }
  type Author { id: ID!, username: String!, displayName: String!, avatarUrl: String }
  type Post {
    id: ID!
    title: String!
    body: String!
    category: String!
    skill: String!
    coverUrl: String
    createdAt: String!
    author: Author!
    likeCount: Int!
    dislikeCount: Int!
    commentCount: Int!
    ratingAverage: Float
    ratingCount: Int!
  }
  type PostPage { items: [Post!]!, total: Int!, page: Int!, pageSize: Int!, totalPages: Int! }
  type Lesson { id: ID!, title: String!, skill: String!, topic: String!, description: String!, youtubeId: String!, durationSeconds: Int! }
  type Center { id: ID!, name: String!, city: String!, address: String!, lat: Float!, lng: Float!, seats: Int!, priceBdt: Int!, ratingAverage: Float!, ratingCount: Int! }
  type Stats { users: Int!, posts: Int!, comments: Int!, lessons: Int!, centers: Int!, attempts: Int! }
  type Query {
    me: User
    posts(page: Int, pageSize: Int, skill: String): PostPage!
    post(id: ID!): Post
    lessons(skill: String): [Lesson!]!
    centers: [Center!]!
    stats: Stats!
  }
  type Mutation {
    createComment(postId: ID!, body: String!): Post
    react(targetType: String!, targetId: ID!, type: String!): Post
  }
`;

const resolvers = {
  Query: {
    me: (_parent: unknown, _args: unknown, context: { user: ReturnType<typeof userFromCookieHeader> }) => {
      if (!context.user) return null;
      const { sessionId, ...user } = context.user;
      return user;
    },
    posts: (
      _parent: unknown,
      args: { page?: number; pageSize?: number; skill?: string },
      context: { user: ReturnType<typeof userFromCookieHeader> },
    ) => listPosts(context.user?.id || '', { page: args.page || 1, pageSize: args.pageSize || 6, skill: args.skill }),
    post: (
      _parent: unknown,
      args: { id: string },
      context: { user: ReturnType<typeof userFromCookieHeader> },
    ) => getPost(args.id, context.user?.id || ''),
    lessons: (_parent: unknown, args: { skill?: string }) => {
      const rows = args.skill && args.skill !== 'all'
        ? all<Record<string, any>>('SELECT * FROM lessons WHERE skill = ? ORDER BY created_at DESC LIMIT 50', args.skill)
        : all<Record<string, any>>('SELECT * FROM lessons ORDER BY created_at DESC LIMIT 50');
      return rows.map((row) => ({
        id: row.id,
        title: row.title,
        skill: row.skill,
        topic: row.topic,
        description: row.description,
        youtubeId: row.youtube_id,
        durationSeconds: Number(row.duration_seconds || 0),
      }));
    },
    centers: () => {
      const rows = all<Record<string, any>>(
        `SELECT c.*,
          (SELECT AVG(stars) FROM ratings r WHERE r.target_type = 'center' AND r.target_id = c.id) AS rating_average,
          (SELECT COUNT(*) FROM ratings r WHERE r.target_type = 'center' AND r.target_id = c.id) AS rating_count
         FROM centers c ORDER BY c.name ASC`,
      );
      return rows.map((row) => ({
        id: row.id,
        name: row.name,
        city: row.city,
        address: row.address,
        lat: Number(row.lat),
        lng: Number(row.lng),
        seats: Number(row.seats),
        priceBdt: Number(row.price_bdt),
        ratingAverage: row.rating_average == null ? 0 : Math.round(Number(row.rating_average) * 10) / 10,
        ratingCount: Number(row.rating_count || 0),
      }));
    },
    stats: () => ({
      users: Number(get<{ c: number }>('SELECT COUNT(*) AS c FROM users')?.c || 0),
      posts: Number(get<{ c: number }>('SELECT COUNT(*) AS c FROM posts')?.c || 0),
      comments: Number(get<{ c: number }>('SELECT COUNT(*) AS c FROM comments')?.c || 0),
      lessons: Number(get<{ c: number }>('SELECT COUNT(*) AS c FROM lessons')?.c || 0),
      centers: Number(get<{ c: number }>('SELECT COUNT(*) AS c FROM centers')?.c || 0),
      attempts: Number(get<{ c: number }>('SELECT COUNT(*) AS c FROM attempts')?.c || 0),
    }),
  },
  Mutation: {
    createComment: (
      _parent: unknown,
      args: { postId: string; body: string },
      context: { user: ReturnType<typeof userFromCookieHeader> },
    ) => {
      if (!context.user) throw new Error('UNAUTHORIZED');
      const post = get<{ id: string }>('SELECT id FROM posts WHERE id = ?', args.postId);
      if (!post) throw new Error('NOT_FOUND');
      const body = String(args.body || '').trim();
      if (!body || body.length > 2000) throw new Error('VALIDATION');
      run(
        'INSERT INTO comments (id, post_id, user_id, parent_id, body, created_at) VALUES (?, ?, ?, NULL, ?, ?)',
        uuid(),
        post.id,
        context.user.id,
        body,
        now(),
      );
      return getPost(post.id, context.user.id);
    },
    react: (
      _parent: unknown,
      args: { targetType: string; targetId: string; type: string },
      context: { user: ReturnType<typeof userFromCookieHeader> },
    ) => {
      if (!context.user) throw new Error('UNAUTHORIZED');
      if (args.targetType !== 'post') throw new Error('UNSUPPORTED_TARGET');
      if (!['LIKE', 'DISLIKE'].includes(args.type)) throw new Error('VALIDATION');
      const post = get<{ id: string }>('SELECT id FROM posts WHERE id = ?', args.targetId);
      if (!post) throw new Error('NOT_FOUND');
      const existing = get<{ id: string; type: string }>(
        'SELECT id, type FROM reactions WHERE target_type = ? AND target_id = ? AND user_id = ?',
        'post',
        post.id,
        context.user.id,
      );
      if (existing && existing.type === args.type) {
        run('DELETE FROM reactions WHERE id = ?', existing.id);
      } else if (existing) {
        run('UPDATE reactions SET type = ? WHERE id = ?', args.type, existing.id);
      } else {
        run(
          'INSERT INTO reactions (id, target_type, target_id, user_id, type, created_at) VALUES (?, ?, ?, ?, ?, ?)',
          uuid(),
          'post',
          post.id,
          context.user.id,
          args.type,
          now(),
        );
      }
      return getPost(post.id, context.user.id);
    },
  },
};

const schema = createSchema({ typeDefs, resolvers });

export const yoga = createYoga({
  schema,
  graphqlEndpoint: '/graphql',
  graphiql: process.env.NODE_ENV !== 'production',
  context: ({ request }: { request: Request }) => ({
    user: userFromCookieHeader(request.headers.get('cookie') || undefined),
  }),
});

export { publicUser };
