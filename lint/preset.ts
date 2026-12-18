// The lint (oxlint) and fmt (oxfmt) settings of `vp lint` and `vp fmt`, after lint/preset.ts of
// https://github.com/nakita628/hakodate-developer-conference-2026, for this project: valibot
// (not Zod), defineHandler of Hono (not OpenAPIHono routes), hono/jsx (not React), and inferql.
//
// Usage (vite.config.ts):
//
//   import { defineConfig } from 'vite-plus'
//   import { preset } from './lint/preset'
//
//   export default defineConfig({ ...preset(), plugins: [...] })
//
// The layers it holds the code to:
//   backend: src/api: handlers -> usecases -> services -> infra, and usecases -> domain (pure);
//            the handlers validate with the generated schemas (src/api/components)
//   front:   src/routes -> src/features -> src/components/ui; the API through the generated
//            src/hooks and src/lib, never a module of src/api (its schemas included)
//
// No type-aware rules (options.typeAware): the row types of sql() come from inferql's content
// mapper, which TypeScript runs only with --runExternalCode, and Vite+ cannot pass that flag to
// tsrs-lint, its type checker. The types are checked by `pnpm typecheck` (tsc --runExternalCode)
// with the strict options of tsconfig.json.
//
// Each rule says what it is for, then an NG and an OK example.

import type { OxfmtConfig } from 'vite-plus/fmt'
import type { OxlintConfig, OxlintOverride } from 'vite-plus/lint'

// ---------------------------------------------------------------------------
// The parts of no-restricted-imports
// ---------------------------------------------------------------------------

/** `@/x` and everything under it. */
function aliasGlobs(...names: string[]) {
  return names.flatMap((name) => [`@/${name}`, `@/${name}/**`])
}

/** A package and its subpaths (`hono` and `hono/jsx`). */
function pkgGlobs(...names: string[]) {
  return names.flatMap((name) => [name, `${name}/**`])
}

type RestrictedPath = {
  name: string
  importNames?: string[]
  message?: string
  allowTypeImports?: boolean
}

type RestrictedPattern = { group: string[]; message: string }

// The typed client (hc) is made once, in src/lib/client.ts (generated). Its types may be imported.
const restrictedHonoClient: RestrictedPath = {
  name: 'hono/client',
  importNames: ['hc'],
  message: 'The client is made once, in src/lib/client.ts. Import `client` from `@/lib`.',
  allowTypeImports: true,
}

// No effects: work that follows an event goes in its handler, state that follows a prop is
// reset with `key`.
const effectMessage =
  'Do not use effects. Run the work in the event handler that causes it, and reset state with `key`.'
const restrictedEffects: RestrictedPath[] = ['hono/jsx/dom', 'hono/jsx', 'react'].map((name) => ({
  name,
  importNames: ['useEffect', 'useLayoutEffect', 'useInsertionEffect'],
  message: effectMessage,
}))

// What every file gets. An override of no-restricted-imports replaces the whole setting of the
// rule (it is not merged), so each override below passes these again.
const commonPaths = [restrictedHonoClient, ...restrictedEffects]

// `../` breaks when a file moves: across folders, import with the `@/` alias (tsconfig paths).
// Only the same folder is relative (`./x`).
const parentImportMessage =
  'Import across folders with the `@/` alias, not `../`. Only the same folder is relative (`./x`).'
const parentImport: RestrictedPattern = { group: ['../*', '../**'], message: parentImportMessage }

/** An override that keeps `files` from importing `group`, on top of what every file gets. */
function importBoundary(
  files: string[],
  group: string[],
  message: string,
  extraPaths: RestrictedPath[] = [],
  extraPatterns: RestrictedPattern[] = [],
) {
  return {
    files,
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [...commonPaths, ...extraPaths],
          patterns: [{ group, message }, ...extraPatterns],
        },
      ],
    },
  } satisfies OxlintOverride
}

// ---------------------------------------------------------------------------
// The base settings of lint
// ---------------------------------------------------------------------------

// Only these run (the default four, eslint to oxc, are listed too).
const plugins: NonNullable<OxlintConfig['plugins']> = [
  'eslint',
  'typescript',
  'unicorn',
  'oxc',
  'import',
  'promise',
  'react',
  'jsx-a11y',
  'vitest',
]

// Whole categories: style and restriction hold rules that contradict one another, so the ones
// wanted are turned on one by one below.
const categories: NonNullable<OxlintConfig['categories']> = {
  correctness: 'error',
  suspicious: 'error',
  perf: 'error',
}

const rules: NonNullable<OxlintConfig['rules']> = {
  // =========================================================================
  // Off: rules that do not fit hono/jsx or this code
  // =========================================================================

  // Purpose: the import of React for the old JSX transform. hono/jsx has its own.
  'react/react-in-jsx-scope': 'off',

  // Purpose: DOM properties of React (className, htmlFor, maxLength). hono/jsx takes the HTML
  //   attributes (class, for, maxlength, autocomplete, novalidate, tabindex); every other
  //   unknown attribute is still an error.
  // NG:   <input maxLenght={100} />
  // OK:   <input maxlength={100} autocomplete="nickname" /> / <form novalidate>
  'react/no-unknown-property': [
    'error',
    { ignore: ['class', 'for', 'maxlength', 'autocomplete', 'novalidate', 'tabindex'] },
  ],

  // Purpose: imports that bind nothing. The module augmentation of Hono is imported for what it
  //   does.
  // OK:   import 'hono'
  'import/no-unassigned-import': 'off',

  // Purpose: a checkbox of React with `checked` and no onChange, which React makes read-only.
  //   hono/jsx leaves the box to the user, and Formisch passes onChange in field.props: the rule
  //   does not read a spread, so it would flag every checkbox of a form.
  // OK:   <input {...field.props} type="checkbox" checked={field.input} />
  'react/checked-requires-onchange-or-readonly': 'off',

  // =========================================================================
  // On: bugs
  // =========================================================================

  // Purpose: no hoisting, no reassignment by accident.
  // NG:   var count = 0 / let name = 'taro' // never reassigned
  // OK:   const count = 0
  'no-var': 'error',
  'prefer-const': 'error',

  // Purpose: no comparison with implicit conversion.
  // NG:   if (count == '0')
  // OK:   if (count === 0)
  eqeqeq: 'error',

  // Purpose: no debug output left behind. The backend logs with Effect.log*.
  // NG:   console.log(thread)
  // OK:   Effect.logError('database error', cause)
  'no-console': 'error',

  // Purpose: parseInt with its radix.
  // NG:   parseInt(id)
  // OK:   Number(id) / parseInt(id, 10)
  radix: 'error',

  // Purpose: a map / filter callback that forgets to return.
  // NG:   rows.map((row) => { row.id })
  // OK:   rows.map((row) => row.id)
  'array-callback-return': 'error',

  // Purpose: no way around the types.
  // NG:   const body: any = ... / thread!.title / a ts-ignore comment / require('node:fs')
  // OK:   v.parse(Schema, body) / if (thread === undefined) return ... / import fs from 'node:fs'
  'typescript/no-explicit-any': 'error',
  'typescript/no-non-null-assertion': 'error',
  'typescript/ban-ts-comment': 'error',
  'typescript/no-require-imports': 'error',

  // Purpose: what is only a type is imported as a type, so no server module ends in the bundle.
  // NG:   import { Thread } from '@/api/components' // used as a type only
  // OK:   import type { Thread } from '@/api/components'
  'typescript/consistent-type-imports': 'error',

  // Purpose: no lint disabled without naming the rule.
  // NG:   an eslint-disable comment without a rule name
  // OK:   eslint-disable-next-line no-console
  'unicorn/no-abusive-eslint-disable': 'error',

  // Purpose: the functions of Number, which do not convert implicitly. Node modules by `node:`.
  // NG:   isNaN(value) / import { readFileSync } from 'fs'
  // OK:   Number.isNaN(value) / import { readFileSync } from 'node:fs'
  'unicorn/prefer-number-properties': 'error',
  'unicorn/prefer-node-protocol': 'error',

  // Purpose: no import cycle (a module read before it is defined is undefined).
  // NG:   a.ts imports b.ts, which imports a.ts
  // OK:   what both need goes in c.ts
  'import/no-cycle': 'error',

  // Purpose: hooks at the top of a component, never under a condition; no rule of them
  //   silenced. The React Compiler rules keep components in the shape hooks assume.
  // NG:   if (open) { const [value, setValue] = useState('') }
  // OK:   const [value, setValue] = useState('')
  'react/rules-of-hooks': 'error',
  'react/rule-suppression': 'error',
  'react/syntax': 'error',
  'react/unsupported-syntax': 'error',
  'react/invariant': 'error',
  'react/todo': 'error',

  // Purpose: no `'` or `>` written in JSX text by accident; fragments short; components as
  //   function declarations; a button says what it does to a form.
  // NG:   <p>don't</p> / <Fragment>...</Fragment> / const List = () => <ul /> / <button onClick={add}>
  // OK:   <p>{"don't"}</p> / <>...</> / function List() { return <ul /> } / <button type="button" onClick={add}>
  'react/no-unescaped-entities': 'error',
  'react/jsx-fragments': 'error',
  'react/function-component-definition': 'error',
  'react/button-has-type': 'error',

  // Purpose: a link text that says where it goes, in Japanese as well.
  // NG:   <Link to="/new">こちら</Link>
  // OK:   <Link to="/new">スレッドを立てる</Link>
  'jsx-a11y/anchor-ambiguous-text': [
    'error',
    {
      words: [
        'click here',
        'here',
        'link',
        'a link',
        'learn more',
        'こちら',
        'ここ',
        'こちらをクリック',
        'ここをクリック',
        'リンク',
        '詳しくはこちら',
        'もっと見る',
      ],
    },
  ],

  // Purpose: a page opened in a new tab cannot reach this one; no HTML from a string.
  // NG:   <a href={url} target="_blank"> / <div dangerouslySetInnerHTML={{ __html: text }} />
  // OK:   <a href={url} target="_blank" rel="noopener noreferrer"> / <div>{text}</div>
  'react/jsx-no-target-blank': 'error',
  'react/no-danger': 'error',

  // Purpose: comparisons and switches that cannot be what was meant.
  // NG:   if (value === value) / a case that falls through / default before a case / a default
  //       parameter before a required one
  // OK:   Number.isNaN(value) / return in each case / default last / defaults last
  'no-self-compare': 'error',
  'no-fallthrough': 'error',
  'default-case-last': 'error',
  'default-param-last': 'error',

  // Purpose: only Errors are thrown, made with new (a stack trace stays).
  // NG:   throw 'not found' / throw Error('not found')
  // OK:   throw new Error('not found')
  'no-throw-literal': 'error',
  'unicorn/throw-new-error': 'error',
  'promise/param-names': 'error',

  // Purpose: no export that can change under the importer; arrays tested with Array.isArray.
  // NG:   export let current = null / value instanceof Array
  // OK:   export const current = null / Array.isArray(value)
  'import/no-mutable-exports': 'error',
  'unicorn/no-instanceof-array': 'error',

  // Purpose: a regular expression reads a surrogate pair (an emoji) as one character.
  // NG:   /^.{1,200}$/
  // OK:   /^.{1,200}$/u
  'require-unicode-regexp': 'error',

  // Purpose: no `{}` type (anything but null) and no `Function` type (any signature).
  // NG:   type Props = {} / const handlers: Record<string, Function> = {}
  // OK:   type Props = Record<string, never> / Record<string, (event: Event) => void>
  'typescript/no-empty-object-type': 'error',
  'typescript/no-unsafe-function-type': 'error',

  // Purpose: the way around a check, by name.
  // NG:   v.any() / v.unknown()  // a schema that lets anything through validates nothing
  // NG:   sql.database.prepare(`... ${input}`)  // a statement not checked by inferql/check-sql
  // OK:   v.object({ ... }) / sql('... WHERE id = ?', id)
  'no-restricted-properties': [
    'error',
    {
      object: 'v',
      property: 'any',
      message: 'v.any() validates nothing. Describe the shape (main.tsp has no unknown either).',
    },
    {
      object: 'v',
      property: 'unknown',
      message: 'v.unknown() validates nothing. Describe the shape (main.tsp has no unknown either).',
    },
  ],

  // What every file gets: see commonPaths and parentImport above.
  'no-restricted-imports': ['error', { paths: commonPaths, patterns: [parentImport] }],

  // =========================================================================
  // On: limits on complexity (set to the code of today: past them, split the function)
  // =========================================================================

  // Purpose: at most 15 branches in a function, 3 levels of blocks, 3 levels of callbacks.
  // NG:   if (a) { for (...) { if (b) { if (c) { ... } } } }
  // OK:   return early / name the inner callback / move a decision into the domain
  complexity: ['error', { max: 15 }],
  'max-depth': ['error', { max: 3 }],
  'max-nested-callbacks': ['error', { max: 3 }],

  // =========================================================================
  // On: one way to write a thing
  // =========================================================================

  // Purpose: the shorter form, the same everywhere.
  // NG:   if (a) { return x } else { return y } / { title: title } / 'Q' + index / a ? a : b
  // OK:   if (a) return x; return y / { title } / `Q${index}` / a || b
  'no-else-return': 'error',
  'no-lonely-if': 'error',
  'no-useless-return': 'error',
  'object-shorthand': 'error',
  'prefer-template': 'error',
  'no-useless-computed-key': 'error',
  'unicorn/prefer-at': 'error',
  'unicorn/prefer-string-replace-all': 'error',
  'unicorn/prefer-string-slice': 'error',
  'unicorn/prefer-date-now': 'error',
  'unicorn/prefer-array-some': 'error',
  'unicorn/prefer-array-flat': 'error',
  'unicorn/prefer-regexp-test': 'error',
  'unicorn/prefer-string-trim-start-end': 'error',
  'unicorn/prefer-structured-clone': 'error',
  'unicorn/prefer-response-static-json': 'error',
  'unicorn/prefer-math-min-max': 'error',
  'unicorn/prefer-logical-operator-over-ternary': 'error',
  'unicorn/prefer-optional-catch-binding': 'error',
  'unicorn/no-unreadable-iife': 'error',
  'unicorn/no-await-expression-member': 'error',
  'unicorn/no-zero-fractions': 'error',
  'unicorn/consistent-empty-array-spread': 'error',
  'unicorn/prefer-object-from-entries': 'error',
  'unicorn/prefer-spread': 'error',
  'prefer-object-spread': 'error',
  'prefer-spread': 'error',

  // Purpose: JSX without noise.
  // NG:   <div></div> / <>{child}</> / <input disabled={true} /> / <p>{'text'}</p>
  // OK:   <div /> / {child} / <input disabled /> / <p>text</p>
  'react/self-closing-comp': 'error',
  'react/jsx-no-useless-fragment': 'error',
  'react/jsx-boolean-value': 'error',
  'react/jsx-curly-brace-presence': 'error',
  'react/jsx-pascal-case': 'error',
  'react/display-name': 'error',

  // Purpose: a state and its setter named as a pair.
  // NG:   const [open, toggle] = useState(false)
  // OK:   const [open, setOpen] = useState(false)
  'react/hook-use-state': 'error',

  // Purpose: tests that read the same way: test() in a describe, strict equality, matchers
  //   that say what they check, no condition and no return in a test.
  // NG:   it('...', ...) at the top / expect(a).toEqual(b) / expect(list.length).toBe(2)
  // OK:   describe('makeThread', () => { test('...', ...) }) / toStrictEqual / toHaveLength(2)
  'vitest/consistent-test-it': ['error', { fn: 'test', withinDescribe: 'test' }],
  'vitest/require-top-level-describe': 'error',
  'vitest/no-identical-title': 'error',
  'vitest/no-duplicate-hooks': 'error',
  'vitest/prefer-hooks-on-top': 'error',
  'vitest/no-conditional-in-test': 'error',
  'vitest/no-test-return-statement': 'error',
  'vitest/max-nested-describe': 'error',
  'vitest/prefer-strict-equal': 'error',
  'vitest/prefer-to-be': 'error',
  'vitest/prefer-to-have-length': 'error',
  'vitest/prefer-to-contain': 'error',
  'vitest/prefer-comparison-matcher': 'error',
  'vitest/prefer-equality-matcher': 'error',

  // Purpose: no conversion by an operator; no function passed by reference to an array method
  //   (it gets the index and the array as well).
  // NG:   !!value / +input / rows.map(Number)
  // OK:   Boolean(value) / Number(input) / rows.map((row) => Number(row))
  'no-implicit-coercion': 'error',
  'unicorn/no-array-callback-reference': 'error',

  // Purpose: what is almost always a mistake, or a door to one.
  // NG:   'Hello ${name}' / href="javascript:..." / new Function('...') / alert('...')
  // OK:   `Hello ${name}` / an event handler / a function / a message in the page
  'no-template-curly-in-string': 'error',
  'no-script-url': 'error',
  'no-new-func': 'error',
  'no-alert': 'error',

  // Purpose: promises written plainly.
  // NG:   new Promise((resolve) => resolve(1)) returning a value / Promise.resolve in async /
  //       a then in a then / then(ok, ng)
  // OK:   await / try ... await / .catch(...)
  'no-promise-executor-return': 'error',
  'unicorn/no-useless-promise-resolve-reject': 'error',
  'promise/no-return-wrap': 'error',
  'promise/no-nesting': 'error',
  'promise/prefer-catch': 'error',

  // Purpose: the JavaScript that is easy to get wrong.
  // NG:   a declaration in a case / a constructor that returns / obj.hasOwnProperty(key) /
  //       new Array(3) / new Object() / new String('a') / return a = b / a = b = c / (a, b) /
  //       an empty block / Symbol() without a description
  // OK:   { } around the case / Object.hasOwn(obj, key) / [] / {} / 'a' / one statement each
  'no-case-declarations': 'error',
  'no-constructor-return': 'error',
  'no-prototype-builtins': 'error',
  'prefer-object-has-own': 'error',
  'no-array-constructor': 'error',
  'no-object-constructor': 'error',
  'no-new-wrappers': 'error',
  'no-return-assign': 'error',
  'no-multi-assign': 'error',
  'no-sequences': 'error',
  'no-empty': 'error',
  'symbol-description': 'error',
  'unicorn/error-message': 'error',
  'unicorn/prefer-type-error': 'error',
  'unicorn/no-typeof-undefined': 'error',
  'unicorn/text-encoding-identifier-case': 'error',
  'unicorn/require-array-join-separator': 'error',
  'unicorn/no-array-method-this-argument': 'error',

  // Purpose: modules as ESM, imports first, a default export with a name.
  // NG:   module.exports = ... / define(...) / an import below code / export default () => ...
  // OK:   export const ... / imports at the top / export default createRoute(...)
  'import/no-commonjs': 'error',
  'import/no-amd': 'error',
  'import/first': 'error',
  'import/no-anonymous-default-export': 'error',

  // Purpose: TypeScript written one way.
  // NG:   type F = { (): void } / new Map<string, number>() typed on the left / const n: number = 1 /
  //       overloads that one signature could be / import { type A } with side effects
  // OK:   type F = () => void / const map = new Map<string, number>() / const n = 1
  'typescript/no-invalid-void-type': 'error',
  'typescript/no-import-type-side-effects': 'error',
  'typescript/prefer-function-type': 'error',
  'typescript/consistent-generic-constructors': 'error',
  'typescript/no-inferrable-types': 'error',
  'typescript/unified-signatures': 'error',
  'typescript/adjacent-overload-signatures': 'error',
  'typescript/ban-tslint-comment': 'error',

  // Purpose: a parameter is never reassigned, nor its properties; no function made in a loop.
  // NG:   function f(input) { input.title = '' } / for (...) { setTimeout(() => i) }
  // OK:   function f(input) { return { ...input, title: '' } as const }
  'no-param-reassign': ['error', { props: true }],
  'no-loop-func': 'error',

  // =========================================================================
  // The rules of lint/custom.js turned on everywhere they apply (see overrides for the rest)
  // =========================================================================

  // Purpose: a schema is named like a type; what it lets through is readonly at every depth.
  'custom/schema-pascal-case': 'error',
  'custom/schema-readonly': 'error',

  // Purpose: the domain is asked by usecases only (turned off for them and the domain below).
  'custom/domain-only-from-usecases': 'error',

  // inferql: every sql('...') is prepared against SQLite, rebuilt in memory from
  // migrations/*.sql on each run (no server, nothing to set up in CI): a table or a column that
  // does not exist is an error here, where TypeScript would only type the column `unknown`.
  'inferql/check-sql': ['error', { connections: { dialect: 'sqlite', migrationsDir: 'migrations' } }],
}

const lintOptions: NonNullable<OxlintConfig['options']> = {
  // A disable comment that silences nothing is an error: it would hide the next real one.
  reportUnusedDisableDirectives: 'error',
}

// Generated: takibi-hono writes them from main.tsp (src/api/handlers/*.ts are generated too,
// but their bodies are written by hand, so they are linted), and hono-client-router writes the
// route types.
const generated = [
  'src/api/components/index.ts',
  'src/hooks/index.ts',
  'src/lib/client.ts',
  'src/routes.gen.d.ts',
]

const ignored = ['**/node_modules/**', '**/dist/**', 'migrations/**', 'lint/**', ...generated]

export function preset() {
  const backend = 'src/api'
  const front = ['src/routes/**', 'src/features/**', 'src/components/ui/**']

  // What a layer of the backend may not import (one override per layer).
  const layerOverrides = [
    importBoundary(
      [`${backend}/handlers/**`],
      [
        ...aliasGlobs('api/services', 'api/domain', 'api/infra'),
        ...pkgGlobs('inferql'),
        'node:*',
      ],
      'A handler only maps HTTP to one usecase. Services, the domain, infra and the database belong behind the usecase.',
      [],
      [parentImport],
    ),
    importBoundary(
      [`${backend}/usecases/**`],
      [...aliasGlobs('api/handlers', 'api/infra'), ...pkgGlobs('inferql', 'hono'), 'node:*'],
      'A usecase calls services and the domain. HTTP (hono) belongs to the handler, the database (infra, inferql) behind a service.',
      [],
      [parentImport],
    ),
    importBoundary(
      [`${backend}/services/**`],
      [...aliasGlobs('api/handlers', 'api/usecases', 'api/domain'), ...pkgGlobs('hono'), 'node:*'],
      'A service does one piece of I/O through infra. Decisions belong to the domain, asked by the usecase; HTTP to the handler.',
      [],
      [parentImport],
    ),
    importBoundary(
      [`${backend}/infra/**`],
      [
        ...aliasGlobs('api/handlers', 'api/usecases', 'api/services', 'api/domain'),
        ...pkgGlobs('hono', 'effect'),
        'node:*',
      ],
      'infra opens the database and nothing more: the tables and the sample threads are made by `pnpm db:reset`. The layers above it import it, never the other way.',
      [],
      [parentImport],
    ),
    importBoundary(
      [`${backend}/errors/**`],
      [...aliasGlobs('api'), ...pkgGlobs('hono', 'inferql', 'valibot'), 'node:*'],
      'errors/ is a leaf: every layer imports it, and it imports nothing of the app.',
      [],
      [parentImport],
    ),
    importBoundary(
      [`${backend}/index.ts`],
      [
        ...aliasGlobs('api/usecases', 'api/services', 'api/domain', 'api/infra'),
        ...pkgGlobs('inferql'),
      ],
      'src/api/index.ts registers the handlers on the app. What they do belongs behind them.',
      [],
      [parentImport],
    ),
  ]

  // The front reaches the API over HTTP only (the generated hooks and client): a backend module
  // imported here would end in the bundle of the browser. The schemas of src/api/components are
  // the API's (its handlers validate with them): a form writes its own.
  const backendFromFront = [...aliasGlobs('api'), ...pkgGlobs('inferql', 'effect'), 'node:*']
  const frontOverride = importBoundary(
    front,
    backendFromFront,
    'The front talks to the API over HTTP: the hooks of @/hooks, the client of @/lib. A module of the backend, the schemas of @/api/components included, would end in the bundle of the browser: a form writes its own schema.',
    [],
    [parentImport],
  )

  // A page composes features: it fetches nothing itself.
  const routesOverride = importBoundary(
    ['src/routes/**'],
    [...backendFromFront, ...aliasGlobs('hooks', 'lib')],
    'A page (src/routes) composes features and fetches nothing itself: the hooks belong to src/features.',
    [],
    [parentImport],
  )

  // src/components/ui holds pure parts: the same props render the same markup. Data, state,
  // navigation and the contract belong to src/features.
  const uiBoundary = [
    ...backendFromFront,
    ...aliasGlobs('hooks', 'lib', 'features', 'routes'),
    ...pkgGlobs('hono-client-router', 'swr', 'valibot'),
  ]
  const uiMessage =
    'src/components/ui holds pure parts: props in, markup out. Data, state, navigation and the schemas belong to src/features.'
  const impureHooks: RestrictedPath[] = ['hono/jsx/dom', 'hono/jsx', 'react'].map((name) => ({
    name,
    importNames: [
      'useState',
      'useReducer',
      'useRef',
      'useContext',
      'useTransition',
      'useDeferredValue',
      'useActionState',
      'useOptimistic',
      'useSyncExternalStore',
      'useImperativeHandle',
    ],
    message:
      'src/components/ui holds pure parts: the same props render the same markup. Keep state and refs in src/features and pass the result in as props.',
  }))
  const uiOverride = importBoundary(
    ['src/components/ui/**'],
    uiBoundary,
    uiMessage,
    impureHooks,
    [parentImport],
  )
  const lint: OxlintConfig = {
    plugins,
    jsPlugins: ['inferql/oxlint', './lint/custom.js'],
    categories,
    ignorePatterns: ignored,
    rules,
    options: lintOptions,
    overrides: [
      ...layerOverrides,
      frontOverride,
      routesOverride,
      uiOverride,
      {
        files: ['src/**'],
        rules: {
          'custom/no-let': 'error',
          'custom/no-array-mutation': 'error',
          'custom/no-property-assignment': 'error',
          'custom/no-return-type': 'error',
          'no-nested-ternary': 'error',
          // `as` hides what the code returns: no assertion but `as const` (`satisfies` checks).
          'typescript/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
          // The environment is read once, by the config files, not by the app.
          'no-restricted-globals': ['error', 'process'],
        },
      },
      {
        files: [`${backend}/**`],
        rules: {
          'custom/logic-camel-case': 'error',
          'custom/layer-namespace-alias': 'error',
          'custom/require-as-const': 'error',
          'custom/no-throw': 'error',
          'custom/no-try-catch': 'error',
          'custom/match-exhaustive': 'error',
          'custom/match-effect-names': 'error',
          'custom/catch-must-log': 'error',
          'custom/no-class': 'error',
          'custom/effect-run-at-edge': 'error',
        },
      },
      {
        files: [`${backend}/infra/**`],
        rules: { 'custom/require-tsdoc': 'error' },
      },
      {
        files: [`${backend}/handlers/**`],
        rules: {
          'custom/handler-one-usecase': 'error',
          'custom/require-tsdoc': 'error',
          'custom/require-sequence-diagram': 'error',
          'custom/sequence-diagram-calls': 'error',
          // The param and header schemas of a handler are generated from main.tsp (takibi-hono):
          // neither their pipes, their regular expressions, nor the function that answers the
          // message of a missing key (x-required-message, a nested ternary) are written here.
          'custom/schema-readonly': 'off',
          'require-unicode-regexp': 'off',
          'no-nested-ternary': 'off',
        },
      },
      {
        files: [`${backend}/usecases/**`],
        rules: {
          'custom/no-usecase-to-usecase': 'error',
          'custom/layer-function-shape': 'error',
          'custom/require-tsdoc': 'error',
          'custom/require-sequence-diagram': 'error',
          'custom/sequence-diagram-calls': 'error',
          'custom/effect-generator-style': 'error',
        },
      },
      {
        files: [`${backend}/services/**`],
        rules: {
          'custom/no-service-to-service': 'error',
          'custom/layer-function-shape': 'error',
          'custom/require-tsdoc': 'error',
          'custom/require-er-diagram': 'error',
          'custom/service-db-in-try': 'error',
          'custom/effect-generator-style': 'error',
        },
      },
      {
        // The domain: pure functions (lint/custom.js pure-*).
        files: [`${backend}/domain/**`],
        rules: {
          'custom/layer-function-shape': 'error',
          'custom/require-tsdoc': 'error',
          'custom/pure-import-allowlist': 'error',
          'custom/pure-no-nondeterminism': 'error',
          'custom/pure-no-side-effects': 'error',
          'custom/pure-require-test': 'error',
        },
      },
      {
        files: [`${backend}/usecases/**`, `${backend}/domain/**`],
        rules: { 'custom/domain-only-from-usecases': 'off' },
      },
      {
        files: front,
        rules: { 'custom/front-no-fetch': 'error', 'custom/front-no-cross-feature': 'error' },
      },
      {
        // The type of c.render() is an augmentation of Hono's ContextRenderer interface, which
        // only an interface (with its call signature) can extend.
        files: ['src/global.d.ts'],
        rules: { 'typescript/prefer-function-type': 'off' },
      },
    ],
  }

  const fmt: OxfmtConfig = {
    ignorePatterns: [...ignored, 'pnpm-lock.yaml', 'prisma/**'],
    printWidth: 100,
    singleQuote: true,
    semi: false,
    sortImports: {},
  }

  return { lint, fmt }
}
