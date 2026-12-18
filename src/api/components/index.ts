import * as v from 'valibot'

export const TagLabelSchema = v.pipe(
  v.pipe(
    v.string('タグを入力してください'),
    v.trim(),
    v.minCodePoints(1, 'タグを入力するか、欄を削除してください'),
    v.maxCodePoints(20, 'タグは 20 文字以内で入力してください'),
  ),
  v.description(
    'A tag of a thread: 1 to 20 characters, without the spaces around it. Not a master: typed freely.',
  ),
)

export type TagLabel = v.InferOutput<typeof TagLabelSchema>

export const ThreadIdSchema = v.pipe(
  v.pipe(
    v.number('スレッド ID は整数で指定してください'),
    v.integer('スレッド ID は整数で指定してください'),
    v.minValue(-2147483648),
    v.maxValue(2147483647),
  ),
  v.description('The id of a thread.'),
  v.brand('ThreadId'),
)

export type ThreadId = v.InferOutput<typeof ThreadIdSchema>

export const TitleSchema = v.pipe(
  v.pipe(
    v.string('タイトルを入力してください'),
    v.trim(),
    v.minCodePoints(1, 'タイトルを入力してください'),
    v.maxCodePoints(100, 'タイトルは 100 文字以内で入力してください'),
  ),
  v.description('The title of a thread: 1 to 100 characters, without the spaces around it.'),
)

export type Title = v.InferOutput<typeof TitleSchema>

export const ThreadSummarySchema = v.pipe(
  v.object(
    {
      id: v.pipe(ThreadIdSchema, v.description('Its id, which opens its page.')),
      title: v.pipe(TitleSchema, v.description('What the thread is about.')),
      tags: v.pipe(
        v.array(TagLabelSchema),
        v.description('Its tags, each a link to the threads that have it.'),
        v.readonly(),
      ),
      commentCount: v.pipe(
        v.pipe(v.number(), v.integer(), v.minValue(-2147483648), v.maxValue(2147483647)),
        v.description('How many comments it has, the deleted ones included.'),
      ),
      momentum: v.pipe(
        v.pipe(v.number(), v.integer(), v.minValue(-2147483648), v.maxValue(2147483647)),
        v.description('勢い: the comments per day since the thread was made.'),
      ),
      bumpedAt: v.pipe(
        v.pipe(
          v.string(),
          v.regex(
            /^(?:(?:\d\d[2468][048]|\d\d[13579][26]|\d\d0[48]|[02468][048]00|[13579][26]00)-02-29|\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\d|30)|(?:02)-(?:0[1-9]|1\d|2[0-8])))T(?:(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|([+-](?:[01]\d|2[0-3]):[0-5]\d)))$/,
          ),
        ),
        v.description('When a comment without sage was last written.'),
      ),
    },
    (issue) => {
      if (issue.expected === '"title"') return 'タイトルを入力してください'
      const message =
        v.getSpecificMessage(v.object, issue.lang) ??
        v.getSchemaMessage(issue.lang) ??
        v.getGlobalMessage(issue.lang)
      return message === undefined
        ? issue.message
        : typeof message === 'function'
          ? message(issue)
          : message
    },
  ),
  v.description('A thread as the list shows it.'),
  v.metadata({
    examples: [
      {
        id: 1,
        title: 'Hono 5 どうですか？',
        tags: ['hono', 'defineHandler'],
        commentCount: 4,
        momentum: 2,
        bumpedAt: '2026-12-18T08:00:00Z',
      },
    ],
  }),
  v.readonly(),
)

export type ThreadSummary = v.InferOutput<typeof ThreadSummarySchema>

export const CommentIdSchema = v.pipe(
  v.pipe(
    v.number('レス ID は整数で指定してください'),
    v.integer('レス ID は整数で指定してください'),
    v.minValue(-2147483648),
    v.maxValue(2147483647),
  ),
  v.description('The id of a comment.'),
  v.brand('CommentId'),
)

export type CommentId = v.InferOutput<typeof CommentIdSchema>

export const CommentSchema = v.pipe(
  v.object({
    id: v.pipe(
      CommentIdSchema,
      v.description('Its id: with its delete key, it deletes the comment.'),
    ),
    number: v.pipe(
      v.pipe(v.number(), v.integer(), v.minValue(-2147483648), v.maxValue(2147483647)),
      v.description('Its number in the thread, from 1 in the order the comments were written.'),
    ),
    name: v.pipe(
      v.string(),
      v.description('The name it was written under, 名無しさん when none was given.'),
    ),
    body: v.pipe(v.string(), v.description('Its text, or a notice once it is deleted.')),
    sage: v.pipe(
      v.boolean(),
      v.description('Written with sage: it did not bring the thread up the list.'),
    ),
    deleted: v.pipe(
      v.boolean(),
      v.description('Deleted with its delete key: the number stays, the text does not.'),
    ),
    deletable: v.pipe(v.boolean(), v.description('It has a delete key, and is not deleted yet.')),
    createdAt: v.pipe(
      v.pipe(
        v.string(),
        v.regex(
          /^(?:(?:\d\d[2468][048]|\d\d[13579][26]|\d\d0[48]|[02468][048]00|[13579][26]00)-02-29|\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\d|30)|(?:02)-(?:0[1-9]|1\d|2[0-8])))T(?:(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|([+-](?:[01]\d|2[0-3]):[0-5]\d)))$/,
        ),
      ),
      v.description('When it was written.'),
    ),
  }),
  v.description('A comment of a thread, as the thread page shows it.'),
  v.metadata({
    examples: [
      {
        id: 2,
        number: 2,
        name: 'ほのお',
        body: '>>1 使っています。バリデーターとレスポンスの型をまとめて書けるのが便利です',
        sage: false,
        deleted: false,
        deletable: true,
        createdAt: '2026-12-17T09:00:00Z',
      },
    ],
  }),
  v.readonly(),
)

export type Comment = v.InferOutput<typeof CommentSchema>

export const ThreadSchema = v.pipe(
  v.object(
    {
      id: v.pipe(
        ThreadIdSchema,
        v.description('Its id, in the path of its page and of its comments.'),
      ),
      title: v.pipe(TitleSchema, v.description('What the thread is about.')),
      tags: v.pipe(
        v.array(TagLabelSchema),
        v.description('Its tags, in the order they were given.'),
        v.readonly(),
      ),
      writable: v.pipe(v.boolean(), v.description('It takes comments: a thread stops at 1,000.')),
      comments: v.pipe(
        v.array(CommentSchema),
        v.description('Every comment, the deleted ones included, in the order they were written.'),
        v.readonly(),
      ),
    },
    (issue) => {
      if (issue.expected === '"title"') return 'タイトルを入力してください'
      const message =
        v.getSpecificMessage(v.object, issue.lang) ??
        v.getSchemaMessage(issue.lang) ??
        v.getGlobalMessage(issue.lang)
      return message === undefined
        ? issue.message
        : typeof message === 'function'
          ? message(issue)
          : message
    },
  ),
  v.description('A thread with every comment, in the order they were written.'),
  v.metadata({
    examples: [
      {
        id: 1,
        title: 'Hono 5 どうですか？',
        tags: ['hono', 'defineHandler'],
        writable: true,
        comments: [
          {
            id: 1,
            number: 1,
            name: '名無しさん',
            body: 'Hono 5 が出ましたね。defineHandler を使ってみた人いますか？',
            sage: false,
            deleted: false,
            deletable: false,
            createdAt: '2026-12-16T09:00:00Z',
          },
        ],
      },
    ],
  }),
  v.readonly(),
)

export type Thread = v.InferOutput<typeof ThreadSchema>

export const AuthorNameSchema = v.pipe(
  v.pipe(v.string(), v.trim(), v.maxCodePoints(30, '名前は 30 文字以内で入力してください')),
  v.description(
    'The name a comment is written under: up to 30 characters. Empty, it shows as 名無しさん.',
  ),
)

export type AuthorName = v.InferOutput<typeof AuthorNameSchema>

export const CommentBodySchema = v.pipe(
  v.pipe(
    v.string('本文を入力してください'),
    v.trim(),
    v.minCodePoints(1, '本文を入力してください'),
    v.maxCodePoints(2000, '本文は 2000 文字以内で入力してください'),
  ),
  v.description('The text of a comment: 1 to 2000 characters, without the spaces around it.'),
)

export type CommentBody = v.InferOutput<typeof CommentBodySchema>

export const DeleteKeySchema = v.pipe(
  v.pipe(
    v.string('削除キーを入力してください'),
    v.minCodePoints(4, '削除キーは 4 文字以上で入力してください'),
    v.maxCodePoints(32, '削除キーは 32 文字以内で入力してください'),
  ),
  v.description(
    'The key that deletes a comment later, without an account: 4 to 32 characters. Only its hash is stored.',
  ),
)

export type DeleteKey = v.InferOutput<typeof DeleteKeySchema>

export const NewThreadSchema = v.pipe(
  v.object(
    {
      title: v.pipe(TitleSchema, v.description('What the thread is about.')),
      name: v.pipe(AuthorNameSchema, v.description('The name the first comment is written under.')),
      body: v.pipe(CommentBodySchema, v.description('The text of the first comment.')),
      tags: v.pipe(
        v.pipe(v.array(TagLabelSchema), v.maxLength(5, 'タグは 5 つまでです')),
        v.description('Up to five tags; none is fine.'),
        v.readonly(),
      ),
      deleteKey: v.exactOptional(
        v.pipe(
          DeleteKeySchema,
          v.description(
            'The key that deletes the first comment later. Without it, the comment cannot be deleted.',
          ),
        ),
      ),
    },
    (issue) => {
      if (issue.expected === '"title"') return 'タイトルを入力してください'
      if (issue.expected === '"body"') return '本文を入力してください'
      const message =
        v.getSpecificMessage(v.object, issue.lang) ??
        v.getSchemaMessage(issue.lang) ??
        v.getGlobalMessage(issue.lang)
      return message === undefined
        ? issue.message
        : typeof message === 'function'
          ? message(issue)
          : message
    },
  ),
  v.description('A new thread, with its first comment.'),
  v.metadata({
    examples: [
      {
        title: 'Hono のスレ',
        name: '',
        body: 'はじめまして',
        tags: ['hono', 'jsx'],
        deleteKey: 'hono',
      },
    ],
  }),
  v.readonly(),
)

export type NewThread = v.InferOutput<typeof NewThreadSchema>

export const NewCommentSchema = v.pipe(
  v.object(
    {
      name: v.pipe(AuthorNameSchema, v.description('The name it is written under.')),
      body: v.pipe(CommentBodySchema, v.description('Its text.')),
      sage: v.pipe(v.boolean(), v.description('Leaves the thread where it is in the list.')),
      deleteKey: v.exactOptional(
        v.pipe(
          DeleteKeySchema,
          v.description(
            'The key that deletes it later. Without it, the comment cannot be deleted.',
          ),
        ),
      ),
    },
    (issue) => {
      if (issue.expected === '"body"') return '本文を入力してください'
      const message =
        v.getSpecificMessage(v.object, issue.lang) ??
        v.getSchemaMessage(issue.lang) ??
        v.getGlobalMessage(issue.lang)
      return message === undefined
        ? issue.message
        : typeof message === 'function'
          ? message(issue)
          : message
    },
  ),
  v.description('A new comment.'),
  v.metadata({ examples: [{ name: '', body: '>>1 ありがとう', sage: false, deleteKey: 'hono' }] }),
  v.readonly(),
)

export type NewComment = v.InferOutput<typeof NewCommentSchema>
