import * as v from 'valibot'

const ToIsoTimeInput = v.pipe(v.object({ time: v.string() }), v.readonly())

/**
 * A time as SQLite writes it, in UTC without a zone (`2026-12-18 09:00:00`, with milliseconds
 * when the services write it), as the API sends it: ISO 8601 in UTC, the utcDateTime of main.tsp.
 *
 * @param input.time - The time of a DATETIME column
 * @returns The same time in ISO 8601, ending with `Z`
 * @example
 * ```ts
 * toIsoTime({ time: '2026-12-18 09:00:00' }) // => '2026-12-18T09:00:00Z'
 * toIsoTime({ time: '2026-12-18 09:00:00.250' }) // => '2026-12-18T09:00:00.250Z'
 * ```
 */
export function toIsoTime(input: v.InferOutput<typeof ToIsoTimeInput>) {
  return `${input.time.replace(' ', 'T')}Z`
}
