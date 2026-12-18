import { css } from 'hono/css'

/**
 * The message of a field that does not validate, shown under it: the message main.tsp gives the
 * check (x-*-message), or one the form adds. The field points at it with
 * `aria-describedby={id}`, so a screen reader reads it with the field.
 */
export function FieldError({ id, message }: { id: string; message: string | undefined }) {
  if (message === undefined) return null
  return (
    <p
      id={id}
      class={css`
        flex-basis: 100%;
        margin: 0.25rem 0 0;
        color: var(--danger);
        font-size: 0.875rem;
      `}
    >
      {message}
    </p>
  )
}
