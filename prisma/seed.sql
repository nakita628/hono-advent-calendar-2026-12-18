-- The sample threads. `pnpm db:reset` runs this file (prisma db execute) after the tables of
-- migrations/0001_init.sql, in a new data.db.
-- The times are relative to when it runs, so that the 勢い of the list reads as on a live board.
-- No comment has a delete key: a key is stored only as the hash that the API makes of it
-- (src/api/services/deleteKeys.ts). Thread 4 has its 1,000 comments: it takes no more.

INSERT INTO "Thread" ("id", "title", "createdAt", "bumpedAt") VALUES
  (1, 'Hono 5 どうですか？', datetime('now', '-2 days'), datetime('now', '-1 hours')),
  (2, 'hono/jsx/dom で SPA を作る', datetime('now', '-1 days'), datetime('now', '-20 hours')),
  (3, '年末年始の過ごし方', datetime('now', '-6 hours'), datetime('now', '-3 hours')),
  (4, 'Advent Calendar 2026 実況スレ Part1', datetime('now', '-5 days'), datetime('now', '-2 days'));

INSERT INTO "ThreadTag" ("threadId", "label") VALUES
  (1, 'hono'),
  (1, 'defineHandler'),
  (2, 'hono'),
  (2, 'spa'),
  (2, 'jsx'),
  (3, '雑談'),
  (4, '雑談'),
  (4, 'advent-calendar');

-- Comment 1-3 is deleted (its text is erased), and 1-4 is written with sage.
INSERT INTO "Comment" ("threadId", "number", "name", "body", "sage", "deletedAt", "createdAt") VALUES
  (1, 1, '', 'Hono 5 が出ましたね。defineHandler を使ってみた人いますか？', 0, NULL, datetime('now', '-2 days')),
  (1, 2, 'ほのお', '>>1 使っています。バリデーターとレスポンスの型をまとめて書けるのが便利です', 0, NULL, datetime('now', '-1 days')),
  (1, 3, '', '', 0, datetime('now', '-20 hours'), datetime('now', '-22 hours')),
  (1, 4, '', '>>2 response を書くと c.json() が使えなくなるのが気になります', 1, NULL, datetime('now', '-5 hours')),
  (1, 5, 'ほのお', '>>4 失敗は Response.json() で返せますよ', 0, NULL, datetime('now', '-1 hours')),
  (2, 1, '', 'hono-client-router で SPA を作っています。ページをファイルで書けます', 0, NULL, datetime('now', '-1 days')),
  (2, 2, '', '>>1 SWR は React なしで動きましたか？', 0, NULL, datetime('now', '-22 hours')),
  (2, 3, 'たきび', '>>2 react を hono/jsx/dom に向ける alias で動きました', 0, NULL, datetime('now', '-20 hours')),
  (3, 1, '', '帰省する人、しない人？', 0, NULL, datetime('now', '-6 hours')),
  (3, 2, '', '家で開発します', 0, NULL, datetime('now', '-3 hours')),
  (4, 1, '', 'Advent Calendar 2026 の実況スレです', 0, NULL, datetime('now', '-5 days'));

-- Comments 2 to 1,000 of thread 4, four minutes apart.
WITH RECURSIVE n(i) AS (SELECT 2 UNION ALL SELECT i + 1 FROM n WHERE i < 1000)
INSERT INTO "Comment" ("threadId", "number", "name", "body", "sage", "createdAt")
SELECT 4, i, '', 'レス ' || i, 0, datetime('now', '-5 days', printf('+%d minutes', i * 4)) FROM n;
