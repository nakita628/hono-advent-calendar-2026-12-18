import { Link } from 'hono-client-router'
import { css } from 'hono/css'

/** The tags of a thread, each a link to the list of the threads that have it (`/?tag=`). */
export function TagLinks({ tags }: { tags: readonly string[] }) {
  if (tags.length === 0) return null
  return (
    <ul
      aria-label="タグ"
      class={css`
        display: flex;
        flex-wrap: wrap;
        gap: 0.25rem 0.5rem;
        margin: 0.25rem 0 0;
        padding: 0;
        list-style: none;
        & a {
          display: inline-block;
          padding: 0 0.5rem;
          font-size: 0.875rem;
          text-decoration: none;
          border: 1px solid var(--border);
          border-radius: 999px;
        }
      `}
    >
      {tags.map((label) => (
        <li key={label}>
          <Link to="/" search={{ tag: label }}>
            #{label}
          </Link>
        </li>
      ))}
    </ul>
  )
}
