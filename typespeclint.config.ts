// The rules typespeclint lints main.tsp with: `pnpm lint:tsp` (tsp compile . --no-emit
// --warn-as-error), and the TypeSpec editor extension while main.tsp is edited. tspconfig.yaml
// hands control to this file. takibi-hono compiles main.tsp without tspconfig.yaml, so
// `pnpm generate` is not linted.
//
// Every rule (`all`, the opt-in ones included: an @example on every payload), and a warning
// fails `pnpm lint:tsp`. Each rule turned off says what it is for, then why it does not apply.

import { defineConfig } from 'typespeclint'

export default defineConfig({
  extends: ['all'],
  rules: {
    // Purpose: every operation declares its error responses (4xx/5xx), not only its success.
    //   main.tsp types what succeeds: the handlers write their failures (403, 404, 422, 503)
    //   inline, as `{ message }`, and the client reads the message from the body of a failure.
    //   Its success responses are still required.
    // OK:   @get read(@path id: ThreadId): Thread;
    'operation-responses': ['warn', { requireError: false }],

    // Purpose: the API does not break the consumers of a published version, recorded as a
    //   baseline (typespeclint.baseline.json).
    //   Nothing is published: the one consumer, the SPA of this repository, is built and
    //   type-checked with the API (hc), so a change that breaks it fails `pnpm typecheck`.
    //   Record a baseline (TYPESPECLINT_UPDATE_BASELINE=1 pnpm lint:tsp) once the API has
    //   consumers of its own, and turn the rule back on.
    'breaking-change': 'off',
  },
})
