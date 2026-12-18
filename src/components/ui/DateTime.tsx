import { css } from 'hono/css'

/** Times as people in Japan read them, whatever the zone of the browser. */
const format = new Intl.DateTimeFormat('ja-JP', {
  timeZone: 'Asia/Tokyo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

/**
 * A time of the API (ISO 8601) in Japan time, to the minute: `2026-12-18T00:00:00Z` shows as
 * `2026/12/18 09:00`. The element keeps the time itself in dateTime, for machines.
 */
export function DateTime({ value }: { readonly value: string }) {
  return (
    <time
      dateTime={value}
      class={css`
        color: var(--text-secondary);
        font-size: 0.875rem;
      `}
    >
      {format.format(Date.parse(value))}
    </time>
  )
}
