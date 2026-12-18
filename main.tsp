import "@typespec/http";
import "@typespec/openapi";

using Http;
using OpenAPI;

/**
 * The contract of the bulletin board API. takibi-hono reads it (takibi-hono.config.ts) and
 * writes the valibot schemas (src/api/components), the handlers (src/api/handlers), the client
 * (src/lib) and the SWR hooks (src/hooks). typespeclint lints it (`pnpm lint:tsp`, with the rules
 * of typespeclint.config.ts): every model, property, parameter, operation and response is
 * described, and every payload has an example. The descriptions and the examples reach the
 * valibot schemas as their metadata (v.description, v.metadata).
 *
 * There are no accounts (@useAuth(NoAuth)): anyone reads and writes, and a comment is deleted
 * with the delete key it was written with.
 *
 * Vendor extensions that the valibot schemas carry:
 * - `x-brand`: `v.brand()`. Every id is an int32 on the wire, but a thread id is not a comment
 *   id in the types: passing one where the other is expected is a type error.
 * - `x-trim`: `v.trim()`, before the length is checked: a text of spaces alone is empty.
 * - `x-required-message` / `x-minLength-message` / `x-maxLength-message` /
 *   `x-maxItems-message` / `x-error-message`: the message of the issue when that check fails,
 *   which the 400 of defineHandler carries when a request does not validate. The forms write
 *   the same messages in schemas of their own (src/features).
 *
 * Only what succeeds is typed here: the handlers write their failures (403, 404, 422, 503)
 * inline.
 */
@service(#{ title: "Hono Advent Calendar 2026 BBS API" })
@useAuth(NoAuth)
namespace BbsApi;

/** The id of a thread. */
@extension("x-brand", "ThreadId")
@extension("x-error-message", "スレッド ID は整数で指定してください")
scalar ThreadId extends int32;

/** The id of a comment. */
@extension("x-brand", "CommentId")
@extension("x-error-message", "レス ID は整数で指定してください")
scalar CommentId extends int32;

/** The title of a thread: 1 to 100 characters, without the spaces around it. */
@minLength(1)
@maxLength(100)
@extension("x-trim", true)
@extension("x-required-message", "タイトルを入力してください")
@extension("x-minLength-message", "タイトルを入力してください")
@extension("x-maxLength-message", "タイトルは 100 文字以内で入力してください")
scalar Title extends string;

/** The name a comment is written under: up to 30 characters. Empty, it shows as 名無しさん. */
@maxLength(30)
@extension("x-trim", true)
@extension("x-maxLength-message", "名前は 30 文字以内で入力してください")
scalar AuthorName extends string;

/** The text of a comment: 1 to 2000 characters, without the spaces around it. */
@minLength(1)
@maxLength(2000)
@extension("x-trim", true)
@extension("x-required-message", "本文を入力してください")
@extension("x-minLength-message", "本文を入力してください")
@extension("x-maxLength-message", "本文は 2000 文字以内で入力してください")
scalar CommentBody extends string;

/** A tag of a thread: 1 to 20 characters, without the spaces around it. Not a master: typed freely. */
@minLength(1)
@maxLength(20)
@extension("x-trim", true)
@extension("x-required-message", "タグを入力してください")
@extension("x-minLength-message", "タグを入力するか、欄を削除してください")
@extension("x-maxLength-message", "タグは 20 文字以内で入力してください")
scalar TagLabel extends string;

/** The key that deletes a comment later, without an account: 4 to 32 characters. Only its hash is stored. */
@minLength(4)
@maxLength(32)
@extension("x-required-message", "削除キーを入力してください")
@extension("x-minLength-message", "削除キーは 4 文字以上で入力してください")
@extension("x-maxLength-message", "削除キーは 32 文字以内で入力してください")
scalar DeleteKey extends string;

/** A comment of a thread, as the thread page shows it. */
@example(#{
  id: 2,
  number: 2,
  name: "ほのお",
  body: ">>1 使っています。バリデーターとレスポンスの型をまとめて書けるのが便利です",
  sage: false,
  deleted: false,
  deletable: true,
  createdAt: utcDateTime.fromISO("2026-12-17T09:00:00Z"),
})
model Comment {
  /** Its id: with its delete key, it deletes the comment. */
  id: CommentId;

  /** Its number in the thread, from 1 in the order the comments were written. */
  number: int32;

  /** The name it was written under, 名無しさん when none was given. */
  name: string;

  /** Its text, or a notice once it is deleted. */
  body: string;

  /** Written with sage: it did not bring the thread up the list. */
  sage: boolean;

  /** Deleted with its delete key: the number stays, the text does not. */
  deleted: boolean;

  /** It has a delete key, and is not deleted yet. */
  deletable: boolean;

  /** When it was written. */
  createdAt: utcDateTime;
}

/** A thread with every comment, in the order they were written. */
@example(#{
  id: 1,
  title: "Hono 5 どうですか？",
  tags: #["hono", "defineHandler"],
  writable: true,
  comments: #[
    #{
      id: 1,
      number: 1,
      name: "名無しさん",
      body: "Hono 5 が出ましたね。defineHandler を使ってみた人いますか？",
      sage: false,
      deleted: false,
      deletable: false,
      createdAt: utcDateTime.fromISO("2026-12-16T09:00:00Z"),
    }
  ],
})
model Thread {
  /** Its id, in the path of its page and of its comments. */
  id: ThreadId;

  /** What the thread is about. */
  title: Title;

  /** Its tags, in the order they were given. */
  tags: TagLabel[];

  /** It takes comments: a thread stops at 1,000. */
  writable: boolean;

  /** Every comment, the deleted ones included, in the order they were written. */
  comments: Comment[];
}

/** A thread as the list shows it. */
@example(#{
  id: 1,
  title: "Hono 5 どうですか？",
  tags: #["hono", "defineHandler"],
  commentCount: 4,
  momentum: 2,
  bumpedAt: utcDateTime.fromISO("2026-12-18T08:00:00Z"),
})
model ThreadSummary {
  /** Its id, which opens its page. */
  id: ThreadId;

  /** What the thread is about. */
  title: Title;

  /** Its tags, each a link to the threads that have it. */
  tags: TagLabel[];

  /** How many comments it has, the deleted ones included. */
  commentCount: int32;

  /** 勢い: the comments per day since the thread was made. */
  momentum: int32;

  /** When a comment without sage was last written. */
  bumpedAt: utcDateTime;
}

/** A new thread, with its first comment. */
@example(#{
  title: "Hono のスレ",
  name: "",
  body: "はじめまして",
  tags: #["hono", "jsx"],
  deleteKey: "hono",
})
model NewThread {
  /** What the thread is about. */
  title: Title;

  /** The name the first comment is written under. */
  name: AuthorName;

  /** The text of the first comment. */
  body: CommentBody;

  /** Up to five tags; none is fine. */
  @maxItems(5)
  @extension("x-maxItems-message", "タグは 5 つまでです")
  tags: TagLabel[];

  /** The key that deletes the first comment later. Without it, the comment cannot be deleted. */
  deleteKey?: DeleteKey;
}

/** A new comment. */
@example(#{ name: "", body: ">>1 ありがとう", sage: false, deleteKey: "hono" })
model NewComment {
  /** The name it is written under. */
  name: AuthorName;

  /** Its text. */
  body: CommentBody;

  /** Leaves the thread where it is in the list. */
  sage: boolean;

  /** The key that deletes it later. Without it, the comment cannot be deleted. */
  deleteKey?: DeleteKey;
}

/** The threads and their comments: the board has nothing else. */
@tag("threads")
@route("/threads")
interface Threads {
  /** The threads, the last brought up first; with `tag`, only the threads that have it. */
  @returnsDoc("The threads of the list, the last brought up first.")
  @get
  list(
    /** Only the threads that have this tag. */
    @query tag?: TagLabel,
  ): ThreadSummary[];

  /** Makes a thread, with its first comment. */
  @returnsDoc("The thread made, with its first comment.")
  @post
  create(@body body: NewThread): {
    @statusCode statusCode: 201;
    @body body: Thread;
  };

  /** A thread with every comment, for its page. */
  @get
  read(
    /** The id of the thread. */
    @path id: ThreadId,
  ): Thread;

  /** Writes a comment. It brings the thread up the list, unless it is written with sage. */
  @returnsDoc("The comment written, with its number in the thread.")
  @route("{id}/comments")
  @post
  comment(
    /** The id of the thread the comment is written to. */
    @path id: ThreadId,

    @body body: NewComment,
  ): {
    @statusCode statusCode: 201;
    @body body: Comment;
  };

  /** Deletes a comment with its delete key, and answers it as it shows once deleted. */
  @route("{id}/comments/{commentId}")
  @delete
  deleteComment(
    /** The id of the thread of the comment. */
    @path id: ThreadId,

    /** The id of the comment. */
    @path commentId: CommentId,

    /** The key the comment was written with. A header, as a DELETE has no body. */
    @header
    deleteKey: DeleteKey,
  ): Comment;
}
