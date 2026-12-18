// The lint rules of this project: an oxlint JS plugin, whose rules are written as ESLint rules.
// They check what a glob of the config cannot: the code itself. After lint/custom.js of
// https://github.com/nakita628/hakodate-developer-conference-2026, for valibot (not Zod),
// defineHandler of Hono (not OpenAPIHono routes), hono/jsx (not React) and inferql's sql().
// lint/preset.ts turns each rule on for the files it is about.
//
// 1. Schemas (valibot): the contract, readable by people and AI
//   schema-pascal-case          a schema is named in PascalCase, like the type it describes
//   schema-readonly             every object / array / tuple / record schema, nested ones too, is v.pipe(..., v.readonly())
// 2. Names
//   logic-camel-case            other names are camelCase (UPPER_SNAKE for a constant), in src/api
//   layer-namespace-alias       a layer barrel is imported as <Module><Layer> (ThreadService), and used only for what that module exports
// 3. Layers (handler -> usecase -> service -> infra, usecase -> domain) and the HTTP edge
//   no-usecase-to-usecase       a usecase does not import another usecase
//   no-service-to-service       a service does not import another service
//   domain-only-from-usecases   only usecases (and the domain itself) import the domain
//   handler-one-usecase         a handler calls exactly one usecase
//   effect-run-at-edge          Effect.run* only in handlers
//   service-db-in-try           a service uses sql only inside Effect.try
//   front-no-fetch              the front reaches the API through src/hooks and src/lib, never fetch
//   front-no-cross-feature      a feature does not import another feature
// 4. Pure functions (src/api/domain): the same input always gives the same output
//   pure-import-allowlist       they import valibot and files of their own folder only
//   pure-no-nondeterminism      no clock, no randomness
//   pure-no-side-effects        no I/O, no timers, no async
//   pure-require-test           every file has a .test.ts beside it
// 5. No mutation: a value is made once
//   no-let                      no let
//   no-array-mutation           no push / sort / splice ...
//   no-property-assignment      no obj.x = ... / delete obj.x (ref.current excepted)
//   require-as-const            what the backend returns, and a table of constants, is `as const`
// 6. Failures in the type, never hidden
//   no-throw                    the backend fails with Effect.fail, never throw
//   no-try-catch                the backend names failures with Effect.try, never try / catch
//   match-exhaustive            Match.value(...).pipe(...) ends with Match.exhaustive; no Match.orElse
//   match-effect-names          Effect.matchEffect takes `data` on success and `error` on failure
//   catch-must-log              a failure that is caught is logged or turned into another failure
// 7. One shape
//   layer-function-shape        a usecase / service / domain function takes nothing, or exactly `input: v.InferOutput<typeof <Fn>Input>`
//   no-class                    in src/api, a class is only a Data.TaggedError of errors/
//   no-return-type              return types are inferred (a type predicate excepted)
// 8. Documentation: TSDoc and mermaid diagrams
//   require-tsdoc               an exported backend function has a TSDoc (@param input.<field>, @returns, @example by layer)
//   require-sequence-diagram    a handler and a usecase have a sequence diagram
//   sequence-diagram-calls      the calls a sequence diagram names are calls of the code
//   require-er-diagram          a service has a mermaid diagram, an erDiagram when it touches the database

import { existsSync, readFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'

const TEST_FILE = /\.test\.tsx?$/
const INDEX_FILE = /(^|[\\/])index\.tsx?$/
const PASCAL_CASE = /^[A-Z][A-Za-z0-9]*$/
const CAMEL_CASE = /^[a-z][A-Za-z0-9]*$/
const UPPER_SNAKE = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/

/** The folder of src/api that a file is in ('usecases', ...), 'index' for src/api/index.ts, or null. */
function apiLayer(filename) {
  if (/[\\/]src[\\/]api[\\/]index\.tsx?$/.test(filename)) return 'index'
  return /[\\/]src[\\/]api[\\/]([^\\/]+)[\\/]/.exec(filename)?.[1] ?? null
}

/** Whether the range of node a is inside the range of node b. */
function within(a, b) {
  return a.range[0] >= b.range[0] && a.range[1] <= b.range[1]
}

// ---------------------------------------------------------------------------
// valibot
// ---------------------------------------------------------------------------

/** The name of a call of valibot, `v.name(...)`, or null. */
function valibotCall(node) {
  if (node?.type !== 'CallExpression') return null
  const callee = node.callee
  if (
    callee.type !== 'MemberExpression' ||
    callee.computed ||
    callee.object.type !== 'Identifier' ||
    callee.object.name !== 'v' ||
    callee.property.type !== 'Identifier'
  ) {
    return null
  }
  return callee.property.name
}

/** The functions of valibot that make a schema (not v.parse, v.safeParse, ...). */
const SCHEMA_FUNCTIONS = new Set([
  'any',
  'array',
  'bigint',
  'blob',
  'boolean',
  'custom',
  'date',
  'enum',
  'exactOptional',
  'fallback',
  'file',
  'instance',
  'intersect',
  'lazy',
  'literal',
  'looseObject',
  'looseTuple',
  'map',
  'nonNullable',
  'nonNullish',
  'nonOptional',
  'null',
  'nullable',
  'nullish',
  'number',
  'object',
  'objectWithRest',
  'omit',
  'optional',
  'partial',
  'pick',
  'picklist',
  'pipe',
  'record',
  'required',
  'set',
  'strictObject',
  'strictTuple',
  'string',
  'tuple',
  'tupleWithRest',
  'undefinedable',
  'union',
  'unknown',
  'variant',
])

/** The schemas of a value that could be changed in place: they need v.readonly(). */
const CONTAINER_SCHEMAS = new Set([
  'array',
  'looseObject',
  'looseTuple',
  'object',
  'objectWithRest',
  'record',
  'strictObject',
  'strictTuple',
  'tuple',
  'tupleWithRest',
])

const OBJECT_SCHEMAS = new Set(['looseObject', 'object', 'strictObject'])

/** The keys of the object of `v.pipe(v.object({ ... }), ...)` (or of `v.object({ ... })`). */
function objectKeys(init) {
  const object = valibotCall(init) === 'pipe' ? init.arguments[0] : init
  if (!OBJECT_SCHEMAS.has(valibotCall(object) ?? '')) return null
  const shape = object.arguments[0]
  if (shape?.type !== 'ObjectExpression') return null
  return shape.properties
    .filter((property) => property.type === 'Property' && property.key.type === 'Identifier')
    .map((property) => property.key.name)
}

/** Whether init is `v.pipe(v.object({ ... }), ..., v.readonly())`. */
function isReadonlyObjectPipe(init) {
  if (valibotCall(init) !== 'pipe') return false
  const first = init.arguments[0]
  const last = init.arguments.at(-1)
  return OBJECT_SCHEMAS.has(valibotCall(first) ?? '') && valibotCall(last) === 'readonly'
}

/** The X of the type `v.InferOutput<typeof X>` of a parameter, or null. */
function inferOutputName(param) {
  const type = param?.typeAnnotation?.typeAnnotation
  if (type?.type !== 'TSTypeReference') return null
  const name = type.typeName
  if (
    name?.type !== 'TSQualifiedName' ||
    name.left.type !== 'Identifier' ||
    name.left.name !== 'v' ||
    name.right.name !== 'InferOutput'
  ) {
    return null
  }
  const [query] = type.typeArguments?.params ?? []
  if (query?.type !== 'TSTypeQuery' || query.exprName.type !== 'Identifier') return null
  return query.exprName.name
}

// ---------------------------------------------------------------------------
// Effect
// ---------------------------------------------------------------------------

/** The name of `Object.name` when callee is that member of the given object, or null. */
function memberOf(callee, object) {
  if (
    callee?.type === 'MemberExpression' &&
    !callee.computed &&
    callee.object.type === 'Identifier' &&
    callee.object.name === object &&
    callee.property.type === 'Identifier'
  ) {
    return callee.property.name
  }
  return null
}

/** The methods of Effect that chain steps as an expression, where Effect.gen reads top-down. */
const EFFECT_COMBINATORS = new Set([
  'andThen',
  'as',
  'flatMap',
  'map',
  'mapError',
  'match',
  'matchEffect',
  'orElse',
  'orElseSucceed',
  'tap',
  'tapError',
  'zip',
  'zipLeft',
  'zipRight',
  'zipWith',
])

/** The methods of Effect that catch a failure. */
const EFFECT_CATCHERS = new Set([
  'catch',
  'catchAll',
  'catchAllCause',
  'catchCause',
  'catchIf',
  'catchSome',
  'catchTag',
  'catchTags',
  'ignore',
  'orElse',
  'orElseSucceed',
])

// ---------------------------------------------------------------------------
// TSDoc
// ---------------------------------------------------------------------------

/** The TSDoc (/** ... *\/) that ends right before node, or null. */
function leadingTsdoc(context, node) {
  return tsdocBefore(context.sourceCode.text.slice(0, node.range[0]).trimEnd())
}

/** The TSDoc that ends the text, or null (a plain /* ... *\/ comment is not one). */
function tsdocBefore(text) {
  if (!text.endsWith('*/')) return null
  const open = text.lastIndexOf('/**')
  if (open === -1 || text.indexOf('*/', open + 3) !== text.length - 2) return null
  return text.slice(open)
}

/** The function of `defineHandler({ ... })(fn)`, or null. */
function definedHandler(node) {
  if (
    node?.type === 'CallExpression' &&
    node.callee.type === 'CallExpression' &&
    node.callee.callee.type === 'Identifier' &&
    node.callee.callee.name === 'defineHandler'
  ) {
    return node.arguments[0] ?? null
  }
  return null
}

/**
 * The exported functions of an export: `export function f`, `export const f = () => ...`, and
 * a handler, `export const fHandler = defineHandler({ ... })(fn)`.
 */
function exportedFunctions(node) {
  const declaration = node.declaration
  if (declaration?.type === 'FunctionDeclaration' && declaration.id !== null) {
    return [{ name: declaration.id.name, id: declaration.id, fn: declaration, node }]
  }
  if (declaration?.type !== 'VariableDeclaration') return []
  return declaration.declarations.flatMap((declarator) => {
    const init = declarator.init
    const fn =
      init?.type === 'ArrowFunctionExpression' || init?.type === 'FunctionExpression'
        ? init
        : definedHandler(init)
    return declarator.id.type === 'Identifier' && fn !== null
      ? [{ name: declarator.id.name, id: declarator.id, fn, node }]
      : []
  })
}

/**
 * The calls a sequence diagram names: the camelCase name a message (`A->>B: name`) or a note
 * (`Note over A: name`) starts with. A return (`B-->>A: ...`) names none.
 */
function diagramCalls(doc) {
  return new Set(
    Array.from(
      doc.matchAll(/(?:[^-]->>\+?\w+|Note over [\w,]+): ([a-z]+[A-Z][A-Za-z0-9]*)/gu),
      (match) => match[1],
    ),
  )
}

// ---------------------------------------------------------------------------
// The layer barrels (layer-namespace-alias)
// ---------------------------------------------------------------------------

const LAYER_BARRELS = [
  { specifier: '@/api/usecases', dir: 'usecases', suffix: 'UseCase' },
  { specifier: '@/api/services', dir: 'services', suffix: 'Service' },
  { specifier: '@/api/domain', dir: 'domain', suffix: 'Domain' },
]

/** The names a module exports (export function / const), read once per file. */
const moduleExportsCache = new Map()
function moduleExports(file) {
  const cached = moduleExportsCache.get(file)
  if (cached !== undefined) return cached
  const names = new Set(
    Array.from(
      readFileSync(file, 'utf8').matchAll(/export\s+(?:async\s+)?(?:function\*?|const)\s+(\w+)/gu),
      (match) => match[1],
    ),
  )
  moduleExportsCache.set(file, names)
  return names
}

// ---------------------------------------------------------------------------
// The rules
// ---------------------------------------------------------------------------

/** A rule that reports every node a visitor picks, with one message. */
function reportAll(description, message, visitors) {
  return {
    meta: { docs: { description } },
    create(context) {
      return Object.fromEntries(
        Object.entries(visitors).map(([type, pick]) => [
          type,
          (node) => {
            const target = pick(node, context)
            if (target !== null && target !== undefined) {
              context.report({
                node: target,
                message: typeof message === 'function' ? message(target, node) : message,
              })
            }
          },
        ]),
      )
    },
  }
}

const plugin = {
  meta: { name: 'custom' },
  rules: {
    // =======================================================================
    // 1. Schemas (valibot)
    // =======================================================================

    // Purpose: tell a schema from a value by its name. A schema is a shape, named like a type.
    //   NG: const threadInput = v.object({ ... })
    //   OK: const ThreadInput = v.object({ ... })
    'schema-pascal-case': reportAll(
      'a valibot schema is named in PascalCase',
      (id) =>
        `Name the schema \`${id.name}\` in PascalCase (\`${id.name.charAt(0).toUpperCase()}${id.name.slice(1)}\`): a schema is a shape, like a type, and its name tells it from a value.`,
      {
        VariableDeclarator: (node) =>
          node.id.type === 'Identifier' &&
          SCHEMA_FUNCTIONS.has(valibotCall(node.init) ?? '') &&
          !PASCAL_CASE.test(node.id.name)
            ? node.id
            : null,
      },
    ),

    // Purpose: what a schema lets through cannot be changed afterwards, at any depth.
    //   valibot's v.readonly() makes the output readonly at the depth it is piped at: an array of
    //   objects needs it on the array and on the object.
    //   NG: v.object({ comments: v.array(v.object({ ... })) })
    //   OK: v.pipe(v.object({ comments: v.pipe(v.array(v.pipe(v.object({ ... }), v.readonly())), v.readonly()) }), v.readonly())
    'schema-readonly': {
      meta: { docs: { description: 'object, array, tuple and record schemas end with v.readonly()' } },
      create(context) {
        const wrapped = new Set()
        // v.pipe(v.pipe(v.array(...), v.minLength(1)), v.readonly()) wraps the array too.
        function wrap(node) {
          wrapped.add(node)
          if (valibotCall(node) === 'pipe' && node.arguments.length > 0) wrap(node.arguments[0])
        }
        return {
          CallExpression(node) {
            const name = valibotCall(node)
            if (name === 'pipe' && valibotCall(node.arguments.at(-1)) === 'readonly') {
              wrap(node.arguments[0])
            }
            if (name === null || !CONTAINER_SCHEMAS.has(name) || wrapped.has(node)) return
            context.report({
              node,
              message: `Wrap \`v.${name}(...)\` in \`v.pipe(v.${name}(...), v.readonly())\`. What a schema lets through is readonly at every depth, so no layer can change what it was given.`,
            })
          },
        }
      },
    },

    // =======================================================================
    // 2. Names
    // =======================================================================

    // Purpose: one naming for logic: camelCase for values and functions, UPPER_SNAKE for a
    //   module constant. PascalCase is for schemas (schema-pascal-case), classes and types.
    //   NG: const Rows = sql('...')            function ReadRows() {}
    //   OK: const rows = sql('...')            function readRows() {}      const DATABASE_FILE = 'data.db'
    'logic-camel-case': {
      meta: { docs: { description: 'values and functions are camelCase, constants UPPER_SNAKE' } },
      create(context) {
        function check(id, constant) {
          if (CAMEL_CASE.test(id.name) || (constant && UPPER_SNAKE.test(id.name))) return
          context.report({
            node: id,
            message: `Name \`${id.name}\` in camelCase${constant ? ' (or UPPER_SNAKE for a constant)' : ''}. PascalCase is for schemas, classes and types.`,
          })
        }
        return {
          FunctionDeclaration(node) {
            if (node.id !== null) check(node.id, false)
          },
          VariableDeclarator(node) {
            if (node.id.type !== 'Identifier') return
            if (SCHEMA_FUNCTIONS.has(valibotCall(node.init) ?? '')) return
            const init =
              node.init?.type === 'TSAsExpression' ? node.init.expression : node.init
            const constant =
              init?.type === 'Literal' ||
              init?.type === 'TemplateLiteral' ||
              init?.type === 'ObjectExpression' ||
              init?.type === 'ArrayExpression'
            check(node.id, constant)
          },
        }
      },
    },

    // Purpose: read `ThreadService.readThreadRows(...)` and know the file: services/threads.ts.
    //   The alias of a layer barrel names the module, and what it calls is exported by that module.
    //   NG: import * as Services from '@/api/services'
    //   NG: import * as ThreadService from '@/api/services'; ThreadService.readCommentRow(...)  // in comments.ts
    //   OK: import * as CommentService from '@/api/services'; CommentService.readCommentRow(...)
    'layer-namespace-alias': {
      meta: { docs: { description: 'a layer barrel alias names the module of what it calls' } },
      create(context) {
        const apiRoot = /^(.*[\\/]src[\\/]api)[\\/]/u.exec(context.filename)?.[1]
        if (apiRoot === undefined) return {}
        const aliases = new Map()
        return {
          ImportDeclaration(node) {
            const layer = LAYER_BARRELS.find((barrel) => barrel.specifier === node.source.value)
            if (layer === undefined) return
            for (const specifier of node.specifiers) {
              if (specifier.type !== 'ImportNamespaceSpecifier') {
                context.report({
                  node: specifier,
                  message: `Import the barrel as a namespace named after the module: \`import * as <Module>${layer.suffix} from '${layer.specifier}'\`, so a call shows which file it is in.`,
                })
                continue
              }
              const name = specifier.local.name
              const base = name.slice(0, -layer.suffix.length)
              const stem = base.charAt(0).toLowerCase() + base.slice(1)
              const file = name.endsWith(layer.suffix)
                ? [stem, `${stem}s`]
                    .map((candidate) => resolve(apiRoot, layer.dir, `${candidate}.ts`))
                    .find((candidate) => existsSync(candidate))
                : undefined
              if (file === undefined || base === '') {
                context.report({
                  node: specifier,
                  message: `Name the alias after the module: \`<Module>${layer.suffix}\` for src/api/${layer.dir}/<module>.ts or <module>s.ts (\`${name}\` names none).`,
                })
                continue
              }
              aliases.set(name, file)
            }
          },
          MemberExpression(node) {
            if (node.object.type !== 'Identifier' || node.property.type !== 'Identifier') return
            const file = aliases.get(node.object.name)
            if (file === undefined || moduleExports(file).has(node.property.name)) return
            context.report({
              node,
              message: `\`${node.object.name}.${node.property.name}\` is not exported by ${relative(dirname(dirname(apiRoot)), file)}. Import it under the alias of the module that defines it.`,
            })
          },
        }
      },
    },

    // =======================================================================
    // 3. Layers and the HTTP edge
    // =======================================================================

    // Purpose: usecases sit side by side, each owning one request. A usecase that calls another
    //   makes both unreadable alone. Share a step by moving it down: I/O into a service, a
    //   decision into the domain.
    //   NG: usecases/comments.ts: import { readThread } from './threads'
    //   OK: usecases/comments.ts: import * as ThreadService from '@/api/services'
    'no-usecase-to-usecase': reportAll(
      'a usecase does not import another usecase',
      (source) =>
        `A usecase may not import another usecase (\`${source.value}\`). Move the shared step down: I/O into a service, a decision into the domain.`,
      {
        ImportDeclaration: (node) =>
          node.source.value.startsWith('./') || /(^|\/)usecases(\/|$)/u.test(node.source.value)
            ? node.source
            : null,
      },
    ),

    // Purpose: a service does one piece of I/O; combining them is what a usecase does, so the
    //   usecase shows everything a request touches.
    //   NG: services/comments.ts: import { bumpThread } from './threads'
    //   OK: usecases/comments.ts calls CommentService.createCommentRow, then ThreadService.bumpThread
    'no-service-to-service': reportAll(
      'a service does not import another service',
      (source) =>
        `A service may not import another service (\`${source.value}\`). Call both from the usecase, so it shows every piece of I/O of the request.`,
      {
        ImportDeclaration: (node) =>
          node.source.value.startsWith('./') || /(^|\/)services(\/|$)/u.test(node.source.value)
            ? node.source
            : null,
      },
    ),

    // Purpose: decisions are made in one place, the usecase, which asks the domain. A handler or
    //   a service that asks the domain makes decisions outside of the usecase.
    //   NG: services/threads.ts: import * as ThreadDomain from '@/api/domain'
    //   OK: usecases/threads.ts: import * as ThreadDomain from '@/api/domain'
    'domain-only-from-usecases': reportAll(
      'only usecases and the domain import the domain',
      'Only usecases (and the domain itself) may import the domain. Ask the usecase for the decision instead; it is where every decision of a request is made.',
      {
        ImportDeclaration: (node) =>
          /^@\/api\/domain(\/|$)/u.test(node.source.value) ? node.source : null,
      },
    ),

    // Purpose: a handler maps HTTP to one usecase and back, nothing else. Two usecases in a
    //   handler are a usecase written in the handler; none is logic written in the handler.
    //   NG: defineHandler(...)(async () => { ...ThreadUseCase.readThread(...); ...CommentUseCase.createComment(...) })
    //   OK: defineHandler(...)(async (_c, { param }) => Effect.runPromise(Effect.matchEffect(ThreadUseCase.readThread({ id: param.id }), { ... })))
    'handler-one-usecase': {
      meta: { docs: { description: 'a handler calls exactly one usecase' } },
      create(context) {
        const handlers = []
        return {
          CallExpression(node) {
            const fn = definedHandler(node)
            if (fn !== null) {
              handlers.push({ fn, calls: new Set() })
              return
            }
            const callee = node.callee
            if (
              callee.type !== 'MemberExpression' ||
              callee.object.type !== 'Identifier' ||
              !callee.object.name.endsWith('UseCase') ||
              callee.property.type !== 'Identifier'
            ) {
              return
            }
            for (const handler of handlers) {
              if (within(node, handler.fn)) {
                handler.calls.add(`${callee.object.name}.${callee.property.name}`)
              }
            }
          },
          'Program:exit'() {
            for (const { fn, calls } of handlers) {
              if (calls.size === 1) continue
              context.report({
                node: fn,
                message:
                  calls.size === 0
                    ? 'This handler calls no usecase. A handler only maps HTTP to one usecase and back: put what it does in a usecase.'
                    : `This handler calls ${calls.size} usecases (${[...calls].join(', ')}). One request is one usecase: combine them in one, so the handler only maps its result to HTTP.`,
              })
            }
          },
        }
      },
    },

    // Purpose: an Effect runs only where its failures become HTTP: in the handlers. Run anywhere
    //   else, a failure leaves the type early.
    //   NG: usecases/threads.ts: const rows = Effect.runSync(ThreadService.readThreadRows(...))
    //   OK: usecases/threads.ts: const rows = yield* ThreadService.readThreadRows(...)
    'effect-run-at-edge': {
      meta: { docs: { description: 'Effects run only at the HTTP edge' } },
      create(context) {
        const layer = apiLayer(context.filename)
        if (TEST_FILE.test(context.filename) || layer === 'handlers') return {}
        return {
          CallExpression(node) {
            const method = memberOf(node.callee, 'Effect')
            if (method === null || !method.startsWith('run')) return
            context.report({
              node,
              message: `\`Effect.${method}\` outside the HTTP edge. Return the Effect and compose it with \`yield*\`: only handlers run Effects, so every failure stays in the type until a handler maps it to a status.`,
            })
          },
        }
      },
    },

    // Purpose: Effect is written like async / await: steps in Effect.gen with yield* and if.
    //   Combinators chained with pipe hide the branches inside expressions.
    //   NG: ThreadService.readThreadRows(input).pipe(Effect.map(ThreadDomain.makeThread))
    //   OK: Effect.gen(function* () { const rows = yield* ThreadService.readThreadRows(input); ... })
    'effect-generator-style': reportAll(
      'Effect is written with yield* in Effect.gen, not with combinators',
      (callee) =>
        `Do not use \`Effect.${callee.property.name}\`. Write the steps in \`Effect.gen(function* () { ... })\` with \`yield*\` and plain \`if\`, so the code reads top to bottom like async / await.`,
      {
        CallExpression: (node) =>
          EFFECT_COMBINATORS.has(memberOf(node.callee, 'Effect') ?? '') ? node.callee : null,
      },
    ),

    // Purpose: a query that fails is a DatabaseError in the type, never an exception: a service
    //   uses sql only in the `try` of Effect.try.
    //   NG: export function readThreadRows(input) { const rows = sql('...'); return Effect.succeed(rows) }
    //   OK: export function readThreadRows(input) { return Effect.try({ try: () => sql('...'), catch: (cause) => new DatabaseError({ cause }) }) }
    'service-db-in-try': {
      meta: { docs: { description: 'a service uses sql only inside Effect.try' } },
      create(context) {
        const guarded = []
        const imports = []
        const uses = []
        return {
          ImportDeclaration(node) {
            imports.push(node)
          },
          CallExpression(node) {
            const method = memberOf(node.callee, 'Effect')
            if (method === 'try' || method === 'tryPromise') {
              const options = node.arguments[0]
              const run =
                options?.type === 'ObjectExpression'
                  ? options.properties.find(
                      (property) =>
                        property.type === 'Property' &&
                        property.key.type === 'Identifier' &&
                        property.key.name === 'try',
                    )
                  : undefined
              if (run !== undefined) guarded.push(run.value)
            }
          },
          Identifier(node) {
            if (node.name === 'sql') uses.push(node)
          },
          'Program:exit'() {
            for (const use of uses) {
              if ([...guarded, ...imports].some((range) => within(use, range))) continue
              context.report({
                node: use,
                message:
                  'Use `sql` inside the `try` of `Effect.try({ try, catch: (cause) => new DatabaseError({ cause }) })`, so a failed query is a DatabaseError in the type of the Effect.',
              })
            }
          },
        }
      },
    },

    // Purpose: the front reaches the API through the generated hooks and client, which are typed
    //   by the API. A fetch of its own is untyped, and is not cached by SWR.
    //   NG: const response = await fetch('/api/threads')
    //   OK: const { data } = useGetThreads()
    'front-no-fetch': reportAll(
      'the front does not call fetch',
      'Do not call fetch in the front. Use the hooks of src/hooks (or the client of src/lib): they are typed by the API, and SWR caches them.',
      {
        CallExpression: (node) =>
          (node.callee.type === 'Identifier' && node.callee.name === 'fetch') ||
          memberOf(node.callee, 'globalThis') === 'fetch' ||
          memberOf(node.callee, 'window') === 'fetch'
            ? node.callee
            : null,
      },
    ),

    // Purpose: features are side by side; a page (src/routes) puts them together. A feature
    //   that imports another can no longer be read or removed alone.
    //   NG: features/comments/components/CommentList.tsx: import { TagLinks } from '@/features/threads/components/TagLinks'
    //   OK: routes/threads/[id]/index.tsx renders ThreadHeader and CommentList; what both need goes in src/components/ui
    'front-no-cross-feature': {
      meta: { docs: { description: 'a feature does not import another feature' } },
      create(context) {
        const own = /[\\/]src[\\/]features[\\/]([^\\/]+)[\\/]/u.exec(context.filename)?.[1]
        if (own === undefined) return {}
        return {
          ImportDeclaration(node) {
            const other = /^@\/features\/([^/]+)/u.exec(node.source.value)?.[1]
            if (other === undefined || other === own) return
            context.report({
              node: node.source,
              message: `The feature \`${own}\` may not import the feature \`${other}\`. Put them together in a page of src/routes; move what both need to src/components/ui.`,
            })
          },
        }
      },
    },

    // =======================================================================
    // 4. Pure functions (src/api/domain)
    // =======================================================================

    // Purpose: a pure function depends on nothing that does I/O. Allow-listing (not
    //   deny-listing) keeps a new library from slipping in.
    //   NG: domain/thread.ts: import { sql } from '@/api/infra'
    //   OK: domain/thread.ts: import * as v from 'valibot' / import { toIsoTime } from './time'
    'pure-import-allowlist': reportAll(
      'pure functions import valibot and their own folder only',
      (source) =>
        `A pure function may import \`valibot\` and files of its own folder (\`./x\`) only, not \`${source.value}\`. Whatever does I/O stays in a service; pass its result in as input.`,
      {
        ImportDeclaration: (node, context) => {
          const source = node.source.value
          const allowed =
            source === 'valibot' ||
            /^\.\/[^/]+$/u.test(source) ||
            (TEST_FILE.test(context.filename) && source === 'vite-plus/test')
          return allowed ? null : node.source
        },
      },
    ),

    // Purpose: the same input always gives the same output: no clock, no randomness. Pass the
    //   time or the id in as input.
    //   NG: const createdAt = new Date()
    //   OK: input.createdAt
    'pure-no-nondeterminism': reportAll(
      'pure functions read no clock and no randomness',
      'A pure function reads no clock and no randomness: the same input must give the same output. Take the value as input, made by the caller.',
      {
        NewExpression: (node) =>
          node.callee.type === 'Identifier' && node.callee.name === 'Date' ? node : null,
        CallExpression: (node) =>
          memberOf(node.callee, 'Date') === 'now' ||
          memberOf(node.callee, 'Math') === 'random' ||
          memberOf(node.callee, 'performance') === 'now' ||
          ['randomUUID', 'getRandomValues'].includes(memberOf(node.callee, 'crypto'))
            ? node
            : null,
      },
    ),

    // Purpose: a pure function does no I/O, sets no timer and is not async: it computes.
    //   NG: console.log(thread) / await fetch(...) / setTimeout(...)
    //   OK: return makeThread(input)
    'pure-no-side-effects': reportAll(
      'pure functions do no I/O, set no timer and are not async',
      'A pure function does no I/O, sets no timer and is not async. Do it in a service, or in the front, and pass the result in as input.',
      {
        Identifier: (node) =>
          [
            'console',
            'document',
            'fetch',
            'globalThis',
            'localStorage',
            'process',
            'queueMicrotask',
            'requestAnimationFrame',
            'sessionStorage',
            'setInterval',
            'setTimeout',
            'window',
          ].includes(node.name)
            ? node
            : null,
        AwaitExpression: (node) => node,
        FunctionDeclaration: (node) => (node.async ? node : null),
        FunctionExpression: (node) => (node.async ? node : null),
        ArrowFunctionExpression: (node) => (node.async ? node : null),
      },
    ),

    // Purpose: a pure function is the easiest code to test: every file of them has its test.
    //   NG: domain/comment.ts alone
    //   OK: domain/comment.ts and domain/comment.test.ts
    'pure-require-test': {
      meta: { docs: { description: 'every file of pure functions has a .test.ts beside it' } },
      create(context) {
        const filename = context.filename
        if (TEST_FILE.test(filename) || INDEX_FILE.test(filename)) return {}
        const test = filename.replace(/\.tsx?$/u, '.test.ts')
        return {
          Program(node) {
            if (existsSync(test)) return
            context.report({
              node,
              message: `Add ${relative(dirname(filename), test)} beside this file: every pure function is tested with the inputs it decides on.`,
            })
          },
        }
      },
    },

    // =======================================================================
    // 5. No mutation
    // =======================================================================

    // Purpose: a name means one value. A value that changes is a new const.
    //   NG: let count = 0; for (...) count += 1
    //   OK: const count = rows.length
    'no-let': reportAll(
      'no let',
      'Do not use `let`. Make each value once, with `const`: compute it with an expression, or name the new value.',
      { VariableDeclaration: (node) => (node.kind === 'let' ? node : null) },
    ),

    // Purpose: an array that was given or returned stays as it is.
    //   NG: rows.push(row) / rows.sort()
    //   OK: [...rows, row] / rows.toSorted()
    'no-array-mutation': reportAll(
      'no methods that change an array in place',
      (property) =>
        `Do not change an array in place with \`.${property.name}()\`. Make a new one: spread, \`toSorted\`, \`toReversed\`, \`toSpliced\`, \`with\`, map or filter.`,
      {
        CallExpression: (node) =>
          node.callee.type === 'MemberExpression' &&
          node.callee.property.type === 'Identifier' &&
          ['copyWithin', 'fill', 'pop', 'push', 'reverse', 'shift', 'sort', 'splice', 'unshift'].includes(
            node.callee.property.name,
          )
            ? node.callee.property
            : null,
      },
    ),

    // Purpose: an object that was given or returned stays as it is. `ref.current` is how a
    //   component keeps a value between renders, and is allowed.
    //   NG: thread.title = title / delete thread.title
    //   OK: ({ ...thread, title })
    'no-property-assignment': {
      meta: { docs: { description: 'no assignment to a property, no delete' } },
      create(context) {
        const message =
          'Do not change an object in place. Make a new one (`{ ...value, key }`) and use that.'
        function isRef(member) {
          return member.property.type === 'Identifier' && member.property.name === 'current'
        }
        return {
          AssignmentExpression(node) {
            if (node.left.type === 'MemberExpression' && !isRef(node.left)) {
              context.report({ node: node.left, message })
            }
          },
          UpdateExpression(node) {
            if (node.argument.type === 'MemberExpression') context.report({ node, message })
          },
          UnaryExpression(node) {
            if (node.operator === 'delete') context.report({ node, message })
          },
        }
      },
    },

    // Purpose: what the backend returns, and a table of constants, is readonly in its type.
    //   NG: return { id: comment.id }
    //   OK: return { id: comment.id } as const
    'require-as-const': {
      meta: { docs: { description: 'returned literals and constant tables are as const' } },
      create(context) {
        const message =
          'Add `as const`: what the backend returns, and a table of constants, is readonly in its type.'
        function isLiteral(node) {
          return node?.type === 'ObjectExpression' || node?.type === 'ArrayExpression'
        }
        return {
          ReturnStatement(node) {
            if (isLiteral(node.argument)) context.report({ node: node.argument, message })
          },
          ArrowFunctionExpression(node) {
            if (isLiteral(node.body)) context.report({ node: node.body, message })
          },
          VariableDeclarator(node) {
            if (
              node.id.type === 'Identifier' &&
              UPPER_SNAKE.test(node.id.name) &&
              isLiteral(node.init)
            ) {
              context.report({ node: node.init, message })
            }
          },
        }
      },
    },

    // =======================================================================
    // 6. Failures in the type
    // =======================================================================

    // Purpose: an expected failure is a value in the type of the Effect, which the handler must
    //   map to a status (Match.exhaustive). A throw leaves the type, and ends as a 500.
    //   NG: if (rows === undefined) throw new Error('not found')
    //   OK: if (rows === undefined) return yield* Effect.fail(new NotFoundError({ message }))
    'no-throw': reportAll(
      'the backend does not throw',
      'Do not throw. Fail with `yield* Effect.fail(new XError(...))` (a Data.TaggedError of src/api/errors), so the failure is in the type and a handler maps it to a status.',
      { ThrowStatement: (node) => node },
    ),

    // Purpose: a failure is named where it happens: Effect.try({ try, catch }) turns what a
    //   library throws into an error of src/api/errors. try / catch makes the type forget it.
    //   NG: try { sql('...') } catch (error) { ... }
    //   OK: Effect.try({ try: () => sql('...'), catch: (cause) => new DatabaseError({ cause }) })
    'no-try-catch': reportAll(
      'the backend does not use try / catch',
      'Do not use try / catch. Use `Effect.try({ try, catch: (cause) => new XError({ cause }) })`, so the failure has a name and is in the type.',
      { TryStatement: (node) => node },
    ),

    // Purpose: every failure of a usecase is mapped to a status, and a new one fails to compile
    //   until it is: Match ends with Match.exhaustive, never with a catch-all.
    //   NG: Match.value(error).pipe(Match.tag('NotFoundError', ...), Match.orElse(() => ...))
    //   OK: Match.value(error).pipe(Match.tag('NotFoundError', ...), Match.tag('DatabaseError', ...), Match.exhaustive)
    'match-exhaustive': {
      meta: { docs: { description: 'Match.value(...).pipe(...) ends with Match.exhaustive' } },
      create(context) {
        return {
          MemberExpression(node) {
            if (memberOf(node, 'Match') !== 'orElse') return
            context.report({
              node,
              message:
                'Do not use `Match.orElse`: a catch-all hides a new failure. Match each tag and end with `Match.exhaustive`.',
            })
          },
          CallExpression(node) {
            const callee = node.callee
            if (
              callee.type !== 'MemberExpression' ||
              callee.property.type !== 'Identifier' ||
              callee.property.name !== 'pipe' ||
              memberOf(callee.object.callee, 'Match') !== 'value'
            ) {
              return
            }
            if (memberOf(node.arguments.at(-1), 'Match') === 'exhaustive') return
            context.report({
              node,
              message:
                'End `Match.value(...).pipe(...)` with `Match.exhaustive`, so a failure that is not matched is a type error.',
            })
          },
        }
      },
    },

    // Purpose: every handler reads the same: what a usecase succeeds with is `data`, what it
    //   fails with is `error`, whichever usecase it is.
    //   NG: Effect.matchEffect(ThreadUseCase.readThread(...), { onSuccess: (thread) => ..., onFailure: (e) => ... })
    //   OK: Effect.matchEffect(ThreadUseCase.readThread(...), { onSuccess: (data) => ..., onFailure: (error) => ... })
    'match-effect-names': {
      meta: { docs: { description: 'Effect.matchEffect takes `data` on success and `error` on failure' } },
      create(context) {
        const names = new Map([
          ['onSuccess', 'data'],
          ['onFailure', 'error'],
        ])
        return {
          CallExpression(node) {
            const method = memberOf(node.callee, 'Effect')
            if (method !== 'match' && method !== 'matchEffect') return
            const options = node.arguments.at(-1)
            if (options?.type !== 'ObjectExpression') return
            for (const property of options.properties) {
              if (property.type !== 'Property' || property.key.type !== 'Identifier') continue
              const name = names.get(property.key.name)
              const callback = property.value
              if (
                name === undefined ||
                (callback.type !== 'ArrowFunctionExpression' &&
                  callback.type !== 'FunctionExpression')
              ) {
                continue
              }
              const [param] = callback.params
              if (param?.type === 'Identifier' && param.name === name) continue
              context.report({
                node: param ?? callback,
                message: `Name the argument of \`${property.key.name}\` \`${name}\`, as in every handler.`,
              })
            }
          },
        }
      },
    },

    // Purpose: a failure that is caught is never dropped in silence: it is logged, or it becomes
    //   another failure.
    //   NG: Effect.catch(read(), () => Effect.succeed(null))
    //   OK: Effect.catch(read(), (error) => Effect.as(Effect.logError('read failed', error), null))
    'catch-must-log': reportAll(
      'a caught failure is logged or failed again',
      (callee) =>
        `\`Effect.${callee.property.name}\` drops a failure. Log it (\`Effect.logError\`) or fail with another one (\`Effect.fail\`) in the handler of the catch.`,
      {
        CallExpression: (node, context) => {
          const method = memberOf(node.callee, 'Effect')
          if (method === null || !EFFECT_CATCHERS.has(method)) return null
          // The handler is the last argument: Effect.catch(effect, handler) or, in a pipe,
          // Effect.catch(handler). Effect.ignore has none, and always drops the failure.
          const handler = node.arguments.at(-1)
          const caught =
            handler?.type === 'ArrowFunctionExpression' || handler?.type === 'FunctionExpression'
              ? context.sourceCode.getText(handler)
              : ''
          return /Effect\.(?:log\w*|fail\w*)\(/u.test(caught) ? null : node.callee
        },
      },
    ),

    // =======================================================================
    // 7. One shape
    // =======================================================================

    // Purpose: every function of usecases, services and domain has the same shape: no
    //   argument, or one `input` whose type is the output of a valibot schema named after the
    //   function, readonly. Anyone (and any AI) can copy one, and arguments cannot be swapped.
    //   NG: export function readThread(id: number)
    //   NG: export function readThread(input: { id: number })
    //   OK: const ReadThreadInput = v.pipe(v.object({ id: v.pipe(v.number(), v.brand('ThreadId')) }), v.readonly())
    //       export function readThread(input: v.InferOutput<typeof ReadThreadInput>)
    'layer-function-shape': {
      meta: {
        docs: { description: 'a layer function takes nothing or one valibot Input named after it' },
      },
      create(context) {
        const schemas = new Map()
        const functions = []
        return {
          VariableDeclarator(node) {
            if (node.id.type === 'Identifier' && node.init !== null) {
              schemas.set(node.id.name, node.init)
            }
          },
          ExportNamedDeclaration(node) {
            functions.push(...exportedFunctions(node))
          },
          'Program:exit'() {
            for (const { name, id, fn } of functions) {
              if (fn.params.length === 0) continue
              const expected = `${name.charAt(0).toUpperCase()}${name.slice(1)}Input`
              const [param, ...rest] = fn.params
              const schema =
                param.type === 'Identifier' && param.name === 'input' && rest.length === 0
                  ? inferOutputName(param)
                  : null
              const declare = `\`const ${expected} = v.pipe(v.object({ ... }), v.readonly())\``
              if (schema !== expected) {
                context.report({
                  node: id,
                  message: `\`${name}\` takes no argument, or exactly one: \`input: v.InferOutput<typeof ${expected}>\`, with ${declare} in this file.`,
                })
              } else if (!schemas.has(expected)) {
                context.report({ node: id, message: `Declare ${declare} in the file of \`${name}\`.` })
              } else if (!isReadonlyObjectPipe(schemas.get(expected))) {
                context.report({
                  node: id,
                  message: `\`${expected}\` must be ${declare}: an object, readonly, so \`${name}\` cannot change what it is given.`,
                })
              }
            }
          },
        }
      },
    },

    // Purpose: no classes in the backend: data is a plain object shaped by valibot, behavior is
    //   a function. The one class is a failure, a Data.TaggedError of src/api/errors.
    //   NG: class ThreadRepository { ... }
    //   OK: errors/index.ts: export class NotFoundError extends Data.TaggedError('NotFoundError')<{ ... }> {}
    'no-class': reportAll(
      'the backend has no class but the Data.TaggedError of errors/',
      'No classes in the backend: data is a plain object shaped by valibot, behavior a function. A failure is `class XError extends Data.TaggedError(...)` in src/api/errors.',
      {
        ClassDeclaration: (node, context) =>
          apiLayer(context.filename) === 'errors' &&
          memberOf(node.superClass?.callee, 'Data') === 'TaggedError'
            ? null
            : node,
        ClassExpression: (node) => node,
      },
    ),

    // Purpose: a return type is inferred from the code, never written: a written one can say
    //   more (or less) than the code returns. A type predicate (`x is T`) is the exception.
    //   NG: function momentumOf(count: number, elapsed: number): number
    //   OK: function momentumOf(count: number, elapsed: number)
    'no-return-type': reportAll(
      'return types are inferred',
      'Do not write the return type: let TypeScript infer it from what the function returns (`satisfies` checks a literal against a type).',
      Object.fromEntries(
        ['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression'].map((type) => [
          type,
          (node) =>
            node.returnType !== undefined &&
            node.returnType !== null &&
            node.returnType.typeAnnotation.type !== 'TSTypePredicate'
              ? node.returnType
              : null,
        ]),
      ),
    ),

    // =======================================================================
    // 8. Documentation
    // =======================================================================

    // Purpose: a reader (and an AI) reads the TSDoc of an exported backend function before its
    //   body. usecases and services describe every field of their Input and what they return;
    //   the domain also gives an example of input and output.
    //   NG: export function readThread(input: ...) { ... }   // no TSDoc
    //   OK: /** Reads a thread. @param input.id - The id of the thread @returns An Effect of ... */
    'require-tsdoc': {
      meta: { docs: { description: 'an exported backend function has a TSDoc' } },
      create(context) {
        const layer = apiLayer(context.filename)
        if (TEST_FILE.test(context.filename) || INDEX_FILE.test(context.filename)) return {}
        const tags = { domain: ['@returns', '@example'], services: ['@returns'], usecases: ['@returns'] }[
          layer
        ] ?? []
        const schemas = new Map()
        const pending = []
        return {
          VariableDeclarator(node) {
            if (node.id.type !== 'Identifier' || node.init === null) return
            const keys = objectKeys(node.init)
            if (keys !== null) schemas.set(node.id.name, keys)
          },
          ExportNamedDeclaration(node) {
            for (const fn of exportedFunctions(node)) pending.push(fn)
          },
          'Program:exit'() {
            for (const { name, fn, node } of pending) {
              const doc = leadingTsdoc(context, node)
              if (doc === null) {
                context.report({
                  node,
                  message: `\`${name}\` needs a TSDoc (/** ... */) right above it: what it does${tags.length > 0 ? `, with ${tags.map((tag) => `\`${tag}\``).join(', ')}` : ''}.`,
                })
                continue
              }
              const fields =
                tags.length > 0 ? (schemas.get(inferOutputName(fn.params[0])) ?? []) : []
              const missing = [
                ...tags.filter((tag) => !doc.includes(tag)),
                ...fields
                  .filter((field) => !new RegExp(`@param input\\.${field}\\b`, 'u').test(doc))
                  .map((field) => `@param input.${field}`),
              ]
              if (missing.length === 0) continue
              context.report({
                node,
                message: `The TSDoc of \`${name}\` is missing ${missing.map((tag) => `\`${tag}\``).join(', ')}: one \`@param input.<field> - ...\` per field of its Input, what it returns${layer === 'domain' ? ', and an example of input and output' : ''}.`,
              })
            }
          },
        }
      },
    },

    // Purpose: a handler and a usecase draw, in a sequence diagram, who they call, in which
    //   order, and where they fail (with the status a handler answers): one request is easier
    //   to review as a picture.
    //   NG: /** Reads a thread. */ export function readThread(...)
    //   OK: /** Reads a thread. ```mermaid sequenceDiagram U->>S: readThreadRows ... ``` */
    'require-sequence-diagram': {
      meta: { docs: { description: 'a handler and a usecase have a mermaid sequence diagram' } },
      create(context) {
        if (TEST_FILE.test(context.filename) || INDEX_FILE.test(context.filename)) return {}
        return {
          ExportNamedDeclaration(node) {
            for (const { name } of exportedFunctions(node)) {
              const doc = leadingTsdoc(context, node) ?? ''
              if (doc.includes('```mermaid') && doc.includes('sequenceDiagram')) continue
              context.report({
                node,
                message: `Add a mermaid sequence diagram (\`\`\`mermaid / sequenceDiagram) to the TSDoc of \`${name}\`: who it calls, in which order, and where it fails.`,
              })
            }
          },
        }
      },
    },

    // Purpose: a diagram that names a call the code no longer makes tells the reader a lie.
    //   NG: the diagram has `U->>S: readThreadRows`, the function never calls it
    //   OK: every camelCase name that a message or a note of the diagram starts with is in the function
    'sequence-diagram-calls': {
      meta: { docs: { description: 'the calls a sequence diagram names are in the code' } },
      create(context) {
        if (TEST_FILE.test(context.filename) || INDEX_FILE.test(context.filename)) return {}
        return {
          ExportNamedDeclaration(node) {
            for (const { name } of exportedFunctions(node)) {
              const doc = leadingTsdoc(context, node) ?? ''
              const body = context.sourceCode.getText(node)
              for (const call of diagramCalls(doc)) {
                if (call === name || new RegExp(`\\b${call}\\b`, 'u').test(body)) continue
                context.report({
                  node,
                  message: `The sequence diagram of \`${name}\` says it calls \`${call}\`, which the function never mentions. Make the diagram say what the code does.`,
                })
              }
            }
          },
        }
      },
    },

    // Purpose: before reading the SQL of a service, see the tables it works on: a service that
    //   touches the database draws them in an erDiagram (columns and keys).
    //   NG: /** Reads the threads. */ export function readThreadSummaryRows() { ... sql('...') ... }
    //   OK: /** ... ```mermaid erDiagram Thread ||--o{ Comment : "has" ... ``` */
    'require-er-diagram': {
      meta: { docs: { description: 'a service has a mermaid diagram, erDiagram for the database' } },
      create(context) {
        if (TEST_FILE.test(context.filename) || INDEX_FILE.test(context.filename)) return {}
        return {
          ExportNamedDeclaration(node) {
            for (const { name } of exportedFunctions(node)) {
              const doc = leadingTsdoc(context, node) ?? ''
              const touchesDb = /\bsql\s*[.(]/u.test(context.sourceCode.getText(node))
              if (doc.includes('```mermaid') && (!touchesDb || doc.includes('erDiagram'))) continue
              context.report({
                node,
                message: touchesDb
                  ? `\`${name}\` touches the database: draw the tables it works on, with their columns and keys, in a mermaid erDiagram in its TSDoc.`
                  : `Add a mermaid diagram (e.g. a flowchart) to the TSDoc of \`${name}\`: what goes in, what happens, what comes out.`,
              })
            }
          },
        }
      },
    },
  },
}

export default plugin
