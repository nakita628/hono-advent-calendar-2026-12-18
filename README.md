# Hono Advent Calendar 2026-12-18

Hono Advent Calendar 2026 の 12 月 18 日の記事で作った、掲示板の SPA と API です。

| スレッド一覧                   | スレッド                     | スレッドを立てる                  |
| ------------------------------ | ---------------------------- | --------------------------------- |
| ![スレッド一覧](docs/list.png) | ![スレッド](docs/thread.png) | ![スレッドを立てる](docs/new.png) |

## ER 図

![ER 図](prisma/er.svg)

## 起動方法

```sh
pnpm install
pnpm generate:db # migrations/ の SQL と prisma/er.svg
pnpm db:reset    # data.db とサンプルのスレッド
pnpm dev         # http://localhost:5173
```
